-- ════════════════════════════════════════════════════════════════════════════
-- v54 — Campañas de mail: a los registrados, a los que compraron, y la baja.
-- ════════════════════════════════════════════════════════════════════════════
--
-- Mails masivos desde el panel (pestaña Mails), con Resend. Tres piezas:
--
--   mail_campanas         una campaña: asunto, HTML, a quién va y cuántos salieron
--   mail_campana_envios   a qué email ya se le mandó cada campaña (no repite y
--                         permite SEGUIR una campaña que se cortó a la mitad)
--   mail_bajas            quién pidió no recibir más (Ley 18.331, art. 21)
--
-- ─── La baja ────────────────────────────────────────────────────────────────
--
-- Cada mail lleva un link de baja que funciona SIN iniciar sesión (un comprador
-- puede no tener cuenta). Para que nadie pueda dar de baja a otro escribiendo
-- su email en la URL, el link lleva una firma: HMAC-SHA256 del email con una
-- clave que vive en `mail_secreto`, una tabla que NADIE puede leer (RLS sin
-- políticas). Sólo la leen las funciones `security definer` de acá abajo.
--
-- ─── Quién manda ────────────────────────────────────────────────────────────
--
-- `is_staff()` (admin y operador): es la misma gente que ve las ventas, y la
-- audiencia de una campaña son los compradores. El moderador no.
--
-- Idempotente: se puede correr más de una vez.

create extension if not exists pgcrypto with schema extensions;

-- ─── Clave para firmar los links de baja ───────────────────────────────────
create table if not exists public.mail_secreto (
  id    integer primary key default 1 check (id = 1),
  clave text not null
);
alter table public.mail_secreto enable row level security;
revoke all on public.mail_secreto from anon, authenticated;
insert into public.mail_secreto (clave)
values (encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (id) do nothing;

-- ─── Bajas ─────────────────────────────────────────────────────────────────
create table if not exists public.mail_bajas (
  email      text primary key,           -- siempre en minúsculas y sin espacios
  origen     text not null default 'link' check (origen in ('link', 'staff')),
  created_at timestamptz not null default now()
);
alter table public.mail_bajas enable row level security;

drop policy if exists mail_bajas_staff_select on public.mail_bajas;
create policy mail_bajas_staff_select on public.mail_bajas
  for select to authenticated using (public.is_staff());

-- El staff puede anotar una baja que le pidieron por WhatsApp, y sacar una
-- (alguien que se arrepintió). Desde afuera sólo por `dar_de_baja()`.
drop policy if exists mail_bajas_staff_insert on public.mail_bajas;
create policy mail_bajas_staff_insert on public.mail_bajas
  for insert to authenticated with check (public.is_staff() and origen = 'staff');

drop policy if exists mail_bajas_staff_delete on public.mail_bajas;
create policy mail_bajas_staff_delete on public.mail_bajas
  for delete to authenticated using (public.is_staff());

grant select, insert, delete on public.mail_bajas to authenticated;

-- ─── Campañas ──────────────────────────────────────────────────────────────
create table if not exists public.mail_campanas (
  id           uuid primary key default gen_random_uuid(),
  asunto       text not null check (length(trim(asunto)) > 0),
  html         text not null check (length(html) <= 200000),
  -- { "tipo": "registrados" | "compradores" | "todos", "eventos": [uuid, ...] }
  audiencia    jsonb not null,
  creada_por   uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  enviados     integer not null default 0,
  terminada_at timestamptz
);
create index if not exists mail_campanas_created_idx on public.mail_campanas (created_at desc);

alter table public.mail_campanas enable row level security;
drop policy if exists mail_campanas_staff on public.mail_campanas;
create policy mail_campanas_staff on public.mail_campanas
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, insert, update, delete on public.mail_campanas to authenticated;

create table if not exists public.mail_campana_envios (
  campana_id uuid not null references public.mail_campanas(id) on delete cascade,
  email      text not null,
  sent_at    timestamptz not null default now(),
  primary key (campana_id, email)
);
alter table public.mail_campana_envios enable row level security;
drop policy if exists mail_campana_envios_staff on public.mail_campana_envios;
create policy mail_campana_envios_staff on public.mail_campana_envios
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, insert on public.mail_campana_envios to authenticated;

-- ─── Firma de la baja ──────────────────────────────────────────────────────
-- Interna: nadie la llama directo (se le sacan los permisos abajo).
create or replace function public._firma_baja(p_email text)
returns text
language sql
stable
security definer
set search_path = public, extensions
as $$
  select left(encode(extensions.hmac(lower(trim(p_email)), (select clave from public.mail_secreto), 'sha256'), 'hex'), 32);
$$;
revoke all on function public._firma_baja(text) from public, anon, authenticated;

-- Para el mail de prueba: el staff pide la firma de SU email.
create or replace function public.token_baja(p_email text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return public._firma_baja(p_email);
end;
$$;
revoke all on function public.token_baja(text) from public, anon;
grant execute on function public.token_baja(text) to authenticated;

-- La llama la página /baja y el "List-Unsubscribe" de un click, sin sesión.
create or replace function public.dar_de_baja(p_email text, p_token text)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if v_email = '' or p_token is null or p_token <> public._firma_baja(v_email) then
    return false;
  end if;
  insert into public.mail_bajas (email, origen) values (v_email, 'link')
  on conflict (email) do nothing;
  return true;
end;
$$;
revoke all on function public.dar_de_baja(text, text) from public;
grant execute on function public.dar_de_baja(text, text) to anon, authenticated;

-- ─── A quién le llega una audiencia ────────────────────────────────────────
-- Interna. Un email una sola vez; el nombre del perfil gana sobre el de una
-- compra. Compradores = ventas confirmadas (Por enviar y Enviadas): un pedido
-- sin pagar no es un comprador. Sin eventos en la audiencia = cualquier evento.
create or replace function public._candidatos_campana(p_audiencia jsonb)
returns table (email text, nombre text)
language sql
stable
security definer
set search_path = public
as $$
  with params as (
    select coalesce(p_audiencia->>'tipo', '') as tipo,
           coalesce(
             (select array_agg(value::uuid) from jsonb_array_elements_text(coalesce(p_audiencia->'eventos', '[]'::jsonb))),
             '{}'::uuid[]
           ) as eventos
  ),
  registrados as (
    select lower(trim(p.email)) as email, p.first_name as nombre, 1 as prioridad
    from public.profiles p, params
    where params.tipo in ('registrados', 'todos')
  ),
  compradores as (
    select lower(trim(d.email)) as email, d.first_name as nombre, 2 as prioridad
    from public.ticket_deliveries d, params
    where params.tipo in ('compradores', 'todos')
      and d.status in ('pending', 'sent')
      and (cardinality(params.eventos) = 0 or d.event_id = any(params.eventos))
  ),
  juntos as (
    select * from registrados union all select * from compradores
  )
  select distinct on (j.email) j.email, j.nombre
  from juntos j
  where j.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and not exists (select 1 from public.mail_bajas b where b.email = j.email)
  order by j.email, j.prioridad;
$$;
revoke all on function public._candidatos_campana(jsonb) from public, anon, authenticated;

-- Cuántos le llegarían, para mostrarlo antes de mandar.
create or replace function public.contar_audiencia(p_audiencia jsonb)
returns table (destinatarios integer, bajas integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return query
    select (select count(*)::int from public._candidatos_campana(p_audiencia)),
           (select count(*)::int from public.mail_bajas);
end;
$$;
revoke all on function public.contar_audiencia(jsonb) from public, anon;
grant execute on function public.contar_audiencia(jsonb) to authenticated;

-- La próxima tanda de una campaña: los que todavía no la recibieron, con la
-- firma de su link de baja. La usa la función de Vercel con el token del staff.
create or replace function public.proximos_de_campana(p_campana uuid, p_limite integer default 100)
returns table (email text, nombre text, firma text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_audiencia jsonb;
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  select audiencia into v_audiencia from public.mail_campanas where id = p_campana;
  if v_audiencia is null then
    return;
  end if;
  return query
    select c.email, c.nombre, public._firma_baja(c.email)
    from public._candidatos_campana(v_audiencia) c
    where not exists (
      select 1 from public.mail_campana_envios e
      where e.campana_id = p_campana and e.email = c.email
    )
    order by c.email
    limit greatest(1, least(coalesce(p_limite, 100), 500));
end;
$$;
revoke all on function public.proximos_de_campana(uuid, integer) from public, anon;
grant execute on function public.proximos_de_campana(uuid, integer) to authenticated;

-- Anota lo que Resend aceptó y pone al día el contador de la campaña.
-- `security invoker`: la RLS (is_staff) decide.
create or replace function public.anotar_envios_campana(p_campana uuid, p_emails text[], p_terminada boolean default false)
returns integer
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  v_total integer;
begin
  insert into public.mail_campana_envios (campana_id, email)
  select p_campana, lower(trim(e)) from unnest(coalesce(p_emails, '{}')) as e
  on conflict do nothing;

  select count(*)::int into v_total from public.mail_campana_envios where campana_id = p_campana;
  update public.mail_campanas
     set enviados = v_total,
         terminada_at = case when p_terminada then coalesce(terminada_at, now()) else terminada_at end
   where id = p_campana;
  return v_total;
end;
$$;
revoke all on function public.anotar_envios_campana(uuid, text[], boolean) from public, anon;
grant execute on function public.anotar_envios_campana(uuid, text[], boolean) to authenticated;
