import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Gift, Loader2, MessageCircle, MonitorPlay, Plus, Shuffle, Trophy, Users } from "lucide-react";
import { useConfirm } from "@/components/ConfirmDialog";
import { formatEventDate, useAuth } from "@/contexts/AuthContext";
import {
  EstadoSorteo,
  GanadorPanel,
  Participante,
  Sorteo,
  SorteoForm,
  createSorteo,
  fetchGanadoresPanel,
  fetchParticipantesSorteo,
  fetchSorteos,
  fmtCierre,
  mensajeDeSorteo,
  rutaDeSorteo,
  sortear,
  updateSorteo,
} from "@/lib/sorteos";
import PantallaSorteo from "./PantallaSorteo";

/**
 * Pestaña Sorteos (v58): crear el sorteo, ver quién participa, sortear y
 * proyectar. Mismo permiso que Entregas: la lista trae mails y teléfonos.
 */

const ESTADOS: Array<{ valor: Exclude<EstadoSorteo, "drawn">; rotulo: string; ayuda: string }> = [
  { valor: "draft", rotulo: "Borrador", ayuda: "Sólo lo ves vos. No aparece en la web." },
  { valor: "open", rotulo: "Abierto", ayuda: "Se ve en la web y en la home. La gente participa comprando." },
];

/** ISO → `datetime-local` en hora local. */
const aInputLocal = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** El próximo viernes a las 20:00 (o el de hoy, si todavía no pasó). */
const proximoViernes20 = () => {
  const d = new Date();
  d.setHours(20, 0, 0, 0);
  while (d.getDay() !== 5 || d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.toISOString();
};

const soloDigitos = (s?: string) => (s ?? "").replace(/\D/g, "");

const FormSorteo = ({
  inicial,
  bloqueado,
  onGuardar,
  onCancelar,
}: {
  inicial: SorteoForm;
  bloqueado: boolean;
  onGuardar: (f: SorteoForm) => Promise<void>;
  onCancelar?: () => void;
}) => {
  const { events } = useAuth();
  const [f, setF] = useState<SorteoForm>(inicial);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => setF(inicial), [inicial]);
  const set = <K extends keyof SorteoForm>(k: K, v: SorteoForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const eventos = useMemo(
    () => [...events].sort((a, b) => a.date.localeCompare(b.date)).filter((e) => e.status !== "cancelado"),
    [events]
  );

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.eventId) return toast.error("Elegí el evento");
        if (!f.title.trim()) return toast.error("Poné un título");
        if (!f.closesAt) return toast.error("Poné la fecha y hora del sorteo");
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
          <label className="label-techno" htmlFor="s-evento">Evento (participan los que compraron para este)</label>
          <select
            id="s-evento"
            className="input-techno"
            value={f.eventId}
            disabled={bloqueado}
            onChange={(e) => set("eventId", e.target.value)}
          >
            <option value="">Elegí un evento…</option>
            {eventos.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name.trim()} · {formatEventDate(e.date)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label-techno" htmlFor="s-titulo">Título</label>
          <input id="s-titulo" className="input-techno" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={80} />
        </div>
        <div>
          <label className="label-techno" htmlFor="s-premio">Premio de cada ganador</label>
          <input
            id="s-premio"
            className="input-techno"
            value={f.prize}
            placeholder="4 consumiciones"
            onChange={(e) => set("prize", e.target.value)}
            maxLength={60}
          />
        </div>
        <div>
          <label className="label-techno" htmlFor="s-cant">Cantidad de ganadores</label>
          <input
            id="s-cant"
            type="number"
            min={1}
            max={100}
            className="input-techno w-28"
            value={f.winnersCount}
            disabled={bloqueado}
            onChange={(e) => set("winnersCount", Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1))))}
          />
        </div>
        <div>
          <label className="label-techno" htmlFor="s-cierre">Día y hora del sorteo</label>
          <input
            id="s-cierre"
            type="datetime-local"
            className="input-techno"
            value={aInputLocal(f.closesAt)}
            disabled={bloqueado}
            onChange={(e) => set("closesAt", e.target.value ? new Date(e.target.value).toISOString() : "")}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Es también el cierre: lo comprado después no participa. Antes de esta hora no se puede sortear.
          </p>
        </div>
        <div>
          <label className="label-techno" htmlFor="s-slug">Dirección (opcional)</label>
          <input
            id="s-slug"
            className="input-techno"
            value={f.slug}
            placeholder="colonia"
            onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            maxLength={40}
          />
          <p className="mt-1 break-all text-[11px] text-muted-foreground">
            Link: <b>odiseaoficial.com/sorteo/{f.slug || "…"}</b>
          </p>
        </div>
        {!bloqueado && (
          <div className="sm:col-span-2">
            <span className="label-techno">Estado</span>
            <div className="flex flex-wrap gap-2">
              {ESTADOS.map((e) => (
                <button
                  key={e.valor}
                  type="button"
                  onClick={() => set("status", e.valor)}
                  className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wide ${
                    f.status === e.valor ? "border-celeste bg-celeste text-accent-foreground" : "border-border"
                  }`}
                >
                  {e.rotulo}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">{ESTADOS.find((e) => e.valor === f.status)?.ayuda}</p>
          </div>
        )}
        <div className="sm:col-span-2">
          <label className="label-techno" htmlFor="s-bases">Bases y condiciones (opcional)</label>
          <textarea
            id="s-bases"
            className="input-techno min-h-[96px]"
            value={f.description}
            placeholder="Vacío = se usan unas bases estándar (quién participa, una chance por persona, cómo se avisa)."
            onChange={(e) => set("description", e.target.value)}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn-techno min-h-[44px] px-5 text-xs" disabled={guardando}>
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
        </button>
        {onCancelar && (
          <button type="button" className="btn-techno-outline min-h-[44px] px-5 text-xs" onClick={onCancelar}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
};

const SorteosAdmin = () => {
  const confirm = useConfirm();
  const { events } = useAuth();
  const [sorteos, setSorteos] = useState<Sorteo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegidoId, setElegidoId] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [participantes, setParticipantes] = useState<Participante[] | null>(null);
  const [ganadores, setGanadores] = useState<GanadorPanel[]>([]);
  const [sorteando, setSorteando] = useState(false);
  const [pantalla, setPantalla] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setAhora(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const cargar = useCallback(async () => {
    try {
      const s = await fetchSorteos();
      setSorteos(s);
      setError(null);
      setElegidoId((id) => id ?? s[0]?.id ?? null);
      if (s.length === 0) setCreando(true);
    } catch (e) {
      setError(mensajeDeSorteo(e));
      setSorteos([]);
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const elegido = sorteos?.find((s) => s.id === elegidoId) ?? null;

  const cargarDetalle = useCallback(async (s: Sorteo) => {
    setParticipantes(null);
    try {
      const [p, g] = await Promise.all([fetchParticipantesSorteo(s.id), fetchGanadoresPanel(s.id)]);
      setParticipantes(p);
      setGanadores(g);
    } catch (e) {
      toast.error(mensajeDeSorteo(e));
      setParticipantes([]);
    }
  }, []);
  useEffect(() => {
    if (elegido) void cargarDetalle(elegido);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegido?.id]);

  const inicialNuevo = useMemo<SorteoForm>(() => {
    const colonia = events.find((e) => e.slug === "navidad-colonia");
    return {
      eventId: colonia?.id ?? "",
      slug: colonia ? "colonia" : "",
      title: colonia ? "Sorteo Navidad Colonia" : "",
      prize: "4 consumiciones",
      description: "",
      winnersCount: 10,
      status: "open",
      closesAt: proximoViernes20(),
    };
  }, [events]);

  const inicialEdicion = useMemo<SorteoForm | null>(
    () =>
      elegido && {
        eventId: elegido.eventId,
        slug: elegido.slug ?? "",
        title: elegido.title,
        prize: elegido.prize,
        description: elegido.description,
        winnersCount: elegido.winnersCount,
        status: elegido.status,
        closesAt: elegido.closesAt,
      },
    [elegido]
  );

  const reemplazar = (s: Sorteo) => setSorteos((xs) => (xs ?? []).map((x) => (x.id === s.id ? s : x)));

  const hacerSorteo = async (suplente: boolean, sinConfirmar = false) => {
    if (!elegido) return [];
    // Antes de la hora programada: sortear ahora CIERRA la participación (la
    // base no deja sortear antes del cierre). Antes el botón quedaba apagado sin
    // decir nada y parecía que no andaba.
    const antes = !suplente && Date.parse(elegido.closesAt) > Date.now();
    if (!suplente && !sinConfirmar) {
      const ok = await confirm({
        title: `Sortear ${elegido.winnersCount} ganadores ahora`,
        description: antes
          ? `Estaba programado para el ${fmtCierre(elegido.closesAt)}. Si sorteás ahora se cierra la participación: entran los ${anotados.length} anotados y nadie más se puede anotar. Se hace UNA sola vez y queda registrado.`
          : `Entre ${anotados.length} anotados. Se hace UNA sola vez y queda registrado; después sólo se pueden sacar suplentes.`,
        confirmText: antes ? "Cerrar y sortear" : "Sortear",
      });
      if (!ok) return [];
    }
    setSorteando(true);
    try {
      if (antes) {
        // Dos minutos atrás: margen por si el reloj de esta compu va adelantado
        // respecto del de la base (si no, la base diría "todavía no cerró").
        const s = await updateSorteo(elegido.id, { closesAt: new Date(Date.now() - 120_000).toISOString() });
        reemplazar(s);
      }
      const nuevos = await sortear(elegido.id, suplente);
      setGanadores((g) => [...g, ...nuevos].sort((a, b) => a.position - b.position));
      const actualizados = await fetchSorteos();
      setSorteos(actualizados);
      toast.success(suplente ? `Suplente: ${nuevos[0]?.firstName} ${nuevos[0]?.lastName}` : "¡Sorteo hecho!");
      return nuevos;
    } catch (e) {
      toast.error(mensajeDeSorteo(e));
      return [];
    } finally {
      setSorteando(false);
    }
  };

  const evento = events.find((e) => e.id === elegido?.eventId);
  const anotados = participantes?.filter((p) => p.joined) ?? [];
  const cerrado = !!elegido && Date.parse(elegido.closesAt) <= ahora;
  const link = elegido ? `https://odiseaoficial.com${rutaDeSorteo(elegido)}` : "";

  const mensajeGanador = (g: GanadorPanel) =>
    `¡Hola ${g.firstName.trim().split(/\s+/)[0]}! Te escribimos de ODISEA: saliste sorteado/a en el sorteo de ${
      elegido?.prize || "premios"
    } para ${evento?.name.trim() ?? "la fiesta"}. El premio te lo damos en la fiesta, con tu nombre en la lista. ¿Nos confirmás que vas?`;

  if (sorteos === null) return <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>;

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-lg border border-charrua/40 bg-charrua/10 p-3 text-sm text-charrua">{error}</p>
      )}

      {/* ─── Elegir sorteo ─── */}
      <div className="flex flex-wrap items-center gap-2">
        {sorteos.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setElegidoId(s.id);
              setCreando(false);
            }}
            className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wide ${
              s.id === elegidoId && !creando ? "border-celeste bg-celeste text-accent-foreground" : "border-border"
            }`}
          >
            {s.title}
            {s.status === "draft" ? " · borrador" : s.status === "drawn" ? " · sorteado" : ""}
          </button>
        ))}
        {!creando && (
          <button type="button" onClick={() => setCreando(true)} className="btn-techno-outline min-h-[40px] gap-1.5 px-4 text-xs">
            <Plus className="h-4 w-4" /> Nuevo sorteo
          </button>
        )}
      </div>

      {creando && (
        <div className="rounded-xl border border-border p-4">
          <p className="mb-3 flex items-center gap-2 font-semibold">
            <Gift className="h-4 w-4 text-celeste-deep" /> Nuevo sorteo
          </p>
          <FormSorteo
            inicial={inicialNuevo}
            bloqueado={false}
            onCancelar={sorteos.length ? () => setCreando(false) : undefined}
            onGuardar={async (f) => {
              try {
                const s = await createSorteo(f);
                setSorteos((xs) => [s, ...(xs ?? [])]);
                setElegidoId(s.id);
                setCreando(false);
                toast.success("Sorteo creado");
              } catch (e) {
                toast.error(mensajeDeSorteo(e));
              }
            }}
          />
        </div>
      )}

      {elegido && !creando && inicialEdicion && (
        <>
          {/* ─── Resumen + link ─── */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border p-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <Users className="h-4 w-4" /> Se anotaron
              </p>
              <p className="mt-1 font-sport text-4xl font-black tabular-nums">
                {participantes === null ? "…" : anotados.length}
              </p>
              <p className="text-xs text-muted-foreground">
                de {participantes?.length ?? 0} compradores habilitados (Por enviar + Enviadas). Sólo los anotados
                entran al sorteo.
              </p>
              <button
                type="button"
                className="mt-1 text-xs font-bold text-celeste-deep"
                onClick={() => elegido && void cargarDetalle(elegido)}
              >
                Actualizar
              </button>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Sorteo</p>
              <p className="mt-1 font-semibold">{fmtCierre(elegido.closesAt)}</p>
              <p className="text-xs text-muted-foreground">
                {elegido.status === "drawn"
                  ? `Sorteado entre ${elegido.participantsAtDraw ?? "?"} anotados`
                  : cerrado
                    ? "La participación cerró: ya se puede sortear"
                    : "Hasta esa hora se puede participar"}
              </p>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Link para redes</p>
              <p className="mt-1 break-all text-sm font-semibold">{link.replace("https://", "")}</p>
              <button
                type="button"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-celeste-deep"
                onClick={() => {
                  void navigator.clipboard?.writeText(link);
                  toast.success("Link copiado");
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Copiar
              </button>
              {elegido.status === "draft" && (
                <p className="mt-1 text-[11px] text-charrua">En borrador: el link no muestra nada todavía.</p>
              )}
            </div>
          </div>

          {/* ─── Sortear ─── */}
          <div className="rounded-xl border-2 border-celeste p-4">
            <div className="flex flex-wrap items-center gap-2">
              {elegido.status !== "drawn" ? (
                <button
                  type="button"
                  className="btn-techno min-h-[48px] gap-2 px-5 text-sm"
                  disabled={sorteando || elegido.status === "draft" || anotados.length === 0}
                  onClick={() => void hacerSorteo(false)}
                >
                  {sorteando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shuffle className="h-4 w-4" />}
                  {cerrado ? `Sortear ${elegido.winnersCount} ganadores` : `Cerrar y sortear ahora`}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-techno-outline min-h-[48px] gap-2 px-5 text-sm"
                  disabled={sorteando}
                  onClick={async () => {
                    const ok = await confirm({
                      title: "Sortear un suplente",
                      description: "Sale uno más entre los que todavía no ganaron. Queda marcado como suplente.",
                      confirmText: "Sortear suplente",
                    });
                    if (ok) void hacerSorteo(true);
                  }}
                >
                  <Shuffle className="h-4 w-4" /> Sortear suplente
                </button>
              )}
              <button
                type="button"
                className="btn-techno-outline min-h-[48px] gap-2 px-5 text-sm"
                onClick={() => setPantalla(true)}
                disabled={anotados.length === 0}
              >
                <MonitorPlay className="h-4 w-4" /> Modo pantalla
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {elegido.status === "draft"
                ? "Pasalo a Abierto para que se vea en la web."
                : !cerrado
                  ? `Programado para el ${fmtCierre(elegido.closesAt)}: hasta esa hora la gente se puede anotar. Si sorteás antes (acá o desde el Modo pantalla), la participación se cierra en ese momento. Para anotarse, cada comprador entra al link con su cuenta (el mismo mail de la compra) y toca Participar; los pedidos por confirmar no pueden, así que conviene confirmar los pagos pendientes.`
                  : "Para transmitirlo, abrí el Modo pantalla y sorteá desde ahí: los nombres se revelan de a uno."}
            </p>

            {ganadores.length > 0 && (
              <ol className="mt-4 divide-y divide-border rounded-lg border border-border">
                {ganadores.map((g) => {
                  const tel = soloDigitos(g.phone);
                  return (
                    <li key={g.id} className="flex flex-wrap items-center gap-3 p-3">
                      <span
                        className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-black ${
                          g.alternate ? "bg-muted" : "bg-celeste text-accent-foreground"
                        }`}
                      >
                        {g.position}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {g.firstName} {g.lastName}
                          {g.alternate && (
                            <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase">Suplente</span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {[g.email, g.phone].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {tel && (
                        <a
                          href={`https://wa.me/${tel}?text=${encodeURIComponent(mensajeGanador(g))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#25D366] px-3 text-xs font-bold text-white"
                        >
                          <MessageCircle className="h-4 w-4" /> Avisar
                        </a>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* ─── Participantes ─── */}
          <details className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              <Trophy className="mr-1.5 inline h-4 w-4 text-celeste-deep" />
              Ver los compradores ({anotados.length} anotados de {participantes?.length ?? 0})
            </summary>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Una fila por persona (por email, o por teléfono si no hay). Arriba los que tocaron Participar. Cortesías
              ($0), pedidos sin confirmar y devoluciones no están. El que no se anotó no entra al sorteo.
            </p>
            <ul className="mt-3 max-h-[420px] divide-y divide-border overflow-y-auto text-sm">
              {(participantes ?? []).map((p) => (
                <li key={p.personKey} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {p.firstName} {p.lastName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[p.email, p.phone].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex-shrink-0 text-right text-xs text-muted-foreground">
                    {p.joined ? (
                      <span className="block font-bold text-green-600 dark:text-green-400">Anotado</span>
                    ) : (
                      <span className="block">No se anotó</span>
                    )}
                    {p.tickets} entr.{p.purchases > 1 ? ` · ${p.purchases} compras` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </details>

          {/* ─── Editar ─── */}
          <details className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-semibold">Editar el sorteo</summary>
            <div className="mt-4">
              <FormSorteo
                inicial={inicialEdicion}
                bloqueado={elegido.status === "drawn"}
                onGuardar={async (f) => {
                  try {
                    const cambios: Partial<SorteoForm> = { ...f };
                    if (elegido.status === "drawn") {
                      delete cambios.status;
                      delete cambios.eventId;
                      delete cambios.closesAt;
                      delete cambios.winnersCount;
                    }
                    const s = await updateSorteo(elegido.id, cambios);
                    reemplazar(s);
                    if (s.eventId !== elegido.eventId || s.closesAt !== elegido.closesAt) void cargarDetalle(s);
                    toast.success("Guardado");
                  } catch (e) {
                    toast.error(mensajeDeSorteo(e));
                  }
                }}
              />
            </div>
          </details>
        </>
      )}

      {pantalla && elegido && participantes && (
        <PantallaSorteo
          sorteo={elegido}
          eventoNombre={evento?.name.trim() ?? ""}
          participantes={anotados}
          ganadores={ganadores}
          puedeSortear={elegido.status === "open" && anotados.length > 0}
          cierraAlSortear={!cerrado}
          onSortear={() => hacerSorteo(false, true)}
          onCerrar={() => setPantalla(false)}
        />
      )}
    </div>
  );
};

export default SorteosAdmin;
