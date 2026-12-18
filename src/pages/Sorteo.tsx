import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, Clock, Gift, Loader2, Ticket, Trophy, Users } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useAuth } from "@/contexts/AuthContext";
import { urlDeEvento } from "@/lib/rutas";
import {
  GanadorPublico,
  MiEstado,
  Sorteo as TSorteo,
  chance,
  faltan,
  fetchGanadoresPublicos,
  fetchMiEstado,
  fetchSorteoPorClave,
  fetchSorteosVisibles,
  fmtCierre,
  participacionAbierta,
  participar,
  useAnotadosEnVivo,
} from "@/lib/sorteos";

/**
 * Página pública de un sorteo (v58): `/sorteo/:clave` (dirección o id) y
 * `/sorteo` a secas, que abre el abierto que cierra antes (o el último).
 *
 * Participa sólo quien toca **Participar** (decisión del autor): con sesión y
 * con una compra confirmada del evento. Arriba, cuántos ya participan (en vivo)
 * y la chance de ganar. Después del sorteo, los ganadores (nombre + inicial).
 */
const Sorteo = () => {
  const { clave } = useParams();
  const { pathname } = useLocation();
  const { currentUser, events, eventsLoaded } = useAuth();
  const [sorteo, setSorteo] = useState<TSorteo | null | undefined>(undefined);
  const [ganadores, setGanadores] = useState<GanadorPublico[]>([]);
  const [miEstado, setMiEstado] = useState<MiEstado | null>(null);
  const [anotando, setAnotando] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());
  const anotados = useAnotadosEnVivo(sorteo);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        let s: TSorteo | null;
        if (clave) s = await fetchSorteoPorClave(clave);
        else {
          const todos = await fetchSorteosVisibles();
          const t = Date.now();
          s =
            todos
              .filter((x) => participacionAbierta(x, t))
              .sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt))[0] ??
            todos[0] ??
            null;
        }
        if (vivo) setSorteo(s);
      } catch {
        if (vivo) setSorteo(null);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [clave]);

  // El reloj: cada segundo mientras hay cuenta regresiva.
  useEffect(() => {
    if (!sorteo || sorteo.status === "drawn") return;
    const id = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [sorteo]);

  // Ganadores: al cargar y, pasado el cierre, cada 20 s hasta que aparezcan
  // (quien tenga la página abierta a la hora del sorteo los ve llegar).
  const cerrado = !!sorteo && Date.parse(sorteo.closesAt) <= ahora;
  useEffect(() => {
    if (!sorteo) return;
    let vivo = true;
    const traer = () =>
      fetchGanadoresPublicos(sorteo.id)
        .then((g) => vivo && setGanadores(g))
        .catch(() => undefined);
    void traer();
    const id =
      cerrado && ganadores.length === 0
        ? window.setInterval(() => {
            if (!document.hidden) void traer();
          }, 20_000)
        : undefined;
    return () => {
      vivo = false;
      window.clearInterval(id);
    };
  }, [sorteo, cerrado, ganadores.length]);

  useEffect(() => {
    if (!sorteo || !currentUser) return setMiEstado(null);
    let vivo = true;
    fetchMiEstado(sorteo.id)
      .then((e) => vivo && setMiEstado(e))
      .catch(() => vivo && setMiEstado("no"));
    return () => {
      vivo = false;
    };
  }, [sorteo, currentUser]);

  useEffect(() => {
    if (!sorteo) return;
    const previo = document.title;
    document.title = `${sorteo.title} · ODISEA`;
    return () => {
      document.title = previo;
    };
  }, [sorteo]);

  const evento = useMemo(() => events.find((e) => e.id === sorteo?.eventId), [events, sorteo]);
  const abierto = !!sorteo && participacionAbierta(sorteo, ahora);
  const t = sorteo ? faltan(sorteo.closesAt, ahora) : null;
  const principales = ganadores.filter((g) => !g.alternate);
  const suplentes = ganadores.filter((g) => g.alternate);
  const dos = (v: number) => String(v).padStart(2, "0");
  const nombreEvento = evento?.name.trim() ?? "la fiesta";
  const n = anotados ?? sorteo?.entriesCount ?? 0;
  const terminado = !!sorteo && (sorteo.status === "drawn" || cerrado);

  const anotarme = async () => {
    if (!sorteo) return;
    setAnotando(true);
    try {
      const r = await participar(sorteo.id);
      if (r === "cerrado") {
        toast.error("La participación ya cerró");
      } else {
        setMiEstado(r);
        if (r === "participa") toast.success("¡Listo! Ya estás participando");
      }
    } catch {
      toast.error("No se pudo anotar. Probá de nuevo en un rato.");
    } finally {
      setAnotando(false);
    }
  };

  const botonGrande =
    "flex min-h-[60px] w-full items-center justify-center gap-2 rounded-full bg-celeste px-5 font-sport text-2xl font-black uppercase tracking-wide text-accent-foreground shadow-lg transition-transform active:scale-[0.99] disabled:opacity-60";

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="pb-16 pt-24 md:pt-32">
        <div className="container-odisea">
          {sorteo === undefined ? (
            <p className="py-20 text-center text-muted-foreground">Cargando…</p>
          ) : sorteo === null ? (
            <div className="mx-auto max-w-md py-20 text-center">
              <Gift className="mx-auto mb-4 h-10 w-10 text-celeste-deep" aria-hidden="true" />
              <h1 className="title-sport mb-3 text-3xl text-tinta">No hay sorteos ahora</h1>
              <p className="mb-6 text-sm text-muted-foreground">Cuando haya uno lo vas a ver acá.</p>
              <Link to="/" className="btn-celeste px-6 py-3 text-xs">
                Ir al inicio
              </Link>
            </div>
          ) : (
            <div className="mx-auto max-w-xl">
              {/* ─── Encabezado ─── */}
              <div className="mb-5 text-center">
                <p className="eyebrow mb-2">Sorteo{evento ? ` · ${nombreEvento}` : ""}</p>
                <h1 className="title-sport text-4xl leading-[0.95] text-tinta sm:text-5xl">{sorteo.title}</h1>
              </div>

              {/* ─── El premio ─── */}
              <div className="mb-4 flex items-center gap-4 rounded-2xl bg-celeste p-4 text-accent-foreground shadow-lg sm:p-5">
                <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-black/15">
                  <Gift className="h-7 w-7" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-sport text-3xl font-black uppercase leading-none sm:text-4xl">
                    {sorteo.winnersCount} {sorteo.winnersCount === 1 ? "ganador" : "ganadores"}
                  </span>
                  {sorteo.prize && (
                    <span className="mt-1 block text-sm font-bold uppercase tracking-wide sm:text-base">
                      {sorteo.prize} {sorteo.winnersCount === 1 ? "" : "cada uno"}
                    </span>
                  )}
                </span>
              </div>

              {/* ─── Cuántos participan (en vivo) y la chance ─── */}
              <div className="mb-4 rounded-2xl bg-black p-4 text-center text-white ring-2 ring-celeste sm:p-5">
                <p className="mb-1 flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-white/70">
                  {!terminado && (
                    <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                    </span>
                  )}
                  {terminado ? "Participaron" : "En vivo"}
                </p>
                <p className="font-sport text-6xl font-black leading-none tabular-nums sm:text-7xl" aria-live="polite">
                  {n.toLocaleString("es-UY")}
                </p>
                <p className="mt-1 flex items-center justify-center gap-1.5 text-sm font-bold uppercase tracking-wide">
                  <Users className="h-4 w-4" aria-hidden="true" />
                  {terminado
                    ? n === 1
                      ? "persona participó"
                      : "personas participaron"
                    : n === 1
                      ? "persona ya participa"
                      : "personas ya participan"}
                </p>
                <div className="mt-3 border-t border-white/15 pt-3">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/60">Chance de ganar</p>
                  <p className="font-sport text-4xl font-black leading-none text-celeste">
                    {chance(sorteo.winnersCount, n)}%
                  </p>
                  <p className="mt-1 text-xs text-white/60">
                    {n === 0
                      ? "Todavía no participa nadie: sé el primero."
                      : `${sorteo.winnersCount} premios entre ${n.toLocaleString("es-UY")} ${n === 1 ? "persona" : "personas"}.${
                          terminado ? "" : " Baja a medida que se suma gente."
                        }`}
                  </p>
                </div>
              </div>

              {/* ─── Participar ─── */}
              {abierto && (
                <div className="mb-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
                  {!currentUser ? (
                    <>
                      <Link to="/login" state={{ from: pathname }} className={botonGrande}>
                        Participar
                      </Link>
                      <p className="mt-3 text-center text-sm">
                        Ingresá con el <b>mail con el que compraste</b> tu entrada.{" "}
                        <Link to="/registro" state={{ from: pathname }} className="font-semibold underline">
                          ¿No tenés cuenta? Creala con ese mail
                        </Link>
                        .
                      </p>
                    </>
                  ) : miEstado === null ? (
                    <p className="flex items-center justify-center gap-2 py-3 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Buscando tu compra…
                    </p>
                  ) : miEstado === "participa" ? (
                    <div className="text-center">
                      <p className="flex items-center justify-center gap-2 font-sport text-2xl font-black uppercase text-green-600 dark:text-green-400">
                        <CheckCircle2 className="h-7 w-7" aria-hidden="true" /> Ya estás participando
                      </p>
                      <p className="mt-1 text-sm">
                        Tu chance hoy: <b>{chance(sorteo.winnersCount, n)}%</b>. Sorteamos el {fmtCierre(sorteo.closesAt)}.
                      </p>
                    </div>
                  ) : miEstado === "puede" ? (
                    <>
                      <button type="button" onClick={() => void anotarme()} disabled={anotando} className={botonGrande}>
                        {anotando && <Loader2 className="h-6 w-6 animate-spin" />} Participar
                      </button>
                      <p className="mt-2 text-center text-xs text-muted-foreground">
                        Encontramos tu entrada para {nombreEvento}. Tocá para entrar al sorteo.
                      </p>
                    </>
                  ) : miEstado === "por_confirmar" ? (
                    <p className="text-center text-sm">
                      <b>Tu pedido está por confirmar.</b> Mandanos el comprobante por WhatsApp: cuando confirmemos el
                      pago, vas a poder tocar Participar acá.
                    </p>
                  ) : (
                    <div className="text-center text-sm">
                      <p className="mb-3">
                        Para participar necesitás tu entrada para <b>{nombreEvento}</b>. Si compraste con otro mail,
                        entrá con ese.
                      </p>
                      {evento && (
                        <Link to={urlDeEvento(evento.slug)} className={botonGrande}>
                          <Ticket className="h-6 w-6" aria-hidden="true" /> Comprar mi entrada
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Cerrado y todavía sin sorteo: si se había anotado, se lo dice. */}
              {!abierto && sorteo.status !== "drawn" && miEstado === "participa" && (
                <p className="mb-4 flex items-center justify-center gap-2 text-sm font-semibold text-green-600 dark:text-green-400">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Estás participando.
                </p>
              )}

              {/* ─── Cuenta regresiva o estado ─── */}
              {sorteo.status !== "drawn" && (
                <div className="mb-4 rounded-2xl border border-border bg-card p-4 text-center">
                  {abierto && t ? (
                    <>
                      <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                        Sorteamos el {fmtCierre(sorteo.closesAt)} · faltan
                      </p>
                      <div
                        className="flex justify-center gap-2 font-sport tabular-nums"
                        role="timer"
                        aria-label={`Faltan ${t.dias} días, ${t.horas} horas y ${t.minutos} minutos`}
                      >
                        {[
                          [t.dias, "días"],
                          [t.horas, "hs"],
                          [t.minutos, "min"],
                          [t.segundos, "seg"],
                        ].map(([v, r]) => (
                          <span key={r as string} className="min-w-[64px] rounded-xl bg-black px-2 py-2 text-white">
                            <span className="block text-3xl font-black leading-none">{dos(v as number)}</span>
                            <span className="text-[10px] font-bold uppercase tracking-wide text-white/70">{r}</span>
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="flex items-center justify-center gap-2 text-sm font-semibold">
                      <Clock className="h-4 w-4 text-celeste-deep" aria-hidden="true" />
                      La participación cerró. Estamos sorteando: los ganadores aparecen acá.
                    </p>
                  )}
                </div>
              )}

              {/* ─── Ganadores ─── */}
              {principales.length > 0 && (
                <div className="mb-4 rounded-2xl border-2 border-celeste bg-card p-4 sm:p-5">
                  <p className="mb-3 flex items-center gap-2 font-sport text-2xl font-black uppercase text-tinta">
                    <Trophy className="h-6 w-6 text-celeste-deep" aria-hidden="true" /> Ganadores
                  </p>
                  <ol className="grid gap-2 sm:grid-cols-2">
                    {principales.map((g) => (
                      <li key={g.position} className="flex items-center gap-3 rounded-xl bg-muted/60 px-3 py-2">
                        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-celeste text-sm font-black text-accent-foreground">
                          {g.position}
                        </span>
                        <span className="font-semibold">{g.displayName}</span>
                      </li>
                    ))}
                  </ol>
                  {suplentes.length > 0 && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Suplentes: {suplentes.map((g) => g.displayName).join(", ")}
                    </p>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">
                    Les escribimos por WhatsApp para coordinar el premio.
                  </p>
                </div>
              )}

              {/* ─── Cómo participar ─── */}
              {abierto && (
                <div className="mb-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
                  <p className="mb-3 font-sport text-2xl font-black uppercase text-tinta">Cómo participar</p>
                  <ol className="space-y-2.5 text-sm">
                    {[
                      <>
                        Comprá tu entrada para <b>{nombreEvento}</b> antes del <b>{fmtCierre(sorteo.closesAt)}</b>.
                      </>,
                      <>
                        Cuando confirmamos tu pago, entrá con tu cuenta (<b>el mismo mail de la compra</b>) y tocá{" "}
                        <b>Participar</b>. Una chance por persona.
                      </>,
                      <>El día del sorteo publicamos los ganadores acá y les escribimos por WhatsApp.</>,
                    ].map((txt, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-black text-xs font-black text-white">
                          {i + 1}
                        </span>
                        <span>{txt}</span>
                      </li>
                    ))}
                  </ol>
                  {evento && currentUser && miEstado !== "participa" && miEstado !== "puede" && miEstado !== "no" && (
                    <Link
                      to={urlDeEvento(evento.slug)}
                      className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border-2 border-celeste px-5 text-sm font-black uppercase tracking-wide text-celeste-deep"
                    >
                      <Ticket className="h-5 w-5" aria-hidden="true" /> Comprar mi entrada
                    </Link>
                  )}
                  {evento && !currentUser && (
                    <Link
                      to={urlDeEvento(evento.slug)}
                      className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border-2 border-celeste px-5 text-sm font-black uppercase tracking-wide text-celeste-deep"
                    >
                      <Ticket className="h-5 w-5" aria-hidden="true" /> Todavía no compré: comprar mi entrada
                    </Link>
                  )}
                  {!evento && !eventsLoaded && <Loader2 className="mx-auto mt-4 h-5 w-5 animate-spin text-muted-foreground" />}
                </div>
              )}

              {/* ─── Bases ─── */}
              <details className="rounded-2xl border border-border bg-card p-4 text-sm">
                <summary className="cursor-pointer font-semibold">Bases y condiciones</summary>
                <div className="mt-3 space-y-2 whitespace-pre-line text-muted-foreground">
                  {sorteo.description ||
                    `Participan quienes compraron entradas para ${nombreEvento}, con el pago confirmado, y se anotaron tocando "Participar" en esta página antes del ${fmtCierre(
                      sorteo.closesAt
                    )}. Para anotarse hay que ingresar con una cuenta del mismo mail de la compra. Una chance por persona, aunque haya hecho más de una compra. Las cortesías no participan, y si una compra se devuelve antes del sorteo, deja de participar. Se sortean ${
                      sorteo.winnersCount
                    } ganadores${sorteo.prize ? ` de ${sorteo.prize} cada uno` : ""}, al azar, y se publican en esta página con su nombre y la inicial del apellido. Si un ganador no responde, se sortea un suplente. El premio es personal, se usa en la fiesta y no se cambia por dinero.`}
                </div>
              </details>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Sorteo;
