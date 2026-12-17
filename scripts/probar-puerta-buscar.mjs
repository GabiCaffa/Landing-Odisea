/**
 * Prueba de la búsqueda de la puerta (src/lib/puertaBuscar.ts). Para correrla:
 *
 *   npx esbuild src/lib/puertaBuscar.ts --bundle --format=esm --platform=node \
 *     --outfile=scripts/puertaBuscar.bundle.mjs
 *   node scripts/probar-puerta-buscar.mjs
 *   rm scripts/puertaBuscar.bundle.mjs
 */
import { buscarCompras } from "./puertaBuscar.bundle.mjs";

let fallas = 0;
const check = (nombre, ok, detalle = "") => {
  console.log(`${ok ? "ok " : "MAL"}  ${nombre}${ok ? "" : `  →  ${JSON.stringify(detalle)}`}`);
  if (!ok) fallas++;
};

let n = 0;
const entrada = (venta, numero, extra = {}) => ({
  codigo: `c${++n}`.padEnd(32, "0"),
  deliveryId: venta.id,
  tipo: "General",
  numero,
  anulada: false,
  usadaAt: null,
  nombre: venta.nombre,
  documento: venta.documento ?? "",
  telefono: venta.telefono ?? "",
  email: venta.email ?? "",
  pedido: venta.pedido ?? "",
  cantidad: venta.cantidad,
  ...extra,
});

const juan = { id: "v1", nombre: "Juan Pérez", documento: "4.111.222-3", telefono: "+59899123456", email: "juan@x.com", pedido: "K7Q2XM", cantidad: 3 };
const maria = { id: "v2", nombre: "María José Gómez", documento: "5.333.444-1", telefono: "+59891000111", email: "majo@y.com", cantidad: 2 };
const viejo = { id: "v3", nombre: "Pedro Sin Doc", cantidad: 1 };

const todas = [
  entrada(juan, 2, { usadaAt: "2026-12-19T03:10:00Z" }),
  entrada(juan, 1),
  entrada(juan, 3, { anulada: true }),
  entrada(maria, 1, { usadaAt: "2026-12-19T03:00:00Z" }),
  entrada(maria, 2, { usadaAt: "2026-12-19T03:00:00Z" }),
  entrada(viejo, 1),
];

let r = buscarCompras(todas, "4111222");
check("cédula sin puntos", r.length === 1 && r[0].deliveryId === "v1", r);
check("entradas en orden", r[0].entradas.map((e) => e.numero).join() === "1,2,3");
check("sin usar = 1 (una usada, una anulada)", r[0].sinUsar === 1, r[0].sinUsar);

r = buscarCompras(todas, "4.111.222-3");
check("cédula con puntos y guión", r.length === 1 && r[0].deliveryId === "v1");

r = buscarCompras(todas, "2223");
check("parte de la cédula", r.length === 1 && r[0].deliveryId === "v1");

r = buscarCompras(todas, "099 123 456");
check("teléfono como se dice (099…)", r.length === 1 && r[0].deliveryId === "v1");

r = buscarCompras(todas, "99123456");
check("teléfono sin el 0", r.length === 1 && r[0].deliveryId === "v1");

r = buscarCompras(todas, "12");
check("menos de 3 dígitos no busca", r.length === 0);

r = buscarCompras(todas, "#k7q2xm");
check("número de pedido (minúsculas y #)", r.length === 1 && r[0].deliveryId === "v1");

r = buscarCompras(todas, "jose gomez");
check("nombre sin tildes, varias palabras", r.length === 1 && r[0].deliveryId === "v2");

r = buscarCompras(todas, "gomez maria");
check("palabras en otro orden", r.length === 1 && r[0].deliveryId === "v2");

r = buscarCompras(todas, "majo@");
check("por email", r.length === 1 && r[0].deliveryId === "v2");

r = buscarCompras(todas, "pe");
check("menos de 3 letras no busca", r.length === 0);

r = buscarCompras(todas, "ped");
check("venta sin documento se encuentra por nombre", r.some((c) => c.deliveryId === "v3"));

r = buscarCompras(todas, "e");
check("una letra no busca", r.length === 0);

// Las que tienen entradas sin usar van primero.
const ana1 = { id: "v4", nombre: "Ana Usada", cantidad: 1 };
const ana2 = { id: "v5", nombre: "Ana Libre", cantidad: 1 };
r = buscarCompras([entrada(ana1, 1, { usadaAt: "2026-12-19T03:00:00Z" }), entrada(ana2, 1)], "ana");
check("con entradas sin usar, primero", r[0].deliveryId === "v5" && r[1].deliveryId === "v4", r.map((c) => c.deliveryId));

check("vacío no devuelve nada", buscarCompras(todas, "  ").length === 0);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
