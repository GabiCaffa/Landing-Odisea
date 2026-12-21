import { supabase } from "@/lib/supabase";
import { traerTodo } from "@/lib/traerTodo";

/**
 * Entregas de entradas: clientes cargados a mano a los que hay que enviarles
 * (o ya se les envió) las entradas por mail, agrupados por evento. No tiene
 * nada que ver con los perfiles de usuarios (tabla public.ticket_deliveries,
 * sólo admin vía RLS). Ver supabase/v9_ticket_deliveries.sql.
 */

/**
 * Estados de una venta (v40). `pending` y `sent` son los de siempre (v9);
 * `por_confirmar` y `vencido` son de los pedidos que registra la web.
 *
 * - `por_confirmar`: el cliente tocó "Enviar" en la web. NO es una venta:
 *   nadie vio el comprobante.
 * - `pending`: "pendiente de enviar". El staff vio el comprobante.
 * - `sent`: se mandaron las entradas.
 * - `vencido`: lo usaba el vencimiento a las 48 hs, que se sacó en v41. Queda
 *   por si hay filas viejas; ninguna pasa sola a este estado.
 * - `devuelto` (v50): se le devolvió la plata (un evento cancelado, o una
 *   devolución suelta). Deja de contar como venta en todos lados.
 * - `no_enviada` (v53): un pedido de la web que nunca mandó el mensaje ni el
 *   comprobante. Lo pasa el staff A MANO desde Por confirmar, y desde ahí se le
 *   manda el mail de recuperación del carrito. Sigue sin ser una venta.
 */
export type DeliveryStatus = "por_confirmar" | "no_enviada" | "pending" | "sent" | "vencido" | "devuelto";

/** Un pedido de la web todavía sin pago visto: se confirma, no se envía. */
export const sinConfirmar = (s: DeliveryStatus) => s === "por_confirmar" || s === "no_enviada" || s === "vencido";

export const ESTADO_LABEL: Record<DeliveryStatus, string> = {
  por_confirmar: "Por confirmar",
  no_enviada: "Carrito abandonado",
  pending: "Por enviar",
  sent: "Enviada",
  vencido: "Vencido",
  devuelto: "Devuelta",
};

/**
 * Venta confirmada: el pago se vio. Es lo único que cuenta como recaudación,
 * como "ya compró" en la ficha de un usuario y para los cupos de promo.
 */
export const esConfirmada = (d: { status: DeliveryStatus }) =>
  d.status === "pending" || d.status === "sent";

/** Origen de una fila de ventas: la cargó el staff, la registró la web o es una invitación (v61). */
export type OrigenVenta = "manual" | "web" | "invitacion";

/**
 * Una VENTA de verdad: confirmada y que no sea una invitación (v61). Lo que
 * cuenta compras o entradas vendidas (Excel, Historia, "ya compró") usa esto;
 * una invitación tiene QR pero nadie la pagó.
 */
export const esVenta = (d: { status: DeliveryStatus; origin: OrigenVenta }) =>
  esConfirmada(d) && d.origin !== "invitacion";

/**
 * Una línea del desglose: qué tipo de entrada compró y a qué precio (v18).
 * `unitPrice` es lo que se cobró en su momento, no el precio de hoy.
 */
export interface DeliveryTicketLine {
  ticketTypeId: string;
  /** Nombre del catálogo, embebido para no resolverlo en cada pantalla. */
  name: string;
  quantity: number;
  unitPrice: number;
  /**
   * Promo del catálogo que se aplicó en esta línea (v24). Es lo que cuenta
   * para el cupo de la promo: una venta cargada sin esto no descuenta cupo.
   */
  promoId?: string;
  /** Nombre de esa promo, embebido (`ticket_promos(name)`). */
  promoName?: string;
}

export interface TicketDelivery {
  id: string;
  eventId: string;
  /** Si la compra es de un usuario registrado, su id de perfil. null si es manual. */
  userId?: string;
  firstName: string;
  lastName: string;
  birthDate?: string;
  country?: string;
  state?: string;
  documentId?: string;
  phone?: string; // E.164
  email: string;
  quantity: number;
  value: number; // total pagado
  /** Desglose por tipo de entrada. Vacío en las entregas cargadas antes de v18. */
  tickets: DeliveryTicketLine[];
  status: DeliveryStatus;
  sentAt?: string;
  notes?: string;
  /** Ruta del comprobante en el bucket privado `comprobantes` (v39). */
  receiptPath?: string;
  /** SHA-256 del archivo del comprobante, para avisar si se carga dos veces (v39). */
  receiptHash?: string;
  /** Número de pedido de la web ("K7Q2XM", v40). */
  orderCode?: string;
  /** `web` = lo registró el sitio; `manual` = lo cargó el staff (v40); `invitacion` = QR sin compra (v61). */
  origin: OrigenVenta;
  createdAt: string;
  /** Devolución (v50): cuándo, cuánto, cómo y de qué estado venía. */
  refundedAt?: string;
  refundAmount?: number;
  refundNote?: string;
  refundFrom?: DeliveryStatus;
  /** Comprobante de la transferencia de la devolución (v51). */
  refundReceiptPath?: string;
  /** Último mail de recuperación del carrito y cuántos van (v53). */
  recoverySentAt?: string;
  recoveryCount: number;
  /** Ticketera (v59): cuándo salió el último mail con los QR y cuántos van. */
  entradasMailAt?: string;
  entradasMailCount: number;
  /** Cuándo se le mandó la ubicación del evento por mail (v62). */
  ubicacionMailAt?: string;
  /** Foto de la cédula (v67), en el bucket privado `comprobantes`. */
  idPhotoPath?: string;
  /** Cuándo se comprobó la edad con la cédula (v67). */
  idCheckedAt?: string;
}

/** Campos editables al crear/actualizar una entrega. */
export interface DeliveryInput {
  eventId: string;
  userId?: string | null;
  firstName: string;
  lastName: string;
  birthDate?: string | null;
  country?: string | null;
  state?: string | null;
  documentId?: string | null;
  phone?: string | null;
  email: string;
  quantity: number;
  value: number;
  notes?: string | null;
  /**
   * Comprobante (v39). `undefined` = no tocar; `null` = quitarlo. Sólo se manda
   * a la base cuando viene, así que sin la migración corrida todo lo demás
   * sigue guardándose (mismo criterio que `stock_remaining` en v29).
   */
  receiptPath?: string | null;
  receiptHash?: string | null;
  /** Sólo al crear: `invitacion` para un QR sin compra (v61). Sin esto, la base pone `manual`. */
  origin?: OrigenVenta;
}

/** Fila de delivery_ticket_types con el catálogo embebido (`ticket_types(name)`). */
function lineFromDb(row: any): DeliveryTicketLine {
  const type = Array.isArray(row.ticket_types) ? row.ticket_types[0] : row.ticket_types;
  return {
    ticketTypeId: row.ticket_type_id,
    name: type?.name ?? "Entrada",
    quantity: row.quantity,
    unitPrice: Number(row.unit_price),
    promoId: row.promo_id ?? undefined,
    promoName:
      (Array.isArray(row.ticket_promos) ? row.ticket_promos[0] : row.ticket_promos)?.name ??
      undefined,
  };
}

function fromDb(row: any): TicketDelivery {
  return {
    id: row.id,
    eventId: row.event_id,
    userId: row.user_id ?? undefined,
    firstName: row.first_name,
    lastName: row.last_name,
    birthDate: row.birth_date ?? undefined,
    country: row.country ?? undefined,
    state: row.state ?? undefined,
    documentId: row.document_id ?? undefined,
    phone: row.phone ?? undefined,
    email: row.email,
    quantity: row.quantity,
    value: Number(row.value),
    tickets: (row.delivery_ticket_types ?? []).map(lineFromDb),
    status: row.status,
    sentAt: row.sent_at ?? undefined,
    notes: row.notes ?? undefined,
    receiptPath: row.receipt_path ?? undefined,
    receiptHash: row.receipt_hash ?? undefined,
    orderCode: row.order_code ?? undefined,
    // Sin v40 la columna no existe: todo lo cargado hasta ahí es manual.
    origin: row.origin === "web" || row.origin === "invitacion" ? row.origin : "manual",
    createdAt: row.created_at,
    refundedAt: row.refunded_at ?? undefined,
    refundAmount: row.refund_amount != null ? Number(row.refund_amount) : undefined,
    refundNote: row.refund_note ?? undefined,
    refundFrom: row.refund_from ?? undefined,
    refundReceiptPath: row.refund_receipt_path ?? undefined,
    recoverySentAt: row.recovery_sent_at ?? undefined,
    recoveryCount: Number(row.recovery_count ?? 0),
    entradasMailAt: row.entradas_mail_at ?? undefined,
    entradasMailCount: Number(row.entradas_mail_count ?? 0),
    ubicacionMailAt: row.ubicacion_mail_at ?? undefined,
    idPhotoPath: row.id_photo_path ?? undefined,
    idCheckedAt: row.id_checked_at ?? undefined,
  };
}

function toDb(input: Partial<DeliveryInput>): Record<string, any> {
  const out: Record<string, any> = {};
  if (input.eventId !== undefined) out.event_id = input.eventId;
  if (input.userId !== undefined) out.user_id = input.userId || null;
  if (input.firstName !== undefined) out.first_name = input.firstName;
  if (input.lastName !== undefined) out.last_name = input.lastName;
  if (input.birthDate !== undefined) out.birth_date = input.birthDate || null;
  if (input.country !== undefined) out.country = input.country || null;
  if (input.state !== undefined) out.state = input.state || null;
  if (input.documentId !== undefined) out.document_id = input.documentId || null;
  if (input.phone !== undefined) out.phone = input.phone || null;
  if (input.email !== undefined) out.email = input.email;
  if (input.quantity !== undefined) out.quantity = input.quantity;
  if (input.value !== undefined) out.value = input.value;
  if (input.notes !== undefined) out.notes = input.notes || null;
  if (input.receiptPath !== undefined) out.receipt_path = input.receiptPath || null;
  if (input.receiptHash !== undefined) out.receipt_hash = input.receiptHash || null;
  if (input.origin !== undefined) out.origin = input.origin;
  return out;
}

/** Sin la migración v39, la base no conoce las columnas del comprobante. */
function traducirError(message: string): string {
  if (/origin_check/i.test(message)) {
    return "Falta correr la migración v61 para mandar invitaciones.";
  }
  if (/receipt_(path|hash)/i.test(message)) {
    return "Falta correr la migración v39 para guardar el comprobante.";
  }
  if (/refund_receipt_path/i.test(message)) {
    return "Falta correr la migración v51 para guardar el comprobante de la devolución.";
  }
  if (/refund_|devuelto|status_check/i.test(message)) {
    return "Falta correr la migración v50 para marcar devoluciones.";
  }
  return message;
}

/**
 * Marca la venta como devuelta (v50), o corrige una que ya lo está. El monto
 * por defecto es el total de la venta; la nota dice cómo se devolvió (a qué
 * cuenta, quién la hizo). La base guarda de qué estado venía, para poder
 * deshacerla. El comprobante (v51) sólo viaja si se tocó: así, sin la
 * migración corrida, una devolución sin comprobante se sigue guardando.
 */
export async function marcarDevuelta(
  id: string,
  { monto, nota, comprobante }: { monto: number; nota?: string; comprobante?: string | null }
): Promise<{ ok: boolean; error?: string }> {
  const cambios: Record<string, unknown> = {
    status: "devuelto",
    refund_amount: monto,
    refund_note: nota?.trim() || null,
  };
  if (comprobante !== undefined) cambios.refund_receipt_path = comprobante;
  const { error } = await supabase.from("ticket_deliveries").update(cambios).eq("id", id);
  return error ? { ok: false, error: traducirError(error.message) } : { ok: true };
}

/**
 * Guarda la foto de la cédula y si la edad se comprobó (v67) en varias ventas
 * de una vez (las de la misma persona). `foto` sólo viaja si cambió.
 */
export async function guardarCedula(
  ids: string[],
  { foto, comprobada }: { foto?: string | null; comprobada: boolean }
): Promise<{ ok: boolean; error?: string }> {
  if (!ids.length) return { ok: true };
  const cambios: Record<string, unknown> = {};
  if (foto !== undefined) cambios.id_photo_path = foto;
  // Sólo se toca la hora si cambia el estado: así se conserva cuándo se comprobó.
  const { data, error: errLeer } = await supabase
    .from("ticket_deliveries")
    .select("id, id_checked_at")
    .in("id", ids);
  if (errLeer) return { ok: false, error: traducirCedula(errLeer.message) };
  const ahora = new Date().toISOString();
  for (const id of ids) {
    const fila = ((data ?? []) as { id: string; id_checked_at: string | null }[]).find((r) => r.id === id);
    const c: Record<string, unknown> = { ...cambios };
    if (comprobada && !fila?.id_checked_at) c.id_checked_at = ahora;
    if (!comprobada && fila?.id_checked_at) c.id_checked_at = null;
    if (!Object.keys(c).length) continue;
    const { error } = await supabase.from("ticket_deliveries").update(c).eq("id", id);
    if (error) return { ok: false, error: traducirCedula(error.message) };
  }
  return { ok: true };
}

function traducirCedula(message: string): string {
  return /id_(photo_path|checked_at)/i.test(message)
    ? "Falta correr la migración v67 para guardar la cédula."
    : message;
}

/** Deshace una devolución: vuelve al estado que tenía (o a Por enviar). */
export async function deshacerDevolucion(d: TicketDelivery): Promise<{ ok: boolean; error?: string }> {
  const vuelve: DeliveryStatus = d.refundFrom && d.refundFrom !== "devuelto" ? d.refundFrom : "pending";
  const { error } = await supabase.from("ticket_deliveries").update({ status: vuelve }).eq("id", d.id);
  return error ? { ok: false, error: traducirError(error.message) } : { ok: true };
}

/**
 * **Si la consulta falla, TIRA; no devuelve una lista vacía.** Antes devolvía
 * `[]`, y en producción faltó la tabla de v18 durante semanas: el embed de
 * abajo fallaba y la pestaña Entregas se veía vacía, igual que un evento sin
 * ventas. "No hay entregas" y "no pude leer las entregas" no pueden verse
 * igual.
 */
export async function fetchDeliveries(): Promise<TicketDelivery[]> {
  // De a páginas: de una sola vez Supabase corta en 1000 filas sin avisar, y
  // con una venta masiva las más viejas desaparecían de la lista y del Excel.
  const data = await traerTodo((desde, hasta) =>
    supabase
      .from("ticket_deliveries")
      // El desglose por tipo viene embebido (v18): son 1 o 2 filas por entrega y
      // se muestran en la misma lista, no vale la pena una segunda consulta.
      .select("*, delivery_ticket_types(*, ticket_types(name), ticket_promos(name))")
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(desde, hasta)
  );
  return data.map(fromDb);
}

/**
 * Crea la entrega y devuelve su id: el desglose por tipo de entrada se guarda
 * después, en su propia tabla (mismo patrón que `createEvent` con v15).
 */
export async function createDelivery(
  input: DeliveryInput
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { data: auth } = await supabase.auth.getUser();
  const row = { ...toDb(input), created_by: auth.user?.id ?? null };
  const { data, error } = await supabase
    .from("ticket_deliveries")
    .insert(row)
    .select("id")
    .single();
  if (error) return { ok: false, error: traducirError(error.message) };
  return { ok: true, id: data?.id };
}

/**
 * Crea la venta Y su desglose, que es lo que hace el botón "Guardar" de
 * "Pegar mensaje" sin pasar por el formulario. Si la venta se crea y el
 * desglose falla, lo dice: la venta ya existe y no hay que cargarla de nuevo.
 */
export async function createDeliveryWithTickets(
  input: DeliveryInput,
  lines: DeliveryTicketLine[]
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const created = await createDelivery(input);
  if (!created.ok || !created.id) return created;
  const tickets = await saveDeliveryTickets(created.id, lines);
  if (!tickets.ok) {
    return {
      ok: false,
      id: created.id,
      error: `Se guardó la venta, pero no el tipo de entrada: ${tickets.error}. Editala para completarlo.`,
    };
  }
  return created;
}

/**
 * Reemplaza el desglose de una entrega por el que se pasa: borra los tipos que
 * salieron y hace upsert del resto (molde de `saveEventTickets`).
 */
export async function saveDeliveryTickets(
  deliveryId: string,
  lines: DeliveryTicketLine[]
): Promise<{ ok: boolean; error?: string }> {
  const keep = lines.filter((l) => l.quantity > 0);
  const keepIds = keep.map((l) => l.ticketTypeId);

  const del = supabase.from("delivery_ticket_types").delete().eq("delivery_id", deliveryId);
  const { error: delError } = keepIds.length
    ? await del.not("ticket_type_id", "in", `(${keepIds.map((id) => `"${id}"`).join(",")})`)
    : await del;
  if (delError) return { ok: false, error: delError.message };

  if (!keep.length) return { ok: true };

  const { error } = await supabase.from("delivery_ticket_types").upsert(
    keep.map((l) => ({
      delivery_id: deliveryId,
      ticket_type_id: l.ticketTypeId,
      quantity: l.quantity,
      unit_price: l.unitPrice,
      promo_id: l.promoId ?? null,
    })),
    { onConflict: "delivery_id,ticket_type_id" }
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** Resumen legible del desglose: "2 General (2x1) · 1 VIP". */
export function ticketsSummary(lines: DeliveryTicketLine[]): string {
  return lines
    .map((l) => `${l.quantity} ${l.name}${l.promoName ? ` (${l.promoName})` : ""}`)
    .join(" · ");
}

export async function updateDelivery(
  id: string,
  patch: Partial<DeliveryInput>
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("ticket_deliveries")
    .update(toDb(patch))
    .eq("id", id);
  if (error) return { ok: false, error: traducirError(error.message) };
  return { ok: true };
}

export async function deleteDelivery(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from("ticket_deliveries").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** Sin la migración v40, la base no conoce los estados nuevos. */
function errorDeEstado(message: string): string {
  if (/status_check|por_confirmar|vencido/i.test(message)) {
    return "Falta correr la migración v40 para los estados de las ventas.";
  }
  return message;
}

/**
 * Pasa varios pedidos de un estado a otro: entre Por confirmar y "Carrito
 * abandonado" (v53), o de Por enviar de vuelta a Por confirmar (v55: el pago
 * no estaba bien confirmado; la base le borra `confirmed_at`). Sólo toca los
 * que siguen en el estado de origen: uno que alguien cambió mientras tanto no
 * se mueve.
 */
export type Movimiento =
  | { de: "por_confirmar"; a: "no_enviada" }
  | { de: "no_enviada"; a: "por_confirmar" }
  | { de: "pending"; a: "por_confirmar" };

export async function moverPedidos(
  ids: string[],
  de: Movimiento["de"],
  a: Movimiento["a"]
): Promise<{ ok: boolean; movidos: number; error?: string }> {
  let movidos = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("ticket_deliveries")
      .update({ status: a })
      .in("id", ids.slice(i, i + 100))
      .eq("status", de)
      .select("id");
    if (error) {
      const msg = /status_check/i.test(error.message)
        ? "Falta correr la migración v53 para la lista de carritos abandonados."
        : error.message;
      return { ok: false, movidos, error: msg };
    }
    movidos += data?.length ?? 0;
  }
  return { ok: true, movidos };
}

/**
 * Cambia el estado de una venta. Con v40 la base sella `sent_at` y
 * `confirmed_at` sola, y rechaza marcar como enviado un pedido sin confirmar.
 */
export async function setDeliveryStatus(
  id: string,
  status: DeliveryStatus
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("ticket_deliveries")
    .update({
      status,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    })
    .eq("id", id);
  if (error) return { ok: false, error: errorDeEstado(error.message) };
  return { ok: true };
}

/**
 * Llegó el comprobante de un pedido de la web: pasa a "por enviar" con los
 * datos del mensaje y el comprobante (v40). Es UNA sola escritura, así no
 * puede quedar confirmado sin comprobante ni con comprobante sin confirmar.
 */
export async function confirmarPedido(
  id: string,
  patch: Partial<DeliveryInput>,
  lines?: DeliveryTicketLine[]
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("ticket_deliveries")
    .update({ ...toDb(patch), status: "pending" })
    .eq("id", id);
  if (error) return { ok: false, error: errorDeEstado(traducirError(error.message)) };
  if (lines?.length) {
    const tickets = await saveDeliveryTickets(id, lines);
    if (!tickets.ok) {
      return {
        ok: false,
        error: `Se confirmó el pedido, pero no el tipo de entrada: ${tickets.error}. Editalo para completarlo.`,
      };
    }
  }
  return { ok: true };
}
