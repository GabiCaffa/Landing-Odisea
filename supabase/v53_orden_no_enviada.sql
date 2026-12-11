-- ════════════════════════════════════════════════════════════════════════════
-- ODÍSEA · v53: "Orden no enviada" + mail de recuperación del carrito
-- ════════════════════════════════════════════════════════════════════════════
--
-- El problema: gente que arma el pedido en la web, toca "Enviar por WhatsApp"
-- (ahí nace el pedido `por_confirmar`, v40) y después nunca manda el mensaje
-- ni el comprobante. Hasta acá el staff los borraba.
--
-- Ahora, en vez de borrarlos, el staff los pasa A MANO a `no_enviada` y desde
-- esa lista les manda un mail genérico ("seguí con tu compra") por Resend
-- (función de Vercel `api/recuperar-carritos.js`).
--
--   1. `status` acepta 'no_enviada'.
--   2. Se comporta como un pedido sin confirmar: no cuenta como venta, no gasta
--      cupo de promo ni de lote (esas funciones ya miran sólo pending/sent), y
--      no se puede marcar como enviado sin confirmar el pago antes.
--      Si la persona termina pagando, "Confirmar pago" lo pasa a Por enviar
--      igual que desde Por confirmar.
--   3. `recovery_sent_at` / `recovery_count`: cuándo se le mandó el último mail
--      de recuperación y cuántos van. Es lo que evita mandarle el mismo mail
--      dos veces sin querer.
--   4. `marcar_recupero_enviado(ids)`: lo llama la función de Vercel después de
--      que Resend aceptó los mails. SECURITY INVOKER: corre con la sesión del
--      staff que tocó el botón, así que la RLS de siempre (is_staff) decide.
--
-- Idempotente: se puede correr dos veces.
-- ════════════════════════════════════════════════════════════════════════════

-- 1) Estado nuevo
alter table public.ticket_deliveries drop constraint if exists ticket_deliveries_status_check;
alter table public.ticket_deliveries
  add constraint ticket_deliveries_status_check
  check (status in ('por_confirmar', 'no_enviada', 'pending', 'sent', 'vencido', 'devuelto'));

-- 2) Las reglas de estado de v40, con `no_enviada` en la misma bolsa que
--    `por_confirmar` y `vencido`. Igual a la de v40 salvo esas dos listas.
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

-- 3) Registro del mail de recuperación
alter table public.ticket_deliveries
  add column if not exists recovery_sent_at timestamptz,
  add column if not exists recovery_count integer not null default 0;

comment on column public.ticket_deliveries.recovery_sent_at is
  'v53: cuándo se le mandó el último mail de recuperación del carrito.';
comment on column public.ticket_deliveries.recovery_count is
  'v53: cuántos mails de recuperación se le mandaron.';

-- 4) Marcar los enviados (lo llama api/recuperar-carritos.js)
create or replace function public.marcar_recupero_enviado(p_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_n integer;
begin
  update public.ticket_deliveries
     set recovery_sent_at = now(),
         recovery_count = recovery_count + 1
   where id = any(p_ids)
     and status = 'no_enviada';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.marcar_recupero_enviado(uuid[]) from public, anon;
grant execute on function public.marcar_recupero_enviado(uuid[]) to authenticated;

-- Para revisar después de correrla:
--   select status, count(*) from public.ticket_deliveries group by status;
