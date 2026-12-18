/**
 * Prueba de `api/recuperar-carritos.js` y `api/_recupero.js` (v53), sin red:
 * Supabase y Resend se simulan con un `fetch` falso.
 *
 *   node scripts/probar-recupero.mjs
 */
import handler from "../api/recuperar-carritos.js";
import { armarAsunto, rellenar, valoresDe } from "../api/_recupero.js";

let fallas = 0;
const ok = (cond, msg) => {
  if (cond) console.log("  ✓", msg);
  else {
    fallas++;
    console.log("  ✗", msg);
  }
};

// ── Armado ─────────────────────────────────────────────────────────────────
console.log("Armado de la plantilla");
const v = valoresDe({ nombre: "Juan Pérez", evento: "Halloween <Colonia>", fecha: "2026-10-31", slug: "halloween-colonia", pedido: "K7Q2XM" });
ok(v.nombre === "Juan", "toma el primer nombre");
ok(v.fecha === "31/10/2026", "fecha sin pasar por Date (sin corrimiento UTC)");
ok(v.link === "https://www.odiseaoficial.com/evento/halloween-colonia?pedido=K7Q2XM", "link a la página del evento con el número de pedido (v60)");
ok(rellenar("<b>{{evento}}</b>", v, true) === "<b>Halloween &lt;Colonia&gt;</b>", "escapa el HTML de los valores");
ok(rellenar("{{ nombre }} {{noexiste}}", v, true) === "Juan {{noexiste}}", "acepta espacios y deja lo desconocido a la vista");
ok(armarAsunto("Hola\n{{nombre}}", v) === "Hola Juan", "el asunto no lleva saltos de línea");
ok(valoresDe({ nombre: "Ana" }).link.endsWith("/#eventos"), "sin slug lleva a la lista de eventos");

// ── Servidor ───────────────────────────────────────────────────────────────
const ID1 = "11111111-1111-1111-1111-111111111111";
const ID2 = "22222222-2222-2222-2222-222222222222";
const ID3 = "33333333-3333-3333-3333-333333333333";

function escenario({ filas, resendFalla = false, staff = true, bajas = [] }) {
  const llamadas = { resend: [], marcar: null };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const json = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (u.endsWith("/auth/v1/user")) {
      return init.headers.Authorization === "Bearer tok" ? json(200, { email: "staff@odisea.test" }) : json(401, {});
    }
    if (u.includes("/rest/v1/ticket_deliveries")) return json(200, staff ? filas : []);
    if (u.includes("/rest/v1/mail_bajas")) {
      llamadas.consultaBajas = decodeURIComponent(u);
      return json(200, bajas.map((email) => ({ email })));
    }
    if (u.includes("/rest/v1/rpc/marcar_recupero_enviado")) {
      llamadas.marcar = JSON.parse(init.body).p_ids;
      return json(200, llamadas.marcar.length);
    }
    if (u === "https://api.resend.com/emails/batch") {
      llamadas.resend.push(JSON.parse(init.body));
      return resendFalla ? json(422, { message: "dominio no verificado" }) : json(200, { data: [] });
    }
    throw new Error("fetch inesperado: " + u);
  };
  return llamadas;
}

async function llamar(body, { token = "tok", method = "POST" } = {}) {
  let status = 0;
  let cuerpo;
  const res = {
    setHeader() {},
    status(s) {
      status = s;
      return this;
    },
    json(b) {
      cuerpo = b;
      return this;
    },
  };
  await handler({ method, headers: { authorization: token ? `Bearer ${token}` : "" }, body }, res);
  return { status, cuerpo };
}

process.env.VITE_SUPABASE_URL = "https://x.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "anon";
process.env.RESEND_API_KEY = "re_test";
process.env.MAIL_RECUPERO_FROM = "ODÍSEA <hola@odisea.test>";

const ev = { name: "Halloween", slug: "halloween", date: "2026-10-31" };
const filas = [
  { id: ID1, first_name: "Juan", email: "juan@x.com", status: "no_enviada", order_code: "AAAAAA", events: ev },
  { id: ID2, first_name: "Ana", email: "ana@x.com", status: "pending", order_code: "BBBBBB", events: ev },
  { id: ID3, first_name: "Luis", email: "mal-email", status: "no_enviada", order_code: "CCCCCC", events: ev },
];
const body = { ids: [ID1, ID2, ID3], asunto: "Hola {{nombre}}", html: "<a href='{{link}}'>{{evento}}</a>" };

console.log("Envío normal");
let ll = escenario({ filas });
let r = await llamar(body);
ok(r.status === 200, "contesta 200");
ok(r.cuerpo.enviados === 1 && r.cuerpo.saltados === 2, "manda sólo a la no enviada con mail válido (1), saltea 2");
ok(ll.resend.length === 1 && ll.resend[0][0].to[0] === "juan@x.com", "el mail va al de la base");
ok(ll.resend[0][0].subject === "Hola Juan", "asunto armado");
ok(ll.resend[0][0].html.includes("/evento/halloween"), "HTML con el link del evento");
ok(JSON.stringify(ll.marcar) === JSON.stringify([ID1]), "marca como enviado sólo lo que salió");

console.log("Bajas (v54)");
ll = escenario({ filas, bajas: ["juan@x.com"] });
r = await llamar(body);
ok(r.cuerpo.enviados === 0 && ll.resend.length === 0, "el que se dio de baja no recibe el mail de recuperación");
ok(ll.consultaBajas.includes('"juan@x.com"'), "consulta las bajas por los mails de la base");

console.log("Prueba");
ll = escenario({ filas });
r = await llamar({ ...body, prueba: true });
ok(r.cuerpo.prueba === "staff@odisea.test", "la prueba va al email de quien la pide");
ok(ll.resend[0][0].subject.startsWith("[PRUEBA]"), "con [PRUEBA] en el asunto");
ok(ll.marcar === null, "la prueba no marca nada");

console.log("Errores");
ll = escenario({ filas, resendFalla: true });
r = await llamar(body);
ok(r.status === 502 && r.cuerpo.errores[0].includes("dominio no verificado"), "si Resend falla, lo dice");
ok(ll.marcar === null, "y no marca nada como enviado");

escenario({ filas, staff: false });
r = await llamar(body);
ok(r.status === 403, "un usuario que no es staff no ve filas: 403");

escenario({ filas });
r = await llamar(body, { token: "otro" });
ok(r.status === 401, "sesión inválida: 401");
r = await llamar(body, { token: "" });
ok(r.status === 401, "sin token: 401");
r = await llamar(body, { method: "GET" });
ok(r.status === 405, "sólo POST");
r = await llamar({ ...body, ids: ["1; drop table"] });
ok(r.status === 400, "rechaza ids que no son uuid");

const muchos = Array.from({ length: 250 }, (_, i) => ({
  id: `${String(i).padStart(8, "0")}-1111-1111-1111-111111111111`,
  first_name: "P",
  email: `p${i}@x.com`,
  status: "no_enviada",
  order_code: "AAAAAA",
  events: ev,
}));
ll = escenario({ filas: muchos });
r = await llamar({ ...body, ids: muchos.map((m) => m.id) });
ok(ll.resend.length === 3 && ll.resend[0].length === 100 && ll.resend[2].length === 50, "250 mails van en lotes de 100/100/50");
ok(r.cuerpo.enviados === 250, "los 250 enviados");

delete process.env.RESEND_API_KEY;
r = await llamar(body);
ok(r.status === 500 && /RESEND_API_KEY/.test(r.cuerpo.error), "sin RESEND_API_KEY avisa qué falta");

console.log(fallas ? `\n${fallas} FALLARON` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
