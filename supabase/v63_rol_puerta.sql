-- v63 — Rol `puerta`: sólo escanear los QR en la puerta.
--
-- Para la gente de la entrada de una fiesta con ticketera (v59). Entra al panel
-- y ve ÚNICAMENTE la pestaña Puerta: escanear un QR, validar un código a mano,
-- deshacer un ingreso y ver "entraron X de Y".
--
--   is_puerta()  → admin, operador, puerta   ← NUEVA
--
-- - **No es `is_staff()`**: esa función abre las ventas, la plata y los datos de
--   los compradores. La puerta sólo usa tres funciones (`validar_entrada`,
--   `deshacer_ingreso`, `resumen_puerta`), que pasan a pedir `is_puerta()`.
--   Son `security definer`: leen lo que necesitan sin abrirle las tablas.
-- - Lo que ve de cada entrada es lo que ya devolvía `validar_entrada`: evento,
--   tipo, "N de M" y el nombre del titular (para mirarlo en la puerta). No ve
--   email, teléfono ni documento.
-- - **No tiene la búsqueda de comprador** (cédula, nombre, teléfono): esa lee
--   `entradas` y `ticket_deliveries` enteras, que siguen siendo `is_staff()`.
-- - Lo asigna la cuenta admin desde Usuarios, como los otros roles. El candado
--   del admin único (v6) no se toca.
--
-- Requiere v52 y v59. Idempotente.

-- ─── 1) El rol ──────────────────────────────────────────────────────────────
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('user', 'admin', 'operador', 'moderador', 'cumples', 'puerta'));

-- ─── 2) La función ──────────────────────────────────────────────────────────
-- SECURITY DEFINER como las demás: sin eso leería `profiles` con las políticas
-- del que consulta.
create or replace function public.is_puerta()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'operador', 'puerta')
  );
$$;
revoke all on function public.is_puerta() from public, anon;
grant execute on function public.is_puerta() to authenticated;

-- ─── 3) Las funciones de la puerta, iguales a v59 salvo el permiso ─────────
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
  if not public.is_puerta() then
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
  if not public.is_puerta() then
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
  if not public.is_puerta() then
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

