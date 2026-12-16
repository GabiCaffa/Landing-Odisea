import { AlertTriangle, Copy } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { TicketDelivery } from "@/lib/deliveries";
import { Moneda, fmtPrecio } from "@/lib/moneda";
import { estadoDePedido, mismoPedido, resumirRepetidos, yaConfirmado } from "@/lib/pedidosRepetidos";

/**
 * Pedidos repetidos en Entregas: el cartel de cada fila y la pregunta antes de
 * confirmar el pago. La lógica vive en `src/lib/pedidosRepetidos.ts`.
 */

const hace = (iso: string) => {
  const h = Math.max(0, (Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return "hace menos de 1 h";
  if (h < 48) return `hace ${Math.floor(h)} h`;
  return `hace ${Math.floor(h / 24)} días`;
};

const entradas = (n: number) => `${n} entrada${n === 1 ? "" : "s"}`;

/** "#K7Q2XM" o, para una venta cargada a mano, "a mano". */
const numero = (d: TicketDelivery) => (d.orderCode ? `#${d.orderCode}` : "a mano");

/** Una línea por cada otro pedido: número, cantidad, total, estado y QR. */
const LineaOtro = ({ o, este, moneda }: { o: TicketDelivery; este: TicketDelivery; moneda: Moneda }) => {
  const igual = mismoPedido(o, este);
  return (
    <li className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${yaConfirmado(o) ? "text-charrua" : ""}`}>
      <span className="font-mono font-semibold">{numero(o)}</span>
      <span>
        · {entradas(o.quantity)} · {fmtPrecio(o.value, moneda)} · {estadoDePedido(o)}
        {o.entradasMailAt ? ` · QR mandados ${hace(o.entradasMailAt)}` : ` · ${hace(o.createdAt)}`}
      </span>
      {igual && (
        <span className="rounded bg-amber-500/20 px-1 text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
          igual a éste
        </span>
      )}
    </li>
  );
};

/**
 * El cartel en la fila. Ámbar si hay otros pedidos; rojo si éste está sin
 * confirmar y alguno de los otros ya se confirmó (el caso de mandar QR de más).
 */
export const AvisoRepetidos = ({
  d,
  otros,
  moneda,
}: {
  d: TicketDelivery;
  otros: TicketDelivery[] | undefined;
  moneda: Moneda;
}) => {
  if (!otros || otros.length === 0) return null;
  const r = resumirRepetidos(d, otros);
  const grave = !yaConfirmado(d) && r.confirmados > 0;
  return (
    <div
      className={`mt-1.5 rounded-md border px-2 py-1.5 text-xs ${
        grave ? "border-charrua/50 bg-charrua/10" : "border-amber-500/40 bg-amber-500/10"
      }`}
    >
      <p className={`flex items-center gap-1 font-semibold ${grave ? "text-charrua" : "text-amber-800 dark:text-amber-300"}`}>
        <Copy className="h-3.5 w-3.5 flex-shrink-0" aria-hidden />
        Tiene {r.total} pedidos para este evento
        {grave ? ` · ${r.confirmados === 1 ? "uno ya está confirmado" : `${r.confirmados} ya están confirmados`}` : ""}
      </p>
      <ul className="mt-0.5 space-y-0.5 text-foreground">
        {otros.map((o) => (
          <LineaOtro key={o.id} o={o} este={d} moneda={moneda} />
        ))}
      </ul>
    </div>
  );
};

export type RespuestaRepetido = "otra" | "misma" | null;

export interface PreguntaRepetido {
  pedido: TicketDelivery;
  otros: TicketDelivery[];
  moneda: Moneda;
  /** El evento manda QR por mail al confirmar (v59). */
  ticketera: boolean;
  tieneComprobante: boolean;
}

/**
 * La pregunta antes de confirmar el pago de un pedido que tiene otros de la
 * misma persona para el mismo evento. Reemplaza al "¿Viste el comprobante?" de
 * siempre: confirmar desde acá también es decir que se vio el comprobante.
 */
export const ConfirmarRepetidoDialog = ({
  pregunta,
  onResponder,
}: {
  pregunta: PreguntaRepetido | null;
  onResponder: (r: RespuestaRepetido) => void;
}) => {
  const p = pregunta;
  const r = p ? resumirRepetidos(p.pedido, p.otros) : null;
  // "Es la misma" lo pasa a Carritos abandonados: sólo se puede desde Por confirmar.
  const puedeAbandonar = p?.pedido.status === "por_confirmar";
  return (
    <AlertDialog open={Boolean(p)} onOpenChange={(abierto) => !abierto && onResponder(null)}>
      {p && r && (
        <AlertDialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto rounded-2xl border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 font-display text-2xl tracking-wide text-tinta">
              <AlertTriangle className="h-6 w-6 flex-shrink-0 text-charrua" aria-hidden />
              ¿Es otra compra?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-left text-sm text-muted-foreground">
                <p>
                  <b className="text-foreground">
                    {p.pedido.firstName} {p.pedido.lastName}
                  </b>{" "}
                  tiene {r.total} pedidos para este evento. Estás por confirmar el{" "}
                  <b className="font-mono text-foreground">{numero(p.pedido)}</b>:{" "}
                  {entradas(p.pedido.quantity)} por {fmtPrecio(p.pedido.value, p.moneda)}.
                </p>
                <div className="rounded-md border border-border bg-secondary/40 p-2.5 text-xs">
                  <p className="mb-1 font-semibold uppercase tracking-wider text-muted-foreground">Los otros</p>
                  <ul className="space-y-1">
                    {p.otros.map((o) => (
                      <LineaOtro key={o.id} o={o} este={p.pedido} moneda={p.moneda} />
                    ))}
                  </ul>
                </div>
                {r.confirmados > 0 && (
                  <p className="font-semibold text-charrua">
                    {r.confirmados === 1 ? "Uno ya tiene el pago confirmado" : `${r.confirmados} ya tienen el pago confirmado`}
                    {r.conQr > 0 ? ` y ${r.conQr === 1 ? "ya recibió" : "ya recibieron"} los QR` : ""}. Fijate que haya
                    un comprobante aparte para éste.
                  </p>
                )}
                {p.ticketera && (
                  <p className="font-semibold text-foreground">
                    Este evento tiene ticketera: si confirmás y después le mandás los QR, son {p.pedido.quantity} QR más, y cada uno deja pasar a una persona.
                  </p>
                )}
                <p>
                  Confirmá sólo si viste un comprobante por este pedido.
                  {p.tieneComprobante ? "" : " Éste no tiene comprobante cargado."} Si es el mismo pedido armado dos
                  veces, pasalo a Carritos abandonados: no se borra ni se le manda nada.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-2 sm:space-x-0">
            <button type="button" autoFocus className="btn-techno-outline" onClick={() => onResponder(null)}>
              Cancelar
            </button>
            {puedeAbandonar && (
              <button type="button" className="btn-techno-outline" onClick={() => onResponder("misma")}>
                Es la misma: a Carritos abandonados
              </button>
            )}
            <button type="button" className="btn-techno" onClick={() => onResponder("otra")}>
              Es otra compra: confirmar
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
};
