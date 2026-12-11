/**
 * Mail de recuperación del carrito (v53): plantilla por defecto y armado.
 *
 * Vive acá (y no en `src/`) porque lo usan los dos lados: la función de Vercel
 * `api/recuperar-carritos.js`, que arma y manda los mails, y el panel, que
 * muestra la vista previa con EXACTAMENTE el mismo armado. Si fueran dos
 * copias, algún día la vista previa mostraría algo distinto de lo que llega.
 * El `_` del nombre hace que Vercel no lo publique como función.
 *
 * Variables que se pueden usar en el asunto y en el HTML:
 *
 *   {{nombre}}  primer nombre del cliente
 *   {{evento}}  nombre del evento
 *   {{fecha}}   fecha del evento ("31/10/2026")
 *   {{link}}    página del evento, donde se vuelve a armar la compra
 *   {{pedido}}  número de pedido ("K7Q2XM")
 *
 * Los valores se escapan para HTML: un nombre con "<" no rompe el mail ni
 * mete código.
 */

export const SITIO = "https://www.odiseaoficial.com";

export const VARIABLES = ["nombre", "evento", "fecha", "link", "pedido"];

const escapar = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** "2026-10-31" → "31/10/2026", cortando el string (sin pasar por Date: UTC). */
const fechaCorta = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/**
 * Los valores de un pedido para reemplazar en la plantilla.
 * @param {{ nombre?: string, evento?: string, fecha?: string, slug?: string|null, pedido?: string|null }} p
 */
export function valoresDe(p, sitio = SITIO) {
  return {
    nombre: (p.nombre ?? "").trim().split(/\s+/)[0] || "",
    evento: p.evento ?? "",
    fecha: fechaCorta(p.fecha),
    link: p.slug ? `${sitio}/evento/${encodeURIComponent(p.slug)}` : `${sitio}/#eventos`,
    pedido: p.pedido ?? "",
  };
}

/**
 * Reemplaza `{{variable}}` (con o sin espacios adentro). Lo desconocido queda
 * tal cual, así un error de tipeo se ve en la prueba en vez de desaparecer.
 * @param {string} texto
 * @param {Record<string,string>} valores
 * @param {boolean} html  true = escapar los valores
 */
export function rellenar(texto, valores, html) {
  return String(texto ?? "").replace(/\{\{\s*([a-z]+)\s*\}\}/gi, (todo, k) => {
    const clave = k.toLowerCase();
    if (!(clave in valores)) return todo;
    return html ? escapar(valores[clave]) : valores[clave];
  });
}

/** Asunto: sin saltos de línea (Resend los rechaza) y con tope razonable. */
export function armarAsunto(asunto, valores) {
  return rellenar(asunto, valores, false).replace(/\s+/g, " ").trim().slice(0, 200);
}

export const ASUNTO_POR_DEFECTO = "{{nombre}}, tu pedido para {{evento}} quedó a medias";

/**
 * Plantilla por defecto: mismo estilo que el mail de confirmación de cuenta
 * (`supabase/email-confirm-signup.html`). Table-based y estilos inline, que es
 * lo único que respetan todos los clientes de correo.
 */
export const HTML_POR_DEFECTO = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f2ef;margin:0;padding:32px 0;font-family:Helvetica,Arial,sans-serif;">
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
              ¡Hola {{nombre}}! Tu pedido quedó a medias
            </h1>
            <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#4a4a4a;">
              Armaste tu pedido para <strong style="color:#141414;">{{evento}}</strong> ({{fecha}}) pero no nos llegó el mensaje por WhatsApp ni el comprobante, así que todavía no tenés tus entradas.
            </p>
            <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#4a4a4a;">
              Si todavía querés ir, entrá de nuevo y terminá la compra. Las entradas se van vendiendo y el precio cambia con cada lote.
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 32px 20px 32px;" align="center">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td style="border-radius:8px;background-color:#F25C26;">
                  <a href="{{link}}" style="display:inline-block;padding:15px 40px;font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;text-decoration:none;border-radius:8px;">
                    Terminar mi compra
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:0 32px 28px 32px;">
            <p style="margin:0;font-size:13px;line-height:1.6;color:#7a7a7a;">
              Si ya mandaste el comprobante, ignorá este mail: lo estamos revisando. Tu número de pedido es <strong>#{{pedido}}</strong>.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background-color:#fafafa;border-top:1px solid #ececec;padding:18px 32px;text-align:center;">
            <p style="margin:0;font-size:11px;line-height:1.6;color:#9a9a9a;">
              Te escribimos porque iniciaste un pedido en odiseaoficial.com con este email.
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
