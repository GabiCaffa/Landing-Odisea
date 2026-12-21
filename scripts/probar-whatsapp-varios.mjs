// Prueba de src/lib/whatsappVarios.ts. Se corre con:
//   npx esbuild src/lib/whatsappVarios.ts --bundle --format=esm --platform=node --outfile=scripts/whatsappVarios.bundle.mjs
//   node scripts/probar-whatsapp-varios.mjs && rm scripts/whatsappVarios.bundle.mjs
import * as W from "./whatsappVarios.bundle.mjs";

let ok = 0, mal = 0;
const check = (c, m) => { if (c) ok++; else { mal++; console.log("FALLA:", m); } };

const v = (id, nombre, tel, email, status, tickets, extra = {}) => {
  const [firstName, ...resto] = nombre.split(" ");
  return { id, firstName, lastName: resto.join(" "), phone: tel, email, quantity: tickets.reduce((s, t) => s + t.quantity, 0) || 1, status, origin: "web", tickets, ...extra };
};
const VIP = (q) => ({ ticketTypeId: "vip", name: "VIP +30", quantity: q });
const GEN = (q) => ({ ticketTypeId: "gen", name: "General", quantity: q });

const ventas = [
  v("1", "José Núñez", "+598 99 123 456", "jose@x.com", "sent", [VIP(2)], { orderCode: "AAA111" }),
  v("2", "José Núñez", "+59899123456", "otro@x.com", "pending", [VIP(1), GEN(1)], { orderCode: "BBB222" }), // misma persona por teléfono
  v("3", "Ana Pérez", "", "ana@x.com", "sent", [GEN(3)]),
  v("4", "Luis Díaz", "+59891000000", "luis@x.com", "por_confirmar", [VIP(1)]),
  v("5", "Sofía Rey", "+59892000000", "sofi@x.com", "no_enviada", [VIP(1)]),   // carrito: nunca
  v("6", "Pedro Gil", "+59893000000", "pedro@x.com", "devuelto", [VIP(1)]),     // devuelto: nunca
  v("7", "Marta Sol", "+59894000000", "marta@x.com", "sent", [], { quantity: 2 }), // sin desglose
  v("8", "Invi Tado", "+59895000000", "inv@x.com", "sent", [], { origin: "invitacion", quantity: 1 }),
  v("9", "Ana Pérez", "", "ANA@x.com ", "pending", [VIP(1)]),                   // misma por mail
];

// Tipos
let tipos = W.tiposDe(ventas, "confirmadas");
const tVip = tipos.find((t) => t.id === "vip");
check(tVip && tVip.personas === 2 && tVip.entradas === 4, "VIP: 2 personas (José, Ana) y 4 entradas: " + JSON.stringify(tVip));
check(tipos.some((t) => t.id === W.SIN_TIPO) && tipos.some((t) => t.id === W.INVITACION), "sin tipo e invitación aparecen");
check(!tipos.some((t) => t.personas === 0), "sin tipos vacíos");
tipos = W.tiposDe(ventas, "por_confirmar");
check(tipos.length === 1 && tipos[0].id === "vip" && tipos[0].personas === 1, "por confirmar: sólo Luis");

// Destinatarios VIP confirmados
let ds = W.destinatarios(ventas, new Set(["vip"]), "confirmadas");
check(ds.length === 2, "VIP confirmados: José (2 ventas juntas) y Ana: " + ds.map((d) => d.nombre).join(","));
const jose = ds.find((d) => d.nombre === "José Núñez");
check(jose && jose.ventas === 2 && jose.entradas.length === 1 && jose.entradas[0].quantity === 3, "José junta 3 VIP y NO suma la General");
check(jose.pedidos.join() === "AAA111,BBB222", "pedidos de José");
check(jose.telefono === "59899123456", "teléfono sólo dígitos");
const ana = ds.find((d) => d.nombre === "Ana Pérez");
check(ana && ana.telefono === null, "Ana sin teléfono");
check(!ds.some((d) => ["Sofía Rey", "Pedro Gil", "Luis Díaz"].includes(d.nombre)), "sin carritos, devueltas ni por confirmar");
ds = W.destinatarios(ventas, new Set(["vip"]), "todas");
check(ds.some((d) => d.nombre === "Luis Díaz") && !ds.some((d) => d.nombre === "Sofía Rey"), "todas: suma por confirmar, nunca carritos");
ds = W.destinatarios(ventas, new Set(), "confirmadas");
check(ds.length === 4, "sin tipo elegido: todos los confirmados (José, Ana, Marta, Invi): " + ds.length);
ds = W.destinatarios(ventas, new Set([W.INVITACION]), "confirmadas");
check(ds.length === 1 && ds[0].nombre === "Invi Tado", "sólo invitaciones");

// Mensaje
const plantilla = W.MENSAJES_RAPIDOS[0].texto;
const msg = W.armarMensaje(plantilla, jose, "NACHO FEST");
check(msg.includes("Hola José!") && msg.includes("NACHO FEST") && msg.includes("(3 VIP +30)"), "variables: " + msg);
check(!/[\u{1F300}-\u{1FAFF}]/u.test(plantilla), "sin emojis");
check(W.textoEntradas([{ name: "VIP", quantity: 2 }, { name: "General", quantity: 1 }, { name: "B", quantity: 1 }]) === "2 VIP, 1 General y 1 B", "textoEntradas");
const link = W.linkWhatsapp(jose, "Hola & chau?");
check(link === "https://wa.me/59899123456?text=Hola%20%26%20chau%3F", "link: " + link);
check(W.linkWhatsapp(ana, "x") === null, "sin teléfono no hay link");
check(W.linkWhatsapp(jose, "a b", "web") === "https://web.whatsapp.com/send?phone=59899123456&text=a%20b", "web");
check(W.linkWhatsapp(jose, "a b", "app") === "whatsapp://send?phone=59899123456&text=a%20b", "app");
check(W.targetDe("web") === W.PESTANA_WA && W.targetDe("wa") === "_blank" && W.targetDe("app") === "_self", "targets");

// Cédula (v67)
const conCed = [
  v("a1", "Juan Paz", "+59899000001", "j@x.com", "sent", [VIP(1)], { idPhotoPath: "cedulas/x.jpg", idCheckedAt: "2026-12-21T10:00:00Z" }),
  v("a2", "Juan Paz", "+59899000001", "j@x.com", "sent", [VIP(1)]),
  v("a3", "Eva Luz", "+59899000002", "e@x.com", "sent", [VIP(1)], { idPhotoPath: "cedulas/y.jpg" }),
  v("a4", "Raúl Mar", "+59899000003", "r@x.com", "sent", [VIP(1)], { idCheckedAt: "2026-12-21T10:00:00Z" }),
];
const dc = W.destinatarios(conCed, new Set(["vip"]), "confirmadas");
const juan = dc.find((d) => d.nombre === "Juan Paz");
check(juan.ventaIds.join() === "a1,a2" && juan.cedula === "cedulas/x.jpg" && !juan.comprobada, "Juan: dos ventas, foto de una, no comprobada en todas");
check(dc.filter((d) => W.pasaCedula(d, "sin_foto")).map((d) => d.nombre).join() === "Raúl Mar", "sin foto");
check(dc.filter((d) => W.pasaCedula(d, "comprobadas")).map((d) => d.nombre).join() === "Raúl Mar", "comprobadas");
check(dc.filter((d) => W.pasaCedula(d, "sin_comprobar")).length === 2, "sin comprobar");

// Buscar
const todos = W.destinatarios(ventas, new Set(), "todas");
check(W.filtrarDestinatarios(todos, "nunez").length === 1, "busca sin tildes");
check(W.filtrarDestinatarios(todos, "099 123").length === 1 && W.filtrarDestinatarios(todos, "99123").length === 1, "busca por teléfono");
check(W.filtrarDestinatarios(todos, "").length === todos.length, "vacío = todos");

console.log(`${ok} OK, ${mal} fallas`);
process.exit(mal ? 1 : 0);
