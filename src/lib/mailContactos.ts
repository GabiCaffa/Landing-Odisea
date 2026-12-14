/**
 * La base de compradores para el mailing (v56), sin base ni React: se prueba
 * sola con `scripts/probar-mail-contactos.mjs`.
 *
 * La base es la planilla "Base de datos ODISEA" (una hoja por lugar: Colonia,
 * Paysandú, Nueva Helvecia…, columnas "Nombre Completo" y "Email", una fila por
 * compra). Cada email queda UNA vez, con los lugares donde compró.
 *
 * **Los dominios mal escritos se corrigen** (pedido del autor): `gamil.com`,
 * `gmail.con`, `hotmial.com`… Sólo los de los proveedores grandes, donde el
 * error es inconfundible: un dominio raro puede ser real (el de una empresa o
 * una facultad) y "arreglarlo" sería mandarle el mail a otra persona.
 */

const FORMATO = /^[a-z0-9._%+'~-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/** Nombre mal escrito del proveedor → el bueno. */
const PROVEEDORES: Array<[RegExp, string]> = [
  [/^(gmail|gamil|gmial|gnail|gmal|gmil|gmaill|gmali|gmai|gmaio|gmaul|gimail|gemail|gmsil|gmeil|gmaiil|gmailcom|gmail-com)$/, "gmail"],
  [/^(hotmail|hotmial|hotmai|hotmal|hormail|hotmil|hotamil|hotmaill|hotmaul|homail|hptmail|hotmali|jotmail)$/, "hotmail"],
  [/^(outlook|outlok|outllok|outloo|otlook|outook)$/, "outlook"],
  [/^(yahoo|yahooo|yaho|yhoo|yahho)$/, "yahoo"],
  [/^(icloud|iclod|icoud|icluod)$/, "icloud"],
  [/^(live|livee)$/, "live"],
];

/** El final que corresponde a cada proveedor (gmail no tiene ".com.uy"). */
const TERMINACION: Record<string, RegExp> = {
  gmail: /^(com[0-9]*|con|cm|co|om|comm|cmo|vom|xom|coom|com\.uy|com\.ar|c|cpm|ocm|comn|col|como|cim|clm)?$/,
  hotmail: /^(com[0-9]*|con|cm|co|om|comm|cmo|vom|xom|coom|c|cpm|ocm|clm|cim)?$/,
  outlook: /^(com|con|cm|co|om|comm|cmo|c|cpm)?$/,
  yahoo: /^(com|con|cm|co|om|comm|cmo|c|cpm)?$/,
  icloud: /^(com|con|cm|co|om|comm|cmo|c|cpm)?$/,
  live: /^(com|con|cm|co|om|comm|cmo|c|cpm)?$/,
};

/** `email: null` = no se puede usar (y `motivo` dice por qué). */
export interface ResultadoEmail {
  email: string | null;
  corregido: boolean;
  original: string;
  motivo?: string;
}

/** Limpia, corrige los dominios de los proveedores grandes y valida. */
export function corregirEmail(crudo: unknown): ResultadoEmail | null {
  const original = String(crudo ?? "").trim();
  if (!original) return null;
  let e = original
    .toLowerCase()
    .replace(/^mailto:/, "")
    .replace(/\s+/g, "")
    .replace(/[,;]+$/, "")
    .replace(/\.+$/, "")
    .replace(/@+/g, "@")
    .replace(/^@+/, "");
  // Sin "@": "juangmail.com" o "juan.gmail.com" → "juan@gmail.com". Sólo con
  // los proveedores grandes, donde no hay duda de dónde iba.
  if (!e.includes("@")) {
    const sinArroba = /^(.+?)\.?(gmail|hotmail|outlook|yahoo|icloud)\.com$/.exec(e);
    if (sinArroba) e = `${sinArroba[1]}@${sinArroba[2]}.com`;
  }
  // Tildes: ningún proveedor las acepta en la dirección ("maría@" es "maria@").
  e = e.normalize("NFD").replace(/\p{M}/gu, "");
  const partes = e.split("@");
  if (partes.length !== 2 || !partes[0] || !partes[1]) {
    return { email: null, corregido: false, motivo: "no es un email", original };
  }
  const [local, dominio] = partes;
  // gmail.com, gmail.con, gmail, gamil.com, gmail.com.uy…
  const m = /^([a-z-]+?)(?:\.(.*))?$/.exec(dominio);
  if (m) {
    const [, nombre, resto = ""] = m;
    const proveedor = PROVEEDORES.find(([re]) => re.test(nombre))?.[1];
    if (proveedor && TERMINACION[proveedor].test(resto)) e = `${local}@${proveedor}.com`;
  }
  if (!FORMATO.test(e)) return { email: null, corregido: false, motivo: "formato inválido", original };
  return { email: e, corregido: e !== original.toLowerCase(), original };
}

export interface ContactoBase {
  email: string;
  nombre: string;
  lugares: string[];
  compras: number;
}

export interface ResumenImportacion {
  contactos: ContactoBase[];
  porLugar: Array<{ lugar: string; filas: number; contactos: number }>;
  corregidos: Array<{ original: string; email: string }>;
  descartados: Array<{ original: string; motivo: string; lugar: string }>;
}

const primerNombreLindo = (completo: string) => {
  const p = completo.trim().split(/\s+/)[0] ?? "";
  return p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : "";
};

/**
 * Junta las filas de todas las hojas: un contacto por email, con sus lugares y
 * cuántas compras tiene. `hojas` es [nombre de la hoja (= lugar), filas].
 */
export function juntarBase(
  hojas: Array<{ lugar: string; filas: Array<{ nombre: string; email: unknown }> }>
): ResumenImportacion {
  const porEmail = new Map<string, ContactoBase>();
  const corregidos = new Map<string, string>();
  const descartados: ResumenImportacion["descartados"] = [];
  const porLugar: ResumenImportacion["porLugar"] = [];

  for (const { lugar, filas } of hojas) {
    const deEste = new Set<string>();
    let conEmail = 0;
    for (const f of filas) {
      const r = corregirEmail(f.email);
      if (!r) continue;
      conEmail++;
      if (r.email === null) {
        descartados.push({ original: r.original, motivo: r.motivo ?? "", lugar });
        continue;
      }
      if (r.corregido) corregidos.set(r.original.toLowerCase(), r.email);
      deEste.add(r.email);
      const c = porEmail.get(r.email);
      if (c) {
        c.compras++;
        if (!c.lugares.includes(lugar)) c.lugares.push(lugar);
        if (!c.nombre) c.nombre = primerNombreLindo(f.nombre);
      } else {
        porEmail.set(r.email, { email: r.email, nombre: primerNombreLindo(f.nombre), lugares: [lugar], compras: 1 });
      }
    }
    porLugar.push({ lugar, filas: conEmail, contactos: deEste.size });
  }

  return {
    contactos: [...porEmail.values()],
    porLugar,
    corregidos: [...corregidos].map(([original, email]) => ({ original, email })),
    descartados,
  };
}
