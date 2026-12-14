// Arma las listas de contactos para importar en Resend (Audience → Import CSV),
// una por ciudad, desde la "Base de datos ODISEA.xlsx" (una hoja por lugar).
//
//   node mailing/armar-listas.mjs "C:/ruta/Base de datos ODISEA .xlsx"
//
// Deja en mailing/listas/ (fuera de git: son datos personales):
//   colonia.csv, paysandu.csv, nueva-helvecia.csv  → columnas email, first_name
//   descartados.csv                                 → los mails que no pasaron, y por qué
//
// Nueva Helvecia sale SIN los que ya están en Colonia: los dos reciben el mail
// de Navidad Colonia y así nadie lo recibe dos veces.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ExcelJS = require("exceljs");
const AQUI = dirname(fileURLToPath(import.meta.url));

const archivo = process.argv[2];
if (!archivo) {
  console.error('Uso: node mailing/armar-listas.mjs "ruta/a/Base de datos ODISEA .xlsx"');
  process.exit(1);
}

// hoja del Excel → archivo de salida
const LISTAS = [
  { hoja: "Colonia", salida: "colonia" },
  { hoja: "Paysandú", salida: "paysandu" },
  { hoja: "Nueva Helvecia", salida: "nueva-helvecia", sin: ["colonia"] },
];

const FORMATO = /^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
// Errores de tipeo frecuentes: se DESCARTAN (adivinar la dirección es mandarle a otro).
const DOMINIO_ROTO =
  /@(gmial|gamil|gnail|gmal|gmil|gmaill|hotmial|hotmai|hotmal|hormail|outlok|yahooo)\.|@(gmail|hotmail|outlook|yahoo)\.(con|cm|co|om|comm|cmo|vom|xom)$/;

const texto = (v) => {
  if (v == null) return "";
  if (typeof v === "object") return String(v.text ?? v.result ?? v.richText?.map((r) => r.text).join("") ?? "");
  return String(v);
};
const primerNombre = (completo) => {
  const p = completo.trim().split(/\s+/)[0] ?? "";
  return p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : "";
};
const csv = (filas) =>
  "\uFEFF" + filas.map((f) => f.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n");

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(archivo);

mkdirSync(join(AQUI, "listas"), { recursive: true });
const armadas = {};
const descartados = [["email", "hoja", "motivo"]];

for (const { hoja, salida, sin = [] } of LISTAS) {
  const ws = wb.getWorksheet(hoja);
  if (!ws) {
    console.error(`No encontré la hoja "${hoja}"`);
    process.exit(1);
  }
  const cab = ws.getRow(1).values.slice(1).map(texto);
  const cEmail = cab.indexOf("Email");
  const cNombre = cab.indexOf("Nombre Completo");
  const contactos = new Map();
  let yaEnOtra = 0;
  ws.eachRow((fila, n) => {
    if (n === 1) return;
    const v = fila.values.slice(1);
    const email = texto(v[cEmail]).trim().toLowerCase().replace(/\s+/g, "");
    if (!email) return;
    if (!FORMATO.test(email)) return void descartados.push([email, hoja, "formato inválido"]);
    if (DOMINIO_ROTO.test(email)) return void descartados.push([email, hoja, "dominio mal escrito"]);
    if (sin.some((otra) => armadas[otra]?.has(email))) return void yaEnOtra++;
    // Con varias compras, se queda el primer nombre que aparezca.
    if (!contactos.has(email)) contactos.set(email, primerNombre(texto(v[cNombre])));
  });
  armadas[salida] = contactos;
  writeFileSync(
    join(AQUI, "listas", `${salida}.csv`),
    csv([["email", "first_name"], ...[...contactos].map(([e, n]) => [e, n])])
  );
  console.log(
    `${salida}.csv: ${contactos.size} contactos` + (yaEnOtra ? ` (${yaEnOtra} filas salteadas por estar ya en ${sin.join(", ")})` : "")
  );
}

writeFileSync(join(AQUI, "listas", "descartados.csv"), csv(descartados));
console.log(`descartados.csv: ${descartados.length - 1} filas con mail inválido o mal escrito`);
