-- ════════════════════════════════════════════════════════════════════════════
-- v59 — Ticketera: entradas con QR por mail, en los eventos que se elijan.
-- ════════════════════════════════════════════════════════════════════════════
--
-- El flujo de venta no cambia (pedido por WhatsApp, comprobante, "Confirmar
-- pago"). En un evento con `events.ticketera = true`, al confirmar el pago:
--
--   1. `emitir_entradas(venta)` crea UNA entrada por cada entrada comprada, cada
--      una con un código imposible de adivinar (es lo que lleva el QR).
--   2. `api/entradas.js` le manda el mail con los QR y llama a
--      `marcar_entradas_enviadas`, que pasa la venta a "Enviadas".
--   3. En la puerta, `validar_entrada(código)` la marca como usada UNA sola vez:
--      el segundo escaneo del mismo QR dice "ya usada" y a qué hora.
--
--   entradas   una fila por entrada, con su código, tipo y si ya se usó
--
-- - No es nominativa: entra quien tenga el QR. El nombre del comprador se
--   muestra como referencia.
-- - Una venta que deja de estar confirmada (devuelta, vuelta a "por confirmar",
--   carrito abandonado) ANULA sus entradas (trigger). Si se vuelve a confirmar,
--   `emitir_entradas` las reactiva con el mismo código.
-- - Si la cantidad de la venta baja, las que sobran quedan anuladas; si sube, se
--   agregan las que faltan. Los códigos ya mandados no cambian.
-- - Sólo `is_staff()` (admin y operador) emite, valida y ve las entradas.
--   `ver_entrada(código)` es pública: quien tiene el código (el QR) ve su
--   entrada, sin email, teléfono ni documento.
--
-- Requiere v18, v40, v50 y v53. Idempotente.

-- ─── El evento usa ticketera ────────────────────────────────────────────────
alter table public.events add column if not exists ticketera boolean not null default false;

-- ─── Cuándo se le mandó el mail con las entradas ────────────────────────────
alter table public.ticket_deliveries add column if not exists entradas_mail_at timestamptz;
alter table public.ticket_deliveries add column if not exists entradas_mail_count integer not null default 0;

-- ─── Las entradas ───────────────────────────────────────────────────────────
create table if not exists public.entradas (
  id             uuid primary key default gen_random_uuid(),
  -- 32 caracteres hex de un uuid v4 (122 bits al azar): no se puede adivinar.
  codigo         text not null unique default replace(gen_random_uuid()::text, '-', '')
                 check (codigo ~ '^[a-f0-9]{32}$'),
  delivery_id    uuid not null references public.ticket_deliveries(id) on delete cascade,
  event_id       uuid not null references public.events(id) on delete cascade,
  ticket_type_id uuid references public.ticket_types(id) on delete set null,
  -- Foto del nombre del tipo al emitir ("General – 2do lote"); '' = sin tipo.
  tipo           text not null default '',
  -- 1..cantidad de la venta: "Entrada 2 de 3".
  numero         integer not null check (numero > 0),
  anulada        boolean not null default false,
  usada_at       timestamptz,
  usada_por      uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (delivery_id, numero)
);
create index if not exists entradas_event_idx on public.entradas(event_id);

alter table public.entradas enable row level security;
drop policy if exists "entradas_select_staff" on public.entradas;
create policy "entradas_select_staff" on public.entradas for select using (public.is_staff());
-- Sin políticas de escritura: se escribe SOLO por las funciones de abajo.

-- ─── Venta que deja de estar confirmada → sus entradas quedan anuladas ──────
create or replace function public.anular_entradas_de_venta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status not in ('pending', 'sent') and old.status in ('pending', 'sent') then
    update public.entradas set anulada = true where delivery_id = new.id and not anulada;
  end if;
  return new;
end;
$$;
drop trigger if exists ticket_deliveries_anular_entradas on public.ticket_deliveries;
create trigger ticket_deliveries_anular_entradas
  after update of status on public.ticket_deliveries
  for each row execute function public.anular_entradas_de_venta();

-- ─── Emitir (o poner al día) las entradas de una venta confirmada ───────────
create or replace function public.emitir_entradas(p_delivery uuid)
returns table (codigo text, tipo text, numero integer, de integer)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_venta record;
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;

  select d.id, d.quantity, d.status, d.event_id, ev.ticketera
    into v_venta
    from public.ticket_deliveries d
    join public.events ev on ev.id = d.event_id
   where d.id = p_delivery
     for update of d;
  if not found then
    raise exception 'La venta no existe' using errcode = 'P0002';
  end if;
  if not v_venta.ticketera then
    raise exception 'El evento no usa ticketera' using errcode = '22023';
  end if;
  if v_venta.status not in ('pending', 'sent') then
    raise exception 'La venta no tiene el pago confirmado' using errcode = '22023';
  end if;

  -- Una fila por entrada: el desglose por tipo (el más caro primero) y, si el
  -- desglose suma menos que la cantidad, el resto sin tipo.
  insert into public.entradas (delivery_id, event_id, ticket_type_id, tipo, numero)
  select v_venta.id, v_venta.event_id, x.ticket_type_id, coalesce(x.nombre, ''), n
    from generate_series(1, v_venta.quantity) as n
    left join (
      select l.ticket_type_id, l.nombre,
             row_number() over (order by l.orden, g) as pos
        from (
          select dtt.ticket_type_id, tt.name as nombre, dtt.quantity,
                 row_number() over (order by dtt.unit_price desc, tt.name) as orden
            from public.delivery_ticket_types dtt
            join public.ticket_types tt on tt.id = dtt.ticket_type_id
           where dtt.delivery_id = v_venta.id
        ) l, generate_series(1, l.quantity) as g
    ) x on x.pos = n
  on conflict (delivery_id, numero) do nothing;

  -- Las que entran en la cantidad, válidas; las que sobran (bajó la cantidad), anuladas.
  update public.entradas e
     set anulada = (e.numero > v_venta.quantity)
   where e.delivery_id = v_venta.id
     and e.anulada <> (e.numero > v_venta.quantity);

  return query
    select e.codigo, e.tipo, e.numero, v_venta.quantity
      from public.entradas e
     where e.delivery_id = v_venta.id and not e.anulada
     order by e.numero;
end;
$$;
revoke all on function public.emitir_entradas(uuid) from public, anon;
grant execute on function public.emitir_entradas(uuid) to authenticated;

-- ─── Se mandó el mail: queda anotado y la venta pasa a "Enviadas" ───────────
create or replace function public.marcar_entradas_enviadas(p_delivery uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  update public.ticket_deliveries
     set entradas_mail_at = now(),
         entradas_mail_count = entradas_mail_count + 1,
         status = case when status = 'pending' then 'sent' else status end
   where id = p_delivery;
end;
$$;
revoke all on function public.marcar_entradas_enviadas(uuid) from public, anon;
grant execute on function public.marcar_entradas_enviadas(uuid) to authenticated;

-- ─── La puerta: validar un QR (lo marca como usado UNA vez) ─────────────────
-- resultado: valida | ya_usada | anulada | otro_evento | evento_cancelado | no_existe
create or replace function public.validar_entrada(p_codigo text, p_evento uuid default null)
returns table (resultado text, evento text, fecha date, titular text, tipo text,
               numero integer, de integer, usada_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  r record;
  v_usada timestamptz;
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;

  select e.id, e.event_id, e.tipo, e.numero, e.anulada, e.usada_at,
         d.quantity, d.status, trim(d.first_name || ' ' || d.last_name) as titular,
         ev.name as evento, ev.date as fecha, ev.status as ev_status
    into r
    from public.entradas e
    join public.ticket_deliveries d on d.id = e.delivery_id
    join public.events ev on ev.id = e.event_id
   where e.codigo = lower(trim(p_codigo));

  if not found then
    return query select 'no_existe'::text, null::text, null::date, null::text, null::text,
                        null::integer, null::integer, null::timestamptz;
    return;
  end if;

  if r.ev_status = 'cancelado' then
    return query select 'evento_cancelado', r.evento, r.fecha, r.titular, r.tipo, r.numero, r.quantity, r.usada_at;
  elsif r.anulada or r.status not in ('pending', 'sent') then
    return query select 'anulada', r.evento, r.fecha, r.titular, r.tipo, r.numero, r.quantity, r.usada_at;
  elsif p_evento is not null and r.event_id <> p_evento then
    return query select 'otro_evento', r.evento, r.fecha, r.titular, r.tipo, r.numero, r.quantity, r.usada_at;
  else
    -- Atómico: si dos celulares escanean el mismo QR a la vez, gana uno solo.
    update public.entradas
       set usada_at = now(), usada_por = auth.uid()
     where id = r.id and usada_at is null
    returning entradas.usada_at into v_usada;
    if v_usada is null then
      select en.usada_at into v_usada from public.entradas en where en.id = r.id;
      return query select 'ya_usada', r.evento, r.fecha, r.titular, r.tipo, r.numero, r.quantity, v_usada;
    else
      return query select 'valida', r.evento, r.fecha, r.titular, r.tipo, r.numero, r.quantity, v_usada;
    end if;
  end if;
end;
$$;
revoke all on function public.validar_entrada(text, uuid) from public, anon;
grant execute on function public.validar_entrada(text, uuid) to authenticated;

-- Deshacer un ingreso marcado por error (se escaneó y la persona no entró).
create or replace function public.deshacer_ingreso(p_codigo text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  update public.entradas set usada_at = null, usada_por = null
   where codigo = lower(trim(p_codigo)) and usada_at is not null;
  return found;
end;
$$;
revoke all on function public.deshacer_ingreso(text) from public, anon;
grant execute on function public.deshacer_ingreso(text) to authenticated;

-- Cuántas entradas válidas tiene un evento y cuántas ya entraron (la puerta).
create or replace function public.resumen_puerta(p_evento uuid)
returns table (emitidas integer, ingresadas integer)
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
    select count(*)::int, count(e.usada_at)::int
      from public.entradas e
      join public.ticket_deliveries d on d.id = e.delivery_id
     where e.event_id = p_evento and not e.anulada and d.status in ('pending', 'sent');
end;
$$;
revoke all on function public.resumen_puerta(uuid) from public, anon;
grant execute on function public.resumen_puerta(uuid) to authenticated;

-- ─── Pública: ver la propia entrada con su código (el link del mail) ────────
-- Sin email, teléfono ni documento: sólo el primer nombre como referencia.
create or replace function public.ver_entrada(p_codigo text)
returns table (estado text, evento text, fecha date, lugar text, slug text,
               tipo text, numero integer, de integer, nombre text)
language sql
stable
security definer
set search_path = public
as $$
  select case
           when ev.status = 'cancelado' then 'evento_cancelado'
           when e.anulada or d.status not in ('pending', 'sent') then 'anulada'
           when e.usada_at is not null then 'usada'
           else 'valida'
         end,
         ev.name, ev.date, ev.location, ev.slug, e.tipo, e.numero, d.quantity,
         split_part(trim(d.first_name), ' ', 1)
    from public.entradas e
    join public.ticket_deliveries d on d.id = e.delivery_id
    join public.events ev on ev.id = e.event_id
   where e.codigo = lower(trim(p_codigo))
     and lower(trim(p_codigo)) ~ '^[a-f0-9]{32}$';
$$;
revoke all on function public.ver_entrada(text) from public;
grant execute on function public.ver_entrada(text) to anon, authenticated;
