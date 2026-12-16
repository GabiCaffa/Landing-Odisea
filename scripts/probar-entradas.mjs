/**
 * Prueba de la ticketera (v59): `api/_entradas.js` (armado del mail y los QR) y
 * `api/entradas.js` (emitir + mandar + marcar), sin red: Supabase y Resend
 * simulados con un `fetch` falso. Además lee de vuelta cada QR generado.
 *
 *   node scripts/probar-entradas.mjs
 */
import jsQR from "jsqr";
import { PNG } from "pngjs";
import entradas from "../api/entradas.js";
import { adjuntosQr, armarMailEntradas, flyerParaMail, fechaLarga, urlEntrada } from "../api/_entradas.js";

let fallas = 0;
const ok = (c, m) => {
  console.log(c ? "  ✓" : "  ✗", m);
  if (!c) fallas++;
};
const COD = (n) => String(n).repeat(32).slice(0, 32);
const tres = [
  { codigo: COD("a"), tipo: "VIP", numero: 1, de: 3 },
  { codigo: COD("b"), tipo: "General", numero: 2, de: 3 },
  { codigo: COD("c"), tipo: "", numero: 3, de: 3 },
];

console.log("Armado");
ok(fechaLarga("2026-12-19") === "el sábado 19/12/2026", "fecha con el día de la semana (sin correrse por UTC)");
const m = armarMailEntradas({ nombre: "Juan <b>Pérez", evento: "Nacho fest", fecha: "2026-12-19", lugar: "Colonia", entradas: tres });
ok(m.asunto === "Tus entradas para Nacho fest", "asunto con el evento");
ok(m.html.includes("¡Hola Juan &lt;b&gt;!") || m.html.includes("¡Hola Juan!"), "primer nombre, escapado");
ok(!m.html.includes("<b>Pérez"), "no se cuela HTML del nombre");
ok(m.html.includes("Sábado 19/12/2026") && m.html.includes(">Colonia<") && m.html.includes("Tus 3 entradas"), "evento, fecha, lugar y cuántas");
ok(["cid:qr-1", "cid:qr-2", "cid:qr-3"].every((c) => m.html.includes(c)), "un QR embebido por entrada");
ok(m.html.includes("Entrada 1 de 3</td>") && m.html.includes(">VIP</td>") && !m.html.includes("·  <") && !/undefined|null/.test(m.html), "número y tipo, sin restos de un tipo vacío");
ok(m.html.includes("Sacale captura a tus QR antes de ir") && m.texto.includes("Sacale captura a tus QR"), "pide sacarle captura a los QR (sin señal en la puerta)");
ok(m.html.includes(urlEntrada(COD("b"))), "link a cada entrada");
ok(m.texto.includes(urlEntrada(COD("c"))) && !/[\u{1F300}-\u{1FAFF}]/u.test(m.html + m.texto), "versión texto con los links, sin emojis");
const uno = armarMailEntradas({ nombre: "", evento: "X", fecha: "", entradas: [tres[0]] });
ok(uno.html.includes("Sacale captura a tu QR antes de ir"), "con una sola entrada dice \"tu QR\"");
ok(uno.html.includes("Abajo va el QR de tu entrada") && !uno.html.includes("reenviale"), "una sola entrada: texto en singular");

ok(flyerParaMail("https://x.supabase.co/storage/v1/object/public/event-images/a.jpg") === "https://x.supabase.co/storage/v1/render/image/public/event-images/a.jpg?width=480&resize=contain&quality=80", "flyer achicado con resize=contain");
ok(flyerParaMail("javascript:alert(1)") === null && flyerParaMail(null) === null, "flyer: sólo https");
const conFlyer = armarMailEntradas({ nombre: "Ana", evento: "N", fecha: "2026-12-19", flyer: "https://x.supabase.co/storage/v1/object/public/event-images/a.jpg", entradas: [tres[0]] });
ok(conFlyer.html.includes("render/image/public/event-images/a.jpg") && !uno.html.includes("render/image"), "flyer en el mail sólo si el evento tiene");
ok(m.html.includes("/email-logo-white-ancho.png"), "logo recortado (el cuadrado se veía diminuto)");

const adj = await adjuntosQr(tres);
ok(adj.length === 3 && adj[1].content_id === "qr-2" && adj[1].filename === "entrada-2.png", "adjuntos con content_id");
const leer = (b64) => {
  const png = PNG.sync.read(Buffer.from(b64, "base64"));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
};
ok(adj.every((a, i) => leer(a.content) === urlEntrada(tres[i].codigo)), "cada QR se lee y lleva la URL de SU entrada");

// ─── Servidor ──────────────────────────────────────────────────────────────
const VENTA = "dddddddd-1111-1111-1111-111111111111";
function escenario({ mailAt = null, email = "juan@gmail.com", emitirFalla = null, resendFalla = false, marcaFalla = false } = {}) {
  const ll = { resend: [], marcada: 0, emitida: 0 };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const json = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (u.endsWith("/auth/v1/user")) return init.headers.Authorization === "Bearer tok" ? json(200, { email: "staff@o.test" }) : json(401, {});
    if (u.includes("/rest/v1/ticket_deliveries?")) {
      return json(200, u.includes(VENTA)
        ? [{ id: VENTA, email, first_name: "Juan", entradas_mail_at: mailAt, entradas_mail_count: mailAt ? 1 : 0, events: { name: "Nacho fest", date: "2026-12-19", location: "Colonia" } }]
        : []);
    }
    if (u.endsWith("/rpc/emitir_entradas")) {
      ll.emitida++;
      return emitirFalla ? json(400, { message: emitirFalla }) : json(200, tres);
    }
    if (u.endsWith("/rpc/marcar_entradas_enviadas")) {
      if (marcaFalla) return json(500, {});
      ll.marcada++;
      return json(204, null);
    }
    if (u === "https://api.resend.com/emails") {
      ll.resend.push({ body: JSON.parse(init.body), headers: init.headers });
      return resendFalla ? json(422, { message: "invalid" }) : json(200, { id: "x" });
    }
    throw new Error("fetch inesperado: " + u);
  };
  return ll;
}
async function llamar(body, token = "tok") {
  let status = 0, cuerpo;
  const res = { setHeader() {}, status(s) { status = s; return this; }, json(b) { cuerpo = b; return this; } };
  await entradas({ method: "POST", headers: { authorization: token ? `Bearer ${token}` : "" }, body }, res);
  return { status, cuerpo };
}
process.env.VITE_SUPABASE_URL = "https://x.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "anon";
process.env.RESEND_API_KEY = "re_test";
process.env.MAIL_RECUPERO_FROM = "ODISEA <h@o.test>";

console.log("Servidor");
let ll = escenario();
let r = await llamar({ deliveryId: VENTA });
ok(r.status === 200 && r.cuerpo.enviado && r.cuerpo.entradas === 3 && r.cuerpo.para === "juan@gmail.com", "emite, manda y contesta a quién");
ok(ll.resend.length === 1 && ll.resend[0].body.to[0] === "juan@gmail.com" && ll.resend[0].body.attachments.length === 3, "un mail con 3 QR");
ok(ll.resend[0].headers["Idempotency-Key"] === `entradas-${VENTA}-0`, "clave de idempotencia contra el doble click");
ok(ll.marcada === 1, "marca la venta como enviada");

ll = escenario({ mailAt: "2026-12-15T10:00:00Z" });
r = await llamar({ deliveryId: VENTA });
ok(r.cuerpo.yaEnviado && ll.resend.length === 0 && ll.emitida === 0, "ya mandado: no repite sin pedirlo");
r = await llamar({ deliveryId: VENTA, reenviar: true });
ok(r.cuerpo.enviado && ll.resend[0].headers["Idempotency-Key"] === `entradas-${VENTA}-1`, "reenviar manda con otra clave");

ll = escenario({ email: "juan@gmail" });
r = await llamar({ deliveryId: VENTA });
ok(r.status === 400 && /no es válido/.test(r.cuerpo.error) && ll.emitida === 0, "email inválido: avisa y no emite");
ll = escenario({ emitirFalla: "El evento no usa ticketera" });
r = await llamar({ deliveryId: VENTA });
ok(r.status === 400 && /ticketera/.test(r.cuerpo.error) && ll.resend.length === 0, "evento sin ticketera: no manda");
ll = escenario({ resendFalla: true });
r = await llamar({ deliveryId: VENTA });
ok(r.status === 502 && ll.marcada === 0, "Resend falla: no marca enviada");
ll = escenario({ marcaFalla: true });
r = await llamar({ deliveryId: VENTA });
ok(r.cuerpo.enviado && /marcala a mano/.test(r.cuerpo.aviso), "salió pero no se marcó: lo avisa");
escenario();
ok((await llamar({ deliveryId: VENTA }, "")).status === 401, "sin sesión: 401");
ok((await llamar({ deliveryId: "dddddddd-2222-2222-2222-222222222222" })).status === 403, "venta que no ve: 403");
ok((await llamar({})).status === 400, "sin venta: 400");

console.log(fallas ? `\n${fallas} FALLAS` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
