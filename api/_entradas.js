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
 *           entradas: { codigo: string, tipo: string, numero: number, de: number }[] }} p
 * @returns {{ asunto: string, html: string, texto: string }}
 */
export function armarMailEntradas(p, sitio = SITIO) {
  const nombre = (p.nombre ?? "").trim().split(/\s+/)[0] || "";
  const n = p.entradas.length;
  const cuando = fechaLarga(p.fecha);
  const donde = p.lugar ? ` en ${p.lugar}` : "";
  const asunto = `Tus entradas para ${p.evento}`;

  const tarjeta = (e) => `
        <tr>
          <td style="padding:0 32px 18px 32px;" align="center">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #ececec;border-radius:12px;">
              <tr>
                <td style="padding:16px 16px 4px 16px;text-align:center;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#141414;">
                  Entrada ${e.numero} de ${e.de}${e.tipo ? ` · ${escapar(e.tipo)}` : ""}
                </td>
              </tr>
              <tr>
                <td style="padding:8px 16px;text-align:center;">
                  <img src="cid:qr-${e.numero}" alt="QR de la entrada ${e.numero}" width="220" height="220" style="width:220px;height:220px;display:inline-block;border:0;" />
                </td>
              </tr>
              <tr>
                <td style="padding:0 16px 16px 16px;text-align:center;font-size:12px;line-height:1.6;color:#7a7a7a;">
                  <a href="${escapar(urlEntrada(e.codigo, sitio))}" style="color:#F25C26;font-weight:700;text-decoration:none;">Abrir esta entrada</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;

  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f2ef;margin:0;padding:32px 0;font-family:Helvetica,Arial,sans-serif;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#ffffff;border:1px solid #ececec;border-radius:14px;overflow:hidden;">
        <tr>
          <td style="background-color:#141414;padding:26px 32px;text-align:center;">
            <img src="https://odiseaoficial.com/email-logo-white.png" alt="ODÍSEA" height="40" style="height:40px;width:auto;display:inline-block;border:0;" />
          </td>
        </tr>
        <tr>
          <td style="height:4px;background-color:#F25C26;line-height:4px;font-size:0;">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:32px 32px 8px 32px;">
            <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;color:#141414;font-weight:800;letter-spacing:1px;">
              ${nombre ? `¡Hola ${escapar(nombre)}! ` : ""}Acá están tus entradas
            </h1>
            <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#4a4a4a;">
              Para <strong style="color:#141414;">${escapar(p.evento)}</strong>${escapar(cuando ? `, ${cuando}` : "")}${escapar(donde)}. ${
                n === 1 ? "Abajo va el QR de tu entrada." : `Son ${n} entradas: abajo va un QR por cada una.`
              }
            </p>
            <p style="margin:0 0 14px 0;padding:12px 14px;border-left:4px solid #F25C26;background:#FFF3EC;font-size:15px;line-height:1.5;color:#141414;">
              <strong>Sacale captura a ${n === 1 ? "tu QR" : "tus QR"} antes de ir.</strong> En la puerta puede no haber señal y sin internet el mail o el link pueden no abrir.
            </p>
            <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#4a4a4a;">
              En la puerta mostrá el QR desde el celular, con el brillo alto. Cada QR deja pasar a una persona y sirve una sola vez.${
                n > 1 ? " Si alguien llega por su cuenta, reenviale su QR o el link de su entrada." : ""
              }
            </p>
          </td>
        </tr>${p.entradas.map(tarjeta).join("")}
        <tr>
          <td style="padding:4px 32px 28px 32px;">
            <p style="margin:0;font-size:13px;line-height:1.6;color:#7a7a7a;">
              No subas los QR a redes ni se los mandes a quien no va con vos: entra el primero que lo muestra en la puerta.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background-color:#fafafa;border-top:1px solid #ececec;padding:18px 32px;text-align:center;">
            <p style="margin:0;font-size:11px;line-height:1.6;color:#9a9a9a;">
              Te escribimos porque compraste entradas de ODÍSEA con este email.
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;

  const texto = [
    `${nombre ? `Hola ${nombre}. ` : ""}Acá están tus entradas para ${p.evento}${cuando ? `, ${cuando}` : ""}${donde}.`,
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
