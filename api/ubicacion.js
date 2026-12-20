import { armarMailUbicacion, destinatariosUbicacion } from "./_ubicacion.js";

/**
 * POST /api/ubicacion  (v62)
 *
 * Le manda por mail la ubicación del evento a los que tienen entrada: pagos
 * confirmados (Por enviar y Enviadas) e invitaciones. Un mail por email.
 *
 *   Authorization: Bearer <access_token de Supabase del staff>
 *
 *   { eventId, prueba: true }            UNA prueba al email de quien la pide
 *   { eventId }                          a los que todavía no la recibieron
 *   { eventId, reenviar: true, desde }   a todos los que no la recibieron desde `desde`
 *                                        (ISO: la hora en que se tocó "Reenviar")
 *   { eventId, emails, desde }           sólo a esos (los tildados en el panel), también
 *                                        si ya la habían recibido antes de `desde`
 *
 *   → { enviados, pendientes, restantes: boolean, error? }
 *
 * - **De a partes**, como las campañas: tandas de 100 (la API batch de Resend)
 *   durante unos 40 s. Si quedó gente contesta `restantes: true` y el panel
 *   vuelve a llamar. Cada tanda se marca (`marcar_ubicacion_enviada`) apenas
 *   Resend la acepta, y la próxima llamada sólo toma a los que faltan: nunca se
 *   le repite a nadie, tampoco al reenviar (por eso `desde` es fijo).
 * - Sin service role: todo con el token del staff, la base decide. La ubicación
 *   y los mails salen de la base; el panel sólo manda el id del evento.
 *
 * Variables de entorno: RESEND_API_KEY, MAIL_ENTRADAS_FROM (si no, MAIL_RECUPERO_FROM),
 * MAIL_ENTRADAS_REPLY_TO opcional (si no, MAIL_RECUPERO_REPLY_TO).
 */

export const config = { maxDuration: 60 };

const POR_LOTE = 100;
const PRESUPUESTO_MS = 40_000;
const ES_UUID = /^[0-9a-f-]{36}$/i;

const responder = (res, status, cuerpo) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(cuerpo);
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function leerCuerpo(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body);
  let datos = "";
  for await (const parte of req) datos += parte;
  return datos ? JSON.parse(datos) : {};
}

const mensajeDe = async (r) => {
  const txt = await r.text().catch(() => "");
  try {
    return JSON.parse(txt).message || txt;
  } catch {
    return txt;
  }
};

const FALTA_V62 = "Falta correr la migración v62 en Supabase.";

export default async function handler(req, res) {
  if (req.method !== "POST") return responder(res, 405, { error: "Usá POST" });

  const supaUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supaKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_ENTRADAS_FROM || process.env.MAIL_RECUPERO_FROM;
  const replyTo = process.env.MAIL_ENTRADAS_REPLY_TO || process.env.MAIL_RECUPERO_REPLY_TO;
  if (!supaUrl || !supaKey) return responder(res, 500, { error: "Faltan las variables de Supabase en Vercel." });
  if (!resendKey || !from) {
    return responder(res, 500, { error: "Falta configurar RESEND_API_KEY y MAIL_RECUPERO_FROM en Vercel." });
  }

  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return responder(res, 401, { error: "Tenés que iniciar sesión." });

  let cuerpo;
  try {
    cuerpo = await leerCuerpo(req);
  } catch {
    return responder(res, 400, { error: "Pedido mal armado." });
  }
  const eventId = String(cuerpo.eventId ?? "");
  if (!ES_UUID.test(eventId)) return responder(res, 400, { error: "Falta el evento." });
  // Los tildados en el panel: se le manda sólo a esos (y entre ellos, sólo a los que tienen entrada).
  const elegidos = Array.isArray(cuerpo.emails)
    ? new Set(cuerpo.emails.map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean))
    : null;
  if (elegidos && (elegidos.size === 0 || elegidos.size > 5000)) return responder(res, 400, { error: "No hay a quién mandar." });
  const reenviar = cuerpo.reenviar === true || !!elegidos;
  const desde = reenviar ? String(cuerpo.desde ?? "") : null;
  if (reenviar && !Number.isFinite(Date.parse(desde))) return responder(res, 400, { error: "Falta desde cuándo reenviar." });

  const supa = (ruta, init = {}) =>
    fetch(`${supaUrl}${ruta}`, {
      ...init,
      headers: {
        apikey: supaKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
  const rpc = (nombre, args) => supa(`/rest/v1/rpc/${nombre}`, { method: "POST", body: JSON.stringify(args) });

  const rUser = await supa("/auth/v1/user");
  if (!rUser.ok) return responder(res, 401, { error: "La sesión venció: volvé a entrar al panel." });
  const usuario = await rUser.json();

  // La ubicación (RLS: sólo staff) y el evento.
  const rUbic = await supa(`/rest/v1/event_ubicaciones?select=lugar,maps_url,indicaciones&event_id=eq.${eventId}`);
  if (!rUbic.ok) {
    const msg = await mensajeDe(rUbic);
    return responder(res, 502, { error: /event_ubicaciones/.test(msg) ? FALTA_V62 : `Supabase contestó ${rUbic.status}.` });
  }
  const [ubic] = await rUbic.json();
  if (!ubic || !String(ubic.lugar ?? "").trim()) {
    return responder(res, 400, { error: "El evento no tiene la ubicación cargada (Eventos → Editar → Ubicación)." });
  }
  const rEv = await supa(`/rest/v1/events?select=name,date,image_url&id=eq.${eventId}`);
  const [ev] = rEv.ok ? await rEv.json() : [];
  if (!ev) return responder(res, 404, { error: "No se encontró el evento." });

  const datos = (nombre) => ({
    nombre,
    evento: ev.name ?? "",
    fecha: ev.date ?? "",
    flyer: ev.image_url ?? null,
    lugar: ubic.lugar,
    mapsUrl: ubic.maps_url,
    indicaciones: ubic.indicaciones,
  });
  const comoMail = (para, nombre, prefijo = "") => {
    const m = armarMailUbicacion(datos(nombre));
    return {
      from,
      to: [para],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: `${prefijo}${m.asunto}`,
      html: m.html,
      text: m.texto,
    };
  };
  const mandar = async (mails) => {
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(mails),
    });
    return r.ok ? null : `Resend contestó ${r.status}: ${await mensajeDe(r)}`.slice(0, 300);
  };

  // ─── Prueba: al email de quien la pide.
  if (cuerpo.prueba === true) {
    if (!usuario?.email) return responder(res, 400, { error: "Tu cuenta no tiene email." });
    const nombre = usuario.user_metadata?.first_name || usuario.user_metadata?.nombre || "";
    const error = await mandar([comoMail(usuario.email, nombre, "[PRUEBA] ")]);
    return error ? responder(res, 502, { error }) : responder(res, 200, { enviados: 1, prueba: usuario.email });
  }

  /** Las ventas del evento que cuentan (de a 1000: el tope de PostgREST). */
  const leerVentas = async () => {
    const filas = [];
    for (let desdeFila = 0; ; desdeFila += 1000) {
      const r = await supa(
        `/rest/v1/ticket_deliveries?select=id,email,first_name,status,ubicacion_mail_at&event_id=eq.${eventId}&status=in.(pending,sent)&order=id`,
        { headers: { Range: `${desdeFila}-${desdeFila + 999}` } },
      );
      if (!r.ok) {
        const msg = await mensajeDe(r);
        throw new Error(/ubicacion_mail/.test(msg) ? FALTA_V62 : `No se pudieron leer las ventas (${r.status}).`);
      }
      const pagina = await r.json();
      filas.push(...pagina);
      if (pagina.length < 1000) return filas;
    }
  };

  const inicio = Date.now();
  let enviados = 0;
  for (;;) {
    let pendientes;
    try {
      pendientes = destinatariosUbicacion(await leerVentas(), { desde }).filter(
        (d) => !d.recibida && (!elegidos || elegidos.has(d.email)),
      );
    } catch (e) {
      return responder(res, 502, { enviados, restantes: true, error: e.message });
    }
    if (pendientes.length === 0) return responder(res, 200, { enviados, pendientes: 0, restantes: false });

    const lote = pendientes.slice(0, POR_LOTE);
    const error = await mandar(lote.map((d) => comoMail(d.email, d.nombre)));
    if (error) return responder(res, 502, { enviados, pendientes: pendientes.length, restantes: true, error });

    const rMarca = await rpc("marcar_ubicacion_enviada", { p_ids: lote.flatMap((d) => d.ids) });
    if (!rMarca.ok) {
      // Salieron pero no quedaron marcados: seguir repetiría esta tanda.
      return responder(res, 502, {
        enviados: enviados + lote.length,
        pendientes: pendientes.length - lote.length,
        restantes: true,
        error: "Los mails salieron, pero no se pudo marcar el envío. Revisá antes de seguir.",
      });
    }
    enviados += lote.length;
    const quedan = pendientes.length - lote.length;
    if (quedan === 0) return responder(res, 200, { enviados, pendientes: 0, restantes: false });
    if (Date.now() - inicio > PRESUPUESTO_MS) return responder(res, 200, { enviados, pendientes: quedan, restantes: true });
    await esperar(600);
  }
}
