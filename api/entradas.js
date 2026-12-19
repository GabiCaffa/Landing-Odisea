import { adjuntosQr, armarMailEntradas } from "./_entradas.js";

/**
 * POST /api/entradas  (ticketera, v59)
 *
 * Emite las entradas de una venta confirmada y le manda al comprador el mail
 * con un QR por entrada. Después la venta queda en "Enviadas".
 *
 *   Authorization: Bearer <access_token de Supabase del staff>
 *   { deliveryId, reenviar?: boolean }
 *
 *   → { enviado: true, entradas, para }      se mandó
 *   → { enviado: false, yaEnviado: true }    ya se había mandado y no se pidió reenviar
 *   → { error }
 *
 * - Sin service role, como las campañas: todo va con el token del staff y la
 *   base decide (`emitir_entradas` exige `is_staff()`, evento con ticketera y
 *   pago confirmado). El email sale de la venta en la base, no del pedido HTTP.
 * - **No manda dos veces sin querer**: si la venta ya tiene el mail mandado,
 *   sólo se vuelve a mandar con `reenviar`. Y la clave de idempotencia de Resend
 *   (venta + cuántas veces se mandó) frena el doble click.
 * - Los códigos no cambian al reenviar: es el mismo QR.
 *
 * Variables de entorno: RESEND_API_KEY, MAIL_ENTRADAS_FROM (si no, MAIL_RECUPERO_FROM),
 * MAIL_ENTRADAS_REPLY_TO opcional (si no, MAIL_RECUPERO_REPLY_TO).
 */

export const config = { maxDuration: 30 };

const responder = (res, status, cuerpo) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(cuerpo);
};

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
  const id = String(cuerpo.deliveryId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return responder(res, 400, { error: "Falta la venta." });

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

  // La venta (RLS: sólo staff la ve).
  const rVenta = await supa(
    `/rest/v1/ticket_deliveries?select=id,email,first_name,origin,entradas_mail_at,entradas_mail_count,events(name,date,location,image_url)&id=eq.${id}`,
  );
  if (!rVenta.ok) {
    const msg = await mensajeDe(rVenta);
    return responder(res, 502, {
      error: /entradas_mail/.test(msg) ? "Falta correr la migración v59 en Supabase." : `Supabase contestó ${rVenta.status}.`,
    });
  }
  const [venta] = await rVenta.json();
  if (!venta) return responder(res, 403, { error: "No se encontró la venta (o tu usuario no puede verla)." });
  if (venta.entradas_mail_at && !cuerpo.reenviar) return responder(res, 200, { enviado: false, yaEnviado: true });
  const para = String(venta.email ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(para)) {
    return responder(res, 400, { error: `El email de la venta no es válido ("${para}"). Corregilo y volvé a mandar.` });
  }

  // Emitir (o poner al día) las entradas: la base valida evento con ticketera y pago confirmado.
  const rEmitir = await rpc("emitir_entradas", { p_delivery: id });
  if (!rEmitir.ok) {
    const msg = await mensajeDe(rEmitir);
    return responder(res, rEmitir.status === 404 ? 500 : 400, {
      error: /emitir_entradas|schema cache/.test(msg) ? "Falta correr la migración v59 en Supabase." : msg,
    });
  }
  const entradas = await rEmitir.json();
  if (!entradas.length) return responder(res, 400, { error: "La venta no tiene entradas para mandar." });

  const ev = venta.events ?? {};
  const mail = armarMailEntradas({
    nombre: venta.first_name,
    evento: ev.name ?? "",
    fecha: ev.date ?? "",
    lugar: ev.location ?? null,
    flyer: ev.image_url ?? null,
    invitacion: venta.origin === "invitacion",
    entradas,
  });

  const rResend = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
      // Mismo pedido dos veces (doble click) = un solo mail. Reenviar cambia la clave.
      "Idempotency-Key": `entradas-${id}-${venta.entradas_mail_count ?? 0}`,
    },
    body: JSON.stringify({
      from,
      to: [para],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: mail.asunto,
      html: mail.html,
      text: mail.texto,
      attachments: await adjuntosQr(entradas),
    }),
  });
  if (!rResend.ok) {
    return responder(res, 502, { error: `Resend contestó ${rResend.status}: ${await mensajeDe(rResend)}`.slice(0, 300) });
  }

  const rMarca = await rpc("marcar_entradas_enviadas", { p_delivery: id });
  if (!rMarca.ok) {
    return responder(res, 200, {
      enviado: true,
      entradas: entradas.length,
      para,
      aviso: "El mail salió, pero no se pudo marcar la venta como enviada: marcala a mano.",
    });
  }
  return responder(res, 200, { enviado: true, entradas: entradas.length, para });
}
