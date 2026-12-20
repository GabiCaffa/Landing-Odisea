import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * Tus entradas con QR (v65): las mismas del mail de la ticketera, vistas en
 * "Mis pedidos" y en la página de cada pedido. Sólo con sesión; la base
 * devuelve las de tus ventas con el pago confirmado (misma regla que Mis
 * pedidos, v44).
 */
export interface MiEntrada {
  codigo: string;
  /** Número de pedido de la web; null en invitaciones y ventas cargadas a mano. */
  pedido: string | null;
  origen: "web" | "manual" | "invitacion" | string;
  evento: string;
  fecha: string;
  slug: string | null;
  eventoEstado: string;
  tipo: string;
  numero: number;
  de: number;
  usadaAt: string | null;
}

export async function fetchMisEntradas(): Promise<MiEntrada[]> {
  const { data, error } = await supabase.rpc("mis_entradas");
  if (error) throw new Error(error.message);
  type Fila = {
    codigo: string;
    pedido: string | null;
    origen: string;
    evento: string;
    fecha: string;
    slug: string | null;
    evento_estado: string;
    tipo: string;
    numero: number;
    de: number;
    usada_at: string | null;
  };
  return ((data ?? []) as Fila[]).map((f) => ({
    codigo: f.codigo,
    pedido: f.pedido,
    origen: f.origen,
    evento: f.evento,
    fecha: f.fecha,
    slug: f.slug,
    eventoEstado: f.evento_estado,
    tipo: f.tipo ?? "",
    numero: f.numero,
    de: f.de,
    usadaAt: f.usada_at,
  }));
}

/**
 * Las entradas de la cuenta. Sin sesión, o si falla (por ejemplo, sin la
 * migración v65), queda vacío: la página se ve como antes.
 */
export function useMisEntradas(conSesion: boolean): MiEntrada[] {
  const [entradas, setEntradas] = useState<MiEntrada[]>([]);
  useEffect(() => {
    if (!conSesion) {
      setEntradas([]);
      return;
    }
    let vivo = true;
    fetchMisEntradas()
      .then((e) => vivo && setEntradas(e))
      .catch(() => vivo && setEntradas([]));
    return () => {
      vivo = false;
    };
  }, [conSesion]);
  return entradas;
}

/** Hoy en hora local, "AAAA-MM-DD" (toISOString pasa a UTC y desde las 21:00 da mañana). */
export const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
