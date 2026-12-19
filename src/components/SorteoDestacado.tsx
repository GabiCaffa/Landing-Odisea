import { ArrowRight, Gift, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { fmtCierre, participacionAbierta, rutaDeSorteo, useAnotadosEnVivo, useSorteoDestacado } from "@/lib/sorteos";
import { playThud } from "@/lib/spookySound";

/**
 * Sorteo entre compradores (v58) en la primera pantalla: mientras se puede
 * participar invita a anotarse (con cuántos ya participan, el número al cargar:
 * el vivo es sólo de /sorteo); ya sorteado (hasta 3 días) lleva a los
 * ganadores (y entre el cierre y el sorteo dice "estamos sorteando"). Negro con borde de acento, como la votación: no es una promo de
 * precio. Sin sorteo, no se renderiza nada.
 *
 * `eventoId`: en la página de un evento, sólo se muestra si el sorteo es de
 * ESE evento, en versión de una línea.
 */
const SorteoDestacado = ({ eventoId }: { eventoId?: string }) => {
  const sorteo = useSorteoDestacado();
  const { events } = useAuth();
  const anotados = useAnotadosEnVivo(sorteo, false);
  if (!sorteo) return null;
  if (eventoId && sorteo.eventId !== eventoId) return null;

  const abierto = participacionAbierta(sorteo);
  const sorteado = sorteo.status === "drawn";
  const evento = events.find((e) => e.id === sorteo.eventId);
  const premio = `${sorteo.winnersCount} ${sorteo.winnersCount === 1 ? "ganador" : "ganadores"}${
    sorteo.prize ? ` de ${sorteo.prize}` : ""
  }`;

  if (eventoId) {
    if (!abierto) return null;
    return (
      <Link
        to={rutaDeSorteo(sorteo)}
        className="mb-3 flex items-center gap-2.5 rounded-xl bg-black px-3 py-2.5 text-white ring-2 ring-celeste"
      >
        <Gift className="h-5 w-5 flex-shrink-0 text-celeste" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-xs leading-snug">
          <b className="uppercase tracking-wide">Sorteo para los que compran:</b> {premio}. Con tu entrada, tocá
          Participar acá. Sorteamos el {fmtCierre(sorteo.closesAt)}.
        </span>
        <ArrowRight className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <Link
      to={rutaDeSorteo(sorteo)}
      onClick={playThud}
      className="mx-auto mb-3 flex min-h-[64px] w-full max-w-xl items-center gap-3 rounded-2xl bg-black px-4 py-3 text-left text-white shadow-lg ring-2 ring-celeste transition-transform active:scale-[0.99]"
    >
      <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-celeste text-accent-foreground">
        {abierto ? <Gift className="h-6 w-6" aria-hidden="true" /> : <Trophy className="h-6 w-6" aria-hidden="true" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[10px] font-bold uppercase tracking-[0.18em] opacity-70">
          Sorteo{evento ? ` · ${evento.name.trim()}` : ""}
        </span>
        <span className="line-clamp-2 font-sport text-xl font-black uppercase leading-[1.05] tracking-wide">
          {abierto ? premio : sorteado ? "Ya salieron los ganadores" : "Cerró la participación"}
        </span>
        <span className="block text-xs font-bold">
          {abierto
            ? `${anotados ? `${anotados.toLocaleString("es-UY")} ya participan · ` : ""}Tocá y participá hasta el ${fmtCierre(sorteo.closesAt)}`
            : sorteado
              ? "Mirá si ganaste"
              : `${premio}. Estamos sorteando: los ganadores salen acá`}
        </span>
      </span>
      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-celeste text-accent-foreground">
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </Link>
  );
};

export default SorteoDestacado;
