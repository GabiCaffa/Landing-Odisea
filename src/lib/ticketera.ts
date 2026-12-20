import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { traerTodo } from "@/lib/traerTodo";
import type { EntradaPuerta } from "@/lib/puertaBuscar";

/**
 * Ticketera (v59), del lado del panel y de la página pública de la entrada.
 *
 * - `mandarEntradas` llama a `api/entradas.js`, que emite las entradas de una
 *   venta confirmada y le manda al comprador el mail con un QR por entrada.
 * - `validarEntrada` es la puerta: marca la entrada como usada UNA sola vez.
 * - El QR lleva la URL de la entrada (`/entrada/<código>`); `codigoDeQr` saca
 *   el código de lo que se lea, sea la URL o el código suelto.
 */

const faltaV58 = (msg: string) =>
  /entradas|validar_entrada|resumen_puerta|ver_entrada|schema cache|does not exist/i.test(msg)
    ? "Falta correr la migración v59 en Supabase."
    : msg;

export interface ResultadoEnvio {
  enviado: boolean;
  yaEnviado?: boolean;
  entradas?: number;
  para?: string;
  aviso?: string;
}

/** Emite y manda las entradas de una venta. `reenviar` = mandarlas de nuevo (mismos QR). */
export async function mandarEntradas(deliveryId: string, reenviar = false): Promise<ResultadoEnvio> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("La sesión venció: volvé a entrar al panel.");
  let r: Response;
  try {
    r = await fetch("/api/entradas", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ deliveryId, reenviar }),
    });
  } catch {
    throw new Error("No hay conexión con el servidor.");
  }
  // En `npm run dev` (Vite) las funciones de /api no existen: sólo andan en Vercel.
  if (r.status === 404) throw new Error("El mail de las entradas sólo sale desde el sitio publicado en Vercel.");
  const datos = (await r.json().catch(() => null)) as (ResultadoEnvio & { error?: string }) | null;
  if (!r.ok || datos?.error) throw new Error(datos?.error ?? `El servidor contestó ${r.status}`);
  return datos ?? { enviado: false };
}

/** Lo que dice el escáner de la puerta. */
export type ResultadoPuerta = "valida" | "ya_usada" | "anulada" | "otro_evento" | "evento_cancelado" | "no_existe";

export interface Validacion {
  resultado: ResultadoPuerta;
  evento: string | null;
  fecha: string | null;
  titular: string | null;
  tipo: string | null;
  numero: number | null;
  de: number | null;
  usadaAt: string | null;
}

/**
 * Saca el código de lo que leyó la cámara: la URL de la entrada
 * (`…/entrada/<código>`) o el código suelto. 32 caracteres hex; null si no es.
 */
export function codigoDeQr(texto: string): string | null {
  const t = texto.trim().toLowerCase();
  const m = /(?:\/entrada\/)?([a-f0-9]{32})(?:[/?#].*)?$/.exec(t);
  return m ? m[1] : null;
}

/** Valida y marca como usada (una sola vez). `eventoId` = el evento de esta puerta. */
/** De dónde vino la lectura, para el historial (v66). */
export type OrigenLectura = "qr" | "codigo" | "lista";

export async function validarEntrada(
  codigo: string,
  eventoId: string | null,
  origen: OrigenLectura = "qr",
): Promise<Validacion> {
  let { data, error } = await supabase.rpc("validar_entrada", {
    p_codigo: codigo,
    p_evento: eventoId,
    p_origen: origen,
  });
  // Sin v66 la función no tiene el tercer parámetro: se valida igual, sin anotarlo.
  if (error && /p_origen|Could not find the function/i.test(error.message)) {
    ({ data, error } = await supabase.rpc("validar_entrada", { p_codigo: codigo, p_evento: eventoId }));
  }
  if (error) throw new Error(faltaV58(error.message));
  const f = (Array.isArray(data) ? data[0] : data) ?? {};
  return {
    resultado: (f.resultado ?? "no_existe") as ResultadoPuerta,
    evento: f.evento ?? null,
    fecha: f.fecha ?? null,
    titular: f.titular ?? null,
    tipo: f.tipo ?? null,
    numero: f.numero ?? null,
    de: f.de ?? null,
    usadaAt: f.usada_at ?? null,
  };
}

/** Deshacer un ingreso marcado por error. */
export async function deshacerIngreso(codigo: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("deshacer_ingreso", { p_codigo: codigo });
  if (error) throw new Error(faltaV58(error.message));
  return data === true;
}

/** Cuántas entradas válidas tiene el evento y cuántas ya entraron. */
export async function resumenPuerta(eventoId: string): Promise<{ emitidas: number; ingresadas: number }> {
  const { data, error } = await supabase.rpc("resumen_puerta", { p_evento: eventoId });
  if (error) throw new Error(faltaV58(error.message));
  const f = (Array.isArray(data) ? data[0] : data) ?? {};
  return { emitidas: f.emitidas ?? 0, ingresadas: f.ingresadas ?? 0 };
}

/**
 * Todas las entradas emitidas de un evento con los datos de su venta, para
 * buscar al comprador en la puerta (ver `puertaBuscar.ts`). Sólo el staff las
 * lee (RLS de v59). Las anuladas vienen igual: se muestran apagadas.
 */
export async function entradasDelEvento(eventoId: string): Promise<EntradaPuerta[]> {
  type Fila = {
    codigo: string;
    delivery_id: string;
    tipo: string;
    numero: number;
    anulada: boolean;
    usada_at: string | null;
    ticket_deliveries: {
      first_name: string;
      last_name: string;
      document_id: string | null;
      phone: string | null;
      email: string | null;
      order_code: string | null;
      quantity: number;
    } | null;
  };
  let filas: Fila[];
  try {
    filas = await traerTodo<Fila>((desde, hasta) =>
      supabase
        .from("entradas")
        .select(
          "codigo, delivery_id, tipo, numero, anulada, usada_at, ticket_deliveries(first_name, last_name, document_id, phone, email, order_code, quantity)",
        )
        .eq("event_id", eventoId)
        .order("created_at")
        .order("id")
        .range(desde, hasta) as unknown as PromiseLike<{ data: Fila[] | null; error: { message: string } | null }>,
    );
  } catch (e) {
    throw new Error(faltaV58(e instanceof Error ? e.message : String(e)));
  }
  return filas.map((f) => {
    const v = f.ticket_deliveries;
    return {
      codigo: f.codigo,
      deliveryId: f.delivery_id,
      tipo: f.tipo,
      numero: f.numero,
      anulada: f.anulada,
      usadaAt: f.usada_at,
      nombre: v ? `${v.first_name} ${v.last_name}`.trim() : "",
      documento: v?.document_id ?? "",
      telefono: v?.phone ?? "",
      email: v?.email ?? "",
      pedido: v?.order_code ?? "",
      cantidad: v?.quantity ?? 0,
    };
  });
}

/**
 * La búsqueda del rol `puerta` (v64): la hace la base y devuelve hasta 15
 * compras de ese evento, sin email y con sólo los últimos 3 números del
 * teléfono ("··· 456"). Con menos de 3 caracteres no devuelve nada.
 */
export async function buscarEntradasPuerta(eventoId: string, texto: string): Promise<EntradaPuerta[]> {
  type Fila = {
    codigo: string;
    delivery_id: string;
    tipo: string;
    numero: number;
    anulada: boolean;
    usada_at: string | null;
    nombre: string;
    documento: string;
    telefono: string;
    pedido: string;
    cantidad: number;
  };
  const { data, error } = await supabase.rpc("buscar_entradas_puerta", { p_evento: eventoId, p_texto: texto });
  if (error) {
    throw new Error(
      /buscar_entradas_puerta|schema cache/.test(error.message) ? "Falta correr la migración v64 en Supabase." : error.message,
    );
  }
  return ((data ?? []) as Fila[]).map((f) => ({
    codigo: f.codigo,
    deliveryId: f.delivery_id,
    tipo: f.tipo,
    numero: f.numero,
    anulada: f.anulada,
    usadaAt: f.usada_at,
    nombre: f.nombre ?? "",
    documento: f.documento ?? "",
    telefono: f.telefono ?? "",
    email: "",
    pedido: f.pedido ?? "",
    cantidad: f.cantidad ?? 0,
  }));
}

export type EstadoEntrada = "valida" | "usada" | "anulada" | "evento_cancelado";

export interface EntradaPublica {
  estado: EstadoEntrada;
  evento: string;
  fecha: string;
  lugar: string | null;
  slug: string | null;
  tipo: string;
  numero: number;
  de: number;
  nombre: string;
}

/** La entrada vista por su dueño (página pública, sin sesión). null = no existe. */
export async function verEntrada(codigo: string): Promise<EntradaPublica | null> {
  const { data, error } = await supabase.rpc("ver_entrada", { p_codigo: codigo });
  if (error) throw new Error(faltaV58(error.message));
  const f = Array.isArray(data) ? data[0] : data;
  return f ? (f as EntradaPublica) : null;
}

/** "01:12" en hora de Uruguay. */
export function horaUy(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("es-UY", {
    timeZone: "America/Montevideo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/**
 * `mandarEntradas` con el aviso en pantalla (un toast que pasa de "mandando" al
 * resultado). Si falla, la venta queda en Por enviar con "Mandar QR" para
 * reintentar: el pago ya quedó confirmado.
 */
export async function mandarEntradasConAviso(deliveryId: string, email: string, reenviar = false): Promise<boolean> {
  const id = toast.loading(`Mandando las entradas con QR a ${email}…`);
  try {
    const r = await mandarEntradas(deliveryId, reenviar);
    if (r.yaEnviado) toast.info("Ya se le habían mandado los QR. Para mandarlos de nuevo: Reenviar QR.", { id });
    else if (r.aviso) toast.warning(r.aviso, { id });
    else
      toast.success(
        `${r.entradas} entrada${r.entradas === 1 ? "" : "s"} con QR mandada${r.entradas === 1 ? "" : "s"} a ${r.para}`,
        { id },
      );
    return true;
  } catch (e) {
    toast.error(
      `El mail con los QR no salió: ${e instanceof Error ? e.message : String(e)} La venta quedó en Por enviar: tocá "Mandar QR" para reintentar.`,
      { id, duration: 12000 },
    );
    return false;
  }
}

/** Un movimiento de la puerta (v66): una lectura o un "Deshacer". */
export interface MovimientoPuerta {
  id: number;
  creado: string;
  accion: "lectura" | "deshacer";
  origen: OrigenLectura;
  resultado: ResultadoPuerta | "deshecho";
  codigo: string | null;
  eventoEntrada: string | null;
  titular: string | null;
  tipo: string | null;
  numero: number | null;
  de: number | null;
  porNombre: string | null;
}

/** Sin la migración v66 el historial no existe: la pantalla usa el de la sesión. */
export const FALTA_V66 = "Falta correr la migración v66 en Supabase.";

/**
 * El historial guardado de la puerta de un evento, el más nuevo primero. Busca
 * por titular, quién lo hizo o el código. Lo ven admin, operador y puerta.
 */
export async function historialPuerta(eventoId: string, texto = "", limite = 50): Promise<MovimientoPuerta[]> {
  const { data, error } = await supabase.rpc("historial_puerta", {
    p_evento: eventoId,
    p_texto: texto,
    p_limite: limite,
  });
  if (error) {
    throw new Error(/historial_puerta|schema cache|does not exist|Could not find/i.test(error.message) ? FALTA_V66 : error.message);
  }
  type Fila = {
    id: number;
    creado: string;
    accion: MovimientoPuerta["accion"];
    origen: OrigenLectura;
    resultado: MovimientoPuerta["resultado"];
    codigo: string | null;
    evento_entrada: string | null;
    titular: string | null;
    tipo: string | null;
    numero: number | null;
    de: number | null;
    por_nombre: string | null;
  };
  return ((data ?? []) as Fila[]).map((f) => ({
    id: Number(f.id),
    creado: f.creado,
    accion: f.accion,
    origen: f.origen,
    resultado: f.resultado,
    codigo: f.codigo,
    eventoEntrada: f.evento_entrada,
    titular: f.titular,
    tipo: f.tipo,
    numero: f.numero,
    de: f.de,
    porNombre: f.por_nombre,
  }));
}
