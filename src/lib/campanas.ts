import { supabase } from "@/lib/supabase";
import { fetchAdminSetting, saveAdminSetting } from "@/lib/adminSettings";
import { ASUNTO_CAMPANA, ASUNTO_CARRITO, HTML_CAMPANA } from "../../api/_campana.js";
import { HTML_POR_DEFECTO as HTML_CARRITO } from "../../api/_recupero.js";

/**
 * Campañas de mail (v54), del lado del panel.
 *
 * - La audiencia se guarda en la campaña y la resuelve la BASE
 *   (`proximos_de_campana`): el panel nunca baja la lista de emails.
 * - El envío es `api/campana.js`, de a partes: `enviarCampana` la llama hasta
 *   que no quede nadie y va avisando el avance.
 * - La plantilla de trabajo (la última que se guardó) vive en `admin_settings`,
 *   como la del mail de recuperación (v53).
 */

export type TipoAudiencia = "registrados" | "compradores" | "todos" | "carritos" | "base" | "mixta";

/** Las listas que se pueden juntar en una campaña "mixta" (v57). */
export type FuenteAudiencia = "base" | "registrados" | "compradores";

export const ROTULO_FUENTE: Record<FuenteAudiencia, string> = {
  base: "Base de compradores (planilla)",
  registrados: "Registrados en la web",
  compradores: "Compradores de la web",
};

export interface Audiencia {
  tipo: TipoAudiencia;
  /** Para compradores, "todos" y carritos: vacío = cualquier evento. */
  eventos: string[];
  /**
   * Carritos (v55): incluir a los que ya recibieron un mail de recupero (desde
   * la pestaña o en otra campaña). Sin esto se saltean.
   */
  incluirAvisados?: boolean;
  /** Base de compradores (v56): las ciudades. Vacío = toda la base. */
  lugares?: string[];
  /**
   * Mixta (v57): qué listas se juntan. Un email que está en varias recibe un
   * solo mail. Cada lista usa su filtro: base → `lugares`, registrados →
   * `deptos`, compradores → `eventos`.
   */
  fuentes?: FuenteAudiencia[];
  /** Mixta (v57): departamentos del perfil de los registrados. Vacío = todos; "" = sin cargar. */
  deptos?: string[];
  /**
   * El evento que promociona la campaña (v56): llena {{evento}}, {{fecha}},
   * {{link}} y {{faltan}}. No se usa en carritos (cada uno lleva el suyo).
   */
  promociona?: string | null;
}

export interface Campana {
  id: string;
  asunto: string;
  html: string;
  audiencia: Audiencia;
  createdAt: string;
  enviados: number;
  terminadaAt: string | null;
}

export const ROTULO_AUDIENCIA: Record<TipoAudiencia, string> = {
  registrados: "Todos los registrados",
  compradores: "Los que compraron",
  todos: "Registrados y compradores",
  carritos: "Carritos abandonados",
  base: "Base de compradores (por ciudad)",
  mixta: "Varias listas",
};

const faltaV54 = (msg: string) =>
  /mail_campanas|contar_audiencia|proximos_de_campana|mail_bajas|schema cache|does not exist/i.test(msg)
    ? "Falta correr la migración v54 en Supabase."
    : msg;

export async function fetchCampanas(): Promise<Campana[]> {
  const { data, error } = await supabase
    .from("mail_campanas")
    .select("id, asunto, html, audiencia, created_at, enviados, terminada_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(faltaV54(error.message));
  return (data ?? []).map((r) => ({
    id: r.id,
    asunto: r.asunto,
    html: r.html,
    audiencia: {
      tipo: r.audiencia?.tipo ?? "registrados",
      eventos: r.audiencia?.eventos ?? [],
      incluirAvisados: r.audiencia?.incluirAvisados ?? false,
      lugares: r.audiencia?.lugares ?? [],
      promociona: r.audiencia?.promociona ?? null,
      fuentes: r.audiencia?.fuentes ?? [],
      deptos: r.audiencia?.deptos ?? [],
    },
    createdAt: r.created_at,
    enviados: r.enviados ?? 0,
    terminadaAt: r.terminada_at,
  }));
}

export async function contarAudiencia(a: Audiencia): Promise<{ destinatarios: number; bajas: number }> {
  const { data, error } = await supabase.rpc("contar_audiencia", { p_audiencia: a });
  if (error) throw new Error(faltaV54(error.message));
  const fila = Array.isArray(data) ? data[0] : data;
  return { destinatarios: fila?.destinatarios ?? 0, bajas: fila?.bajas ?? 0 };
}

const faltaV57 = (msg: string) =>
  /desglose_audiencia|departamentos_registrados|_fuentes_campana|schema cache|does not exist/i.test(msg)
    ? "Falta correr la migración v57 en Supabase."
    : msg;

/** Cuántos aporta cada lista, sin bajas (v57). La suma menos el total son los repetidos. */
export async function desgloseAudiencia(a: Audiencia): Promise<Partial<Record<FuenteAudiencia, number>>> {
  const { data, error } = await supabase.rpc("desglose_audiencia", { p_audiencia: a });
  if (error) throw new Error(faltaV57(error.message));
  return Object.fromEntries(((data ?? []) as { fuente: string; cantidad: number }[]).map((r) => [r.fuente, r.cantidad]));
}

export interface DepartamentoRegistrados {
  /** "" = el perfil no tiene departamento cargado. */
  departamento: string;
  cantidad: number;
}

/** Departamentos de los registrados, con cuántos hay (sin bajas), el más grande primero (v57). */
export async function fetchDepartamentosRegistrados(): Promise<DepartamentoRegistrados[]> {
  const { data, error } = await supabase.rpc("departamentos_registrados");
  if (error) throw new Error(faltaV57(error.message));
  return (data ?? []) as DepartamentoRegistrados[];
}

export async function crearCampana(p: { asunto: string; html: string; audiencia: Audiencia }): Promise<string> {
  const { data, error } = await supabase
    .from("mail_campanas")
    .insert({ asunto: p.asunto, html: p.html, audiencia: p.audiencia })
    .select("id")
    .single();
  if (error) throw new Error(faltaV54(error.message));
  return data.id as string;
}

export async function borrarCampana(id: string): Promise<void> {
  const { error } = await supabase.from("mail_campanas").delete().eq("id", id);
  if (error) throw new Error(faltaV54(error.message));
}

// ─── Bajas ─────────────────────────────────────────────────────────────────

export interface Baja {
  email: string;
  origen: "link" | "staff";
  createdAt: string;
}

export async function fetchBajas(): Promise<Baja[]> {
  const { data, error } = await supabase
    .from("mail_bajas")
    .select("email, origen, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(faltaV54(error.message));
  return (data ?? []).map((b) => ({ email: b.email, origen: b.origen, createdAt: b.created_at }));
}

/** Una baja pedida por otro lado (WhatsApp, Instagram). */
export async function agregarBaja(email: string): Promise<void> {
  const limpio = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)) throw new Error("Ese email no es válido.");
  const { error } = await supabase.from("mail_bajas").insert({ email: limpio, origen: "staff" });
  if (error && error.code !== "23505") throw new Error(faltaV54(error.message));
}

export async function quitarBaja(email: string): Promise<void> {
  const { error } = await supabase.from("mail_bajas").delete().eq("email", email);
  if (error) throw new Error(faltaV54(error.message));
}

// ─── Plantilla de trabajo ──────────────────────────────────────────────────

export const CLAVE_PLANTILLA_CAMPANA = "mail_campana_plantilla";

export interface PlantillaCampana {
  asunto: string;
  html: string;
}

export const PLANTILLA_CAMPANA_POR_DEFECTO: PlantillaCampana = { asunto: ASUNTO_CAMPANA, html: HTML_CAMPANA };

/** Para carritos abandonados: la misma de "seguí con tu compra" del recupero (v53). */
export const PLANTILLA_CARRITO_POR_DEFECTO: PlantillaCampana = { asunto: ASUNTO_CARRITO, html: HTML_CARRITO };

export async function leerPlantillaCampana(): Promise<PlantillaCampana> {
  const valor = await fetchAdminSetting(CLAVE_PLANTILLA_CAMPANA);
  if (!valor) return PLANTILLA_CAMPANA_POR_DEFECTO;
  try {
    const p = JSON.parse(valor);
    if (typeof p?.asunto === "string" && typeof p?.html === "string" && p.html.trim()) return p;
  } catch {
    /* valor roto: la de fábrica */
  }
  return PLANTILLA_CAMPANA_POR_DEFECTO;
}

export const guardarPlantillaCampana = (p: PlantillaCampana) =>
  saveAdminSetting(CLAVE_PLANTILLA_CAMPANA, JSON.stringify(p));

// ─── Plantillas listas (v56) ───────────────────────────────────────────────

/**
 * Mails ya diseñados, en `public/mails/plantillas/` (se bajan al elegirlos, no
 * viajan en el panel). Usan las variables de siempre: {{faltan}}, {{link}},
 * {{baja}}… `eventoSlug` es el evento que promocionan: al elegir la plantilla
 * se elige solo.
 */
export interface PlantillaLista {
  id: string;
  nombre: string;
  asunto: string;
  archivo: string;
  eventoSlug?: string;
}

export const PLANTILLAS_LISTAS: PlantillaLista[] = [
  {
    id: "navidad-colonia",
    nombre: "Navidad Colonia (Plaza de Toros)",
    asunto: "{{faltan}} para Navidad: ¿vos todavía no tenés tu entrada?",
    archivo: "/mails/plantillas/navidad-colonia.html",
    eventoSlug: "navidad-colonia",
  },
  {
    id: "navidad-paysandu",
    nombre: "Navidad en el Golf (Paysandú)",
    asunto: "{{faltan}} para Navidad: ¿vos todavía no tenés tu entrada?",
    archivo: "/mails/plantillas/navidad-paysandu.html",
    eventoSlug: "navidad-en-el-golf-paysandu",
  },
];

export async function cargarPlantillaLista(p: PlantillaLista): Promise<PlantillaCampana> {
  const r = await fetch(p.archivo, { cache: "no-store" });
  const html = r.ok ? await r.text() : "";
  // Sin el archivo, el rewrite de la SPA devuelve la página del sitio.
  if (!html.includes("{{")) throw new Error(`No se encontró la plantilla ${p.archivo}`);
  return { asunto: p.asunto, html };
}

// ─── Envío ─────────────────────────────────────────────────────────────────

async function llamar(cuerpo: object): Promise<{ status: number; datos: Record<string, unknown> | null }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("La sesión venció: volvé a entrar al panel.");
  let r: Response;
  try {
    r = await fetch("/api/campana", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(cuerpo),
    });
  } catch {
    throw new Error("No hay conexión con el servidor.");
  }
  // En `npm run dev` (Vite) las funciones de /api no existen: sólo andan en Vercel.
  if (r.status === 404) throw new Error("El envío de mails sólo funciona en el sitio publicado en Vercel, no en local.");
  return { status: r.status, datos: await r.json().catch(() => null) };
}

export async function enviarPruebaCampana(p: PlantillaCampana, promociona?: string | null): Promise<string> {
  const { status, datos } = await llamar({ prueba: true, asunto: p.asunto, html: p.html, promociona: promociona ?? null });
  if (status >= 300) throw new Error((datos?.error as string) ?? `El servidor contestó ${status}`);
  return String(datos?.prueba ?? "");
}

/**
 * Manda una campaña entera, llamando a la función de a partes. Si algo falla
 * se corta y lo dice: lo que salió quedó anotado y se puede SEGUIR después.
 */
export async function enviarCampana(
  id: string,
  alAvanzar: (total: number) => void
): Promise<{ total: number; terminada: boolean; error?: string }> {
  let total = 0;
  for (let vuelta = 0; vuelta < 500; vuelta++) {
    const { status, datos } = await llamar({ campanaId: id });
    if (typeof datos?.total === "number") total = datos.total;
    alAvanzar(total);
    if (status >= 300 || datos?.error) {
      return { total, terminada: false, error: (datos?.error as string) ?? `El servidor contestó ${status}` };
    }
    if (datos?.restantes === false) return { total, terminada: true };
  }
  return { total, terminada: false, error: "Se cortó por seguridad: volvé a tocar Seguir." };
}

/**
 * La audiencia en una línea, para la lista de campañas y la confirmación:
 * "Base (Colonia, Nueva Helvecia) + Registrados (Colonia) + Compradores de NAVIDAD COLONIA".
 */
export function describirAudiencia(a: Audiencia, nombresEventos: (ids: string[]) => string): string {
  const deEventos = a.eventos.length ? ` de ${nombresEventos(a.eventos)}` : "";
  const ciudades = a.lugares?.length ? a.lugares.join(", ") : "todas las ciudades";
  if (a.tipo === "mixta") {
    const partes = (a.fuentes ?? []).map((f) =>
      f === "base"
        ? `Base (${ciudades})`
        : f === "registrados"
          ? `Registrados (${a.deptos?.length ? a.deptos.map((d) => d || "sin departamento").join(", ") : "todo el país"})`
          : `Compradores${deEventos || " de cualquier evento"}`,
    );
    return partes.join(" + ") || "Ninguna lista";
  }
  if (a.tipo === "base") return `${ROTULO_AUDIENCIA.base} · ${ciudades}`;
  return `${ROTULO_AUDIENCIA[a.tipo]}${a.tipo !== "registrados" ? deEventos : ""}`;
}
