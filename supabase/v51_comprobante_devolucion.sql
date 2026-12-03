-- v51 — Comprobante de la DEVOLUCIÓN.
--
-- v50 anota cuándo, cuánto y cómo se devolvió una venta, pero no la prueba: la
-- captura de la transferencia que el staff le hizo al cliente. Ahora se guarda
-- en la venta, igual que el comprobante de pago (v39): en el bucket PRIVADO
-- `comprobantes` (sólo staff, URLs firmadas de 5 minutos), con la ruta en la
-- fila y no una URL pública.
--
-- Columna aparte y no una fila más de `delivery_receipts` (v45): ésos son los
-- pagos QUE ENTRARON, y la cuenta de "cuánto se cobró" no puede mezclarse con
-- la plata que salió.
--
-- Deshacer la devolución NO borra el comprobante (el trigger de v50 limpia
-- fecha, monto, nota y origen, pero esta columna no la toca): es la prueba de
-- una transferencia que existió, y un click de "deshacer" no puede tirarla.
-- Si se vuelve a marcar como devuelta, el comprobante sigue ahí.
--
-- Idempotente: se puede correr más de una vez. Necesita v39 (bucket) y v50.

alter table public.ticket_deliveries add column if not exists refund_receipt_path text;

comment on column public.ticket_deliveries.refund_receipt_path is
  'v51: ruta en el bucket privado comprobantes de la transferencia de la devolución.';
