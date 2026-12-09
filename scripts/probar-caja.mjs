/**
 * Prueba de las cuentas de la caja (src/lib/cajaCalculo.ts, v52): saldo
 * general y por cuenta, transferido por destino y gastos por categoría.
 *
 *   npx esbuild src/lib/cajaCalculo.ts --bundle --format=esm --platform=node \
 *     --outfile=scripts/caja.bundle.mjs
 *   node scripts/probar-caja.mjs
 *   rm scripts/caja.bundle.mjs
 */
import { calcularSaldo, transferidoPorDestino, gastosPorCategoria, hoyLocal, fechaCorta, ADMINISTRADOR } from "./caja.bundle.mjs";

let fallas = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "ok " : "MAL"}  ${n}${ok ? "" : `  →  ${JSON.stringify(d)}`}`);
  if (!ok) fallas++;
};

const eventos = [
  { id: "colonia", currency: "UYU", paymentAccountId: "gabriel" },
  { id: "paysandu", currency: "UYU", paymentAccountId: "salvador" },
  { id: "punta", currency: "USD", paymentAccountId: "dolares" },
];
const ventas = [
  { status: "sent", value: 1600, eventId: "colonia" },
  { status: "pending", value: 800, eventId: "colonia" },
  { status: "por_confirmar", value: 5000, eventId: "colonia" }, // no pagó: no cuenta
  { status: "devuelto", value: 1000, refundAmount: 1000, eventId: "paysandu" },
  { status: "devuelto", value: 1000, refundAmount: 600, eventId: "paysandu" }, // se quedó con 400
  { status: "sent", value: 2000, eventId: "paysandu" },
  { status: "sent", value: 40, eventId: "punta" },
];
const mov = (o) => ({ id: Math.random().toString(36), fecha: "2026-12-01", concepto: "x", createdAt: "", ...o });
const movimientos = [
  mov({ tipo: "transferencia", monto: 2000, moneda: "UYU", cuentaId: "gabriel", destinoTipo: "administrador", destino: ADMINISTRADOR }),
  mov({ tipo: "transferencia", monto: 500, moneda: "UYU", cuentaId: "salvador", destinoTipo: "tercero", destino: "Juan Pérez" }),
  mov({ tipo: "transferencia", monto: 300, moneda: "UYU", destinoTipo: "tercero", destino: "juan perez" }),
  mov({ tipo: "transferencia", monto: 30, moneda: "USD", cuentaId: "dolares", destinoTipo: "administrador", destino: ADMINISTRADOR }),
  mov({ tipo: "gasto", monto: 250.5, moneda: "UYU", cuentaId: "gabriel", categoria: "Anuncios" }),
  mov({ tipo: "gasto", monto: 99.5, moneda: "UYU", categoria: "Anuncios" }),
  mov({ tipo: "gasto", monto: 12, moneda: "USD", categoria: "Hosting y dominio" }),
  mov({ tipo: "gasto", monto: 100, moneda: "UYU" }),
];

const { total, porCuenta } = calcularSaldo(ventas, movimientos, eventos);
check("cobrado en pesos (confirmadas + devueltas, sin las por confirmar)", total.cobrado.UYU === 1600 + 800 + 1000 + 1000 + 2000, total.cobrado);
check("cobrado en dólares aparte", total.cobrado.USD === 40, total.cobrado);
check("devuelto usa el monto devuelto, no el total", total.devuelto.UYU === 1600, total.devuelto);
check("gastos por moneda", total.gastos.UYU === 450 && total.gastos.USD === 12, total.gastos);
check("transferido por moneda", total.transferido.UYU === 2800 && total.transferido.USD === 30, total.transferido);
check("queda en pesos", total.queda.UYU === 6400 - 1600 - 450 - 2800, total.queda);
check("queda en dólares (puede ser negativo)", total.queda.USD === -2, total.queda);
check("cuenta de Gabriel", porCuenta.gabriel.cobrado.UYU === 2400 && porCuenta.gabriel.queda.UYU === 2400 - 2000 - 250.5, porCuenta.gabriel);
check("cuenta de Salvador (devoluciones salen de ahí)", porCuenta.salvador.queda.UYU === 4000 - 1600 - 500, porCuenta.salvador);
check("sin cuenta: sólo salidas", porCuenta[""].cobrado.UYU === 0 && porCuenta[""].queda.UYU === -(300 + 99.5 + 100), porCuenta[""]);
check("decimales sin ruido", Number.isInteger(total.queda.UYU * 100), total.queda.UYU);

const vacio = calcularSaldo([], [], []);
check("sin datos: todo en cero", vacio.total.queda.UYU === 0 && vacio.total.queda.USD === 0 && Object.keys(vacio.porCuenta).length === 0);

const destinos = transferidoPorDestino(movimientos);
check("el administrador va primero", destinos[0].esAdministrador && destinos[0].destino === ADMINISTRADOR, destinos);
check("el administrador junta pesos y dólares sin sumarlos", destinos[0].totales.UYU === 2000 && destinos[0].totales.USD === 30, destinos[0]);
check("'Juan Pérez' y 'juan perez' son la misma persona", destinos.length === 2 && destinos[1].totales.UYU === 800 && destinos[1].cantidad === 2, destinos);

const cats = gastosPorCategoria(movimientos);
check("gastos agrupados por categoría", cats.find((c) => c.categoria === "Anuncios")?.totales.UYU === 350, cats);
check("sin categoría tiene su fila", cats.some((c) => c.categoria === "Sin categoría" && c.totales.UYU === 100), cats);
check("el más grande arriba", cats[0].categoria === "Anuncios", cats);

check("hoy local a las 22:00 sigue siendo hoy", hoyLocal(new Date(2026, 11, 9, 22, 0)) === "2026-12-09");
check("fecha corta", fechaCorta("2026-12-09") === "09/12/2026");

console.log(fallas ? `\n${fallas} MAL` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
