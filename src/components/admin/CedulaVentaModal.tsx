import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CampoComprobante, type ComprobanteValor } from "@/components/admin/Comprobante";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { getComprobanteUrl, removeComprobante } from "@/lib/comprobantes";
import { guardarCedula } from "@/lib/deliveries";
import type { Destinatario } from "@/lib/whatsappVarios";
import { textoEntradas } from "@/lib/whatsappVarios";

/**
 * La foto de la cédula de un comprador (v67), cargada desde "Mensaje por
 * WhatsApp" cuando la persona la manda. Se pega con Ctrl+V desde WhatsApp Web
 * (o se arrastra, o se elige) y se guarda en todas sus ventas de la lista.
 *
 * Bucket privado `comprobantes`, carpeta `cedulas/`: sólo el staff, con URLs
 * firmadas de 5 minutos. Mismo manejo de archivos que la devolución (v51): lo
 * que se sube y no se guarda se borra al cerrar, y el reemplazado se borra
 * DESPUÉS de guardar.
 */
const CedulaVentaModal = ({
  persona,
  edadMinima,
  onClose,
  onGuardado,
}: {
  persona: Destinatario;
  /** "VIP +30" → 30: sólo para el texto de la casilla. */
  edadMinima: number | null;
  onClose: () => void;
  onGuardado: () => void | Promise<void>;
}) => {
  const original = persona.cedula;
  const [foto, setFoto] = useState<ComprobanteValor | null>(original ? { path: original, tipo: original } : null);
  const [comprobada, setComprobada] = useState(persona.comprobada);
  const [guardando, setGuardando] = useState(false);
  const subidos = useRef(new Set<string>());
  const guardado = useRef(false);

  useEffect(() => {
    if (!original) return;
    let vivo = true;
    void getComprobanteUrl(original).then((r) => {
      if (vivo && r.ok && r.url) setFoto((c) => (c?.path === original ? { ...c, previewUrl: r.url } : c));
    });
    return () => {
      vivo = false;
    };
  }, [original]);

  const cerrar = () => {
    if (!guardado.current) for (const p of subidos.current) void removeComprobante(p);
    onClose();
  };

  const guardar = async () => {
    const final = foto?.path ?? null;
    setGuardando(true);
    const r = await guardarCedula(persona.ventaIds, {
      foto: final !== original ? final : undefined,
      comprobada,
    });
    setGuardando(false);
    if (!r.ok) return toast.error(r.error ?? "No se pudo guardar la cédula");
    guardado.current = true;
    for (const p of subidos.current) if (p !== final) void removeComprobante(p);
    if (original && original !== final) void removeComprobante(original);
    toast.success(comprobada ? "Cédula guardada y edad comprobada" : "Cédula guardada");
    await onGuardado();
    onClose();
  };

  return (
    <ModalAdmin
      titulo="Cédula"
      subtitulo={`${persona.nombre} · ${textoEntradas(persona.entradas)}`}
      onClose={() => (guardando ? undefined : cerrar())}
      ancho="lg"
      pie={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={cerrar} disabled={guardando} className="btn-techno-outline">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void guardar()}
            disabled={guardando}
            className="btn-celeste disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <CampoComprobante
          etiqueta="Foto de la cédula"
          pegar="Pegá la foto con Ctrl+V"
          adjunto="Cédula adjunta"
          ayuda="En WhatsApp Web: click derecho en la foto que te mandó → Copiar imagen. También podés arrastrarla o tocar acá para elegirla."
          carpeta="cedulas"
          valor={foto}
          onChange={(v) => {
            if (v) subidos.current.add(v.path);
            setFoto(v);
          }}
        />
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 border border-border px-3 py-2 text-sm">
          <input
            type="checkbox"
            checked={comprobada}
            onChange={(e) => setComprobada(e.target.checked)}
            className="h-5 w-5 accent-[hsl(var(--celeste))]"
          />
          <span>
            <b>Edad comprobada</b>
            <span className="block text-xs text-muted-foreground">
              {edadMinima
                ? `Miré la fecha de nacimiento y tiene ${edadMinima} años o más.`
                : "Miré la fecha de nacimiento y le da la edad del sector."}
            </span>
          </span>
        </label>
        {persona.ventaIds.length > 1 && (
          <p className="text-xs text-muted-foreground">
            Se guarda en sus {persona.ventaIds.length} compras de este evento.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          La foto queda privada: sólo la ve el staff con acceso a las ventas.
        </p>
      </div>
    </ModalAdmin>
  );
};

export default CedulaVentaModal;
