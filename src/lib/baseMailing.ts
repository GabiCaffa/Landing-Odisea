import { supabase } from "@/lib/supabase";
import { juntarBase, type ContactoBase, type ResumenImportacion } from "@/lib/mailContactos";

/**
 * La base de compradores para el mailing (v56), del lado del panel: leer la
 * planilla, subirla de a tandas y contar cuántos hay por lugar.
 *
 * `exceljs` se baja recién al elegir el archivo (pesa ~270 KB gzip y va en su
 * propio chunk, igual que en Historia y en el Excel de ventas).
 */

const faltaV56 = (msg: string) =>
  /mail_contactos|importar_mail_contactos|lugares_mail_contactos|schema cache|does not exist/i.test(msg)
    ? "Falta correr la migración v56 en Supabase."
    : msg;

/**
 * Lee la planilla: una hoja por lugar, con las columnas "Email" y "Nombre
 * Completo" (o "Nombre") en la primera fila. Las hojas sin columna de email se
 * saltean. El nombre de la hoja es el lugar.
 */
export async function leerPlanillaBase(archivo: File): Promise<ResumenImportacion & { hojasSinEmail: string[] }> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await archivo.arrayBuffer());
  const hojas: Array<{ lugar: string; filas: Array<{ nombre: string; email: unknown }> }> = [];
  const hojasSinEmail: string[] = [];
  wb.eachSheet((ws) => {
    const enc: Record<string, number> = {};
    ws.getRow(1).eachCell((c, i) => {
      enc[String(c.text ?? "").trim().toLowerCase()] = i;
    });
    const colEmail = enc["email"] ?? enc["mail"] ?? enc["e-mail"] ?? enc["correo"];
    const colNombre = enc["nombre completo"] ?? enc["nombre"];
    if (!colEmail) {
      hojasSinEmail.push(ws.name);
      return;
    }
    const filas: Array<{ nombre: string; email: unknown }> = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      filas.push({ nombre: colNombre ? row.getCell(colNombre).text : "", email: row.getCell(colEmail).text });
    });
    hojas.push({ lugar: ws.name.trim(), filas });
  });
  return { ...juntarBase(hojas), hojasSinEmail };
}

const POR_TANDA = 1000;

/** Sube los contactos de a tandas. Volver a subir la misma planilla no cambia nada. */
export async function importarContactos(contactos: ContactoBase[], alAvanzar: (hechos: number) => void): Promise<number> {
  let hechos = 0;
  for (let i = 0; i < contactos.length; i += POR_TANDA) {
    const tanda = contactos.slice(i, i + POR_TANDA);
    const { error } = await supabase.rpc("importar_mail_contactos", { p_filas: tanda });
    if (error) throw new Error(`${faltaV56(error.message)} Se subieron ${hechos} de ${contactos.length}.`);
    hechos += tanda.length;
    alAvanzar(hechos);
  }
  return hechos;
}

export interface LugarBase {
  lugar: string;
  contactos: number;
}

/** Cuántos contactos hay por lugar, sin los dados de baja. */
export async function fetchLugaresBase(): Promise<LugarBase[]> {
  const { data, error } = await supabase.rpc("lugares_mail_contactos");
  if (error) throw new Error(faltaV56(error.message));
  return (data ?? []) as LugarBase[];
}

/** Total de contactos de la base (con los dados de baja). */
export async function contarBase(): Promise<number> {
  const { count, error } = await supabase.from("mail_contactos").select("email", { count: "exact", head: true });
  if (error) throw new Error(faltaV56(error.message));
  return count ?? 0;
}
