import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileSpreadsheet, Upload } from "lucide-react";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { importarContactos, leerPlanillaBase, type LugarBase } from "@/lib/baseMailing";

type Leida = Awaited<ReturnType<typeof leerPlanillaBase>>;

/**
 * La base de compradores para el mailing (v56), dentro de la pestaña Mails:
 * cuántos contactos hay por ciudad y el botón para importar la planilla.
 *
 * Importar muestra antes qué se va a subir: cuántos por lugar, **qué mails se
 * corrigieron** (gamil.com → gmail.com) y cuáles se descartaron. Nada se sube
 * hasta confirmar.
 */
const BaseContactos = ({
  lugares,
  total,
  error,
  onCambio,
}: {
  lugares: LugarBase[] | null;
  total: number | null;
  error: string | null;
  onCambio: () => void;
}) => {
  const archivo = useRef<HTMLInputElement>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [leida, setLeida] = useState<Leida | null>(null);
  const [subiendo, setSubiendo] = useState<number | null>(null);
  const [verDescartados, setVerDescartados] = useState(false);

  const elegir = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) return toast.error("Elegí la planilla en .xlsx");
    setLeyendo(true);
    try {
      const r = await leerPlanillaBase(f);
      if (r.contactos.length === 0) toast.error("No se encontró ningún mail. ¿Las hojas tienen la columna Email?");
      else setLeida(r);
    } catch (e) {
      toast.error(`No se pudo leer la planilla: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLeyendo(false);
    }
  };

  const subir = async () => {
    if (!leida) return;
    setSubiendo(0);
    try {
      const n = await importarContactos(leida.contactos, setSubiendo);
      toast.success(`Base actualizada: ${n.toLocaleString("es-UY")} contactos`);
      setLeida(null);
      onCambio();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSubiendo(null);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <FileSpreadsheet className="h-4 w-4" />
        <h3 className="flex-1 text-xs font-bold uppercase tracking-wider">
          Base de compradores{total ? ` (${total.toLocaleString("es-UY")})` : ""}
        </h3>
        <input
          ref={archivo}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            void elegir(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => archivo.current?.click()}
          disabled={leyendo}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50"
        >
          <Upload className="h-4 w-4" /> {leyendo ? "Leyendo…" : "Importar planilla"}
        </button>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : !lugares ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : lugares.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          Todavía no hay base cargada. Importá la planilla "Base de datos ODISEA" (una hoja por lugar, con las columnas
          Email y Nombre Completo) para mandarle mails a cada ciudad.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {lugares.map((l) => (
              <span key={l.lugar} className="rounded-full border border-border px-3 py-1 text-xs">
                <b>{l.lugar}</b> · {l.contactos.toLocaleString("es-UY")}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Para mandarles, "Nueva campaña" → "Base de compradores" y elegí las ciudades. Alguien que compró en dos
            ciudades está en las dos, pero recibe un solo mail por campaña. Sin los dados de baja.
          </p>
        </>
      )}

      {leida && (
        <ModalAdmin
          titulo="Importar la base"
          subtitulo={`${leida.contactos.length.toLocaleString("es-UY")} contactos sin repetir`}
          onClose={() => subiendo === null && setLeida(null)}
          pie={
            <div className="flex w-full items-center gap-2">
              <button
                onClick={() => setLeida(null)}
                disabled={subiendo !== null}
                className="btn-techno-outline px-4 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button onClick={subir} disabled={subiendo !== null} className="btn-celeste ml-auto px-5 disabled:opacity-50">
                {subiendo !== null
                  ? `Subiendo… ${subiendo.toLocaleString("es-UY")} de ${leida.contactos.length.toLocaleString("es-UY")}`
                  : `Subir ${leida.contactos.length.toLocaleString("es-UY")} contactos`}
              </button>
            </div>
          }
        >
          <div className="space-y-5 text-sm">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider">Por lugar</p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {leida.porLugar.map((l) => (
                  <li key={l.lugar} className="flex justify-between gap-2 rounded-md bg-secondary/60 px-3 py-1.5">
                    <span>{l.lugar}</span>
                    <b>{l.contactos.toLocaleString("es-UY")}</b>
                  </li>
                ))}
              </ul>
              {leida.hojasSinEmail.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Sin columna Email, se saltearon: {leida.hojasSinEmail.join(", ")}.
                </p>
              )}
            </div>

            {leida.corregidos.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-wider">
                  Mails corregidos ({leida.corregidos.length})
                </p>
                <p className="mb-2 text-xs text-muted-foreground">
                  Dominios mal escritos de Gmail, Hotmail, Outlook, Yahoo e iCloud, tildes y "@" que faltaban. Los demás
                  dominios no se tocan: pueden ser reales.
                </p>
                <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border text-xs">
                  {leida.corregidos.map((c) => (
                    <li key={c.original} className="flex flex-wrap gap-x-2 px-3 py-1.5">
                      <span className="text-muted-foreground line-through">{c.original}</span>
                      <span>→ {c.email}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {leida.descartados.length > 0 && (
              <div>
                <p className="text-xs">
                  <b>{leida.descartados.length}</b> filas no tienen un mail que se pueda usar (un nombre o un código en
                  la columna Email) y no se suben.{" "}
                  <button onClick={() => setVerDescartados((v) => !v)} className="font-semibold underline">
                    {verDescartados ? "Ocultar" : "Ver"}
                  </button>
                </p>
                {verDescartados && (
                  <ul className="mt-2 max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border text-xs">
                    {leida.descartados.map((d, i) => (
                      <li key={i} className="flex gap-2 px-3 py-1.5">
                        <span className="min-w-0 flex-1 truncate">{d.original}</span>
                        <span className="text-muted-foreground">{d.lugar}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Si un mail ya estaba en la base, se le suman los lugares nuevos. Subir la misma planilla dos veces no
              cambia nada.
            </p>
          </div>
        </ModalAdmin>
      )}
    </section>
  );
};

export default BaseContactos;
