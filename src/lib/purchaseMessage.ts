import { CountryCode } from "libphonenumber-js";
import { formatPhoneDisplay, normalizePhone } from "@/lib/validators";
import { DEFAULT_COUNTRY_CODE } from "@/lib/locations";
import { foldText } from "@/lib/utils";
import type { PaymentAccount } from "@/lib/paymentAccounts";
import { urlAbsolutaDePedido } from "@/lib/rutas";
import { Moneda, fmtSimple } from "@/lib/moneda";

/**
 * El mensaje de WhatsApp de una compra de entradas: cómo se ARMA y cómo se LEE.
 *
 * Las dos mitades viven juntas a propósito. El comprador manda este texto por
 * WhatsApp y el staff lo pega en el panel para cargar la entrega sin retipear
 * nada; si el armado cambiara en un archivo y el parser quedara en otro, el
 * importador se rompería en silencio (una carga que aparece vacía, sin error).
 * Las etiquetas son constantes compartidas por los dos lados.
 *
 * Al tocar el formato: cambiar `MSG` y revisar `parsePurchaseMessage` de una vez.
 */

export const MSG = {
  greeting: "Buenas! Soy",
  event: "Quiero comprar para",
  total: "TOTAL:",
  /**
   * **El sitio ya NO escribe esta línea; sólo la lee.** Es la única
   * asimetría entre el armado y la lectura, y es deliberada.
   *
   * El beneficio de cumpleaños no se autoaplica al comprar: se reclama
   * desde la sección Promociones, con la foto del documento, y queda
   * pendiente hasta que el staff lo apruebe (v16). El botón que había en
   * el modal de compra salteaba esa aprobación — al vendedor le llegaba un
   * mensaje afirmando un descuento que nadie había validado.
   *
   * El parser la conserva porque puede quedar algún mensaje viejo sin
   * mandar en el teléfono de alguien: si el staff lo pega, el dato se ve
   * en vez de perderse en silencio.
   */
  birthdayPromo: "PROMO CUMPLEAÑOS APLICADA",
  /**
   * Promo de entrada aplicada (2x1, 2da al 50%…, v21).
   *
   * **El subtotal de cada línea de entradas ya viene con el descuento**, así
   * que los ítems siguen sumando el TOTAL y el importador del panel no
   * necesita saber nada de promos para que la cuenta cierre. Esta línea existe
   * para que el vendedor sepa **por qué** ese total es más bajo que el precio
   * de lista — sin ella, un total distinto parece un error de tipeo del
   * cliente.
   *
   * Va una línea por promo aplicada: un carrito puede llevar General con 2x1 y
   * VIP sin promo, o dos tipos con promos distintas.
   */
  promo: "PROMO:",
  /**
   * Beneficio para los que ya compraron (v68): mismo formato que PROMO, una
   * línea por tipo de entrada ("BENEFICIO: Compradores Navidad 30% en General
   * (-$390)"). Como las promos, el subtotal de la línea ya viene descontado.
   */
  beneficio: "BENEFICIO:",
  /**
   * Número de pedido (v40). Lo genera el sitio al tocar "Enviar" y con él
   * queda registrado el pedido "por confirmar"; el panel lo busca por acá para
   * actualizar ESE pedido en vez de cargar otra venta.
   */
  order: "Pedido:",
  /**
   * Link a "Mi pedido" (v43). Va en el mensaje que manda el CLIENTE para que le
   * quede en su propio chat y pueda tocarlo después. El parser no lo necesita:
   * el número ya viene en la línea de "Pedido:".
   */
  tracking: "Seguí tu pedido:",
  dataHeader: "Mis datos:",
  fullName: "Nombre completo:",
  email: "Email:",
  phone: "Teléfono:",
  document: "Documento:",
  transferHeader: "Voy a realizar la transferencia a:",
  askAccount: "¿A qué cuenta hago la transferencia?",
  bank: "Banco:",
  accountType: "Tipo de cuenta:",
  accountNumber: "Nro de cuenta:",
  holderDocument: "Documento del titular:",
  receipt: "Comprobante:",
} as const;

// ─── Armado (lo usa TicketPurchaseModal) ────────────────────────────────────

export interface PurchaseMessageItem {
  name: string;
  qty: number;
  /** Precio unitario de lista. */
  price: number;
  /**
   * Lo que se cobra por esta línea, **ya con la promo descontada** (v21).
   *
   * Sin valor se usa `price × qty`, que es lo que pasaba antes de que
   * existieran las promos. Se pasa el subtotal en vez de dejar que el mensaje
   * lo calcule porque el descuento no es una regla del texto: lo resuelve
   * `ticketPromos.ts`, y el mensaje sólo lo transcribe. Así **los ítems
   * siempre suman el TOTAL**, que es de lo que depende el importador.
   */
  subtotal?: number;
}

/** Una promo aplicada, para nombrarla en el mensaje. */
export interface PurchaseMessagePromo {
  /** Lo que ve el cliente: "2x1", "2da al 50%". */
  label: string;
  /** Sobre qué tipo de entrada se aplicó. */
  ticketName: string;
  /** Cuánto descontó, en pesos. Positivo. */
  monto: number;
}

export interface PurchaseMessageInput {
  fullName: string;
  email: string;
  phoneE164: string;
  documentId?: string | null;
  eventName: string;
  /** Fecha ya formateada para leer ("12 de septiembre"). */
  eventDate: string;
  items: PurchaseMessageItem[];
  total: number;
  /** Promos de entrada aplicadas (v21). Vacío o ausente = ninguna. */
  promos?: PurchaseMessagePromo[];
  /** Beneficio para los que ya compraron (v68), por tipo de entrada. */
  beneficios?: PurchaseMessagePromo[];
  /** Cuenta de cobro del evento (v13). Sin cuenta, el mensaje la pide. */
  account?: PaymentAccount | null;
  /** Número del pedido registrado en la web (v40). Sin número no va la línea. */
  orderCode?: string | null;
  /**
   * Moneda del evento (v48). En pesos el mensaje queda EXACTAMENTE como antes
   * ("$1600"); en dólares cada monto va como "US$ 40". El lector acepta las dos.
   */
  currency?: Moneda;
}

export function buildPurchaseMessage(input: PurchaseMessageInput): string {
  const firstName = input.fullName.trim().split(/\s+/)[0] ?? "";
  const plata = (n: number) => fmtSimple(n, input.currency ?? "UYU");

  let msg = `${MSG.greeting} ${firstName}\n`;
  msg += `${MSG.event} ${input.eventName} (${input.eventDate}):\n`;
  for (const item of input.items) {
    // Ya viene con la promo descontada cuando hay; si no, es precio × cantidad.
    const subtotal = item.subtotal ?? item.price * item.qty;
    msg += `- ${item.qty} entrada${item.qty > 1 ? "s" : ""} ${item.name} (${plata(subtotal)})\n`;
  }
  // Las promos van DESPUÉS de los ítems y ANTES del total: explican por qué el
  // total es más bajo que el precio de lista. Sin esta línea, al vendedor le
  // llega un número que no le cierra y parece un error del cliente.
  for (const p of input.promos ?? []) {
    msg += `${MSG.promo} ${p.label} en ${p.ticketName} (-${plata(p.monto)})\n`;
  }
  for (const b of input.beneficios ?? []) {
    msg += `${MSG.beneficio} ${b.label} en ${b.ticketName} (-${plata(b.monto)})\n`;
  }
  msg += `\n${MSG.total} ${plata(input.total)}\n`;
  if (input.orderCode) {
    msg += `${MSG.order} #${input.orderCode}\n`;
    msg += `${MSG.tracking} ${urlAbsolutaDePedido(input.orderCode)}\n`;
  }
  // La promo de cumpleaños NO se escribe acá: no se reclama desde la compra.
  // Ver el comentario de MSG.birthdayPromo.
  msg += `\n${MSG.dataHeader}\n`;
  msg += `${MSG.fullName} ${input.fullName}\n`;
  msg += `${MSG.email} ${input.email}\n`;
  msg += `${MSG.phone} ${formatPhoneDisplay(input.phoneE164)}\n`;
  if (input.documentId) msg += `${MSG.document} ${input.documentId}\n`;

  const account = input.account;
  if (account) {
    msg += `\n${MSG.transferHeader}\n`;
    msg += `${account.holderName}\n`;
    msg += `${MSG.bank} ${account.bank}\n`;
    if (account.accountType) msg += `${MSG.accountType} ${account.accountType}\n`;
    msg += `${MSG.accountNumber} ${account.accountNumber}\n`;
    if (account.documentId) msg += `${MSG.holderDocument} ${account.documentId}\n`;
  } else {
    msg += `\n${MSG.askAccount}\n`;
  }
  msg += `${MSG.receipt} `;
  return msg;
}

// ─── Lectura (lo usa el panel: pegar el mensaje y cargar la entrega) ────────

export interface ParsedPurchaseItem {
  qty: number;
  name: string;
  /** Subtotal que venía en el mensaje, no el precio unitario. */
  amount: number;
}

export interface ParsedPromoLine {
  /** El nombre de la promo, tal como lo ve el cliente ("2x1"). */
  label: string;
  /** El tipo de entrada sobre el que se aplicó ("General"). */
  ticketName: string;
  /** Cuánto descontó, positivo. */
  amount: number;
}

export interface ParsedPurchase {
  eventName: string | null;
  /** Fecha tal como venía en el mensaje ("12 de septiembre"), sin interpretar. */
  eventDateLabel: string | null;
  fullName: string | null;
  email: string | null;
  phoneE164: string | null;
  /** El teléfono como estaba escrito, para mostrarlo si no se pudo normalizar. */
  phoneRaw: string | null;
  documentId: string | null;
  items: ParsedPurchaseItem[];
  /** Suma de las cantidades de todas las líneas. */
  quantity: number;
  /** El TOTAL declarado en el mensaje. */
  total: number | null;
  /** La suma de los subtotales de las líneas, para contrastar con el TOTAL. */
  itemsTotal: number | null;
  birthdayPromo: boolean;
  /**
   * Promos de entrada que venían nombradas en el mensaje (v21), tal cual el
   * texto: `["2x1 en General (-$700)"]`.
   *
   * **No hace falta para que la cuenta cierre**: el subtotal de cada línea ya
   * viene descontado, así que los ítems suman el TOTAL igual. Se lee para que
   * el staff vea en el resumen por qué se cobró menos, y queda en las notas de
   * la entrega.
   */
  promos: string[];
  /**
   * Las mismas promos, desarmadas (v24): cuál, sobre qué tipo y cuánto. Es lo
   * que deja al importador del panel poner la promo en la línea de la entrega
   * (`delivery_ticket_types.promo_id`), que es de donde sale el cupo vendido.
   * Una línea que no se puede desarmar queda en `promos` igual, y se carga a
   * mano.
   */
  promoLines: ParsedPromoLine[];
  /** Líneas "BENEFICIO:" (v68), tal cual, sin la etiqueta. */
  beneficios: string[];
  /** Desglose legible ("2 General · 1 VIP"), para el campo Notas. */
  itemsSummary: string;
  /** Número de pedido de la web (v40), sin el "#". null en los mensajes viejos. */
  orderCode: string | null;
  /**
   * Moneda en la que venían escritos los montos (v48): dólares si el TOTAL o
   * alguna línea dice "US$"; si no, pesos. El panel la compara con la del
   * evento y avisa si no coinciden.
   */
  currency: Moneda;
}

export interface ParsePurchaseResult {
  /** Reconoció lo mínimo para cargar una entrega. */
  usable: boolean;
  data: ParsedPurchase;
  /** Lo que hay que mirar antes de guardar (no bloquean). */
  warnings: string[];
}

/**
 * Sello que WhatsApp agrega a cada línea al copiar varios mensajes o exportar
 * el chat. Copiando un mensaje suelto no aparece, pero si el staff selecciona
 * varios sí, y sin limpiarlo no matchea nada. Hay dos órdenes:
 *
 * - fecha primero — el chat exportado y el teléfono: "[12/9/26, 21:03] Juan: "
 * - hora primero — **WhatsApp Web** al copiar varios: "[21:03, 12/9/2026] Juan: "
 *
 * El segundo es el que importa para pegar varias ventas juntas, que se hace
 * desde la compu.
 */
const FECHA = String.raw`\d{1,2}\/\d{1,2}\/\d{2,4}`;
const HORA = String.raw`\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?`;
const CHAT_STAMP = new RegExp(
  String.raw`^\s*[[(]?(?:${FECHA},?\s+${HORA}|${HORA},?\s+${FECHA})[\])]?\s*[-–]?\s*`,
  "i"
);

/**
 * Lo que puede ir delante de un monto (v48): "$", "US$", "U$S" o "USD". Se
 * aceptan las tres formas de escribir dólares porque el mensaje se puede
 * editar a mano antes de mandarlo.
 */
const SIGNO = String.raw`(?:US\$|U\$S|USD|\$)?`;
const EN_DOLARES = /US\$|U\$S|USD/i;
const ITEM_RE = new RegExp(
  String.raw`^-\s*(\d+)\s+entradas?\s+(.+?)\s*\(\s*${SIGNO}\s*([\d.,]+)\s*\)\s*$`,
  "i"
);
const EVENT_RE = /^quiero comprar para\s+(.+?)\s*\(([^)]*)\)\s*:?\s*$/i;
const TOTAL_RE = new RegExp(String.raw`^total:\s*${SIGNO}\s*([\d.,]+)\s*$`, "i");
const ORDER_RE = /^pedido:\s*#?\s*([a-z0-9]{6})\s*$/i;
/**
 * Lo que sigue a "PROMO:", tal como lo arma `buildPurchaseMessage`:
 * "2x1 en General (-$700)". El nombre de la promo es GOLOSO a propósito: si el
 * admin la llamó "Preventa en pareja", el " en " que separa es el último, y
 * los nombres de los tipos de entrada del catálogo no llevan " en ".
 */
const PROMO_LINE_RE = new RegExp(
  String.raw`^(.+)\s+en\s+(.+?)\s*\(\s*-\s*${SIGNO}\s*([\d.,]+)\s*\)\s*$`,
  "i"
);

/** Etiquetas conocidas: si una línea empieza con una, no es el nombre del que manda. */
const KNOWN_LABELS = Object.values(MSG).map(foldText);

/**
 * Saca el sello del chat y, si lo había, también el nombre del remitente
 * ("Juan: hola"). El nombre se quita sólo cuando lo que sigue no es una
 * etiqueta nuestra, para no comerse "Nombre completo: Juan Pérez".
 */
function stripChatStamp(line: string): string {
  const withoutStamp = line.replace(CHAT_STAMP, "");
  if (withoutStamp === line) return line;

  const colon = withoutStamp.indexOf(":");
  if (colon > 0 && colon <= 40) {
    const head = foldText(withoutStamp.slice(0, colon + 1));
    if (!KNOWN_LABELS.some((label) => head.startsWith(label))) {
      return withoutStamp.slice(colon + 1).trimStart();
    }
  }
  return withoutStamp;
}

/**
 * Plata escrita a mano: "$1.500", "1500", "1.234,50", "1500,50".
 * Si después del último separador quedan 3 dígitos es de miles ("1.500" = 1500,
 * que es como se escribe en Uruguay); con 1 o 2 dígitos es decimal.
 */
export function parseMoney(raw: string): number | null {
  const clean = raw.replace(/[^\d.,]/g, "");
  if (!clean) return null;

  const sep = Math.max(clean.lastIndexOf("."), clean.lastIndexOf(","));
  if (sep === -1) {
    const n = Number(clean);
    return Number.isFinite(n) ? n : null;
  }

  const decimals = clean.length - sep - 1;
  if (decimals === 3 || decimals === 0) {
    const n = Number(clean.replace(/[.,]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  const int = clean.slice(0, sep).replace(/[.,]/g, "");
  const n = Number(`${int || "0"}.${clean.slice(sep + 1)}`);
  return Number.isFinite(n) ? n : null;
}

/**
 * Separa un pegado con VARIOS mensajes de compra en uno por venta.
 *
 * En plena venta masiva los mensajes se acumulan: seleccionarlos todos en
 * WhatsApp Web, copiar y pegar una sola vez es mucho más rápido que de a uno.
 * Cada venta empieza donde aparece el saludo que arma el sitio
 * (`MSG.greeting`, "Buenas! Soy …") y llega hasta el saludo siguiente. Lo que
 * quede en el medio —una respuesta del staff, un "gracias!"— cae al final de
 * la venta anterior, después de `Comprobante:`, donde el parser ya no lee.
 *
 * Si el mismo mensaje se pegó dos veces (pasa al seleccionar de más) queda uno
 * solo. Sin ningún saludo devuelve el texto entero: puede ser un mensaje que el
 * cliente editó, y el parser igual saca lo que pueda.
 */
export function splitPurchaseMessages(text: string): string[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const greeting = foldText(MSG.greeting);
  const starts: number[] = [];
  lines.forEach((line, i) => {
    if (foldText(stripChatStamp(line).trim()).startsWith(greeting)) starts.push(i);
  });
  if (starts.length <= 1) return text.trim() ? [text] : [];

  const chunks = starts.map((start, k) =>
    lines.slice(start, starts[k + 1] ?? lines.length).join("\n").trim()
  );
  const seen = new Set<string>();
  return chunks.filter((chunk) => {
    // La clave ignora el sello: el mismo mensaje copiado dos veces es igual.
    const key = chunk
      .split("\n")
      .map((l) => foldText(stripChatStamp(l).trim()))
      .join("\n");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Busca el valor de una etiqueta al principio de una línea. */
function valueFor(lines: string[], label: string): string | null {
  // foldText conserva la longitud, así que el índice del original sirve.
  const want = foldText(label);
  for (const line of lines) {
    if (foldText(line).startsWith(want)) {
      const value = line.slice(label.length).trim();
      if (value) return value;
    }
  }
  return null;
}

export function parsePurchaseMessage(text: string): ParsePurchaseResult {
  const allLines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => stripChatStamp(line).trim());

  // Todo lo que sigue al bloque de la transferencia es de NUESTRA cuenta de
  // cobro, no del cliente. Si no se corta, "Documento del titular:" se puede
  // colar como documento del comprador.
  const cutMarkers = [MSG.transferHeader, MSG.askAccount, MSG.receipt].map(foldText);
  const cutAt = allLines.findIndex((line) => {
    const folded = foldText(line);
    return cutMarkers.some((marker) => folded.startsWith(marker));
  });
  const lines = cutAt === -1 ? allLines : allLines.slice(0, cutAt);

  const items: ParsedPurchaseItem[] = [];
  let eventName: string | null = null;
  let eventDateLabel: string | null = null;
  let total: number | null = null;
  let orderCode: string | null = null;
  let currency: Moneda = "UYU";

  for (const line of lines) {
    const order = ORDER_RE.exec(line);
    if (order) {
      orderCode = order[1].toUpperCase();
      continue;
    }
    const event = EVENT_RE.exec(line);
    if (event) {
      eventName = event[1].trim() || null;
      eventDateLabel = event[2].trim() || null;
      continue;
    }
    const item = ITEM_RE.exec(line);
    if (item) {
      const qty = parseInt(item[1], 10);
      const amount = parseMoney(item[3]);
      if (EN_DOLARES.test(line.slice(line.lastIndexOf("(")))) currency = "USD";
      if (Number.isFinite(qty) && qty > 0) {
        items.push({ qty, name: item[2].trim(), amount: amount ?? 0 });
      }
      continue;
    }
    const totalMatch = TOTAL_RE.exec(line);
    if (totalMatch) {
      total = parseMoney(totalMatch[1]);
      if (EN_DOLARES.test(line)) currency = "USD";
    }
  }

  const fullName = valueFor(lines, MSG.fullName);
  const rawEmail = valueFor(lines, MSG.email);
  const phoneRaw = valueFor(lines, MSG.phone);
  const documentId = valueFor(lines, MSG.document);

  const email = rawEmail?.toLowerCase() ?? null;
  const phoneE164 = phoneRaw
    ? normalizePhone(phoneRaw, DEFAULT_COUNTRY_CODE as CountryCode)
    : null;

  const quantity = items.reduce((acc, item) => acc + item.qty, 0);
  const itemsTotal = items.length > 0 ? items.reduce((acc, item) => acc + item.amount, 0) : null;
  const birthdayPromo = foldText(text).includes(foldText(MSG.birthdayPromo));

  // Promos de entrada (v21). Se busca sobre `lines` —ya cortadas antes del
  // bloque de la transferencia y sin el sello del chat— y no sobre el texto
  // crudo, para no levantar la palabra "promo" de una nota suelta del cliente.
  const wantPromo = foldText(MSG.promo);
  const promos = lines
    .filter((l) => foldText(l).startsWith(wantPromo))
    .map((l) => l.slice(MSG.promo.length).trim())
    .filter(Boolean);
  const wantBeneficio = foldText(MSG.beneficio);
  const beneficios = lines
    .filter((l) => foldText(l).startsWith(wantBeneficio))
    .map((l) => l.slice(MSG.beneficio.length).trim())
    .filter(Boolean);
  const promoLines: ParsedPromoLine[] = [];
  for (const p of promos) {
    const m = PROMO_LINE_RE.exec(p);
    if (!m) continue;
    promoLines.push({
      label: m[1].trim(),
      ticketName: m[2].trim(),
      amount: parseMoney(m[3]) ?? 0,
    });
  }

  const warnings: string[] = [];
  if (!fullName) warnings.push("No encontré el nombre completo.");
  if (!email) warnings.push("No encontré el email.");
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) warnings.push(`El email no parece válido: ${email}`);
  if (!phoneRaw) warnings.push("No encontré el teléfono.");
  else if (!phoneE164) warnings.push(`No pude interpretar el teléfono "${phoneRaw}": revisalo a mano.`);
  if (items.length === 0) warnings.push("No encontré las líneas de entradas, así que no sé la cantidad.");
  if (!eventName) warnings.push("No encontré el evento: elegilo a mano.");
  if (total === null && itemsTotal !== null) {
    warnings.push("No encontré el TOTAL: uso la suma de las entradas.");
  }
  if (total !== null && itemsTotal !== null && Math.abs(total - itemsTotal) > 0.01) {
    warnings.push(
      `El TOTAL del mensaje (${fmtSimple(total, currency)}) no coincide con la suma de las entradas (${fmtSimple(itemsTotal, currency)}). Puede estar editado a mano.`
    );
  }

  const itemsSummary = items.map((item) => `${item.qty} ${item.name}`).join(" · ");

  return {
    usable: !!(fullName && email && items.length > 0),
    data: {
      eventName,
      eventDateLabel,
      fullName,
      email,
      phoneE164,
      phoneRaw,
      documentId,
      items,
      quantity,
      total,
      itemsTotal,
      birthdayPromo,
      promos,
      promoLines,
      beneficios,
      itemsSummary,
      orderCode,
      currency,
    },
    warnings,
  };
}
