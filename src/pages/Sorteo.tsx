import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { CheckCircle2, Clock, Gift, Loader2, Ticket, Trophy } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useAuth } from "@/contexts/AuthContext";
import { urlDeEvento } from "@/lib/rutas";
import {
  GanadorPublico,
  MiEstado,
  Sorteo as TSorteo,
  faltan,
  fetchGanadoresPublicos,
  fetchMiEstado,
  fetchSorteoPorClave,
  fetchSorteosVisibles,
  fmtCierre,
  participacionAbierta,
} from "@/lib/sorteos";

/**
 * Página pública de un sorteo (v58): `/sorteo/:clave` (dirección o id) y
 * `/sorteo` a secas, que abre el abierto que cierra antes (o el último).
 * Es el link que se comparte en redes: dice qué se sortea, cómo se participa,
 * cuánto falta, deja comprar y, con sesión, dice si ya estás participando.
 * Después del sorteo muestra los ganadores (nombre + inicial, sin contacto).
 */
const Sorteo = () => {
  const { clave } = useParams();
  const { pathname } = useLocation();
  const { currentUser, events, eventsLoaded } = useAuth();
  const [sorteo, setSorteo] = useState<TSorteo | null | undefined>(undefined);
  const [ganadores, setGanadores] = useState<GanadorPublico[]>([]);
  const [miEstado, setMiEstado] = useState<MiEstado | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());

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
  // (quien tenga la página abierta a las 20:00 los ve llegar).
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
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [sorteo, currentUser]);

  useEffect(() => {
    if (!sorteo) return;
    const previo = document.title;
    document.title = `${sorteo.title} · ODÍSEA`;
    return () => {
      document.title = previo;
    };
  }, [sorteo]);

  const evento = useMemo(() => events.find((e) => e.id === sorteo?.eventId), [events, sorteo]);
  const abierto = !!sorteo && participacionAbierta(sorteo, ahora);
  const t = sorteo ? faltan(sorteo.closesAt, ahora) : null;
  const principales = ganadores.filter((g) => !g.alternate);
  const suplentes = ganadores.filter((g) => g.alternate);
  const dos = (n: number) => String(n).padStart(2, "0");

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
                <p className="eyebrow mb-2">Sorteo{evento ? ` · ${evento.name.trim()}` : ""}</p>
                <h1 className="title-sport text-4xl leading-[0.95] text-tinta sm:text-5xl">{sorteo.title}</h1>
              </div>

              {/* ─── El premio ─── */}
              <div className="mb-5 flex items-center gap-4 rounded-2xl bg-celeste p-4 text-accent-foreground shadow-lg sm:p-5">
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

              {/* ─── Cuenta regresiva o estado ─── */}
              {sorteo.status !== "drawn" && (
                <div className="mb-5 rounded-2xl border border-border bg-card p-4 text-center">
                  {abierto && t ? (
                    <>
                      <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                        Sorteamos el {fmtCierre(sorteo.closesAt)} · faltan
                      </p>
                      <div className="flex justify-center gap-2 font-sport tabular-nums" role="timer" aria-label={`Faltan ${t.dias} días, ${t.horas} horas y ${t.minutos} minutos`}>
                        {[
                          [t.dias, "días"],
                          [t.horas, "hs"],
                          [t.minutos, "min"],
                          [t.segundos, "seg"],
                        ].map(([n, r]) => (
                          <span key={r as string} className="min-w-[64px] rounded-xl bg-black px-2 py-2 text-white">
                            <span className="block text-3xl font-black leading-none">{dos(n as number)}</span>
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
                <div className="mb-5 rounded-2xl border-2 border-celeste bg-card p-4 sm:p-5">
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

              {/* ─── Cómo participar + comprar ─── */}
              {abierto && (
                <div className="mb-5 rounded-2xl border border-border bg-card p-4 sm:p-5">
                  <p className="mb-3 font-sport text-2xl font-black uppercase text-tinta">Cómo participar</p>
                  <ol className="mb-4 space-y-2.5 text-sm">
                    <li className="flex gap-3">
                      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-black text-xs font-black text-white">1</span>
                      <span>
                        Comprá tu entrada para <b>{evento?.name.trim() ?? "la fiesta"}</b> antes del{" "}
                        <b>{fmtCierre(sorteo.closesAt)}</b>.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-black text-xs font-black text-white">2</span>
                      <span>Cuando confirmamos tu pago, ya estás participando. Una chance por persona.</span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-black text-xs font-black text-white">3</span>
                      <span>El día del sorteo publicamos los ganadores acá. Les escribimos por WhatsApp.</span>
                    </li>
                  </ol>
                  {evento ? (
                    <Link
                      to={urlDeEvento(evento.slug)}
                      className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-celeste px-5 text-base font-black uppercase tracking-wide text-accent-foreground shadow-md transition-transform active:scale-[0.99]"
                    >
                      <Ticket className="h-5 w-5" aria-hidden="true" /> Comprar mi entrada
                    </Link>
                  ) : (
                    !eventsLoaded && <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                  )}
                </div>
              )}

              {/* ─── ¿Estoy participando? ─── */}
              {sorteo.status !== "drawn" && (
                <div className="mb-5 rounded-2xl border border-border bg-card p-4 text-sm">
                  {!currentUser ? (
                    <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
                      <span className="flex-1">
                        <b>¿Ya compraste?</b> Ingresá con el mail de tu compra para ver si estás participando.
                      </span>
                      <Link to="/login" state={{ from: pathname }} className="btn-celeste min-h-[44px] flex-shrink-0 px-5 text-xs">
                        Ingresar
                      </Link>
                    </div>
                  ) : miEstado === null ? (
                    <p className="text-center text-muted-foreground">Fijándonos si participás…</p>
                  ) : miEstado === "si" ? (
                    <p className="flex items-center justify-center gap-2 font-semibold text-green-700 dark:text-green-400">
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> ¡Ya estás participando! Suerte.
                    </p>
                  ) : miEstado === "por_confirmar" ? (
                    <p className="text-center">
                      <b>Tu pedido está por confirmar.</b> Mandanos el comprobante por WhatsApp: cuando confirmamos el
                      pago, entrás al sorteo.
                    </p>
                  ) : (
                    <p className="text-center">
                      Todavía no encontramos una compra con tu cuenta para esta fiesta.
                      {abierto ? " Comprá tu entrada y entrás al sorteo." : ""} Si compraste con otro mail, escribinos.
                    </p>
                  )}
                </div>
              )}

              {/* ─── Bases ─── */}
              <details className="rounded-2xl border border-border bg-card p-4 text-sm">
                <summary className="cursor-pointer font-semibold">Bases y condiciones</summary>
                <div className="mt-3 space-y-2 whitespace-pre-line text-muted-foreground">
                  {sorteo.description ||
                    `Participan quienes compraron entradas para ${evento?.name.trim() ?? "la fiesta"} con el pago confirmado antes del ${fmtCierre(
                      sorteo.closesAt
                    )}. Una chance por persona, aunque haya hecho más de una compra. Las cortesías no participan. Se sortean ${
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
