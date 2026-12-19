/* eslint-disable @typescript-eslint/no-explicit-any -- filas crudas de Supabase, se tipan al mapearlas */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * Sorteos entre los que compraron entradas (v58). Participa sólo quien TOCA
 * "Participar" (`raffle_join`), con sesión y con una compra del evento en
 * "Por enviar" o "Enviada", con monto, antes del cierre; una chance por persona
 * (email o teléfono). Los ganadores salen sólo de `raffle_draw()`.
 */

export type EstadoSorteo = "draft" | "open" | "drawn";

export interface Sorteo {
  id: string;
  eventId: string;
  slug?: string;
  title: string;
  prize: string;
  description: string;
  winnersCount: number;
  status: EstadoSorteo;
  /** Cierre de la participación = hora del sorteo. */
  closesAt: string;
  drawnAt?: string;
  participantsAtDraw?: number;
  /** Cuántos tocaron "Participar" (lo mantiene un trigger; llega por realtime). */
  entriesCount: number;
}

/** Para el panel: con contacto. */
export interface Participante {
  personKey: string;
  deliveryId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  tickets: number;
  purchases: number;
  firstAt: string;
  /** Tocó "Participar". Sólo estos entran al sorteo. */
  joined: boolean;
  joinedAt?: string;
}

export interface GanadorPanel {
  id: string;
  personKey: string;
  deliveryId?: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  displayName: string;
  position: number;
  alternate: boolean;
  createdAt: string;
}

/** Para la web: sin contacto. */
export interface GanadorPublico {
  position: number;
  displayName: string;
  alternate: boolean;
}

/**
 * - `participa`: ya tocó Participar.
 * - `puede`: tiene una compra confirmada y todavía no se anotó.
 * - `por_confirmar`: su pedido todavía no se confirmó.
 * - `no`: sin compra para ese evento (o sin sesión).
 */
export type MiEstado = "participa" | "puede" | "por_confirmar" | "no";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const desdeDb = (r: any): Sorteo => ({
  id: r.id,
  eventId: r.event_id,
  slug: r.slug ?? undefined,
  title: r.title,
  prize: r.prize ?? "",
  description: r.description ?? "",
  winnersCount: r.winners_count,
  status: r.status,
  closesAt: r.closes_at,
  drawnAt: r.drawn_at ?? undefined,
  participantsAtDraw: r.participants_at_draw ?? undefined,
  entriesCount: Number(r.entries_count ?? 0),
});

export const rutaDeSorteo = (s: Pick<Sorteo, "id" | "slug">) => `/sorteo/${s.slug || s.id}`;

/** ¿Se puede seguir participando? (abierto y antes del cierre). */
export const participacionAbierta = (s: Sorteo, ahora = Date.now()) =>
  s.status === "open" && ahora < Date.parse(s.closesAt);

/** "Viernes 18/12, 20:00" en hora de Uruguay. */
export const fmtCierre = (iso: string) => {
  const partes = new Intl.DateTimeFormat("es-UY", {
    weekday: "long",
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Montevideo",
  }).formatToParts(new Date(iso));
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  const dia = v("weekday");
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${v("day")}/${v("month")}, ${v("hour")}:${v("minute")}`;
};

/** Faltan d/h/m/s hasta `iso`. */
export const faltan = (iso: string, ahora = Date.now()) => {
  const ms = Math.max(0, Date.parse(iso) - ahora);
  const s = Math.floor(ms / 1000);
  return { ms, dias: Math.floor(s / 86400), horas: Math.floor((s % 86400) / 3600), minutos: Math.floor((s % 3600) / 60), segundos: s % 60 };
};

const sinMigrar = (e: { message?: string; code?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /raffle/i.test(e.message ?? "") && /does not exist|schema cache/i.test(e.message ?? ""));

export const mensajeDeSorteo = (err: unknown): string => {
  const m = (err as { message?: string } | null)?.message ?? "";
  if (sinMigrar(err as any)) return "Falta correr la migración v58 (sorteos).";
  if (/raffles_slug_unico|duplicate key/i.test(m)) return "Esa dirección ya la usa otro sorteo.";
  if (/raffles_slug_formato/i.test(m)) return "La dirección sólo puede tener minúsculas, números y guiones.";
  return m || "No se pudo completar.";
};

// ─── Web pública ────────────────────────────────────────────────────────────

/** Los sorteos visibles (no borrador), el más nuevo primero. Si falta la migración, []. */
export async function fetchSorteosVisibles(): Promise<Sorteo[]> {
  const { data, error } = await supabase
    .from("raffles")
    .select("*")
    .neq("status", "draft")
    .order("created_at", { ascending: false });
  if (error) {
    if (sinMigrar(error)) return [];
    throw error;
  }
  return (data ?? []).map(desdeDb);
}

export async function fetchSorteoPorClave(clave: string): Promise<Sorteo | null> {
  const q = supabase.from("raffles").select("*").neq("status", "draft");
  const { data, error } = await (ES_UUID.test(clave) ? q.eq("id", clave) : q.eq("slug", clave)).limit(1);
  if (error) {
    if (sinMigrar(error)) return null;
    throw error;
  }
  return data?.[0] ? desdeDb(data[0]) : null;
}

export async function fetchGanadoresPublicos(id: string): Promise<GanadorPublico[]> {
  const { data, error } = await supabase.rpc("raffle_public_winners", { p_raffle: id });
  if (error) throw error;
  return ((data ?? []) as any[]).map((r) => ({
    position: r.place,
    displayName: r.display_name,
    alternate: r.alternate,
  }));
}

export async function fetchMiEstado(id: string): Promise<MiEstado> {
  const { data, error } = await supabase.rpc("raffle_my_status", { p_raffle: id });
  if (error) throw error;
  return data === "participa" || data === "puede" || data === "por_confirmar" ? data : "no";
}

/** Tocar "Participar". Devuelve el estado nuevo, o "cerrado". */
export async function participar(id: string): Promise<MiEstado | "cerrado"> {
  const { data, error } = await supabase.rpc("raffle_join", { p_raffle: id });
  if (error) throw error;
  return data === "cerrado" ? "cerrado" : data === "participa" || data === "puede" || data === "por_confirmar" ? data : "no";
}

/**
 * La chance de cada participante, en %: ganadores / anotados, con tope 100.
 * "4,7" con un decimal por debajo de 10, entero arriba.
 */
export const chance = (ganadores: number, anotados: number): string => {
  if (anotados <= 0) return "100";
  const p = Math.min(100, (ganadores / anotados) * 100);
  return p >= 10 ? String(Math.round(p)) : p.toFixed(1).replace(".", ",");
};

/**
 * Cuántos se anotaron, en vivo: el número llega por realtime (cambia
 * `raffles.entries_count`) y, por si el socket se corta, se vuelve a pedir
 * cada 20 s con la pestaña a la vista.
 *
 * `realtime = false` (la home y la página del evento): sólo el número al
 * cargar. Cada pestaña con realtime es una conexión abierta a Supabase, que
 * tiene un tope de conexiones simultáneas; con el tráfico de anuncios de la
 * home se llegaría. El vivo queda para `/sorteo`.
 */
export const useAnotadosEnVivo = (sorteo: Sorteo | null | undefined, realtime = true): number | null => {
  const [n, setN] = useState<number | null>(sorteo?.entriesCount ?? null);
  const id = sorteo?.id;
  useEffect(() => {
    setN(sorteo?.entriesCount ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    if (!id || !realtime) return;
    const canal = supabase
      .channel(`sorteo-${id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "raffles", filter: `id=eq.${id}` },
        (payload) => {
          const v = (payload.new as { entries_count?: number }).entries_count;
          if (typeof v === "number") setN(v);
        }
      )
      .subscribe();
    const traer = () =>
      supabase
        .from("raffles")
        .select("entries_count")
        .eq("id", id)
        .maybeSingle()
        .then(({ data }) => {
          if (data && typeof data.entries_count === "number") setN(data.entries_count);
        });
    const t = window.setInterval(() => {
      if (!document.hidden) void traer();
    }, 20_000);
    return () => {
      window.clearInterval(t);
      void supabase.removeChannel(canal);
    };
  }, [id, realtime]);
  return n;
};

/**
 * El sorteo para la home: el abierto que cierra antes o, si no hay, el último
 * sorteado en los últimos 3 días (para mostrar los ganadores).
 */
let pendiente: Promise<Sorteo[]> | null = null;
export const useSorteoDestacado = (): Sorteo | null => {
  const [todos, setTodos] = useState<Sorteo[]>([]);
  useEffect(() => {
    let vivo = true;
    pendiente ??= fetchSorteosVisibles().catch(() => []);
    pendiente.then((s) => vivo && setTodos(s));
    return () => {
      vivo = false;
    };
  }, []);
  const ahora = Date.now();
  const abiertos = todos
    .filter((s) => participacionAbierta(s, ahora))
    .sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt));
  if (abiertos[0]) return abiertos[0];
  const reciente = todos.find(
    (s) => s.status === "drawn" && s.drawnAt && ahora - Date.parse(s.drawnAt) < 3 * 86400_000
  );
  if (reciente) return reciente;
  // Cerró la participación pero el staff todavía no sorteó: antes desaparecía
  // de la home justo cuando la gente lo busca ("¿ya salieron?"). Se muestra
  // como "estamos sorteando" hasta 7 días después del cierre.
  const sorteando = todos.find(
    (s) => s.status === "open" && ahora >= Date.parse(s.closesAt) && ahora - Date.parse(s.closesAt) < 7 * 86400_000
  );
  return sorteando ?? null;
};

// ─── Panel ──────────────────────────────────────────────────────────────────

export async function fetchSorteos(): Promise<Sorteo[]> {
  const { data, error } = await supabase.from("raffles").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(desdeDb);
}

export interface SorteoForm {
  eventId: string;
  slug: string;
  title: string;
  prize: string;
  description: string;
  winnersCount: number;
  status: EstadoSorteo;
  closesAt: string;
}

const aDb = (f: Partial<SorteoForm>) => {
  const o: Record<string, unknown> = {};
  if (f.eventId !== undefined) o.event_id = f.eventId;
  if (f.slug !== undefined) o.slug = f.slug.trim() || null;
  if (f.title !== undefined) o.title = f.title.trim();
  if (f.prize !== undefined) o.prize = f.prize.trim();
  if (f.description !== undefined) o.description = f.description.trim();
  if (f.winnersCount !== undefined) o.winners_count = f.winnersCount;
  if (f.status !== undefined) o.status = f.status;
  if (f.closesAt !== undefined) o.closes_at = f.closesAt;
  return o;
};

export async function createSorteo(f: SorteoForm): Promise<Sorteo> {
  const { data, error } = await supabase.from("raffles").insert(aDb(f)).select("*").single();
  if (error) throw error;
  return desdeDb(data);
}

export async function updateSorteo(id: string, f: Partial<SorteoForm>): Promise<Sorteo> {
  const { data, error } = await supabase.from("raffles").update(aDb(f)).eq("id", id).select("*").single();
  if (error) throw error;
  return desdeDb(data);
}

export async function fetchParticipantesSorteo(id: string): Promise<Participante[]> {
  const { data, error } = await supabase.rpc("raffle_participants", { p_raffle: id });
  if (error) throw error;
  return ((data ?? []) as any[]).map((r) => ({
    personKey: r.person_key,
    deliveryId: r.delivery_id,
    firstName: r.first_name ?? "",
    lastName: r.last_name ?? "",
    email: r.email ?? undefined,
    phone: r.phone ?? undefined,
    tickets: r.tickets,
    purchases: r.purchases,
    firstAt: r.first_at,
    joined: !!r.joined,
    joinedAt: r.joined_at ?? undefined,
  }));
}

const ganadorDesdeDb = (r: any): GanadorPanel => ({
  id: r.id,
  personKey: r.person_key,
  deliveryId: r.delivery_id ?? undefined,
  firstName: r.first_name ?? "",
  lastName: r.last_name ?? "",
  email: r.email ?? undefined,
  phone: r.phone ?? undefined,
  displayName: r.display_name,
  position: r.position,
  alternate: r.alternate,
  createdAt: r.created_at,
});

export async function fetchGanadoresPanel(id: string): Promise<GanadorPanel[]> {
  const { data, error } = await supabase
    .from("raffle_winners")
    .select("*")
    .eq("raffle_id", id)
    .order("position");
  if (error) throw error;
  return (data ?? []).map(ganadorDesdeDb);
}

/** El sorteo principal (`suplente = false`) o un suplente más. */
export async function sortear(id: string, suplente = false): Promise<GanadorPanel[]> {
  const { data, error } = await supabase.rpc("raffle_draw", { p_raffle: id, p_alternate: suplente });
  if (error) throw error;
  return ((data ?? []) as any[]).map(ganadorDesdeDb);
}

/** "Juan P." — lo mismo que arma la base, para la animación de la pantalla. */
export const nombreCorto = (first: string, last: string) => {
  const n = first.trim().split(/\s+/)[0] ?? "";
  const nombre = n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : "";
  const a = last.trim();
  return a ? `${nombre} ${a.charAt(0).toUpperCase()}.` : nombre;
};
