-- v67 — Foto de la cédula guardada en la venta, y si la edad ya se comprobó.
--
-- Caso: a los del VIP +30 se les pide por WhatsApp la foto de la cédula para
-- comprobar la edad. La foto queda en la venta (todas las ventas de esa persona
-- para el evento) y se marca cuándo se comprobó.
--
-- - La foto va al bucket PRIVADO `comprobantes` (v39), carpeta `cedulas/`: sólo
--   lo lee el staff (`is_staff()`) y se abre con URLs firmadas de 5 minutos. NO
--   va a `id-photos` (cumpleaños), que también lo lee el rol `cumples`.
-- - No hacen falta políticas nuevas: `ticket_deliveries` ya la edita el staff.
-- - `id_checked_by` lo pone la base (quién tocó "Edad comprobada").
--
-- Idempotente: se puede correr dos veces.

alter table public.ticket_deliveries
  add column if not exists id_photo_path text,
  add column if not exists id_checked_at timestamptz,
  add column if not exists id_checked_by uuid references auth.users (id) on delete set null;

comment on column public.ticket_deliveries.id_photo_path is
  'v67: ruta de la foto de la cédula en el bucket privado `comprobantes` (carpeta cedulas/). NULL = sin foto.';
comment on column public.ticket_deliveries.id_checked_at is
  'v67: cuándo el staff marcó que comprobó la edad con la cédula. NULL = sin comprobar.';
comment on column public.ticket_deliveries.id_checked_by is
  'v67: quién marcó "Edad comprobada" (lo pone un trigger).';

create or replace function public.ticket_deliveries_id_checked_by()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id_checked_at is null then
    new.id_checked_by := null;
  elsif tg_op = 'INSERT' or old.id_checked_at is null then
    new.id_checked_by := auth.uid();
  else
    new.id_checked_by := old.id_checked_by;
  end if;
  return new;
end;
$$;

drop trigger if exists ticket_deliveries_id_checked_by on public.ticket_deliveries;
create trigger ticket_deliveries_id_checked_by
  before insert or update of id_checked_at, id_checked_by on public.ticket_deliveries
  for each row execute function public.ticket_deliveries_id_checked_by();

-- Verificación (no cambia nada):
--   select column_name from information_schema.columns
--   where table_name = 'ticket_deliveries' and column_name like 'id_%';
