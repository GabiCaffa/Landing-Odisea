-- v50 — Evento CANCELADO y DEVOLUCIONES.
--
-- Caso real: se canceló "Falsa Boda" y hay que devolverle la plata a cada
-- comprador. Hasta acá el evento sólo podía estar activo, agotado o finalizado,
-- nada impedía borrar sus ventas (de a una o con "Seleccionar → Borrar") y no
-- había cómo anotar a quién ya se le devolvió.
--
-- 1. `events.status` acepta 'cancelado', y `events.cancelled_at` guarda cuándo
--    se canceló (lo pone un trigger; si se descancela, vuelve a NULL).
-- 2. Un trigger impide BORRAR una venta (`ticket_deliveries`) de un evento
--    cancelado: son la lista de a quién devolverle. Editarlas sí se puede.
-- 3. Estado de venta 'devuelto', con cuándo, cuánto, una nota (a qué cuenta,
--    cómo) y de qué estado venía (para poder deshacerlo). Sirve para cualquier
--    devolución, no sólo de eventos cancelados.
--
-- Idempotente: se puede correr más de una vez.

-- 1. El estado nuevo. El CHECK de schema.sql no tiene nombre fijo: se borra el
-- que mire `status` y se crea uno con nombre.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace n on n.oid = rel.relnamespace
    where n.nspname = 'public'
      and rel.relname = 'events'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%status%'
  loop
    execute format('alter table public.events drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.events
  add constraint events_status_check
  check (status in ('activo', 'agotado', 'finalizado', 'cancelado'));

alter table public.events add column if not exists cancelled_at timestamptz;

create or replace function public.evento_fecha_cancelado()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'cancelado' and (tg_op = 'INSERT' or old.status is distinct from 'cancelado') then
    new.cancelled_at := now();
  elsif new.status <> 'cancelado' then
    new.cancelled_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists events_fecha_cancelado on public.events;
create trigger events_fecha_cancelado
  before insert or update of status on public.events
  for each row execute function public.evento_fecha_cancelado();

-- 2. Las ventas de un evento cancelado no se borran.
create or replace function public.ventas_de_cancelado_no_se_borran()
returns trigger
language plpgsql
as $$
begin
  if exists (select 1 from public.events e where e.id = old.event_id and e.status = 'cancelado') then
    raise exception 'No se pueden borrar ventas de un evento cancelado: hacen falta para devolver la plata.'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

drop trigger if exists ticket_deliveries_no_borrar_cancelado on public.ticket_deliveries;
create trigger ticket_deliveries_no_borrar_cancelado
  before delete on public.ticket_deliveries
  for each row execute function public.ventas_de_cancelado_no_se_borran();

-- 3. Devoluciones.
alter table public.ticket_deliveries drop constraint if exists ticket_deliveries_status_check;
alter table public.ticket_deliveries
  add constraint ticket_deliveries_status_check
  check (status in ('por_confirmar', 'pending', 'sent', 'vencido', 'devuelto'));

alter table public.ticket_deliveries add column if not exists refunded_at timestamptz;
alter table public.ticket_deliveries add column if not exists refund_amount numeric(12, 2);
alter table public.ticket_deliveries add column if not exists refund_note text;
alter table public.ticket_deliveries add column if not exists refund_from text;

comment on column public.ticket_deliveries.refunded_at is 'v50: cuándo se marcó como devuelta.';
comment on column public.ticket_deliveries.refund_amount is 'v50: cuánto se devolvió (por defecto, el total de la venta).';
comment on column public.ticket_deliveries.refund_note is 'v50: cómo se devolvió (a qué cuenta, quién la hizo).';
comment on column public.ticket_deliveries.refund_from is 'v50: de qué estado venía, para poder deshacer la devolución.';

-- Al pasar a 'devuelto' se sella cuándo, de qué estado venía y, si no vino un
-- monto, el total de la venta. Al salir de 'devuelto' se limpia todo.
create or replace function public.ticket_deliveries_devolucion()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'devuelto' and old.status is distinct from 'devuelto' then
    new.refunded_at := now();
    new.refund_from := old.status;
    new.refund_amount := coalesce(new.refund_amount, new.value);
  elsif new.status <> 'devuelto' and old.status = 'devuelto' then
    new.refunded_at := null;
    new.refund_from := null;
    new.refund_amount := null;
    new.refund_note := null;
  end if;
  return new;
end;
$$;

drop trigger if exists ticket_deliveries_devolucion on public.ticket_deliveries;
create trigger ticket_deliveries_devolucion
  before update of status on public.ticket_deliveries
  for each row execute function public.ticket_deliveries_devolucion();

-- Para revisar después de correrla (no cambia nada):
-- select status, count(*), sum(value) from public.ticket_deliveries
--   where event_id = (select id from public.events where slug = 'falsa-boda')
--   group by status;
