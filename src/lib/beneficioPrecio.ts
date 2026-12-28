/**
 * La cuenta del beneficio para los que ya compraron (v68), sin base de datos.
 * Ver `src/lib/beneficios.ts`.
 */

// ─── La cuenta ──────────────────────────────────────────────────────────────

/** Precio por entrada con el beneficio, sobre el precio de ticketera. */
export function precioConBeneficio(precio: number, comision: number, porcentaje: number): number {
  if (!(porcentaje > 0)) return precio;
  // Primero el precio de ticketera redondeado, el MISMO $ que se ve tachado (700 × 1,15 da 804,99…).
  const base = Math.round(precio * (1 + Math.max(0, comision) / 100));
  return Math.min(precio, Math.round(base * (1 - porcentaje / 100)));
}

/** Cuánto descuenta el beneficio en una línea (respecto del precio de la web). */
export function descuentoBeneficio(precio: number, qty: number, comision: number, porcentaje: number): number {
  return Math.max(0, precio - precioConBeneficio(precio, comision, porcentaje)) * qty;
}

// ─── El link ────────────────────────────────────────────────────────────────

const CODIGO = /^[0-9A-F]{12}$/;

/** El código del link (`?beneficio=…`), o null. */
export function leerBeneficio(search: string): string | null {
  const c = (new URLSearchParams(search).get("beneficio") ?? "").trim().toUpperCase();
  return CODIGO.test(c) ? c : null;
}

/** "lun 28/12, 23:59" en hora de Uruguay. */
export function fmtMomento(iso: string | null): string {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("es-UY", {
    timeZone: "America/Montevideo",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("weekday").replace(".", "")} ${v("day")}/${v("month")}, ${v("hour")}:${v("minute")}`;
}

