/**
 * El mail con la ubicación del evento (v62). Sin base ni red: lo usan el
 * servidor (`api/ubicacion.js`) y la vista previa del panel, así lo que se ve
 * en el panel es lo que sale. Se prueba con `scripts/probar-ubicacion.mjs`.
 *
 * - Es un mail de SERVICIO (dónde es la fiesta para la que ya tiene entrada),
 *   no publicidad: no lleva link de baja ni respeta las bajas de las campañas.
 * - Sin link de Maps cargado, el botón busca el lugar en Google Maps.
 * - Mismas reglas que los otros textos: sin emojis y que no suene a IA.
 */

// Copias chicas de _entradas.js: importarlo traería `qrcode` al panel (la vista previa).
export const SITIO = "https://www.odiseaoficial.com";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "2026-12-19" → "el sábado 19/12/2026". Cortando el string: con `new Date` en UTC−3 cambia el día. */
function fechaLarga(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return "";
  const dia = DIAS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
  return `el ${dia} ${m[3]}/${m[2]}/${m[1]}`;
}

/** El flyer achicado al vuelo (`resize=contain`: sin eso Supabase recorta, §6.4). */
function flyerParaMail(url) {
  if (!url || !/^https:\/\//.test(url)) return null;
  const original = "/storage/v1/object/public/";
  if (!url.includes(original)) return url;
  return `${url.replace(original, "/storage/v1/render/image/public/")}?width=480&resize=contain&quality=80`;
}

const escapar = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** El link del botón: el cargado (si es https) o una búsqueda del lugar en Maps. */
export function linkMaps(mapsUrl, lugar) {
  const url = String(mapsUrl ?? "").trim();
  if (/^https:\/\/\S+$/.test(url)) return url;
  const q = String(lugar ?? "").trim();
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

/** Texto con saltos de línea → párrafos HTML escapados. */
const parrafos = (txt) =>
  String(txt ?? "")
    .trim()
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 10px 0;">${escapar(p).replace(/\n/g, "<br />")}</p>`)
    .join("");

/**
 * @param {{ nombre?: string, evento: string, fecha: string, flyer?: string|null,
 *           lugar: string, mapsUrl?: string|null, indicaciones?: string|null }} p
 * @returns {{ asunto: string, html: string, texto: string }}
 */
export function armarMailUbicacion(p, sitio = SITIO) {
  const nombre = (p.nombre ?? "").trim().split(/\s+/)[0] || "";
  const lugar = String(p.lugar ?? "").trim();
  const maps = linkMaps(p.mapsUrl, lugar);
  const cuando = fechaLarga(p.fecha);
  const fechaCorta = cuando ? cuando.replace(/^el /, "").replace(/^./, (c) => c.toUpperCase()) : "";
  const flyer = flyerParaMail(p.flyer);
  const asunto = `Dónde es ${p.evento}`;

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
            <div style="font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#F25C26;">La ubicación</div>
            <h1 style="margin:8px 0 0 0;font-size:30px;line-height:1.1;font-weight:900;letter-spacing:.5px;text-transform:uppercase;color:#ffffff;">${escapar(p.evento)}</h1>${
              fechaCorta
                ? `
            <div style="margin-top:8px;font-size:15px;font-weight:700;color:#d6d6d6;">${escapar(fechaCorta)}</div>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td style="padding:18px 24px 6px 24px;">
            <p style="margin:0;font-size:15px;line-height:1.6;color:#d6d6d6;">
              ${nombre ? `¡Hola ${escapar(nombre)}! ` : ""}Como tenés entrada, te pasamos dónde es la fiesta.
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 24px 8px 24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:14px;overflow:hidden;">
              <tr>
                <td style="background-color:#F25C26;padding:12px 18px;font-size:13px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#141414;">Dónde es</td>
              </tr>
              <tr>
                <td style="padding:18px 18px 6px 18px;font-size:20px;font-weight:800;line-height:1.3;color:#141414;">${escapar(lugar)}</td>
              </tr>${
                p.indicaciones && String(p.indicaciones).trim()
                  ? `
              <tr>
                <td style="padding:6px 18px 4px 18px;font-size:14px;line-height:1.55;color:#3a3a3a;">${parrafos(p.indicaciones)}</td>
              </tr>`
                  : ""
              }${
                maps
                  ? `
              <tr>
                <td style="padding:10px 18px 20px 18px;">
                  <a href="${escapar(maps)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background-color:#141414;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;">Abrir en Google Maps</a>
                </td>
              </tr>`
                  : `
              <tr><td style="padding:0 0 14px 0;"></td></tr>`
              }
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 24px 26px 24px;">
            <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8a8a;">
              No compartas esta ubicación en redes. Si te mandamos entradas con QR, llevalas en el celular (mejor con captura, por si no hay señal).
            </p>
          </td>
        </tr>
        <tr>
          <td style="border-top:1px solid #2a2a2a;padding:18px 24px;text-align:center;">
            <p style="margin:0;font-size:11px;line-height:1.6;color:#6f6f6f;">
              Te escribimos porque tenés entrada para ${escapar(p.evento)} con este email.<br />
              <a href="https://www.instagram.com/odisea.uy/" style="color:#9a9a9a;text-decoration:underline;">@odisea.uy</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;

  const texto = [
    `${nombre ? `Hola ${nombre}. ` : ""}Como tenés entrada para ${p.evento}${cuando ? ` (${cuando})` : ""}, te pasamos dónde es.`,
    "",
    `Dónde: ${lugar}`,
    ...(p.indicaciones && String(p.indicaciones).trim() ? ["", String(p.indicaciones).trim()] : []),
    ...(maps ? ["", `Google Maps: ${maps}`] : []),
    "",
    "No compartas esta ubicación en redes.",
  ].join("\n");

  return { asunto, html, texto };
}

const emailValido = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e ?? "").trim());

/**
 * A quién mandarle, a partir de las ventas del evento: una persona por email
 * (sin mayúsculas), sólo pagos confirmados o invitaciones (`pending`/`sent`).
 *
 * Una persona "ya la recibió" si ALGUNA de sus ventas tiene el mail marcado
 * (desde `desde`, si se está reenviando). Al mandarle se marcan todas sus ventas:
 * si después vuelve a comprar, no recibe la ubicación de nuevo.
 *
 * @param {{ id: string, email: string, first_name?: string, status: string, ubicacion_mail_at?: string|null }[]} ventas
 * @param {{ desde?: string|null }} [op]
 * @returns {{ email: string, nombre: string, ids: string[], recibida: boolean }[]}
 */
export function destinatariosUbicacion(ventas, op = {}) {
  const desde = op.desde ? Date.parse(op.desde) : null;
  const porMail = new Map();
  for (const v of ventas) {
    if (v.status !== "pending" && v.status !== "sent") continue;
    if (!emailValido(v.email)) continue;
    const email = String(v.email).trim().toLowerCase();
    const g = porMail.get(email) ?? { email, nombre: "", ids: [], recibida: false };
    g.ids.push(v.id);
    if (!g.nombre && v.first_name) g.nombre = String(v.first_name);
    if (v.ubicacion_mail_at && (desde === null || Date.parse(v.ubicacion_mail_at) >= desde)) g.recibida = true;
    porMail.set(email, g);
  }
  return [...porMail.values()];
}
