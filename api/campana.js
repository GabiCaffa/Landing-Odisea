import { armarMailCampana } from "./_campana.js";
import { carritoParaUrl } from "./_recupero.js";

/**
 * POST /api/campana  (v54)
 *
 * Manda una campaña de mail por Resend, de a tandas.
 *
 *   Authorization: Bearer <access_token de Supabase del staff>
 *
 *   { campanaId }                  manda la próxima parte de esa campaña
 *   { prueba: true, asunto, html, promociona? } manda UNA prueba al email de quien la pide
 *
 *   → { enviados, total, restantes: boolean, error? }
 *
 * ─── De a partes ────────────────────────────────────────────────────────────
 *
 * Una función de Vercel tiene tiempo limitado, y con miles de destinatarios no
 * alcanza una sola llamada. Cada llamada manda tandas de 100 durante unos 40 s y
 * contesta `restantes: true` si quedó gente: el panel vuelve a llamar hasta que
 * no quede nadie, mostrando el avance.
 *
 * **Nunca se le manda dos veces lo mismo a nadie**: los destinatarios salen de
 * `proximos_de_campana()`, que excluye los ya anotados en `mail_campana_envios`,
 * y cada tanda se anota apenas Resend la acepta. Si algo se corta (Resend, la
 * red, la pestaña), la campaña queda a medias y se SIGUE desde el panel.
 *
 * ─── Seguridad ──────────────────────────────────────────────────────────────
 *
 * Sin service role, como `recuperar-carritos.js`: todo va con el token del staff
 * y la base decide (`is_staff()`). Los emails salen de la base, nunca del pedido
 * HTTP; el panel sólo manda el id de la campaña.
 *
 * ─── El evento que se promociona (v56) ──────────────────────────────────────
 *
 * Si la audiencia trae `promociona` (id de un evento), cada mail lleva su nombre,
 * fecha, link y la cuenta regresiva ({{faltan}}). En los carritos manda el evento
 * de cada pedido.
 *
 * Variables de entorno:
 *   RESEND_API_KEY        obligatoria
 *   MAIL_CAMPANA_FROM     remitente de las campañas (si no está, MAIL_RECUPERO_FROM)
 *   MAIL_CAMPANA_REPLY_TO opcional (si no está, MAIL_RECUPERO_REPLY_TO)
 */

export const config = { maxDuration: 60 };

const POR_LOTE = 100; // tope de la API batch de Resend
const PRESUPUESTO_MS = 40_000;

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

export default async function handler(req, res) {
  if (req.method !== "POST") return responder(res, 405, { error: "Usá POST" });

  const supaUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supaKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_CAMPANA_FROM || process.env.MAIL_RECUPERO_FROM;
  const replyTo = process.env.MAIL_CAMPANA_REPLY_TO || process.env.MAIL_RECUPERO_REPLY_TO;
  if (!supaUrl || !supaKey) return responder(res, 500, { error: "Faltan las variables de Supabase en Vercel." });
  if (!resendKey || !from) {
    return responder(res, 500, {
      error: "Falta configurar RESEND_API_KEY y MAIL_CAMPANA_FROM (o MAIL_RECUPERO_FROM) en Vercel.",
    });
  }

  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return responder(res, 401, { error: "Tenés que iniciar sesión." });

  let cuerpo;
  try {
    cuerpo = await leerCuerpo(req);
  } catch {
    return responder(res, 400, { error: "Pedido mal armado." });
  }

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

  const mandar = async (mails) => {
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(mails),
    });
    if (r.ok) return null;
    const txt = await r.text().catch(() => "");
    let msg = txt;
    try {
      msg = JSON.parse(txt).message || txt;
    } catch {
      /* texto plano */
    }
    return `Resend contestó ${r.status}: ${msg}`.slice(0, 300);
  };

  /** El evento que promociona la campaña (lectura pública de `events`). */
  const eventoPromocionado = async (id) => {
    if (!id || !/^[0-9a-f-]{36}$/i.test(String(id))) return null;
    const r = await supa(`/rest/v1/events?select=name,date,slug&id=eq.${id}`);
    if (!r.ok) return null;
    const [ev] = await r.json();
    return ev ? { evento: ev.name, fecha: ev.date, slug: ev.slug } : null;
  };
  /**
   * Audiencia de carritos: el link de cada mail trae el carrito de su pedido
   * (ver `linkDePedido`). Se lee con la sesión del staff. Si falla, los mails
   * salen igual, con el link a la página del evento.
   */
  const conCarritos = async (lote) => {
    const codigos = [...new Set(lote.map((d) => d.pedido).filter((c) => /^[A-HJKMNP-Z2-9]{6}$/.test(c ?? "")))];
    if (codigos.length === 0) return lote;
    const r = await supa(
      `/rest/v1/ticket_deliveries?select=order_code,delivery_ticket_types(ticket_type_id,quantity)&order_code=in.(${codigos.join(",")})`
    );
    if (!r.ok) return lote;
    const filas = await r.json().catch(() => []);
    const mapa = new Map((Array.isArray(filas) ? filas : []).map((f) => [f.order_code, carritoParaUrl(f.delivery_ticket_types)]));
    return lote.map((d) => (d.pedido && mapa.get(d.pedido) ? { ...d, carrito: mapa.get(d.pedido) } : d));
  };
  // Lo del pedido (carritos) manda sobre lo del evento promocionado.
  const conEvento = (d, ev) => (ev && !d.evento ? { ...d, ...ev } : d);

  const rUser = await supa("/auth/v1/user");
  if (!rUser.ok) return responder(res, 401, { error: "La sesión venció: volvé a entrar al panel." });
  const usuario = await rUser.json();

  // ─── Prueba: un mail al email de quien la pide, con su propio link de baja.
  if (cuerpo.prueba === true) {
    const asunto = String(cuerpo.asunto ?? "");
    const html = String(cuerpo.html ?? "");
    if (!asunto.trim() || !html.trim()) return responder(res, 400, { error: "Falta el asunto o el HTML." });
    if (html.length > 200_000) return responder(res, 400, { error: "El HTML es demasiado grande." });
    if (!usuario?.email) return responder(res, 400, { error: "Tu cuenta no tiene email." });
    const rFirma = await rpc("token_baja", { p_email: usuario.email });
    if (!rFirma.ok) {
      return responder(res, rFirma.status === 404 ? 500 : 403, {
        error: rFirma.status === 404 ? "Falta correr la migración v54." : "Tu usuario no puede mandar campañas.",
      });
    }
    const firma = await rFirma.json();
    const nombre = usuario.user_metadata?.first_name || usuario.user_metadata?.nombre || "";
    const ev = await eventoPromocionado(cuerpo.promociona);
    const mail = armarMailCampana({ asunto, html, from, replyTo }, conEvento({ email: usuario.email, nombre, firma }, ev));
    mail.subject = `[PRUEBA] ${mail.subject}`;
    const error = await mandar([mail]);
    return error ? responder(res, 502, { error }) : responder(res, 200, { enviados: 1, prueba: usuario.email });
  }

  // ─── Campaña
  const campanaId = String(cuerpo.campanaId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(campanaId)) return responder(res, 400, { error: "Falta la campaña." });

  const rCamp = await supa(`/rest/v1/mail_campanas?select=id,asunto,html,enviados,audiencia&id=eq.${campanaId}`);
  if (!rCamp.ok) return responder(res, 502, { error: `Supabase contestó ${rCamp.status}.` });
  const [campana] = await rCamp.json();
  if (!campana) return responder(res, 403, { error: "No se encontró la campaña (o tu usuario no puede verla)." });

  const ev = await eventoPromocionado(campana.audiencia?.promociona);
  if (campana.audiencia?.promociona && !ev) {
    return responder(res, 400, { error: "No se encontró el evento que promociona la campaña." });
  }

  const inicio = Date.now();
  let enviados = 0;
  let total = campana.enviados ?? 0;

  for (;;) {
    const rProx = await rpc("proximos_de_campana", { p_campana: campanaId, p_limite: POR_LOTE });
    if (!rProx.ok) {
      return responder(res, 502, { enviados, total, restantes: true, error: `No se pudo leer a quién mandar (${rProx.status}).` });
    }
    const lote = await rProx.json();

    if (!Array.isArray(lote) || lote.length === 0) {
      const rFin = await rpc("anotar_envios_campana", { p_campana: campanaId, p_emails: [], p_terminada: true });
      if (rFin.ok) total = await rFin.json();
      return responder(res, 200, { enviados, total, restantes: false });
    }

    const conLinks = await conCarritos(lote);
    const error = await mandar(conLinks.map((d) => armarMailCampana({ asunto: campana.asunto, html: campana.html, from, replyTo }, conEvento(d, ev))));
    if (error) return responder(res, 502, { enviados, total, restantes: true, error });

    const rAnotar = await rpc("anotar_envios_campana", { p_campana: campanaId, p_emails: lote.map((d) => d.email) });
    if (!rAnotar.ok) {
      // Los mails salieron pero no quedaron anotados: seguir repetiría esta tanda.
      return responder(res, 502, {
        enviados: enviados + lote.length,
        total,
        restantes: true,
        error: "Los mails salieron, pero no se pudo anotar el envío. Revisá antes de seguir.",
      });
    }
    total = await rAnotar.json();
    enviados += lote.length;

    if (Date.now() - inicio > PRESUPUESTO_MS) return responder(res, 200, { enviados, total, restantes: true });
    // La API de Resend limita pedidos por segundo: entre tandas, un respiro.
    await esperar(600);
  }
}
