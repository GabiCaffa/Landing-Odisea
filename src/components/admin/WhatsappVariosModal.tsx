import { Check, Copy, IdCard, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import CedulaVentaModal from "@/components/admin/CedulaVentaModal";
import ModalAdmin from "@/components/admin/ModalAdmin";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import { AdminEvent, formatEventDate } from "@/contexts/AuthContext";
import type { TicketDelivery } from "@/lib/deliveries";
import {
  MENSAJES_RAPIDOS,
  VARIABLES,
  armarMensaje,
  destinatarios,
  filtrarDestinatarios,
  linkWhatsapp,
  pasaCedula,
  targetDe,
  textoEntradas,
  tiposDe,
  type Destinatario,
  type EstadosWa,
  type FiltroCedula,
  type ModoWa,
} from "@/lib/whatsappVarios";

/**
 * Mensaje por WhatsApp a los compradores de un evento, elegidos por tipo de
 * entrada. El caso que lo pidió: a todos los del VIP +30, pedirles la foto de
 * la cédula para comprobar la edad.
 *
 * **No manda nada solo**: cada persona tiene su botón, que abre su chat con el
 * mensaje ya escrito (`wa.me`), y el staff lo manda desde su WhatsApp. Mandar
 * de a muchos sin abrir cada chat necesita la API de WhatsApp Business.
 *
 * Se anota en este navegador a quién ya se le abrió el chat con ESTE mensaje
 * (si se cambia el texto, empieza de cero), así se puede seguir donde se dejó.
 */

const ESTADOS: { id: EstadosWa; texto: string }[] = [
  { id: "confirmadas", texto: "Pago confirmado" },
  { id: "por_confirmar", texto: "Por confirmar" },
  { id: "todas", texto: "Las dos" },
];

const CLAVE_MENSAJE = "wa-varios-mensaje";
const CLAVE_MODO = "wa-varios-modo";

/** En el celular wa.me ya abre la app; las opciones son para la compu. */
const esCelular = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

const MODOS: { id: ModoWa; texto: string; ayuda: string }[] = [
  {
    id: "web",
    texto: "WhatsApp Web",
    ayuda: "Todos los chats se abren en la misma pestaña, no una nueva por persona.",
  },
  {
    id: "app",
    texto: "App de WhatsApp",
    ayuda:
      "Lo más rápido: salta de chat al instante. Necesita WhatsApp instalado en la compu; la primera vez el navegador pregunta si abrirla (tildá que siempre).",
  },
];

const FILTROS_CEDULA: { id: FiltroCedula; texto: string }[] = [
  { id: "todas", texto: "Todas" },
  { id: "sin_foto", texto: "Sin foto" },
  { id: "sin_comprobar", texto: "Sin comprobar" },
  { id: "comprobadas", texto: "Comprobadas" },
];

/** Un número corto del texto, para guardar el avance de ESE mensaje. */
function huella(texto: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const leerSet = (clave: string): Set<string> => {
  try {
    const v = JSON.parse(localStorage.getItem(clave) ?? "[]");
    return new Set(Array.isArray(v) ? v.map(String) : []);
  } catch {
    return new Set();
  }
};

const WhatsappVariosModal = ({
  evento,
  ventas,
  onClose,
  onListo,
}: {
  evento: AdminEvent;
  ventas: TicketDelivery[];
  onClose: () => void;
  /** Después de guardar una cédula: recargar las ventas. */
  onListo: () => void | Promise<void>;
}) => {
  const [cedulaDe, setCedulaDe] = useState<Destinatario | null>(null);
  const [filtroCedula, setFiltroCedula] = useState<FiltroCedula>("todas");
  const [estados, setEstados] = useState<EstadosWa>("confirmadas");
  const [tipos, setTipos] = useState<Set<string>>(new Set());
  const [mensaje, setMensaje] = useState(
    () => localStorage.getItem(CLAVE_MENSAJE) || MENSAJES_RAPIDOS[0].texto,
  );
  const [busqueda, setBusqueda] = useState("");
  const celular = useMemo(esCelular, []);
  const [modoElegido, setModoElegido] = useState<ModoWa>(() =>
    localStorage.getItem(CLAVE_MODO) === "app" ? "app" : "web",
  );
  const modo: ModoWa = celular ? "wa" : modoElegido;
  const elegirModo = (m: ModoWa) => {
    setModoElegido(m);
    localStorage.setItem(CLAVE_MODO, m);
  };

  useEffect(() => {
    localStorage.setItem(CLAVE_MENSAJE, mensaje);
  }, [mensaje]);

  // A quién ya se le abrió el chat con este mensaje, en este navegador.
  const claveAbiertos = `wa-varios:${evento.id}:${huella(mensaje.trim())}`;
  const [abiertos, setAbiertos] = useState<Set<string>>(() => leerSet(claveAbiertos));
  useEffect(() => setAbiertos(leerSet(claveAbiertos)), [claveAbiertos]);
  const guardarAbiertos = (s: Set<string>) => {
    setAbiertos(s);
    localStorage.setItem(claveAbiertos, JSON.stringify([...s]));
  };

  const listaTipos = useMemo(() => tiposDe(ventas, estados), [ventas, estados]);
  // Si un tipo elegido ya no aparece (se cambió el estado), se suelta.
  const tiposVigentes = useMemo(
    () => new Set([...tipos].filter((t) => listaTipos.some((x) => x.id === t))),
    [tipos, listaTipos],
  );
  const todos = useMemo(() => destinatarios(ventas, tiposVigentes, estados), [ventas, tiposVigentes, estados]);
  const lista = useMemo(() => todos.filter((d) => pasaCedula(d, filtroCedula)), [todos, filtroCedula]);
  // "VIP +30" → 30, para el texto de "Edad comprobada".
  const edadMinima = useMemo(() => {
    const nombres = listaTipos.filter((t) => tiposVigentes.has(t.id)).map((t) => t.name);
    const m = nombres.join(" ").match(/\+\s?(\d{2})/);
    return m ? Number(m[1]) : null;
  }, [listaTipos, tiposVigentes]);
  const visibles = useMemo(() => filtrarDestinatarios(lista, busqueda), [lista, busqueda]);
  const conTel = lista.filter((d) => d.telefono);
  const yaAbiertos = conTel.filter((d) => abiertos.has(d.clave)).length;
  const siguiente = conTel.find((d) => !abiertos.has(d.clave));

  const vacio = !mensaje.trim();
  const ejemplo = lista[0] ? armarMensaje(mensaje, lista[0], evento.name) : null;

  const toggleTipo = (id: string) => {
    const s = new Set(tiposVigentes);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setTipos(s);
  };

  const marcar = (clave: string, valor = true) => {
    const s = new Set(abiertos);
    if (valor) s.add(clave);
    else s.delete(clave);
    guardarAbiertos(s);
  };

  const abrirSiguiente = () => {
    if (!siguiente || vacio) return;
    const url = linkWhatsapp(siguiente, armarMensaje(mensaje, siguiente, evento.name), modo);
    if (!url) return;
    if (modo === "app") {
      window.location.href = url;
    } else if (modo === "web") {
      // Con nombre y SIN noopener, para que reuse la pestaña de WhatsApp Web.
      const w = window.open(url, targetDe(modo));
      if (w) w.opener = null;
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    marcar(siguiente.clave);
  };

  const copiarTelefonos = async () => {
    const tels = conTel.map((d) => `+${d.telefono}`).join(", ");
    try {
      await navigator.clipboard.writeText(tels);
      toast.success(`Copiados ${conTel.length} teléfonos`);
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const insertar = (v: string) => setMensaje((m) => (m.endsWith(" ") || !m ? m + v : `${m} ${v}`));

  const pie = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">
        {conTel.length ? `Chats abiertos: ${yaAbiertos} de ${conTel.length}` : "Nadie con teléfono"}
        {!celular && siguiente && (
          <span className="block">Mandalo con Enter, volvé acá y apretá Enter para el siguiente.</span>
        )}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className="btn-techno-outline">
          Cerrar
        </button>
        <button
          type="button"
          onClick={abrirSiguiente}
          disabled={!siguiente || vacio}
          className="btn-celeste inline-flex items-center gap-2 disabled:opacity-50"
          title={siguiente ? `Abre el chat de ${siguiente.nombre}` : undefined}
        >
          <WhatsAppIcon className="h-4 w-4" />
          {siguiente ? `Abrir el siguiente` : "Ya abriste todos"}
        </button>
      </div>
    </div>
  );

  return (
    <ModalAdmin
      titulo="Mensaje por WhatsApp"
      subtitulo={`${evento.name} · ${formatEventDate(evento.date)}`}
      onClose={() => (cedulaDe ? undefined : onClose())}
      ancho="2xl"
      pie={pie}
    >
      <div className="space-y-5">
        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider">A quién</h3>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Estado del pago">
            {ESTADOS.map((e) => (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={estados === e.id}
                onClick={() => setEstados(e.id)}
                className={`min-h-[36px] border px-3 text-sm ${
                  estados === e.id ? "border-celeste bg-celeste/15 font-semibold" : "border-border"
                }`}
              >
                {e.texto}
              </button>
            ))}
          </div>
          {listaTipos.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay ventas en este estado.</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Tipo de entrada {tiposVigentes.size ? "" : "(sin elegir: todos)"}
              </p>
              <div className="flex flex-wrap gap-2">
                {listaTipos.map((t) => {
                  const on = tiposVigentes.has(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleTipo(t.id)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 border px-3 text-sm ${
                        on ? "border-celeste bg-celeste/15 font-semibold" : "border-border"
                      }`}
                    >
                      {on && <Check className="h-3.5 w-3.5" />}
                      {t.name}
                      <span className="text-xs text-muted-foreground">({t.personas})</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider">Mensaje</h3>
            <div className="flex flex-wrap gap-1.5">
              {MENSAJES_RAPIDOS.map((m) => (
                <button
                  key={m.titulo}
                  type="button"
                  onClick={() => setMensaje(m.texto)}
                  className="min-h-[32px] border border-border px-2.5 text-xs hover:bg-secondary"
                >
                  {m.titulo}
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            rows={5}
            className="input-techno w-full"
            aria-label="Mensaje"
          />
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Agregar:
            {VARIABLES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => insertar(v)}
                className="min-h-[28px] border border-border px-2 font-mono hover:bg-secondary"
              >
                {v}
              </button>
            ))}
          </div>
          {ejemplo && (
            <details className="border border-border">
              <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
                Cómo le llega a {lista[0].nombre}
              </summary>
              <p className="whitespace-pre-line border-t border-border px-3 py-2 text-sm">{ejemplo}</p>
            </details>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Personas ({todos.length})
            </h3>
            {conTel.length > 0 && (
              <button
                type="button"
                onClick={() => void copiarTelefonos()}
                className="inline-flex min-h-[32px] items-center gap-1.5 border border-border px-2.5 text-xs hover:bg-secondary"
                title="Para armar una lista de difusión en WhatsApp"
              >
                <Copy className="h-3.5 w-3.5" /> Copiar teléfonos
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs" role="radiogroup" aria-label="Cédula">
            <span className="text-muted-foreground">Cédula:</span>
            {FILTROS_CEDULA.map((c) => {
              const n = todos.filter((d) => pasaCedula(d, c.id)).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={filtroCedula === c.id}
                  onClick={() => setFiltroCedula(c.id)}
                  className={`min-h-[32px] border px-2.5 ${
                    filtroCedula === c.id ? "border-celeste bg-celeste/15 font-semibold" : "border-border"
                  }`}
                >
                  {c.texto} ({n})
                </button>
              );
            })}
          </div>
          {!celular && (
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs" role="radiogroup" aria-label="Abrir en">
                <span className="text-muted-foreground">Abrir en:</span>
                {MODOS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={modoElegido === m.id}
                    onClick={() => elegirModo(m.id)}
                    className={`min-h-[32px] border px-2.5 ${
                      modoElegido === m.id ? "border-celeste bg-celeste/15 font-semibold" : "border-border"
                    }`}
                  >
                    {m.texto}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{MODOS.find((m) => m.id === modoElegido)?.ayuda}</p>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Cada botón abre el chat con el mensaje escrito: lo mandás desde tu WhatsApp. Queda marcado a quién ya se
            lo abriste en este navegador.
          </p>
          {lista.length > 5 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, teléfono o mail"
                aria-label="Buscar persona"
                className="input-techno w-full pl-9"
              />
            </div>
          )}
          {lista.length === 0 ? (
            <p className="border border-border p-3 text-sm text-muted-foreground">
              {todos.length ? "Nadie en este grupo." : "No hay compradores con ese tipo de entrada."}
            </p>
          ) : (
            <ul className="divide-y divide-border border border-border">
              {visibles.map((d) => {
                const url = vacio ? null : linkWhatsapp(d, armarMensaje(mensaje, d, evento.name), modo);
                const abierto = abiertos.has(d.clave);
                return (
                  <li key={d.clave} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className={`truncate font-semibold ${abierto ? "text-muted-foreground" : ""}`}>{d.nombre}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {textoEntradas(d.entradas)}
                        {d.pedidos.length ? ` · #${d.pedidos.join(" #")}` : ""}
                        {d.telefono ? ` · +${d.telefono}` : ` · Sin teléfono · ${d.email}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCedulaDe(d)}
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1 border px-2 text-xs font-semibold ${
                        d.comprobada
                          ? "border-green-600 text-green-600"
                          : d.cedula
                            ? "border-amber-500 text-amber-600"
                            : "border-border text-muted-foreground"
                      }`}
                      title={d.comprobada ? "Edad comprobada" : d.cedula ? "Tiene foto, falta comprobar" : "Cargar la foto de la cédula"}
                      aria-label={`Cédula de ${d.nombre}`}
                    >
                      {d.comprobada ? <Check className="h-4 w-4" /> : <IdCard className="h-4 w-4" />}
                      <span className="hidden sm:inline">{d.comprobada ? "OK" : d.cedula ? "Foto" : "Cédula"}</span>
                    </button>
                    {abierto && (
                      <button
                        type="button"
                        onClick={() => marcar(d.clave, false)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 text-xs text-green-600"
                        title="Tocá para desmarcar"
                      >
                        <Check className="h-4 w-4" /> Abierto
                      </button>
                    )}
                    {url ? (
                      <a
                        href={url}
                        target={targetDe(modo)}
                        rel={modo === "wa" ? "noopener noreferrer" : "noreferrer"}
                        onClick={() => marcar(d.clave)}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 border border-border px-3 text-xs font-semibold hover:bg-secondary"
                        aria-label={`Abrir WhatsApp con ${d.nombre}`}
                      >
                        <WhatsAppIcon className="h-4 w-4" /> <span className="hidden sm:inline">WhatsApp</span>
                      </a>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {d.telefono ? "Escribí el mensaje" : "—"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      {cedulaDe && (
        <CedulaVentaModal
          persona={cedulaDe}
          edadMinima={edadMinima}
          onClose={() => setCedulaDe(null)}
          onGuardado={onListo}
        />
      )}
    </ModalAdmin>
  );
};

export default WhatsappVariosModal;
