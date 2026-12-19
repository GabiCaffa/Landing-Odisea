/**
 * Invitaciones (v61): QR por mail sin compra. Esto lee la lista que pega el
 * staff y la deja lista para mandar. Sin Supabase ni React, para probarlo con
 * node (`scripts/probar-invitaciones.mjs`).
 *
 * Cada renglón es una persona. Acepta lo que sale de copiar de un Excel, de
 * WhatsApp o de escribirlo a mano:
 *
 *   juan@gmail.com
 *   juan@gmail.com, Juan Pérez
 *   Juan Pérez <juan@gmail.com> 2
 *   juan@gmail.com	Juan Pérez	3        (columnas de Excel)
 *
 * El mail es lo único obligatorio. Un número suelto de 1 a 20 es la cantidad
 * de entradas (si no, la que se eligió para todos); el resto es el nombre.
 */

export const MAX_POR_PERSONA = 20;

export interface Invitado {
  email: string;
  nombre: string;
  apellido: string;
  cantidad: number;
  /** El renglón tal cual se pegó, para mostrarlo si algo no se entiende. */
  renglon: string;
}

export interface ListaInvitados {
  invitados: Invitado[];
  /** Renglones sin un mail válido. */
  sinMail: string[];
  /** Mails que aparecían más de una vez: queda el primero. */
  repetidos: string[];
}

const RE_MAIL = /[^\s<>,;:"'()[\]]+@[^\s<>,;:"'()[\]]+\.[a-z]{2,}/i;

/** "juan perez" → "Juan Perez", sin tocar lo que ya viene con mayúsculas ni el "de" de "María de la Paz". */
const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y", "da", "dos", "van", "von"]);
const lindo = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .map((p, i) =>
      p !== p.toLowerCase() || (i > 0 && PARTICULAS.has(p)) ? p : p.charAt(0).toUpperCase() + p.slice(1)
    )
    .join(" ");

export function parsearInvitados(texto: string, cantidadPorDefecto = 1): ListaInvitados {
  const invitados: Invitado[] = [];
  const sinMail: string[] = [];
  const repetidos: string[] = [];
  const vistos = new Set<string>();

  for (const crudo of texto.split(/\r?\n/)) {
    const renglon = crudo.trim();
    if (!renglon) continue;
    const m = renglon.match(RE_MAIL);
    if (!m) {
      sinMail.push(renglon);
      continue;
    }
    const email = m[0].replace(/^mailto:/i, "").replace(/[.]+$/, "").toLowerCase();
    if (vistos.has(email)) {
      repetidos.push(email);
      continue;
    }
    vistos.add(email);

    // Lo que no es el mail: cantidad (un número solo) y nombre.
    const resto = renglon
      .replace(m[0], " ")
      .split(/[\t,;<>|]+|\s{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    let cantidad = cantidadPorDefecto;
    const nombrePartes: string[] = [];
    for (const parte of resto) {
      for (const palabra of parte.split(/\s+/)) {
        const n = /^x?(\d{1,2})x?$/i.exec(palabra);
        if (n && Number(n[1]) >= 1 && Number(n[1]) <= MAX_POR_PERSONA) cantidad = Number(n[1]);
        else nombrePartes.push(palabra);
      }
    }
    const nombreCompleto = lindo(nombrePartes.join(" ").replace(/[-–—:]+$/g, "").trim());
    const [nombre = "", ...apellido] = nombreCompleto.split(" ").filter(Boolean);
    invitados.push({
      email,
      nombre,
      apellido: apellido.join(" "),
      cantidad: Math.min(MAX_POR_PERSONA, Math.max(1, cantidad)),
      renglon,
    });
  }
  return { invitados, sinMail, repetidos };
}

/** Cuántos QR salen en total. */
export const totalQr = (lista: Invitado[]) => lista.reduce((a, i) => a + i.cantidad, 0);
