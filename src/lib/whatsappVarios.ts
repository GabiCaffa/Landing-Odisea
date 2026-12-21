/**
 * Mensaje por WhatsApp a los compradores de un evento, elegidos por tipo de
 * entrada (por ejemplo: a todos los del VIP +30, pedirles la foto de la cédula).
 *
 * No manda nada solo: arma la lista de personas y, para cada una, el link de
 * `wa.me` con el mensaje escrito. El staff abre los chats de a uno desde su
 * WhatsApp (un envío automático de verdad necesita la API de WhatsApp Business).
 *
 * Sin base ni React, para poder probarlo (`scripts/probar-whatsapp-varios.mjs`).
 */

import { foldText } from "./utils";

/** Lo mínimo de una venta que hace falta acá (es un `TicketDelivery`). */
export interface VentaWa {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string;
  email: string;
  quantity: number;
  status: string;
  origin: string;
  orderCode?: string;
  tickets: { ticketTypeId: string; name: string; quantity: number }[];
  /** Foto de la cédula y edad comprobada (v67). */
  idPhotoPath?: string;
  idCheckedAt?: string;
}

/** Las ventas sin desglose van a un tipo propio, para poder elegirlas igual. */
export const SIN_TIPO = "__sin_tipo";
export const INVITACION = "__invitacion";

export type EstadosWa = "confirmadas" | "por_confirmar" | "todas";

const CONFIRMADAS = new Set(["pending", "sent"]);
const SIN_CONFIRMAR = new Set(["por_confirmar", "vencido"]);

export function pasaEstado(status: string, estados: EstadosWa): boolean {
  if (estados === "confirmadas") return CONFIRMADAS.has(status);
  if (estados === "por_confirmar") return SIN_CONFIRMAR.has(status);
  // Carritos abandonados y devueltas nunca: no tienen entrada.
  return CONFIRMADAS.has(status) || SIN_CONFIRMAR.has(status);
}

/** Las líneas de una venta, con las sin desglose como un tipo propio. */
function lineasDe(v: VentaWa): { id: string; name: string; quantity: number }[] {
  if (v.tickets.length) return v.tickets.map((t) => ({ id: t.ticketTypeId, name: t.name, quantity: t.quantity }));
  return v.origin === "invitacion"
    ? [{ id: INVITACION, name: "Invitación", quantity: v.quantity }]
    : [{ id: SIN_TIPO, name: "Sin tipo cargado", quantity: v.quantity }];
}

export interface TipoWa {
  id: string;
  name: string;
  /** Cuántas personas distintas tienen ese tipo. */
  personas: number;
  entradas: number;
}

/** Los tipos de entrada que aparecen en las ventas que pasan el estado. */
export function tiposDe(ventas: VentaWa[], estados: EstadosWa): TipoWa[] {
  const por = new Map<string, { name: string; personas: Set<string>; entradas: number }>();
  for (const v of ventas) {
    if (!pasaEstado(v.status, estados)) continue;
    for (const l of lineasDe(v)) {
      const t = por.get(l.id) ?? { name: l.name, personas: new Set<string>(), entradas: 0 };
      t.personas.add(clavePersona(v));
      t.entradas += l.quantity;
      por.set(l.id, t);
    }
  }
  return [...por.entries()]
    .map(([id, t]) => ({ id, name: t.name, personas: t.personas.size, entradas: t.entradas }))
    .sort((a, b) => b.personas - a.personas || a.name.localeCompare(b.name, "es"));
}

/** Teléfono sólo con dígitos (como lo quiere `wa.me`), o "" si no hay. */
export const digitos = (tel?: string | null) => (tel ?? "").replace(/\D/g, "");

/** La misma persona: por teléfono; si no tiene, por email. */
export function clavePersona(v: Pick<VentaWa, "phone" | "email" | "id">): string {
  const tel = digitos(v.phone);
  if (tel) return `t:${tel}`;
  const mail = v.email.trim().toLowerCase();
  return mail ? `m:${mail}` : `v:${v.id}`;
}

export interface Destinatario {
  clave: string;
  nombre: string;
  primerNombre: string;
  telefono: string | null;
  email: string;
  /** Las entradas de los tipos elegidos: "2 VIP +30". */
  entradas: { name: string; quantity: number }[];
  pedidos: string[];
  ventas: number;
  /** Las ventas de esta fila: ahí se guarda la cédula. */
  ventaIds: string[];
  /** La foto de la cédula, si alguna de sus ventas la tiene (v67). */
  cedula: string | null;
  /** La edad está comprobada en TODAS sus ventas de la lista. */
  comprobada: boolean;
}

/**
 * Una fila por persona con al menos una entrada de los tipos elegidos (todos si
 * no se eligió ninguno), en el estado pedido. Ordenadas por nombre.
 */
export function destinatarios(ventas: VentaWa[], tipos: Set<string>, estados: EstadosWa): Destinatario[] {
  const por = new Map<string, Destinatario>();
  for (const v of ventas) {
    if (!pasaEstado(v.status, estados)) continue;
    const lineas = lineasDe(v).filter((l) => tipos.size === 0 || tipos.has(l.id));
    if (!lineas.length) continue;
    const clave = clavePersona(v);
    const nombre = `${v.firstName} ${v.lastName}`.replace(/\s+/g, " ").trim();
    const d =
      por.get(clave) ??
      ({
        clave,
        nombre,
        primerNombre: v.firstName.trim().split(/\s+/)[0] ?? "",
        telefono: digitos(v.phone) || null,
        email: v.email,
        entradas: [],
        pedidos: [],
        ventas: 0,
        ventaIds: [],
        cedula: null,
        comprobada: true,
      } satisfies Destinatario);
    d.ventas += 1;
    d.ventaIds.push(v.id);
    if (!d.cedula && v.idPhotoPath) d.cedula = v.idPhotoPath;
    if (!v.idCheckedAt) d.comprobada = false;
    if (v.orderCode && !d.pedidos.includes(v.orderCode)) d.pedidos.push(v.orderCode);
    for (const l of lineas) {
      const ya = d.entradas.find((e) => e.name === l.name);
      if (ya) ya.quantity += l.quantity;
      else d.entradas.push({ name: l.name, quantity: l.quantity });
    }
    por.set(clave, d);
  }
  return [...por.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export type FiltroCedula = "todas" | "sin_foto" | "sin_comprobar" | "comprobadas";

export function pasaCedula(d: Destinatario, f: FiltroCedula): boolean {
  if (f === "sin_foto") return !d.cedula;
  if (f === "sin_comprobar") return !d.comprobada;
  if (f === "comprobadas") return d.comprobada;
  return true;
}

/** "2 VIP +30 y 1 General". */
export function textoEntradas(entradas: { name: string; quantity: number }[]): string {
  const partes = entradas.map((e) => `${e.quantity} ${e.name}`);
  return partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/** Las variables que entiende el mensaje. */
export const VARIABLES = ["{nombre}", "{evento}", "{entradas}"] as const;

/** El mensaje de una persona, con las variables reemplazadas. */
export function armarMensaje(plantilla: string, d: Destinatario, evento: string): string {
  return plantilla
    .replace(/\{nombre\}/gi, d.primerNombre || d.nombre)
    .replace(/\{evento\}/gi, evento)
    .replace(/\{entradas\}/gi, textoEntradas(d.entradas));
}

/**
 * Dónde se abre cada chat:
 * - `wa`: wa.me (el celular abre la app; en la compu, una pestaña nueva por chat).
 * - `web`: WhatsApp Web, siempre en LA MISMA pestaña (la que se abrió primero).
 * - `app`: la app de WhatsApp de la compu (`whatsapp://`), que cambia de chat al
 *   instante sin recargar nada. Es lo más rápido; hay que tenerla instalada.
 */
export type ModoWa = "wa" | "web" | "app";

/** Nombre de la pestaña de WhatsApp Web: abrir otro chat la reusa. */
export const PESTANA_WA = "odisea-whatsapp";

export function linkWhatsapp(d: Destinatario, mensaje: string, modo: ModoWa = "wa"): string | null {
  if (!d.telefono) return null;
  const texto = encodeURIComponent(mensaje);
  if (modo === "web") return `https://web.whatsapp.com/send?phone=${d.telefono}&text=${texto}`;
  if (modo === "app") return `whatsapp://send?phone=${d.telefono}&text=${texto}`;
  return `https://wa.me/${d.telefono}?text=${texto}`;
}

/** `target` del link según el modo: la app no abre pestaña. */
export const targetDe = (modo: ModoWa) => (modo === "web" ? PESTANA_WA : modo === "app" ? "_self" : "_blank");

/** Buscar en la lista por nombre, teléfono o email, sin tildes. */
export function filtrarDestinatarios(lista: Destinatario[], texto: string): Destinatario[] {
  const q = foldText(texto.trim());
  if (!q) return lista;
  const qDig = digitos(texto);
  // "099 123…" como se dice en Uruguay: el 0 es el 598 del número guardado.
  const qTel = qDig.startsWith("0") ? `598${qDig.slice(1)}` : qDig;
  return lista.filter(
    (d) =>
      foldText(`${d.nombre} ${d.email}`).includes(q) ||
      (qDig.length >= 3 && ((d.telefono ?? "").includes(qDig) || (d.telefono ?? "").includes(qTel))),
  );
}

/**
 * Mensaje de ejemplo para el caso que lo pidió: el sector con edad mínima.
 * Sin emojis y que no suene a IA (misma regla que los otros mensajes).
 */
export const MENSAJES_RAPIDOS: { titulo: string; texto: string }[] = [
  {
    titulo: "Pedir foto de cédula",
    texto:
      "Hola {nombre}! Te escribo de ODISEA por tu entrada para {evento} ({entradas}). " +
      "Como ese sector es con edad mínima, necesito que me mandes por acá una foto de tu cédula de frente para confirmarlo. Gracias!",
  },
  {
    titulo: "Aviso general",
    texto: "Hola {nombre}! Te escribo de ODISEA por tu entrada para {evento}. ",
  },
];
