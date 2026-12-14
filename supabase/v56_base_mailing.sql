-- ════════════════════════════════════════════════════════════════════════════
-- v56 — La base de compradores para el mailing, por ciudad.
-- ════════════════════════════════════════════════════════════════════════════
--
-- La planilla "Base de datos ODISEA" junta los compradores de años de fiestas
-- (una hoja por lugar: Colonia, Paysandú, Nueva Helvecia…). Ahora vive en la
-- base para mandarle campañas desde el panel (pestaña Mails), eligiendo a qué
-- ciudades y qué evento se promociona.
--
--   mail_contactos   un contacto por email, con los lugares donde compró
--
-- - Se importa desde el panel (el .xlsx). Los mails con el dominio mal escrito
--   (gamil.com, gmail.con…) llegan ya corregidos: lo hace el panel
--   (`src/lib/mailContactos.ts`).
-- - Importar otra vez SUMA: los lugares se juntan y las compras se quedan con
--   el número más alto, así correr la misma planilla dos veces no cambia nada.
-- - Audiencia nueva en las campañas: { "tipo": "base", "lugares": [...] }
--   (vacío = toda la base). Las bajas de v54 se respetan como siempre.
-- - Sólo `is_staff()` (admin y operador): son datos de compradores.
--
-- Requiere v54 y v55. Idempotente.

create table if not exists public.mail_contactos (
  email      text primary key
             check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nombre     text not null default '',
  lugares    text[] not null default '{}',
  compras    integer not null default 0,
  origen     text not null default 'planilla',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mail_contactos_lugares_idx on public.mail_contactos using gin (lugares);

alter table public.mail_contactos enable row level security;
drop policy if exists mail_contactos_staff on public.mail_contactos;
create policy mail_contactos_staff on public.mail_contactos
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, insert, update, delete on public.mail_contactos to authenticated;
revoke all on public.mail_contactos from anon;

-- ─── Importar (de a tandas, desde el panel) ────────────────────────────────
-- p_filas: [{ "email", "nombre", "lugares": [...], "compras" }]
-- `security invoker`: la RLS decide (sólo staff).
create or replace function public.importar_mail_contactos(p_filas jsonb)
returns integer
language sql
volatile
security invoker
set search_path = public
as $$
  with filas as (
    select distinct on (lower(trim(f->>'email')))
           lower(trim(f->>'email')) as email,
           coalesce(f->>'nombre', '') as nombre,
           coalesce(
             (select array_agg(distinct l) from jsonb_array_elements_text(coalesce(f->'lugares', '[]'::jsonb)) as l),
             '{}'::text[]
           ) as lugares,
           coalesce((f->>'compras')::int, 0) as compras
    from jsonb_array_elements(coalesce(p_filas, '[]'::jsonb)) as f
    where lower(trim(f->>'email')) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  hecho as (
    insert into public.mail_contactos as c (email, nombre, lugares, compras)
    select email, nombre, lugares, compras from filas
    on conflict (email) do update set
      nombre     = case when excluded.nombre <> '' then excluded.nombre else c.nombre end,
      lugares    = (select array_agg(distinct l order by l) from unnest(c.lugares || excluded.lugares) as l),
      compras    = greatest(c.compras, excluded.compras),
      updated_at = now()
    returning 1
  )
  select count(*)::int from hecho;
$$;
revoke all on function public.importar_mail_contactos(jsonb) from public, anon;
grant execute on function public.importar_mail_contactos(jsonb) to authenticated;

-- Cuántos hay por lugar (para elegir a quién mandar). Los dados de baja no cuentan.
create or replace function public.lugares_mail_contactos()
returns table (lugar text, contactos integer)
language sql
stable
security invoker
set search_path = public
as $$
  select l, count(*)::int
  from public.mail_contactos c, unnest(c.lugares) as l
  where not exists (select 1 from public.mail_bajas b where b.email = c.email)
  group by l
  order by count(*) desc, l;
$$;
revoke all on function public.lugares_mail_contactos() from public, anon;
grant execute on function public.lugares_mail_contactos() to authenticated;

-- ─── Audiencia "base" (mismas columnas que v55: alcanza con reemplazarla) ──
create or replace function public._candidatos_campana(p_audiencia jsonb)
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
           ) as eventos,
           coalesce(
             (select array_agg(value) from jsonb_array_elements_text(coalesce(p_audiencia->'lugares', '[]'::jsonb))),
             '{}'::text[]
           ) as lugares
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
      and not exists (
        select 1 from public.ticket_deliveries o
        where o.event_id = d.event_id
          and o.status in ('pending', 'sent')
          and lower(trim(o.email)) = lower(trim(d.email))
      )
  ),
  base as (
    select c.email, c.nombre, 3, null::text, null::date, null::text, null::text, null::timestamptz
    from public.mail_contactos c, params
    where params.tipo = 'base'
      and (cardinality(params.lugares) = 0 or c.lugares && params.lugares)
  ),
  juntos as (
    select * from registrados
    union all select * from compradores
    union all select * from carritos
    union all select * from base
  )
  select distinct on (j.email) j.email, j.nombre, j.evento, j.fecha, j.slug, j.pedido
  from juntos j
  where j.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and not exists (select 1 from public.mail_bajas b where b.email = j.email)
  order by j.email, j.prioridad, j.creado desc nulls last;
$$;
revoke all on function public._candidatos_campana(jsonb) from public, anon, authenticated;
