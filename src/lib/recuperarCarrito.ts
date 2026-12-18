/**
 * El carrito abandonado que vuelve desde el link del mail (v60).
 *
 * El mail de recupero (v53/v55) lleva a `/evento/<slug>?pedido=K7Q2XM&carrito=<tipo>:2,…`
 * (lo arma `linkDePedido` en `api/_recupero.js`). La página del evento lee eso
 * acá y abre la compra con las mismas entradas y el MISMO número de pedido: al
 * tocar Enviar, la base reemplaza el carrito abandonado y lo vuelve a Por
 * confirmar en vez de crear otro.
 *
 * Sólo viajan ids de tipo de entrada y cantidades: ningún dato de la persona.
 * Lo que no se entiende se ignora y la compra se abre como siempre.
 */
import type { EventTicket } from "@/lib/ticketTypes";

export interface CarritoRecuperado {
  /** El número de pedido a reutilizar. */
  pedido: string;
  /** Cantidades por NOMBRE de entrada, que es como las lleva `CompraEntradas`. */
  cantidades: Record<string, number>;
  /** Entradas del pedido que hoy no están a la venta (cambio de lote, agotado). */
  faltan: number;
}

const CODIGO = /^[A-HJKMNP-Z2-9]{6}$/;

export function leerCarrito(search: string, tickets: EventTicket[]): CarritoRecuperado | null {
  const q = new URLSearchParams(search);
  const pedido = (q.get("pedido") ?? "").trim().toUpperCase();
  if (!CODIGO.test(pedido)) return null;

  const aLaVenta = new Map(tickets.filter((t) => t.active).map((t) => [t.ticketTypeId.toLowerCase(), t.name]));
  const cantidades: Record<string, number> = {};
  let faltan = 0;
  for (const parte of (q.get("carrito") ?? "").split(",")) {
    const [id, cant] = parte.split(":");
    const n = Math.trunc(Number(cant));
    if (!id || !(n > 0)) continue;
    const nombre = aLaVenta.get(id.trim().toLowerCase());
    if (!nombre) {
      faltan += n;
      continue;
    }
    cantidades[nombre] = Math.min(20, (cantidades[nombre] ?? 0) + n);
  }
  return { pedido, cantidades, faltan };
}
