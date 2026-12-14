// Campañas de mail por Resend.
//
//   node mailing/enviar.mjs <campaña> --exportar
//       → mailing/dist/<campaña>.html, listo para pegar en Resend → Broadcasts.
//         La baja la pone Resend sola ({{{RESEND_UNSUBSCRIBE_URL}}}). ES LA FORMA RECOMENDADA.
//
//   node mailing/enviar.mjs <campaña> --test tu@mail.com
//       → manda UN mail de prueba por la API (pide RESEND_API_KEY y `npm i resend`).
//
//   node mailing/enviar.mjs <campaña> --lista mailing/listas/colonia.csv [--enviar]
//       → envío por la API de a 100 (sin --enviar es un simulacro que sólo cuenta).
//         Plan B si no se usan los Broadcasts: la baja es un mailto y hay que
//         anotar a mano las bajas en mailing/bajas.txt.
//
// "Faltan X días" se calcula con la fecha de HOY en Uruguay: exportar el
// mismo día que se manda.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));

// ─────────────────────────────── CONFIG ───────────────────────────────
const COMUN = {
  // El dominio ya está verificado en Resend (es el de los mails de registro).
  from: "ODÍSEA <hola@odiseaoficial.com>",
  replyTo: "odiseaoficialcolonia@gmail.com",
  MAIL_BAJA: "odiseaoficialcolonia@gmail.com",
  // public/mails/ del sitio: tiene que estar deployado antes de mandar.
  BASE_IMG: "https://www.odiseaoficial.com/mails",
};

// Para ver en el píxel / analytics que la visita vino del mail.
const utm = (campana) => `?utm_source=resend&utm_medium=email&utm_campaign=${campana}`;

const CAMPANAS = {
  "navidad-paysandu": {
    fechaEvento: "2026-12-24",
    asunto: "{{FALTAN}} {{DIAS}} {{DIAS_PALABRA}} para Navidad: ¿vos todavía no tenés tu entrada?",
    variables: {
      LOGO_URL: `${COMUN.BASE_IMG}/navidad-golf-logo-blanco.png`,
      BANNER_URL: `${COMUN.BASE_IMG}/navidad-golf-banner.jpg`,
      LINK_ENTRADAS: `https://www.odiseaoficial.com/evento/navidad-en-el-golf-paysandu${utm("navidad-paysandu")}`,
    },
  },
  "navidad-colonia": {
    fechaEvento: "2026-12-24",
    asunto: "{{FALTAN}} {{DIAS}} {{DIAS_PALABRA}} para Navidad: ¿vos todavía no tenés tu entrada?",
    variables: {
      LOGO_URL: `${COMUN.BASE_IMG}/odisea-blanco.png`,
      BANNER_URL: `${COMUN.BASE_IMG}/navidad-colonia-banner.jpg`,
      LINK_ENTRADAS: `https://www.odiseaoficial.com/evento/navidad-colonia${utm("navidad-colonia")}`,
    },
  },
};
const TAMANO_LOTE = 100; // máximo del endpoint batch de Resend
const PAUSA_MS = 600; // entre lotes
// ──────────────────────────────────────────────────────────────────────

const [campanaId, ...flags] = process.argv.slice(2);
const campana = CAMPANAS[campanaId];
if (!campana) {
  console.error(`Campaña desconocida. Opciones: ${Object.keys(CAMPANAS).join(", ")}`);
  process.exit(1);
}
const valor = (f) => (flags.includes(f) ? flags[flags.indexOf(f) + 1] : null);
const emailTest = valor("--test");
const lista = valor("--lista");
const exportar = flags.includes("--exportar");
const enviarDeVerdad = flags.includes("--enviar");

// Variables + cuenta regresiva
const vars = { ...campana.variables, MAIL_BAJA: COMUN.MAIL_BAJA };
if (campana.fechaEvento) {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Montevideo" });
  const dias = Math.round((Date.parse(`${campana.fechaEvento}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86400000);
  console.log(`Hoy (Uruguay): ${hoy} · evento: ${campana.fechaEvento} · faltan ${dias} día(s)`);
  if (dias < 1) {
    console.error("El evento es hoy o ya pasó: este mail dice 'Faltan X días' y no corresponde mandarlo.");
    process.exit(1);
  }
  vars.DIAS = String(dias);
  vars.DIAS_PALABRA = dias === 1 ? "día" : "días";
  vars.FALTAN = dias === 1 ? "Falta" : "Faltan";
}

function armar(linkBaja) {
  let h = readFileSync(join(AQUI, campanaId, "index.html"), "utf8");
  for (const [k, v] of Object.entries(vars)) h = h.replaceAll(`{{${k}}}`, v);
  const pendientes = (h.match(/\{\{[A-Z_]+\}\}/g) ?? []).filter((p) => p !== "{{LINK_BAJA}}");
  if (pendientes.length) {
    console.error(`Quedaron variables sin reemplazar: ${[...new Set(pendientes)].join(", ")}`);
    process.exit(1);
  }
  return h.replaceAll("{{LINK_BAJA}}", linkBaja);
}
const asunto = Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, v), campana.asunto);

if (exportar) {
  mkdirSync(join(AQUI, "dist"), { recursive: true });
  const destino = join(AQUI, "dist", `${campanaId}.html`);
  writeFileSync(destino, armar("{{{RESEND_UNSUBSCRIBE_URL}}}"));
  console.log(`Listo: ${destino}\nAsunto: ${asunto}`);
  process.exit(0);
}

// ── Envío por la API ──
const esEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
function leerContactos() {
  if (emailTest) return [emailTest];
  if (!lista) {
    console.error("Falta --lista <archivo.csv> (o --exportar para usar los Broadcasts).");
    process.exit(1);
  }
  const lineas = readFileSync(lista, "utf8").replace(/^﻿/, "").split(/\r?\n/);
  const col = Math.max(0, lineas[0].toLowerCase().split(",").map((c) => c.trim()).indexOf("email"));
  const unicos = new Set();
  for (const l of lineas.slice(1)) {
    const e = (l.split(",")[col] ?? "").trim().replace(/^"|"$/g, "").toLowerCase();
    if (esEmail(e)) unicos.add(e);
  }
  return [...unicos];
}
const archivoBajas = join(AQUI, "bajas.txt");
const bajas = existsSync(archivoBajas)
  ? new Set(readFileSync(archivoBajas, "utf8").split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter(Boolean))
  : new Set();
const contactos = leerContactos().filter((e) => !bajas.has(e));
const lotes = Array.from({ length: Math.ceil(contactos.length / TAMANO_LOTE) }, (_, i) =>
  contactos.slice(i * TAMANO_LOTE, (i + 1) * TAMANO_LOTE)
);
console.log(`Campaña: ${campanaId}\nAsunto: ${asunto}\nContactos (sin duplicados ni bajas): ${contactos.length} · lotes: ${lotes.length}`);

if (!emailTest && !enviarDeVerdad) {
  console.log("\nSimulacro: no se envió nada. Para enviar de verdad, agregá --enviar");
  process.exit(0);
}
if (!process.env.RESEND_API_KEY) {
  console.error("Falta la variable RESEND_API_KEY.");
  process.exit(1);
}
const { Resend } = await import("resend");
const resend = new Resend(process.env.RESEND_API_KEY);
const html = armar(`mailto:${COMUN.MAIL_BAJA}?subject=BAJA`);
const fallidos = [];
let enviados = 0;
for (const [i, lote] of lotes.entries()) {
  const { data, error } = await resend.batch.send(
    lote.map((email) => ({
      from: COMUN.from,
      to: [email],
      replyTo: COMUN.replyTo,
      subject: emailTest ? `[PRUEBA] ${asunto}` : asunto,
      html,
      headers: { "List-Unsubscribe": `<mailto:${COMUN.MAIL_BAJA}?subject=BAJA>` },
    }))
  );
  if (error) {
    console.error(`Lote ${i + 1}/${lotes.length} falló:`, error.message ?? error);
    fallidos.push(...lote);
  } else {
    enviados += data?.data?.length ?? lote.length;
    console.log(`Lote ${i + 1}/${lotes.length} OK (${enviados} enviados)`);
  }
  if (i < lotes.length - 1) await new Promise((r) => setTimeout(r, PAUSA_MS));
}
console.log(`\nListo. Enviados: ${enviados}. Fallidos: ${fallidos.length}`);
if (fallidos.length) {
  const f = join(AQUI, `fallidos-${campanaId}.txt`);
  writeFileSync(f, fallidos.join("\n"));
  console.log(`Los que fallaron quedaron en ${f}.`);
}
