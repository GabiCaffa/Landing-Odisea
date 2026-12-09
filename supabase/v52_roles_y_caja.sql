-- ════════════════════════════════════════════════════════════════════════════
-- ODÍSEA · v52: roles nuevos + gastos y transferencias (la caja)
-- ════════════════════════════════════════════════════════════════════════════
-- Dos cosas, en el mismo archivo porque la segunda depende de la primera.
--
-- 1) ROLES. Hasta acá el operador era "el admin sin cuentas, tema ni
--    borrados". Ahora el operador hace TODO lo que hace el admin, menos una
--    cosa: cambiar roles y dar de baja usuarios (quién entra al panel lo sigue
--    decidiendo una sola cuenta, la del admin único de v6). Y aparece el
--    MODERADOR: gestiona el contenido del sitio (eventos, entradas, promos,
--    banners, galería, votación, cartel, cumpleaños) pero NO ve plata: ni
--    ventas, ni recaudación, ni historia, ni gastos, ni transferencias, ni
--    cuentas de cobro, ni la lista de usuarios.
--
--      is_admin()           → admin                       → roles y bajas de usuarios
--      is_direccion()       → admin, operador             ← NUEVA: lo que era sólo del admin
--      is_staff()           → admin, operador             → la plata: Entregas, Historia, Caja
--      is_manager()         → admin, operador, moderador  → contenido del sitio
--      is_birthday_staff()  → admin, operador, moderador, cumples → Cumpleaños
--
--    is_direccion() e is_staff() dan hoy el mismo conjunto y son dos funciones
--    por el mismo motivo que v22 separó is_manager(): significan cosas
--    distintas ("puede tocar la configuración del negocio" contra "puede ver
--    la plata"), y el día que haga falta un rol que vea la plata sin poder
--    cambiar las cuentas de cobro, se cambia una sola.
--
-- 2) CAJA. Todo lo que se recauda se va transfiriendo al administrador
--    (Martín Larrama) o a terceros, y además la web tiene gastos (anuncios,
--    hosting, diseño…). Tabla `cash_movements`: cada fila es un GASTO o una
--    TRANSFERENCIA, con fecha, monto, moneda, de qué cuenta salió, evento
--    (opcional), concepto y comprobante. Una sola tabla y no dos porque tienen
--    los mismos campos salvo dos (categoría / a quién) y el saldo los resta
--    juntos. Sólo is_staff(): es plata, igual que las ventas.
--
-- Pegar en: Supabase Dashboard → SQL Editor → New query. Idempotente.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1) El rol nuevo ────────────────────────────────────────────────────────
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('user', 'admin', 'operador', 'moderador', 'cumples'));

-- ─── 2) Funciones ───────────────────────────────────────────────────────────
-- SECURITY DEFINER como las demás: sin eso leerían `profiles` con las
-- políticas del que consulta y se morderían la cola.
create or replace function public.is_direccion()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'operador')
  );
$$;

create or replace function public.is_manager()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'operador', 'moderador')
  );
$$;

create or replace function public.is_birthday_staff()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'operador', 'moderador', 'cumples')
  );
$$;

-- ─── 3) Lo que era sólo del admin pasa a is_direccion() ─────────────────────
-- Cuentas de cobro (v13).
drop policy if exists "payment_accounts_insert_admin" on public.payment_accounts;
drop policy if exists "payment_accounts_update_admin" on public.payment_accounts;
drop policy if exists "payment_accounts_delete_admin" on public.payment_accounts;
create policy "payment_accounts_insert_admin" on public.payment_accounts
  for insert with check (public.is_direccion());
create policy "payment_accounts_update_admin" on public.payment_accounts
  for update using (public.is_direccion()) with check (public.is_direccion());
create policy "payment_accounts_delete_admin" on public.payment_accounts
  for delete using (public.is_direccion());

-- Ajustes del sitio: tema, comisión de ticketera y cartel (v19). La política
-- del cartel para el manager (v30) sigue y ahora cubre también al moderador.
drop policy if exists "site_settings_insert_admin" on public.site_settings;
drop policy if exists "site_settings_update_admin" on public.site_settings;
drop policy if exists "site_settings_delete_admin" on public.site_settings;
create policy "site_settings_insert_admin" on public.site_settings
  for insert with check (public.is_direccion());
create policy "site_settings_update_admin" on public.site_settings
  for update using (public.is_direccion()) with check (public.is_direccion());
create policy "site_settings_delete_admin" on public.site_settings
  for delete using (public.is_direccion());

-- Deploy Hook de "Actualizar páginas" (v25).
drop policy if exists "admin_settings_write_admin" on public.admin_settings;
create policy "admin_settings_write_admin" on public.admin_settings
  for all using (public.is_direccion()) with check (public.is_direccion());

-- Los borrados que no se deshacen (v22): evento entero y catálogos.
drop policy if exists "events_delete_admin" on public.events;
create policy "events_delete_admin" on public.events
  for delete using (public.is_direccion());
drop policy if exists "ticket_types_delete_admin" on public.ticket_types;
create policy "ticket_types_delete_admin" on public.ticket_types
  for delete using (public.is_direccion());
drop policy if exists "ticket_promos_delete_admin" on public.ticket_promos;
create policy "ticket_promos_delete_admin" on public.ticket_promos
  for delete using (public.is_direccion());

-- Borrar flyers del bucket (schema).
drop policy if exists "event_images_delete_admin" on storage.objects;
create policy "event_images_delete_admin" on storage.objects
  for delete using (bucket_id = 'event-images' and public.is_direccion());

-- El candado de la cuenta de cobro de un evento (v22): el moderador crea y
-- edita eventos, pero apuntar uno que ya existe a otra cuenta es de dirección.
create or replace function public.enforce_payment_account_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.payment_account_id is distinct from old.payment_account_id
     and not public.is_direccion() then
    raise exception
      'Sólo el administrador o un operador puede cambiar la cuenta de cobro de un evento';
  end if;
  return new;
end;
$$;

-- ─── 4) La caja: gastos y transferencias ────────────────────────────────────
create table if not exists public.cash_movements (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('gasto', 'transferencia')),
  happened_on    date not null default current_date,
  amount         numeric(12, 2) not null check (amount > 0),
  currency       text not null default 'UYU' check (currency in ('UYU', 'USD')),
  -- De qué cuenta salió la plata. NULL = de otro lado (efectivo, tarjeta de alguien).
  account_id     uuid references public.payment_accounts(id) on delete set null,
  event_id       uuid references public.events(id) on delete set null,
  concept        text not null,
  -- Sólo gastos: "Anuncios", "Hosting y dominio"… Texto libre, el panel sugiere.
  category       text,
  -- Sólo transferencias: al administrador o a un tercero, y a quién.
  recipient_kind text check (recipient_kind in ('administrador', 'tercero')),
  recipient      text,
  -- Ruta en el bucket privado `comprobantes` (v39), como los pagos.
  receipt_path   text,
  notes          text,
  created_by     uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint cash_movements_transferencia_destino check (
    kind <> 'transferencia'
    or (recipient_kind is not null and coalesce(btrim(recipient), '') <> '')
  )
);

comment on table public.cash_movements is
  'v52: gastos de la web y transferencias al administrador o a terceros.';

create index if not exists cash_movements_happened_on_idx on public.cash_movements (happened_on desc);
create index if not exists cash_movements_kind_idx on public.cash_movements (kind);

create or replace function public.touch_cash_movement()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_touch_cash_movement on public.cash_movements;
create trigger trg_touch_cash_movement
  before update on public.cash_movements
  for each row execute function public.touch_cash_movement();

alter table public.cash_movements enable row level security;

drop policy if exists "cash_movements_staff" on public.cash_movements;
create policy "cash_movements_staff" on public.cash_movements
  for all using (public.is_staff()) with check (public.is_staff());

-- ════════════════════════════════════════════════════════════════════════════
-- Para dar el rol (o desde el panel, pestaña Usuarios, con la cuenta del admin):
--   update public.profiles set role = 'moderador' where email = 'quien@sea.com';
-- ════════════════════════════════════════════════════════════════════════════
