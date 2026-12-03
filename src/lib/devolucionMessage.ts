import { fmtSimple, type Moneda } from "@/lib/moneda";

/**
 * Los mensajes de WhatsApp de una devolución (v50). Mismas reglas que
 * `birthdayMessage.ts` y `ventaMessage.ts`: sin emojis, cortos y que no suenen
 * a IA. Salen del WhatsApp de quien los manda, y se pueden editar antes.
 *
 * - `pedirDatosDevolucion`: el evento se canceló y se le piden los datos de la
 *   cuenta para devolverle.
 * - `avisoDevolucionHecha`: ya se le transfirió.
 */
interface Datos {
  nombre: string;
  evento: string;
  monto: number;
  moneda?: Moneda;
}

const primerNombre = (n: string) => n.trim().split(/\s+/)[0] || n;

export function pedirDatosDevolucion({ nombre, evento, monto, moneda }: Datos): string {
  return [
    `Hola ${primerNombre(nombre)}! Te escribo de ODÍSEA por tu compra para ${evento}.`,
    `Lamentablemente el evento se canceló, así que te vamos a devolver ${fmtSimple(monto, moneda)}.`,
    "Pasame por acá a qué cuenta te lo transferimos: banco, número de cuenta y nombre del titular.",
    "Perdón por las molestias!",
  ].join("\n");
}

export function avisoDevolucionHecha({ nombre, evento, monto, moneda }: Datos): string {
  return [
    `Hola ${primerNombre(nombre)}! Ya te transferimos ${fmtSimple(monto, moneda)} por la devolución de ${evento}.`,
    "Cualquier cosa me escribís. Gracias por la paciencia!",
  ].join("\n");
}
