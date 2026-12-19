-- v61 — Invitaciones: mandar QR sin compra (ticketera, v59)
--
-- Pedido del autor: mandarle entradas con QR a gente que no compró (invitados,
-- prensa, DJs, sponsors). Cada invitación es una fila de ticket_deliveries con
-- origin = 'invitacion', value = 0 y status 'pending' (pasa a 'sent' al salir
-- el mail), así reusa todo lo de la ticketera: emitir_entradas, el mail, la
-- Puerta y la búsqueda por nombre/cédula.
--
-- Qué cambia:
--   1. origin admite 'invitacion' (además de 'manual' y 'web', v40).
--   2. emitir_entradas: una invitación sin desglose sale con el tipo
--      "Invitación" (en el mail, la página de la entrada y la Puerta), en vez
--      de quedar sin tipo.
--
-- Lo que NO es una invitación para el resto del sistema:
--   - Recaudación: value = 0, no suma.
--   - Lotes (stock_lotes): no tiene desglose, no gasta cupo.
--   - Sorteos (v58): exige value > 0, no participa.
--   - El panel la saca del Excel, la Historia, "ya compró" de Usuarios y los
--     pedidos repetidos (src/lib/deliveries.ts → esVenta).
--   - Ojo: la audiencia "Compradores de la web" de las campañas (v57) SÍ la
--     incluye (mira estado, no origen).
--
-- Idempotente: se puede correr dos veces.

alter table public.ticket_deliveries drop constraint if exists ticket_deliveries_origin_check;
alter table public.ticket_deliveries
  add constraint ticket_deliveries_origin_check check (origin in ('manual', 'web', 'invitacion'));

comment on column public.ticket_deliveries.origin is
  'manual = la cargó el staff; web = la registró el sitio (v40); invitacion = QR sin compra (v61).';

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

  select d.id, d.quantity, d.status, d.event_id, d.origin, ev.ticketera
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
  select v_venta.id, v_venta.event_id, x.ticket_type_id,
         coalesce(x.nombre, case when v_venta.origin = 'invitacion' then 'Invitación' else '' end), n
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

-- Verificación:
--   select origin, count(*) from public.ticket_deliveries group by origin;
