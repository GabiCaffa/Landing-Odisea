import { useState } from "react";
import { toast } from "sonner";
import ModalAdmin from "@/components/admin/ModalAdmin";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import { marcarDevuelta, type TicketDelivery } from "@/lib/deliveries";
import { avisoDevolucionHecha, pedirDatosDevolucion } from "@/lib/devolucionMessage";
import { fmtPrecio, type Moneda } from "@/lib/moneda";
import { whatsappUrl } from "@/lib/ventaMessage";

/**
 * Marcar una venta como devuelta (v50). Pide cuánto se devolvió (por defecto el
 * total) y una nota de cómo (a qué cuenta, quién transfirió), que queda en la
 * venta. Antes de devolver, el botón de WhatsApp le pide al cliente los datos
 * de su cuenta; después, le avisa que ya se le transfirió.
 *
 * Nunca transfiere nada: sólo deja anotado lo que el staff hizo en el banco.
 */
const DevolucionModal = ({
  venta,
  eventName,
  moneda,
  onClose,
  onHecho,
}: {
  venta: TicketDelivery;
  eventName: string;
  moneda: Moneda;
  onClose: () => void;
  onHecho: () => void | Promise<void>;
}) => {
  const [monto, setMonto] = useState(String(venta.value));
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [hecho, setHecho] = useState(false);
  const montoNum = Number(monto.replace(/\./g, "").replace(",", "."));
  const valido = Number.isFinite(montoNum) && montoNum >= 0;
  const datos = { nombre: venta.firstName, evento: eventName, monto: valido ? montoNum : venta.value, moneda };

  const guardar = async () => {
    if (!valido) return;
    setGuardando(true);
    const r = await marcarDevuelta(venta.id, { monto: montoNum, nota });
    setGuardando(false);
    if (!r.ok) return toast.error(r.error ?? "No se pudo marcar la devolución");
    toast.success("Marcada como devuelta");
    setHecho(true);
    await onHecho();
  };

  const linkPedir = whatsappUrl(venta.phone, pedirDatosDevolucion(datos));
  const linkHecha = whatsappUrl(venta.phone, avisoDevolucionHecha(datos));
  const boton =
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors";

  return (
    <ModalAdmin
      titulo={hecho ? "Devolución anotada" : "Devolver la plata"}
      subtitulo={`${venta.firstName} ${venta.lastName} · ${eventName}`}
      onClose={onClose}
      ancho="lg"
      pie={
        hecho ? (
          <div className="flex flex-wrap justify-end gap-2">
            {linkHecha && (
              <a href={linkHecha} target="_blank" rel="noopener noreferrer" className={`${boton} bg-green-600 text-white hover:bg-green-700`}>
                <WhatsAppIcon className="h-4 w-4" /> Avisarle que ya se devolvió
              </a>
            )}
            <button onClick={onClose} className={`${boton} border border-border hover:bg-secondary`}>
              Listo
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={onClose} className={`${boton} border border-border hover:bg-secondary`}>
              Cancelar
            </button>
            <button
              onClick={() => void guardar()}
              disabled={!valido || guardando}
              className={`${boton} bg-foreground text-background disabled:opacity-50`}
            >
              {guardando ? "Guardando..." : "Ya la devolví"}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4 px-4 py-4 sm:px-6">
        {hecho ? (
          <p className="text-sm">
            Quedó anotado que se devolvieron <b>{fmtPrecio(montoNum, moneda)}</b>. La venta pasó a "Devueltas" y ya no cuenta
            como venta. Si fue un error, se puede deshacer desde ahí.
          </p>
        ) : (
          <>
            <div className="rounded-lg border border-border p-3 text-sm">
              <p>
                Pagó <b>{fmtPrecio(venta.value, moneda)}</b> por {venta.quantity} entrada{venta.quantity === 1 ? "" : "s"}.
              </p>
              {venta.phone ? (
                <a
                  href={linkPedir ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-green-700 hover:underline"
                >
                  <WhatsAppIcon className="h-4 w-4" /> Pedirle los datos de su cuenta por WhatsApp
                </a>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">
                  No tiene teléfono cargado: escribile a {venta.email} para pedirle los datos de su cuenta.
                </p>
              )}
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider">Cuánto se devolvió</span>
              <input
                inputMode="decimal"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                className="input-techno w-full"
              />
              {!valido && <span className="text-xs text-destructive">Poné un monto válido.</span>}
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider">Cómo se devolvió (opcional)</span>
              <textarea
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                rows={3}
                placeholder="Ej.: transferido a su cuenta BROU desde la cuenta de Gabriel"
                className="input-techno w-full"
              />
            </label>
            <p className="text-xs text-muted-foreground">
              Esto sólo anota la devolución: la transferencia se hace desde el banco.
            </p>
          </>
        )}
      </div>
    </ModalAdmin>
  );
};

export default DevolucionModal;
