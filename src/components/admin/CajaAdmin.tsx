import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, Pencil, Plus, Receipt, Search, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useConfirm } from "@/components/ConfirmDialog";
import MovimientoModal from "@/components/admin/MovimientoModal";
import { VerComprobanteModal } from "@/components/admin/Comprobante";
import { borrarMovimiento, fetchMovimientos } from "@/lib/caja";
import {
  calcularSaldo,
  fechaCorta,
  gastosPorCategoria,
  transferidoPorDestino,
  type MovimientoCaja,
  type TipoMovimiento,
} from "@/lib/cajaCalculo";
import { removeComprobante } from "@/lib/comprobantes";
import { descargarCsv } from "@/lib/csv";
import { fetchDeliveries, type TicketDelivery } from "@/lib/deliveries";
import { fmtPrecio, fmtTotales, MONEDAS, sumarPorMoneda, type Totales } from "@/lib/moneda";
import { fetchPaymentAccounts, type PaymentAccount } from "@/lib/paymentAccounts";
import { foldText } from "@/lib/utils";

/**
 * Pestañas Gastos y Transferencias (v52). Es el mismo componente con otro
 * `tipo`: los dos comparten la tabla, el saldo y el formulario.
 *
 * Arriba va el SALDO: lo cobrado (ventas confirmadas, y las devueltas, que
 * también entraron), menos lo devuelto, los gastos y lo transferido. Es lo que
 * debería quedar en las cuentas de cobro. Nunca suma pesos con dólares.
 */
const CajaAdmin = ({ tipo }: { tipo: TipoMovimiento }) => {
  const { events } = useAuth();
  const confirm = useConfirm();
  const esGasto = tipo === "gasto";

  const [movimientos, setMovimientos] = useState<MovimientoCaja[] | null>(null);
  const [ventas, setVentas] = useState<TicketDelivery[] | null>(null);
  const [cuentas, setCuentas] = useState<PaymentAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState<MovimientoCaja | "nuevo" | null>(null);
  const [viendo, setViendo] = useState<MovimientoCaja | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [mes, setMes] = useState("");

  const cargar = useCallback(async () => {
    try {
      const [m, v, c] = await Promise.all([fetchMovimientos(), fetchDeliveries(), fetchPaymentAccounts()]);
      setMovimientos(m);
      setVentas(v);
      setCuentas(c);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const saldo = useMemo(
    () =>
      movimientos && ventas
        ? calcularSaldo(
            ventas.map((v) => ({ status: v.status, value: v.value, refundAmount: v.refundAmount, eventId: v.eventId })),
            movimientos,
            events.map((e) => ({ id: e.id, currency: e.currency, paymentAccountId: e.paymentAccountId }))
          )
        : null,
    [movimientos, ventas, events]
  );

  const delTipo = useMemo(() => (movimientos ?? []).filter((m) => m.tipo === tipo), [movimientos, tipo]);
  const meses = useMemo(() => [...new Set(delTipo.map((m) => m.fecha.slice(0, 7)))].sort().reverse(), [delTipo]);

  const cuentaDe = (id?: string) => cuentas.find((c) => c.id === id);
  const eventoDe = (id?: string) => events.find((e) => e.id === id);

  const visibles = useMemo(() => {
    const q = foldText(busqueda.trim());
    return delTipo.filter((m) => {
      if (mes && !m.fecha.startsWith(mes)) return false;
      if (!q) return true;
      const texto = [m.concepto, m.categoria, m.destino, m.notas, cuentaDe(m.cuentaId)?.label, eventoDe(m.eventoId)?.name]
        .filter(Boolean)
        .join(" ");
      return foldText(texto).includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delTipo, busqueda, mes, cuentas, events]);

  const totalVisible = sumarPorMoneda(visibles, (m) => m.monto, (m) => m.moneda);

  const borrar = async (m: MovimientoCaja) => {
    const ok = await confirm({
      title: esGasto ? "Borrar el gasto" : "Borrar la transferencia",
      description: `${m.concepto} · ${fmtPrecio(m.monto, m.moneda)}. ${m.comprobante ? "Se borra también su comprobante. " : ""}No se puede deshacer.`,
      confirmText: "Borrar",
      destructive: true,
    });
    if (!ok) return;
    const r = await borrarMovimiento(m.id);
    if (!r.ok) return toast.error(r.error ?? "No se pudo borrar");
    if (m.comprobante) void removeComprobante(m.comprobante);
    toast.success("Borrado");
    await cargar();
  };

  const exportar = () => {
    const nombreMes = mes ? `-${mes}` : "";
    descargarCsv(
      `${esGasto ? "gastos" : "transferencias"}${nombreMes}`,
      [
        "Fecha",
        "Concepto",
        esGasto ? "Categoría" : "A quién",
        "Moneda",
        "Monto",
        "Cuenta",
        "Evento",
        "Comprobante",
        "Notas",
      ],
      visibles.map((m) => [
        fechaCorta(m.fecha),
        m.concepto,
        esGasto ? m.categoria ?? "" : m.destino ?? "",
        m.moneda,
        m.monto,
        cuentaDe(m.cuentaId)?.label ?? "",
        eventoDe(m.eventoId)?.name ?? "",
        m.comprobante ? "Sí" : "No",
        m.notas ?? "",
      ])
    );
  };

  if (error) {
    return <p className="border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>;
  }
  if (!movimientos || !saldo) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Cargando…</p>;
  }

  return (
    <div className="space-y-6">
      <ResumenSaldo saldo={saldo.total} />

      {esGasto ? (
        <PorGrupo
          titulo="Por categoría"
          filas={gastosPorCategoria(movimientos).map((f) => ({ nombre: f.categoria, totales: f.totales, cantidad: f.cantidad }))}
        />
      ) : (
        <>
          <PorGrupo
            titulo="A quién se transfirió"
            filas={transferidoPorDestino(movimientos).map((f) => ({
              nombre: f.destino,
              destacado: f.esAdministrador,
              totales: f.totales,
              cantidad: f.cantidad,
            }))}
          />
          <PorCuenta porCuenta={saldo.porCuenta} cuentas={cuentas} />
        </>
      )}

      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder={esGasto ? "Buscar por concepto, categoría, evento…" : "Buscar por concepto, persona, evento…"}
              className="input-techno w-full pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select value={mes} onChange={(e) => setMes(e.target.value)} className="input-techno col-span-2 min-h-[44px] w-full min-w-0 sm:w-auto">
              <option value="">Todos los meses</option>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {nombreMes(m)}
                </option>
              ))}
            </select>
            <button
              onClick={exportar}
              disabled={!visibles.length}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> CSV
            </button>
            <button
              onClick={() => setEditando("nuevo")}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-foreground px-4 text-sm font-semibold text-background"
            >
              <Plus className="h-4 w-4" /> {esGasto ? "Gasto" : "Transferencia"}
            </button>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          {visibles.length} {esGasto ? (visibles.length === 1 ? "gasto" : "gastos") : visibles.length === 1 ? "transferencia" : "transferencias"}
          {visibles.length > 0 && <> · <b className="text-foreground">{fmtTotales(totalVisible)}</b></>}
        </p>

        {visibles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {delTipo.length === 0
              ? esGasto
                ? "Todavía no hay gastos cargados."
                : "Todavía no hay transferencias cargadas."
              : "Nada coincide con la búsqueda."}
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {visibles.map((m) => {
              const cuenta = cuentaDe(m.cuentaId);
              const evento = eventoDe(m.eventoId);
              return (
                <li key={m.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3 sm:justify-start">
                      <p className="truncate font-semibold">{m.concepto}</p>
                      <p className="shrink-0 font-black tabular-nums sm:hidden">{fmtPrecio(m.monto, m.moneda)}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {fechaCorta(m.fecha)}
                      {esGasto ? (m.categoria ? ` · ${m.categoria}` : "") : ` · a ${m.destino}`}
                      {cuenta ? ` · desde ${cuenta.label}` : ""}
                      {evento ? ` · ${evento.name}` : ""}
                    </p>
                    {m.notas && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{m.notas}</p>}
                  </div>
                  <p className="hidden shrink-0 text-right font-black tabular-nums sm:block">{fmtPrecio(m.monto, m.moneda)}</p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => (m.comprobante ? setViendo(m) : setEditando(m))}
                      title={m.comprobante ? "Ver comprobante" : "Sin comprobante: agregar"}
                      className={`inline-flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-secondary ${
                        m.comprobante ? "" : "text-amber-600"
                      }`}
                    >
                      <Receipt className="h-4 w-4" />
                      <span className="sm:hidden">{m.comprobante ? "Comprobante" : "Sin comprobante"}</span>
                    </button>
                    <button onClick={() => setEditando(m)} aria-label="Editar" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-secondary">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => void borrar(m)}
                      aria-label="Borrar"
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editando && (
        <MovimientoModal
          tipo={tipo}
          movimiento={editando === "nuevo" ? undefined : editando}
          cuentas={cuentas}
          onClose={() => setEditando(null)}
          onGuardado={cargar}
        />
      )}
      {viendo?.comprobante && (
        <VerComprobanteModal
          path={viendo.comprobante}
          titulo={`${viendo.concepto} · ${fmtPrecio(viendo.monto, viendo.moneda)}`}
          onClose={() => setViendo(null)}
        />
      )}
    </div>
  );
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (ym: string) => {
  const [a, m] = ym.split("-");
  const nombre = MESES[Number(m) - 1] ?? m;
  return `${nombre[0].toUpperCase()}${nombre.slice(1)} ${a}`;
};

const hay = (t: Totales) => t.UYU !== 0 || t.USD !== 0;

/** Como `fmtTotales`, pero un saldo negativo dice "−$20.000" y no "$-20.000". */
const fmtSaldo = (t: Totales) => {
  const partes = MONEDAS.filter((m) => Math.round(t[m]) !== 0).map(
    (m) => `${t[m] < 0 ? "−" : ""}${fmtPrecio(Math.round(Math.abs(t[m])), m)}`
  );
  return partes.length ? partes.join(" · ") : fmtPrecio(0);
};

/** Cobrado − devuelto − gastos − transferido = queda en las cuentas. */
const ResumenSaldo = ({ saldo }: { saldo: ReturnType<typeof calcularSaldo>["total"] }) => {
  const filas: Array<{ label: string; valor: Totales; signo: string; fuerte?: boolean }> = [
    { label: "Cobrado", valor: saldo.cobrado, signo: "" },
    { label: "Devuelto", valor: saldo.devuelto, signo: "−" },
    { label: "Gastos", valor: saldo.gastos, signo: "−" },
    { label: "Transferido", valor: saldo.transferido, signo: "−" },
    { label: "Queda en las cuentas", valor: saldo.queda, signo: "=", fuerte: true },
  ];
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground">Saldo</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {filas.map((f) => (
          <div
            key={f.label}
            className={`rounded-xl border p-3 md:p-4 ${f.fuerte ? "col-span-2 border-foreground bg-foreground text-background lg:col-span-1" : "border-border bg-card"}`}
          >
            <p className={`text-[11px] uppercase tracking-wider ${f.fuerte ? "opacity-80" : "text-muted-foreground"}`}>
              {f.signo && <span className="mr-1">{f.signo}</span>}
              {f.label}
            </p>
            <p className="mt-1 text-lg font-black tabular-nums md:text-xl">{fmtSaldo(f.valor)}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Cobrado son las ventas con el pago confirmado (y las devueltas, que también entraron). Si "queda" no coincide con el
        banco, falta cargar algún gasto o transferencia.
      </p>
    </section>
  );
};

const PorGrupo = ({
  titulo,
  filas,
}: {
  titulo: string;
  filas: Array<{ nombre: string; destacado?: boolean; totales: Totales; cantidad: number }>;
}) => {
  if (!filas.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground">{titulo}</h2>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {filas.map((f) => (
          <li key={f.nombre} className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
            <span className="min-w-0 truncate text-sm">
              <span className={f.destacado ? "font-bold" : "font-semibold"}>{f.nombre}</span>
              {f.destacado && <span className="ml-2 text-[10px] uppercase tracking-wider text-muted-foreground">administrador</span>}
              <span className="ml-2 text-xs text-muted-foreground">({f.cantidad})</span>
            </span>
            <span className="shrink-0 font-black tabular-nums">{fmtTotales(f.totales)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Lo que entró y salió de cada cuenta de cobro. */
const PorCuenta = ({
  porCuenta,
  cuentas,
}: {
  porCuenta: ReturnType<typeof calcularSaldo>["porCuenta"];
  cuentas: PaymentAccount[];
}) => {
  const filas = Object.entries(porCuenta)
    .map(([id, s]) => ({ id, nombre: id ? cuentas.find((c) => c.id === id)?.label ?? "Cuenta borrada" : "Sin cuenta / efectivo", s }))
    .filter((f) => hay(f.s.cobrado) || hay(f.s.devuelto) || hay(f.s.gastos) || hay(f.s.transferido))
    .sort((a, b) => Number(!a.id) - Number(!b.id) || a.nombre.localeCompare(b.nombre));
  if (!filas.length) return null;
  const salio = (s: (typeof filas)[number]["s"]) => ({
    UYU: s.devuelto.UYU + s.gastos.UYU + s.transferido.UYU,
    USD: s.devuelto.USD + s.gastos.USD + s.transferido.USD,
  });
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground">Por cuenta</h2>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {filas.map((f) => (
          <li key={f.id || "sin"} className="grid grid-cols-2 gap-x-3 gap-y-0.5 px-3 py-2.5 text-sm sm:grid-cols-4 sm:px-4">
            <span className="col-span-2 truncate font-semibold sm:col-span-1">{f.nombre}</span>
            <span className="text-xs text-muted-foreground sm:text-sm">
              Entró <b className="text-foreground tabular-nums">{hay(f.s.cobrado) ? fmtTotales(f.s.cobrado) : "—"}</b>
            </span>
            <span className="text-xs text-muted-foreground sm:text-sm">
              Salió <b className="text-foreground tabular-nums">{hay(salio(f.s)) ? fmtTotales(salio(f.s)) : "—"}</b>
            </span>
            <span className="col-span-2 text-xs text-muted-foreground sm:col-span-1 sm:text-right sm:text-sm">
              Queda <b className={`tabular-nums ${f.s.queda.UYU < 0 || f.s.queda.USD < 0 ? "text-destructive" : "text-foreground"}`}>{fmtSaldo(f.s.queda)}</b>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default CajaAdmin;
