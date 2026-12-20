import { supabase } from "@/lib/supabase";

/**
 * Ubicación privada de un evento (v62): se carga en el formulario del evento y
 * se manda por mail a los que tienen entrada (`api/ubicacion.js`). Vive en su
 * propia tabla, sólo staff, porque `events` es de lectura pública.
 */
export interface UbicacionEvento {
  lugar: string;
  mapsUrl: string;
  indicaciones: string;
}

export const UBICACION_VACIA: UbicacionEvento = { lugar: "", mapsUrl: "", indicaciones: "" };

const FALTA_V62 = "Falta correr la migración v62 en Supabase.";
const esFaltaV62 = (msg: string) => /event_ubicaciones|schema cache|does not exist/i.test(msg);

export const ubicacionVacia = (u: UbicacionEvento) =>
  !u.lugar.trim() && !u.mapsUrl.trim() && !u.indicaciones.trim();

export const mismaUbicacion = (a: UbicacionEvento, b: UbicacionEvento) =>
  a.lugar.trim() === b.lugar.trim() &&
  a.mapsUrl.trim() === b.mapsUrl.trim() &&
  a.indicaciones.trim() === b.indicaciones.trim();

/** Qué le falta para poder guardarse; null si está bien (o vacía, que la borra). */
export function problemaUbicacion(u: UbicacionEvento): string | null {
  if (ubicacionVacia(u)) return null;
  if (!u.lugar.trim()) return "Poné el lugar o la dirección de la ubicación (es lo que se lee en el mail).";
  if (u.mapsUrl.trim() && !/^https:\/\/\S+$/.test(u.mapsUrl.trim())) {
    return "El link de Google Maps tiene que empezar con https://";
  }
  return null;
}

/** La ubicación del evento, o null si no tiene. Tira si falta v62 o no hay permiso. */
export async function fetchUbicacion(eventId: string): Promise<UbicacionEvento | null> {
  const { data, error } = await supabase
    .from("event_ubicaciones")
    .select("lugar, maps_url, indicaciones")
    .eq("event_id", eventId)
    .maybeSingle();
  if (error) throw new Error(esFaltaV62(error.message) ? FALTA_V62 : error.message);
  if (!data) return null;
  return { lugar: data.lugar ?? "", mapsUrl: data.maps_url ?? "", indicaciones: data.indicaciones ?? "" };
}

/** Guarda (o borra, si quedó vacía) la ubicación del evento. */
export async function guardarUbicacion(
  eventId: string,
  u: UbicacionEvento
): Promise<{ ok: boolean; error?: string }> {
  const { error } = ubicacionVacia(u)
    ? await supabase.from("event_ubicaciones").delete().eq("event_id", eventId)
    : await supabase.from("event_ubicaciones").upsert(
        {
          event_id: eventId,
          lugar: u.lugar.trim(),
          maps_url: u.mapsUrl.trim() || null,
          indicaciones: u.indicaciones.trim() || null,
        },
        { onConflict: "event_id" }
      );
  if (!error) return { ok: true };
  return { ok: false, error: esFaltaV62(error.message) ? FALTA_V62 : error.message };
}

export interface ResultadoEnvio {
  enviados: number;
  pendientes?: number;
  restantes?: boolean;
  prueba?: string;
  error?: string;
}

/** Llama a `/api/ubicacion` con la sesión del staff. */
export async function pedirEnvioUbicacion(body: {
  eventId: string;
  prueba?: boolean;
  reenviar?: boolean;
  /** Sólo a estos (los tildados). */
  emails?: string[];
  desde?: string;
}): Promise<ResultadoEnvio> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { enviados: 0, error: "Tu sesión venció: volvé a entrar al panel." };
  let r: Response;
  try {
    r = await fetch("/api/ubicacion", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    return { enviados: 0, error: "No hubo conexión. Probá de nuevo." };
  }
  const json = await r.json().catch(() => null);
  if (!json) {
    return {
      enviados: 0,
      error: import.meta.env.DEV
        ? "En local (npm run dev) /api no existe: el envío anda en Vercel."
        : `El servidor contestó ${r.status}.`,
    };
  }
  return r.ok ? json : { enviados: json.enviados ?? 0, ...json, error: json.error ?? `Error ${r.status}` };
}
