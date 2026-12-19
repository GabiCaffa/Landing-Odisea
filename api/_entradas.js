import QRCode from "qrcode";

/**
 * El mail con las entradas (ticketera, v59). Sin base ni red: arma el asunto,
 * el HTML y las imágenes de los QR, así se prueba suelto
 * (`scripts/probar-entradas.mjs`).
 *
 * - **Un QR por entrada.** Cada imagen va ADENTRO del mail (`cid:`), no como un
 *   link a otro servidor: se ve aunque el correo bloquee las imágenes externas
 *   y no le pasa el código a nadie más.
 * - **El QR lleva la URL de la entrada** (`/entrada/<código>`): si alguien lo
 *   escanea con la cámara del celular, abre su entrada; la puerta toma el código
 *   del final de la URL.
 * - Mismas reglas que los otros textos: sin emojis y que no suene a IA.
 */

export const SITIO = "https://www.odiseaoficial.com";

export const urlEntrada = (codigo, sitio = SITIO) => `${sitio}/entrada/${codigo}`;

const escapar = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "2026-12-19" → "el sábado 19/12/2026". Cortando el string: con `new Date` en UTC−3 cambia el día. */
export function fechaLarga(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return "";
  const dia = DIAS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
  return `el ${dia} ${m[3]}/${m[2]}/${m[1]}`;
}

/** PNG del QR en base64 (para el adjunto embebido). */
export async function qrPngBase64(texto) {
  const buf = await QRCode.toBuffer(texto, { type: "png", width: 480, margin: 2, errorCorrectionLevel: "M" });
  return buf.toString("base64");
}

/**
 * @param {{ nombre: string, evento: string, fecha: string, lugar?: string|null,
 *           invitacion?: boolean,
 *           entradas: { codigo: string, tipo: string, numero: number, de: number }[] }} p
 *   `invitacion` (v61): QR sin compra; el mail dice "invitación" en vez de "entradas".
 * @returns {{ asunto: string, html: string, texto: string }}
 */
/**
 * El flyer en el tamaño del mail. Los de Supabase Storage se piden achicados al
 * vuelo (`render/image`, `resize=contain`: sin eso el servidor RECORTA, §6.4):
 * un flyer original pesa hasta 500 KB y en el mail se ve a 240 px.
 */
export function flyerParaMail(url) {
  if (!url || !/^https:\/\//.test(url)) return null;
  const original = "/storage/v1/object/public/";
  if (!url.includes(original)) return url;
  return `${url.replace(original, "/storage/v1/render/image/public/")}?width=480&resize=contain&quality=80`;
}

export function armarMailEntradas(p, sitio = SITIO) {
  const nombre = (p.nombre ?? "").trim().split(/\s+/)[0] || "";
  const n = p.entradas.length;
  const cuando = fechaLarga(p.fecha);
  const donde = p.lugar ? ` en ${p.lugar}` : "";
  const inv = !!p.invitacion;
  const asunto = inv
    ? `${n === 1 ? "Tu invitación" : "Tus invitaciones"} para ${p.evento}`
    : `Tus entradas para ${p.evento}`;
  const flyer = flyerParaMail(p.flyer);

  // Fecha y lugar para el bloque del evento: "Sábado 19/12/2026".
  const fechaCorta = cuando ? cuando.replace(/^el /, "").replace(/^./, (c) => c.toUpperCase()) : "";
  const datoEvento = (rotulo, valor) =>
    valor
      ? `<td valign="top" style="padding:0 8px 0 0;">
                  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#F25C26;">${rotulo}</div>
                  <div style="margin-top:4px;font-size:15px;font-weight:700;line-height:1.35;color:#ffffff;">${escapar(valor)}</div>
                </td>`
      : "";

  // Cada entrada es un ticket: franja naranja con el número y el tipo, el QR
  // sobre blanco (la cámara lo lee mejor) y un troquel punteado antes del link.
  const tarjeta = (e) => `
        <tr>
          <td style="padding:0 24px 20px 24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:14px;overflow:hidden;">
              <tr>
                <td style="background-color:#F25C26;padding:12px 18px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="font-size:13px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#141414;">Entrada ${e.numero} de ${e.de}</td>
                      <td align="right" style="font-size:13px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#141414;">${e.tipo ? escapar(e.tipo) : ""}</td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:18px 18px 4px 18px;text-align:center;font-size:16px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:#141414;">${escapar(p.evento)}</td>
              </tr>
              <tr>
                <td style="padding:10px 18px 14px 18px;text-align:center;">
                  <img src="cid:qr-${e.numero}" alt="QR de la entrada ${e.numero}" width="230" height="230" style="width:230px;height:230px;display:inline-block;border:0;" />
                </td>
              </tr>
              <tr>
                <td style="padding:0 18px;"><div style="border-top:2px dashed #d9d9d9;height:0;line-height:0;font-size:0;">&nbsp;</div></td>
              </tr>
              <tr>
                <td style="padding:14px 18px 18px 18px;text-align:center;">
                  <div style="font-size:12px;line-height:1.5;color:#6a6a6a;">Una persona · un solo uso</div>
                  <a href="${escapar(urlEntrada(e.codigo, sitio))}" style="display:inline-block;margin-top:10px;padding:10px 18px;border-radius:999px;background-color:#141414;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;">Abrir esta entrada</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;

  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0b0b0b;margin:0;padding:28px 0;font-family:Helvetica,Arial,sans-serif;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#141414;border-radius:18px;overflow:hidden;">
        <tr>
          <td style="padding:26px 24px 22px 24px;text-align:center;">
            <img src="${sitio}/email-logo-white-ancho.png" alt="ODISEA" width="140" height="43" style="width:140px;height:43px;display:inline-block;border:0;" />
          </td>
        </tr>${
          flyer
            ? `
        <tr>
          <td style="padding:0 24px;text-align:center;">
            <img src="${escapar(flyer)}" alt="${escapar(p.evento)}" width="432" style="width:100%;max-width:432px;height:auto;display:block;margin:0 auto;border:0;border-radius:14px;" />
          </td>
        </tr>`
            : ""
        }
        <tr>
          <td style="padding:26px 24px 6px 24px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#F25C26;">${inv ? (n === 1 ? "Tu invitación" : `Tus ${n} invitaciones`) : n === 1 ? "Tu entrada" : `Tus ${n} entradas`}</div>
            <h1 style="margin:8px 0 0 0;font-size:30px;line-height:1.1;font-weight:900;letter-spacing:.5px;text-transform:uppercase;color:#ffffff;">${escapar(p.evento)}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 24px 4px 24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #2a2a2a;padding-top:14px;">
              <tr>
                ${datoEvento("Fecha", fechaCorta)}
                ${datoEvento("Lugar", p.lugar)}
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 24px 6px 24px;">
            <p style="margin:0;font-size:15px;line-height:1.6;color:#d6d6d6;">
              ${nombre ? `¡Hola ${escapar(nombre)}! ` : ""}${
                n === 1 ? "Abajo va el QR de tu entrada." : `Abajo va un QR por cada entrada.`
              } En la puerta mostralo desde el celular, con el brillo alto.${
                n > 1 ? " Si alguien llega por su cuenta, reenviale su QR o el link de su entrada." : ""
              }
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 24px 22px 24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#2a1a10;border-left:4px solid #F25C26;border-radius:6px;">
              <tr>
                <td style="padding:12px 14px;font-size:14px;line-height:1.5;color:#ffffff;">
                  <strong>Sacale captura a ${n === 1 ? "tu QR" : "tus QR"} antes de ir.</strong> En la puerta puede no haber señal y sin internet el mail o el link pueden no abrir.
                </td>
              </tr>
            </table>
          </td>
        </tr>${p.entradas.map(tarjeta).join("")}
        <tr>
          <td style="padding:4px 24px 26px 24px;">
            <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8a8a;">
              Cada QR deja pasar a una persona y sirve una sola vez. No los subas a redes ni se los mandes a quien no va con vos: entra el primero que lo muestra en la puerta.
            </p>
          </td>
        </tr>
        <tr>
          <td style="border-top:1px solid #2a2a2a;padding:18px 24px;text-align:center;">
            <p style="margin:0;font-size:11px;line-height:1.6;color:#6f6f6f;">
              Te escribimos porque compraste entradas de ODISEA con este email.<br />
              <a href="https://www.instagram.com/odisea.uy/" style="color:#9a9a9a;text-decoration:underline;">@odisea.uy</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;

  const texto = [
    `${nombre ? `Hola ${nombre}. ` : ""}${inv ? "Te invitamos a" : "Acá están tus entradas para"} ${p.evento}${cuando ? `, ${cuando}` : ""}${donde}.`,
    `Sacale captura a ${p.entradas.length === 1 ? "tu QR" : "tus QR"} antes de ir: en la puerta puede no haber señal.`,
    "Cada QR deja pasar a una persona y sirve una sola vez. Mostralo en la puerta desde el celular.",
    "",
    ...p.entradas.map(
      (e) => `Entrada ${e.numero} de ${e.de}${e.tipo ? ` (${e.tipo})` : ""}: ${urlEntrada(e.codigo, sitio)}`,
    ),
  ].join("\n");

  return { asunto, html, texto };
}

/** Los adjuntos embebidos de Resend: un PNG por entrada, referenciado como `cid:qr-N`. */
export async function adjuntosQr(entradas, sitio = SITIO) {
  return Promise.all(
    entradas.map(async (e) => ({
      filename: `entrada-${e.numero}.png`,
      content: await qrPngBase64(urlEntrada(e.codigo, sitio)),
      content_id: `qr-${e.numero}`,
    })),
  );
}
