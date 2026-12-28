/**
 * Mail del beneficio para los que ya compraron (v68): plantilla y armado.
 *
 * Lo usan los dos lados, como `_campana.js`: la función `api/beneficio.js`, que
 * manda, y el panel, que muestra la vista previa con el MISMO armado.
 *
 * Variables:
 *
 *   {{nombre}}      primer nombre
 *   {{evento}}      el evento con descuento ("AÑO NUEVO COLONIA")
 *   {{fecha}}       su fecha ("31/12/2026")
 *   {{link}}        la página del evento con SU código (?beneficio=…): el descuento
 *                   se aplica solo si compra con el mismo mail
 *   {{descuento}}   el porcentaje de hoy ("30%"); si hoy no hay, el del próximo tramo
 *   {{descuentos}}  todos los tramos que quedan, uno por renglón
 *                   ("30% OFF hasta el lunes 28/12 a las 23:59")
 *   {{baja}}        link para no recibir más mails (si falta, se agrega un pie)
 *
 * Es publicidad: lleva baja y `List-Unsubscribe`, como las campañas (v54).
 */
import { SITIO, armarAsunto, rellenar } from "./_recupero.js";
import { conBaja, linkBaja, linkBajaUnClick } from "./_campana.js";

export { SITIO };

export const VARIABLES_BENEFICIO = ["nombre", "evento", "fecha", "link", "descuento", "descuentos", "baja"];

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const escapar = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** "el lunes 28/12 a las 23:59" en hora de Uruguay. */
export function momento(iso) {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "";
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Montevideo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(t));
  const v = (k) => p.find((x) => x.type === k)?.value ?? "";
  const dia = DIAS[new Date(Date.UTC(+v("year"), +v("month") - 1, +v("day"))).getUTCDay()];
  return `el ${dia} ${v("day")}/${v("month")} a las ${v("hour") === "24" ? "00" : v("hour")}:${v("minute")}`;
}

/** Los tramos que todavía no terminaron, en orden. */
export function tramosQueQuedan(tramos, ahora = Date.now()) {
  return (tramos ?? [])
    .filter((t) => Date.parse(t.hasta) > ahora && Number(t.porcentaje) > 0)
    .sort((a, b) => Date.parse(a.desde) - Date.parse(b.desde));
}

/** ["30% OFF hasta el lunes 28/12 a las 23:59", "20% OFF hasta el martes 29/12 a las 23:59"] */
export function renglonesTramos(tramos, ahora = Date.now()) {
  return tramosQueQuedan(tramos, ahora).map((t) => {
    const empezo = Date.parse(t.desde) <= ahora;
    const pct = `${Number(t.porcentaje)}% OFF`;
    if (empezo) return `${pct} hasta ${momento(t.hasta)}`;
    // Un día entero se dice como un día: "20% OFF el martes 29/12".
    const [d1, h1] = momento(t.desde).split(" a las ");
    const [d2, h2] = momento(t.hasta).split(" a las ");
    if (d1 === d2) return h1 === "00:00" && h2 === "23:59" ? `${pct} ${d1}` : `${pct} ${d1} de ${h1} a ${h2}`;
    return `${pct} desde ${momento(t.desde)} hasta ${momento(t.hasta)}`;
  });
}

/** "30%" (hoy) o el del próximo tramo. Vacío si ya no queda ninguno. */
export function descuentoDeHoy(tramos, ahora = Date.now()) {
  const q = tramosQueQuedan(tramos, ahora);
  const hoy = q.find((t) => Date.parse(t.desde) <= ahora) ?? q[0];
  return hoy ? `${Number(hoy.porcentaje)}%` : "";
}

const fechaCorta = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

export const linkBeneficio = (slug, codigo, sitio = SITIO) =>
  slug ? `${sitio}/evento/${encodeURIComponent(slug)}?beneficio=${encodeURIComponent(codigo ?? "")}` : `${sitio}/#eventos`;

const filasHtml = (renglones) =>
  renglones
    .map(
      (r, i) =>
        `<tr><td style="padding:${i ? 8 : 0}px 0 0 0;font-size:17px;line-height:1.4;font-weight:800;color:${i ? "#e8e4de" : "#ff6b3d"};">${escapar(r)}</td></tr>`
    )
    .join("");

/**
 * Un mail listo para Resend.
 * @param {{ asunto: string, html: string, from?: string, replyTo?: string }} plantilla
 * @param {{ email: string, nombre?: string, codigo: string, firma: string }} d
 * @param {{ evento: string, fecha: string, slug: string|null, tramos: {desde:string,hasta:string,porcentaje:number}[] }} b
 */
export function armarMailBeneficio({ asunto, html, from, replyTo }, d, b, sitio = SITIO, ahora = Date.now()) {
  const renglones = renglonesTramos(b.tramos, ahora);
  const valores = {
    nombre: String(d.nombre ?? "").trim().split(/\s+/)[0] || "",
    evento: String(b.evento ?? "").trim(),
    fecha: fechaCorta(b.fecha),
    link: linkBeneficio(b.slug, d.codigo, sitio),
    descuento: descuentoDeHoy(b.tramos, ahora),
    descuentos: renglones.join(" · "),
    baja: linkBaja(d.email, d.firma, sitio),
  };
  // {{descuentos}} en el HTML va como renglones de una tabla (el resto, escapado).
  const cuerpo = conBaja(html).replace(/\{\{\s*descuentos\s*\}\}/gi, `<table role="presentation" cellpadding="0" cellspacing="0" align="center">${filasHtml(renglones)}</table>`);
  return {
    ...(from ? { from } : {}),
    to: [d.email],
    subject: armarAsunto(asunto, valores),
    html: rellenar(cuerpo, valores, true),
    headers: {
      "List-Unsubscribe": `<${linkBajaUnClick(d.email, d.firma, sitio)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    ...(replyTo ? { reply_to: replyTo } : {}),
  };
}

export const ASUNTO_BENEFICIO = "{{nombre}}, por haber venido tenés {{descuento}} OFF para {{evento}}";

export const HTML_BENEFICIO = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0b0b0b;margin:0;padding:28px 0;font-family:Helvetica,Arial,sans-serif;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#141414;border-radius:18px;overflow:hidden;">
        <tr>
          <td style="padding:26px 24px 18px 24px;text-align:center;">
            <img src="https://www.odiseaoficial.com/email-logo-white-ancho.png" alt="ODISEA" width="140" height="43" style="width:140px;height:43px;display:inline-block;border:0;" />
          </td>
        </tr>
        <tr>
          <td style="padding:8px 28px 0 28px;text-align:center;">
            <p style="margin:0 0 6px 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#9a948c;">Sólo para los que vinieron a Navidad</p>
            <h1 style="margin:0 0 14px 0;font-size:28px;line-height:1.15;color:#f4efe8;font-weight:900;text-transform:uppercase;">
              ¡{{nombre}}, tenés {{descuento}} OFF para {{evento}}!
            </h1>
            <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#c9c3ba;">
              Como compraste para Navidad, te guardamos un descuento para recibir el año con nosotros el {{fecha}}. Cuanto antes compres, más ahorrás:
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:0 28px 6px 28px;" align="center">
            {{descuentos}}
          </td>
        </tr>
        <tr>
          <td style="padding:22px 28px 10px 28px;" align="center">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td style="border-radius:10px;background-color:#ff6b3d;">
                  <a href="{{link}}" style="display:inline-block;padding:16px 40px;font-size:15px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#141414;text-decoration:none;border-radius:10px;">
                    Comprar con mi descuento
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:6px 28px 26px 28px;text-align:center;">
            <p style="margin:0;font-size:12px;line-height:1.6;color:#8a847c;">
              El descuento se aplica solo en la web, entrando por este botón y comprando con este mismo mail. Es personal: no sirve con otro mail.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background-color:#101010;border-top:1px solid #222;padding:16px 28px;text-align:center;">
            <p style="margin:0;font-size:11px;line-height:1.6;color:#77716a;">
              Te escribimos porque compraste entradas en odiseaoficial.com.
              <a href="{{baja}}" style="color:#77716a;text-decoration:underline;">No quiero recibir más mails</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
