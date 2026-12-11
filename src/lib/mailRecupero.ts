import { supabase } from "@/lib/supabase";
import { fetchAdminSetting, saveAdminSetting } from "@/lib/adminSettings";
import { ASUNTO_POR_DEFECTO, HTML_POR_DEFECTO } from "../../api/_recupero.js";
import type { TicketDelivery } from "@/lib/deliveries";

/**
 * Mail de recuperación del carrito (v53), del lado del panel.
 *
 * - La plantilla (asunto + HTML) se guarda en `admin_settings` (v25), que no es
 *   de lectura pública: la comparte todo el staff y no viaja a la landing.
 *   Leerla: admin, operador y moderador; guardarla: admin y operador (v52).
 * - El envío lo hace la función de Vercel `api/recuperar-carritos.js`: la API
 *   key de Resend no puede estar en el navegador. El armado de cada mail sale
 *   de `api/_recupero.js`, el mismo archivo que usa la vista previa.
 */

export const CLAVE_PLANTILLA = "mail_recupero_carrito";

export interface PlantillaMail {
  asunto: string;
  html: string;
}

export const PLANTILLA_POR_DEFECTO: PlantillaMail = { asunto: ASUNTO_POR_DEFECTO, html: HTML_POR_DEFECTO };

export async function leerPlantilla(): Promise<PlantillaMail> {
  const valor = await fetchAdminSetting(CLAVE_PLANTILLA);
  if (!valor) return PLANTILLA_POR_DEFECTO;
  try {
    const p = JSON.parse(valor);
    if (typeof p?.asunto === "string" && typeof p?.html === "string" && p.html.trim()) return p;
  } catch {
    /* valor roto: se usa la de siempre */
  }
  return PLANTILLA_POR_DEFECTO;
}

export const guardarPlantilla = (p: PlantillaMail) => saveAdminSetting(CLAVE_PLANTILLA, JSON.stringify(p));

export interface ResultadoEnvio {
  enviados: number;
  saltados: number;
  errores: string[];
  /** En una prueba, a qué email fue. */
  prueba?: string;
}

export async function enviarRecupero(
  ids: string[],
  plantilla: PlantillaMail,
  prueba = false
): Promise<ResultadoEnvio> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("La sesión venció: volvé a entrar al panel.");

  let r: Response;
  try {
    r = await fetch("/api/recuperar-carritos", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids, asunto: plantilla.asunto, html: plantilla.html, prueba }),
    });
  } catch {
    throw new Error("No hay conexión con el servidor.");
  }
  // En `npm run dev` (Vite) las funciones de /api no existen: sólo andan en Vercel.
  if (r.status === 404) {
    throw new Error("El envío de mails sólo funciona en el sitio publicado en Vercel, no en local.");
  }
  const cuerpo = await r.json().catch(() => null);
  if (!r.ok && !(cuerpo && typeof cuerpo.enviados === "number")) {
    throw new Error(cuerpo?.error ?? `El servidor contestó ${r.status}`);
  }
  return cuerpo as ResultadoEnvio;
}

/**
 * Pedidos que NO conviene recuperar: la misma persona (email o teléfono) ya
 * hizo otro pedido para ese evento que no es una "orden no enviada" — volvió
 * sola y compró, o tiene uno nuevo esperando confirmación. Mandarle "tu pedido
 * quedó a medias" a alguien que ya pagó queda muy mal.
 */
export function volvieronAPedir(lista: TicketDelivery[], todas: TicketDelivery[]): Set<string> {
  const clave = (d: TicketDelivery, dato: string | undefined) => (dato ? `${d.eventId}|${dato}` : null);
  const otros = new Set<string>();
  for (const d of todas) {
    if (d.status === "no_enviada" || d.status === "devuelto") continue;
    const e = clave(d, d.email?.trim().toLowerCase());
    const t = clave(d, d.phone);
    if (e) otros.add(e);
    if (t) otros.add(t);
  }
  const res = new Set<string>();
  for (const d of lista) {
    const e = clave(d, d.email?.trim().toLowerCase());
    const t = clave(d, d.phone);
    if ((e && otros.has(e)) || (t && otros.has(t))) res.add(d.id);
  }
  return res;
}
