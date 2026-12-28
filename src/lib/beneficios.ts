import { supabase } from "@/lib/supabase";

// La cuenta y el link, sin base: aparte para poder probarlos sin Supabase.
export { precioConBeneficio, descuentoBeneficio, leerBeneficio, fmtMomento } from "@/lib/beneficioPrecio";

/**
 * Beneficio por días para los que ya compraron (v68).
 *
 * Primer uso: los que compraron Navidad Colonia tienen 30% el 28/12 y 20% el
 * 29/12 en Año Nuevo Colonia. Cada comprador recibe por mail un link con SU
 * código (`/evento/<slug>?beneficio=ABC123…`) y el descuento vale sólo si compra
 * con el mismo mail con el que compró (lo decide la base, `ver_beneficio`).
 *
 * **El porcentaje va sobre el precio de ticketera** (el tachado: precio de la
 * web + la comisión), igual que el "15% OFF" del sitio. Con 15% de comisión,
 * 30% sobre $1000 da $805 y 20% da $920. Nunca queda más caro que el precio de
 * la web: si la cuenta da más, se cobra el de la web.
 */

// ─── Lo que ve la página (sin sesión) ───────────────────────────────────────

export interface BeneficioVisto {
  /** El de AHORA. null = hoy no hay descuento (todavía no empezó o ya pasó). */
  porcentaje: number | null;
  hasta: string | null;
  proximoPorcentaje: number | null;
  proximoDesde: string | null;
  /** Primer nombre del dueño del código. */
  nombre: string;
  /** Nombre del beneficio ("Compradores de Navidad Colonia"). */
  beneficio: string;
  /** El mail escrito es el del código. null = no se mandó mail. */
  coincide: boolean | null;
}

/** null = el código no existe, no es de este evento o el beneficio está apagado. No tira. */
export async function verBeneficio(codigo: string, eventId: string, email?: string): Promise<BeneficioVisto | null> {
  const { data, error } = await supabase.rpc("ver_beneficio", {
    p_codigo: codigo,
    p_event_id: eventId,
    p_email: email?.trim() || null,
  });
  if (error) {
    if (import.meta.env.DEV) console.warn("[beneficio]", error.message);
    return null;
  }
  const f = (data as Record<string, unknown>[] | null)?.[0];
  if (!f) return null;
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    porcentaje: num(f.porcentaje),
    hasta: (f.hasta as string | null) ?? null,
    proximoPorcentaje: num(f.proximo_porcentaje),
    proximoDesde: (f.proximo_desde as string | null) ?? null,
    nombre: String(f.nombre ?? ""),
    beneficio: String(f.beneficio ?? ""),
    coincide: (f.coincide as boolean | null) ?? null,
  };
}

// ─── Panel ──────────────────────────────────────────────────────────────────

export interface Tramo {
  id?: string;
  desde: string;
  hasta: string;
  porcentaje: number;
}

export interface Beneficio {
  id: string;
  nombre: string;
  eventId: string;
  origenEventIds: string[];
  activo: boolean;
  createdAt: string;
  tramos: Tramo[];
}

export interface DestinatarioBeneficio {
  id: string;
  email: string;
  nombre: string;
  codigo: string;
  mailAt: string | null;
  mailCount: number;
  baja: boolean;
}

const FALTA_V68 = "Falta correr la migración v68 en Supabase.";
const traducir = (msg: string) =>
  /beneficio|does not exist|schema cache/i.test(msg) && /relation|function|schema cache|column/i.test(msg)
    ? FALTA_V68
    : msg;

export async function fetchBeneficios(): Promise<Beneficio[]> {
  const { data, error } = await supabase
    .from("beneficios")
    .select("*, beneficio_tramos(*)")
    .order("created_at", { ascending: false });
  if (error) throw new Error(traducir(error.message));
  return (data ?? []).map((b: Record<string, unknown>) => ({
    id: b.id as string,
    nombre: b.nombre as string,
    eventId: b.event_id as string,
    origenEventIds: (b.origen_event_ids as string[]) ?? [],
    activo: !!b.activo,
    createdAt: b.created_at as string,
    tramos: ((b.beneficio_tramos as Record<string, unknown>[]) ?? [])
      .map((t) => ({ id: t.id as string, desde: t.desde as string, hasta: t.hasta as string, porcentaje: Number(t.porcentaje) }))
      .sort((a, b) => a.desde.localeCompare(b.desde)),
  }));
}

export interface BeneficioInput {
  nombre: string;
  eventId: string;
  origenEventIds: string[];
  activo: boolean;
  tramos: Tramo[];
}

/** Crea o actualiza el beneficio y reemplaza sus tramos. Devuelve el id. */
export async function guardarBeneficio(id: string | null, b: BeneficioInput): Promise<string> {
  const fila = {
    nombre: b.nombre.trim(),
    event_id: b.eventId,
    origen_event_ids: b.origenEventIds,
    activo: b.activo,
  };
  let beneficioId = id;
  if (beneficioId) {
    const { error } = await supabase.from("beneficios").update(fila).eq("id", beneficioId);
    if (error) throw new Error(traducir(error.message));
  } else {
    const { data, error } = await supabase.from("beneficios").insert(fila).select("id").single();
    if (error) throw new Error(traducir(error.message));
    beneficioId = data.id as string;
  }
  const { error: eBorrar } = await supabase.from("beneficio_tramos").delete().eq("beneficio_id", beneficioId);
  if (eBorrar) throw new Error(traducir(eBorrar.message));
  if (b.tramos.length) {
    const { error } = await supabase.from("beneficio_tramos").insert(
      b.tramos.map((t) => ({ beneficio_id: beneficioId, desde: t.desde, hasta: t.hasta, porcentaje: t.porcentaje }))
    );
    if (error) throw new Error(traducir(error.message));
  }
  return beneficioId!;
}

export async function borrarBeneficio(id: string): Promise<void> {
  const { error } = await supabase.from("beneficios").delete().eq("id", id);
  if (error) throw new Error(traducir(error.message));
}

/** Arma (o completa) la lista de compradores con su código. Devuelve cuántos sumó. */
export async function armarLista(beneficioId: string): Promise<number> {
  const { data, error } = await supabase.rpc("beneficio_armar_lista", { p_beneficio: beneficioId });
  if (error) throw new Error(traducir(error.message));
  return Number(data ?? 0);
}

export async function fetchDestinatarios(beneficioId: string): Promise<DestinatarioBeneficio[]> {
  const { data, error } = await supabase.rpc("beneficio_destinatarios", { p_beneficio: beneficioId });
  if (error) throw new Error(traducir(error.message));
  return ((data ?? []) as Record<string, unknown>[]).map((d) => ({
    id: d.id as string,
    email: d.email as string,
    nombre: (d.nombre as string) ?? "",
    codigo: d.codigo as string,
    mailAt: (d.mail_at as string | null) ?? null,
    mailCount: Number(d.mail_count ?? 0),
    baja: !!d.baja,
  }));
}

/** Pedidos de la web que usaron el beneficio (cualquier estado). */
export async function contarUsos(beneficioId: string): Promise<{ pedidos: number; confirmados: number }> {
  const { data, error } = await supabase
    .from("ticket_deliveries")
    .select("status, beneficio_codigos!inner(beneficio_id)")
    .eq("beneficio_codigos.beneficio_id", beneficioId);
  if (error) return { pedidos: 0, confirmados: 0 };
  const filas = (data ?? []) as { status: string }[];
  return { pedidos: filas.length, confirmados: filas.filter((f) => f.status === "pending" || f.status === "sent").length };
}

/** Link personal (el que va en el mail). */
export const linkBeneficio = (slug: string, codigo: string, sitio = "https://www.odiseaoficial.com") =>
  `${sitio}/evento/${encodeURIComponent(slug)}?beneficio=${codigo}`;
