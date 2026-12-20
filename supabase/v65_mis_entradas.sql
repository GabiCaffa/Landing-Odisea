-- v65 — Tus entradas con QR en "Mis pedidos".
--
-- Las entradas de la ticketera (v59) llegaban sólo por mail. Ahora el que tiene
-- cuenta las ve también en la web: los MISMOS QR (mismo código), en "Mis
-- pedidos" y en la página de cada pedido. Sin cuenta, sólo por mail.
--
-- `mis_entradas()`:
--   - sólo con sesión (authenticated);
--   - las entradas de las ventas propias, con la misma regla que "Mis pedidos"
--     (`es_pedido_propio`, v44): hechas con la sesión iniciada, o con el mismo
--     mail de la cuenta (confirmado). También invitaciones (v61) y ventas
--     cargadas a mano a ese mail;
--   - sólo de ventas con el pago confirmado (Por enviar / Enviadas) y que no
--     estén anuladas. Aparecen cuando se emiten, o sea al mandar los QR por mail.
--   - Devuelve el código (el QR), el pedido, el evento, el tipo, "N de M" y si
--     ya se usó. Nada de datos del comprador.
--
-- Requiere v44 y v59. Idempotente.

create or replace function public.mis_entradas()
returns table (codigo text, pedido text, origen text, evento text, fecha date, slug text,
               evento_estado text, tipo text, numero integer, de integer, usada_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select e.codigo, d.order_code, d.origin, ev.name, ev.date::date, ev.slug, ev.status,
         e.tipo, e.numero, d.quantity, e.usada_at
    from public.entradas e
    join public.ticket_deliveries d on d.id = e.delivery_id
    join public.events ev on ev.id = e.event_id
   where auth.uid() is not null
     and public.es_pedido_propio(d.user_id, d.email)
     and d.status in ('pending', 'sent')
     and not e.anulada
   order by ev.date, d.created_at, e.numero
   limit 300;
$$;

revoke all on function public.mis_entradas() from public;
revoke all on function public.mis_entradas() from anon;
grant execute on function public.mis_entradas() to authenticated;
