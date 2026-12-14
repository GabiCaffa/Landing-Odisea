import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MailPlus, Play, Trash2, UserX } from "lucide-react";
import { useConfirm } from "@/components/ConfirmDialog";
import { useAuth } from "@/contexts/AuthContext";
import CampanaModal from "@/components/admin/CampanaModal";
import BaseContactos from "@/components/admin/BaseContactos";
import { contarBase, fetchLugaresBase, type LugarBase } from "@/lib/baseMailing";
import {
  agregarBaja,
  borrarCampana,
  enviarCampana,
  fetchBajas,
  fetchCampanas,
  quitarBaja,
  ROTULO_AUDIENCIA,
  type Baja,
  type Campana,
} from "@/lib/campanas";

/**
 * Pestaña Mails (v54): las campañas mandadas y la lista de bajas.
 *
 * Una campaña que se cortó (Resend caído, se cerró la pestaña) queda como
 * **incompleta** con un botón "Seguir": sigue con los que faltan, sin repetirle
 * a nadie, porque la base sabe a quién ya le llegó.
 */
const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const CampanasAdmin = () => {
  const confirm = useConfirm();
  const { events } = useAuth();
  const [campanas, setCampanas] = useState<Campana[] | null>(null);
  const [bajas, setBajas] = useState<Baja[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);
  const [siguiendo, setSiguiendo] = useState<{ id: string; total: number } | null>(null);
  const [emailBaja, setEmailBaja] = useState("");
  const [verBajas, setVerBajas] = useState(false);
  const [lugares, setLugares] = useState<LugarBase[] | null>(null);
  const [totalBase, setTotalBase] = useState<number | null>(null);
  const [errorBase, setErrorBase] = useState<string | null>(null);

  // La base (v56) va aparte: si falta la migración, las campañas siguen andando.
  const cargarBase = useCallback(async () => {
    try {
      const [l, t] = await Promise.all([fetchLugaresBase(), contarBase()]);
      setLugares(l);
      setTotalBase(t);
      setErrorBase(null);
    } catch (e) {
      setErrorBase(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const cargar = useCallback(async () => {
    try {
      const [c, b] = await Promise.all([fetchCampanas(), fetchBajas()]);
      setCampanas(c);
      setBajas(b);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void cargar();
    void cargarBase();
  }, [cargar, cargarBase]);

  const nombresEventos = (ids: string[]) =>
    ids.map((id) => events.find((e) => e.id === id)?.name ?? "evento borrado").join(", ");

  const seguir = async (c: Campana) => {
    setSiguiendo({ id: c.id, total: c.enviados });
    try {
      const r = await enviarCampana(c.id, (total) => setSiguiendo({ id: c.id, total }));
      if (r.error) toast.error(`${r.error} Van ${r.total}.`);
      else toast.success(`Campaña terminada: ${r.total} enviados`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSiguiendo(null);
      await cargar();
    }
  };

  const borrar = async (c: Campana) => {
    const ok = await confirm({
      title: "Borrar la campaña de la lista",
      description: `"${c.asunto}". Los mails que salieron no se pueden recuperar; esto sólo la saca del historial.`,
      confirmText: "Borrar",
      destructive: true,
    });
    if (!ok) return;
    try {
      await borrarCampana(c.id);
      await cargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const anotarBaja = async () => {
    try {
      await agregarBaja(emailBaja);
      setEmailBaja("");
      toast.success("Anotado: no recibe más campañas");
      await cargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const sacarBaja = async (b: Baja) => {
    const ok = await confirm({
      title: "Volver a mandarle mails",
      description: `${b.email} se dio de baja${b.origen === "link" ? " desde el link del mail" : ""}. Sacalo sólo si la persona te lo pidió.`,
      confirmText: "Sacar de las bajas",
    });
    if (!ok) return;
    try {
      await quitarBaja(b.email);
      await cargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  if (error) {
    return <p className="border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>;
  }
  if (!campanas) return <p className="py-12 text-center text-sm text-muted-foreground">Cargando…</p>;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm text-muted-foreground">
          Mails de novedades a los registrados, a los que compraron o a la base de compradores por ciudad. Cada
          mail lleva su link de baja, y los dados de baja no reciben nada.
        </p>
        <button
          onClick={() => setNueva(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-foreground px-5 text-sm font-semibold text-background"
        >
          <MailPlus className="h-4 w-4" /> Nueva campaña
        </button>
      </div>

      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider">Campañas</h3>
        {campanas.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Todavía no se mandó ninguna.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {campanas.map((c) => {
              const activa = siguiendo?.id === c.id;
              return (
                <li key={c.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.asunto}</p>
                    <p className="text-xs text-muted-foreground">
                      {fechaHora(c.createdAt)} · {ROTULO_AUDIENCIA[c.audiencia.tipo]}
                      {c.audiencia.tipo === "base"
                        ? ` · ${c.audiencia.lugares?.length ? c.audiencia.lugares.join(", ") : "todas las ciudades"}`
                        : c.audiencia.tipo !== "registrados" &&
                          c.audiencia.eventos.length > 0 &&
                          ` de ${nombresEventos(c.audiencia.eventos)}`}
                      {c.audiencia.promociona && ` · promociona ${nombresEventos([c.audiencia.promociona])}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        c.terminadaAt ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {activa ? `Mandando… ${siguiendo.total}` : `${c.enviados} enviados${c.terminadaAt ? "" : " · incompleta"}`}
                    </span>
                    {!c.terminadaAt && (
                      <button
                        onClick={() => seguir(c)}
                        disabled={siguiendo !== null}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold hover:bg-secondary disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" /> Seguir
                      </button>
                    )}
                    <button
                      onClick={() => borrar(c)}
                      disabled={activa}
                      aria-label="Borrar del historial"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-secondary disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <BaseContactos lugares={lugares} total={totalBase} error={errorBase} onCambio={() => void cargarBase()} />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <UserX className="h-4 w-4" />
          <h3 className="flex-1 text-xs font-bold uppercase tracking-wider">Bajas ({bajas.length})</h3>
          {bajas.length > 0 && (
            <button onClick={() => setVerBajas((v) => !v)} className="text-xs font-semibold underline">
              {verBajas ? "Ocultar" : "Ver"}
            </button>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={emailBaja}
            onChange={(e) => setEmailBaja(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && emailBaja.trim() && anotarBaja()}
            placeholder="Email de alguien que pidió la baja"
            className="input-techno flex-1"
            type="email"
          />
          <button
            onClick={anotarBaja}
            disabled={!emailBaja.trim()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50"
          >
            Anotar baja
          </button>
        </div>
        {verBajas && (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border text-sm">
            {bajas.map((b) => (
              <li key={b.email} className="flex items-center gap-2 px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate">{b.email}</span>
                <span className="text-xs text-muted-foreground">
                  {b.origen === "link" ? "desde el mail" : "a mano"} · {fechaHora(b.createdAt)}
                </span>
                <button onClick={() => sacarBaja(b)} className="min-h-[36px] px-2 text-xs font-semibold underline">
                  Sacar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {nueva && <CampanaModal onClose={() => setNueva(false)} onCambio={() => void cargar()} lugares={lugares ?? []} />}
    </div>
  );
};

export default CampanasAdmin;
