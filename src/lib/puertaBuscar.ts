import { foldText } from "@/lib/utils";

/**
 * Buscar al comprador en la puerta: cuando el QR no lee (pantalla rota, sin
 * brillo, sin batería) se busca por cédula, nombre, teléfono o número de
 * pedido y se deja pasar desde la lista.
 *
 * La cédula es del que COMPRÓ, no de cada persona que entra (las entradas no son
 * nominativas): sirve para el comprador y su grupo. Cada entrada pasa una sola
 * vez, sea por QR o desde acá, así que buscar por cédula no deja entrar más
 * gente que los QR.
 *
 * Todo en memoria sobre las entradas del evento (`entradasDelEvento`). Sin
 * imports de Supabase para probarlo con node (`scripts/probar-puerta-buscar.mjs`).
 */

export interface EntradaPuerta {
  codigo: string;
  deliveryId: string;
  tipo: string;
  numero: number;
  anulada: boolean;
  usadaAt: string | null;
  /** De la venta. */
  nombre: string;
  documento: string;
  telefono: string;
  email: string;
  pedido: string;
  cantidad: number;
}

export interface CompraPuerta {
  deliveryId: string;
  nombre: string;
  documento: string;
  telefono: string;
  email: string;
  pedido: string;
  cantidad: number;
  entradas: EntradaPuerta[];
  /** Las que todavía pueden pasar (ni usadas ni anuladas). */
  sinUsar: number;
}

/** Sólo los dígitos: "4.111.222-3" → "41112223", "+598 99 123 456" → "59899123456". */
const digitos = (s: string) => s.replace(/\D/g, "");

/** Lo mínimo para buscar: con menos, cualquier cosa coincide. */
export const MINIMO = 3;

/**
 * ¿La venta coincide con lo buscado?
 * - Sólo números (puntos, guiones y espacios se ignoran): la cédula o el
 *   teléfono que CONTIENEN esos números. Con 3 dígitos ya busca.
 * - "#K7Q2XM" o 6 letras/números: el número de pedido exacto.
 * - Si no: el nombre (todas las palabras, sin tildes) o el email.
 */
function coincide(e: EntradaPuerta, texto: string): boolean {
  const t = texto.trim();
  const soloNumeros = /^[\d\s.\-+]+$/.test(t);
  if (soloNumeros) {
    const q = digitos(t);
    if (q.length < MINIMO) return false;
    // El teléfono se guarda con +598 y en la puerta se dice "099…": sin el 0.
    const tel = digitos(e.telefono);
    return digitos(e.documento).includes(q) || tel.includes(q) || (q.startsWith("0") && q.length > MINIMO && tel.includes(q.slice(1)));
  }
  const pedido = t.replace(/^#/, "").toUpperCase();
  if (e.pedido && /^[A-Z0-9]{6}$/.test(pedido) && e.pedido.toUpperCase() === pedido) return true;
  const q = foldText(t).toLowerCase();
  if (q.replace(/\s/g, "").length < MINIMO) return false;
  const nombre = foldText(e.nombre).toLowerCase();
  const palabras = q.split(/\s+/).filter(Boolean);
  if (palabras.every((p) => nombre.includes(p))) return true;
  return e.email.toLowerCase().includes(q);
}

/**
 * Las compras que coinciden, con sus entradas en orden (1 de 3, 2 de 3…). Las
 * que tienen entradas sin usar van primero; hasta `tope` compras.
 */
export function buscarCompras(entradas: EntradaPuerta[], texto: string, tope = 20): CompraPuerta[] {
  if (texto.trim().length === 0) return [];
  return agruparCompras(
    entradas.filter((e) => coincide(e, texto)),
    tope,
  );
}

/**
 * Junta las entradas por compra, sin filtrar. Lo usa el rol `puerta` (v64), que
 * recibe de la base las entradas ya buscadas (`buscar_entradas_puerta`).
 */
export function agruparCompras(entradas: EntradaPuerta[], tope = 20): CompraPuerta[] {
  const porVenta = new Map<string, CompraPuerta>();
  for (const e of entradas) {
    let c = porVenta.get(e.deliveryId);
    if (!c) {
      c = {
        deliveryId: e.deliveryId,
        nombre: e.nombre,
        documento: e.documento,
        telefono: e.telefono,
        email: e.email,
        pedido: e.pedido,
        cantidad: e.cantidad,
        entradas: [],
        sinUsar: 0,
      };
      porVenta.set(e.deliveryId, c);
    }
    c.entradas.push(e);
    if (!e.anulada && !e.usadaAt) c.sinUsar++;
  }
  const lista = [...porVenta.values()];
  for (const c of lista) c.entradas.sort((a, b) => a.numero - b.numero);
  return lista
    .sort((a, b) => (b.sinUsar > 0 ? 1 : 0) - (a.sinUsar > 0 ? 1 : 0) || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, tope);
}
