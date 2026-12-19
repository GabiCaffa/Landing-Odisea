import type { DeliveryStatus, TicketDelivery } from "@/lib/deliveries";

/**
 * Pedidos repetidos: la misma persona con más de un pedido para el mismo evento.
 *
 * El caso que lo pidió: alguien arma el pedido en la web, toca "Enviar", vuelve
 * a entrar y lo arma de nuevo (cada carga de la página es un número de pedido
 * nuevo). Quedan dos o tres "Por confirmar" y transfirió UNA vez. Si el staff
 * confirma todos, en un evento con ticketera (v59) se mandan QR de más, y en la
 * puerta pasan todos.
 *
 * No se bloquea nada: a veces la misma persona compra dos veces de verdad (para
 * ella y para un amigo, o vuelve otro día). Se muestra para que decida el staff.
 *
 * "Misma persona" = mismo email (sin mayúsculas) o mismo teléfono. Se mira la
 * relación DIRECTA con cada pedido, no la cadena (A comparte mail con B y B
 * teléfono con C no hace a A repetido de C): es lo que el staff puede comprobar
 * mirando la fila.
 *
 * Sin imports de Supabase (sólo tipos) para probarlo con node
 * (`scripts/probar-pedidos-repetidos.mjs`).
 */

/**
 * Los estados que cuentan: los que pueden terminar (o ya terminaron) en
 * entradas mandadas. Los carritos abandonados y los devueltos no: ya se
 * decidió que no son una compra.
 */
export const ESTADOS_QUE_CUENTAN: ReadonlySet<DeliveryStatus> = new Set<DeliveryStatus>([
  "por_confirmar",
  "vencido",
  "pending",
  "sent",
]);

// Una invitación (v61) no es un pedido: no se junta con las compras de esa persona.
const cuenta = (d: TicketDelivery) => ESTADOS_QUE_CUENTAN.has(d.status) && d.origin !== "invitacion";

/** Las claves con las que se junta a la misma persona dentro de un evento. */
function clavesDe(d: TicketDelivery): string[] {
  const claves: string[] = [];
  const email = d.email?.trim().toLowerCase();
  if (email && email.includes("@")) claves.push(`${d.eventId}|e|${email}`);
  const tel = d.phone?.trim();
  if (tel) claves.push(`${d.eventId}|t|${tel}`);
  return claves;
}

/**
 * Para cada pedido que cuenta, los OTROS pedidos de la misma persona para el
 * mismo evento, del más viejo al más nuevo. Sólo aparecen los que tienen
 * alguno: un pedido que no está en el mapa no está repetido.
 */
export function mapaRepetidos(todas: TicketDelivery[]): Map<string, TicketDelivery[]> {
  const porClave = new Map<string, TicketDelivery[]>();
  for (const d of todas) {
    if (!cuenta(d)) continue;
    for (const c of clavesDe(d)) {
      const lista = porClave.get(c);
      if (lista) lista.push(d);
      else porClave.set(c, [d]);
    }
  }
  const mapa = new Map<string, TicketDelivery[]>();
  for (const d of todas) {
    if (!cuenta(d)) continue;
    const otros = new Map<string, TicketDelivery>();
    for (const c of clavesDe(d)) {
      for (const o of porClave.get(c) ?? []) if (o.id !== d.id) otros.set(o.id, o);
    }
    if (otros.size > 0) {
      mapa.set(
        d.id,
        [...otros.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      );
    }
  }
  return mapa;
}

/** ¿El pago de ese pedido ya se confirmó? (Por enviar o Enviada.) */
export const yaConfirmado = (d: TicketDelivery) => d.status === "pending" || d.status === "sent";

/**
 * Misma cantidad y mismo total: lo más probable es que sea el mismo pedido
 * armado dos veces. Es una pista, no una prueba.
 */
export const mismoPedido = (a: TicketDelivery, b: TicketDelivery) =>
  a.quantity === b.quantity && Math.abs(a.value - b.value) < 0.01;

export interface ResumenRepetidos {
  /** Pedidos de la persona para el evento, contando el propio. */
  total: number;
  /** De los otros, cuántos ya tienen el pago confirmado. */
  confirmados: number;
  /** De los otros, cuántos ya recibieron el mail con los QR (v59). */
  conQr: number;
  /** De los otros, cuántos tienen la misma cantidad y el mismo total que éste. */
  iguales: number;
}

export function resumirRepetidos(d: TicketDelivery, otros: TicketDelivery[]): ResumenRepetidos {
  return {
    total: otros.length + 1,
    confirmados: otros.filter(yaConfirmado).length,
    conQr: otros.filter((o) => Boolean(o.entradasMailAt)).length,
    iguales: otros.filter((o) => mismoPedido(o, d)).length,
  };
}

const ESTADO: Record<DeliveryStatus, string> = {
  por_confirmar: "por confirmar",
  vencido: "vencido",
  no_enviada: "carrito abandonado",
  pending: "pago confirmado, por enviar",
  sent: "enviada",
  devuelto: "devuelta",
};

/** "pago confirmado, por enviar" / "enviada" / … para mostrar al lado del pedido. */
export const estadoDePedido = (d: TicketDelivery) => ESTADO[d.status] ?? d.status;

/**
 * ¿Hay que frenar antes de confirmar el pago de `d`? Sí si la persona tiene
 * otros pedidos que cuentan para el mismo evento.
 */
export const hayQueFrenar = (d: TicketDelivery, mapa: Map<string, TicketDelivery[]>) =>
  (mapa.get(d.id)?.length ?? 0) > 0;
