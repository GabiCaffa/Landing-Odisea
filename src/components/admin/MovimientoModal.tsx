import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import ModalAdmin from "@/components/admin/ModalAdmin";
import { CampoComprobante, type ComprobanteValor } from "@/components/admin/Comprobante";
import { useAuth } from "@/contexts/AuthContext";
import { getComprobanteUrl, removeComprobante } from "@/lib/comprobantes";
import { actualizarMovimiento, CATEGORIAS_GASTO, crearMovimiento } from "@/lib/caja";
import { ADMINISTRADOR, hoyLocal, type DestinoTransferencia, type MovimientoCaja, type TipoMovimiento } from "@/lib/cajaCalculo";
import { MONEDAS, MONEDA_NOMBRE, simbolo, type Moneda } from "@/lib/moneda";
import type { PaymentAccount } from "@/lib/paymentAccounts";

/**
 * Cargar o corregir un gasto o una transferencia (v52).
 *
 * El comprobante funciona como en Devolver (v51): se sube al elegirlo, lo que
 * se subió y no se guardó se borra al cerrar, y el que se reemplaza o se quita
 * se borra recién DESPUÉS de guardar, para no perder la prueba si falla.
 */
const MovimientoModal = ({
  tipo,
  movimiento,
  cuentas,
  onClose,
  onGuardado,
}: {
  tipo: TipoMovimiento;
  /** Si viene, se edita; si no, se crea. */
  movimiento?: MovimientoCaja;
  cuentas: PaymentAccount[];
  onClose: () => void;
  onGuardado: () => void | Promise<void>;
}) => {
  const { events } = useAuth();
  const esGasto = tipo === "gasto";
  const original = movimiento?.comprobante ?? null;

  const [fecha, setFecha] = useState(movimiento?.fecha ?? hoyLocal());
  const [monto, setMonto] = useState(movimiento ? String(movimiento.monto) : "");
  const [moneda, setMoneda] = useState<Moneda>(movimiento?.moneda ?? "UYU");
  const [cuentaId, setCuentaId] = useState(movimiento?.cuentaId ?? "");
  const [eventoId, setEventoId] = useState(movimiento?.eventoId ?? "");
  const [concepto, setConcepto] = useState(movimiento?.concepto ?? "");
  const [categoria, setCategoria] = useState(movimiento?.categoria ?? "");
  const [destinoTipo, setDestinoTipo] = useState<DestinoTransferencia>(movimiento?.destinoTipo ?? "administrador");
  const [destino, setDestino] = useState(
    movimiento?.destinoTipo === "tercero" ? movimiento.destino ?? "" : ""
  );
  const [notas, setNotas] = useState(movimiento?.notas ?? "");
  const [comprobante, setComprobante] = useState<ComprobanteValor | null>(
    original ? { path: original, tipo: original } : null
  );
  const [guardando, setGuardando] = useState(false);
  const subidos = useRef(new Set<string>());
  const guardado = useRef(false);

  useEffect(() => {
    if (!original) return;
    let vivo = true;
    void getComprobanteUrl(original).then((r) => {
      if (vivo && r.ok && r.url) setComprobante((c) => (c?.path === original ? { ...c, previewUrl: r.url } : c));
    });
    return () => {
      vivo = false;
    };
  }, [original]);

  // Al elegir un evento, la moneda y la cuenta se proponen las suyas (sólo al crear).
  const elegirEvento = (id: string) => {
    setEventoId(id);
    const ev = events.find((e) => e.id === id);
    if (ev && !movimiento) {
      setMoneda(ev.currency);
      if (!cuentaId && ev.paymentAccountId) setCuentaId(ev.paymentAccountId);
    }
  };

  const cerrar = () => {
    if (!guardado.current) for (const p of subidos.current) void removeComprobante(p);
    onClose();
  };

  // "$1.500" o "1500,50": puntos de miles fuera, coma decimal (como parseMoney).
  const montoNum = Number(monto.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  const faltas = [
    !(Number.isFinite(montoNum) && montoNum > 0) && "el monto",
    !concepto.trim() && "el concepto",
    !fecha && "la fecha",
    !esGasto && destinoTipo === "tercero" && !destino.trim() && "a quién",
  ].filter(Boolean) as string[];

  const guardar = async () => {
    if (faltas.length) return;
    const final = comprobante?.path ?? null;
    setGuardando(true);
    const datos = {
      tipo,
      fecha,
      monto: montoNum,
      moneda,
      cuentaId: cuentaId || null,
      eventoId: eventoId || null,
      concepto,
      categoria: esGasto ? categoria : null,
      destinoTipo: esGasto ? null : destinoTipo,
      destino: esGasto ? null : destinoTipo === "administrador" ? ADMINISTRADOR : destino,
      comprobante: final !== original ? final : undefined,
      notas,
    };
    const r = movimiento ? await actualizarMovimiento(movimiento.id, datos) : await crearMovimiento(datos);
    setGuardando(false);
    if (!r.ok) return toast.error(r.error ?? "No se pudo guardar");
    guardado.current = true;
    for (const p of subidos.current) if (p !== final) void removeComprobante(p);
    if (original && original !== final) void removeComprobante(original);
    toast.success(movimiento ? "Guardado" : esGasto ? "Gasto cargado" : "Transferencia cargada");
    await onGuardado();
    onClose();
  };

  // Las cuentas desactivadas se muestran sólo si este movimiento ya la usa.
  const cuentasVisibles = cuentas.filter((c) => c.active || c.id === cuentaId);
  // Eventos: los más nuevos primero (casi siempre es la fecha que pasó hace poco).
  const eventosOrdenados = [...events].sort((a, b) => b.date.localeCompare(a.date));

  const boton =
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors";
  const etiqueta = "text-xs font-bold uppercase tracking-wider";

  return (
    <ModalAdmin
      titulo={movimiento ? (esGasto ? "Editar gasto" : "Editar transferencia") : esGasto ? "Nuevo gasto" : "Nueva transferencia"}
      subtitulo={esGasto ? "Lo que pagó la web" : "Plata que salió de las cuentas de cobro"}
      onClose={cerrar}
      ancho="lg"
      pie={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {faltas.length > 0 && (
            <span className="mr-auto text-xs text-muted-foreground">Falta {faltas.join(", ")}.</span>
          )}
          <button onClick={cerrar} className={`${boton} border border-border hover:bg-secondary`}>
            Cancelar
          </button>
          <button
            onClick={() => void guardar()}
            disabled={faltas.length > 0 || guardando}
            className={`${boton} bg-foreground text-background disabled:opacity-50`}
          >
            {guardando ? "Guardando..." : "Guardar"}
          </button>
        </div>
      }
    >
      <div className="space-y-4 px-4 py-4 sm:px-6">
        {!esGasto && (
          <fieldset className="space-y-2">
            <legend className={etiqueta}>A quién</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["administrador", "tercero"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDestinoTipo(t)}
                  aria-pressed={destinoTipo === t}
                  className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold ${
                    destinoTipo === t ? "border-foreground bg-foreground text-background" : "border-border hover:bg-secondary"
                  }`}
                >
                  {t === "administrador" ? ADMINISTRADOR : "Otra persona"}
                </button>
              ))}
            </div>
            {destinoTipo === "tercero" && (
              <input
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                placeholder="Nombre de quien recibió"
                className="input-techno w-full"
                autoFocus
              />
            )}
          </fieldset>
        )}

        <label className="block space-y-1">
          <span className={etiqueta}>Concepto</span>
          <input
            value={concepto}
            onChange={(e) => setConcepto(e.target.value)}
            placeholder={esGasto ? "Anuncios de Meta – Halloween" : "Recaudación Halloween Colonia"}
            className="input-techno w-full"
          />
        </label>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <label className="block space-y-1">
            <span className={etiqueta}>Monto</span>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-muted-foreground">{simbolo(moneda)}</span>
              <input
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                inputMode="decimal"
                placeholder="0"
                className="input-techno w-full"
              />
            </div>
          </label>
          <label className="block space-y-1">
            <span className={etiqueta}>Moneda</span>
            <select value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)} className="input-techno">
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {MONEDA_NOMBRE[m]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className={etiqueta}>Fecha</span>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="input-techno w-full" />
          </label>
          {esGasto && (
            <label className="block space-y-1">
              <span className={etiqueta}>Categoría</span>
              <input
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                list="categorias-gasto"
                placeholder="Anuncios"
                className="input-techno w-full"
              />
              <datalist id="categorias-gasto">
                {CATEGORIAS_GASTO.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          )}
        </div>

        <label className="block space-y-1">
          <span className={etiqueta}>{esGasto ? "Se pagó desde" : "Salió de la cuenta"}</span>
          <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} className="input-techno w-full">
            <option value="">{esGasto ? "Otra (efectivo, tarjeta…)" : "Otra / no sé"}</option>
            {cuentasVisibles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} · {c.holderName}
                {!c.active ? " (desactivada)" : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className={etiqueta}>Evento (opcional)</span>
          <select value={eventoId} onChange={(e) => elegirEvento(e.target.value)} className="input-techno w-full">
            <option value="">{esGasto ? "General de la web" : "Ninguno en particular"}</option>
            {eventosOrdenados.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {e.date.slice(0, 10).split("-").reverse().join("/")}
              </option>
            ))}
          </select>
        </label>

        <CampoComprobante
          etiqueta="Comprobante (opcional)"
          ayuda={esGasto ? "La factura o el recibo. Pegalo con Ctrl+V, arrastralo o tocá para elegirlo." : "La captura o el PDF de la transferencia. Pegalo con Ctrl+V, arrastralo o tocá para elegirlo."}
          valor={comprobante}
          onChange={(v) => {
            if (v) subidos.current.add(v.path);
            setComprobante(v);
          }}
        />

        <label className="block space-y-1">
          <span className={etiqueta}>Notas (opcional)</span>
          <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} className="input-techno w-full" />
        </label>
      </div>
    </ModalAdmin>
  );
};

export default MovimientoModal;
