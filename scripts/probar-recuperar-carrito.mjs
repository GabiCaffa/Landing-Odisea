/**
 * Prueba del carrito que vuelve desde el mail (v60): el link que arma
 * `api/_recupero.js` y lo que lee la página del evento (src/lib/recuperarCarrito.ts).
 *
 *   npx esbuild src/lib/recuperarCarrito.ts --bundle --format=esm --platform=node \
 *     --outfile=scripts/recuperarCarrito.bundle.mjs
 *   node scripts/probar-recuperar-carrito.mjs
 *   rm scripts/recuperarCarrito.bundle.mjs
 */
import { carritoParaUrl, linkDePedido, valoresDe } from "../api/_recupero.js";
import { leerCarrito } from "./recuperarCarrito.bundle.mjs";

let fallas = 0;
const check = (nombre, ok, detalle = "") => {
  console.log(`${ok ? "ok " : "MAL"}  ${nombre}${ok ? "" : `  →  ${JSON.stringify(detalle)}`}`);
  if (!ok) fallas++;
};

const GEN = "11111111-1111-4111-8111-111111111111";
const VIP = "22222222-2222-4222-8222-222222222222";
const VIEJO = "33333333-3333-4333-8333-333333333333";
const tickets = [
  { ticketTypeId: GEN, name: "General", price: 800, active: true, sortOrder: 0 },
  { ticketTypeId: VIP, name: "VIP", price: 1500, active: true, sortOrder: 1 },
  { ticketTypeId: VIEJO, name: "General – 1er lote", price: 600, active: false, sortOrder: 2 },
];
const search = (link) => new URL(link).search;

// Armado
const c = carritoParaUrl([
  { ticket_type_id: GEN, quantity: 2 },
  { ticket_type_id: VIP, quantity: 1 },
  { ticket_type_id: GEN, quantity: 1 },
  { ticket_type_id: "no-es-un-id", quantity: 3 },
  { ticket_type_id: VIP, quantity: 0 },
]);
check("carrito junta por tipo y saltea lo inválido", c === `${GEN}:3,${VIP}:1`, c);
check("carrito vacío", carritoParaUrl(null) === "" && carritoParaUrl([]) === "");
check("tope de 20 por tipo", carritoParaUrl([{ ticket_type_id: GEN, quantity: 50 }]) === `${GEN}:20`);

const link = linkDePedido({ slug: "nacho-fest", pedido: "k7q2xm", carrito: c });
check("link con pedido y carrito", link.startsWith("https://www.odiseaoficial.com/evento/nacho-fest?pedido=K7Q2XM&carrito="), link);
check("link sin pedido = la página", linkDePedido({ slug: "nacho-fest", pedido: null, carrito: c }) === "https://www.odiseaoficial.com/evento/nacho-fest");
check("pedido inválido no viaja", !linkDePedido({ slug: "x", pedido: "<script>" }).includes("pedido"));
check("sin slug = la home", linkDePedido({ slug: null, pedido: "K7Q2XM" }).endsWith("/#eventos"));
check("ningún dato personal en el link", !/juan|@|099/i.test(valoresDe({ nombre: "Juan", slug: "x", pedido: "K7Q2XM", carrito: c }).link));
check("el mail usa el link con carrito", valoresDe({ slug: "nacho-fest", pedido: "K7Q2XM", carrito: c }).link === link);

// Lectura (la vuelta completa)
const r = leerCarrito(search(link), tickets);
check("vuelve el pedido", r?.pedido === "K7Q2XM", r);
check("vuelven las cantidades por nombre", r?.cantidades.General === 3 && r?.cantidades.VIP === 1, r);
check("nada falta", r?.faltan === 0, r);

const conViejo = leerCarrito(`?pedido=K7Q2XM&carrito=${VIEJO}:2,${GEN}:1`, tickets);
check("lote que ya no se vende: se avisa y no se pone", conViejo?.faltan === 2 && !("General – 1er lote" in conViejo.cantidades) && conViejo.cantidades.General === 1, conViejo);

check("sin pedido = nada", leerCarrito(`?carrito=${GEN}:2`, tickets) === null);
check("pedido inválido = nada", leerCarrito(`?pedido=AB&carrito=${GEN}:2`, tickets) === null);
check("pedido sin carrito: el número igual", leerCarrito(`?pedido=K7Q2XM`, tickets)?.pedido === "K7Q2XM");
const basura = leerCarrito(`?pedido=K7Q2XM&carrito=${GEN}:-3,${GEN}:abc,:2,${VIP}:99`, tickets);
check("cantidades raras se ignoran o se topean", basura && basura.cantidades.General === undefined && basura.cantidades.VIP === 20, basura);

console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
