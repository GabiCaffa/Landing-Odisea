import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { CampoComprobante, type ComprobanteValor } from "@/components/admin/Comprobante";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import { getComprobanteUrl, removeComprobante } from "@/lib/comprobantes";
import { marcarDevuelta, type TicketDelivery } from "@/lib/deliveries";
import { avisoDevolucionHecha, pedirDatosDevolucion } from "@/lib/devolucionMessage";
import { fmtPrecio, type Moneda } from "@/lib/moneda";
import { whatsappUrl } from "@/lib/ventaMessage";

/**
 * Marcar una venta como devuelta (v50), o corregir una que ya lo está. Pide
 * cuánto se devolvió (por defecto el total), una nota de cómo (a qué cuenta,
 * quién transfirió) y el **comprobante de la transferencia** (v51), que queda
 * en la venta. Antes de devolver, el botón de WhatsApp le pide al cliente los
 * datos de su cuenta; después, le avisa que ya se le transfirió.
 *
 * El comprobante se sube al elegirlo (como en Cargar ventas): lo que se subió y
 * no se guardó se borra al cerrar, y el que se reemplaza o se quita se borra
 * recién DESPUÉS de guardar, para no perder la prueba si el guardado falla.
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
  const yaDevuelta = venta.status === "devuelto";
  const original = venta.refundReceiptPath ?? null;
  const [monto, setMonto] = useState(String(yaDevuelta ? venta.refundAmount ?? venta.value : venta.value));
  const [nota, setNota] = useState(yaDevuelta ? venta.refundNote ?? "" : "");
  const [comprobante, setComprobante] = useState<ComprobanteValor | null>(
    original ? { path: original, tipo: original } : null
  );
  const [guardando, setGuardando] = useState(false);
  const [hecho, setHecho] = useState(false);
  // Lo subido en este modal: si no termina guardado, se borra al cerrar.
  const subidos = useRef(new Set<string>());
  const guardado = useRef(false);

  // El que ya estaba guardado se ve con una URL firmada (5 min), igual que en Entregas.
  useEffect(() => {
    if (!original) return;
    let vivo = true;
    void getComprobanteUrl(original).then((r) => {
      if (vivo && r.ok && r.url) {
        setComprobante((c) => (c?.path === original ? { ...c, previewUrl: r.url } : c));
      }
    });
    return () => {
      vivo = false;
    };
  }, [original]);

  const cerrar = () => {
    if (!guardado.current) for (const p of subidos.current) void removeComprobante(p);
    onClose();
  };

  const montoNum = Number(monto.replace(/\./g, "").replace(",", "."));
  const valido = Number.isFinite(montoNum) && montoNum >= 0;
  const datos = { nombre: venta.firstName, evento: eventName, monto: valido ? montoNum : venta.value, moneda };

  const guardar = async () => {
    if (!valido) return;
    const final = comprobante?.path ?? null;
    setGuardando(true);
    const r = await marcarDevuelta(venta.id, {
      monto: montoNum,
      nota,
      // Sólo si cambió: sin v51, una devolución sin comprobante se guarda igual.
      comprobante: final !== original ? final : undefined,
    });
    setGuardando(false);
    if (!r.ok) return toast.error(r.error ?? "No se pudo guardar la devolución");
    guardado.current = true;
    // Lo que quedó afuera: subidas descartadas y el anterior, si se reemplazó o se quitó.
    for (const p of subidos.current) if (p !== final) void removeComprobante(p);
    if (original && original !== final) void removeComprobante(original);
    if (yaDevuelta) {
      toast.success("Devolución actualizada");
      await onHecho();
      onClose();
      return;
    }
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
      titulo={hecho ? "Devolución anotada" : yaDevuelta ? "La devolución" : "Devolver la plata"}
      subtitulo={`${venta.firstName} ${venta.lastName} · ${eventName}`}
      onClose={cerrar}
      ancho="lg"
      pie={
        hecho ? (
          <div className="flex flex-wrap justify-end gap-2">
            {linkHecha && (
              <a href={linkHecha} target="_blank" rel="noopener noreferrer" className={`${boton} bg-green-600 text-white hover:bg-green-700`}>
                <WhatsAppIcon className="h-4 w-4" /> Avisarle que ya se devolvió
              </a>
            )}
            <button onClick={cerrar} className={`${boton} border border-border hover:bg-secondary`}>
              Listo
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={cerrar} className={`${boton} border border-border hover:bg-secondary`}>
              Cancelar
            </button>
            <button
              onClick={() => void guardar()}
              disabled={!valido || guardando}
              className={`${boton} bg-foreground text-background disabled:opacity-50`}
            >
              {guardando ? "Guardando..." : yaDevuelta ? "Guardar" : "Ya la devolví"}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4 px-4 py-4 sm:px-6">
        {hecho ? (
          <p className="text-sm">
            Quedó anotado que se devolvieron <b>{fmtPrecio(montoNum, moneda)}</b>
            {comprobante ? ", con el comprobante" : ""}. La venta pasó a "Devueltas" y ya no cuenta como venta. Si fue
            un error, se puede deshacer desde ahí.
          </p>
        ) : (
          <>
            <div className="rounded-lg border border-border p-3 text-sm">
              <p>
                Pagó <b>{fmtPrecio(venta.value, moneda)}</b> por {venta.quantity} entrada{venta.quantity === 1 ? "" : "s"}.
              </p>
              {yaDevuelta ? null : venta.phone ? (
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
            <CampoComprobante
              etiqueta="Comprobante de la devolución"
              ayuda="La captura o el PDF de la transferencia que le hiciste. Pegalo con Ctrl+V, arrastralo o tocá acá para elegirlo."
              valor={comprobante}
              onChange={(v) => {
                if (v) subidos.current.add(v.path);
                setComprobante(v);
              }}
            />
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
