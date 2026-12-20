-- v62 — Ubicación del evento para los que tienen entrada, por mail.
--
-- Hay fechas (Nacho fest) donde el lugar exacto no se publica: se le manda por
-- mail a quien ya tiene entrada. Esto agrega:
--
--   event_ubicaciones   el lugar, el link de Maps y las indicaciones de cada evento
--   ticket_deliveries.ubicacion_mail_at / ubicacion_mail_count
--                       cuándo y cuántas veces se le mandó la ubicación a esa venta
--
-- - **Tabla aparte y no columnas en `events`**: `events` se lee pública (la
--   landing la necesita sin sesión), así que una dirección guardada ahí la ve
--   cualquiera que mire la API. Acá sólo la ve el staff.
-- - La cargan admin, operador y moderador (`is_manager()`, como el resto del
--   evento). MANDARLA es otra cosa: necesita los mails de los compradores, y eso
--   es `is_staff()` (la RLS de `ticket_deliveries`).
-- - El mail lo manda `api/ubicacion.js` con el token del staff; al terminar cada
--   tanda marca las ventas con `marcar_ubicacion_enviada(ids)`.
--
-- Requiere v52 (is_manager con moderador). Idempotente.

create table if not exists public.event_ubicaciones (
  event_id     uuid primary key references public.events(id) on delete cascade,
  lugar        text not null default '',
  maps_url     text,
  indicaciones text,
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid()
);

comment on table public.event_ubicaciones is
  'Ubicación privada de un evento (v62): se manda por mail a los que tienen entrada. Sólo staff.';

alter table public.event_ubicaciones drop constraint if exists event_ubicaciones_maps_url_check;
alter table public.event_ubicaciones add constraint event_ubicaciones_maps_url_check
  check (maps_url is null or maps_url ~ '^https://');
alter table public.event_ubicaciones drop constraint if exists event_ubicaciones_largos_check;
alter table public.event_ubicaciones add constraint event_ubicaciones_largos_check
  check (char_length(lugar) <= 200 and char_length(coalesce(indicaciones, '')) <= 1500
         and char_length(coalesce(maps_url, '')) <= 1000);

create or replace function public.event_ubicaciones_tocada()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists event_ubicaciones_tocada on public.event_ubicaciones;
create trigger event_ubicaciones_tocada
  before update on public.event_ubicaciones
  for each row execute function public.event_ubicaciones_tocada();

alter table public.event_ubicaciones enable row level security;

drop policy if exists event_ubicaciones_select on public.event_ubicaciones;
create policy event_ubicaciones_select on public.event_ubicaciones
  for select to authenticated using (public.is_manager());
drop policy if exists event_ubicaciones_insert on public.event_ubicaciones;
create policy event_ubicaciones_insert on public.event_ubicaciones
  for insert to authenticated with check (public.is_manager());
drop policy if exists event_ubicaciones_update on public.event_ubicaciones;
create policy event_ubicaciones_update on public.event_ubicaciones
  for update to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists event_ubicaciones_delete on public.event_ubicaciones;
create policy event_ubicaciones_delete on public.event_ubicaciones
  for delete to authenticated using (public.is_manager());

revoke all on public.event_ubicaciones from anon;

-- ─── A quién ya se le mandó ─────────────────────────────────────────────────
alter table public.ticket_deliveries add column if not exists ubicacion_mail_at timestamptz;
alter table public.ticket_deliveries add column if not exists ubicacion_mail_count integer not null default 0;

-- Security invoker: la RLS de ticket_deliveries (is_staff) decide qué filas toca.
create or replace function public.marcar_ubicacion_enviada(p_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_n integer;
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  update public.ticket_deliveries
     set ubicacion_mail_at = now(),
         ubicacion_mail_count = ubicacion_mail_count + 1
   where id = any(p_ids);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.marcar_ubicacion_enviada(uuid[]) from public, anon;
grant execute on function public.marcar_ubicacion_enviada(uuid[]) to authenticated;
