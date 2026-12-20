import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, CameraOff, Search, Undo2, UserCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePuede } from "@/lib/adminPermisos";
import {
  codigoDeQr,
  deshacerIngreso,
  FALTA_V66,
  historialPuerta,
  type MovimientoPuerta,
  type OrigenLectura,
  buscarEntradasPuerta,
  entradasDelEvento,
  horaUy,
  resumenPuerta,
  validarEntrada,
  type ResultadoPuerta,
  type Validacion,
} from "@/lib/ticketera";
import { agruparCompras, buscarCompras, type CompraPuerta, type EntradaPuerta } from "@/lib/puertaBuscar";
import { formatPhoneDisplay } from "@/lib/validators";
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
 * - **Si el QR no lee, se busca al comprador** por cédula, nombre, teléfono o
 *   #pedido (`puertaBuscar.ts`) y se deja pasar desde la lista. Cada entrada
 *   pasa una sola vez, sea por QR o desde acá. El campo también acepta el link
 *   o el código de la entrada, como antes.
 * - **Historial guardado (v66)**: cada lectura y cada "Deshacer" de cualquier
 *   celular queda en la base, con quién lo hizo. Se ve abajo, con buscador, y
 *   no se pierde al recargar. Sin v66, queda el de la sesión como antes.
 */

const MOSTRAR_MS = 2600;
const HIST_TANDA = 50;

const ORIGEN: Record<OrigenLectura, string> = { qr: "QR", codigo: "código", lista: "lista" };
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
      return "Este QR no es una entrada de ODISEA.";
  }
}

interface Lectura extends Validacion {
  codigo: string;
  hora: string;
}

type Escaner = { start: () => Promise<void>; stop: () => void; destroy: () => void };

const PuertaAdmin = () => {
  const { events } = useAuth();
  /**
   * Admin y operador bajan todas las entradas del evento y buscan en memoria
   * (`puerta:buscar`). El rol `puerta` busca en la base (v64): hasta 15
   * compras, sin email y con sólo el final del teléfono.
   */
  const puedeBuscar = usePuede("puerta:buscar");
  const puedeBuscarRef = useRef(puedeBuscar);
  puedeBuscarRef.current = puedeBuscar;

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
  const [busqueda, setBusqueda] = useState("");
  // Las entradas del evento para buscar: se bajan al empezar a buscar.
  const [entradas, setEntradas] = useState<EntradaPuerta[] | null>(null);
  const [cargandoEntradas, setCargandoEntradas] = useState(false);
  const [errorEntradas, setErrorEntradas] = useState<string | null>(null);
  const [pasando, setPasando] = useState<string | null>(null);
  // Historial guardado (v66). null = todavía no llegó; sinV66 = se usa el de la sesión.
  const [movs, setMovs] = useState<MovimientoPuerta[] | null>(null);
  const [sinV66, setSinV66] = useState(false);
  const [buscaHist, setBuscaHist] = useState("");
  const [limiteHist, setLimiteHist] = useState(HIST_TANDA);
  const buscaHistRef = useRef(buscaHist);
  buscaHistRef.current = buscaHist;
  const limiteHistRef = useRef(limiteHist);
  limiteHistRef.current = limiteHist;

  const video = useRef<HTMLVideoElement>(null);
  const escaner = useRef<Escaner | null>(null);
  const ocupado = useRef(false);
  const ultimo = useRef<{ codigo: string; en: number } | null>(null);
  const eventoRef = useRef(eventoId);
  eventoRef.current = eventoId;
  const busquedaRef = useRef(busqueda);
  busquedaRef.current = busqueda;

  const entradasCargadas = useRef(false);
  const recargarEntradas = useCallback(async () => {
    const id = eventoRef.current;
    if (!id) return;
    const todas = puedeBuscarRef.current;
    const texto = busquedaRef.current.trim();
    // La puerta busca en la base con lo escrito: con menos de 3 letras o un link, nada.
    if (!todas && (texto.length < 3 || codigoDeQr(texto))) {
      setEntradas(null);
      return;
    }
    setCargandoEntradas(true);
    try {
      const lista = todas ? await entradasDelEvento(id) : await buscarEntradasPuerta(id, texto);
      // Si mientras tanto se cambió de evento (o lo buscado), esta lista ya no sirve.
      if (eventoRef.current === id && (todas || busquedaRef.current.trim() === texto)) {
        setEntradas(lista);
        setErrorEntradas(null);
      }
    } catch (e) {
      // Sin toast: se reintenta con el contador cada 20 s y no hay que llenar la pantalla.
      setErrorEntradas(e instanceof Error ? e.message : String(e));
    } finally {
      // Intentado (bien o mal): el reintento lo hace el contador, no el efecto.
      entradasCargadas.current = true;
      setCargandoEntradas(false);
    }
  }, []);

  const recargarHistorial = useCallback(async () => {
    const id = eventoRef.current;
    if (!id) return;
    const texto = buscaHistRef.current.trim();
    try {
      const lista = await historialPuerta(id, texto, limiteHistRef.current);
      if (eventoRef.current === id && buscaHistRef.current.trim() === texto) {
        setMovs(lista);
        setSinV66(false);
      }
    } catch (e) {
      if (e instanceof Error && e.message === FALTA_V66) setSinV66(true);
    }
  }, []);

  const refrescar = useCallback(() => {
    if (!eventoRef.current) return;
    void recargarHistorial();
    resumenPuerta(eventoRef.current)
      .then(setResumen)
      .catch(() => setResumen(null));
    // Otros celulares van marcando entradas: la lista de la búsqueda se pone al día.
    if (entradasCargadas.current) void recargarEntradas();
  }, [recargarEntradas, recargarHistorial]);

  // El contador: al cambiar de evento y cada 20 s (hay otros celulares escaneando).
  useEffect(() => {
    setResumen(null);
    setMovs(null);
    setEntradas(null);
    setErrorEntradas(null);
    entradasCargadas.current = false;
    refrescar();
    const t = setInterval(refrescar, 20_000);
    return () => clearInterval(t);
  }, [eventoId, refrescar]);

  const procesar = useCallback(
    async (texto: string, origen: OrigenLectura = "qr") => {
      if (ocupado.current) return;
      const codigo = codigoDeQr(texto);
      const ahora = Date.now();
      const clave = codigo ?? texto.trim();
      if (ultimo.current && ultimo.current.codigo === clave && ahora - ultimo.current.en < MISMO_CODIGO_MS) return;
      ultimo.current = { codigo: clave, en: ahora };
      ocupado.current = true;
      try {
        const v: Validacion = codigo
          ? await validarEntrada(codigo, eventoRef.current || null, origen)
          : { resultado: "no_existe", evento: null, fecha: null, titular: null, tipo: null, numero: null, de: null, usadaAt: null };
        const lectura: Lectura = { ...v, codigo: codigo ?? "", hora: new Date().toISOString() };
        setActual(lectura);
        setHistorial((h) => [lectura, ...h].slice(0, 15));
        navigator.vibrate?.(v.resultado === "valida" ? 120 : [250, 120, 250]);
        // Siempre: el contador si entró, y el historial con cualquier resultado.
        refrescar();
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
            ? "No se encontró ninguna cámara en este dispositivo. Buscá al comprador abajo, por cédula o nombre."
            : `No se pudo abrir la cámara: ${msg}`,
      );
    }
  };

  // Empezó a buscar: se bajan las entradas del evento (una vez; después se
  // ponen al día con el contador).
  useEffect(() => {
    if (puedeBuscar && busqueda.trim() && !entradasCargadas.current && !cargandoEntradas) void recargarEntradas();
  }, [puedeBuscar, busqueda, cargandoEntradas, recargarEntradas, eventoId]);

  // La puerta: cada vez que cambia lo escrito, se busca en la base (con una pausa
  // corta, para no consultar con cada letra).
  // Buscar en el historial o pedir más: se vuelve a pedir a la base.
  useEffect(() => {
    const t = setTimeout(() => void recargarHistorial(), 300);
    return () => clearTimeout(t);
  }, [buscaHist, limiteHist, recargarHistorial]);
  useEffect(() => {
    if (puedeBuscar) return;
    const t = setTimeout(() => void recargarEntradas(), 300);
    return () => clearTimeout(t);
  }, [puedeBuscar, busqueda, recargarEntradas, eventoId]);

  // Si pegaron el link o el código de una entrada, se valida como si se escaneara.
  const codigoPegado = codigoDeQr(busqueda);
  const validarPegado = async () => {
    if (!codigoPegado) return;
    ultimo.current = null;
    await procesar(busqueda, "codigo");
    setBusqueda("");
  };

  const compras: CompraPuerta[] = useMemo(
    () =>
      codigoPegado || !entradas ? [] : puedeBuscar ? buscarCompras(entradas, busqueda) : agruparCompras(entradas, 15),
    [entradas, busqueda, codigoPegado, puedeBuscar],
  );

  /**
   * Deja pasar las entradas elegidas de una compra, de a una (la base marca cada
   * una UNA vez). Si otro celular ya escaneó alguna, se avisa.
   */
  const dejarPasar = async (c: CompraPuerta, codigos: string[]) => {
    if (!codigos.length) return;
    setPasando(c.deliveryId);
    let entraron = 0;
    const otras: string[] = [];
    try {
      for (const codigo of codigos) {
        const v = await validarEntrada(codigo, eventoRef.current || null, "lista");
        const lectura: Lectura = { ...v, codigo, hora: new Date().toISOString() };
        setHistorial((h) => [lectura, ...h].slice(0, 15));
        if (v.resultado === "valida") entraron++;
        else otras.push(`${v.numero ?? "?"}: ${ESTILO[v.resultado].titulo.toLowerCase()}`);
      }
      navigator.vibrate?.(otras.length ? [250, 120, 250] : 120);
      if (entraron) toast.success(`Entra${entraron === 1 ? "" : "n"} ${entraron} · ${c.nombre}`);
      if (otras.length) toast.error(`No pasaron (${otras.join(", ")}). Puede que otro celular las haya escaneado recién.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setPasando(null);
      refrescar();
    }
  };

  const deshacerDeLista = async (codigo: string) => {
    try {
      if (await deshacerIngreso(codigo)) {
        toast.success("Listo: esa entrada vuelve a estar sin usar");
        setHistorial((h) => h.filter((x) => x.codigo !== codigo));
        refrescar();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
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

      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider">¿No lee el QR? Buscá al comprador</h3>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && codigoPegado && void validarPegado()}
            placeholder="Cédula, nombre, teléfono o #pedido"
            className="input-techno w-full pl-9"
            aria-label="Buscar al comprador: cédula, nombre, teléfono o número de pedido"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        {busqueda.trim() && !codigoPegado && (
          <p className="text-xs text-muted-foreground">
            Pedí la cédula y mirala: es la de <b>quien compró</b>. Con ella entra su grupo, hasta las entradas que
            tenga sin usar.
          </p>
        )}

        {codigoPegado && (
          <button type="button" onClick={validarPegado} className="btn-techno inline-flex w-full items-center justify-center gap-2">
            Validar esta entrada
          </button>
        )}

        {busqueda.trim() && !codigoPegado && (
          <div className="space-y-2">
            {cargandoEntradas && !entradas && <p className="text-sm text-muted-foreground">Buscando…</p>}
            {!puedeBuscar && busqueda.trim().length < 3 && (
              <p className="text-sm text-muted-foreground">Escribí al menos 3 letras o números.</p>
            )}
            {errorEntradas && !entradas && (
              <p className="text-sm text-red-600">No se pudo buscar: {errorEntradas} Se reintenta solo.</p>
            )}
            {entradas && compras.length === 0 && (
              <p className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
                No hay ninguna compra con entradas para este evento que coincida. Probá con el nombre o el teléfono (las
                ventas viejas pueden no tener cédula).
              </p>
            )}
            {compras.map((c) => {
              const libres = c.entradas.filter((e) => !e.anulada && !e.usadaAt);
              return (
                <div key={c.deliveryId} className="rounded-lg border border-border bg-card p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{c.nombre || "Sin nombre"}</p>
                      <p className="text-xs text-muted-foreground">
                        {[c.documento && `CI ${c.documento}`, c.telefono && (c.telefono.startsWith("···") ? `Tel. ${c.telefono}` : formatPhoneDisplay(c.telefono)), c.pedido && `#${c.pedido}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                        libres.length ? "bg-green-600/15 text-green-700 dark:text-green-400" : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {libres.length} sin usar
                    </span>
                  </div>
                  <ul className="mt-2 divide-y divide-border rounded-md border border-border">
                    {c.entradas.map((e) => (
                      <li key={e.codigo} className="flex min-h-[44px] items-center gap-2 px-2.5 py-1.5 text-sm">
                        <span className="min-w-0 flex-1">
                          Entrada {e.numero} de {c.cantidad}
                          {e.tipo ? <span className="text-muted-foreground"> · {e.tipo}</span> : null}
                        </span>
                        {e.anulada ? (
                          <span className="text-xs font-semibold text-red-600">Anulada</span>
                        ) : e.usadaAt ? (
                          <>
                            <span className="text-xs text-muted-foreground">Entró {horaUy(e.usadaAt)}</span>
                            <button
                              type="button"
                              onClick={() => void deshacerDeLista(e.codigo)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-border px-2.5 text-xs font-semibold hover:bg-secondary"
                              title="Se marcó pero no entró: vuelve a quedar sin usar"
                            >
                              <Undo2 className="h-3.5 w-3.5" /> Deshacer
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={pasando !== null}
                            onClick={() => void dejarPasar(c, [e.codigo])}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-green-600 px-3 text-xs font-bold text-white hover:bg-green-700 disabled:opacity-50"
                          >
                            <UserCheck className="h-4 w-4" /> Dejar pasar
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {libres.length > 1 && (
                    <button
                      type="button"
                      disabled={pasando !== null}
                      onClick={() => void dejarPasar(c, libres.map((e) => e.codigo))}
                      className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-green-600 text-sm font-bold text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      <UserCheck className="h-4 w-4" />
                      {pasando === c.deliveryId ? "Marcando…" : `Dejar pasar las ${libres.length}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {sinV66 ? (
        historial.length > 0 && (
          <section>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider">Últimas lecturas</h3>
            <p className="mb-1 text-xs text-muted-foreground">Sólo las de este celular. {FALTA_V66}</p>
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
        )
      ) : (
        <HistorialPuerta
          movs={movs}
          busca={buscaHist}
          onBusca={(t) => {
            setBuscaHist(t);
            setLimiteHist(HIST_TANDA);
          }}
          hayMas={!!movs && movs.length >= limiteHist && limiteHist < 500}
          onMas={() => setLimiteHist((n) => Math.min(n + HIST_TANDA, 500))}
          onDeshacer={(codigo) => void deshacerDeLista(codigo)}
        />
      )}
    </div>
  );
};

export default PuertaAdmin;

const ESTILO_MOV: Record<MovimientoPuerta["resultado"], { fondo: string; titulo: string }> = {
  ...ESTILO,
  deshecho: { fondo: "bg-slate-400", titulo: "DESHECHO" },
};

/**
 * El historial guardado de la puerta (v66): todos los movimientos de todos los
 * celulares, el más nuevo arriba, con buscador. "Deshacer" sólo en la última
 * vez que entró cada entrada, si después no se deshizo.
 */
export function HistorialPuerta({
  movs,
  busca,
  onBusca,
  hayMas,
  onMas,
  onDeshacer,
}: {
  movs: MovimientoPuerta[] | null;
  busca: string;
  onBusca: (t: string) => void;
  hayMas: boolean;
  onMas: () => void;
  onDeshacer: (codigo: string) => void;
}) {
  // La entrada más reciente de cada código, si después no se deshizo (la lista
  // viene del más nuevo al más viejo; un "ya usada" posterior no la cambia).
  const ultimoDe = new Set<number>();
  const cerrados = new Set<string>();
  for (const m of movs ?? []) {
    if (!m.codigo || cerrados.has(m.codigo)) continue;
    if (m.resultado === "deshecho") cerrados.add(m.codigo);
    else if (m.resultado === "valida") {
      ultimoDe.add(m.id);
      cerrados.add(m.codigo);
    }
  }

  return (
    <section>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider">Historial de la puerta</h3>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
          placeholder="Buscar por nombre, quién la pasó o código"
          aria-label="Buscar en el historial"
          className="input-techno w-full pl-9"
        />
      </div>
      {movs === null ? (
        <p className="text-sm text-muted-foreground" role="status">
          Cargando el historial…
        </p>
      ) : movs.length === 0 ? (
        <p className="rounded-lg border border-border p-3 text-sm text-muted-foreground">
          {busca.trim() ? "No hay movimientos que coincidan." : "Todavía no hubo movimientos en esta puerta."}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {movs.map((m) => {
              const est = ESTILO_MOV[m.resultado] ?? ESTILO_MOV.no_existe;
              return (
                <li key={m.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${est.fondo}`} aria-hidden="true" />
                  <span className="w-12 shrink-0 pt-0.5 tabular-nums text-muted-foreground">{horaUy(m.creado)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      <b>{est.titulo}</b>
                      {m.titular ? ` · ${m.titular}` : ""}
                      {m.numero ? ` · ${m.numero}/${m.de}` : ""}
                      {m.tipo ? ` · ${m.tipo}` : ""}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {m.resultado === "otro_evento" && m.eventoEntrada ? `Es de ${m.eventoEntrada} · ` : ""}
                      {m.accion === "deshacer" ? "Deshecho" : `Por ${ORIGEN[m.origen] ?? m.origen}`}
                      {m.porNombre ? ` · ${m.porNombre}` : ""}
                    </span>
                  </span>
                  {m.resultado === "valida" && m.codigo && ultimoDe.has(m.id) && (
                    <button
                      type="button"
                      onClick={() => onDeshacer(m.codigo as string)}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-border px-2.5 text-xs font-semibold hover:bg-secondary"
                      title="Se escaneó pero no entró: vuelve a quedar sin usar"
                    >
                      <Undo2 className="h-3.5 w-3.5" /> Deshacer
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {hayMas && (
            <button type="button" onClick={onMas} className="btn-techno-outline mt-2 w-full">
              Ver más
            </button>
          )}
        </>
      )}
    </section>
  );
}
