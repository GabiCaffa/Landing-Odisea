import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BadgePercent, Copy, Loader2, Mail, Plus, RefreshCw, Trash2, Users } from "lucide-react";
import { useConfirm } from "@/components/ConfirmDialog";
import { formatEventDate, useAuth } from "@/contexts/AuthContext";
import { useComisionTicketera } from "@/contexts/ThemeContext";
import { supabase } from "@/lib/supabase";
import { foldText } from "@/lib/utils";
import {
  Beneficio,
  BeneficioInput,
  DestinatarioBeneficio,
  Tramo,
  armarLista,
  borrarBeneficio,
  contarUsos,
  fetchBeneficios,
  fetchDestinatarios,
  guardarBeneficio,
  linkBeneficio,
  precioConBeneficio,
} from "@/lib/beneficios";
import { ASUNTO_BENEFICIO, HTML_BENEFICIO, armarMailBeneficio, renglonesTramos } from "../../../api/_beneficio.js";

/**
 * Pestaña Beneficios (v68): un descuento por días sólo para los que ya
 * compraron ciertos eventos, con el mail que les manda a cada uno su link.
 * Mismo permiso que Entregas: la lista son los mails de los compradores.
 */

/** ISO → `datetime-local` en la hora de esta compu. */
const aInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const deInput = (v: string) => (v ? new Date(v).toISOString() : "");

/** Un día entero (00:00 a 23:59) a partir de hoy + `dias`. */
const diaEntero = (dias: number, porcentaje: number): Tramo => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const desde = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0);
  const hasta = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59);
  return { desde: (dias === 0 ? new Date() : desde).toISOString(), hasta: hasta.toISOString(), porcentaje };
};

const haceCuanto = (iso: string) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
};

const plantillaKey = (id: string) => `beneficio-mail:${id}`;

// ─── Formulario ─────────────────────────────────────────────────────────────

function FormBeneficio({
  inicial,
  onGuardar,
  onCancelar,
}: {
  inicial: BeneficioInput;
  onGuardar: (b: BeneficioInput) => Promise<void>;
  onCancelar?: () => void;
}) {
  const { events } = useAuth();
  const comision = useComisionTicketera();
  const [f, setF] = useState<BeneficioInput>(inicial);
  const [guardando, setGuardando] = useState(false);
  const set = <K extends keyof BeneficioInput>(k: K, v: BeneficioInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const setTramo = (i: number, t: Partial<Tramo>) =>
    set("tramos", f.tramos.map((x, j) => (j === i ? { ...x, ...t } : x)));

  const ordenados = useMemo(() => [...events].sort((a, b) => b.date.localeCompare(a.date)), [events]);
  const destino = events.find((e) => e.id === f.eventId);
  const ejemplo = destino?.price && destino.price > 0 ? destino.price : 1000;

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.nombre.trim()) return toast.error("Poné un nombre");
        if (!f.eventId) return toast.error("Elegí el evento con descuento");
        if (f.origenEventIds.length === 0) return toast.error("Elegí qué eventos dan derecho al descuento");
        for (const t of f.tramos) {
          if (!t.desde || !t.hasta || Date.parse(t.hasta) <= Date.parse(t.desde)) return toast.error("Cada día tiene que terminar después de empezar");
          if (!(t.porcentaje > 0 && t.porcentaje <= 90)) return toast.error("El porcentaje va de 1 a 90");
        }
        setGuardando(true);
        try {
          await onGuardar(f);
        } finally {
          setGuardando(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label-techno" htmlFor="b-nombre">Nombre (lo ve el comprador)</label>
          <input
            id="b-nombre"
            className="input-techno"
            value={f.nombre}
            maxLength={80}
            placeholder="Compradores de Navidad Colonia"
            onChange={(e) => set("nombre", e.target.value)}
          />
        </div>
        <div>
          <label className="label-techno" htmlFor="b-evento">Evento con descuento</label>
          <select id="b-evento" className="input-techno" value={f.eventId} onChange={(e) => set("eventId", e.target.value)}>
            <option value="">Elegí…</option>
            {ordenados.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name.trim()} · {formatEventDate(e.date)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="label-techno">Tienen el descuento los que compraron</span>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {ordenados.map((e) => (
              <label key={e.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={f.origenEventIds.includes(e.id)}
                  onChange={(ev) =>
                    set(
                      "origenEventIds",
                      ev.target.checked ? [...f.origenEventIds, e.id] : f.origenEventIds.filter((x) => x !== e.id)
                    )
                  }
                />
                <span className="truncate">
                  {e.name.trim()} · {formatEventDate(e.date)}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div>
        <span className="label-techno">Días y porcentajes (sobre el precio de ticketera)</span>
        <div className="space-y-2">
          {f.tramos.map((t, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr] items-end gap-2 border-b border-border pb-2 sm:grid-cols-[1fr_1fr_72px_44px] sm:border-0 sm:pb-0">
              <label className="text-[11px] text-muted-foreground">
                Desde
                <input type="datetime-local" className="input-techno" value={aInput(t.desde)} onChange={(e) => setTramo(i, { desde: deInput(e.target.value) })} />
              </label>
              <label className="text-[11px] text-muted-foreground">
                Hasta
                <input type="datetime-local" className="input-techno" value={aInput(t.hasta)} onChange={(e) => setTramo(i, { hasta: deInput(e.target.value) })} />
              </label>
              <label className="text-[11px] text-muted-foreground">
                %
                <input
                  type="number"
                  min={1}
                  max={90}
                  className="input-techno"
                  value={t.porcentaje || ""}
                  onChange={(e) => setTramo(i, { porcentaje: Number(e.target.value) })}
                />
              </label>
              <button
                type="button"
                aria-label="Quitar este día"
                className="flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-charrua"
                onClick={() => set("tramos", f.tramos.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-4 w-4" />
              </button>
              {t.porcentaje > 0 && (
                <p className="col-span-2 -mt-1 text-[11px] text-muted-foreground sm:col-span-4">
                  Una entrada de ${ejemplo} queda en ${precioConBeneficio(ejemplo, comision, t.porcentaje)}
                  {comision > 0 ? ` (${t.porcentaje}% menos que los $${Math.round(ejemplo * (1 + comision / 100))} de ticketera)` : ""}.
                </p>
              )}
            </div>
          ))}
          <button
            type="button"
            className="btn-techno-outline min-h-[40px] gap-1.5 px-4 text-xs"
            onClick={() => {
              const ultimo = f.tramos[f.tramos.length - 1];
              const desde = ultimo ? new Date(Date.parse(ultimo.hasta) + 60_000) : new Date();
              const hasta = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate(), 23, 59);
              set("tramos", [
                ...f.tramos,
                { desde: desde.toISOString(), hasta: hasta.toISOString(), porcentaje: Math.max(5, (ultimo?.porcentaje ?? 20) - 10) },
              ]);
            }}
          >
            <Plus className="h-4 w-4" /> Agregar un día
          </button>
          <p className="text-xs text-muted-foreground">
            Fuera de estos días se cobra el precio de siempre. Se puede cambiar cuando quieras: la página toma lo nuevo al
            momento (no hace falta mandar otro mail, salvo que cambie lo que dice).
          </p>
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={f.activo} onChange={(e) => set("activo", e.target.checked)} />
        Activo (apagado, los links no dan descuento)
      </label>

      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-techno min-h-[44px] px-5 text-xs" disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        {onCancelar && (
          <button type="button" className="btn-techno-outline min-h-[44px] px-5 text-xs" onClick={onCancelar}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

// ─── Envío ─────────────────────────────────────────────────────────────────

async function llamar(cuerpo: object): Promise<Record<string, unknown>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("La sesión venció: volvé a entrar al panel.");
  let r: Response;
  try {
    r = await fetch("/api/beneficio", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(cuerpo),
    });
  } catch {
    throw new Error("No hay conexión con el servidor.");
  }
  if (r.status === 404 && !(await r.clone().json().catch(() => null))) {
    throw new Error("El envío de mails sólo funciona en el sitio publicado en Vercel, no en local.");
  }
  const datos = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (r.status >= 300 || datos.error) {
    const e = new Error((datos.error as string) ?? `El servidor contestó ${r.status}`) as Error & { enviados?: number };
    e.enviados = Number(datos.enviados ?? 0);
    throw e;
  }
  return datos;
}

// ─── Pestaña ───────────────────────────────────────────────────────────────

export default function BeneficiosAdmin() {
  const { events } = useAuth();
  const confirmar = useConfirm();
  const [lista, setLista] = useState<Beneficio[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegidoId, setElegidoId] = useState<string | null>(null);
  const [modo, setModo] = useState<"ver" | "editar" | "nuevo">("ver");
  const [dest, setDest] = useState<DestinatarioBeneficio[] | null>(null);
  const [usos, setUsos] = useState<{ pedidos: number; confirmados: number } | null>(null);
  const [armando, setArmando] = useState(false);
  const [buscar, setBuscar] = useState("");
  const [tildados, setTildados] = useState<Set<string>>(new Set());
  const [asunto, setAsunto] = useState(ASUNTO_BENEFICIO);
  const [html, setHtml] = useState(HTML_BENEFICIO);
  const [enviando, setEnviando] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const xs = await fetchBeneficios();
      setLista(xs);
      setError(null);
      setElegidoId((id) => id ?? xs[0]?.id ?? null);
      if (xs.length === 0) setModo("nuevo");
    } catch (e) {
      setError((e as Error).message);
      setLista([]);
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const elegido = lista?.find((b) => b.id === elegidoId) ?? null;
  const evento = elegido ? events.find((e) => e.id === elegido.eventId) : undefined;

  const cargarDetalle = useCallback(async (b: Beneficio) => {
    setDest(null);
    setUsos(null);
    try {
      setDest(await fetchDestinatarios(b.id));
    } catch (e) {
      toast.error((e as Error).message);
      setDest([]);
    }
    setUsos(await contarUsos(b.id));
  }, []);
  useEffect(() => {
    if (!elegido) return;
    void cargarDetalle(elegido);
    setTildados(new Set());
    try {
      const g = JSON.parse(localStorage.getItem(plantillaKey(elegido.id)) ?? "null");
      setAsunto(g?.asunto ?? ASUNTO_BENEFICIO);
      setHtml(g?.html ?? HTML_BENEFICIO);
    } catch {
      setAsunto(ASUNTO_BENEFICIO);
      setHtml(HTML_BENEFICIO);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegido?.id]);

  useEffect(() => {
    if (!elegido) return;
    localStorage.setItem(plantillaKey(elegido.id), JSON.stringify({ asunto, html }));
  }, [elegido, asunto, html]);

  const visibles = useMemo(() => {
    const q = foldText(buscar.trim());
    return (dest ?? []).filter((d) => !q || foldText(`${d.email} ${d.nombre}`).includes(q));
  }, [dest, buscar]);
  const faltan = (dest ?? []).filter((d) => !d.baja && !d.mailAt);
  const bajas = (dest ?? []).filter((d) => d.baja).length;

  const datosBen = elegido && evento
    ? { evento: evento.name, fecha: evento.date, slug: evento.slug ?? null, tramos: elegido.tramos }
    : null;
  const previa = useMemo(() => {
    if (!datosBen) return null;
    const d = dest?.[0] ?? { email: "ejemplo@mail.com", nombre: "Juan Pérez", codigo: "ABC123ABC123" };
    return armarMailBeneficio({ asunto, html }, { ...d, firma: "x" }, datosBen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asunto, html, dest, elegido, evento]);

  const inicialNuevo: BeneficioInput = useMemo(
    () => ({ nombre: "", eventId: "", origenEventIds: [], activo: true, tramos: [diaEntero(0, 30), diaEntero(1, 20)] }),
    []
  );

  const mandar = async (ids: string[] | null) => {
    if (!elegido) return;
    const cuantos = ids ? ids.length : faltan.length;
    const ok = await confirmar({
      title: `¿Mandar el mail a ${cuantos} ${cuantos === 1 ? "persona" : "personas"}?`,
      description: ids
        ? "Se le manda a los tildados (los que se dieron de baja no lo reciben)."
        : "Se le manda a los que todavía no lo recibieron. A nadie le llega dos veces.",
      confirmText: "Mandar",
    });
    if (!ok) return;
    const desde = new Date().toISOString();
    let total = 0;
    setEnviando(`Mandando… 0 de ${cuantos}`);
    try {
      for (let vuelta = 0; vuelta < 200; vuelta++) {
        const r = await llamar({ beneficioId: elegido.id, asunto, html, ...(ids ? { ids, desde } : {}) });
        total += Number(r.enviados ?? 0);
        setEnviando(`Mandando… ${total} de ${cuantos}`);
        if (r.restantes === false) break;
      }
      toast.success(`Listo: salieron ${total} mails`);
    } catch (e) {
      const enviados = total + ((e as { enviados?: number }).enviados ?? 0);
      toast.error(`${(e as Error).message}${enviados ? ` (salieron ${enviados})` : ""}`);
    } finally {
      setEnviando(null);
      setTildados(new Set());
      void cargarDetalle(elegido);
    }
  };

  if (lista === null) return <p className="text-sm text-muted-foreground">Cargando…</p>;

  return (
    <div className="space-y-6">
      {error && <p className="rounded-lg border border-charrua/40 bg-charrua/10 p-3 text-sm text-charrua">{error}</p>}
      <p className="text-sm text-muted-foreground">
        Un descuento que cambia por día, sólo para los que compraron ciertos eventos. A cada uno le llega por mail un
        link con su código, y el descuento se aplica comprando con ese mismo mail.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {lista.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              setElegidoId(b.id);
              setModo("ver");
            }}
            className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wide ${
              b.id === elegidoId && modo !== "nuevo" ? "border-celeste bg-celeste text-accent-foreground" : "border-border"
            }`}
          >
            {b.nombre}
            {!b.activo ? " · apagado" : ""}
          </button>
        ))}
        {modo !== "nuevo" && (
          <button type="button" onClick={() => setModo("nuevo")} className="btn-techno-outline min-h-[40px] gap-1.5 px-4 text-xs">
            <Plus className="h-4 w-4" /> Nuevo beneficio
          </button>
        )}
      </div>

      {modo === "nuevo" && (
        <div className="rounded-xl border border-border p-4">
          <p className="mb-3 flex items-center gap-2 font-semibold">
            <BadgePercent className="h-4 w-4 text-celeste-deep" /> Nuevo beneficio
          </p>
          <FormBeneficio
            inicial={inicialNuevo}
            onCancelar={lista.length ? () => setModo("ver") : undefined}
            onGuardar={async (f) => {
              try {
                const id = await guardarBeneficio(null, f);
                const n = await armarLista(id).catch(() => 0);
                toast.success(`Beneficio creado: ${n} compradores en la lista`);
                setElegidoId(id);
                setModo("ver");
                await cargar();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          />
        </div>
      )}

      {elegido && modo === "editar" && (
        <div className="rounded-xl border border-border p-4">
          <FormBeneficio
            inicial={{
              nombre: elegido.nombre,
              eventId: elegido.eventId,
              origenEventIds: elegido.origenEventIds,
              activo: elegido.activo,
              tramos: elegido.tramos,
            }}
            onCancelar={() => setModo("ver")}
            onGuardar={async (f) => {
              try {
                await guardarBeneficio(elegido.id, f);
                toast.success("Guardado");
                setModo("ver");
                await cargar();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          />
        </div>
      )}

      {elegido && modo === "ver" && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Descuento</p>
              <p className="mt-1 text-sm font-semibold">{evento ? `${evento.name} · ${formatEventDate(evento.date)}` : "—"}</p>
              <ul className="mt-2 space-y-0.5 text-sm">
                {renglonesTramos(elegido.tramos).map((r) => (
                  <li key={r}>{r}</li>
                ))}
                {renglonesTramos(elegido.tramos).length === 0 && <li className="text-muted-foreground">Ya no queda ningún día.</li>}
              </ul>
              <div className="mt-2 flex flex-wrap gap-3">
                <button type="button" className="text-xs font-bold text-celeste-deep" onClick={() => setModo("editar")}>
                  Cambiar días y porcentajes
                </button>
                <button
                  type="button"
                  className="text-xs font-bold text-charrua"
                  onClick={async () => {
                    const ok = await confirmar({
                      title: "¿Borrar el beneficio?",
                      description: "Los links que ya salieron dejan de dar descuento. Los pedidos hechos quedan.",
                      confirmText: "Borrar",
                      destructive: true,
                    });
                    if (!ok) return;
                    try {
                      await borrarBeneficio(elegido.id);
                      setElegidoId(null);
                      await cargar();
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  Borrar
                </button>
              </div>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <Users className="h-4 w-4" /> Compradores en la lista
              </p>
              <p className="mt-1 font-sport text-4xl font-black tabular-nums">{dest === null ? "…" : dest.length}</p>
              <p className="text-xs text-muted-foreground">
                {dest ? `${dest.length - faltan.length - bajas} ya recibieron el mail · ${faltan.length} faltan` : ""}
                {bajas ? ` · ${bajas} dados de baja (no reciben)` : ""}
              </p>
              <button
                type="button"
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-celeste-deep"
                disabled={armando}
                onClick={async () => {
                  setArmando(true);
                  try {
                    const n = await armarLista(elegido.id);
                    toast.success(n ? `Se sumaron ${n} compradores nuevos` : "La lista ya estaba al día");
                    await cargarDetalle(elegido);
                  } catch (e) {
                    toast.error((e as Error).message);
                  } finally {
                    setArmando(false);
                  }
                }}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${armando ? "animate-spin" : ""}`} /> Sumar compradores nuevos
              </button>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Lo usaron</p>
              <p className="mt-1 font-sport text-4xl font-black tabular-nums">{usos === null ? "…" : usos.pedidos}</p>
              <p className="text-xs text-muted-foreground">
                pedidos de la web con el descuento{usos ? ` · ${usos.confirmados} con el pago confirmado` : ""}. En Ventas se ven
                con la línea "Beneficio".
              </p>
            </div>
          </div>

          {/* ─── El mail ─── */}
          <div className="space-y-3 rounded-xl border border-border p-4">
            <p className="flex items-center gap-2 font-semibold">
              <Mail className="h-4 w-4 text-celeste-deep" /> Mail con el link de cada uno
            </p>
            <div>
              <label className="label-techno" htmlFor="b-asunto">Asunto</label>
              <input id="b-asunto" className="input-techno" value={asunto} onChange={(e) => setAsunto(e.target.value)} maxLength={200} />
            </div>
            <details>
              <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide">Editar el HTML</summary>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Variables: {"{{nombre}} {{evento}} {{fecha}} {{link}} {{descuento}} {{descuentos}} {{baja}}"}. {"{{link}}"} es el
                de cada persona, con su código.
              </p>
              <textarea className="input-techno mt-1 min-h-[180px] font-mono text-xs" value={html} onChange={(e) => setHtml(e.target.value)} />
              <button
                type="button"
                className="mt-1 text-xs font-bold text-celeste-deep"
                onClick={() => {
                  setAsunto(ASUNTO_BENEFICIO);
                  setHtml(HTML_BENEFICIO);
                }}
              >
                Volver al de fábrica
              </button>
            </details>
            {previa && (
              <details open>
                <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide">
                  Vista previa · <span className="font-normal normal-case text-muted-foreground">{previa.subject}</span>
                </summary>
                <iframe title="Vista previa del mail" sandbox="" srcDoc={previa.html} className="mt-2 h-[460px] w-full border border-border bg-white" />
              </details>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-techno-outline min-h-[44px] px-4 text-xs"
                disabled={!!enviando}
                onClick={async () => {
                  try {
                    setEnviando("Mandando la prueba…");
                    const r = await llamar({ beneficioId: elegido.id, asunto, html, prueba: true });
                    toast.success(`Prueba enviada a ${r.prueba}`, {
                      description: r.conCodigo ? "Con tu propio código." : "Con un código de prueba: el link no da descuento.",
                    });
                  } catch (e) {
                    toast.error((e as Error).message);
                  } finally {
                    setEnviando(null);
                  }
                }}
              >
                Mandarme una prueba
              </button>
              {tildados.size > 0 ? (
                <button type="button" className="btn-techno min-h-[44px] px-4 text-xs" disabled={!!enviando} onClick={() => mandar([...tildados])}>
                  Mandar a los {tildados.size} tildados
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-techno min-h-[44px] px-4 text-xs"
                  disabled={!!enviando || faltan.length === 0}
                  onClick={() => mandar(null)}
                >
                  {faltan.length ? `Mandar a los ${faltan.length} que faltan` : "Ya lo recibieron todos"}
                </button>
              )}
              {enviando && (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> {enviando}
                </span>
              )}
            </div>
          </div>

          {/* ─── La lista ─── */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                className="input-techno max-w-xs"
                placeholder="Buscar por mail o nombre"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
              />
              <button type="button" className="text-xs font-bold text-celeste-deep" onClick={() => setTildados(new Set(visibles.filter((d) => !d.baja).map((d) => d.id)))}>
                Tildar todos
              </button>
              <button type="button" className="text-xs font-bold text-muted-foreground" onClick={() => setTildados(new Set())}>
                Ninguno
              </button>
            </div>
            {dest === null ? (
              <p className="text-sm text-muted-foreground">Cargando la lista…</p>
            ) : dest.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                La lista está vacía: no hay compras confirmadas de esos eventos, o falta tocar "Sumar compradores nuevos".
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {visibles.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 flex-shrink-0"
                      disabled={d.baja}
                      checked={tildados.has(d.id)}
                      onChange={(e) =>
                        setTildados((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.add(d.id);
                          else n.delete(d.id);
                          return n;
                        })
                      }
                      aria-label={`Tildar a ${d.email}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{d.nombre || d.email}</p>
                      <p className="truncate text-xs text-muted-foreground">{d.email}</p>
                    </div>
                    <span
                      className={`flex-shrink-0 text-[11px] font-semibold ${
                        d.baja ? "text-charrua" : d.mailAt ? "text-emerald-600" : "text-muted-foreground"
                      }`}
                    >
                      {d.baja ? "Se dio de baja" : d.mailAt ? `Mail ${haceCuanto(d.mailAt)}` : "Sin mail"}
                    </span>
                    {evento?.slug && (
                      <button
                        type="button"
                        className="flex h-10 w-10 flex-shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
                        aria-label={`Copiar el link de ${d.email}`}
                        title="Copiar su link (para mandárselo por WhatsApp)"
                        onClick={() => {
                          void navigator.clipboard.writeText(linkBeneficio(evento.slug!, d.codigo));
                          toast.success("Link copiado", { description: "Sólo da descuento comprando con su mail." });
                        }}
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
