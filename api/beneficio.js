import { armarMailBeneficio } from "./_beneficio.js";

/**
 * POST /api/beneficio  (v68)
 *
 * Manda el mail del beneficio a los compradores de la lista, cada uno con el
 * link con SU código.
 *
 *   Authorization: Bearer <access_token de Supabase del staff>
 *
 *   { beneficioId, asunto, html, prueba: true }   UNA prueba al email de quien la pide
 *   { beneficioId, asunto, html }                 a los que todavía no lo recibieron
 *   { beneficioId, asunto, html, ids, desde }     sólo a esos (los tildados en el panel),
 *                                                 salvo a los que lo recibieron después de `desde`
 *
 *   → { enviados, pendientes, restantes: boolean, error? }
 *
 * - **De a partes**, como las campañas: tandas de 100 (la API batch de Resend)
 *   durante ~40 s; si quedó gente contesta `restantes: true` y el panel vuelve a
 *   llamar. Cada tanda se marca (`marcar_beneficio_enviado`) apenas Resend la
 *   acepta: nunca se le repite a nadie.
 * - **Es publicidad**: no le llega a quien se dio de baja (v54) y lleva el link
 *   de baja y `List-Unsubscribe`.
 * - Sin service role: todo con el token del staff, la base decide.
 *
 * Variables de entorno: RESEND_API_KEY, MAIL_CAMPANA_FROM (si no, MAIL_RECUPERO_FROM),
 * MAIL_CAMPANA_REPLY_TO opcional (si no, MAIL_RECUPERO_REPLY_TO).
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

const FALTA_V68 = "Falta correr la migración v68 en Supabase.";

export default async function handler(req, res) {
  if (req.method !== "POST") return responder(res, 405, { error: "Usá POST" });

  const supaUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supaKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_CAMPANA_FROM || process.env.MAIL_RECUPERO_FROM;
  const replyTo = process.env.MAIL_CAMPANA_REPLY_TO || process.env.MAIL_RECUPERO_REPLY_TO;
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
  const beneficioId = String(cuerpo.beneficioId ?? "");
  if (!ES_UUID.test(beneficioId)) return responder(res, 400, { error: "Falta el beneficio." });
  const asunto = String(cuerpo.asunto ?? "").trim();
  const html = String(cuerpo.html ?? "");
  if (!asunto || !html.trim()) return responder(res, 400, { error: "Falta el asunto o el mail." });
  if (html.length > 200_000) return responder(res, 400, { error: "El mail es demasiado largo." });
  const elegidos = Array.isArray(cuerpo.ids) ? new Set(cuerpo.ids.map(String).filter((x) => ES_UUID.test(x))) : null;
  if (elegidos && elegidos.size === 0) return responder(res, 400, { error: "No hay a quién mandar." });
  const desde = elegidos ? Date.parse(String(cuerpo.desde ?? "")) : NaN;
  if (elegidos && !Number.isFinite(desde)) return responder(res, 400, { error: "Falta desde cuándo." });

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

  // El beneficio con sus tramos (RLS: sólo staff) y el evento.
  const rBen = await supa(`/rest/v1/beneficios?select=id,event_id,beneficio_tramos(desde,hasta,porcentaje)&id=eq.${beneficioId}`);
  if (!rBen.ok) {
    const msg = await mensajeDe(rBen);
    return responder(res, 502, { error: /beneficio/.test(msg) ? FALTA_V68 : `Supabase contestó ${rBen.status}.` });
  }
  const [ben] = await rBen.json();
  if (!ben) return responder(res, 404, { error: "No se encontró el beneficio (¿tenés permiso?)." });
  const rEv = await supa(`/rest/v1/events?select=name,date,slug&id=eq.${ben.event_id}`);
  const [ev] = rEv.ok ? await rEv.json() : [];
  if (!ev) return responder(res, 404, { error: "No se encontró el evento del beneficio." });
  const datosBen = { evento: ev.name ?? "", fecha: ev.date ?? "", slug: ev.slug ?? null, tramos: ben.beneficio_tramos ?? [] };

  const plantilla = { asunto, html, from, replyTo };
  const mandar = async (mails) => {
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(mails),
    });
    return r.ok ? null : `Resend contestó ${r.status}: ${await mensajeDe(r)}`.slice(0, 300);
  };
  const leerDestinatarios = async () => {
    const r = await rpc("beneficio_destinatarios", { p_beneficio: beneficioId });
    if (!r.ok) {
      const msg = await mensajeDe(r);
      throw new Error(/beneficio/.test(msg) ? FALTA_V68 : `No se pudo leer la lista (${r.status}).`);
    }
    return r.json();
  };

  // ─── Prueba: al email de quien la pide (con su código si está en la lista).
  if (cuerpo.prueba === true) {
    if (!usuario?.email) return responder(res, 400, { error: "Tu cuenta no tiene email." });
    const email = String(usuario.email).toLowerCase();
    let lista = [];
    try {
      lista = await leerDestinatarios();
    } catch (e) {
      return responder(res, 502, { error: e.message });
    }
    const propio = lista.find((d) => d.email === email);
    const rFirma = await rpc("token_baja", { p_email: email });
    const firma = rFirma.ok ? await rFirma.json() : "";
    const nombre = propio?.nombre || usuario.user_metadata?.first_name || "";
    const mail = armarMailBeneficio(plantilla, { email, nombre, codigo: propio?.codigo ?? "PRUEBA", firma }, datosBen);
    mail.subject = `[PRUEBA] ${mail.subject}`;
    const error = await mandar([mail]);
    return error ? responder(res, 502, { error }) : responder(res, 200, { enviados: 1, prueba: email, conCodigo: !!propio });
  }

  const inicio = Date.now();
  let enviados = 0;
  for (;;) {
    let pendientes;
    try {
      pendientes = (await leerDestinatarios()).filter(
        (d) =>
          !d.baja &&
          (elegidos ? elegidos.has(d.id) && !(d.mail_at && Date.parse(d.mail_at) >= desde) : !d.mail_at)
      );
    } catch (e) {
      return responder(res, 502, { enviados, restantes: true, error: e.message });
    }
    if (pendientes.length === 0) return responder(res, 200, { enviados, pendientes: 0, restantes: false });

    const lote = pendientes.slice(0, POR_LOTE);
    const error = await mandar(lote.map((d) => armarMailBeneficio(plantilla, d, datosBen)));
    if (error) return responder(res, 502, { enviados, pendientes: pendientes.length, restantes: true, error });

    const rMarca = await rpc("marcar_beneficio_enviado", { p_ids: lote.map((d) => d.id) });
    if (!rMarca.ok) {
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
