import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FileUp, RotateCcw, Save, Send, TestTube2 } from "lucide-react";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { useConfirm } from "@/components/ConfirmDialog";
import { armarAsunto, rellenar, valoresDe, VARIABLES } from "../../../api/_recupero.js";
import {
  enviarRecupero,
  guardarPlantilla,
  leerPlantilla,
  PLANTILLA_POR_DEFECTO,
  type PlantillaMail,
} from "@/lib/mailRecupero";
import type { TicketDelivery } from "@/lib/deliveries";

/**
 * Mandar el mail de "seguí con tu compra" a los carritos abandonados que se
 * eligieron (v53).
 *
 * - **La plantilla es una sola para todos** (asunto + HTML), guardada en el
 *   panel. Se puede editar acá, pegar o **cargar un .html** que armó alguien
 *   más, y volver a la de fábrica.
 * - **Vista previa** con los datos del primer elegido, armada con el MISMO
 *   código que usa el servidor (`api/_recupero.js`).
 * - **"Mandarme una prueba"** la manda a tu propio email antes de mandar a
 *   todos. Es el paso que evita mandarle a 200 personas un mail roto.
 * - Los que ya recibieron uno se saltean salvo que se tilde lo contrario: un
 *   segundo mail igual a la misma persona es spam.
 */
const MailRecuperoModal = ({
  ventas,
  eventos,
  yaVolvieron,
  onClose,
  onEnviado,
}: {
  /** Los carritos abandonados elegidos. */
  ventas: TicketDelivery[];
  eventos: { id: string; name: string; date: string; slug?: string | null }[];
  /** Ids que volvieron a pedir por su cuenta: no se les manda. */
  yaVolvieron: Set<string>;
  onClose: () => void;
  onEnviado: () => void | Promise<void>;
}) => {
  const confirm = useConfirm();
  const [plantilla, setPlantilla] = useState<PlantillaMail | null>(null);
  const [guardada, setGuardada] = useState<PlantillaMail | null>(null);
  const [verHtml, setVerHtml] = useState(false);
  const [incluirRepetidos, setIncluirRepetidos] = useState(false);
  const [trabajando, setTrabajando] = useState<null | "prueba" | "envio" | "guardar">(null);
  const archivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    leerPlantilla().then((p) => {
      setPlantilla(p);
      setGuardada(p);
    });
  }, []);

  const repetidos = ventas.filter((v) => v.recoveryCount > 0 && !yaVolvieron.has(v.id));
  const destinatarios = ventas.filter(
    (v) => !yaVolvieron.has(v.id) && (incluirRepetidos || v.recoveryCount === 0)
  );
  const cambiada =
    plantilla && guardada && (plantilla.asunto !== guardada.asunto || plantilla.html !== guardada.html);

  // Vista previa con el primero al que se le va a mandar (o el primero elegido).
  const ejemplo = destinatarios[0] ?? ventas[0];
  const valores = useMemo(() => {
    const ev = eventos.find((e) => e.id === ejemplo?.eventId);
    return valoresDe({
      nombre: ejemplo?.firstName,
      evento: ev?.name,
      fecha: ev?.date,
      slug: ev?.slug ?? null,
      pedido: ejemplo?.orderCode ?? null,
    });
  }, [ejemplo, eventos]);

  const cargarArchivo = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.html?$/i.test(f.name) && f.type !== "text/html") {
      toast.error("Elegí un archivo .html");
      return;
    }
    const texto = await f.text();
    setPlantilla((p) => ({ asunto: p?.asunto ?? PLANTILLA_POR_DEFECTO.asunto, html: texto }));
    setVerHtml(true);
    toast.success(`Se cargó ${f.name}. Revisá la vista previa y guardala.`);
  };

  const guardar = async () => {
    if (!plantilla) return;
    setTrabajando("guardar");
    const r = await guardarPlantilla(plantilla);
    setTrabajando(null);
    if (!r.ok) return toast.error(`No se pudo guardar: ${r.error}`);
    setGuardada(plantilla);
    toast.success("Plantilla guardada");
  };

  const probar = async () => {
    if (!plantilla || !ejemplo) return;
    setTrabajando("prueba");
    try {
      const r = await enviarRecupero([ejemplo.id], plantilla, true);
      toast.success(`Prueba enviada a ${r.prueba}. Revisá también la carpeta de spam.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setTrabajando(null);
    }
  };

  const enviar = async () => {
    if (!plantilla || destinatarios.length === 0) return;
    const n = destinatarios.length;
    const ok = await confirm({
      title: `Mandar ${n} mail${n === 1 ? "" : "s"}`,
      description: `Se le manda "${armarAsunto(plantilla.asunto, valores)}" a ${n} persona${
        n === 1 ? "" : "s"
      }. No se puede deshacer.${cambiada ? " La plantilla tiene cambios sin guardar: se manda igual como está ahora." : ""}`,
      confirmText: `Mandar ${n}`,
    });
    if (!ok) return;
    setTrabajando("envio");
    try {
      const r = await enviarRecupero(
        destinatarios.map((d) => d.id),
        plantilla
      );
      if (r.errores.length) toast.error(r.errores.join(" · "));
      if (r.enviados) toast.success(`Se mandaron ${r.enviados} mail${r.enviados === 1 ? "" : "s"}`);
      if (r.saltados) toast(`${r.saltados} se saltearon (ya no estaban en la lista o el mail no sirve).`);
      await onEnviado();
      if (r.enviados) onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setTrabajando(null);
    }
  };

  return (
    <ModalAdmin
      titulo="Mail para recuperar la compra"
      subtitulo={`${ventas.length} orden${ventas.length === 1 ? "" : "es"} elegida${ventas.length === 1 ? "" : "s"}`}
      onClose={onClose}
      ancho="3xl"
      pie={
        <div className="flex w-full flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={probar}
            disabled={!plantilla || !ejemplo || trabajando !== null}
            className="btn-techno-outline inline-flex items-center gap-2 px-4 disabled:opacity-50"
          >
            <TestTube2 className="h-4 w-4" /> {trabajando === "prueba" ? "Mandando…" : "Mandarme una prueba"}
          </button>
          <button
            type="button"
            onClick={enviar}
            disabled={!plantilla || destinatarios.length === 0 || trabajando !== null}
            className="btn-celeste ml-auto inline-flex items-center gap-2 px-5 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />{" "}
            {trabajando === "envio" ? "Mandando…" : `Mandar a ${destinatarios.length}`}
          </button>
        </div>
      }
    >
      {!plantilla ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Cargando la plantilla…</p>
      ) : (
        <div className="space-y-4">
          {/* A quiénes */}
          <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm">
            <p>
              Se le manda a <b>{destinatarios.length}</b> de {ventas.length}.
            </p>
            {yaVolvieron.size > 0 && ventas.some((v) => yaVolvieron.has(v.id)) && (
              <p className="mt-1 text-muted-foreground">
                {ventas.filter((v) => yaVolvieron.has(v.id)).length} no: ya hicieron otro pedido para ese evento
                (volvieron solos o ya compraron).
              </p>
            )}
            {repetidos.length > 0 && (
              <label className="mt-2 flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={incluirRepetidos}
                  onChange={(e) => setIncluirRepetidos(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-celeste"
                />
                <span>
                  Incluir a los {repetidos.length} que <b>ya recibieron</b> este mail
                  <span className="block text-xs text-muted-foreground">
                    Sin tildar se saltean: el mismo mail dos veces se siente como spam.
                  </span>
                </span>
              </label>
            )}
          </div>

          {/* Asunto */}
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wider">Asunto</span>
            <input
              value={plantilla.asunto}
              onChange={(e) => setPlantilla({ ...plantilla, asunto: e.target.value })}
              className="input-techno"
              maxLength={200}
            />
            <span className="mt-1 block text-xs text-muted-foreground">
              Así le llega a {ejemplo?.firstName || "la persona"}: <b>{armarAsunto(plantilla.asunto, valores)}</b>
            </span>
          </label>

          {/* HTML */}
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="mr-auto text-xs font-bold uppercase tracking-wider">Contenido</span>
              <input
                ref={archivo}
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                onChange={(e) => {
                  void cargarArchivo(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => archivo.current?.click()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary"
              >
                <FileUp className="h-3.5 w-3.5" /> Cargar .html
              </button>
              <button
                type="button"
                onClick={() => setVerHtml((v) => !v)}
                className="inline-flex min-h-9 items-center rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary"
              >
                {verHtml ? "Ver vista previa" : "Editar HTML"}
              </button>
              <button
                type="button"
                onClick={() => setPlantilla(PLANTILLA_POR_DEFECTO)}
                title="Volver a la plantilla de fábrica"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary"
              >
                <RotateCcw className="h-3.5 w-3.5" /> De fábrica
              </button>
              <button
                type="button"
                onClick={guardar}
                disabled={!cambiada || trabajando !== null}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold hover:bg-secondary disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" /> {cambiada ? "Guardar plantilla" : "Guardada"}
              </button>
            </div>

            {verHtml ? (
              <textarea
                value={plantilla.html}
                onChange={(e) => setPlantilla({ ...plantilla, html: e.target.value })}
                spellCheck={false}
                className="input-techno h-[420px] font-mono text-xs leading-relaxed"
              />
            ) : (
              // `sandbox` sin permisos: el HTML pegado no puede correr scripts
              // ni tocar el panel. Es una vista, nada más.
              <iframe
                title="Vista previa del mail"
                sandbox=""
                srcDoc={rellenar(plantilla.html, valores, true)}
                className="h-[420px] w-full rounded-md border border-border bg-white"
              />
            )}
            <p className="mt-1.5 text-xs text-muted-foreground">
              Variables: {VARIABLES.map((v) => `{{${v}}}`).join(" · ")}. {"{{link}}"} lleva a la página del evento.
              La vista previa usa los datos de {ejemplo ? `${ejemplo.firstName} ${ejemplo.lastName}` : "el primero"}.
            </p>
          </div>
        </div>
      )}
    </ModalAdmin>
  );
};

export default MailRecuperoModal;
