import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Gift, Loader2, X } from "lucide-react";
import { GanadorPanel, Participante, Sorteo, fmtCierre, nombreCorto } from "@/lib/sorteos";
import odiseaLogo from "@/assets/odisea-logo-white.png";

/**
 * Modo pantalla del sorteo (v58), para proyectar o transmitir en vivo.
 *
 * El azar NO está acá: los ganadores salen de `raffle_draw()` en la base, todos
 * juntos, en el momento de apretar "Sortear". La pantalla después los REVELA de
 * a uno, con una ruleta de nombres de participantes que frena en el ganador.
 * Si el sorteo ya estaba hecho, sólo revela.
 *
 * Sólo nombre + inicial del apellido: es lo que se ve en una transmisión.
 */
const PantallaSorteo = ({
  sorteo,
  eventoNombre,
  participantes,
  ganadores,
  puedeSortear,
  cierraAlSortear = false,
  onSortear,
  onCerrar,
}: {
  sorteo: Sorteo;
  eventoNombre: string;
  participantes: Participante[];
  ganadores: GanadorPanel[];
  puedeSortear: boolean;
  /** Todavía no es la hora programada: sortear cierra la participación ahora. */
  cierraAlSortear?: boolean;
  onSortear: () => Promise<GanadorPanel[]>;
  onCerrar: () => void;
}) => {
  const [lista, setLista] = useState<GanadorPanel[]>(() => ganadores.filter((g) => !g.alternate));
  const [revelados, setRevelados] = useState(0);
  const [girando, setGirando] = useState(false);
  const [rueda, setRueda] = useState("");
  const [sorteando, setSorteando] = useState(false);
  const timer = useRef<number>();
  const raiz = useRef<HTMLDivElement>(null);
  const corto = useRef(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

  // Pantalla completa al abrir (si el navegador deja) y Escape para salir.
  useEffect(() => {
    raiz.current?.requestFullscreen?.().catch(() => undefined);
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      window.clearTimeout(timer.current);
    };
  }, []);

  const revelar = useCallback(
    (i: number, l: GanadorPanel[]) => {
      if (i >= l.length || participantes.length === 0) return;
      setGirando(true);
      const nombres = participantes.map((p) => nombreCorto(p.firstName, p.lastName));
      const total = corto.current ? 600 : 3200;
      const inicio = performance.now();
      const paso = () => {
        const t = performance.now() - inicio;
        if (t >= total) {
          setRueda(l[i].displayName);
          setRevelados(i + 1);
          setGirando(false);
          return;
        }
        setRueda(nombres[Math.floor(Math.random() * nombres.length)]);
        // Frena: de 55 ms a ~300 ms entre nombre y nombre.
        timer.current = window.setTimeout(paso, 55 + 250 * (t / total) ** 2);
      };
      paso();
    },
    [participantes]
  );

  const siguiente = useCallback(() => {
    if (girando || sorteando) return;
    if (revelados < lista.length) revelar(revelados, lista);
  }, [girando, sorteando, revelados, lista, revelar]);

  const sortearAhora = async () => {
    setSorteando(true);
    const nuevos = (await onSortear()).filter((g) => !g.alternate);
    setSorteando(false);
    if (nuevos.length) {
      setLista(nuevos);
      revelar(0, nuevos);
    }
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
      else if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        siguiente();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [siguiente, onCerrar]);

  const actual = revelados > 0 ? lista[revelados - 1] : null;
  const termino = lista.length > 0 && revelados === lista.length && !girando;

  return createPortal(
    <div
      ref={raiz}
      className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-black text-white"
      style={{ backgroundImage: "radial-gradient(ellipse at top, rgba(242,92,38,0.35), transparent 60%)" }}
    >
      <button
        type="button"
        onClick={onCerrar}
        className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        aria-label="Cerrar pantalla"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center px-6 py-8 text-center">
        <img src={odiseaLogo} alt="ODISEA" className="mb-4 h-8 w-auto opacity-90 sm:h-10" />
        <p className="text-xs font-bold uppercase tracking-[0.35em] text-white/60 sm:text-sm">
          Sorteo{eventoNombre ? ` · ${eventoNombre}` : ""}
        </p>
        <h1 className="mt-2 font-sport text-4xl font-black uppercase leading-none sm:text-6xl">{sorteo.title}</h1>
        <p className="mt-3 flex items-center gap-2 text-lg font-bold text-celeste sm:text-2xl">
          <Gift className="h-6 w-6" /> {sorteo.winnersCount} ganadores
          {sorteo.prize ? ` · ${sorteo.prize} cada uno` : ""}
        </p>
        <p className="mt-1 text-xs text-white/50">Participan {participantes.length} personas anotadas · una chance cada una</p>

        {/* ─── La ruleta ─── */}
        <div className="my-8 flex min-h-[170px] w-full flex-col items-center justify-center rounded-3xl border-2 border-celeste/60 bg-white/5 px-4 py-6 sm:min-h-[220px]">
          {lista.length === 0 ? (
            <>
              <button
                type="button"
                disabled={!puedeSortear || sorteando}
                onClick={() => void sortearAhora()}
                className="flex min-h-[72px] items-center gap-3 rounded-full bg-celeste px-10 font-sport text-3xl font-black uppercase text-accent-foreground shadow-2xl transition-transform hover:scale-105 disabled:opacity-40 sm:text-4xl"
              >
                {sorteando && <Loader2 className="h-7 w-7 animate-spin" />} Sortear
              </button>
              {puedeSortear && cierraAlSortear && (
                <p className="mt-3 max-w-md text-sm text-white/60">
                  Estaba programado para el {fmtCierre(sorteo.closesAt)}. Al tocar Sortear se cierra la participación
                  ahora: entran los {participantes.length} anotados.
                </p>
              )}
            </>
          ) : girando || actual ? (
            <>
              <p className="text-sm font-bold uppercase tracking-[0.3em] text-white/60">
                {girando ? `Ganador #${revelados + 1}` : `Ganador #${actual!.position}`}
              </p>
              <p
                className={`mt-2 font-sport text-5xl font-black uppercase leading-none sm:text-8xl ${
                  girando ? "text-white/80" : "text-celeste"
                }`}
              >
                {girando ? rueda : actual!.displayName}
              </p>
            </>
          ) : (
            <p className="font-sport text-3xl font-black uppercase text-white/70 sm:text-5xl">¿Quién gana?</p>
          )}
        </div>

        {lista.length > 0 && !termino && (
          <button
            type="button"
            onClick={siguiente}
            disabled={girando}
            className="mb-8 min-h-[56px] rounded-full bg-white px-8 text-lg font-black uppercase tracking-wide text-black disabled:opacity-40"
          >
            {revelados === 0 ? "Revelar el primero" : "Siguiente ganador"}
          </button>
        )}
        {termino && (
          <p className="mb-8 font-sport text-3xl font-black uppercase text-celeste sm:text-5xl">¡Felicitaciones!</p>
        )}

        {/* ─── Los que ya salieron ─── */}
        {revelados > 0 && (
          <ol className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
            {lista.slice(0, girando ? revelados : revelados).map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-2.5 text-left">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-celeste font-black text-accent-foreground">
                  {g.position}
                </span>
                <span className="font-sport text-2xl font-black uppercase">{g.displayName}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-auto pt-6 text-[11px] text-white/40">Espacio o → para el siguiente · Esc para salir</p>
      </div>
    </div>,
    document.body
  );
};

export default PantallaSorteo;
