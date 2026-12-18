import { armarAsunto, carritoParaUrl, rellenar, SITIO, valoresDe } from "./_recupero.js";

/**
 * POST /api/recuperar-carritos  (v53)
 *
 * Manda por Resend el mail de "seguí con tu compra" a los pedidos de la web que
 * el staff pasó a "Orden no enviada".
 *
 *   Authorization: Bearer <access_token de Supabase del staff>
 *   { ids: string[], asunto: string, html: string, prueba?: boolean }
 *
 *   → { enviados, saltados, errores: string[] }
 *
 * ─── Por qué pasa por acá ───────────────────────────────────────────────────
 *
 * La API key de Resend NO puede viajar al navegador: quien la vea puede mandar
 * mails en nombre de ODISEA. Vive en la variable `RESEND_API_KEY` de Vercel.
 *
 * ─── Quién puede usarla ─────────────────────────────────────────────────────
 *
 * No hay service role key acá, a propósito. Todo se pide a Supabase CON EL
 * TOKEN DE QUIEN TOCÓ EL BOTÓN, así que decide la RLS de siempre: sólo staff
 * (`is_staff()`, admin y operador) puede leer `ticket_deliveries`. Un usuario
 * común recibe 0 filas y no se manda nada. Los mails y nombres salen de la
 * base, nunca del pedido HTTP: lo único que manda el panel son los ids.
 *
 * `prueba: true` manda UN mail (con los datos del primer pedido elegido) al
 * email de la cuenta que lo pide, y no marca nada como enviado.
 *
 * Variables de entorno (Vercel → Settings → Environment Variables):
 *   RESEND_API_KEY          obligatoria
 *   MAIL_RECUPERO_FROM      remitente, ej. "ODISEA <hola@novedades.odiseaoficial.com>"
 *                           (el dominio tiene que estar verificado en Resend)
 *   MAIL_RECUPERO_REPLY_TO  opcional, a dónde van las respuestas
 *   VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY  (las mismas del sitio)
 */

const MAX_IDS = 500;
const POR_LOTE = 100; // tope de la API batch de Resend
const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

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
  const from = process.env.MAIL_RECUPERO_FROM;
  const replyTo = process.env.MAIL_RECUPERO_REPLY_TO;
  if (!supaUrl || !supaKey) return responder(res, 500, { error: "Faltan las variables de Supabase en Vercel." });
  if (!resendKey || !from) {
    return responder(res, 500, {
      error: "Falta configurar RESEND_API_KEY y MAIL_RECUPERO_FROM en las variables de entorno de Vercel.",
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
  const ids = Array.isArray(cuerpo.ids) ? [...new Set(cuerpo.ids.map(String))] : [];
  const asunto = String(cuerpo.asunto ?? "");
  const html = String(cuerpo.html ?? "");
  const prueba = cuerpo.prueba === true;
  if (ids.length === 0) return responder(res, 400, { error: "No elegiste ningún pedido." });
  if (ids.length > MAX_IDS) return responder(res, 400, { error: `Como mucho ${MAX_IDS} por vez.` });
  if (!ids.every((id) => /^[0-9a-f-]{36}$/i.test(id))) return responder(res, 400, { error: "Ids inválidos." });
  if (!asunto.trim() || !html.trim()) return responder(res, 400, { error: "Falta el asunto o el HTML." });
  if (html.length > 200_000) return responder(res, 400, { error: "El HTML es demasiado grande." });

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

  // Quién es (para la prueba) y que la sesión sea válida.
  const rUser = await supa("/auth/v1/user");
  if (!rUser.ok) return responder(res, 401, { error: "La sesión venció: volvé a entrar al panel." });
  const usuario = await rUser.json();

  // Los pedidos, con la sesión del staff: la RLS decide qué se ve.
  const rFilas = await supa(
    `/rest/v1/ticket_deliveries?select=id,first_name,email,status,order_code,events(name,slug,date),delivery_ticket_types(ticket_type_id,quantity)&id=in.(${ids.join(",")})`
  );
  if (!rFilas.ok) return responder(res, 502, { error: `Supabase contestó ${rFilas.status}.` });
  const filas = await rFilas.json();
  if (!Array.isArray(filas) || filas.length === 0) {
    return responder(res, 403, { error: "No se encontraron esos pedidos (o tu usuario no puede verlos)." });
  }

  const armar = (f, para) => {
    const ev = Array.isArray(f.events) ? f.events[0] : f.events;
    const valores = valoresDe(
      {
        nombre: f.first_name,
        evento: ev?.name,
        fecha: ev?.date,
        slug: ev?.slug,
        pedido: f.order_code,
        carrito: carritoParaUrl(f.delivery_ticket_types),
      },
      SITIO
    );
    return {
      from,
      to: [para],
      subject: armarAsunto(asunto, valores),
      html: rellenar(html, valores, true),
      ...(replyTo ? { reply_to: replyTo } : {}),
    };
  };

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

  if (prueba) {
    if (!usuario?.email) return responder(res, 400, { error: "Tu cuenta no tiene email." });
    const mail = armar(filas[0], usuario.email);
    mail.subject = `[PRUEBA] ${mail.subject}`;
    const error = await mandar([mail]);
    return error
      ? responder(res, 502, { error })
      : responder(res, 200, { enviados: 1, saltados: 0, errores: [], prueba: usuario.email });
  }

  // Los que pidieron no recibir más mails (v54). Si la tabla todavía no existe,
  // la consulta falla y no se saltea a nadie.
  const bajas = new Set();
  const correos = [...new Set(filas.map((f) => (f.email || "").trim().toLowerCase()).filter((e) => EMAIL_OK.test(e)))];
  if (correos.length) {
    const lista = correos.map((e) => `"${e.replace(/"/g, "")}"`).join(",");
    const rBajas = await supa(`/rest/v1/mail_bajas?select=email&email=in.(${encodeURIComponent(lista)})`);
    if (rBajas.ok) for (const b of await rBajas.json()) bajas.add(b.email);
  }

  // Sólo los que siguen en "Orden no enviada", tienen un mail que sirva y no se dieron de baja.
  const aMandar = filas.filter(
    (f) =>
      f.status === "no_enviada" && EMAIL_OK.test(f.email || "") && !bajas.has((f.email || "").trim().toLowerCase())
  );
  const saltados = ids.length - aMandar.length;
  const errores = [];
  const enviadosIds = [];

  for (let i = 0; i < aMandar.length; i += POR_LOTE) {
    const lote = aMandar.slice(i, i + POR_LOTE);
    const error = await mandar(lote.map((f) => armar(f, f.email.trim())));
    if (error) errores.push(error);
    else enviadosIds.push(...lote.map((f) => f.id));
    // La API de Resend limita pedidos por segundo: entre lotes, un respiro.
    if (i + POR_LOTE < aMandar.length) await esperar(600);
  }

  if (enviadosIds.length) {
    const r = await supa("/rest/v1/rpc/marcar_recupero_enviado", {
      method: "POST",
      body: JSON.stringify({ p_ids: enviadosIds }),
    });
    if (!r.ok) {
      errores.push(
        "Los mails salieron, pero no se pudo anotar el envío en la base (¿falta correr la migración v53?)."
      );
    }
  }

  return responder(res, errores.length && !enviadosIds.length ? 502 : 200, {
    enviados: enviadosIds.length,
    saltados,
    errores,
  });
}
