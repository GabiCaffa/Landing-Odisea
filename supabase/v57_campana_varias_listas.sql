-- ════════════════════════════════════════════════════════════════════════════
-- v57 — Campañas a VARIAS listas juntas, sin repetidos.
-- ════════════════════════════════════════════════════════════════════════════
--
-- Hasta v56 una campaña iba a UNA lista: los registrados, los compradores de la
-- web o la base importada por ciudad. Para llegar a más gente con la fecha de
-- una ciudad hay que juntarlas: la base de Colonia + los registrados del
-- departamento de Colonia + los que compraron Navidad Colonia en la web.
--
-- - Audiencia nueva: { "tipo": "mixta", "fuentes": ["registrados", "compradores",
--   "base"], "deptos": [...], "eventos": [...], "lugares": [...] }.
--   Cada fuente con su filtro: registrados por departamento del perfil
--   (`deptos`, vacío = todos), compradores por evento (`eventos`) y la base por
--   ciudad (`lugares`). Un email que aparece en varias recibe UN mail.
-- - `desglose_audiencia` dice cuántos aporta cada lista, para mostrar los
--   repetidos antes de mandar.
-- - `departamentos_registrados` lista los departamentos con cuántos registrados.
-- - Las campañas viejas (tipo registrados/compradores/todos/carritos/base) se
--   resuelven igual que antes. Carritos sigue yendo solo: cada mail lleva los
--   datos de su pedido.
--
-- Las columnas de `_candidatos_campana` no cambian, así que se reemplaza sin
-- tocar `proximos_de_campana`, `contar_audiencia` ni `anotar_envios_campana`.
--
-- Requiere v54, v55 y v56. Idempotente.

-- ─── Cada fuente por separado (sin juntar) ──────────────────────────────────
create or replace function public._fuentes_campana(p_audiencia jsonb)
returns table (fuente text, email text, nombre text, prioridad integer,
               evento text, fecha date, slug text, pedido text, creado timestamptz)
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
           ) as eventos,
           coalesce(
             (select array_agg(value) from jsonb_array_elements_text(coalesce(p_audiencia->'lugares', '[]'::jsonb))),
             '{}'::text[]
           ) as lugares,
           coalesce(
             (select array_agg(value) from jsonb_array_elements_text(coalesce(p_audiencia->'deptos', '[]'::jsonb))),
             '{}'::text[]
           ) as deptos,
           case coalesce(p_audiencia->>'tipo', '')
             when 'mixta' then coalesce(
               (select array_agg(value) from jsonb_array_elements_text(coalesce(p_audiencia->'fuentes', '[]'::jsonb))),
               '{}'::text[])
             when 'todos' then array['registrados', 'compradores']
             else array[coalesce(p_audiencia->>'tipo', '')]
           end as tipos
  ),
  registrados as (
    select 'registrados'::text as fuente, lower(trim(p.email)) as email, p.first_name as nombre, 1 as prioridad,
           null::text as evento, null::date as fecha, null::text as slug, null::text as pedido,
           null::timestamptz as creado
    from public.profiles p, params
    where 'registrados' = any(params.tipos)
      -- El filtro por departamento sólo existe en la audiencia mixta.
      and (params.tipo <> 'mixta' or cardinality(params.deptos) = 0
           or coalesce(nullif(trim(p.state), ''), '') = any(params.deptos))
  ),
  compradores as (
    select 'compradores', lower(trim(d.email)), d.first_name, 2, null::text, null::date, null::text, null::text,
           null::timestamptz
    from public.ticket_deliveries d, params
    where 'compradores' = any(params.tipos)
      and d.status in ('pending', 'sent')
      and (cardinality(params.eventos) = 0 or d.event_id = any(params.eventos))
  ),
  carritos as (
    select 'carritos', lower(trim(d.email)), d.first_name, 1, ev.name, ev.date::date, ev.slug, d.order_code,
           d.created_at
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
  base as (
    select 'base', c.email, c.nombre, 3, null::text, null::date, null::text, null::text, null::timestamptz
    from public.mail_contactos c, params
    where 'base' = any(params.tipos)
      and (cardinality(params.lugares) = 0 or c.lugares && params.lugares)
  ),
  juntos as (
    select * from registrados
    union all select * from compradores
    union all select * from carritos
    union all select * from base
  )
  select j.*
  from juntos j
  where j.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and not exists (select 1 from public.mail_bajas b where b.email = j.email);
$$;
revoke all on function public._fuentes_campana(jsonb) from public, anon, authenticated;

-- ─── La lista que se manda: un mail por email ───────────────────────────────
-- Mismas columnas que v55/v56: el nombre del perfil gana sobre el de una venta,
-- y el de una venta sobre el de la planilla; en carritos, el pedido más nuevo.
create or replace function public._candidatos_campana(p_audiencia jsonb)
returns table (email text, nombre text, evento text, fecha date, slug text, pedido text)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (f.email) f.email, f.nombre, f.evento, f.fecha, f.slug, f.pedido
  from public._fuentes_campana(p_audiencia) f
  order by f.email, f.prioridad, f.creado desc nulls last;
$$;
revoke all on function public._candidatos_campana(jsonb) from public, anon, authenticated;

-- ─── Cuántos aporta cada lista (para ver los repetidos antes de mandar) ─────
create or replace function public.desglose_audiencia(p_audiencia jsonb)
returns table (fuente text, cantidad integer)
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
    select f.fuente, count(distinct f.email)::int
    from public._fuentes_campana(p_audiencia) f
    group by f.fuente;
end;
$$;
revoke all on function public.desglose_audiencia(jsonb) from public, anon;
grant execute on function public.desglose_audiencia(jsonb) to authenticated;

-- ─── Departamentos de los registrados, con cuántos hay en cada uno ──────────
-- '' = el perfil no tiene departamento cargado (los anteriores a v3).
create or replace function public.departamentos_registrados()
returns table (departamento text, cantidad integer)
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
    select coalesce(nullif(trim(p.state), ''), '') as d, count(distinct lower(trim(p.email)))::int
    from public.profiles p
    where lower(trim(p.email)) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
      and not exists (select 1 from public.mail_bajas b where b.email = lower(trim(p.email)))
    group by 1
    order by 2 desc, 1;
end;
$$;
revoke all on function public.departamentos_registrados() from public, anon;
grant execute on function public.departamentos_registrados() to authenticated;
