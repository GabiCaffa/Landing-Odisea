-- v60 — El carrito abandonado vuelve con el link del mail.
--
-- El mail de recupero (v53/v55) llevaba a la página del evento VACÍA: la
-- persona tenía que volver a armar el pedido. Ahora el link trae el carrito y
-- el MISMO número de pedido (?pedido=K7Q2XM&carrito=...). Al tocar "Enviar",
-- `crear_pedido_web` recibe ese número; hasta acá sólo reemplazaba pedidos en
-- `por_confirmar`, y con uno en `no_enviada` no hacía nada (el pedido nuevo no
-- quedaba registrado en la web). Ahora un `no_enviada` del mismo teléfono se
-- reemplaza y VUELVE A POR CONFIRMAR: una sola fila, sin duplicado.
--
-- Lo único que cambia respecto de v40 es ese bloque ("Mismo número"). Si el
-- teléfono no coincide, como antes, no se toca nada.
--
-- Sin v60 corrida el link igual trae el carrito; lo que no pasa es que el
-- pedido vuelva solo a Por confirmar (el staff lo carga con Cargar ventas,
-- que ya acepta carritos abandonados por su número).
--
-- Idempotente: create or replace.

create or replace function public.crear_pedido_web(
  p_code       text,
  p_event_id   uuid,
  p_first_name text,
  p_last_name  text,
  p_email      text,
  p_phone      text,
  p_document   text,
  p_lines      jsonb,
  p_value      numeric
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
           status = 'por_confirmar'
     where id = v_existente.id;
    v_id := v_existente.id;
    delete from public.delivery_ticket_types where delivery_id = v_id;
  else
    insert into public.ticket_deliveries (
      event_id, user_id, first_name, last_name, email, phone, document_id,
      quantity, value, status, origin, order_code
    ) values (
      p_event_id, v_user_id, trim(p_first_name), coalesce(trim(p_last_name), ''),
      lower(trim(p_email)), p_phone, nullif(trim(p_document), ''),
      v_total_qty, p_value, 'por_confirmar', 'web', v_code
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

revoke all on function public.crear_pedido_web(text, uuid, text, text, text, text, text, jsonb, numeric) from public;
grant execute on function public.crear_pedido_web(text, uuid, text, text, text, text, text, jsonb, numeric)
  to anon, authenticated;
