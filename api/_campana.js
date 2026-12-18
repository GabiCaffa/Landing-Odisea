/**
 * Campañas de mail (v54): links de baja, armado de cada mail y plantilla.
 *
 * Igual que `_recupero.js`, vive en `api/` porque lo usan los dos lados: la
 * función `api/campana.js`, que manda, y el panel, que muestra la vista previa
 * con el MISMO armado. El `_` hace que Vercel no lo publique como función.
 *
 * Variables:
 *
 *   {{nombre}}  primer nombre (del perfil, o de la compra si no tiene cuenta)
 *   {{baja}}    link para no recibir más mails
 *
 * Si la campaña **promociona un evento** (v56), además:
 *
 *   {{evento}} {{fecha}} {{link}}   los del evento (link a su página)
 *   {{faltan}}  "Faltan 10 días", "Falta 1 día" o "Es hoy", contado el día
 *               que sale el mail (hora de Uruguay): una campaña que se sigue
 *               al otro día no dice un número viejo
 *
 * **Todo mail de campaña lleva el link de baja** (Ley 18.331, art. 21). Si el
 * HTML que se cargó no tiene `{{baja}}`, se le agrega un pie con el link: un
 * HTML armado afuera no puede dejar a nadie sin forma de darse de baja.
 */
import { SITIO, armarAsunto, rellenar, valoresDe } from "./_recupero.js";

export { SITIO, armarAsunto, rellenar };

export const VARIABLES_CAMPANA = ["nombre", "baja"];

/**
 * En las campañas de **carritos abandonados** (v55) el mail lleva además los
 * datos de SU pedido. En las otras audiencias quedan vacías y {{link}} lleva a
 * las fechas.
 */
export const VARIABLES_CARRITO = ["evento", "fecha", "link", "pedido"];

/** Las que se suman cuando la campaña promociona un evento (v56). */
export const VARIABLES_EVENTO = ["evento", "fecha", "link", "faltan"];

/** "YYYY-MM-DD" de hoy en Uruguay. */
export function hoyUruguay(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(ahora);
}

/** "Faltan 10 días" / "Falta 1 día" / "Es hoy" hasta la fecha (YYYY-MM-DD). Vacío si ya pasó. */
export function faltanPara(fecha, hoy = hoyUruguay()) {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? "");
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(hoy ?? "");
  if (!a || !b) return "";
  const dias = Math.round((Date.UTC(+a[1], a[2] - 1, +a[3]) - Date.UTC(+b[1], b[2] - 1, +b[3])) / 86_400_000);
  if (dias < 0) return "";
  if (dias === 0) return "Es hoy";
  return dias === 1 ? "Falta 1 día" : `Faltan ${dias} días`;
}

export const ASUNTO_CARRITO = "{{nombre}}, tu pedido para {{evento}} quedó a medias";

/** El email en la URL, en base64url: no queda a la vista en una captura. */
export function codificarEmail(email) {
  const bytes = new TextEncoder().encode(String(email ?? "").trim().toLowerCase());
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodificarEmail(e) {
  try {
    const b64 = String(e ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return "";
  }
}

const query = (email, firma) => `e=${codificarEmail(email)}&t=${encodeURIComponent(firma ?? "")}`;

/** La página que muestra el botón de baja (la que va en el cuerpo del mail). */
export const linkBaja = (email, firma, sitio = SITIO) => `${sitio}/baja?${query(email, firma)}`;

/** El de un click que usan Gmail y Yahoo (cabecera `List-Unsubscribe`). */
export const linkBajaUnClick = (email, firma, sitio = SITIO) => `${sitio}/api/baja?${query(email, firma)}`;

const PIE_BAJA = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:Helvetica,Arial,sans-serif;"><tr><td align="center" style="padding:16px 24px;font-size:11px;line-height:1.6;color:#9a9a9a;">¿No querés recibir más mails de ODÍSEA? <a href="{{baja}}" style="color:#9a9a9a;text-decoration:underline;">Darme de baja</a></td></tr></table>`;

/** Si el HTML no tiene el link de baja, se le agrega al final. */
export function conBaja(html) {
  const h = String(html ?? "");
  if (/\{\{\s*baja\s*\}\}/i.test(h)) return h;
  return /<\/body>/i.test(h) ? h.replace(/<\/body>/i, `${PIE_BAJA}</body>`) : h + PIE_BAJA;
}

/**
 * Un mail listo para Resend.
 * @param {{ email: string, nombre?: string, firma: string, evento?: string|null, fecha?: string|null, slug?: string|null, pedido?: string|null, carrito?: string|null }} d
 */
export function armarMailCampana({ asunto, html, from, replyTo }, d, sitio = SITIO, hoy = hoyUruguay()) {
  const valores = {
    faltan: faltanPara(d.fecha ?? "", hoy),
    ...valoresDe(
      {
        nombre: d.nombre ?? "",
        evento: d.evento ?? "",
        fecha: d.fecha ?? "",
        slug: d.slug ?? null,
        pedido: d.pedido ?? "",
        carrito: d.carrito ?? null,
      },
      sitio
    ),
    baja: linkBaja(d.email, d.firma, sitio),
  };
  return {
    from,
    to: [d.email],
    subject: armarAsunto(asunto, valores),
    html: rellenar(conBaja(html), valores, true),
    headers: {
      "List-Unsubscribe": `<${linkBajaUnClick(d.email, d.firma, sitio)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    ...(replyTo ? { reply_to: replyTo } : {}),
  };
}

export const ASUNTO_CAMPANA = "{{nombre}}, se viene una nueva fecha de ODÍSEA";

export const HTML_CAMPANA = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f2ef;margin:0;padding:32px 0;font-family:Helvetica,Arial,sans-serif;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#ffffff;border:1px solid #ececec;border-radius:14px;overflow:hidden;">
        <tr>
          <td style="background-color:#141414;padding:26px 32px;text-align:center;">
            <img src="https://odiseaoficial.com/email-logo-white.png" alt="ODÍSEA" height="40" style="height:40px;width:auto;display:inline-block;border:0;outline:none;text-decoration:none;" />
          </td>
        </tr>
        <tr>
          <td style="height:4px;background-color:#F25C26;line-height:4px;font-size:0;">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:36px 32px 8px 32px;">
            <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;color:#141414;font-weight:800;letter-spacing:1px;">
              ¡Hola {{nombre}}!
            </h1>
            <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#4a4a4a;">
              Escribí acá la novedad: la fecha, el lugar y por qué no se la pueden perder.
            </p>
            <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#4a4a4a;">
              Las entradas de la web salen más baratas que en la ticketera, y el precio sube con cada lote.
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 32px 28px 32px;" align="center">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td style="border-radius:8px;background-color:#F25C26;">
                  <a href="https://www.odiseaoficial.com/#eventos" style="display:inline-block;padding:15px 40px;font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;text-decoration:none;border-radius:8px;">
                    Ver las fechas
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background-color:#fafafa;border-top:1px solid #ececec;padding:18px 32px;text-align:center;">
            <p style="margin:0;font-size:11px;line-height:1.6;color:#9a9a9a;">
              Te escribimos porque tenés cuenta o compraste entradas en odiseaoficial.com.
              <a href="{{baja}}" style="color:#9a9a9a;text-decoration:underline;">No quiero recibir más mails</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
