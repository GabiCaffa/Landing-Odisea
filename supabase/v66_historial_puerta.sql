-- v66 — El historial de la puerta queda guardado, con buscador.
--
-- Las "últimas lecturas" de la Puerta (v59) vivían en la pantalla de cada
-- celular: 15 y se perdían al recargar, y un celular no veía lo del otro. Ahora
-- cada movimiento queda en `puerta_movimientos`:
--
--   - cada lectura (escaneo, código pegado o "Dejar pasar" desde la búsqueda),
--     con su resultado: entra, ya usada, anulada, otro evento, cancelado, no existe;
--   - cada "Deshacer".
--
-- Con quién lo hizo (`por`, `por_nombre`) y a qué hora. Lo anotan las mismas
-- funciones de la puerta (`validar_entrada`, `deshacer_ingreso`): nadie escribe
-- la tabla directo, así que no se puede borrar ni inventar un movimiento.
--
-- Se lee con `historial_puerta(evento, texto, límite)`, sólo `is_puerta()`
-- (admin, operador, puerta): por nombre del titular, de quién lo hizo o el
-- código de la entrada, sin tildes.
--
-- `validar_entrada` suma un tercer parámetro opcional, `p_origen` ('qr',
-- 'codigo', 'lista'): de dónde vino la lectura. Con dos parámetros sigue
-- andando igual (el front viejo).
--
-- Requiere v59, v63 y v64 (`_plegar`). Idempotente.

create table if not exists public.puerta_movimientos (
  id             bigint generated always as identity primary key,
  event_id       uuid references public.events(id) on delete cascade,
  codigo         text,
  accion         text not null check (accion in ('lectura', 'deshacer')),
  origen         text not null default 'qr' check (origen in ('qr', 'codigo', 'lista')),
  resultado      text not null,
  evento_entrada text,
  titular        text,
  tipo           text,
  numero         integer,
  de             integer,
  por            uuid default auth.uid(),
  por_nombre     text,
  created_at     timestamptz not null default now()
);

create index if not exists puerta_movimientos_evento_idx
  on public.puerta_movimientos (event_id, created_at desc);

comment on table public.puerta_movimientos is
  'Cada lectura y deshacer de la puerta (v66). La escriben validar_entrada y deshacer_ingreso.';

alter table public.puerta_movimientos enable row level security;
drop policy if exists puerta_movimientos_select on public.puerta_movimientos;
create policy puerta_movimientos_select on public.puerta_movimientos
  for select to authenticated using (public.is_puerta());
revoke insert, update, delete on public.puerta_movimientos from anon, authenticated;

-- Nombre de quien está en la puerta (para el historial).
create or replace function public._nombre_de_quien()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '')
    from public.profiles p where p.id = auth.uid();
$$;
revoke all on function public._nombre_de_quien() from public, anon;

-- ─── validar_entrada, igual que v63 + anota el movimiento ──────────────────
drop function if exists public.validar_entrada(text, uuid);

create or replace function public.validar_entrada(p_codigo text, p_evento uuid default null, p_origen text default 'qr')
returns table (resultado text, evento text, fecha date, titular text, tipo text,
               numero integer, de integer, usada_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  r       record;
  v_usada timestamptz;
  v_res   text;
  v_orig  text := case when p_origen in ('qr', 'codigo', 'lista') then p_origen else 'qr' end;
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
    insert into public.puerta_movimientos (event_id, codigo, accion, origen, resultado, por_nombre)
    values (p_evento, left(trim(coalesce(p_codigo, '')), 120), 'lectura', v_orig, 'no_existe', public._nombre_de_quien());
    return query select 'no_existe'::text, null::text, null::date, null::text, null::text,
                        null::integer, null::integer, null::timestamptz;
    return;
  end if;

  v_usada := r.usada_at;
  if r.ev_status = 'cancelado' then
    v_res := 'evento_cancelado';
  elsif r.anulada or r.status not in ('pending', 'sent') then
    v_res := 'anulada';
  elsif p_evento is not null and r.event_id <> p_evento then
    v_res := 'otro_evento';
  else
    -- Atómico: si dos celulares escanean el mismo QR a la vez, gana uno solo.
    update public.entradas
       set usada_at = now(), usada_por = auth.uid()
     where id = r.id and usada_at is null
    returning entradas.usada_at into v_usada;
    if v_usada is null then
      select en.usada_at into v_usada from public.entradas en where en.id = r.id;
      v_res := 'ya_usada';
    else
      v_res := 'valida';
    end if;
  end if;

  insert into public.puerta_movimientos
    (event_id, codigo, accion, origen, resultado, evento_entrada, titular, tipo, numero, de, por_nombre)
  values
    (coalesce(p_evento, r.event_id), lower(trim(p_codigo)), 'lectura', v_orig, v_res, r.evento,
     r.titular, r.tipo, r.numero, r.quantity, public._nombre_de_quien());

  return query select v_res, r.evento, r.fecha, r.titular, r.tipo, r.numero, r.quantity, v_usada;
end;
$$;
revoke all on function public.validar_entrada(text, uuid, text) from public, anon;
grant execute on function public.validar_entrada(text, uuid, text) to authenticated;

-- ─── deshacer_ingreso, igual que v63 + anota el movimiento ─────────────────
create or replace function public.deshacer_ingreso(p_codigo text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if not public.is_puerta() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  update public.entradas set usada_at = null, usada_por = null
   where codigo = lower(trim(p_codigo)) and usada_at is not null
  returning id, event_id, delivery_id, tipo, numero into r;
  if not found then
    return false;
  end if;
  insert into public.puerta_movimientos
    (event_id, codigo, accion, origen, resultado, evento_entrada, titular, tipo, numero, de, por_nombre)
  select r.event_id, lower(trim(p_codigo)), 'deshacer', 'qr', 'deshecho', ev.name,
         trim(d.first_name || ' ' || d.last_name), r.tipo, r.numero, d.quantity, public._nombre_de_quien()
    from public.ticket_deliveries d join public.events ev on ev.id = r.event_id
   where d.id = r.delivery_id;
  return true;
end;
$$;
revoke all on function public.deshacer_ingreso(text) from public, anon;
grant execute on function public.deshacer_ingreso(text) to authenticated;

-- ─── Leer el historial ─────────────────────────────────────────────────────
create or replace function public.historial_puerta(p_evento uuid, p_texto text default '', p_limite integer default 100)
returns table (id bigint, creado timestamptz, accion text, origen text, resultado text, codigo text,
               evento_entrada text, titular text, tipo text, numero integer, de integer, por_nombre text)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  q text := btrim(regexp_replace(public._plegar(coalesce(p_texto, '')), '\s+', ' ', 'g'));
begin
  if not public.is_puerta() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return query
    select m.id, m.created_at, m.accion, m.origen, m.resultado, m.codigo, m.evento_entrada,
           m.titular, m.tipo, m.numero, m.de, m.por_nombre
      from public.puerta_movimientos m
     where m.event_id = p_evento
       and (q = ''
            or m.codigo like q || '%'
            or not exists (
                 select 1 from unnest(string_to_array(q, ' ')) as w(palabra)
                  where w.palabra <> ''
                    and position(w.palabra in public._plegar(coalesce(m.titular, '') || ' ' || coalesce(m.por_nombre, ''))) = 0))
     order by m.created_at desc, m.id desc
     limit least(greatest(coalesce(p_limite, 100), 1), 500);
end;
$$;
revoke all on function public.historial_puerta(uuid, text, integer) from public, anon;
grant execute on function public.historial_puerta(uuid, text, integer) to authenticated;
