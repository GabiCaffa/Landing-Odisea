-- v68 — Beneficio por días para los que ya compraron (un descuento sólo para ellos).
--
-- Primer uso: los que compraron NAVIDAD COLONIA tienen descuento en AÑO NUEVO
-- COLONIA, distinto cada día (30% el 28/12, 20% el 29/12, después el precio de
-- siempre). Las promos de v21/v24 no sirven: son para todos. Esto agrega:
--
--   beneficios          el beneficio: a qué evento se aplica y qué eventos dan derecho
--   beneficio_tramos    desde / hasta / porcentaje (se editan cuando se quiera)
--   beneficio_codigos   un código por comprador (por email), el que va en su link
--   ticket_deliveries.beneficio_codigo_id / beneficio_porcentaje
--                       el pedido de la web que usó el beneficio
--
-- - **El código vale sólo con el MISMO mail** con el que compró (decisión del
--   autor). La página lo pregunta con `ver_beneficio(código, evento, email)`, que
--   sin el mail correcto no dice nada del dueño salvo su primer nombre.
-- - **Quién tiene derecho**: ventas confirmadas (Por enviar y Enviadas) de los
--   eventos de origen, con plata (`value > 0`: las invitaciones no). Un código por
--   email. `beneficio_armar_lista` se puede correr de nuevo: suma a los nuevos y
--   no le cambia el código a nadie.
-- - **El porcentaje se calcula sobre el precio de ticketera** (el tachado, con la
--   comisión de `site_settings`), como el "15% OFF" del sitio. La cuenta la hace
--   la página; la base sólo anota qué beneficio y qué porcentaje se usó.
--   `crear_pedido_web` ya aceptaba un total menor al de lista (lo confirma el
--   staff con el comprobante, como siempre).
-- - El mail lo manda `api/beneficio.js` con el token del staff. Es publicidad:
--   lleva baja y no le llega a quien se dio de baja (v54).
--
-- Requiere v54 (mail_bajas, _firma_baja) y v60 (crear_pedido_web). Idempotente.

create table if not exists public.beneficios (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null check (char_length(trim(nombre)) between 1 and 80),
  event_id         uuid not null references public.events(id) on delete cascade,
  origen_event_ids uuid[] not null default '{}',
  activo           boolean not null default true,
  created_at       timestamptz not null default now(),
  created_by       uuid default auth.uid()
);

create table if not exists public.beneficio_tramos (
  id           uuid primary key default gen_random_uuid(),
  beneficio_id uuid not null references public.beneficios(id) on delete cascade,
  desde        timestamptz not null,
  hasta        timestamptz not null,
  porcentaje   numeric not null check (porcentaje > 0 and porcentaje <= 90),
  check (hasta > desde)
);
create index if not exists beneficio_tramos_beneficio_idx on public.beneficio_tramos (beneficio_id, desde);

create table if not exists public.beneficio_codigos (
  id           uuid primary key default gen_random_uuid(),
  beneficio_id uuid not null references public.beneficios(id) on delete cascade,
  codigo       text not null unique,
  email        text not null,
  nombre       text not null default '',
  mail_at      timestamptz,
  mail_count   integer not null default 0,
  created_at   timestamptz not null default now(),
  unique (beneficio_id, email)
);

comment on table public.beneficios is
  'Descuento por días sólo para los que compraron ciertos eventos (v68). Sólo staff.';

alter table public.beneficios enable row level security;
alter table public.beneficio_tramos enable row level security;
alter table public.beneficio_codigos enable row level security;

drop policy if exists beneficios_staff on public.beneficios;
create policy beneficios_staff on public.beneficios
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists beneficio_tramos_staff on public.beneficio_tramos;
create policy beneficio_tramos_staff on public.beneficio_tramos
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
-- Los códigos los crea `beneficio_armar_lista`; el staff los lee y puede borrar.
drop policy if exists beneficio_codigos_staff_select on public.beneficio_codigos;
create policy beneficio_codigos_staff_select on public.beneficio_codigos
  for select to authenticated using (public.is_staff());
drop policy if exists beneficio_codigos_staff_delete on public.beneficio_codigos;
create policy beneficio_codigos_staff_delete on public.beneficio_codigos
  for delete to authenticated using (public.is_staff());

grant select, insert, update, delete on public.beneficios, public.beneficio_tramos to authenticated;
grant select, delete on public.beneficio_codigos to authenticated;

alter table public.ticket_deliveries
  add column if not exists beneficio_codigo_id uuid references public.beneficio_codigos(id) on delete set null;
alter table public.ticket_deliveries add column if not exists beneficio_porcentaje numeric;

-- ─── La lista: un código por comprador ─────────────────────────────────────
create or replace function public.beneficio_armar_lista(p_beneficio uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_origen uuid[];
  v_nuevos integer;
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  select origen_event_ids into v_origen from public.beneficios where id = p_beneficio;
  if not found then
    raise exception 'No existe el beneficio' using errcode = 'P0002';
  end if;

  insert into public.beneficio_codigos (beneficio_id, codigo, email, nombre)
  select p_beneficio,
         upper(left(replace(gen_random_uuid()::text, '-', ''), 12)),
         c.email, c.nombre
    from (
      select distinct on (lower(trim(d.email)))
             lower(trim(d.email)) as email,
             trim(coalesce(d.first_name, '') || ' ' || coalesce(d.last_name, '')) as nombre
        from public.ticket_deliveries d
       where d.event_id = any(v_origen)
         and d.status in ('pending', 'sent')
         and d.value > 0
         and d.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
       order by lower(trim(d.email)), d.created_at desc
    ) c
  on conflict (beneficio_id, email) do nothing;
  get diagnostics v_nuevos = row_count;
  return v_nuevos;
end;
$$;
revoke all on function public.beneficio_armar_lista(uuid) from public, anon;
grant execute on function public.beneficio_armar_lista(uuid) to authenticated;

-- ─── A quién mandarle el mail (con la firma de la baja) ─────────────────────
create or replace function public.beneficio_destinatarios(p_beneficio uuid)
returns table (id uuid, email text, nombre text, codigo text, firma text, mail_at timestamptz,
               mail_count integer, baja boolean)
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
    select c.id, c.email, c.nombre, c.codigo, public._firma_baja(c.email), c.mail_at, c.mail_count,
           exists (select 1 from public.mail_bajas b where b.email = c.email)
      from public.beneficio_codigos c
     where c.beneficio_id = p_beneficio
     order by c.email;
end;
$$;
revoke all on function public.beneficio_destinatarios(uuid) from public, anon;
grant execute on function public.beneficio_destinatarios(uuid) to authenticated;

create or replace function public.marcar_beneficio_enviado(p_ids uuid[])
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v integer;
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  update public.beneficio_codigos
     set mail_at = now(), mail_count = mail_count + 1
   where id = any(p_ids);
  get diagnostics v = row_count;
  return v;
end;
$$;
revoke all on function public.marcar_beneficio_enviado(uuid[]) from public, anon;
grant execute on function public.marcar_beneficio_enviado(uuid[]) to authenticated;

-- ─── Lo que ve la página del evento ────────────────────────────────────────
-- Sin sesión. Con el código devuelve el porcentaje de AHORA (null si hoy no hay
-- tramo), hasta cuándo, el próximo tramo y el primer nombre del dueño.
-- `coincide` dice si el mail escrito es el del código (null si no se mandó mail):
-- nunca devuelve el mail.
create or replace function public.ver_beneficio(p_codigo text, p_event_id uuid, p_email text default null)
returns table (porcentaje numeric, hasta timestamptz, proximo_porcentaje numeric, proximo_desde timestamptz,
               nombre text, beneficio text, coincide boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cod public.beneficio_codigos%rowtype;
  v_ben public.beneficios%rowtype;
begin
  select * into v_cod from public.beneficio_codigos where codigo = upper(trim(coalesce(p_codigo, '')));
  if not found then return; end if;
  select * into v_ben from public.beneficios where id = v_cod.beneficio_id;
  if not found or not v_ben.activo or v_ben.event_id is distinct from p_event_id then return; end if;

  return query
    select t.porcentaje, t.hasta, p.porcentaje, p.desde,
           split_part(v_cod.nombre, ' ', 1), v_ben.nombre,
           case when nullif(trim(coalesce(p_email, '')), '') is null then null
                else lower(trim(p_email)) = v_cod.email end
      from (select 1) uno
      left join lateral (
        select bt.porcentaje, bt.hasta from public.beneficio_tramos bt
         where bt.beneficio_id = v_ben.id and bt.desde <= now() and bt.hasta > now()
         order by bt.porcentaje desc limit 1
      ) t on true
      left join lateral (
        select bt.porcentaje, bt.desde from public.beneficio_tramos bt
         where bt.beneficio_id = v_ben.id and bt.desde > now()
         order by bt.desde limit 1
      ) p on true;
end;
$$;
revoke all on function public.ver_beneficio(text, uuid, text) from public;
grant execute on function public.ver_beneficio(text, uuid, text) to anon, authenticated;

-- ─── crear_pedido_web: anota el beneficio ──────────────────────────────────
-- Igual a v60 más `p_beneficio`. Con un código válido para ese evento, ese mail
-- y un tramo vigente, el pedido queda con el beneficio y su porcentaje; si no,
-- el pedido se guarda igual, sin beneficio (el staff lo ve al confirmar).
drop function if exists public.crear_pedido_web(text, uuid, text, text, text, text, text, jsonb, numeric);

create or replace function public.crear_pedido_web(
  p_code       text,
  p_event_id   uuid,
  p_first_name text,
  p_last_name  text,
  p_email      text,
  p_phone      text,
  p_document   text,
  p_lines      jsonb,
  p_value      numeric,
  p_beneficio  text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code        text := upper(trim(p_code));
  v_existente   public.ticket_deliveries%rowtype;
  v_line        jsonb;
  v_type_id     uuid;
  v_qty         integer;
  v_unit        numeric;
  v_promo_id    uuid;
  v_precio      numeric;
  v_total_qty   integer := 0;
  v_total_lista numeric := 0;
  v_recientes   integer;
  v_user_id     uuid;
  v_id          uuid;
  v_ben_id      uuid;
  v_ben_pct     numeric;
begin
  -- Datos del cliente
  if v_code !~ '^[A-HJKMNP-Z2-9]{6}$' then
    raise exception 'pedido_invalido: número de pedido' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_first_name), '') = '' or length(p_first_name) > 80
     or length(coalesce(p_last_name, '')) > 80 then
    raise exception 'pedido_invalido: nombre' using errcode = 'P0001';
  end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 160 then
    raise exception 'pedido_invalido: email' using errcode = 'P0001';
  end if;
  if p_phone !~ '^\+[0-9]{8,15}$' then
    raise exception 'pedido_invalido: teléfono' using errcode = 'P0001';
  end if;
  if length(coalesce(p_document, '')) > 30 then
    raise exception 'pedido_invalido: documento' using errcode = 'P0001';
  end if;

  -- El evento tiene que estar a la venta
  if not exists (
    select 1 from public.events e
     where e.id = p_event_id
       and e.status = 'activo'
       and (e.sale_ends_at is null or e.sale_ends_at > now())
  ) then
    raise exception 'pedido_invalido: el evento no está a la venta' using errcode = 'P0001';
  end if;

  -- Las líneas: tipo que vende el evento, a su precio de lista, con promo asignada
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 10 then
    raise exception 'pedido_invalido: entradas' using errcode = 'P0001';
  end if;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_type_id  := (v_line->>'ticket_type_id')::uuid;
    v_qty      := (v_line->>'quantity')::integer;
    v_unit     := (v_line->>'unit_price')::numeric;
    v_promo_id := nullif(v_line->>'promo_id', '')::uuid;

    select ett.price into v_precio
      from public.event_ticket_types ett
     where ett.event_id = p_event_id and ett.ticket_type_id = v_type_id and ett.active;
    if not found or v_qty is null or v_qty not between 1 and 20 or v_unit is distinct from v_precio then
      raise exception 'pedido_invalido: tipo de entrada o precio' using errcode = 'P0001';
    end if;
    if v_promo_id is not null and not exists (
      select 1 from public.event_ticket_promos etp
       where etp.event_id = p_event_id and etp.promo_id = v_promo_id and etp.ticket_type_id = v_type_id
    ) then
      raise exception 'pedido_invalido: promo' using errcode = 'P0001';
    end if;
    v_total_qty   := v_total_qty + v_qty;
    v_total_lista := v_total_lista + v_qty * v_precio;
  end loop;

  if v_total_qty > 30 or p_value is null or p_value < 0 or p_value > v_total_lista then
    raise exception 'pedido_invalido: total' using errcode = 'P0001';
  end if;

  -- v68: el beneficio, sólo si vale para este evento, este mail y ahora.
  if nullif(trim(coalesce(p_beneficio, '')), '') is not null then
    select c.id, t.porcentaje into v_ben_id, v_ben_pct
      from public.beneficio_codigos c
      join public.beneficios b on b.id = c.beneficio_id and b.activo and b.event_id = p_event_id
      join lateral (
        select bt.porcentaje from public.beneficio_tramos bt
         where bt.beneficio_id = b.id and bt.desde <= now() and bt.hasta > now()
         order by bt.porcentaje desc limit 1
      ) t on true
     where c.codigo = upper(trim(p_beneficio)) and c.email = lower(trim(p_email));
  end if;

  -- Freno al abuso: un mismo teléfono no acumula más de 5 pedidos abiertos.
  select count(*) into v_recientes
    from public.ticket_deliveries d
   where d.phone = p_phone and d.status = 'por_confirmar' and d.order_code <> v_code
     and d.created_at > now() - interval '48 hours';
  if v_recientes >= 5 then
    raise exception 'pedido_invalido: demasiados pedidos abiertos' using errcode = 'P0001';
  end if;

  select id into v_user_id from public.profiles where id = auth.uid();

  -- Mismo número: es el mismo pedido. Se reemplaza sólo si sigue sin
  -- confirmar y es del mismo teléfono; si no, se deja como está.
  -- v60: un carrito abandonado (no_enviada) que vuelve desde el link del mail
  -- también se reemplaza, y vuelve a Por confirmar: es la misma compra.
  select * into v_existente from public.ticket_deliveries where order_code = v_code;
  if found then
    if v_existente.status not in ('por_confirmar', 'no_enviada') or v_existente.phone is distinct from p_phone then
      return v_code;
    end if;
    update public.ticket_deliveries
       set event_id = p_event_id, first_name = trim(p_first_name), last_name = coalesce(trim(p_last_name), ''),
           email = lower(trim(p_email)), document_id = nullif(trim(p_document), ''),
           quantity = v_total_qty, value = p_value, user_id = coalesce(v_user_id, user_id),
           status = 'por_confirmar',
           beneficio_codigo_id = v_ben_id, beneficio_porcentaje = v_ben_pct
     where id = v_existente.id;
    v_id := v_existente.id;
    delete from public.delivery_ticket_types where delivery_id = v_id;
  else
    insert into public.ticket_deliveries (
      event_id, user_id, first_name, last_name, email, phone, document_id,
      quantity, value, status, origin, order_code, beneficio_codigo_id, beneficio_porcentaje
    ) values (
      p_event_id, v_user_id, trim(p_first_name), coalesce(trim(p_last_name), ''),
      lower(trim(p_email)), p_phone, nullif(trim(p_document), ''),
      v_total_qty, p_value, 'por_confirmar', 'web', v_code, v_ben_id, v_ben_pct
    )
    returning id into v_id;
  end if;

  insert into public.delivery_ticket_types (delivery_id, ticket_type_id, quantity, unit_price, promo_id)
  select v_id,
         (l->>'ticket_type_id')::uuid,
         (l->>'quantity')::integer,
         (l->>'unit_price')::numeric,
         nullif(l->>'promo_id', '')::uuid
    from jsonb_array_elements(p_lines) l;

  return v_code;
end;
$$;

revoke all on function public.crear_pedido_web(text, uuid, text, text, text, text, text, jsonb, numeric, text) from public;
grant execute on function public.crear_pedido_web(text, uuid, text, text, text, text, text, jsonb, numeric, text)
  to anon, authenticated;
