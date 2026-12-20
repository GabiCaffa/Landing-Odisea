-- v64 — La puerta busca al comprador, con lo justo.
--
-- El rol `puerta` (v63) sólo escaneaba. Cuando el QR no lee (pantalla rota, sin
-- batería) tiene que poder buscar al comprador por nombre, cédula, teléfono o
-- número de pedido y dejarlo pasar. Pero sin abrirle las ventas: admin y
-- operador bajan TODAS las entradas del evento con los datos de cada venta
-- (`is_staff()`); la puerta, no.
--
-- `buscar_entradas_puerta(evento, texto)`:
--   - sólo `is_puerta()` (admin, operador, puerta);
--   - pide al menos 3 caracteres y devuelve hasta 15 compras de ESE evento: no
--     sirve para listar a todos los compradores;
--   - devuelve las entradas de cada compra con el nombre, la cédula (para
--     mirarla contra la que muestran) y los últimos 3 números del teléfono.
--     Nunca el email ni el teléfono entero.
--   - Busca igual que la búsqueda del staff (`src/lib/puertaBuscar.ts`): sólo
--     números = cédula o teléfono que los contengan ("099…" también encuentra
--     "+59899…"); "#K7Q2XM" = el pedido; si no, todas las palabras del nombre,
--     sin tildes ni mayúsculas.
--
-- Requiere v59 y v63. Idempotente.

create or replace function public._plegar(p text)
returns text
language sql
immutable
as $$
  select translate(lower(coalesce(p, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc');
$$;

create or replace function public.buscar_entradas_puerta(p_evento uuid, p_texto text)
returns table (codigo text, delivery_id uuid, tipo text, numero integer, anulada boolean,
               usada_at timestamptz, nombre text, documento text, telefono text,
               pedido text, cantidad integer)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  t        text := trim(coalesce(p_texto, ''));
  solo_num boolean;
  dig      text;
  ped      text;
  q        text;
begin
  if not public.is_puerta() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  if char_length(t) < 3 or char_length(t) > 80 then
    return;
  end if;

  solo_num := t ~ '^[0-9 .+-]+$';
  dig := regexp_replace(t, '\D', '', 'g');
  ped := upper(ltrim(t, '#'));
  q := btrim(regexp_replace(public._plegar(t), '\s+', ' ', 'g'));

  return query
  with ventas as (
    select d.id,
           trim(d.first_name || ' ' || d.last_name) as nombre,
           coalesce(d.document_id, '') as documento,
           regexp_replace(coalesce(d.phone, ''), '\D', '', 'g') as tel,
           coalesce(d.order_code, '') as pedido,
           d.quantity
      from public.ticket_deliveries d
     where d.event_id = p_evento
       and exists (select 1 from public.entradas e where e.delivery_id = d.id)
       and case
             when solo_num then
               char_length(dig) >= 3 and (
                 regexp_replace(coalesce(d.document_id, ''), '\D', '', 'g') like '%' || dig || '%'
                 or regexp_replace(coalesce(d.phone, ''), '\D', '', 'g') like '%' || dig || '%'
                 or (dig like '0%' and char_length(dig) > 3
                     and regexp_replace(coalesce(d.phone, ''), '\D', '', 'g') like '%' || substr(dig, 2) || '%'))
             else
               (ped ~ '^[A-Z0-9]{6}$' and upper(coalesce(d.order_code, '')) = ped)
               or (char_length(replace(q, ' ', '')) >= 3 and not exists (
                     select 1 from unnest(string_to_array(q, ' ')) as w(palabra)
                      where w.palabra <> ''
                        and position(w.palabra in public._plegar(d.first_name || ' ' || d.last_name)) = 0))
           end
  ),
  elegidas as (
    select v.*,
           exists (select 1 from public.entradas e
                    where e.delivery_id = v.id and not e.anulada and e.usada_at is null) as con_libres
      from ventas v
     order by 7 desc, v.nombre
     limit 15
  )
  select e.codigo, e.delivery_id, e.tipo, e.numero, e.anulada, e.usada_at,
         x.nombre, x.documento,
         case when x.tel <> '' then '··· ' || right(x.tel, 3) else '' end,
         x.pedido, x.quantity
    from elegidas x
    join public.entradas e on e.delivery_id = x.id
   order by x.con_libres desc, x.nombre, e.numero;
end;
$$;
revoke all on function public.buscar_entradas_puerta(uuid, text) from public, anon;
grant execute on function public.buscar_entradas_puerta(uuid, text) to authenticated;
