/**
 * Prueba de los pedidos repetidos (src/lib/pedidosRepetidos.ts). Para correrla:
 *
 *   npx esbuild src/lib/pedidosRepetidos.ts --bundle --format=esm --platform=node \
 *     --outfile=scripts/pedidosRepetidos.bundle.mjs
 *   node scripts/probar-pedidos-repetidos.mjs
 *   rm scripts/pedidosRepetidos.bundle.mjs
 */
import {
  estadoDePedido,
  hayQueFrenar,
  mapaRepetidos,
  mismoPedido,
  resumirRepetidos,
  yaConfirmado,
} from "./pedidosRepetidos.bundle.mjs";

let fallas = 0;
const check = (nombre, ok, detalle = "") => {
  console.log(`${ok ? "ok " : "MAL"}  ${nombre}${ok ? "" : `  →  ${JSON.stringify(detalle)}`}`);
  if (!ok) fallas++;
};

let n = 0;
const pedido = (extra = {}) => ({
  id: `p${++n}`,
  eventId: "ev1",
  firstName: "Juan",
  lastName: "Pérez",
  email: "juan@x.com",
  phone: "+59899111222",
  quantity: 2,
  value: 1600,
  tickets: [],
  status: "por_confirmar",
  origin: "web",
  createdAt: `2026-12-15T1${n}:00:00Z`,
  recoveryCount: 0,
  entradasMailCount: 0,
  ...extra,
});

// Dos pedidos iguales de Juan, uno confirmado con QR, y otra persona.
const a = pedido();
const b = pedido({ email: "JUAN@x.com " }); // mismo mail con mayúsculas y espacio
const c = pedido({ status: "sent", entradasMailAt: "2026-12-15T12:00:00Z", entradasMailCount: 1, quantity: 3, value: 2400 });
const otra = pedido({ email: "ana@x.com", phone: "+59899000000" });
let mapa = mapaRepetidos([a, b, c, otra]);

check("a tiene 2 repetidos", mapa.get(a.id)?.length === 2, mapa.get(a.id)?.map((x) => x.id));
check("ordenados del más viejo al más nuevo", mapa.get(a.id)?.[0].id === b.id && mapa.get(a.id)?.[1].id === c.id);
check("el confirmado también aparece", mapa.get(c.id)?.length === 2);
check("otra persona no está repetida", !mapa.has(otra.id));
check("hayQueFrenar a", hayQueFrenar(a, mapa));
check("no hayQueFrenar otra", !hayQueFrenar(otra, mapa));

const r = resumirRepetidos(a, mapa.get(a.id));
check("resumen total 3", r.total === 3, r);
check("resumen 1 confirmado", r.confirmados === 1, r);
check("resumen 1 con QR", r.conQr === 1, r);
check("resumen 1 igual (misma cantidad y total)", r.iguales === 1, r);

// Mismo teléfono con otro mail también es la misma persona.
const d1 = pedido({ email: "uno@x.com", phone: "+59891000001" });
const d2 = pedido({ email: "otro@x.com", phone: "+59891000001" });
mapa = mapaRepetidos([d1, d2]);
check("mismo teléfono, otro mail = repetido", mapa.get(d1.id)?.[0].id === d2.id);

// Otro evento no cuenta.
const e1 = pedido({ email: "eva@x.com", phone: undefined });
const e2 = pedido({ email: "eva@x.com", phone: undefined, eventId: "ev2" });
mapa = mapaRepetidos([e1, e2]);
check("mismo mail en otro evento no es repetido", !mapa.has(e1.id) && !mapa.has(e2.id));

// Los carritos abandonados y los devueltos no cuentan.
const f1 = pedido({ email: "fede@x.com", phone: undefined });
const f2 = pedido({ email: "fede@x.com", phone: undefined, status: "no_enviada" });
const f3 = pedido({ email: "fede@x.com", phone: undefined, status: "devuelto" });
mapa = mapaRepetidos([f1, f2, f3]);
check("abandonado y devuelto no cuentan", !mapa.has(f1.id) && !mapa.has(f2.id) && !mapa.has(f3.id));

// Sin mail válido ni teléfono no se junta a nadie.
const g1 = pedido({ email: "", phone: undefined });
const g2 = pedido({ email: "", phone: undefined });
mapa = mapaRepetidos([g1, g2]);
check("sin datos de contacto no se juntan", !mapa.has(g1.id) && !mapa.has(g2.id));

// Mail y teléfono en común no lo cuentan dos veces.
const h1 = pedido({ email: "hugo@x.com", phone: "+59892000002" });
const h2 = pedido({ email: "hugo@x.com", phone: "+59892000002" });
mapa = mapaRepetidos([h1, h2]);
check("mail y teléfono en común: un solo repetido", mapa.get(h1.id)?.length === 1);

// Vencido cuenta (puede volver a confirmarse).
const v1 = pedido({ email: "vero@x.com", phone: undefined });
const v2 = pedido({ email: "vero@x.com", phone: undefined, status: "vencido" });
mapa = mapaRepetidos([v1, v2]);
check("vencido cuenta", mapa.get(v1.id)?.length === 1);

check("yaConfirmado pending", yaConfirmado(pedido({ status: "pending" })));
check("yaConfirmado no por_confirmar", !yaConfirmado(pedido()));
check("mismoPedido distinto total", !mismoPedido(pedido(), pedido({ value: 1700 })));
check("estado legible", estadoDePedido(c) === "enviada");

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
