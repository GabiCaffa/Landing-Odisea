-- ════════════════════════════════════════════════════════════════════════════
-- v55 — Carritos abandonados: volver de "Por enviar" y audiencia en Campañas.
-- ════════════════════════════════════════════════════════════════════════════
--
-- 1) Volver de "Por enviar" a "Por confirmar". Pasa cuando se tocó "Confirmar
--    pago" por error o el comprobante no era bueno. La base ya lo dejaba; lo
--    que faltaba es que deje de parecer una venta: se borra `confirmed_at`.
--    De "Enviadas" no se vuelve desde el panel (las entradas ya salieron).
--
-- 2) Audiencia "carritos" en las campañas (v54): los pedidos que el staff pasó
--    A MANO a "Carrito abandonado" (`no_enviada`, v53), de los eventos elegidos.
--    No hay corte por horas a propósito: quién abandonó lo decide el staff.
--    - Sale con los datos de SU pedido ({{evento}}, {{fecha}}, {{link}},
--      {{pedido}}). Con dos carritos, el más nuevo.
--    - Quedan afuera los que ya compraron para ese evento (venta confirmada) y,
--      salvo que la campaña diga lo contrario, los que ya recibieron un mail
--      de recupero (`recovery_count > 0`, el mismo registro que la pestaña).
--    - Al mandar, el pedido queda marcado como "mail enviado", igual que desde
--      la pestaña: los dos caminos no se repiten entre sí.
--
-- Requiere v53 y v54. Idempotente.

-- ─── 1) Reglas de estado (v40/v53) + volver de Por enviar ─────────────────
create or replace function public.ticket_deliveries_estados()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'sent' and old.status in ('por_confirmar', 'no_enviada', 'vencido') then
      raise exception 'Primero confirmá el pago: un pedido sin confirmar no se puede marcar como enviado.'
        using errcode = 'P0001';
    end if;
    if new.status = 'pending' and old.status in ('por_confirmar', 'no_enviada', 'vencido') then
      new.confirmed_at := now();
    end if;
    -- v55: vuelve a estar sin confirmar → deja de contar como venta.
    if new.status in ('por_confirmar', 'no_enviada') and old.status in ('pending', 'sent') then
      new.confirmed_at := null;
    end if;
  end if;
  if tg_op = 'INSERT' and new.status in ('pending', 'sent') and new.confirmed_at is null then
    new.confirmed_at := now();
  end if;
  if new.status = 'sent' and new.sent_at is null then
    new.sent_at := now();
  end if;
  if new.status <> 'sent' then
    new.sent_at := null;
  end if;
  return new;
end;
$$;

-- ─── 2) Audiencia de carritos ──────────────────────────────────────────────
-- Cambian las columnas que devuelven: hay que borrarlas y crearlas de nuevo
-- (un `create or replace` no puede cambiar el tipo de salida).
drop function if exists public.proximos_de_campana(uuid, integer);
drop function if exists public.contar_audiencia(jsonb);
drop function if exists public._candidatos_campana(jsonb);

create function public._candidatos_campana(p_audiencia jsonb)
returns table (email text, nombre text, evento text, fecha date, slug text, pedido text)
language sql
stable
security definer
set search_path = public
as $$
  with params as (
    select coalesce(p_audiencia->>'tipo', '') as tipo,
           coalesce((p_audiencia->>'incluirAvisados')::boolean, false) as incluir_avisados,
           coalesce(
             (select array_agg(value::uuid) from jsonb_array_elements_text(coalesce(p_audiencia->'eventos', '[]'::jsonb))),
             '{}'::uuid[]
           ) as eventos
  ),
  registrados as (
    select lower(trim(p.email)) as email, p.first_name as nombre, 1 as prioridad,
           null::text as evento, null::date as fecha, null::text as slug, null::text as pedido,
           null::timestamptz as creado
    from public.profiles p, params
    where params.tipo in ('registrados', 'todos')
  ),
  compradores as (
    select lower(trim(d.email)), d.first_name, 2, null::text, null::date, null::text, null::text, null::timestamptz
    from public.ticket_deliveries d, params
    where params.tipo in ('compradores', 'todos')
      and d.status in ('pending', 'sent')
      and (cardinality(params.eventos) = 0 or d.event_id = any(params.eventos))
  ),
  carritos as (
    select lower(trim(d.email)), d.first_name, 1, ev.name, ev.date::date, ev.slug, d.order_code, d.created_at
    from public.ticket_deliveries d
    join public.events ev on ev.id = d.event_id
    cross join params
    where params.tipo = 'carritos'
      and d.status = 'no_enviada'
      and (cardinality(params.eventos) = 0 or d.event_id = any(params.eventos))
      and (params.incluir_avisados or d.recovery_count = 0)
      -- Ya compró para ese evento: no se le dice que le quedó a medias.
      and not exists (
        select 1 from public.ticket_deliveries o
        where o.event_id = d.event_id
          and o.status in ('pending', 'sent')
          and lower(trim(o.email)) = lower(trim(d.email))
      )
  ),
  juntos as (
    select * from registrados union all select * from compradores union all select * from carritos
  )
  select distinct on (j.email) j.email, j.nombre, j.evento, j.fecha, j.slug, j.pedido
  from juntos j
  where j.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and not exists (select 1 from public.mail_bajas b where b.email = j.email)
  order by j.email, j.prioridad, j.creado desc nulls last;
$$;
revoke all on function public._candidatos_campana(jsonb) from public, anon, authenticated;

create function public.contar_audiencia(p_audiencia jsonb)
returns table (destinatarios integer, bajas integer)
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
    select (select count(*)::int from public._candidatos_campana(p_audiencia)),
           (select count(*)::int from public.mail_bajas);
end;
$$;
revoke all on function public.contar_audiencia(jsonb) from public, anon;
grant execute on function public.contar_audiencia(jsonb) to authenticated;

create function public.proximos_de_campana(p_campana uuid, p_limite integer default 100)
returns table (email text, nombre text, firma text, evento text, fecha date, slug text, pedido text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_audiencia jsonb;
begin
  if not public.is_staff() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  select audiencia into v_audiencia from public.mail_campanas where id = p_campana;
  if v_audiencia is null then
    return;
  end if;
  return query
    select c.email, c.nombre, public._firma_baja(c.email), c.evento, c.fecha, c.slug, c.pedido
    from public._candidatos_campana(v_audiencia) c
    where not exists (
      select 1 from public.mail_campana_envios e
      where e.campana_id = p_campana and e.email = c.email
    )
    order by c.email
    limit greatest(1, least(coalesce(p_limite, 100), 500));
end;
$$;
revoke all on function public.proximos_de_campana(uuid, integer) from public, anon;
grant execute on function public.proximos_de_campana(uuid, integer) to authenticated;

-- Anota lo que salió. En una campaña de carritos, además marca los pedidos
-- como "mail de recupero enviado" (v53). `security invoker`: decide la RLS.
create or replace function public.anotar_envios_campana(p_campana uuid, p_emails text[], p_terminada boolean default false)
returns integer
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  v_total integer;
  v_audiencia jsonb;
  v_eventos uuid[];
begin
  insert into public.mail_campana_envios (campana_id, email)
  select p_campana, lower(trim(e)) from unnest(coalesce(p_emails, '{}')) as e
  on conflict do nothing;

  select audiencia into v_audiencia from public.mail_campanas where id = p_campana;
  if v_audiencia->>'tipo' = 'carritos' and cardinality(coalesce(p_emails, '{}')) > 0 then
    v_eventos := coalesce(
      (select array_agg(value::uuid) from jsonb_array_elements_text(coalesce(v_audiencia->'eventos', '[]'::jsonb))),
      '{}'::uuid[]
    );
    update public.ticket_deliveries d
       set recovery_sent_at = now(), recovery_count = d.recovery_count + 1
     where d.status = 'no_enviada'
       and lower(trim(d.email)) = any (select lower(trim(e)) from unnest(p_emails) as e)
       and (cardinality(v_eventos) = 0 or d.event_id = any(v_eventos));
  end if;

  select count(*)::int into v_total from public.mail_campana_envios where campana_id = p_campana;
  update public.mail_campanas
     set enviados = v_total,
         terminada_at = case when p_terminada then coalesce(terminada_at, now()) else terminada_at end
   where id = p_campana;
  return v_total;
end;
$$;
revoke all on function public.anotar_envios_campana(uuid, text[], boolean) from public, anon;
grant execute on function public.anotar_envios_campana(uuid, text[], boolean) to authenticated;
