import { AlertTriangle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ConfirmDialog";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { AdminEvent, formatEventDate } from "@/contexts/AuthContext";
import { createDelivery, type TicketDelivery } from "@/lib/deliveries";
import { fueraDeVenta } from "@/lib/eventoEstado";
import { MAX_POR_PERSONA, parsearInvitados, totalQr, type Invitado } from "@/lib/invitaciones";
import { mandarEntradas } from "@/lib/ticketera";

/**
 * Invitaciones (v61): mandar QR por mail a gente que no compró.
 *
 * Se elige un evento con ticketera, se pega la lista (un mail por renglón, con
 * nombre y cantidad si se quiere) y se manda. Por cada invitado se crea una
 * fila de ventas con `origin = 'invitacion'` y $0, y sale el mismo mail de la
 * ticketera con un QR por entrada ("Tus invitaciones para…"). En la Puerta se
 * ven como "Invitación". No suman a la recaudación, no gastan lote ni entran a
 * los sorteos.
 *
 * Se mandan de a uno y en orden: si uno falla, se sigue con los demás y al
 * final se ve quién no recibió. Uno que ya se creó pero cuyo mail falló queda
 * en Por enviar con "Mandar QR", como cualquier venta.
 */

// `id`: la invitación ya se creó; si el mail falló, reintentar sólo vuelve a
// mandar el mail (no crea otra).
type Estado =
  | { tipo: "mandando"; id?: string }
  | { tipo: "ok"; id: string }
  | { tipo: "error"; msg: string; id?: string };

const InvitacionesModal = ({
  events,
  existing,
  onClose,
  onListo,
}: {
  events: AdminEvent[];
  /** Las ventas cargadas: para avisar a quién ya se invitó a ese evento. */
  existing: TicketDelivery[];
  onClose: () => void;
  /** Se mandó al menos una: recargar la lista. */
  onListo: () => void;
}) => {
  const confirm = useConfirm();
  // El día de HOY en hora local (toISOString pasa a UTC y desde las 21:00 da mañana).
  const ahora = new Date();
  const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
  // Sólo los eventos con ticketera que no pasaron ni se cancelaron.
  const eventos = useMemo(
    () =>
      events
        .filter((e) => e.ticketera && !fueraDeVenta(e.status) && e.date.slice(0, 10) >= hoy)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [events, hoy],
  );
  const [eventoId, setEventoId] = useState(eventos[0]?.id ?? "");
  const [porDefecto, setPorDefecto] = useState(1);
  const [texto, setTexto] = useState("");
  const [nota, setNota] = useState("");
  const [estados, setEstados] = useState<Record<string, Estado>>({});
  const [mandando, setMandando] = useState(false);

  const lista = useMemo(() => parsearInvitados(texto, porDefecto), [texto, porDefecto]);
  const evento = eventos.find((e) => e.id === eventoId);

  // Ya invitados a este evento (por mail): no se bloquea, se avisa.
  const yaInvitados = useMemo(() => {
    const s = new Set<string>();
    for (const d of existing) {
      if (d.eventId === eventoId && d.origin === "invitacion") s.add(d.email.trim().toLowerCase());
    }
    return s;
  }, [existing, eventoId]);

  const pendientes = lista.invitados.filter((i) => estados[i.email]?.tipo !== "ok");
  const terminado = lista.invitados.length > 0 && pendientes.length === 0;

  const cerrar = async () => {
    if (mandando) return;
    if (pendientes.length > 0 && texto.trim() && Object.keys(estados).length === 0) {
      const ok = await confirm({
        title: "¿Cerrar sin mandar?",
        description: "Se pierde la lista que pegaste.",
        confirmText: "Cerrar",
      });
      if (!ok) return;
    }
    onClose();
  };

  const mandar = async () => {
    if (!evento || pendientes.length === 0) return;
    const repetidos = pendientes.filter((i) => yaInvitados.has(i.email)).length;
    const qr = totalQr(pendientes);
    const ok = await confirm({
      title: `¿Mandar ${pendientes.length} invitaci${pendientes.length === 1 ? "ón" : "ones"}?`,
      description: `Salen ${qr} QR por mail para ${evento.name} (${formatEventDate(evento.date)}). Cada QR deja pasar a una persona.${
        repetidos ? ` ${repetidos} ya tenía${repetidos === 1 ? "" : "n"} una invitación para este evento: les llega otra aparte.` : ""
      }`,
      confirmText: "Mandar",
    });
    if (!ok) return;

    setMandando(true);
    let enviados = 0;
    for (const inv of pendientes) {
      const previo = estados[inv.email]?.id;
      setEstados((s) => ({ ...s, [inv.email]: { tipo: "mandando", id: previo } }));
      const r = await mandarUno(inv, previo);
      setEstados((s) => ({ ...s, [inv.email]: r }));
      if (r.tipo === "ok") enviados++;
      // Si falta la migración no tiene sentido seguir: va a fallar igual en todos.
      if (r.tipo === "error" && /v61/.test(r.msg)) break;
    }
    setMandando(false);
    if (enviados) {
      onListo();
      toast.success(`${enviados} invitaci${enviados === 1 ? "ón mandada" : "ones mandadas"}`);
    }
  };

  const mandarUno = async (inv: Invitado, idPrevio?: string): Promise<Estado> => {
    const id = idPrevio ?? (await crear(inv));
    if (typeof id !== "string") return id;
    try {
      await mandarEntradas(id);
      return { tipo: "ok", id };
    } catch (e) {
      return {
        tipo: "error",
        id,
        msg: `${e instanceof Error ? e.message : String(e)} Quedó en Por enviar: tocá Mandar de nuevo acá o "Mandar QR" en la lista.`,
      };
    }
  };

  const crear = async (inv: Invitado): Promise<string | Estado> => {
    const creada = await createDelivery({
      eventId: eventoId,
      firstName: inv.nombre,
      lastName: inv.apellido,
      email: inv.email,
      quantity: inv.cantidad,
      value: 0,
      notes: nota.trim() ? `Invitación · ${nota.trim()}` : "Invitación",
      origin: "invitacion",
    });
    if (!creada.ok || !creada.id) return { tipo: "error", msg: creada.error ?? "No se pudo crear" };
    return creada.id;
  };

  const boton =
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors";
  const etiqueta = "text-xs font-bold uppercase tracking-wider";

  if (eventos.length === 0) {
    return (
      <ModalAdmin titulo="Invitaciones" subtitulo="QR por mail sin compra" onClose={onClose} ancho="lg">
        <p className="text-sm text-muted-foreground">
          No hay ningún evento próximo con <b>Ticketera</b>. Tildala en el formulario del evento (Eventos → Editar) y
          volvé acá.
        </p>
      </ModalAdmin>
    );
  }

  return (
    <ModalAdmin
      titulo="Invitaciones"
      subtitulo="QR por mail a gente que no compró"
      onClose={() => void cerrar()}
      ancho="2xl"
      pie={
        terminado ? (
          <button onClick={onClose} className="btn-celeste min-h-[44px] px-6">
            Listo
          </button>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button onClick={() => void cerrar()} disabled={mandando} className={`${boton} border border-border hover:bg-secondary disabled:opacity-50`}>
              Cancelar
            </button>
            <button
              onClick={() => void mandar()}
              disabled={mandando || pendientes.length === 0 || !evento}
              className="btn-celeste min-h-[44px] px-6 disabled:opacity-50"
            >
              {mandando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Mandando…
                </>
              ) : pendientes.length === 0 ? (
                "Mandar"
              ) : (
                `Mandar ${pendientes.length} (${totalQr(pendientes)} QR)`
              )}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="block space-y-1">
            <span className={etiqueta}>Evento</span>
            <select
              value={eventoId}
              onChange={(e) => setEventoId(e.target.value)}
              disabled={mandando || Object.keys(estados).length > 0}
              className="input-techno w-full"
            >
              {eventos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} · {formatEventDate(e.date)}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className={etiqueta}>QR por persona</span>
            <select
              value={porDefecto}
              onChange={(e) => setPorDefecto(Number(e.target.value))}
              disabled={mandando || Object.keys(estados).length > 0}
              className="input-techno w-full sm:w-28"
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className={etiqueta}>Invitados</span>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            // Una vez que se mandó algo, la lista queda fija: si no, al cambiarla se
            // perdería qué invitaciones ya se crearon y un reintento las duplicaría.
            disabled={mandando || Object.keys(estados).length > 0}
            rows={6}
            placeholder={"juan@gmail.com, Juan Pérez\nana@hotmail.com, Ana López, 2\ndj@sello.com"}
            className="input-techno w-full font-mono text-sm"
          />
          <span className="block text-xs text-muted-foreground">
            Un mail por renglón. Si querés, el nombre y la cantidad de QR (hasta {MAX_POR_PERSONA}); si no, va la de
            arriba. Podés pegar dos columnas copiadas de un Excel.
          </span>
        </label>

        <label className="block space-y-1">
          <span className={etiqueta}>Nota interna (opcional)</span>
          <input
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            disabled={mandando}
            placeholder="Prensa, DJs, sponsor…"
            className="input-techno w-full"
          />
          <span className="block text-xs text-muted-foreground">Queda en las notas de cada invitación. El invitado no la ve.</span>
        </label>

        {(lista.sinMail.length > 0 || lista.repetidos.length > 0) && (
          <div className="space-y-1 border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
            {lista.sinMail.length > 0 && (
              <p className="flex gap-2">
                <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
                <span>
                  {lista.sinMail.length} renglón{lista.sinMail.length === 1 ? "" : "es"} sin un mail válido (no se manda):{" "}
                  <span className="text-muted-foreground">{lista.sinMail.slice(0, 3).join(" · ")}</span>
                </span>
              </p>
            )}
            {lista.repetidos.length > 0 && (
              <p className="flex gap-2">
                <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
                <span>Repetido{lista.repetidos.length === 1 ? "" : "s"} en la lista (va uno solo): {lista.repetidos.join(", ")}</span>
              </p>
            )}
          </div>
        )}

        {lista.invitados.length > 0 && (
          <div className="border border-border">
            <p className="border-b border-border bg-secondary/50 px-3 py-2 text-xs font-bold uppercase tracking-wider">
              {lista.invitados.length} invitado{lista.invitados.length === 1 ? "" : "s"} · {totalQr(lista.invitados)} QR
            </p>
            <ul className="divide-y divide-border">
              {lista.invitados.map((i) => {
                const est = estados[i.email];
                return (
                  <li key={i.email} className="flex items-start gap-3 px-3 py-2 text-sm">
                    <span className="mt-0.5 w-5 flex-shrink-0">
                      {est?.tipo === "ok" ? (
                        <CheckCircle2 className="h-4 w-4 text-green-600" aria-label="Mandada" />
                      ) : est?.tipo === "error" ? (
                        <XCircle className="h-4 w-4 text-charrua" aria-label="No salió" />
                      ) : est?.tipo === "mandando" ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-label="Mandando" />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">
                        {[i.nombre, i.apellido].filter(Boolean).join(" ") || <span className="text-muted-foreground">Sin nombre</span>}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{i.email}</span>
                      {yaInvitados.has(i.email) && est?.tipo !== "ok" && (
                        <span className="block text-xs text-amber-600">Ya tiene una invitación para este evento</span>
                      )}
                      {est?.tipo === "error" && <span className="block text-xs text-charrua">{est.msg}</span>}
                    </span>
                    <span className="flex-shrink-0 font-sport text-lg font-black">{i.cantidad} QR</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </ModalAdmin>
  );
};

export default InvitacionesModal;
