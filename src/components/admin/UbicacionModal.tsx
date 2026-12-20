import { CheckCircle2, ExternalLink, Loader2, MapPin } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ConfirmDialog";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { AdminEvent, formatEventDate } from "@/contexts/AuthContext";
import type { TicketDelivery } from "@/lib/deliveries";
import { fetchUbicacion, pedirEnvioUbicacion, type UbicacionEvento } from "@/lib/ubicaciones";
import { armarMailUbicacion, destinatariosUbicacion, linkMaps } from "../../../api/_ubicacion.js";

/**
 * Mandar la ubicación del evento por mail (v62) a los que tienen entrada: pagos
 * confirmados (Por enviar y Enviadas) e invitaciones, un mail por email.
 *
 * La ubicación se carga en el formulario del evento; acá se ve cómo queda el
 * mail, se manda una prueba y se manda a los que faltan. "Faltan" son los que
 * nunca la recibieron: los que compran después se suman y se les manda con el
 * mismo botón. Si la ubicación cambió, "Reenviar a todos" se la manda de nuevo
 * a cada uno (una sola vez, aunque el envío se haga en varias partes).
 */
const UbicacionModal = ({
  evento,
  ventas,
  onClose,
  onListo,
}: {
  evento: AdminEvent;
  /** Las ventas de ESTE evento (las ya cargadas en Ventas). */
  ventas: TicketDelivery[];
  onClose: () => void;
  /** Se mandó algo: recargar la lista para tener las marcas al día. */
  onListo: () => void;
}) => {
  const confirm = useConfirm();
  const [ubic, setUbic] = useState<UbicacionEvento | null>(null);
  const [estado, setEstado] = useState<"cargando" | "lista" | string>("cargando");
  const [mandando, setMandando] = useState<null | "prueba" | "faltan" | "todos">(null);
  const [avance, setAvance] = useState(0);
  // Los ya mandados en esta sesión del modal (la lista de afuera se recarga al cerrar).
  const [mandadosAhora, setMandadosAhora] = useState<Set<string>>(new Set());

  useEffect(() => {
    let vivo = true;
    fetchUbicacion(evento.id)
      .then((u) => {
        if (!vivo) return;
        setUbic(u && u.lugar.trim() ? u : null);
        setEstado("lista");
      })
      .catch((e: Error) => vivo && setEstado(e.message));
    return () => {
      vivo = false;
    };
  }, [evento.id]);

  const personas = useMemo(
    () =>
      destinatariosUbicacion(
        ventas.map((v) => ({
          id: v.id,
          email: v.email,
          first_name: v.firstName,
          status: v.status,
          ubicacion_mail_at: v.ubicacionMailAt ?? null,
        }))
      ).map((p) => ({ ...p, recibida: p.recibida || mandadosAhora.has(p.email) })),
    [ventas, mandadosAhora]
  );
  const faltan = personas.filter((p) => !p.recibida);
  const recibieron = personas.length - faltan.length;
  const sinConfirmar = ventas.filter((v) => v.status === "por_confirmar" || v.status === "vencido").length;

  const mail = useMemo(
    () =>
      ubic
        ? armarMailUbicacion({
            nombre: faltan[0]?.nombre || personas[0]?.nombre || "Juan",
            evento: evento.name,
            fecha: evento.date,
            flyer: evento.image || null,
            lugar: ubic.lugar,
            mapsUrl: ubic.mapsUrl || null,
            indicaciones: ubic.indicaciones || null,
          })
        : null,
    [ubic, evento, faltan, personas]
  );

  const prueba = async () => {
    setMandando("prueba");
    const r = await pedirEnvioUbicacion({ eventId: evento.id, prueba: true });
    setMandando(null);
    if (r.error) toast.error(r.error);
    else toast.success(`Te mandamos la prueba a ${r.prueba}`);
  };

  /** Manda en partes hasta que no quede nadie (el servidor corta cada ~40 s). */
  const enviar = async (modo: "faltan" | "todos") => {
    const n = modo === "faltan" ? faltan.length : personas.length;
    const ok = await confirm({
      title: modo === "faltan" ? "Mandar la ubicación" : "Reenviar la ubicación a todos",
      description:
        modo === "faltan"
          ? `Le llega un mail con la ubicación de ${evento.name} a ${n} persona${n === 1 ? "" : "s"}.`
          : `Le llega OTRA VEZ el mail con la ubicación a las ${n} personas con entrada, también a las ${recibieron} que ya la recibieron. Usalo si la ubicación cambió.`,
      confirmText: modo === "faltan" ? `Mandar a ${n}` : `Reenviar a ${n}`,
    });
    if (!ok) return;
    setMandando(modo);
    setAvance(0);
    const desde = modo === "todos" ? new Date().toISOString() : undefined;
    let total = 0;
    for (;;) {
      const r = await pedirEnvioUbicacion({ eventId: evento.id, reenviar: modo === "todos", desde });
      total += r.enviados ?? 0;
      setAvance(total);
      if (r.error) {
        toast.error(total ? `Se mandaron ${total}, pero se cortó: ${r.error}` : r.error);
        break;
      }
      if (!r.restantes) {
        toast.success(total ? `Ubicación mandada a ${total} persona${total === 1 ? "" : "s"}` : "No quedaba nadie por mandar");
        break;
      }
    }
    setMandando(null);
    if (total) {
      // Lo que salió se marca acá mismo; la lista de afuera se recarga.
      setMandadosAhora(new Set(personas.map((p) => p.email)));
      onListo();
    }
  };

  const boton =
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors";

  const pie =
    estado === "lista" && ubic ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          onClick={() => void prueba()}
          disabled={!!mandando}
          className={`${boton} border border-border hover:bg-secondary disabled:opacity-50`}
        >
          {mandando === "prueba" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Mandarme una prueba
        </button>
        {recibieron > 0 && (
          <button
            onClick={() => void enviar("todos")}
            disabled={!!mandando}
            className={`${boton} border border-border hover:bg-secondary disabled:opacity-50`}
          >
            {mandando === "todos" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Reenviar a todos
          </button>
        )}
        <button
          onClick={() => void enviar("faltan")}
          disabled={!!mandando || faltan.length === 0}
          className="btn-celeste min-h-[44px] px-6 disabled:opacity-50"
        >
          {mandando === "faltan" ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Mandando… {avance > 0 ? avance : ""}
            </>
          ) : faltan.length === 0 ? (
            "Ya la recibieron todos"
          ) : (
            `Mandar a ${faltan.length}`
          )}
        </button>
      </div>
    ) : undefined;

  return (
    <ModalAdmin
      titulo="Ubicación por mail"
      subtitulo={`${evento.name} · ${formatEventDate(evento.date)}`}
      onClose={() => (mandando ? undefined : onClose())}
      ancho="2xl"
      pie={pie}
    >
      {estado === "cargando" ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando la ubicación…
        </p>
      ) : estado !== "lista" ? (
        <p className="text-sm text-charrua">{estado}</p>
      ) : !ubic ? (
        <div className="space-y-2 text-sm">
          <p>Este evento todavía no tiene la ubicación cargada.</p>
          <p className="text-muted-foreground">
            Cargala en <b>Eventos → Editar</b>, en "Ubicación para los que tienen entrada", guardá y volvé acá.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3 border border-border p-3">
            <MapPin className="mt-0.5 h-5 w-5 flex-shrink-0 text-celeste" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{ubic.lugar}</p>
              {ubic.indicaciones && (
                <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">{ubic.indicaciones}</p>
              )}
              <a
                href={linkMaps(ubic.mapsUrl, ubic.lugar) ?? "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-celeste-deep underline"
              >
                {ubic.mapsUrl ? "Abrir el link de Maps" : "Ver la búsqueda en Maps (no hay link cargado)"}
                <ExternalLink className="h-3 w-3" />
              </a>
              <p className="mt-2 text-[11px] text-muted-foreground">Para cambiarla: Eventos → Editar.</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="border border-border p-2">
              <p className="font-sport text-2xl font-black">{personas.length}</p>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">con entrada</p>
            </div>
            <div className="border border-border p-2">
              <p className="font-sport text-2xl font-black text-green-600">{recibieron}</p>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">ya la recibieron</p>
            </div>
            <div className="border border-border p-2">
              <p className="font-sport text-2xl font-black text-celeste">{faltan.length}</p>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">faltan</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Le llega a los que tienen el pago confirmado (Por enviar y Enviadas) y a los invitados, un mail por persona.
            {sinConfirmar > 0 &&
              (sinConfirmar === 1
                ? " El pedido por confirmar no la recibe hasta que se confirme el pago: después, este botón se la manda."
                : ` Los ${sinConfirmar} pedidos por confirmar no la reciben hasta que se confirme el pago: después, este botón se la manda a los que falten.`)}
          </p>
          {faltan.length === 0 && personas.length > 0 && (
            <p className="flex items-center gap-2 text-xs text-green-700">
              <CheckCircle2 className="h-4 w-4" /> Todos los que tienen entrada ya la recibieron.
            </p>
          )}

          {mail && (
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider">
                Así se ve · <span className="font-normal normal-case text-muted-foreground">{mail.asunto}</span>
              </p>
              <iframe
                title="Vista previa del mail"
                sandbox=""
                srcDoc={mail.html}
                className="h-[420px] w-full rounded-md border border-border bg-white"
              />
            </div>
          )}
        </div>
      )}
    </ModalAdmin>
  );
};

export default UbicacionModal;
