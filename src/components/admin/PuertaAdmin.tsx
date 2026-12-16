import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, CameraOff, Undo2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  codigoDeQr,
  deshacerIngreso,
  horaUy,
  resumenPuerta,
  validarEntrada,
  type ResultadoPuerta,
  type Validacion,
} from "@/lib/ticketera";
import { hoyUruguay } from "../../../api/_campana.js";

/**
 * La puerta de un evento con ticketera (v59): se escanean los QR con la cámara
 * del celular y la base marca cada entrada como usada UNA sola vez.
 *
 * - **Pensada para usar con una mano, de noche y con apuro**: el resultado se ve
 *   en grande y de color (verde entra, rojo no), el celular vibra distinto en
 *   cada caso y la pantalla no se apaga mientras la cámara está abierta.
 * - **Un QR leído dos veces seguidas no se cuenta dos veces**: el mismo código
 *   se ignora 5 s, y mientras se muestra un resultado no se lee otro. Si dos
 *   celulares lo escanean a la vez, la base deja pasar a uno solo.
 * - Se elige el evento de esta puerta: un QR de otra fecha dice "es de otro
 *   evento" y NO se marca como usado.
 * - La librería de la cámara (`qr-scanner`) se baja recién al abrirla.
 */

const MOSTRAR_MS = 2600;
const MISMO_CODIGO_MS = 5000;

const ESTILO: Record<ResultadoPuerta, { fondo: string; titulo: string }> = {
  valida: { fondo: "bg-green-600", titulo: "ENTRA" },
  ya_usada: { fondo: "bg-red-600", titulo: "YA USADA" },
  anulada: { fondo: "bg-red-600", titulo: "ANULADA" },
  otro_evento: { fondo: "bg-amber-500", titulo: "OTRO EVENTO" },
  evento_cancelado: { fondo: "bg-red-600", titulo: "EVENTO CANCELADO" },
  no_existe: { fondo: "bg-red-600", titulo: "NO ES VÁLIDA" },
};

function detalle(v: Validacion): string {
  const entrada = v.numero ? `Entrada ${v.numero} de ${v.de}${v.tipo ? ` · ${v.tipo}` : ""}` : "";
  switch (v.resultado) {
    case "valida":
      return [entrada, v.titular].filter(Boolean).join(" — ");
    case "ya_usada":
      return `Entró a las ${horaUy(v.usadaAt)}. ${entrada}${v.titular ? ` — ${v.titular}` : ""}`;
    case "anulada":
      return "La venta se devolvió o se dio de baja. No entra con este QR.";
    case "otro_evento":
      return `Es de ${v.evento ?? "otra fecha"}${v.fecha ? ` (${v.fecha.split("-").reverse().join("/")})` : ""}. No se marcó como usada.`;
    case "evento_cancelado":
      return `${v.evento ?? "El evento"} está cancelado.`;
    default:
      return "Este QR no es una entrada de ODÍSEA.";
  }
}

interface Lectura extends Validacion {
  codigo: string;
  hora: string;
}

type Escaner = { start: () => Promise<void>; stop: () => void; destroy: () => void };

const PuertaAdmin = () => {
  const { events } = useAuth();

  // Los eventos con ticketera, el de hoy (o el próximo) primero.
  const conTicketera = useMemo(() => {
    const hoy = hoyUruguay();
    const lista = events.filter((e) => e.ticketera);
    const futuros = lista.filter((e) => e.date >= hoy).sort((a, b) => (a.date < b.date ? -1 : 1));
    const pasados = lista.filter((e) => e.date < hoy).sort((a, b) => (a.date < b.date ? 1 : -1));
    return [...futuros, ...pasados];
  }, [events]);

  const [eventoId, setEventoId] = useState("");
  useEffect(() => {
    if (!eventoId && conTicketera[0]) setEventoId(conTicketera[0].id);
  }, [conTicketera, eventoId]);

  const [resumen, setResumen] = useState<{ emitidas: number; ingresadas: number } | null>(null);
  const [actual, setActual] = useState<Lectura | null>(null);
  const [historial, setHistorial] = useState<Lectura[]>([]);
  const [camara, setCamara] = useState<"apagada" | "abriendo" | "abierta">("apagada");
  const [errorCamara, setErrorCamara] = useState<string | null>(null);
  const [manual, setManual] = useState("");

  const video = useRef<HTMLVideoElement>(null);
  const escaner = useRef<Escaner | null>(null);
  const ocupado = useRef(false);
  const ultimo = useRef<{ codigo: string; en: number } | null>(null);
  const eventoRef = useRef(eventoId);
  eventoRef.current = eventoId;

  const refrescar = useCallback(() => {
    if (!eventoRef.current) return;
    resumenPuerta(eventoRef.current)
      .then(setResumen)
      .catch(() => setResumen(null));
  }, []);

  // El contador: al cambiar de evento y cada 20 s (hay otros celulares escaneando).
  useEffect(() => {
    setResumen(null);
    refrescar();
    const t = setInterval(refrescar, 20_000);
    return () => clearInterval(t);
  }, [eventoId, refrescar]);

  const procesar = useCallback(
    async (texto: string) => {
      if (ocupado.current) return;
      const codigo = codigoDeQr(texto);
      const ahora = Date.now();
      const clave = codigo ?? texto.trim();
      if (ultimo.current && ultimo.current.codigo === clave && ahora - ultimo.current.en < MISMO_CODIGO_MS) return;
      ultimo.current = { codigo: clave, en: ahora };
      ocupado.current = true;
      try {
        const v: Validacion = codigo
          ? await validarEntrada(codigo, eventoRef.current || null)
          : { resultado: "no_existe", evento: null, fecha: null, titular: null, tipo: null, numero: null, de: null, usadaAt: null };
        const lectura: Lectura = { ...v, codigo: codigo ?? "", hora: new Date().toISOString() };
        setActual(lectura);
        setHistorial((h) => [lectura, ...h].slice(0, 15));
        navigator.vibrate?.(v.resultado === "valida" ? 120 : [250, 120, 250]);
        if (v.resultado === "valida") refrescar();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : String(e));
      } finally {
        setTimeout(() => {
          ocupado.current = false;
          setActual(null);
        }, MOSTRAR_MS);
      }
    },
    [refrescar],
  );

  // La pantalla no se apaga mientras la cámara está abierta.
  useEffect(() => {
    if (camara !== "abierta") return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => undefined);
    return () => {
      lock?.release().catch(() => undefined);
    };
  }, [camara]);

  const cerrarCamara = useCallback(() => {
    escaner.current?.stop();
    escaner.current?.destroy();
    escaner.current = null;
    setCamara("apagada");
  }, []);
  useEffect(() => cerrarCamara, [cerrarCamara]);

  const abrirCamara = async () => {
    if (!video.current) return;
    setErrorCamara(null);
    setCamara("abriendo");
    try {
      const { default: QrScanner } = await import("qr-scanner");
      const s = new QrScanner(video.current, (r) => void procesar(r.data), {
        preferredCamera: "environment",
        maxScansPerSecond: 6,
        highlightScanRegion: true,
        returnDetailedScanResult: true,
      });
      escaner.current = s;
      await s.start();
      setCamara("abierta");
    } catch (e) {
      escaner.current?.destroy();
      escaner.current = null;
      setCamara("apagada");
      const msg = e instanceof Error ? e.message : String(e);
      setErrorCamara(
        /permission|denied|notallowed/i.test(msg)
          ? "El navegador no dejó usar la cámara. Tocá el candado de la barra de direcciones y permití la cámara."
          : /not found|no camera|notfound/i.test(msg)
            ? "No se encontró ninguna cámara en este dispositivo. Podés pegar el link de la entrada abajo."
            : `No se pudo abrir la cámara: ${msg}`,
      );
    }
  };

  const validarManual = async () => {
    if (!manual.trim()) return;
    ultimo.current = null;
    await procesar(manual);
    setManual("");
  };

  const deshacer = async (l: Lectura) => {
    try {
      if (await deshacerIngreso(l.codigo)) {
        toast.success("Listo: esa entrada vuelve a estar sin usar");
        setHistorial((h) => h.filter((x) => x !== l));
        refrescar();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  if (conTicketera.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        Ningún evento tiene la ticketera prendida. Se prende en el formulario del evento, en "Ticketera".
      </p>
    );
  }

  const estilo = actual ? ESTILO[actual.resultado] : null;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <label className="block">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wider">Evento de esta puerta</span>
        <select value={eventoId} onChange={(e) => setEventoId(e.target.value)} className="input-techno">
          {conTicketera.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} · {e.date.split("-").reverse().join("/")}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-baseline justify-between rounded-lg border border-border px-4 py-3">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Entraron</span>
        <span className="text-2xl font-black tabular-nums">
          {resumen ? (
            <>
              {resumen.ingresadas.toLocaleString("es-UY")}
              <span className="text-base font-semibold text-muted-foreground">
                {" "}
                de {resumen.emitidas.toLocaleString("es-UY")}
              </span>
            </>
          ) : (
            "…"
          )}
        </span>
      </div>

      {/* Cámara + resultado encima */}
      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black">
        <video ref={video} className="h-full w-full object-cover" muted playsInline />
        {camara !== "abierta" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <button
              type="button"
              onClick={abrirCamara}
              disabled={camara === "abriendo"}
              className="btn-celeste inline-flex min-h-[52px] items-center gap-2 px-6 text-base disabled:opacity-60"
            >
              <Camera className="h-5 w-5" /> {camara === "abriendo" ? "Abriendo…" : "Abrir cámara"}
            </button>
            {errorCamara && <p className="text-sm text-red-300">{errorCamara}</p>}
          </div>
        )}
        {actual && estilo && (
          <div
            role="status"
            className={`absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white ${estilo.fondo}`}
          >
            <span className="text-4xl font-black tracking-wide sm:text-5xl">{estilo.titulo}</span>
            <span className="text-base font-semibold leading-snug">{detalle(actual)}</span>
          </div>
        )}
      </div>

      {camara === "abierta" && (
        <button
          type="button"
          onClick={cerrarCamara}
          className="btn-techno-outline inline-flex w-full items-center justify-center gap-2"
        >
          <CameraOff className="h-4 w-4" /> Cerrar cámara
        </button>
      )}

      <div className="flex gap-2">
        <input
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void validarManual()}
          placeholder="¿No lee? Pegá el link de la entrada"
          className="input-techno flex-1"
          aria-label="Link o código de la entrada"
        />
        <button type="button" onClick={validarManual} className="btn-techno-outline px-4">
          Validar
        </button>
      </div>

      {historial.length > 0 && (
        <section>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wider">Últimas lecturas</h3>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {historial.map((l, i) => (
              <li key={`${l.hora}-${i}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ESTILO[l.resultado].fondo}`} aria-hidden="true" />
                <span className="w-12 shrink-0 tabular-nums text-muted-foreground">{horaUy(l.hora)}</span>
                <span className="min-w-0 flex-1 truncate">
                  <b>{ESTILO[l.resultado].titulo}</b>
                  {l.titular ? ` · ${l.titular}` : ""}
                  {l.numero ? ` · ${l.numero}/${l.de}` : ""}
                </span>
                {l.resultado === "valida" && l.codigo && (
                  <button
                    type="button"
                    onClick={() => void deshacer(l)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-border px-2.5 text-xs font-semibold hover:bg-secondary"
                    title="Se escaneó pero no entró: vuelve a quedar sin usar"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Deshacer
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default PuertaAdmin;
