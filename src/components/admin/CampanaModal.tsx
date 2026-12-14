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
  desgloseAudiencia,
  describirAudiencia,
  fetchDepartamentosRegistrados,
  enviarCampana,
  enviarPruebaCampana,
  guardarPlantillaCampana,
  leerPlantillaCampana,
  PLANTILLA_CAMPANA_POR_DEFECTO,
  PLANTILLA_CARRITO_POR_DEFECTO,
  PLANTILLAS_LISTAS,
  cargarPlantillaLista,
  ROTULO_FUENTE,
  type Audiencia,
  type DepartamentoRegistrados,
  type FuenteAudiencia,
  type PlantillaCampana,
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
 * v57: "a quién" deja **tildar varias listas** (la base por ciudad, los
 * registrados por departamento y los compradores de la web por evento). La base
 * las junta, saca los repetidos y muestra cuánto aporta cada una. Carritos
 * abandonados sigue yendo solo: cada mail lleva los datos de su pedido.
 *
 * Al tocar "Mandar" se crea la campaña y recién ahí se manda, de a partes, con
 * el avance a la vista. Si se corta, la campaña queda en la lista como
 * "incompleta" y se sigue desde ahí sin repetirle a nadie.
 */
const FUENTES: FuenteAudiencia[] = ["base", "registrados", "compradores"];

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
  const [audiencia, setAudiencia] = useState<Audiencia>({ tipo: "mixta", fuentes: [], eventos: [], lugares: [], deptos: [] });
  const [conteo, setConteo] = useState<{ destinatarios: number; bajas: number } | null>(null);
  const [desglose, setDesglose] = useState<Partial<Record<FuenteAudiencia, number>> | null>(null);
  const [deptos, setDeptos] = useState<DepartamentoRegistrados[] | null>(null);
  const [errorDeptos, setErrorDeptos] = useState<string | null>(null);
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

  useEffect(() => {
    fetchDepartamentosRegistrados()
      .then(setDeptos)
      .catch((e: Error) => setErrorDeptos(e.message));
  }, []);

  // Cuántos le llegan (y cuánto aporta cada lista): lo cuenta la base cada vez
  // que cambia la audiencia.
  useEffect(() => {
    let vigente = true;
    setConteo(null);
    setDesglose(null);
    setErrorConteo(null);
    const mixta = audiencia.tipo === "mixta";
    Promise.all([contarAudiencia(audiencia), mixta ? desgloseAudiencia(audiencia) : Promise.resolve(null)])
      .then(([c, d]) => {
        if (!vigente) return;
        setConteo(c);
        setDesglose(d);
      })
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

  /** Carritos va solo; cualquier otra cosa es la mezcla de listas. */
  const elegirCarritos = (carritos: boolean) => {
    if (carritos === esCarrito) return;
    setAudiencia((a) => ({ ...a, tipo: carritos ? "carritos" : "mixta", ...(carritos ? { promociona: null } : {}) }));
    // Si todavía está la plantilla de fábrica, se cambia por la que corresponde:
    // un carrito necesita el mail de "seguí con tu compra", no el de novedades.
    setPlantilla((p) => {
      const nueva = carritos ? PLANTILLA_CARRITO_POR_DEFECTO : PLANTILLA_CAMPANA_POR_DEFECTO;
      const vieja = carritos ? PLANTILLA_CAMPANA_POR_DEFECTO : PLANTILLA_CARRITO_POR_DEFECTO;
      return p && p.asunto === vieja.asunto && p.html === vieja.html ? nueva : p;
    });
  };
  const alternarFuente = (f: FuenteAudiencia) => {
    // Desde carritos, tocar una lista la MARCA (aunque hubiera quedado tildada de antes).
    const desdeCarritos = esCarrito;
    if (desdeCarritos) elegirCarritos(false);
    setAudiencia((a) => {
      const actuales = a.fuentes ?? [];
      const fuentes = actuales.includes(f)
        ? desdeCarritos
          ? actuales
          : actuales.filter((x) => x !== f)
        : [...actuales, f];
      return { ...a, tipo: "mixta", fuentes };
    });
  };
  const alternarDepto = (d: string) =>
    setAudiencia((a) => {
      const ds = a.deptos ?? [];
      return { ...a, deptos: ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d] };
    });
  const tiene = (f: FuenteAudiencia) => !esCarrito && (audiencia.fuentes ?? []).includes(f);
  const nombresEventos = (ids: string[]) =>
    ids.map((id) => events.find((e) => e.id === id)?.name ?? "evento borrado").join(", ");
  // Lo que suman las listas por separado menos lo que llega = los que estaban en más de una.
  const sumaListas = desglose ? Object.values(desglose).reduce((t, x) => t + (x ?? 0), 0) : 0;
  const repetidos = desglose && conteo ? Math.max(0, sumaListas - conteo.destinatarios) : 0;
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
      description: `"${armarAsunto(plantilla.asunto, valores)}" a: ${describirAudiencia(audiencia, nombresEventos)}${
        repetidos > 0 ? ` (${repetidos} repetidos, reciben uno solo)` : ""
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

  const listaEventos = (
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
  );

  const casillas = (items: { valor: string; rotulo: string; cantidad: number }[], marcados: string[], alternar: (v: string) => void) => (
    <div className="grid gap-1 sm:grid-cols-2">
      {items.map((i) => (
        <label key={i.valor} className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={marcados.includes(i.valor)}
            onChange={() => alternar(i.valor)}
            className="h-4 w-4 accent-celeste"
          />
          <span>
            {i.rotulo} <span className="text-muted-foreground">· {i.cantidad.toLocaleString("es-UY")}</span>
          </span>
        </label>
      ))}
    </div>
  );

  const filtroDe = (fuente: FuenteAudiencia) => {
    if (fuente === "base") {
      return lugares.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Todavía no hay base cargada: importala con "Importar planilla" en la pestaña Mails.
        </p>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">
            Los que compraron en estas ciudades (de la planilla importada). Sin tildar ninguna = toda la base.
          </p>
          {casillas(
            lugares.map((l) => ({ valor: l.lugar, rotulo: l.lugar, cantidad: l.contactos })),
            audiencia.lugares ?? [],
            alternarLugar,
          )}
        </>
      );
    }
    if (fuente === "registrados") {
      return (
        <>
          <p className="mb-2 text-xs text-muted-foreground">
            Los que tienen cuenta en la web, por el departamento de su perfil. Sin tildar ninguno = todo el país.
          </p>
          {errorDeptos ? (
            <p className="text-xs text-destructive">{errorDeptos}</p>
          ) : !deptos ? (
            <p className="text-xs text-muted-foreground">Cargando departamentos…</p>
          ) : (
            casillas(
              deptos.map((d) => ({ valor: d.departamento, rotulo: d.departamento || "Sin departamento", cantidad: d.cantidad })),
              audiencia.deptos ?? [],
              alternarDepto,
            )
          )}
        </>
      );
    }
    return (
      <>
        <p className="mb-2 text-xs text-muted-foreground">
          Los que compraron en la web estos eventos (sólo ventas con el pago confirmado). Sin tildar ninguno = todos
          los eventos.
        </p>
        {listaEventos}
      </>
    );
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
            <p className="text-xs text-muted-foreground">
              Tildá una o varias listas. Si alguien está en más de una, le llega <b>un solo mail</b>.
            </p>

            {FUENTES.map((fuente) => (
              <div
                key={fuente}
                className={`rounded-lg border ${tiene(fuente) ? "border-celeste bg-celeste/5" : "border-border"}`}
              >
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 px-3 text-sm">
                  <input
                    type="checkbox"
                    checked={tiene(fuente)}
                    onChange={() => alternarFuente(fuente)}
                    className="h-4 w-4 accent-celeste"
                  />
                  <span className={`flex-1 ${tiene(fuente) ? "font-semibold" : ""}`}>{ROTULO_FUENTE[fuente]}</span>
                  {tiene(fuente) && desglose && (
                    <span className="text-xs text-muted-foreground">
                      {(desglose[fuente] ?? 0).toLocaleString("es-UY")}
                    </span>
                  )}
                </label>
                {tiene(fuente) && <div className="border-t border-border px-3 pb-3 pt-2">{filtroDe(fuente)}</div>}
              </div>
            ))}

            <div className={`rounded-lg border ${esCarrito ? "border-celeste bg-celeste/5" : "border-border"}`}>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 px-3 text-sm">
                <input
                  type="checkbox"
                  checked={esCarrito}
                  onChange={(e) => elegirCarritos(e.target.checked)}
                  className="h-4 w-4 accent-celeste"
                />
                <span className={esCarrito ? "font-semibold" : ""}>
                  Carritos abandonados
                  <span className="block text-xs font-normal text-muted-foreground">
                    Va solo, sin las otras listas: cada mail lleva los datos de su pedido.
                  </span>
                </span>
              </label>
              {esCarrito && (
                <div className="space-y-3 border-t border-border px-3 pb-3 pt-2">
                  <p className="text-xs text-muted-foreground">
                    Los pedidos que pasaste a <b>Carritos abandonados</b> en Entregas, de{" "}
                    {audiencia.eventos.length ? "estos eventos" : "cualquier evento"}. Se saltea a quien ya compró para
                    ese evento. Sin tildar ninguno = todos los eventos.
                  </p>
                  {listaEventos}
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
                </div>
              )}
            </div>

            <p className="text-sm">
              {errorConteo ? (
                <span className="text-destructive">{errorConteo}</span>
              ) : !esCarrito && (audiencia.fuentes ?? []).length === 0 ? (
                <span className="text-muted-foreground">Tildá al menos una lista.</span>
              ) : conteo ? (
                <>
                  Le llega a <b>{conteo.destinatarios.toLocaleString("es-UY")}</b> persona
                  {conteo.destinatarios === 1 ? "" : "s"} (un mail por email).{" "}
                  {repetidos > 0 && (
                    <span className="text-muted-foreground">
                      Las listas suman {sumaListas.toLocaleString("es-UY")}: {repetidos.toLocaleString("es-UY")} están en
                      más de una y reciben uno solo.{" "}
                    </span>
                  )}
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
