import { type Moneda, type Totales, SIN_TOTALES } from "@/lib/moneda";

/**
 * Las cuentas de la caja (v52), sin base ni React, para poder probarlas solas
 * (`scripts/probar-caja.mjs`).
 *
 * Lo que entra es lo cobrado (ventas confirmadas). Lo que sale son las
 * devoluciones, los gastos y las transferencias al administrador o a
 * terceros. Lo que queda es lo que debería estar todavía en las cuentas.
 * **Nunca se suman pesos con dólares**: todo va por moneda.
 */

export type TipoMovimiento = "gasto" | "transferencia";
export type DestinoTransferencia = "administrador" | "tercero";

/** El administrador al que se le transfiere lo recaudado. */
export const ADMINISTRADOR = "Martín Larrama";

export interface MovimientoCaja {
  id: string;
  tipo: TipoMovimiento;
  /** Día del movimiento, `YYYY-MM-DD`. */
  fecha: string;
  monto: number;
  moneda: Moneda;
  /** De qué cuenta de cobro salió. Sin cuenta = efectivo u otro lado. */
  cuentaId?: string;
  eventoId?: string;
  concepto: string;
  /** Sólo gastos. */
  categoria?: string;
  /** Sólo transferencias. */
  destinoTipo?: DestinoTransferencia;
  destino?: string;
  comprobante?: string;
  notas?: string;
  createdAt: string;
}

/** Lo mínimo de una venta que necesita el saldo. */
export interface VentaParaSaldo {
  status: string;
  value: number;
  refundAmount?: number;
  eventId: string;
}

/** Lo mínimo de un evento: su moneda y a qué cuenta cobra. */
export interface EventoParaSaldo {
  id: string;
  currency: Moneda;
  paymentAccountId?: string;
}

export interface Saldo {
  cobrado: Totales;
  devuelto: Totales;
  gastos: Totales;
  transferido: Totales;
  /** cobrado − devuelto − gastos − transferido. Puede dar negativo. */
  queda: Totales;
}

const cero = (): Totales => ({ ...SIN_TOTALES });

const vacio = (): Saldo => ({
  cobrado: cero(),
  devuelto: cero(),
  gastos: cero(),
  transferido: cero(),
  queda: cero(),
});

const confirmada = (s: string) => s === "pending" || s === "sent";

/**
 * El saldo general y, aparte, el de cada cuenta de cobro.
 *
 * Por cuenta: una venta entra en la cuenta de SU evento (que es a donde se
 * transfirió, salvo los casos raros de v45) y una devolución sale de esa
 * misma. Un gasto o una transferencia, de la cuenta que se eligió al cargarlo;
 * sin cuenta va bajo la clave `""`.
 */
export function calcularSaldo(
  ventas: VentaParaSaldo[],
  movimientos: MovimientoCaja[],
  eventos: EventoParaSaldo[]
): { total: Saldo; porCuenta: Record<string, Saldo> } {
  const evento = new Map(eventos.map((e) => [e.id, e]));
  const total = vacio();
  const porCuenta: Record<string, Saldo> = {};
  const de = (cuenta: string | undefined) => (porCuenta[cuenta ?? ""] ??= vacio());

  for (const v of ventas) {
    const ev = evento.get(v.eventId);
    const moneda = ev?.currency ?? "UYU";
    const cuenta = de(ev?.paymentAccountId);
    if (confirmada(v.status)) {
      total.cobrado[moneda] += v.value;
      cuenta.cobrado[moneda] += v.value;
    } else if (v.status === "devuelto") {
      // Se cobró y se devolvió: entra y sale. Si devolvió menos (se quedó con
      // una parte), la diferencia queda en la cuenta.
      const devuelto = v.refundAmount ?? v.value;
      total.cobrado[moneda] += v.value;
      cuenta.cobrado[moneda] += v.value;
      total.devuelto[moneda] += devuelto;
      cuenta.devuelto[moneda] += devuelto;
    }
  }

  for (const m of movimientos) {
    const campo = m.tipo === "gasto" ? "gastos" : "transferido";
    total[campo][m.moneda] += m.monto;
    de(m.cuentaId)[campo][m.moneda] += m.monto;
  }

  const cerrar = (s: Saldo) => {
    for (const mon of ["UYU", "USD"] as const) {
      s.queda[mon] = redondear(s.cobrado[mon] - s.devuelto[mon] - s.gastos[mon] - s.transferido[mon]);
    }
  };
  cerrar(total);
  Object.values(porCuenta).forEach(cerrar);
  return { total, porCuenta };
}

/** Lo transferido, separado entre el administrador y cada tercero. */
export function transferidoPorDestino(movimientos: MovimientoCaja[]): Array<{
  destino: string;
  esAdministrador: boolean;
  totales: Totales;
  cantidad: number;
}> {
  const filas = new Map<string, { destino: string; esAdministrador: boolean; totales: Totales; cantidad: number }>();
  for (const m of movimientos) {
    if (m.tipo !== "transferencia") continue;
    const esAdministrador = m.destinoTipo === "administrador";
    const nombre = esAdministrador ? ADMINISTRADOR : (m.destino ?? "").trim() || "Sin nombre";
    // "juan perez" y "Juan Pérez" son la misma persona para el resumen.
    const clave = esAdministrador ? "\u0000admin" : nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const fila = filas.get(clave) ?? { destino: nombre, esAdministrador, totales: cero(), cantidad: 0 };
    fila.totales[m.moneda] += m.monto;
    fila.cantidad++;
    filas.set(clave, fila);
  }
  // El administrador primero; después los terceros, el que más recibió arriba.
  return [...filas.values()].sort(
    (a, b) =>
      Number(b.esAdministrador) - Number(a.esAdministrador) ||
      b.totales.UYU - a.totales.UYU ||
      b.totales.USD - a.totales.USD
  );
}

/** Gastos por categoría, el más grande arriba. */
export function gastosPorCategoria(movimientos: MovimientoCaja[]): Array<{ categoria: string; totales: Totales; cantidad: number }> {
  const filas = new Map<string, { categoria: string; totales: Totales; cantidad: number }>();
  for (const m of movimientos) {
    if (m.tipo !== "gasto") continue;
    const categoria = (m.categoria ?? "").trim() || "Sin categoría";
    const fila = filas.get(categoria) ?? { categoria, totales: cero(), cantidad: 0 };
    fila.totales[m.moneda] += m.monto;
    fila.cantidad++;
    filas.set(categoria, fila);
  }
  return [...filas.values()].sort((a, b) => b.totales.UYU - a.totales.UYU || b.totales.USD - a.totales.USD);
}

/** Evita el 0,30000000000000004 de sumar decimales. */
const redondear = (n: number) => Math.round(n * 100) / 100;

/** Hoy en hora local, `YYYY-MM-DD` (no `toISOString`: en Uruguay da mañana desde las 21). */
export function hoyLocal(ahora = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`;
}

/** `2026-12-09` → `09/12/2026`, cortando el string (ver formatEventDate). */
export const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return d && m && a ? `${d}/${m}/${a}` : iso;
};
