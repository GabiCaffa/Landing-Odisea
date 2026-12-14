import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FileUp, RotateCcw, Save, Send, TestTube2 } from "lucide-react";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { useConfirm } from "@/components/ConfirmDialog";
import { useAuth } from "@/contexts/AuthContext";
import {
  armarAsunto,
  conBaja,
  faltanPara,
  hoyUruguay,
  rellenar,
  VARIABLES_CAMPANA,
  VARIABLES_CARRITO,
  VARIABLES_EVENTO,
} from "../../../api/_campana.js";
import { valoresDe } from "../../../api/_recupero.js";
import {
  contarAudiencia,
  crearCampana,
  enviarCampana,
  enviarPruebaCampana,
  guardarPlantillaCampana,
  leerPlantillaCampana,
  PLANTILLA_CAMPANA_POR_DEFECTO,
  PLANTILLA_CARRITO_POR_DEFECTO,
  PLANTILLAS_LISTAS,
  cargarPlantillaLista,
  ROTULO_AUDIENCIA,
  type Audiencia,
  type PlantillaCampana,
  type TipoAudiencia,
} from "@/lib/campanas";
import type { LugarBase } from "@/lib/baseMailing";
import { fueraDeVenta } from "@/lib/eventoEstado";

/**
 * Armar y mandar una campaña de mail (v54).
 *
 * Tres pasos en una pantalla: **a quién** (con cuántos le llega, contado por la
 * base y sin los dados de baja), **qué** (asunto + HTML, que se puede cargar de
 * un .html o elegir de las plantillas listas) y **mandar**, después de una
 * prueba al propio email.
 *
 * v56: "a quién" suma la **base de compradores por ciudad**, y toda campaña que
 * no sea de carritos puede **promocionar un evento**: cada mail lleva su nombre,
 * fecha, link y la cuenta regresiva.
 *
 * Al tocar "Mandar" se crea la campaña y recién ahí se manda, de a partes, con
 * el avance a la vista. Si se corta, la campaña queda en la lista como
 * "incompleta" y se sigue desde ahí sin repetirle a nadie.
 */
const CampanaModal = ({
  onClose,
  onCambio,
  lugares,
}: {
  onClose: () => void;
  onCambio: () => void;
  lugares: LugarBase[];
}) => {
  const confirm = useConfirm();
  const { events, currentUser } = useAuth();
  const [audiencia, setAudiencia] = useState<Audiencia>({ tipo: "registrados", eventos: [] });
  const [conteo, setConteo] = useState<{ destinatarios: number; bajas: number } | null>(null);
  const [errorConteo, setErrorConteo] = useState<string | null>(null);
  const [plantilla, setPlantilla] = useState<PlantillaCampana | null>(null);
  const [guardada, setGuardada] = useState<PlantillaCampana | null>(null);
  const [verHtml, setVerHtml] = useState(false);
  const [trabajando, setTrabajando] = useState<null | "prueba" | "envio" | "guardar">(null);
  const [avance, setAvance] = useState<number | null>(null);
  const [cargandoLista, setCargandoLista] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    leerPlantillaCampana().then((p) => {
      setPlantilla(p);
      setGuardada(p);
    });
  }, []);

  // Cuántos le llegan: lo cuenta la base cada vez que cambia la audiencia.
  useEffect(() => {
    let vigente = true;
    setConteo(null);
    setErrorConteo(null);
    contarAudiencia(audiencia)
      .then((c) => vigente && setConteo(c))
      .catch((e: Error) => vigente && setErrorConteo(e.message));
    return () => {
      vigente = false;
    };
  }, [audiencia]);

  // Eventos para elegir compradores: los más recientes primero.
  const eventos = useMemo(() => [...events].sort((a, b) => (a.date < b.date ? 1 : -1)), [events]);

  // Para promocionar: los que todavía no pasaron y siguen en pie, el más cercano primero.
  const proximos = useMemo(() => {
    const hoy = hoyUruguay();
    return [...events].filter((e) => e.date >= hoy && !fueraDeVenta(e.status)).sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [events]);

  const esCarrito = audiencia.tipo === "carritos";
  const promocionado = !esCarrito && audiencia.promociona ? events.find((e) => e.id === audiencia.promociona) : undefined;
  const deFabrica = esCarrito ? PLANTILLA_CARRITO_POR_DEFECTO : PLANTILLA_CAMPANA_POR_DEFECTO;

  // Vista previa: en carritos, con los datos de un evento elegido (o el próximo);
  // si no, con el evento que se promociona.
  const valores = useMemo(() => {
    const ev = esCarrito ? events.find((e) => e.id === audiencia.eventos[0]) ?? proximos[0] : promocionado;
    return {
      faltan: faltanPara(ev?.date ?? ""),
      ...valoresDe({
        nombre: currentUser?.firstName ?? "Juan",
        evento: ev?.name ?? "",
        fecha: ev?.date ?? "",
        slug: ev?.slug ?? null,
        pedido: esCarrito ? "K7Q2XM" : "",
      }),
      baja: "https://www.odiseaoficial.com/baja",
    };
  }, [currentUser, esCarrito, events, audiencia.eventos, proximos, promocionado]);
  const cambiada =
    plantilla && guardada && (plantilla.asunto !== guardada.asunto || plantilla.html !== guardada.html);
  const n = conteo?.destinatarios ?? 0;

  const cambiarTipo = (tipo: TipoAudiencia) => {
    setAudiencia((a) => ({ ...a, tipo, ...(tipo === "carritos" ? { promociona: null } : {}) }));
    // Si todavía está la plantilla de fábrica, se cambia por la que corresponde:
    // un carrito necesita el mail de "seguí con tu compra", no el de novedades.
    setPlantilla((p) => {
      const nueva = tipo === "carritos" ? PLANTILLA_CARRITO_POR_DEFECTO : PLANTILLA_CAMPANA_POR_DEFECTO;
      const vieja = tipo === "carritos" ? PLANTILLA_CAMPANA_POR_DEFECTO : PLANTILLA_CARRITO_POR_DEFECTO;
      return p && p.asunto === vieja.asunto && p.html === vieja.html ? nueva : p;
    });
  };
  const alternarEvento = (id: string) =>
    setAudiencia((a) => ({
      ...a,
      eventos: a.eventos.includes(id) ? a.eventos.filter((e) => e !== id) : [...a.eventos, id],
    }));

  const alternarLugar = (l: string) =>
    setAudiencia((a) => {
      const ls = a.lugares ?? [];
      return { ...a, lugares: ls.includes(l) ? ls.filter((x) => x !== l) : [...ls, l] };
    });

  /** Una de las plantillas listas (public/mails/plantillas). Si dice de qué evento es, lo elige. */
  const elegirLista = async (id: string) => {
    const lista = PLANTILLAS_LISTAS.find((p) => p.id === id);
    if (!lista) return;
    setCargandoLista(true);
    try {
      setPlantilla(await cargarPlantillaLista(lista));
      setVerHtml(false);
      const ev = lista.eventoSlug ? events.find((e) => e.slug === lista.eventoSlug) : undefined;
      if (ev && !esCarrito) setAudiencia((a) => ({ ...a, promociona: ev.id }));
      toast.success(`Plantilla "${lista.nombre}" cargada${ev && !esCarrito ? ` para ${ev.name}` : ""}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setCargandoLista(false);
    }
  };

  // Variables de evento sin evento: el link iría a la home y la cuenta regresiva quedaría vacía.
  const usaEvento = plantilla ? /\{\{\s*(evento|fecha|faltan)\s*\}\}/i.test(plantilla.asunto + plantilla.html) : false;
  const faltaEvento = !esCarrito && usaEvento && !promocionado;

  const cargarArchivo = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.html?$/i.test(f.name) && f.type !== "text/html") {
      toast.error("Elegí un archivo .html");
      return;
    }
    const texto = await f.text();
    setPlantilla((p) => ({ asunto: p?.asunto ?? deFabrica.asunto, html: texto }));
    setVerHtml(false);
    toast.success(`Se cargó ${f.name}. Revisá la vista previa.`);
  };

  const guardar = async () => {
    if (!plantilla) return;
    setTrabajando("guardar");
    const r = await guardarPlantillaCampana(plantilla);
    setTrabajando(null);
    if (!r.ok) return toast.error(`No se pudo guardar: ${r.error}`);
    setGuardada(plantilla);
    toast.success("Plantilla guardada");
  };

  const probar = async () => {
    if (!plantilla) return;
    setTrabajando("prueba");
    try {
      const para = await enviarPruebaCampana(plantilla, promocionado?.id ?? null);
      toast.success(`Prueba enviada a ${para}. Revisá también la carpeta de spam.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setTrabajando(null);
    }
  };

  const enviar = async () => {
    if (!plantilla || n === 0) return;
    const ok = await confirm({
      title: `Mandar a ${n} persona${n === 1 ? "" : "s"}`,
      description: `"${armarAsunto(plantilla.asunto, valores)}" a ${ROTULO_AUDIENCIA[audiencia.tipo].toLowerCase()}${
        audiencia.tipo === "base"
          ? ` (${audiencia.lugares?.length ? audiencia.lugares.join(", ") : "todas las ciudades"})`
          : audiencia.tipo !== "registrados" && audiencia.eventos.length
            ? ` (${audiencia.eventos.length} evento${audiencia.eventos.length === 1 ? "" : "s"})`
            : ""
      }${promocionado ? `, promocionando ${promocionado.name}` : ""}. No se puede deshacer. ¿Ya te mandaste una prueba?`,
      confirmText: `Mandar a ${n}`,
    });
    if (!ok) return;
    setTrabajando("envio");
    setAvance(0);
    try {
      const id = await crearCampana({ ...plantilla, audiencia });
      onCambio();
      const r = await enviarCampana(id, setAvance);
      if (r.error) {
        toast.error(`${r.error} Salieron ${r.total}. Podés seguir desde la lista de campañas.`);
      } else {
        toast.success(`Campaña enviada a ${r.total} persona${r.total === 1 ? "" : "s"}`);
        onClose();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setTrabajando(null);
      setAvance(null);
      onCambio();
    }
  };

  return (
    <ModalAdmin
      titulo="Nueva campaña de mail"
      subtitulo={conteo ? `Le llega a ${n} persona${n === 1 ? "" : "s"}` : "Contando destinatarios…"}
      onClose={() => trabajando !== "envio" && onClose()}
      ancho="3xl"
      pie={
        <div className="flex w-full flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={probar}
            disabled={!plantilla || trabajando !== null}
            className="btn-techno-outline inline-flex items-center gap-2 px-4 disabled:opacity-50"
          >
            <TestTube2 className="h-4 w-4" /> {trabajando === "prueba" ? "Mandando…" : "Mandarme una prueba"}
          </button>
          <button
            type="button"
            onClick={enviar}
            disabled={!plantilla || n === 0 || trabajando !== null || faltaEvento}
            className="btn-celeste ml-auto inline-flex items-center gap-2 px-5 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {trabajando === "envio" ? `Mandando… ${avance ?? 0} de ${n}` : `Mandar a ${n}`}
          </button>
        </div>
      }
    >
      {!plantilla ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Cargando la plantilla…</p>
      ) : (
        <div className="space-y-5">
          {/* A quién */}
          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-bold uppercase tracking-wider">A quién</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(ROTULO_AUDIENCIA) as TipoAudiencia[]).map((t) => (
                <label
                  key={t}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${
                    audiencia.tipo === t ? "border-celeste bg-celeste/10 font-semibold" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="audiencia"
                    checked={audiencia.tipo === t}
                    onChange={() => cambiarTipo(t)}
                    className="accent-celeste"
                  />
                  {ROTULO_AUDIENCIA[t]}
                </label>
              ))}
            </div>

            {audiencia.tipo === "base" && (
              <div className="rounded-lg border border-border p-3">
                {lugares.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Todavía no hay base cargada: importala con "Importar planilla" en la pestaña Mails.
                  </p>
                ) : (
                  <>
                    <p className="mb-2 text-xs text-muted-foreground">
                      Los que compraron en estas ciudades (de la planilla importada). Sin tildar ninguna = toda la base.
                      Alguien que está en dos ciudades recibe un solo mail.
                    </p>
                    <div className="grid gap-1 sm:grid-cols-2">
                      {lugares.map((l) => (
                        <label key={l.lugar} className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={audiencia.lugares?.includes(l.lugar) ?? false}
                            onChange={() => alternarLugar(l.lugar)}
                            className="h-4 w-4 accent-celeste"
                          />
                          <span>
                            {l.lugar} <span className="text-muted-foreground">· {l.contactos.toLocaleString("es-UY")}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {audiencia.tipo !== "registrados" && audiencia.tipo !== "base" && (
              <div className="rounded-lg border border-border p-3">
                <p className="mb-2 text-xs text-muted-foreground">
                  {esCarrito ? (
                    <>
                      Los pedidos que pasaste a <b>Carritos abandonados</b> en Entregas, de{" "}
                      {audiencia.eventos.length ? "estos eventos" : "cualquier evento"}. A cada uno le llega con los
                      datos de su pedido. Se saltea a quien ya compró para ese evento.
                    </>
                  ) : (
                    <>
                      {audiencia.tipo === "compradores" ? "Compradores" : "Los compradores sumados"} de{" "}
                      {audiencia.eventos.length ? "estos eventos" : "cualquier evento"} (sólo ventas con el pago
                      confirmado).
                    </>
                  )}{" "}
                  Sin tildar ninguno = todos los eventos.
                </p>
                <div className="grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">
                  {eventos.map((e) => (
                    <label key={e.id} className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={audiencia.eventos.includes(e.id)}
                        onChange={() => alternarEvento(e.id)}
                        className="h-4 w-4 accent-celeste"
                      />
                      <span className="truncate">
                        {e.name} <span className="text-muted-foreground">· {e.date.split("-").reverse().join("/")}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {esCarrito && (
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={audiencia.incluirAvisados ?? false}
                  onChange={(e) => setAudiencia((a) => ({ ...a, incluirAvisados: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 accent-celeste"
                />
                <span>
                  Incluir a los que <b>ya recibieron</b> un mail de recupero
                  <span className="block text-xs text-muted-foreground">
                    Sin tildar se saltean: el mismo mail dos veces se siente como spam.
                  </span>
                </span>
              </label>
            )}

            <p className="text-sm">
              {errorConteo ? (
                <span className="text-destructive">{errorConteo}</span>
              ) : conteo ? (
                <>
                  Le llega a <b>{conteo.destinatarios}</b> persona{conteo.destinatarios === 1 ? "" : "s"} (un mail por
                  email).{" "}
                  {conteo.bajas > 0 && (
                    <span className="text-muted-foreground">
                      {conteo.bajas} dado{conteo.bajas === 1 ? "" : "s"} de baja no lo recibe{conteo.bajas === 1 ? "" : "n"}.
                    </span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">Contando…</span>
              )}
            </p>
          </fieldset>

          {/* Qué evento se promociona */}
          {!esCarrito && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wider">Evento que se promociona</span>
              <select
                value={audiencia.promociona ?? ""}
                onChange={(e) => setAudiencia((a) => ({ ...a, promociona: e.target.value || null }))}
                className="input-techno"
              >
                <option value="">Ninguno (mail de novedades)</option>
                {proximos.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {e.date.split("-").reverse().join("/")}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-muted-foreground">
                {promocionado ? (
                  <>
                    Cada mail lleva {"{{evento}}"}, {"{{fecha}}"}, {"{{link}}"} (su página) y {"{{faltan}}"}: hoy diría
                    "<b>{faltanPara(promocionado.date) || "ya pasó"}</b>", y se cuenta de nuevo el día que sale.
                  </>
                ) : (
                  "Elegí la fecha de la ciudad a la que le mandás: el link del mail lleva a su página."
                )}
              </span>
            </label>
          )}

          {/* Asunto */}
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wider">Asunto</span>
            <input
              value={plantilla.asunto}
              onChange={(e) => setPlantilla({ ...plantilla, asunto: e.target.value })}
              className="input-techno"
              maxLength={200}
            />
            <span className="mt-1 block text-xs text-muted-foreground">
              Así se ve: <b>{armarAsunto(plantilla.asunto, valores)}</b>
            </span>
          </label>

          {/* Contenido */}
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="mr-auto text-xs font-bold uppercase tracking-wider">Contenido</span>
              <select
                value=""
                onChange={(e) => void elegirLista(e.target.value)}
                disabled={cargandoLista}
                aria-label="Usar una plantilla lista"
                className="min-h-9 rounded-md border border-border bg-background px-2 text-xs font-semibold"
              >
                <option value="">{cargandoLista ? "Cargando…" : "Plantillas listas…"}</option>
                {PLANTILLAS_LISTAS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
              <input
                ref={archivo}
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                onChange={(e) => {
                  void cargarArchivo(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => archivo.current?.click()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary"
              >
                <FileUp className="h-3.5 w-3.5" /> Cargar .html
              </button>
              <button
                type="button"
                onClick={() => setVerHtml((v) => !v)}
                className="inline-flex min-h-9 items-center rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary"
              >
                {verHtml ? "Ver vista previa" : "Editar HTML"}
              </button>
              <button
                type="button"
                onClick={() => setPlantilla(deFabrica)}
                title="Volver a la plantilla de fábrica"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary"
              >
                <RotateCcw className="h-3.5 w-3.5" /> De fábrica
              </button>
              <button
                type="button"
                onClick={guardar}
                disabled={!cambiada || trabajando !== null}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" /> {cambiada ? "Guardar plantilla" : "Guardada"}
              </button>
            </div>

            {verHtml ? (
              <textarea
                value={plantilla.html}
                onChange={(e) => setPlantilla({ ...plantilla, html: e.target.value })}
                spellCheck={false}
                className="input-techno h-[420px] font-mono text-xs leading-relaxed"
              />
            ) : (
              // `sandbox` sin permisos: el HTML cargado no corre scripts ni toca el panel.
              <iframe
                title="Vista previa del mail"
                sandbox=""
                srcDoc={rellenar(conBaja(plantilla.html), valores, true)}
                className="h-[420px] w-full rounded-md border border-border bg-white"
              />
            )}
            <p className="mt-1.5 text-xs text-muted-foreground">
              Variables: {(esCarrito
                ? [...VARIABLES_CAMPANA, ...VARIABLES_CARRITO]
                : promocionado
                  ? [...VARIABLES_CAMPANA, ...VARIABLES_EVENTO]
                  : VARIABLES_CAMPANA)
                .map((v) => `{{${v}}}`)
                .join(" · ")}
              . {"{{baja}}"} es el link para no recibir más: si el HTML no lo tiene, se agrega solo al pie.{" "}
              {esCarrito
                ? "{{link}} lleva a la página del evento de su pedido."
                : promocionado
                  ? "{{link}} lleva a la página del evento que se promociona."
                  : "Los links a fechas se escriben en el HTML."}
            </p>
            {faltaEvento && (
              <p className="mt-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                Esta plantilla habla de un evento ({"{{evento}}"}, {"{{fecha}}"} o {"{{faltan}}"}): elegí arriba qué
                evento se promociona.
              </p>
            )}
          </div>
        </div>
      )}
    </ModalAdmin>
  );
};

export default CampanaModal;
