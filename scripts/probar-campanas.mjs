/**
 * Prueba de las campañas de mail (v54): `api/_campana.js`, `api/campana.js` y
 * `api/baja.js`, sin red (Supabase y Resend simulados con un `fetch` falso).
 *
 *   node scripts/probar-campanas.mjs
 */
import campana from "../api/campana.js";
import baja from "../api/baja.js";
import { armarMailCampana, codificarEmail, conBaja, decodificarEmail, faltanPara, hoyUruguay, linkBaja } from "../api/_campana.js";

let fallas = 0;
const ok = (c, m) => {
  console.log(c ? "  ✓" : "  ✗", m);
  if (!c) fallas++;
};

console.log("Armado");
ok(decodificarEmail(codificarEmail(" Ana@X.com ")) === "ana@x.com", "el email va y vuelve por la URL (en minúsculas)");
ok(!codificarEmail("a+b@x.com").includes("@"), "el email no queda a la vista en el link");
ok(decodificarEmail("%%%") === "", "un link roto no revienta");
ok(conBaja("<p>hola</p>").includes("{{baja}}"), "si el HTML no tiene link de baja, se le agrega");
ok(conBaja("<html><body><p>x</p></body></html>").indexOf("{{baja}}") < conBaja("<html><body><p>x</p></body></html>").indexOf("</body>"), "el pie va antes de </body>");
ok(conBaja("<a href='{{ baja }}'>x</a>") === "<a href='{{ baja }}'>x</a>", "si ya lo tiene, no lo duplica");
const m = armarMailCampana(
  { asunto: "Hola {{nombre}}", html: "<a href='{{baja}}'>baja</a> <b>{{nombre}}</b>", from: "ODISEA <h@o.test>" },
  { email: "ana@x.com", nombre: "Ana <María>", firma: "abc" }
);
ok(m.subject === "Hola Ana", "asunto con el primer nombre");
ok(m.html.includes("&lt;María") === false && m.html.includes("<b>Ana</b>"), "nombre escapado");
ok(m.html.includes(linkBaja("ana@x.com", "abc").replace(/&/g, "&amp;")), "link de baja con su firma en el cuerpo");
ok(m.headers["List-Unsubscribe"].includes("/api/baja?") && m.headers["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click", "cabeceras de baja en un click (Gmail/Yahoo)");

const c = armarMailCampana(
  { asunto: "{{nombre}}, tu pedido para {{evento}}", html: "<a href='{{link}}'>#{{pedido}} {{fecha}}</a>", from: "x" },
  { email: "ana@x.com", nombre: "Ana", firma: "f", evento: "Golf", fecha: "2026-12-26", slug: "golf", pedido: "K7Q2XM" }
);
ok(c.subject === "Ana, tu pedido para Golf", "carrito: asunto con el evento (v55)");
ok(c.html.includes("/evento/golf") && c.html.includes("#K7Q2XM 26/12/2026"), "carrito: link, pedido y fecha de SU pedido");
ok(armarMailCampana({ asunto: "x", html: "<a href='{{link}}'>{{evento}}</a>" }, { email: "a@x.com", firma: "f" }).html.includes("/#eventos"),
  "sin pedido, {{link}} lleva a las fechas");

console.log("Cuenta regresiva (v56)");
ok(faltanPara("2026-12-24", "2026-12-14") === "Faltan 10 días", "faltan 10 días");
ok(faltanPara("2026-12-24", "2026-12-23") === "Falta 1 día", "falta 1 día (singular)");
ok(faltanPara("2026-12-24", "2026-12-24") === "Es hoy", "el mismo día");
ok(faltanPara("2026-12-24", "2026-12-25") === "", "si ya pasó, vacío");
ok(faltanPara("2027-01-02", "2026-12-30") === "Faltan 3 días", "cruza el año");
ok(hoyUruguay(new Date("2026-12-15T01:30:00Z")) === "2026-12-14", "hoy es el de Uruguay (UTC−3), no el de UTC");
const nav = armarMailCampana(
  { asunto: "{{faltan}} para Navidad", html: "<a href='{{link}}'>{{evento}}</a> {{fecha}}" },
  { email: "a@x.com", firma: "f", evento: "NAVIDAD COLONIA", fecha: "2026-12-24", slug: "navidad-colonia" },
  undefined,
  "2026-12-14"
);
ok(nav.subject === "Faltan 10 días para Navidad", "asunto con la cuenta regresiva");
ok(nav.html.includes("/evento/navidad-colonia") && nav.html.includes("NAVIDAD COLONIA</a> 24/12/2026"), "link, nombre y fecha del evento");

// ─── Servidor ──────────────────────────────────────────────────────────────
const CAMP = "cccccccc-1111-1111-1111-111111111111";
const EV = "eeeeeeee-1111-1111-1111-111111111111";
function escenario({ personas = [], resendFalla = false, staff = true, anotarFalla = false, audiencia = { tipo: "registrados" }, html = "<p>{{nombre}}</p>" } = {}) {
  const enviados = new Set();
  const ll = { resend: [], terminada: false, bajas: [] };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const json = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    const args = init.body ? JSON.parse(init.body) : {};
    if (u.endsWith("/auth/v1/user")) return init.headers.Authorization === "Bearer tok" ? json(200, { email: "staff@o.test" }) : json(401, {});
    if (u.includes("/rest/v1/mail_campanas")) return json(200, staff ? [{ id: CAMP, asunto: "Hola {{nombre}}", html, enviados: 0, audiencia }] : []);
    if (u.includes("/rest/v1/events?")) {
      return json(200, u.includes(`id=eq.${EV}`) ? [{ name: "NAVIDAD COLONIA", date: "2026-12-24", slug: "navidad-colonia" }] : []);
    }
    if (u.endsWith("/rpc/token_baja")) return staff ? json(200, "firma-staff") : json(403, {});
    if (u.endsWith("/rpc/proximos_de_campana")) {
      return json(200, personas.filter((p) => !enviados.has(p)).slice(0, args.p_limite).map((p) => ({ email: p, nombre: "P", firma: "f" })));
    }
    if (u.endsWith("/rpc/anotar_envios_campana")) {
      if (anotarFalla) return json(500, {});
      args.p_emails.forEach((e) => enviados.add(e));
      if (args.p_terminada) ll.terminada = true;
      return json(200, enviados.size);
    }
    if (u.endsWith("/rpc/dar_de_baja")) {
      ll.bajas.push(args);
      return json(200, args.p_token === "buena");
    }
    if (u === "https://api.resend.com/emails/batch") {
      ll.resend.push(args);
      return resendFalla ? json(429, { message: "rate limit" }) : json(200, { data: [] });
    }
    throw new Error("fetch inesperado: " + u);
  };
  return ll;
}
async function llamar(handler, { body, token = "tok", method = "POST", url = "/api/campana" } = {}) {
  let status = 0, cuerpo, headers = {}, fin;
  const res = {
    statusCode: 200,
    setHeader(k, v) { headers[k] = v; },
    status(s) { status = s; this.statusCode = s; return this; },
    json(b) { cuerpo = b; return this; },
    end(b) { fin = b; status = this.statusCode; return this; },
  };
  await handler({ method, url, headers: { authorization: token ? `Bearer ${token}` : "" }, body }, res);
  return { status, cuerpo, headers, fin };
}
process.env.VITE_SUPABASE_URL = "https://x.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "anon";
process.env.RESEND_API_KEY = "re_test";
process.env.MAIL_RECUPERO_FROM = "ODISEA <h@o.test>";

console.log("Campaña");
const personas = Array.from({ length: 230 }, (_, i) => `p${i}@x.com`);
let ll = escenario({ personas });
let r = await llamar(campana, { body: { campanaId: CAMP } });
ok(r.status === 200 && r.cuerpo.restantes === false && r.cuerpo.total === 230, "manda a todos y termina");
ok(ll.resend.length === 3 && ll.resend[0].length === 100 && ll.resend[2].length === 30, "en tandas de 100");
ok(ll.resend[0][0].from === "ODISEA <h@o.test>", "sin MAIL_CAMPANA_FROM usa el remitente del recupero");
ok(ll.terminada, "marca la campaña terminada");
ok(new Set(ll.resend.flat().map((m) => m.to[0])).size === 230, "nadie recibe dos veces");

ll = escenario({ personas, resendFalla: true });
r = await llamar(campana, { body: { campanaId: CAMP } });
ok(r.status === 502 && r.cuerpo.restantes === true && /rate limit/.test(r.cuerpo.error), "si Resend falla, corta y dice que quedan");
ok(!ll.terminada, "y no la marca terminada");

ll = escenario({ personas, anotarFalla: true });
r = await llamar(campana, { body: { campanaId: CAMP } });
ok(r.status === 502 && ll.resend.length === 1, "si no se puede anotar, frena antes de repetir la tanda");

escenario({ personas, staff: false });
r = await llamar(campana, { body: { campanaId: CAMP } });
ok(r.status === 403, "quien no es staff no ve la campaña: 403");
r = await llamar(campana, { body: { campanaId: CAMP }, token: "otro" });
ok(r.status === 401, "sesión inválida: 401");
r = await llamar(campana, { body: { campanaId: "x" } });
ok(r.status === 400, "id inválido: 400");

console.log("Prueba");
ll = escenario({ personas });
r = await llamar(campana, { body: { prueba: true, asunto: "Hola", html: "<p>x</p>" } });
ok(r.cuerpo.prueba === "staff@o.test" && ll.resend[0][0].to[0] === "staff@o.test", "la prueba va al email de quien la pide");
ok(ll.resend[0][0].subject.startsWith("[PRUEBA]") && ll.resend[0][0].html.includes("firma-staff"), "con [PRUEBA] y su propio link de baja");
escenario({ personas, staff: false });
r = await llamar(campana, { body: { prueba: true, asunto: "Hola", html: "<p>x</p>" } });
ok(r.status === 403, "quien no es staff no manda pruebas");

console.log("Evento promocionado (v56)");
ll = escenario({ personas: ["a@x.com", "b@x.com"], audiencia: { tipo: "base", lugares: ["Colonia"], promociona: EV }, html: "<a href='{{link}}'>{{evento}}</a>" });
r = await llamar(campana, { body: { campanaId: CAMP } });
ok(r.status === 200 && ll.resend[0].every((m) => m.html.includes("/evento/navidad-colonia") && m.html.includes("NAVIDAD COLONIA")), "cada mail lleva el evento que se promociona");
ll = escenario({ personas: ["a@x.com"], audiencia: { tipo: "base", promociona: "ffffffff-1111-1111-1111-111111111111" } });
r = await llamar(campana, { body: { campanaId: CAMP } });
ok(r.status === 400 && ll.resend.length === 0, "si el evento no existe, no manda nada");
ll = escenario();
r = await llamar(campana, { body: { prueba: true, asunto: "{{evento}}", html: "<p>{{link}}</p>", promociona: EV } });
ok(r.status === 200 && ll.resend[0][0].subject === "[PRUEBA] NAVIDAD COLONIA", "la prueba también lleva el evento");

console.log("Baja de un click");
const e = codificarEmail("ana@x.com");
ll = escenario();
r = await llamar(baja, { method: "GET", url: `/api/baja?e=${e}&t=buena` });
ok(r.status === 302 && r.headers.Location.startsWith("/baja?") && ll.bajas.length === 0, "GET no da de baja: lleva a la página que pide confirmar");
r = await llamar(baja, { method: "POST", url: `/api/baja?e=${e}&t=buena` });
ok(r.status === 200 && ll.bajas[0].p_email === "ana@x.com", "POST (Gmail) da de baja");
r = await llamar(baja, { method: "POST", url: `/api/baja?e=${e}&t=mala` });
ok(r.status === 400, "con firma inválida, no");

console.log(fallas ? `\n${fallas} FALLARON` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
