/**
 * Prueba de la ubicación por mail (v62): `api/_ubicacion.js` (armado y a quién
 * mandar) y `api/ubicacion.js` (prueba, tandas, marcar, reenviar), sin red:
 * Supabase y Resend simulados con un `fetch` falso.
 *
 *   node scripts/probar-ubicacion.mjs
 */
import ubicacion from "../api/ubicacion.js";
import { armarMailUbicacion, destinatariosUbicacion, linkMaps } from "../api/_ubicacion.js";

let fallas = 0;
const ok = (c, m) => {
  console.log(c ? "  ✓" : "  ✗", m);
  if (!c) fallas++;
};

console.log("Armado");
const m = armarMailUbicacion({
  nombre: "Ana <b>López",
  evento: "Nacho fest",
  fecha: "2026-12-19",
  lugar: "Chacra Los Pinos, Ruta 1 km 170",
  mapsUrl: "https://maps.app.goo.gl/abc",
  indicaciones: "Abre 23 hs.\nHay estacionamiento.\n\nTraé abrigo",
});
ok(m.asunto === "Dónde es Nacho fest", "asunto");
ok(m.html.includes("¡Hola Ana!") && !m.html.includes("<b>"), "primer nombre, sin colar HTML");
ok(armarMailUbicacion({ nombre: "<i>x", evento: "E", fecha: "", lugar: "L" }).html.includes("¡Hola &lt;i&gt;x!"), "nombre escapado");
ok(m.html.includes("Chacra Los Pinos, Ruta 1 km 170"), "el lugar");
ok(m.html.includes('href="https://maps.app.goo.gl/abc"'), "botón con el link cargado");
ok(m.html.includes("Abre 23 hs.<br />Hay estacionamiento.") && m.html.includes("Traé abrigo"), "indicaciones con renglones y párrafos");
ok(m.html.includes("Sábado 19/12/2026"), "fecha sin correrse por UTC");
ok(!/baja/i.test(m.html), "mail de servicio: sin link de baja");
ok(m.texto.includes("Google Maps: https://maps.app.goo.gl/abc"), "versión texto con el link");
ok(
  linkMaps("", "Plaza de Toros, Colonia") === "https://www.google.com/maps/search/?api=1&query=Plaza%20de%20Toros%2C%20Colonia",
  "sin link: busca el lugar en Maps",
);
ok(linkMaps("javascript:alert(1)", "X").startsWith("https://www.google.com/maps/search/"), "un link que no es https no se usa");
const sinInd = armarMailUbicacion({ evento: "X", fecha: "", lugar: "Acá", mapsUrl: null, indicaciones: "  " });
ok(!sinInd.html.includes("¡Hola") && sinInd.html.includes("maps/search"), "sin nombre ni indicaciones");

console.log("A quién");
const ventas = [
  { id: "1", email: "Ana@B.com", first_name: "Ana", status: "pending", ubicacion_mail_at: null },
  { id: "2", email: "ana@b.com ", first_name: "Ana", status: "sent", ubicacion_mail_at: null },
  { id: "3", email: "juan@b.com", first_name: "Juan", status: "sent", ubicacion_mail_at: "2026-12-18T10:00:00Z" },
  { id: "4", email: "mal", first_name: "X", status: "sent", ubicacion_mail_at: null },
  { id: "5", email: "web@b.com", first_name: "W", status: "por_confirmar", ubicacion_mail_at: null },
  { id: "6", email: "dev@b.com", first_name: "D", status: "devuelto", ubicacion_mail_at: null },
  { id: "7", email: "juan@b.com", first_name: "Juan", status: "pending", ubicacion_mail_at: null },
];
const d = destinatariosUbicacion(ventas);
ok(d.length === 2, "una persona por email, sin inválidos, sin por confirmar ni devueltas");
ok(d.find((x) => x.email === "ana@b.com")?.ids.join() === "1,2", "junta las ventas del mismo mail");
ok(d.find((x) => x.email === "juan@b.com")?.recibida === true, "si una venta ya la recibió, la persona ya la recibió");
const r = destinatariosUbicacion(ventas, { desde: "2026-12-19T00:00:00Z" });
ok(r.every((x) => !x.recibida), "al reenviar, lo recibido antes de `desde` no cuenta");

console.log("Servidor");
process.env.VITE_SUPABASE_URL = "https://x.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "anon";
process.env.RESEND_API_KEY = "re_test";
process.env.MAIL_RECUPERO_FROM = "ODISEA <h@o.test>";
const EV = "00000000-0000-0000-0000-0000000000e1";

const simular = ({ ubic = { lugar: "Chacra", maps_url: null, indicaciones: null }, filas, resendFalla = false, sinV62 = false }) => {
  const st = { mails: [], marcados: [], lecturas: 0 };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (u.endsWith("/auth/v1/user")) return json({ email: "staff@o.test", user_metadata: { first_name: "Gabi" } });
    if (u.includes("/rest/v1/event_ubicaciones")) {
      return sinV62 ? json({ message: 'relation "public.event_ubicaciones" does not exist' }, 404) : json(ubic ? [ubic] : []);
    }
    if (u.includes("/rest/v1/events")) return json([{ name: "Nacho fest", date: "2026-12-19", image_url: null }]);
    if (u.includes("/rest/v1/ticket_deliveries")) {
      st.lecturas++;
      const desde = Number((init.headers?.Range ?? "0-999").split("-")[0]);
      return json(filas.filter((f) => f.status === "pending" || f.status === "sent").slice(desde, desde + 1000));
    }
    if (u.includes("/rpc/marcar_ubicacion_enviada")) {
      const ids = JSON.parse(init.body).p_ids;
      st.marcados.push(...ids);
      for (const f of filas) if (ids.includes(f.id)) f.ubicacion_mail_at = new Date().toISOString();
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
const llamar = async (body, token = "tok") => {
  let status, cuerpo;
  const res = { setHeader() {}, status(s) { status = s; return this; }, json(b) { cuerpo = b; return this; } };
  await ubicacion({ method: "POST", headers: { authorization: token ? `Bearer ${token}` : "" }, body }, res);
  return { status, cuerpo };
};
const filasDe = (n) =>
  Array.from({ length: n }, (_, i) => ({ id: `v${i}`, email: `p${i}@b.com`, first_name: `P${i}`, status: i % 2 ? "sent" : "pending", ubicacion_mail_at: null }));

let st = simular({ filas: filasDe(3) });
let x = await llamar({ eventId: EV, prueba: true });
ok(x.status === 200 && st.mails.length === 1 && st.mails[0].to[0] === "staff@o.test" && st.mails[0].subject.startsWith("[PRUEBA]"), "prueba al propio email");
ok(st.marcados.length === 0, "la prueba no marca nada");

st = simular({ filas: [...filasDe(3), { id: "w", email: "w@b.com", status: "por_confirmar" }] });
x = await llamar({ eventId: EV });
ok(x.status === 200 && x.cuerpo.enviados === 3 && x.cuerpo.restantes === false, "manda a los 3 con entrada");
ok(st.marcados.length === 3 && !st.mails.some((mm) => mm.to[0] === "w@b.com"), "marca a los 3, no al por confirmar");
x = await llamar({ eventId: EV });
ok(x.cuerpo.enviados === 0 && st.mails.length === 3, "segunda vez: no le repite a nadie");
x = await llamar({ eventId: EV, reenviar: true, desde: new Date(Date.now() + 1000).toISOString() });
ok(x.cuerpo.enviados === 3 && st.mails.length === 6, "reenviar: a todos otra vez");
x = await llamar({ eventId: EV, reenviar: true, desde: new Date(Date.now() - 60_000).toISOString() });
ok(x.cuerpo.enviados === 0, "reenviar con el mismo `desde`: no repite lo ya reenviado");

st = simular({ filas: [...filasDe(4), { id: "w", email: "w@b.com", status: "por_confirmar" }] });
const d0 = new Date(Date.now() - 1000).toISOString();
x = await llamar({ eventId: EV, emails: ["P1@b.com", "p3@b.com", "w@b.com", "nadie@b.com"], desde: d0 });
ok(x.cuerpo.enviados === 2 && st.mails.map((mm) => mm.to[0]).sort().join() === "p1@b.com,p3@b.com", "sólo a los tildados con entrada (no al por confirmar ni a desconocidos)");
x = await llamar({ eventId: EV, emails: ["p1@b.com"], desde: d0 });
ok(x.cuerpo.enviados === 0, "tildados con el mismo `desde`: no repite");
x = await llamar({ eventId: EV, emails: ["p1@b.com"], desde: new Date(Date.now() + 1000).toISOString() });
ok(x.cuerpo.enviados === 1 && st.mails.length === 3, "tildar a uno que ya la recibió: se la reenvía");
x = await llamar({ eventId: EV, emails: [] });
ok(x.status === 400, "lista vacía: 400");
x = await llamar({ eventId: EV, emails: ["p1@b.com"] });
ok(x.status === 400, "tildados sin `desde`: 400");

st = simular({ filas: filasDe(250) });
x = await llamar({ eventId: EV });
ok(x.cuerpo.enviados === 250 && st.mails.length === 250 && new Set(st.mails.map((mm) => mm.to[0])).size === 250, "250 en tandas de 100, sin repetir");

st = simular({ filas: filasDe(3), resendFalla: true });
x = await llamar({ eventId: EV });
ok(x.status === 502 && st.marcados.length === 0 && /Resend/.test(x.cuerpo.error), "Resend falla: no marca nada");

st = simular({ filas: filasDe(3), ubic: { lugar: "  " } });
x = await llamar({ eventId: EV });
ok(x.status === 400 && /ubicación cargada/.test(x.cuerpo.error) && st.mails.length === 0, "sin ubicación cargada no manda");

st = simular({ filas: filasDe(3), sinV62: true });
x = await llamar({ eventId: EV });
ok(/v62/.test(x.cuerpo.error ?? ""), "sin v62 lo dice");

x = await llamar({ eventId: EV }, "");
ok(x.status === 401, "sin sesión: 401");
x = await llamar({ eventId: "nada" });
ok(x.status === 400, "evento inválido: 400");
x = await llamar({ eventId: EV, reenviar: true });
ok(x.status === 400, "reenviar sin `desde`: 400");

console.log(fallas ? `\n${fallas} fallas` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
