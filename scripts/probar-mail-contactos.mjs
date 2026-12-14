/**
 * Prueba del corrector de mails y del armado de la base (src/lib/mailContactos.ts, v56).
 *
 *   npx esbuild src/lib/mailContactos.ts --bundle --format=esm --platform=node \
 *     --outfile=scripts/mailContactos.bundle.mjs
 *   node scripts/probar-mail-contactos.mjs ["ruta a la Base de datos ODISEA.xlsx"]
 *   rm scripts/mailContactos.bundle.mjs
 *
 * Con la planilla, además muestra cuántos corrige y descarta (sin imprimir mails enteros).
 */
import { createRequire } from "node:module";
import { corregirEmail, juntarBase } from "./mailContactos.bundle.mjs";

let fallas = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "ok " : "MAL"}  ${n}${ok ? "" : `  →  ${JSON.stringify(d)}`}`);
  if (!ok) fallas++;
};
const ok = (crudo, esperado) => {
  const r = corregirEmail(crudo);
  check(`${crudo} → ${esperado}`, r?.email === esperado, r);
};

ok("juan@gmail.com", "juan@gmail.com");
ok("  Juan@Gmail.com ", "juan@gmail.com");
ok("juan@gamil.com", "juan@gmail.com");
ok("juan@gmial.com", "juan@gmail.com");
ok("juan@gmail.con", "juan@gmail.com");
ok("juan@gmail.co", "juan@gmail.com");
ok("juan@gmail", "juan@gmail.com");
ok("juan@gmail.com.uy", "juan@gmail.com");
ok("juan@gmailcom", "juan@gmail.com");
ok("juan@hotmial.com", "juan@hotmail.com");
ok("juan@hotmail.con", "juan@hotmail.com");
ok("juan@outlok.com", "juan@outlook.com");
ok("juan@gmail.com.", "juan@gmail.com");
ok("juan@@gmail.com", "juan@gmail.com");
ok("juan @gmail.com", "juan@gmail.com");
ok("juangmail.com", "juan@gmail.com");
ok("juan.perez.22.gmail.com", "juan.perez.22@gmail.com");
ok("@juan@gmail.com", "juan@gmail.com");
ok("juan@gmail.com9", "juan@gmail.com");
ok("maría.pérez@gmail.com", "maria.perez@gmail.com");
ok("ju~an@hotmail.com", "ju~an@hotmail.com");
// No se tocan: pueden ser reales.
ok("juan@hotmail.com.uy", "juan@hotmail.com.uy");
ok("juan@hotmail.es", "juan@hotmail.es");
ok("juan@adinet.com.uy", "juan@adinet.com.uy");
ok("juan@fing.edu.uy", "juan@fing.edu.uy");
ok("juan@yahoo.com.ar", "juan@yahoo.com.ar");
check("hotmail.com.uy no cuenta como corregido", corregirEmail("juan@hotmail.com.uy").corregido === false);
check("gamil cuenta como corregido", corregirEmail("juan@gamil.com").corregido === true);
check("un precio no es mail", corregirEmail("1500").email === null);
check("sin dominio no es mail", corregirEmail("juan@").email === null);
check("vacío = nada", corregirEmail("  ") === null);

const r = juntarBase([
  { lugar: "Colonia", filas: [{ nombre: "JUAN perez", email: "juan@gamil.com" }, { nombre: "Ana", email: "ana@gmail.com" }, { nombre: "x", email: "1500" }] },
  { lugar: "Paysandú", filas: [{ nombre: "Juan", email: "Juan@gmail.com" }] },
]);
check("un contacto por email", r.contactos.length === 2, r.contactos);
const juan = r.contactos.find((c) => c.email === "juan@gmail.com");
check("junta lugares", juan?.lugares.join() === "Colonia,Paysandú", juan);
check("cuenta compras", juan?.compras === 2, juan);
check("primer nombre lindo", juan?.nombre === "Juan", juan);
check("anota la corrección", r.corregidos.length === 1 && r.corregidos[0].email === "juan@gmail.com", r.corregidos);
check("anota el descartado", r.descartados.length === 1, r.descartados);
check("por lugar", r.porLugar.find((l) => l.lugar === "Colonia")?.contactos === 2, r.porLugar);

const ruta = process.argv[2];
if (ruta) {
  const ExcelJS = createRequire(import.meta.url)("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(ruta);
  const hojas = [];
  wb.eachSheet((ws) => {
    const enc = {};
    ws.getRow(1).eachCell((c, i) => (enc[String(c.text).trim().toLowerCase()] = i));
    const filas = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      filas.push({ nombre: row.getCell(enc["nombre completo"]).text, email: row.getCell(enc["email"]).text });
    });
    hojas.push({ lugar: ws.name.trim(), filas });
  });
  const b = juntarBase(hojas);
  console.log(`\nPlanilla: ${b.contactos.length} contactos, ${b.corregidos.length} corregidos, ${b.descartados.length} descartados`);
  for (const l of b.porLugar) console.log(`  ${l.lugar}: ${l.contactos}`);
  const dom = (e) => e.split("@")[1];
  const cuenta = (xs) => Object.entries(xs.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  console.log("Corregidos (dominio original → bueno):", cuenta(b.corregidos.map((c) => `${dom(c.original) ?? "?"} → ${dom(c.email)}`)).slice(0, 25));
  console.log("Descartados por motivo:", cuenta(b.descartados.map((d) => d.motivo)));
  console.log("Dominios descartados (con @):", cuenta(b.descartados.filter((d) => d.original.includes("@")).map((d) => d.original.split("@").pop().toLowerCase())).slice(0, 25));
}

console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
