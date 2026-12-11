import { decodificarEmail } from "./_campana.js";

/**
 * /api/baja?e=<email en base64url>&t=<firma>  (v54)
 *
 * El link de la cabecera `List-Unsubscribe` de las campañas.
 *
 * - **POST** (el botón "Anular suscripción" de Gmail/Yahoo, RFC 8058): da de
 *   baja en el acto y contesta 200.
 * - **GET** (alguien que abre el link a mano): NO da de baja, redirige a la
 *   página `/baja`, que pide confirmar con un botón. Los antivirus de los
 *   correos abren los links de los mails solos: si el GET diera de baja, la
 *   gente se daría de baja sin enterarse.
 *
 * La firma la valida la base (`dar_de_baja()`), con la clave anónima del sitio.
 */
export default async function handler(req, res) {
  const url = new URL(req.url, "https://www.odiseaoficial.com");
  const e = url.searchParams.get("e") ?? "";
  const t = url.searchParams.get("t") ?? "";

  if (req.method === "GET") {
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 302;
    res.setHeader("Location", `/baja?e=${encodeURIComponent(e)}&t=${encodeURIComponent(t)}`);
    return res.end();
  }
  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end();
  }

  const supaUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supaKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const email = decodificarEmail(e);
  let ok = false;
  if (supaUrl && supaKey && email && t) {
    try {
      const r = await fetch(`${supaUrl}/rest/v1/rpc/dar_de_baja`, {
        method: "POST",
        headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_email: email, p_token: t }),
      });
      ok = r.ok && (await r.json()) === true;
    } catch {
      ok = false;
    }
  }
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = ok ? 200 : 400;
  return res.end(ok ? "Listo: no vas a recibir más mails de ODÍSEA." : "Link inválido.");
}
