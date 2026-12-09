import { supabase } from "@/lib/supabase";
import { traerTodo } from "@/lib/traerTodo";
import { monedaDe, type Moneda } from "@/lib/moneda";
import type { DestinoTransferencia, MovimientoCaja, TipoMovimiento } from "@/lib/cajaCalculo";

/**
 * Gastos y transferencias (v52): tabla `cash_movements`, sólo `is_staff()`
 * (admin y operador). Las cuentas están en `cajaCalculo.ts`.
 */

export const AVISO_V52 = "Falta correr la migración v52 (gastos y transferencias).";

/** Las categorías que el formulario sugiere. Se puede escribir otra. */
export const CATEGORIAS_GASTO = [
  "Anuncios",
  "Hosting y dominio",
  "Servicios de la web",
  "Diseño",
  "Desarrollo",
  "Comisiones bancarias",
  "Otros",
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromDb = (r: any): MovimientoCaja => ({
  id: r.id,
  tipo: r.kind,
  fecha: r.happened_on,
  monto: Number(r.amount),
  moneda: monedaDe(r.currency),
  cuentaId: r.account_id ?? undefined,
  eventoId: r.event_id ?? undefined,
  concepto: r.concept,
  categoria: r.category ?? undefined,
  destinoTipo: r.recipient_kind ?? undefined,
  destino: r.recipient ?? undefined,
  comprobante: r.receipt_path ?? undefined,
  notas: r.notes ?? undefined,
  createdAt: r.created_at,
});

export interface MovimientoInput {
  tipo: TipoMovimiento;
  fecha: string;
  monto: number;
  moneda: Moneda;
  cuentaId: string | null;
  eventoId: string | null;
  concepto: string;
  categoria: string | null;
  destinoTipo: DestinoTransferencia | null;
  destino: string | null;
  comprobante?: string | null;
  notas: string | null;
}

const toDb = (m: MovimientoInput) => {
  const out: Record<string, unknown> = {
    kind: m.tipo,
    happened_on: m.fecha,
    amount: m.monto,
    currency: m.moneda,
    account_id: m.cuentaId,
    event_id: m.eventoId,
    concept: m.concepto.trim(),
    // Cada tipo guarda sólo lo suyo: un gasto pasado a transferencia no tiene
    // que arrastrar la categoría, ni al revés.
    category: m.tipo === "gasto" ? m.categoria?.trim() || null : null,
    recipient_kind: m.tipo === "transferencia" ? m.destinoTipo : null,
    recipient: m.tipo === "transferencia" ? m.destino?.trim() || null : null,
    notes: m.notas?.trim() || null,
  };
  if (m.comprobante !== undefined) out.receipt_path = m.comprobante;
  return out;
};

function traducirError(message: string): string {
  if (/cash_movements/i.test(message) && /does not exist|schema cache|not find/i.test(message)) return AVISO_V52;
  if (/row-level security|permission denied/i.test(message)) return "Tu usuario no tiene permiso para la caja.";
  if (/transferencia_destino/i.test(message)) return "Falta a quién se transfirió.";
  if (/amount/i.test(message) && /check/i.test(message)) return "El monto tiene que ser mayor a cero.";
  return message;
}

/** Todos los movimientos, el más nuevo primero. Tira si la consulta falla. */
export async function fetchMovimientos(): Promise<MovimientoCaja[]> {
  try {
    const data = await traerTodo((desde, hasta) =>
      supabase
        .from("cash_movements")
        .select("*")
        .order("happened_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id")
        .range(desde, hasta)
    );
    return data.map(fromDb);
  } catch (err) {
    throw new Error(traducirError((err as Error).message));
  }
}

export async function crearMovimiento(m: MovimientoInput): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from("cash_movements").insert(toDb(m));
  return error ? { ok: false, error: traducirError(error.message) } : { ok: true };
}

export async function actualizarMovimiento(id: string, m: MovimientoInput): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from("cash_movements").update(toDb(m)).eq("id", id);
  return error ? { ok: false, error: traducirError(error.message) } : { ok: true };
}

export async function borrarMovimiento(id: string): Promise<{ ok: boolean; error?: string }> {
  // `.select` para saber si se borró de verdad: RLS no da error, no borra.
  const { data, error } = await supabase.from("cash_movements").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: traducirError(error.message) };
  if (!data?.length) return { ok: false, error: "No se pudo borrar (¿permiso?)." };
  return { ok: true };
}
