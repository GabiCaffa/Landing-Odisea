-- ════════════════════════════════════════════════════════════════════════════
-- v58 — Sorteos entre los que compraron entradas
-- ════════════════════════════════════════════════════════════════════════════
--
-- Primer uso: sorteo de 10 ganadores de 4 consumiciones entre los que compraron
-- para NAVIDAD COLONIA, el viernes 18/12 a las 20:00.
--
-- ─── Quién participa (lo decide la base, no la pantalla) ────────────────────
-- Las ventas del evento del sorteo (`ticket_deliveries`) que:
--   · están en "Por enviar" (`pending`) o "Enviada" (`sent`) — decisión del
--     autor. Quedan afuera Por confirmar, Carrito abandonado, Vencido y Devuelta;
--   · se registraron ANTES del cierre (`closes_at`, que es la hora del sorteo);
--   · cobraron algo (`value > 0`): una cortesía no participa.
-- Cuenta **una chance por persona**: se agrupa por email (o por teléfono si no
-- hay email). Alguien con dos compras no tiene el doble de chances.
--
-- ─── Nadie elige a mano ─────────────────────────────────────────────────────
-- `raffle_winners` NO tiene política de insert: los ganadores sólo salen de
-- `raffle_draw()`, que sortea con `random()` adentro de la base y guarda quién
-- apretó el botón, a qué hora y cuántos participaban. El sorteo principal se
-- hace UNA vez (no se puede "volver a tirar" hasta que salga alguien); después
-- sólo se pueden sacar suplentes, de a uno, que quedan marcados como tales.
-- No se puede sortear antes del cierre: así la lista ya no cambia.
--
-- ─── Qué es público ─────────────────────────────────────────────────────────
-- El sorteo (título, premio, cierre) si no es borrador. Los ganadores, sólo por
-- `raffle_public_winners()` y sólo con nombre + inicial del apellido: nunca el
-- email ni el teléfono. Quien tiene sesión puede preguntar si participa
-- (`raffle_my_status()`), que mira SUS compras y nada más.
--
-- Idempotente. Pegar en el SQL Editor de Supabase.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1) Tablas ──────────────────────────────────────────────────────────────
create table if not exists public.raffles (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  slug text,
  title text not null,
  prize text not null default '',
  description text not null default '',
  winners_count integer not null default 10,
  status text not null default 'draft',
  -- Cierre de la participación = hora del sorteo. Lo comprado después no entra.
  closes_at timestamptz not null,
  drawn_at timestamptz,
  participants_at_draw integer,
  created_at timestamptz not null default now()
);

alter table public.raffles drop constraint if exists raffles_status_check;
alter table public.raffles add constraint raffles_status_check
  check (status in ('draft', 'open', 'drawn'));
alter table public.raffles drop constraint if exists raffles_winners_count_check;
alter table public.raffles add constraint raffles_winners_count_check
  check (winners_count between 1 and 100);
alter table public.raffles drop constraint if exists raffles_slug_formato;
alter table public.raffles add constraint raffles_slug_formato
  check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{0,39}$');
create unique index if not exists raffles_slug_unico on public.raffles(slug) where slug is not null;

create table if not exists public.raffle_winners (
  id uuid primary key default gen_random_uuid(),
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  delivery_id uuid references public.ticket_deliveries(id) on delete set null,
  -- Email (o teléfono) normalizado: la "persona". Uno por sorteo.
  person_key text not null,
  first_name text not null default '',
  last_name text not null default '',
  email text,
  phone text,
  -- Lo que se muestra en público y en pantalla: "Juan P."
  display_name text not null,
  position integer not null,
  alternate boolean not null default false,
  drawn_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (raffle_id, person_key),
  unique (raffle_id, position)
);

-- ─── 2) RLS ─────────────────────────────────────────────────────────────────
alter table public.raffles enable row level security;
alter table public.raffle_winners enable row level security;

drop policy if exists raffles_select on public.raffles;
create policy raffles_select on public.raffles for select
  using (status <> 'draft' or public.is_staff());

drop policy if exists raffles_write_staff on public.raffles;
create policy raffles_write_staff on public.raffles for all
  using (public.is_staff()) with check (public.is_staff());

-- Ganadores: sólo el staff lee la tabla (tiene emails y teléfonos). Sin insert
-- ni update: salen de raffle_draw(). Borrar sí, para anular uno a mano.
drop policy if exists raffle_winners_select_staff on public.raffle_winners;
create policy raffle_winners_select_staff on public.raffle_winners for select
  using (public.is_staff());

drop policy if exists raffle_winners_delete_staff on public.raffle_winners;
create policy raffle_winners_delete_staff on public.raffle_winners for delete
  using (public.is_staff());

-- ─── 3) Quién participa ─────────────────────────────────────────────────────
-- Uso interno (sin chequeo de rol): lo llaman las funciones de abajo, que sí
-- chequean. No se le da permiso de ejecución a nadie.
create or replace function public._raffle_pool(p_raffle uuid)
returns table (
  person_key text,
  delivery_id uuid,
  first_name text,
  last_name text,
  email text,
  phone text,
  tickets integer,
  purchases integer,
  first_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with r as (select * from public.raffles where id = p_raffle),
  v as (
    select
      d.*,
      coalesce(
        nullif(lower(trim(d.email)), ''),
        nullif(regexp_replace(coalesce(d.phone, ''), '\D', '', 'g'), '')
      ) as k
    from public.ticket_deliveries d, r
    where d.event_id = r.event_id
      and d.status in ('pending', 'sent')
      and d.value > 0
      and d.created_at <= r.closes_at
  )
  select distinct on (v.k)
    v.k,
    v.id,
    v.first_name,
    v.last_name,
    nullif(trim(v.email), ''),
    v.phone,
    (sum(v.quantity) over (partition by v.k))::integer,
    (count(*) over (partition by v.k))::integer,
    min(v.created_at) over (partition by v.k)
  from v
  where v.k is not null
  order by v.k, v.created_at;
$$;

revoke all on function public._raffle_pool(uuid) from public, anon, authenticated;

-- La lista para el panel.
create or replace function public.raffle_participants(p_raffle uuid)
returns table (
  person_key text,
  delivery_id uuid,
  first_name text,
  last_name text,
  email text,
  phone text,
  tickets integer,
  purchases integer,
  first_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query select * from public._raffle_pool(p_raffle) p order by p.first_at;
end;
$$;

grant execute on function public.raffle_participants(uuid) to authenticated;

-- "Juan P." — lo único que se muestra fuera del panel.
create or replace function public._raffle_display_name(p_first text, p_last text)
returns text
language sql
immutable
as $$
  select trim(
    initcap(split_part(trim(coalesce(p_first, '')), ' ', 1))
    || case when trim(coalesce(p_last, '')) <> ''
         then ' ' || upper(left(trim(p_last), 1)) || '.'
         else '' end
  );
$$;

-- ─── 4) Sortear ─────────────────────────────────────────────────────────────
-- p_alternate = false → el sorteo principal (winners_count ganadores, una vez).
-- p_alternate = true  → un suplente más, entre los que todavía no salieron.
create or replace function public.raffle_draw(p_raffle uuid, p_alternate boolean default false)
returns setof public.raffle_winners
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.raffles;
  v_n integer;
  v_pos integer;
  v_total integer;
  v_creados timestamptz := clock_timestamp();
begin
  if not public.is_staff() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select * into r from public.raffles where id = p_raffle for update;
  if not found then
    raise exception 'El sorteo no existe';
  end if;
  if r.status = 'draft' then
    raise exception 'El sorteo está en borrador';
  end if;
  if now() < r.closes_at then
    raise exception 'Todavía no cerró la participación';
  end if;

  if p_alternate then
    if r.status <> 'drawn' then
      raise exception 'Primero hay que hacer el sorteo principal';
    end if;
    v_n := 1;
  else
    if r.status = 'drawn' or exists (select 1 from public.raffle_winners w where w.raffle_id = p_raffle) then
      raise exception 'Este sorteo ya se hizo';
    end if;
    v_n := r.winners_count;
  end if;

  select count(*) into v_total from public._raffle_pool(p_raffle);
  if v_total = 0 then
    raise exception 'No hay participantes';
  end if;

  select coalesce(max(w.position), 0) into v_pos from public.raffle_winners w where w.raffle_id = p_raffle;

  insert into public.raffle_winners
    (raffle_id, delivery_id, person_key, first_name, last_name, email, phone,
     display_name, position, alternate, drawn_by, created_at)
  select
    p_raffle, s.delivery_id, s.person_key, s.first_name, s.last_name, s.email, s.phone,
    public._raffle_display_name(s.first_name, s.last_name),
    v_pos + s.orden, p_alternate, auth.uid(), v_creados
  from (
    select p.*, row_number() over (order by random()) as orden
    from public._raffle_pool(p_raffle) p
    where not exists (
      select 1 from public.raffle_winners w
      where w.raffle_id = p_raffle and w.person_key = p.person_key
    )
  ) s
  where s.orden <= v_n;

  if not found then
    raise exception 'Ya salieron todos los participantes';
  end if;

  update public.raffles
     set status = 'drawn',
         drawn_at = coalesce(drawn_at, now()),
         participants_at_draw = coalesce(participants_at_draw, v_total)
   where id = p_raffle;

  return query
    select * from public.raffle_winners w
    where w.raffle_id = p_raffle and w.created_at = v_creados
    order by w.position;
end;
$$;

grant execute on function public.raffle_draw(uuid, boolean) to authenticated;

-- ─── 5) Lo público ──────────────────────────────────────────────────────────
-- Ganadores sin datos de contacto. Sólo de sorteos ya hechos.
create or replace function public.raffle_public_winners(p_raffle uuid)
returns table (place integer, display_name text, alternate boolean)
language sql
stable
security definer
set search_path = public
as $$
  select w.position, w.display_name, w.alternate
  from public.raffle_winners w
  join public.raffles r on r.id = w.raffle_id
  where w.raffle_id = p_raffle and r.status = 'drawn'
  order by w.position;
$$;

grant execute on function public.raffle_public_winners(uuid) to anon, authenticated;

-- ¿Participo? Mira SÓLO las compras de quien pregunta (por cuenta o por email).
--   'si'            → tiene una compra que entra
--   'por_confirmar' → tiene un pedido que todavía no se confirmó
--   'no'            → nada para este evento
create or replace function public.raffle_my_status(p_raffle uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.raffles;
  v_email text := lower(coalesce(auth.email(), ''));
begin
  if auth.uid() is null then
    return 'no';
  end if;
  select * into r from public.raffles where id = p_raffle and status <> 'draft';
  if not found then
    return 'no';
  end if;

  if exists (
    select 1 from public.ticket_deliveries d
    where d.event_id = r.event_id
      and (d.user_id = auth.uid() or (v_email <> '' and lower(trim(d.email)) = v_email))
      and d.status in ('pending', 'sent')
      and d.value > 0
      and d.created_at <= r.closes_at
  ) then
    return 'si';
  end if;

  if exists (
    select 1 from public.ticket_deliveries d
    where d.event_id = r.event_id
      and (d.user_id = auth.uid() or (v_email <> '' and lower(trim(d.email)) = v_email))
      and d.status = 'por_confirmar'
  ) then
    return 'por_confirmar';
  end if;

  return 'no';
end;
$$;

grant execute on function public.raffle_my_status(uuid) to authenticated;
