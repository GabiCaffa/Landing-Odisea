// Prueba del lector de la lista de invitados (src/lib/invitaciones.ts).
// Uso:
//   npx esbuild src/lib/invitaciones.ts --bundle --format=esm --platform=node --outfile=scripts/invitaciones.bundle.mjs
//   node scripts/probar-invitaciones.mjs
import { parsearInvitados, totalQr } from "./invitaciones.bundle.mjs";

let fallas = 0;
const check = (nombre, ok, extra = "") => {
  console.log(`${ok ? "ok  " : "FALLA"} ${nombre}${ok ? "" : `  ${extra}`}`);
  if (!ok) fallas++;
};

const r = parsearInvitados(
  [
    "juan@gmail.com",
    "  Ana@Hotmail.com, ana lópez  ",
    "Pedro Gómez <pedro.gomez@adinet.com.uy> 3",
    "maria@gmail.com\tMaría de la Paz\t2",
    "sin mail acá",
    "",
    "JUAN@gmail.com, otro",
    "dj@sello.com x4 DJ Invitado",
    "mucho@gmail.com 99",
    "McDonald Ronald, ronald@gmail.com",
  ].join("\n"),
  1,
);
const por = Object.fromEntries(r.invitados.map((i) => [i.email, i]));

check("lee 7 invitados", r.invitados.length === 7, JSON.stringify(r.invitados.map((i) => i.email)));
check("sólo mail: nombre vacío, cantidad 1", por["juan@gmail.com"]?.nombre === "" && por["juan@gmail.com"]?.cantidad === 1);
check("mail en minúsculas", !!por["ana@hotmail.com"]);
check("nombre con mayúscula", por["ana@hotmail.com"]?.nombre === "Ana" && por["ana@hotmail.com"]?.apellido === "López");
check("formato Nombre <mail> N", por["pedro.gomez@adinet.com.uy"]?.nombre === "Pedro" && por["pedro.gomez@adinet.com.uy"]?.cantidad === 3);
check("columnas de Excel", por["maria@gmail.com"]?.nombre === "María" && por["maria@gmail.com"]?.apellido === "de la Paz" && por["maria@gmail.com"]?.cantidad === 2);
check("renglón sin mail queda aparte", r.sinMail.length === 1 && r.sinMail[0] === "sin mail acá");
check("mail repetido: queda el primero", r.repetidos[0] === "juan@gmail.com" && por["juan@gmail.com"]?.nombre === "");
check("x4 es la cantidad", por["dj@sello.com"]?.cantidad === 4 && por["dj@sello.com"]?.nombre === "DJ");
check("99 no es cantidad (máx. 20): queda la de por defecto", por["mucho@gmail.com"]?.cantidad === 1);
check("respeta mayúsculas que ya venían", por["ronald@gmail.com"]?.nombre === "McDonald");
check("total de QR", totalQr(r.invitados) === 1 + 1 + 3 + 2 + 4 + 1 + 1, String(totalQr(r.invitados)));

const dos = parsearInvitados("a@b.com\nc@d.com 3", 2);
check("cantidad por defecto", dos.invitados[0].cantidad === 2 && dos.invitados[1].cantidad === 3);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
