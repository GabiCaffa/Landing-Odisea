/**
 * Prueba del beneficio para los que ya compraron (v68): la cuenta del precio
 * (`src/lib/beneficios.ts`, empaquetado), el armado del mail
 * (`api/_beneficio.js`) y el envío (`api/beneficio.js`) con Supabase y Resend
 * simulados.
 *
 *   npx esbuild src/lib/beneficioPrecio.ts --bundle --format=esm --platform=node \
 *     --outfile=scripts/beneficios.bundle.mjs
 *   node scripts/probar-beneficio.mjs
 */
import beneficio from "../api/beneficio.js";
import { armarMailBeneficio, renglonesTramos, descuentoDeHoy, linkBeneficio } from "../api/_beneficio.js";
import { precioConBeneficio, descuentoBeneficio, leerBeneficio } from "./beneficios.bundle.mjs";

let fallas = 0;
const ok = (c, m) => {
  console.log(c ? "  ✓" : "  ✗", m);
  if (!c) fallas++;
};

console.log("La cuenta (sobre el precio de ticketera)");
ok(precioConBeneficio(1000, 15, 30) === 805, "30% sobre $1150 = $805");
ok(precioConBeneficio(1000, 15, 20) === 920, "20% sobre $1150 = $920");
ok(precioConBeneficio(1000, 15, 10) === 1000, "nunca más caro que el de la web");
ok(precioConBeneficio(1000, 0, 30) === 700, "sin comisión: sobre el de la web");
ok(precioConBeneficio(1000, 15, 0) === 1000, "0% no toca el precio");
ok(descuentoBeneficio(1000, 3, 15, 30) === 585, "3 entradas al 30%: −$585");
ok(precioConBeneficio(700, 15, 30) === 564, "$700: tachado $805, 30% = $564 (sin el 804,99…)");
ok(leerBeneficio("?beneficio=abcdef012345") === "ABCDEF012345", "lee el código del link");
ok(leerBeneficio("?beneficio=nada") === null && leerBeneficio("") === null, "código raro: nada");

console.log("El mail");
const H = 3600_000;
const ahora = Date.parse("2026-12-28T15:00:00-03:00");
const tramos = [
  { desde: "2026-12-28T12:00:00-03:00", hasta: "2026-12-28T23:59:00-03:00", porcentaje: 30 },
  { desde: "2026-12-29T00:00:00-03:00", hasta: "2026-12-29T23:59:00-03:00", porcentaje: 20 },
  { desde: "2026-12-27T00:00:00-03:00", hasta: "2026-12-27T23:59:00-03:00", porcentaje: 50 },
];
const r = renglonesTramos(tramos, ahora);
ok(r.length === 2 && r[0] === "30% OFF hasta el lunes 28/12 a las 23:59", "renglón de hoy: " + r[0]);
ok(r[1] === "20% OFF el martes 29/12", "renglón de mañana: " + r[1]);
ok(descuentoDeHoy(tramos, ahora) === "30%" && descuentoDeHoy(tramos, ahora + 10 * H) === "20%", "descuento de hoy");
ok(descuentoDeHoy(tramos, ahora + 40 * H) === "", "sin días: vacío");
const b = { evento: "AÑO NUEVO COLONIA", fecha: "2026-12-31", slug: "ano-nuevo-colonia", tramos };
const m = armarMailBeneficio(
  { asunto: "{{nombre}}, {{descuento}} OFF para {{evento}}", html: "<p>{{nombre}} {{fecha}} <a href=\"{{link}}\">x</a> {{descuentos}}</p>" },
  { email: "ana@x.com", nombre: "Ana <b>López", codigo: "ABCDEF012345", firma: "f" },
  b,
  undefined,
  ahora
);
ok(m.subject === "Ana, 30% OFF para AÑO NUEVO COLONIA", "asunto: " + m.subject);
ok(m.html.includes("Ana 31/12/2026") && !m.html.includes("<b>"), "nombre y fecha, sin colar HTML");
ok(m.html.includes('href="https://www.odiseaoficial.com/evento/ano-nuevo-colonia?beneficio=ABCDEF012345"'), "link con su código");
ok(m.html.includes("30% OFF hasta el lunes 28/12") && m.html.includes("<table"), "los días como renglones");
ok(m.html.includes("/baja?e=") && m.headers["List-Unsubscribe"].includes("/api/baja?"), "baja en el cuerpo y en la cabecera");
ok(linkBeneficio(null, "X").endsWith("/#eventos"), "sin slug: a las fechas");

console.log("Servidor");
process.env.VITE_SUPABASE_URL = "https://x.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "anon";
process.env.RESEND_API_KEY = "re_test";
process.env.MAIL_RECUPERO_FROM = "ODISEA <h@o.test>";
const BEN = "00000000-0000-0000-0000-0000000000b1";
const simular = ({ lista, resendFalla = false, sinV68 = false }) => {
  const st = { mails: [], marcados: [] };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
    if (u.endsWith("/auth/v1/user")) return json({ email: "Staff@o.test", user_metadata: { first_name: "Gabi" } });
    if (u.includes("/rest/v1/beneficios")) {
      return sinV68 ? json({ message: 'relation "public.beneficios" does not exist' }, 404) : json([{ id: BEN, event_id: "e", beneficio_tramos: tramos }]);
    }
    if (u.includes("/rest/v1/events")) return json([{ name: "AÑO NUEVO COLONIA", date: "2026-12-31", slug: "ano-nuevo-colonia" }]);
    if (u.includes("/rpc/beneficio_destinatarios")) return json(lista);
    if (u.includes("/rpc/token_baja")) return json("firma");
    if (u.includes("/rpc/marcar_beneficio_enviado")) {
      const ids = JSON.parse(init.body).p_ids;
      st.marcados.push(...ids);
      for (const d of lista) if (ids.includes(d.id)) d.mail_at = new Date().toISOString();
      return json(ids.length);
    }
    if (u.startsWith("https://api.resend.com/emails/batch")) {
      if (resendFalla) return json({ message: "rate" }, 429);
      st.mails.push(...JSON.parse(init.body));
      return json({ data: [] });
    }
    return json({ message: "no esperado " + u }, 500);
  };
  return st;
};
const llamar = async (body) => {
  let status, cuerpo;
  const res = { setHeader() {}, status(s) { status = s; return this; }, json(x) { cuerpo = x; return this; } };
  await beneficio({ method: "POST", headers: { authorization: "Bearer tok" }, body }, res);
  return { status, cuerpo };
};
const listaDe = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`,
    email: `p${i}@b.com`, nombre: `P${i} X`, codigo: `C${String(i).padStart(11, "0")}`, firma: "f", mail_at: null, mail_count: 0, baja: false,
  }));
const base = { beneficioId: BEN, asunto: "{{nombre}} {{descuento}}", html: "<a href='{{link}}'>{{descuentos}}</a>" };

let lista = listaDe(3);
lista.push({ ...listaDe(1)[0], id: "00000000-0000-0000-0000-0000000000ff", email: "staff@o.test", codigo: "PROPIO000000" });
let st = simular({ lista });
let x = await llamar({ ...base, prueba: true });
ok(x.status === 200 && st.mails.length === 1 && st.mails[0].subject.startsWith("[PRUEBA]") && x.cuerpo.conCodigo === true, "prueba al propio mail con su código");
ok(st.mails[0].html.includes("PROPIO000000") && st.marcados.length === 0, "la prueba lleva su link y no marca nada");

lista = listaDe(3);
lista[1].baja = true;
st = simular({ lista });
x = await llamar(base);
ok(x.status === 200 && x.cuerpo.enviados === 2 && !st.mails.some((mm) => mm.to[0] === "p1@b.com"), "a los que faltan, no al dado de baja");
ok(st.mails.every((mm, i) => mm.html.includes(lista[i === 0 ? 0 : 2].codigo)), "cada uno con su código");
x = await llamar(base);
ok(x.cuerpo.enviados === 0, "segunda vez: no le repite a nadie");
x = await llamar({ ...base, ids: [lista[0].id, lista[1].id], desde: new Date(Date.now() + 1000).toISOString() });
ok(x.cuerpo.enviados === 1 && st.mails.at(-1).to[0] === "p0@b.com", "tildados: reenvía al que ya lo tenía, no al dado de baja");

lista = listaDe(250);
st = simular({ lista });
x = await llamar(base);
ok(x.cuerpo.enviados === 250 && st.mails.length === 250 && st.marcados.length === 250, "250 en tandas de 100");

st = simular({ lista: listaDe(3), resendFalla: true });
x = await llamar(base);
ok(x.status === 502 && st.marcados.length === 0, "Resend caído: no marca nada");
st = simular({ lista: [], sinV68: true });
x = await llamar(base);
ok(x.status === 502 && /v68/.test(x.cuerpo.error), "sin v68: lo dice");
x = await llamar({ ...base, asunto: "" });
ok(x.status === 400, "sin asunto: 400");

console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
