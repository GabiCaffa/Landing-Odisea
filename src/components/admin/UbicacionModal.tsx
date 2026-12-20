import { ExternalLink, Loader2, MapPin, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ConfirmDialog";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { AdminEvent, formatEventDate } from "@/contexts/AuthContext";
import type { TicketDelivery } from "@/lib/deliveries";
import { fetchUbicacion, pedirEnvioUbicacion, type UbicacionEvento } from "@/lib/ubicaciones";
import { foldText } from "@/lib/utils";
import { armarMailUbicacion, destinatariosUbicacion, linkMaps } from "../../../api/_ubicacion.js";

/**
 * Mandar la ubicación del evento por mail (v62) a los que tienen entrada: pagos
 * confirmados (Por enviar y Enviadas) e invitaciones, un mail por email.
 *
 * La ubicación se carga en el formulario del evento; acá se ve el mail, se manda
 * una prueba y se elige a quién mandárselo, en tres grupos:
 *
 * - **Faltan**: tienen entrada y nunca la recibieron. Vienen tildados.
 * - **Ya la recibieron**: se pueden tildar para reenviársela (si cambió algo).
 * - **Por confirmar**: pedidos sin el pago confirmado. No se pueden tildar: al
 *   confirmarlos pasan solos a "Faltan".
 *
 * Se manda sólo a los tildados. El servidor vuelve a mirar la base: un tildado
 * sin entrada no recibe nada, y si el envío va en varias partes no repite.
 */

type Grupo = "faltan" | "recibieron" | "confirmar";

interface Persona {
  email: string;
  nombre: string;
  /** Cómo está su venta: "Invitación", "Por enviar", "Enviada"… */
  detalle: string;
  recibidaAt?: string;
}

const ESTADO: Record<string, string> = { pending: "Por enviar", sent: "Enviada", por_confirmar: "Por confirmar", vencido: "Por confirmar" };

const hace = (iso: string) => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
};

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
  const [mandando, setMandando] = useState<null | "prueba" | "envio">(null);
  const [avance, setAvance] = useState(0);
  // Mandados en esta apertura del modal, hasta que llegue la lista recargada.
  const [mandadosAhora, setMandadosAhora] = useState<Map<string, string>>(new Map());
  const [grupo, setGrupo] = useState<Grupo>("faltan");
  const [busqueda, setBusqueda] = useState("");
  const [tildados, setTildados] = useState<Set<string> | null>(null);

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

  /** Las personas de cada grupo (una por email). */
  const grupos = useMemo(() => {
    const porMail = new Map<string, TicketDelivery[]>();
    for (const v of ventas) {
      const e = v.email.trim().toLowerCase();
      porMail.set(e, [...(porMail.get(e) ?? []), v]);
    }
    const conEntrada = destinatariosUbicacion(
      ventas.map((v) => ({
        id: v.id,
        email: v.email,
        first_name: v.firstName,
        status: v.status,
        ubicacion_mail_at: v.ubicacionMailAt ?? null,
      }))
    );
    const persona = (email: string, filtro: (v: TicketDelivery) => boolean): Persona => {
      const suyas = (porMail.get(email) ?? []).filter(filtro);
      const primera = suyas[0];
      const fechas = suyas.map((v) => v.ubicacionMailAt).filter(Boolean) as string[];
      const ahora = mandadosAhora.get(email);
      if (ahora) fechas.push(ahora);
      return {
        email,
        nombre: [primera?.firstName, primera?.lastName].filter(Boolean).join(" "),
        detalle: [...new Set(suyas.map((v) => (v.origin === "invitacion" ? "Invitación" : ESTADO[v.status] ?? v.status)))].join(" · "),
        recibidaAt: fechas.sort().at(-1),
      };
    };
    const confirmada = (v: TicketDelivery) => v.status === "pending" || v.status === "sent";
    const faltan: Persona[] = [];
    const recibieron: Persona[] = [];
    for (const d of conEntrada) {
      const p = persona(d.email, confirmada);
      (d.recibida || mandadosAhora.has(d.email) ? recibieron : faltan).push(p);
    }
    const yaEstan = new Set(conEntrada.map((d) => d.email));
    const confirmar: Persona[] = [];
    for (const [email, suyas] of porMail) {
      if (yaEstan.has(email) || !suyas.some((v) => v.status === "por_confirmar" || v.status === "vencido")) continue;
      confirmar.push(persona(email, (v) => v.status === "por_confirmar" || v.status === "vencido"));
    }
    const orden = (a: Persona, b: Persona) => a.nombre.localeCompare(b.nombre, "es");
    return { faltan: faltan.sort(orden), recibieron: recibieron.sort(orden), confirmar: confirmar.sort(orden) };
  }, [ventas, mandadosAhora]);

  // Arrancan tildados los que faltan (una sola vez, cuando ya están las ventas).
  const sel = useMemo(() => tildados ?? new Set(grupos.faltan.map((p) => p.email)), [tildados, grupos.faltan]);
  const conEntrada = new Set([...grupos.faltan, ...grupos.recibieron].map((p) => p.email));
  const elegidos = [...sel].filter((e) => conEntrada.has(e));
  const reenvios = elegidos.filter((e) => grupos.recibieron.some((p) => p.email === e)).length;

  const visibles = useMemo(() => {
    const q = foldText(busqueda.trim());
    const lista = grupos[grupo];
    return q ? lista.filter((p) => foldText(`${p.nombre} ${p.email}`).includes(q)) : lista;
  }, [grupos, grupo, busqueda]);

  const tildar = (email: string, si: boolean) => {
    const s = new Set(sel);
    if (si) s.add(email);
    else s.delete(email);
    setTildados(s);
  };
  const tildarVisibles = (si: boolean) => {
    const s = new Set(sel);
    for (const p of visibles) {
      if (si) s.add(p.email);
      else s.delete(p.email);
    }
    setTildados(s);
  };

  const mail = useMemo(
    () =>
      ubic
        ? armarMailUbicacion({
            nombre: grupos.faltan[0]?.nombre || grupos.recibieron[0]?.nombre || "Juan",
            evento: evento.name,
            fecha: evento.date,
            flyer: evento.image || null,
            lugar: ubic.lugar,
            mapsUrl: ubic.mapsUrl || null,
            indicaciones: ubic.indicaciones || null,
          })
        : null,
    [ubic, evento, grupos]
  );

  const prueba = async () => {
    setMandando("prueba");
    const r = await pedirEnvioUbicacion({ eventId: evento.id, prueba: true });
    setMandando(null);
    if (r.error) toast.error(r.error);
    else toast.success(`Te mandamos la prueba a ${r.prueba}`);
  };

  /** Manda a los tildados, en partes hasta que no quede nadie (el servidor corta cada ~40 s). */
  const enviar = async () => {
    const n = elegidos.length;
    const ok = await confirm({
      title: "Mandar la ubicación",
      description:
        `Le llega un mail con la ubicación de ${evento.name} a ${n} persona${n === 1 ? "" : "s"}.` +
        (reenvios ? ` ${reenvios === 1 ? "Una ya la había recibido" : `${reenvios} ya la habían recibido`}: le${reenvios === 1 ? "" : "s"} llega otra vez.` : ""),
      confirmText: `Mandar a ${n}`,
    });
    if (!ok) return;
    setMandando("envio");
    setAvance(0);
    const desde = new Date().toISOString();
    let total = 0;
    let completo = false;
    for (;;) {
      const r = await pedirEnvioUbicacion({ eventId: evento.id, emails: elegidos, desde });
      total += r.enviados ?? 0;
      setAvance(total);
      if (r.error) {
        toast.error(total ? `Se mandaron ${total}, pero se cortó: ${r.error}` : r.error);
        break;
      }
      if (!r.restantes) {
        completo = true;
        toast.success(total ? `Ubicación mandada a ${total} persona${total === 1 ? "" : "s"}` : "No había a quién mandar");
        break;
      }
    }
    setMandando(null);
    if (total) {
      if (completo) {
        const m = new Map(mandadosAhora);
        for (const e of elegidos) m.set(e, desde);
        setMandadosAhora(m);
        setTildados(new Set());
      }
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
        <button
          onClick={() => void enviar()}
          disabled={!!mandando || elegidos.length === 0}
          className="btn-celeste min-h-[44px] px-6 disabled:opacity-50"
        >
          {mandando === "envio" ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Mandando… {avance > 0 ? avance : ""}
            </>
          ) : elegidos.length === 0 ? (
            "Tildá a quién mandar"
          ) : (
            `Mandar a ${elegidos.length}`
          )}
        </button>
      </div>
    ) : undefined;

  const pestanas: { id: Grupo; texto: string }[] = [
    { id: "faltan", texto: "Faltan" },
    { id: "recibieron", texto: "Ya la recibieron" },
    { id: "confirmar", texto: "Por confirmar" },
  ];
  const visiblesTildados = visibles.filter((p) => sel.has(p.email)).length;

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

          <div>
            <div className="grid grid-cols-3 border border-border" role="tablist">
              {pestanas.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={grupo === t.id}
                  onClick={() => setGrupo(t.id)}
                  className={`min-h-[44px] px-1 text-[11px] font-bold uppercase leading-tight tracking-wide sm:text-xs ${
                    grupo === t.id ? "bg-tinta text-papel" : "hover:bg-secondary"
                  }`}
                >
                  {t.texto} ({grupos[t.id].length})
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {grupo === "faltan"
                ? "Tienen entrada (pago confirmado o invitación) y todavía no recibieron la ubicación."
                : grupo === "recibieron"
                  ? "Ya la recibieron. Tildalos sólo si querés mandársela otra vez (por ejemplo, si cambió la ubicación)."
                  : "El pago todavía no está confirmado: no se les puede mandar. Al confirmarlo pasan a Faltan."}
            </p>
          </div>

          {grupos[grupo].length > 5 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre o mail"
                className="input-techno w-full pl-10"
              />
            </div>
          )}

          {visibles.length === 0 ? (
            <p className="border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              {busqueda ? "Nadie coincide con la búsqueda." : grupo === "faltan" ? "No falta nadie: todos los que tienen entrada ya la recibieron." : "No hay nadie acá."}
            </p>
          ) : (
            <div className="border border-border">
              {grupo !== "confirmar" && (
                <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/50 px-3 py-1.5 text-xs">
                  <span className="font-bold uppercase tracking-wider">
                    {visiblesTildados} de {visibles.length} tildados
                  </span>
                  <span className="flex gap-1">
                    <button onClick={() => tildarVisibles(true)} className="min-h-[36px] px-2 font-semibold underline">
                      Todos
                    </button>
                    <button onClick={() => tildarVisibles(false)} className="min-h-[36px] px-2 font-semibold underline">
                      Ninguno
                    </button>
                  </span>
                </div>
              )}
              <ul className="max-h-[320px] divide-y divide-border overflow-y-auto">
                {visibles.map((p) => {
                  const fila = (
                    <>
                      {grupo !== "confirmar" && (
                        <input
                          type="checkbox"
                          checked={sel.has(p.email)}
                          onChange={(e) => tildar(p.email, e.target.checked)}
                          disabled={!!mandando}
                          className="mt-0.5 h-5 w-5 flex-shrink-0 accent-celeste"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {p.nombre || <span className="text-muted-foreground">Sin nombre</span>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                      </span>
                      <span className="flex-shrink-0 text-right text-[11px] text-muted-foreground">
                        <span className="block">{p.detalle}</span>
                        {p.recibidaAt && <span className="block text-green-700">Recibió {hace(p.recibidaAt)}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={p.email}>
                      {grupo === "confirmar" ? (
                        <div className="flex items-start gap-3 px-3 py-2 opacity-70">{fila}</div>
                      ) : (
                        <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-secondary/40">{fila}</label>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {mail && (
            <details className="border border-border">
              <summary className="cursor-pointer px-3 py-2 text-xs font-bold uppercase tracking-wider">
                Ver el mail · <span className="font-normal normal-case text-muted-foreground">{mail.asunto}</span>
              </summary>
              <iframe
                title="Vista previa del mail"
                sandbox=""
                srcDoc={mail.html}
                className="h-[420px] w-full border-t border-border bg-white"
              />
            </details>
          )}
        </div>
      )}
    </ModalAdmin>
  );
};

export default UbicacionModal;
