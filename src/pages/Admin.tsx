import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Search,
  ShieldCheck,
  TrendingUp,
  Ticket,
  Tag,
  UserPlus,
  X,
  Upload,
  ExternalLink,
  Image as ImageIcon,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Crop,
  Move,
  Lock,
  Send,
  Mail,
  CheckCircle2,
  Undo2,
  Calendar,
  Download,
  DollarSign,
  MapPin,
  Cake,
  Gift,
  Eye,
  CreditCard,
  Star,
  ClipboardPaste,
  Receipt,
  Clock,
  AlertTriangle,
  Palette,
  MessageSquare,
  MailX,
  ShoppingCart,
  QrCode,
} from "lucide-react";
import odiseaLogo from "@/assets/odisea-logo-black.png";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import { useConfirm } from "@/components/ConfirmDialog";
import LoadingScreen from "@/components/LoadingScreen";
import {
  useAuth,
  AdminEvent,
  NewEventInput,
  User,
  ImageTransform,
  DEFAULT_IMAGE_TRANSFORM,
  formatEventDate,
  isOfficialAdmin,
  isStaffRole,
} from "@/contexts/AuthContext";
import PhoneInput from "@/components/PhoneInput";
import LocationSelect from "@/components/LocationSelect";
import UserSearchSelect from "@/components/UserSearchSelect";
import {
  normalizePhone,
  formatPhoneDisplay,
  validateDocumentByCountry,
  documentLabelByCountry,
  documentPlaceholderByCountry,
  formatUruguayCedula,
  calcAge as ageFromBirthDate,
} from "@/lib/validators";
import { DEFAULT_COUNTRY_CODE } from "@/lib/locations";
import { CountryCode } from "libphonenumber-js";
import CargarVentasModal, {
  type DeliveryPrefill,
  type VentaRevisada,
} from "@/components/admin/CargarVentasModal";
import {
  CampoComprobante,
  VerComprobanteModal,
  type ComprobanteValor,
} from "@/components/admin/Comprobante";
import { removeComprobante } from "@/lib/comprobantes";
import { revisarDuplicados } from "@/lib/duplicadosVenta";
import { buildConfirmacionVenta, whatsappUrl } from "@/lib/ventaMessage";
import {
  TicketDelivery,
  DeliveryInput,
  DeliveryTicketLine,
  fetchDeliveries,
  createDelivery,
  updateDelivery,
  deleteDelivery,
  setDeliveryStatus,
  saveDeliveryTickets,
  ticketsSummary,
  ESTADO_LABEL,
  esConfirmada,
  moverPedidos,
  sinConfirmar as esSinConfirmar,
  type DeliveryStatus,
} from "@/lib/deliveries";
import MailRecuperoModal from "@/components/admin/MailRecuperoModal";
import { volvieronAPedir } from "@/lib/mailRecupero";
import { mapaRepetidos } from "@/lib/pedidosRepetidos";
import { AvisoRepetidos, ConfirmarRepetidoDialog, PreguntaRepetido, RespuestaRepetido } from "@/components/admin/PedidosRepetidos";
import FiltrosEntregasBarra from "@/components/admin/FiltrosEntregas";
import ComprobantesVentaModal from "@/components/admin/ComprobantesVenta";
import { ComprobanteVenta, comprobantesDe, fetchComprobantesVentas } from "@/lib/comprobantesVenta";
import {
  FILTROS_INICIALES,
  FiltrosEntregas,
  TODOS,
  entradasPorTipo,
  entradasQueCuentan,
  eventoGuardado,
  eventoPorDefecto,
  guardarEvento,
  hayFiltrosExtra,
  limpiarFiltros,
  opcionesPrecios,
  ordenar,
  opcionesEventos,
  opcionesTipos,
  pasaFiltros,
  comentarioDe,
} from "@/lib/filtrosEntregas";
import { foldText } from "@/lib/utils";
import {
  BirthdaySignup,
  BirthdayInput,
  fetchBirthdays,
  createBirthday,
  updateBirthday,
  deleteBirthday,
  setGiftGiven,
  setBirthdayStatus,
  uploadIdPhoto,
  removeIdPhoto,
  getIdPhotoUrl,
} from "@/lib/birthdays";
import { birthdayMessageFor, buildBirthdayWhatsAppUrl } from "@/lib/birthdayMessage";
import PromosAdmin from "@/components/admin/PromosAdmin";
import BannersAdmin from "@/components/admin/BannersAdmin";
import GaleriaAdmin from "@/components/admin/GaleriaAdmin";
import VotacionAdmin from "@/components/admin/VotacionAdmin";
import SorteosAdmin from "@/components/admin/SorteosAdmin";
import OrdenHomeEventos from "@/components/admin/OrdenHomeEventos";
import FiestaFormModal from "@/components/admin/FiestaFormModal";
import {
  EventCardPreview,
  CampoMoneda,
  FormField,
  ImageEditorControls,
  TicketsEditor,
} from "@/components/admin/CamposEvento";
import EventPromosEditor, {
  EventPromoSelection,
  problemasPromos,
  seleccionAGuardar,
  seleccionDesdeEvento,
} from "@/components/admin/EventPromosEditor";
import AdminShell from "@/components/admin/AdminShell";
import AsignarEventoCumple from "@/components/admin/AsignarEventoCumple";
import { BarraSeleccion, BotonSeleccionar, Casilla } from "@/components/admin/Seleccion";
import DevolucionModal from "@/components/admin/DevolucionModal";
import { deshacerDevolucion } from "@/lib/deliveries";
import { mandarEntradasConAviso } from "@/lib/ticketera";
import { useSeleccion } from "@/lib/seleccion";
import { borrarCumples, borrarVentas } from "@/lib/borrarEnLote";
import { deEventosPasados, sinEvento } from "@/lib/cumplesConEvento";
import BuscadorPanel, { IrA } from "@/components/admin/BuscadorPanel";
import TareasDelDia from "@/components/admin/TareasDelDia";
import CajaAdmin from "@/components/admin/CajaAdmin";
import CampanasAdmin from "@/components/admin/CampanasAdmin";
import PuertaAdmin from "@/components/admin/PuertaAdmin";
import HistoriaAdmin from "@/components/admin/HistoriaAdmin";
import { usePanelTema } from "@/lib/panelTema";
import { Pendientes, insigniasDe, usePendientesPanel } from "@/lib/pendientesPanel";
import UsersAdmin from "@/components/admin/UsersAdmin";
import BotonActualizarPaginas from "@/components/admin/BotonActualizarPaginas";
import CampoDireccion from "@/components/admin/CampoDireccion";
import { descargarCsv } from "@/lib/csv";
import { MONEDAS, Moneda, fmtPrecio, fmtTotales, simbolo, sumarPorMoneda } from "@/lib/moneda";
import { exportarVentasExcel } from "@/lib/exportarVentasExcel";
import { AdminTab, rotuloDePanel, tabsDe, usePuede } from "@/lib/adminPermisos";
import { saveEventPromos, descuentoDe } from "@/lib/ticketPromos";
import {
  PaymentAccount,
  PaymentAccountInput,
  fetchPaymentAccounts,
  createPaymentAccount,
  updatePaymentAccount,
  deletePaymentAccount,
  setDefaultAccount,
  accountSummary,
} from "@/lib/paymentAccounts";
import {
  TicketType,
  TicketTypeInput,
  EventTicket,
  fetchTicketTypes,
  createTicketType,
  updateTicketType,
  deleteTicketType,
  saveEventTickets,
  sortEventTickets,
} from "@/lib/ticketTypes";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/contexts/ThemeContext";
import {
  CARTEL_MAX,
  SITE_THEMES,
  SiteTheme,
  COMISION_MAX,
  THEME_LABELS,
  precioConComision,
} from "@/lib/siteSettings";
import { claveDeGrupo, diasDelGrupo, gruposExistentes } from "@/lib/grupos";
import { toast } from "sonner";

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

const Admin = () => {
  const { currentUser, logout, users, events, loading } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminTab>("dashboard");
  // Claro u oscuro del panel, y lo que espera en cada pestaña. Van antes de
  // los returns de abajo: los hooks no pueden quedar después de uno.
  const [tema, setTema] = usePanelTema();
  const tabsDelRol = currentUser && isStaffRole(currentUser.role) ? tabsDe(currentUser.role) : [];
  const pendientes = usePendientesPanel(tabsDelRol);
  const [buscando, setBuscando] = useState(false);
  // A dónde mandó el buscador o una tarea del inicio (pestaña + búsqueda).
  const [irA, setIrA] = useState<IrA | null>(null);
  const ir = (destino: Omit<IrA, "n">) => {
    setTab(destino.tab);
    setIrA({ ...destino, n: Date.now() });
    window.scrollTo({ top: 0 });
  };

  if (loading) return <LoadingScreen />;
  if (!currentUser) return <Navigate to="/login" replace />;
  if (!isStaffRole(currentUser.role)) return <Navigate to="/" replace />;

  // Qué pestañas ve el rol sale de `adminPermisos`, que es la misma tabla que
  // decide si adentro puede borrar o sólo mirar. Antes eran dos listas sueltas.
  const tabs = tabsDelRol;
  // La pestaña pedida que el rol no puede ver cae en la primera permitida.
  const activeTab: AdminTab = tabs.includes(tab) ? tab : tabs[0] ?? "dashboard";

  const handleLogout = async () => {
    const ok = await confirm({
      title: "Cerrar sesión",
      description: "¿Querés cerrar tu sesión del panel?",
      confirmText: "Cerrar sesión",
    });
    if (!ok) return;
    await logout();
    toast.success("Sesión cerrada");
    navigate("/");
  };

  return (
    <AdminShell
      tabs={tabs}
      activeTab={activeTab}
      onSelect={setTab}
      rotulo={rotuloDePanel(currentUser.role)}
      nombre={`${currentUser.firstName} ${currentUser.lastName}`}
      email={currentUser.email}
      onLogout={handleLogout}
      insignias={insigniasDe(pendientes)}
      tema={tema}
      onTema={setTema}
      // El buscador sirve si el rol ve ventas, usuarios o eventos.
      onBuscar={tabs.some((t) => t === "deliveries" || t === "users" || t === "events") ? () => setBuscando(true) : undefined}
    >
      <BuscadorPanel abierto={buscando} onAbierto={setBuscando} tabs={tabs} onIr={ir} />
      {activeTab === "dashboard" && (
        <Dashboard users={users} events={events} onGo={setTab} pendientes={pendientes} onIr={ir} veUsuarios={tabs.includes("users")} />
      )}
      {activeTab === "events" && <EventsAdmin irA={irA?.tab === "events" ? irA : null} />}
      {activeTab === "tickets" && <TicketTypesAdmin />}
      {activeTab === "promos" && <PromosAdmin />}
      {activeTab === "accounts" && <AccountsAdmin />}
      {activeTab === "users" && <UsersAdmin irA={irA?.tab === "users" ? irA : null} />}
      {activeTab === "banners" && <BannersAdmin />}
      {activeTab === "gallery" && <GaleriaAdmin />}
      {activeTab === "voting" && <VotacionAdmin />}
      {activeTab === "raffles" && <SorteosAdmin />}
      {activeTab === "appearance" && <AppearanceAdmin />}
      {activeTab === "deliveries" && <DeliveriesAdmin irA={irA?.tab === "deliveries" ? irA : null} />}
      {activeTab === "history" && <HistoriaAdmin />}
      {activeTab === "transfers" && <CajaAdmin key="transferencia" tipo="transferencia" />}
      {activeTab === "expenses" && <CajaAdmin key="gasto" tipo="gasto" />}
      {activeTab === "mails" && <CampanasAdmin />}
      {activeTab === "door" && <PuertaAdmin />}
      {activeTab === "birthdays" && <BirthdaysAdmin />}
    </AdminShell>
  );
};

// ────────────────────────────────────────────────────────────────────────────
// Dashboard
// ────────────────────────────────────────────────────────────────────────────
const Dashboard = ({
  users,
  events,
  onGo,
  pendientes,
  onIr,
  veUsuarios,
}: {
  users: User[];
  events: AdminEvent[];
  onGo: (t: AdminTab) => void;
  pendientes: Pendientes;
  onIr: (destino: Omit<IrA, "n">) => void;
  /** El moderador (v52) no ve la lista de usuarios: ni el número ni los últimos. */
  veUsuarios: boolean;
}) => {
  const activeEvents = events.filter((e) => e.status === "activo").length;
  const totalCapacity = events.reduce((acc, e) => acc + e.capacity, 0);
  // El evento ya no tiene precio propio: e.price es el tipo de entrada más
  // barato (lo deriva la DB), así que esto es el promedio de esos mínimos.
  // Por moneda (v48): promediar pesos con dólares no da un número que exista.
  const avgEntryPrice = MONEDAS.map((m) => {
    const deEsa = events.filter((e) => e.currency === m);
    return deEsa.length
      ? fmtPrecio(Math.round(deEsa.reduce((acc, e) => acc + e.price, 0) / deEsa.length), m)
      : null;
  })
    .filter(Boolean)
    .join(" · ") || fmtPrecio(0);
  const newThisMonth = users.filter((u) => {
    const created = new Date(u.createdAt);
    const now = new Date();
    return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
  }).length;

  return (
    <div className="space-y-6">
      <TareasDelDia pendientes={pendientes} onIr={onIr} />
      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground">Resumen</h2>
      <div className={`grid grid-cols-2 gap-4 ${veUsuarios ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {veUsuarios && (
          <StatCard
            icon={<Users className="w-5 h-5" />}
            label="Usuarios"
            value={users.length}
            hint={`${newThisMonth} este mes`}
          />
        )}
        <StatCard
          icon={<CalendarDays className="w-5 h-5" />}
          label="Eventos activos"
          value={activeEvents}
          hint={`${events.length} totales`}
        />
        <StatCard
          icon={<Ticket className="w-5 h-5" />}
          label="Capacidad total"
          value={totalCapacity.toLocaleString()}
          hint="entradas disponibles"
        />
        <StatCard
          icon={<TrendingUp className="w-5 h-5" />}
          label="Entrada más barata"
          value={avgEntryPrice}
          hint="promedio entre eventos"
        />
      </div>

      <div className={`grid grid-cols-1 gap-4 ${veUsuarios ? "lg:grid-cols-2" : ""}`}>
        <div className="bg-card border border-border p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="title-sport text-2xl font-black tracking-wide">PRÓXIMOS EVENTOS</h3>
            <button
              onClick={() => onGo("events")}
              className="text-xs tracking-wider uppercase text-muted-foreground hover:text-foreground"
            >
              Ver todos →
            </button>
          </div>
          <ul className="space-y-3">
            {events.slice(0, 4).map((e) => (
              <li key={e.id} className="flex items-center justify-between border-b border-border/50 pb-3 last:border-0 last:pb-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 border border-border flex-shrink-0 overflow-hidden bg-white">
                    <img
                      src={e.image}
                      alt={e.name}
                      className="w-full h-full"
                      style={{
                        objectFit: e.imagePosition.fit,
                        objectPosition: `${e.imagePosition.x}% ${e.imagePosition.y}%`,
                        transform: `scale(${e.imagePosition.scale})`,
                        transformOrigin: `${e.imagePosition.x}% ${e.imagePosition.y}%`,
                      }}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{e.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{formatEventDate(e.date)} · {e.location}</p>
                  </div>
                </div>
                <StatusBadge status={e.status} />
              </li>
            ))}
            {events.length === 0 && (
              <li className="text-sm text-muted-foreground">Sin eventos cargados</li>
            )}
          </ul>
        </div>

        {veUsuarios && (
        <div className="bg-card border border-border p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="title-sport text-2xl font-black tracking-wide">ÚLTIMOS USUARIOS</h3>
            <button
              onClick={() => onGo("users")}
              className="text-xs tracking-wider uppercase text-muted-foreground hover:text-foreground"
            >
              Ver todos →
            </button>
          </div>
          <ul className="space-y-3">
            {[...users]
              .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
              .slice(0, 4)
              .map((u) => (
                <li
                  key={u.id}
                  className="flex items-center justify-between border-b border-border/50 pb-3 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-foreground text-background flex items-center justify-center font-semibold text-sm">
                      {u.firstName[0]}{u.lastName[0]}
                    </div>
                    <div>
                      <p className="font-semibold text-sm">{u.firstName} {u.lastName}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                  {u.role === "admin" && (
                    <span className="inline-flex items-center gap-1 text-xs tracking-wider uppercase border border-foreground px-2 py-0.5">
                      <ShieldCheck className="w-3 h-3" /> Admin
                    </span>
                  )}
                </li>
              ))}
          </ul>
        </div>
        )}
      </div>
    </div>
  );
};

const StatCard = ({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  hint?: string;
}) => (
  <div className="bg-card border border-border p-5">
    <div className="flex items-center justify-between mb-3">
      <span className="text-xs tracking-[0.2em] uppercase text-muted-foreground">{label}</span>
      <span className="text-muted-foreground">{icon}</span>
    </div>
    <p className="title-sport text-3xl md:text-4xl font-black tracking-wide leading-none">{value}</p>
    {hint && <p className="text-xs text-muted-foreground mt-2">{hint}</p>}
  </div>
);

const StatusBadge = ({ status }: { status: AdminEvent["status"] }) => {
  const styles = {
    activo: "border-foreground text-foreground",
    agotado: "border-destructive text-destructive",
    finalizado: "border-muted-foreground text-muted-foreground",
    cancelado: "border-destructive bg-destructive text-destructive-foreground",
  } as const;
  return (
    <span
      className={`inline-flex text-xs tracking-wider uppercase border px-2 py-0.5 ${styles[status]}`}
    >
      {status}
    </span>
  );
};

// ────────────────────────────────────────────────────────────────────────────
// Events admin
// ────────────────────────────────────────────────────────────────────────────
/**
 * Miniatura del flyer, con el encuadre que el admin le dio al evento.
 *
 * El bloque de estilos inline estaba escrito dos veces; con la versión
 * tarjeta para celular serían tres.
 */
const FlyerMini = ({ event, className = "" }: { event: AdminEvent; className?: string }) => (
  <div className={`flex-shrink-0 overflow-hidden border border-border bg-white ${className}`}>
    <img
      src={event.image}
      alt={event.name}
      className="h-full w-full"
      style={{
        objectFit: event.imagePosition.fit,
        objectPosition: `${event.imagePosition.x}% ${event.imagePosition.y}%`,
        transform: `scale(${event.imagePosition.scale})`,
        transformOrigin: `${event.imagePosition.x}% ${event.imagePosition.y}%`,
      }}
    />
  </div>
);
const EventsAdmin = ({ irA }: { irA?: IrA | null }) => {
  const { events, createEvent, updateEvent, deleteEvent, refreshEvents } = useAuth();
  // Borrar un evento es sólo del admin (events_delete_admin, v22).
  const puedeBorrar = usePuede("eventos:borrar");
  const confirm = useConfirm();
  const [editing, setEditing] = useState<AdminEvent | null>(null);
  const [showForm, setShowForm] = useState(false);
  /**
   * `true` = crear una fiesta nueva. Un array = editar esa fiesta (sus días).
   *
   * Un solo estado para las dos cosas, porque son la misma pantalla: tener
   * `showFiesta` + `editandoFiesta` abre la puerta a que queden los dos
   * prendidos y no se sepa cuál gana.
   */
  const [fiesta, setFiesta] = useState<true | AdminEvent[] | null>(null);
  const [search, setSearch] = useState("");
  // El buscador del panel trae un evento: se pone su nombre en la búsqueda.
  useEffect(() => {
    if (irA?.busqueda) setSearch(irA.busqueda);
  }, [irA?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cuentas de cobro: para el selector del form y la columna "Cuenta".
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  // Catálogo de tipos de entrada, para armar las entradas de cada evento.
  const [ticketTypes, setTicketTypes] = useState<TicketType[]>([]);

  useEffect(() => {
    fetchPaymentAccounts().then(setAccounts);
    fetchTicketTypes().then(setTicketTypes);
  }, []);

  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const filtered = useMemo(
    () =>
      events.filter(
        (e) =>
          e.name.toLowerCase().includes(search.toLowerCase()) ||
          e.location.toLowerCase().includes(search.toLowerCase())
      ),
    [events, search]
  );

  const handleSave = async (data: NewEventInput, promos: EventPromoSelection[]) => {
    let eventId: string | undefined;
    if (editing) {
      const result = await updateEvent(editing.id, data);
      if (!result.ok) {
        toast.error(result.error ?? "No se pudo guardar el evento");
        return;
      }
      eventId = editing.id;
    } else {
      const result = await createEvent(data);
      if (!result.ok) {
        toast.error(result.error ?? "No se pudo guardar el evento");
        return;
      }
      eventId = result.id;
    }

    // Las entradas van en su propia tabla, así que se guardan aparte. Si esto
    // falla el evento igual quedó guardado: avisamos para que se reintente
    // editándolo, en vez de dar por buena una fecha sin nada que vender.
    if (eventId) {
      const ticketsResult = await saveEventTickets(eventId, data.tickets);
      if (!ticketsResult.ok) {
        toast.error(
          `Evento guardado, pero las entradas no: ${ticketsResult.error ?? "error desconocido"}`
        );
        return;
      }
      // Las promos van en su propia tabla y DESPUÉS de las entradas: apuntan a
      // un tipo de entrada, así que no tiene sentido guardarlas si las
      // entradas fallaron. Mismo criterio que arriba si algo sale mal: el
      // evento ya quedó, se avisa para reintentar editándolo.
      const promosResult = await saveEventPromos(eventId, seleccionAGuardar(promos));
      if (!promosResult.ok) {
        toast.error(
          `Evento guardado, pero las promos no: ${promosResult.error ?? "error desconocido"}`
        );
        return;
      }

      /**
       * Recarga explícita al final, y no es opcional.
       *
       * El realtime sólo escucha la tabla `events`, así que el `updateEvent`
       * de arriba ya disparó una recarga — que corrió ANTES de guardar las
       * entradas y las promos y por lo tanto leyó el estado viejo. Como
       * `event_ticket_types` y `event_ticket_promos` no tienen suscripción
       * propia, nada la vuelve a disparar: sin esto, el panel y el sitio
       * mostraban lo anterior aunque en la base estuviera bien guardado.
       * (Así se veía el bug: "clickeo la promo, guardo, y no se guarda".)
       */
      await refreshEvents();
    }

    toast.success(editing ? "Evento actualizado" : "Evento creado");
    setShowForm(false);
    setEditing(null);
  };

  const handleDelete = async (e: AdminEvent) => {
    const ok = await confirm({
      title: "Eliminar evento",
      description: `¿Seguro que querés eliminar el evento "${e.name}"? Esta acción no se puede deshacer.`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const result = await deleteEvent(e.id);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo eliminar");
      return;
    }
    toast.success("Evento eliminado");
  };

  return (
    <div className="space-y-4">
      {/* El orden de las tarjetas de la home, elegido a mano (v32). */}
      <OrdenHomeEventos />

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar evento..."
            className="input-techno pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <BotonActualizarPaginas />
          {/*
            Dos botones y no un paso previo que pregunte "¿uno o varios?".
            Casi todas las fechas son de un día: cobrarle un click extra a
            todas para el caso raro es al revés de lo que conviene. Acá el
            camino de varios días está a la vista y no cuesta nada al otro.
          */}
          <button
            onClick={() => setFiesta(true)}
            className="btn-techno-outline text-xs py-3 px-5"
          >
            <CalendarDays className="w-4 h-4" />
            Fiesta de varios días
          </button>
          <button
            onClick={() => {
              setEditing(null);
              setShowForm(true);
            }}
            className="btn-techno text-xs py-3 px-5"
          >
            <Plus className="w-4 h-4" />
            Nuevo evento
          </button>
        </div>
      </div>

      {/* Lista: tarjetas en celular, tabla de md: para arriba.
          Antes había una sola tabla con `min-w-[720px]`, o sea scroll
          horizontal en el teléfono — con 9 columnas no se leía nada. Es el
          mismo patrón que Entregas y Cumpleaños ya venían usando. */}
      <div className="border border-border bg-card">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Sin eventos para mostrar
          </p>
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {filtered.map((e) => {
                const cuenta = accountById.get(e.paymentAccountId);
                return (
                  <article key={e.id} className="space-y-3 p-3">
                    <div className="flex gap-3">
                      <FlyerMini event={e} className="h-20 w-16" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold leading-tight">{e.name}</p>
                          <StatusBadge status={e.status} />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatEventDate(e.date)} · {e.location}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Capacidad {e.capacity}
                          {cuenta ? ` · ${cuenta.label}` : ""}
                        </p>
                      </div>
                    </div>

                    {e.tickets.length === 0 ? (
                      <p className="text-xs text-charrua">Sin entradas cargadas</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {e.tickets.map((t) => (
                          <span
                            key={t.ticketTypeId}
                            className={`border border-border px-2 py-1 text-[11px] ${
                              t.active ? "" : "text-muted-foreground line-through"
                            }`}
                          >
                            {t.name} {fmtPrecio(t.price, e.currency)}
                          </span>
                        ))}
                      </div>
                    )}

                    {/*
                      Para un día de una fiesta, "Editar" edita ESE día. Lo que
                      vale para los tres —el nombre, el flyer, el abono— se
                      cambia desde "Editar fiesta", que los escribe todos de
                      una. Sin este botón, agregarle un abono a una fiesta ya
                      creada es repetir el mismo trabajo tres veces y confiar
                      en que quede igual.
                    */}
                    {e.groupKey && (
                      <button
                        onClick={() => setFiesta(diasDelGrupo(events, e))}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-celeste text-celeste-deep px-3 text-xs uppercase tracking-wide transition-colors hover:bg-celeste hover:text-accent-foreground"
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        Editar fiesta ({diasDelGrupo(events, e).length} días)
                      </button>
                    )}

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setEditing(e);
                          setShowForm(true);
                        }}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 border border-border px-3 text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Editar
                      </button>
                      {puedeBorrar && (
                        <button
                          onClick={() => handleDelete(e)}
                          aria-label="Eliminar"
                          className="inline-flex min-h-11 w-11 items-center justify-center border border-border transition-colors hover:bg-destructive hover:text-destructive-foreground"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/50 text-left">
                    <Th>Imagen</Th>
                    <Th>Evento</Th>
                    <Th>Fecha</Th>
                    <Th>Lugar</Th>
                    <Th>Entradas</Th>
                    <Th>Cuenta</Th>
                    <Th>Capacidad</Th>
                    <Th>Estado</Th>
                    <Th>Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => {
                    const cuenta = accountById.get(e.paymentAccountId);
                    return (
                      <tr key={e.id} className="border-b border-border/50 hover:bg-secondary/30">
                        <Td>
                          <FlyerMini event={e} className="h-14 w-14" />
                        </Td>
                        <Td>
                          <div>
                            <p className="font-semibold">{e.name}</p>
                            <p className="line-clamp-1 text-xs text-muted-foreground">
                              {e.description}
                            </p>
                          </div>
                        </Td>
                        <Td>{formatEventDate(e.date)}</Td>
                        <Td>{e.location}</Td>
                        <Td>
                          {e.tickets.length === 0 ? (
                            <span className="text-xs text-charrua">Sin entradas</span>
                          ) : (
                            <div className="space-y-0.5">
                              {e.tickets.map((t) => (
                                <p
                                  key={t.ticketTypeId}
                                  className={`text-xs ${
                                    t.active ? "" : "text-muted-foreground line-through"
                                  }`}
                                >
                                  {t.name}{" "}
                                  <span className="text-muted-foreground">
                                    {fmtPrecio(t.price, e.currency)}
                                  </span>
                                </p>
                              ))}
                            </div>
                          )}
                        </Td>
                        <Td>
                          {cuenta ? (
                            <div>
                              <p className="text-xs font-medium">{cuenta.label}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {accountSummary(cuenta)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </Td>
                        <Td>{e.capacity}</Td>
                        <Td>
                          <StatusBadge status={e.status} />
                        </Td>
                        <Td>
                          <div className="flex gap-1">
                            {/* Para un día de una fiesta: lo que vale para
                                todos los días se cambia acá, de una. */}
                            {e.groupKey && (
                              <button
                                onClick={() => setFiesta(diasDelGrupo(events, e))}
                                className="p-2 text-celeste-deep transition-colors hover:bg-celeste hover:text-accent-foreground"
                                aria-label="Editar la fiesta entera"
                                title="Editar la fiesta entera"
                              >
                                <CalendarDays className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setEditing(e);
                                setShowForm(true);
                              }}
                              className="p-2 transition-colors hover:bg-foreground hover:text-background"
                              aria-label="Editar sólo este día"
                              title="Editar sólo este día"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {puedeBorrar && (
                              <button
                                onClick={() => handleDelete(e)}
                                className="p-2 transition-colors hover:bg-destructive hover:text-destructive-foreground"
                                aria-label="Eliminar"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {fiesta && (
        <FiestaFormModal
          accounts={accounts}
          ticketTypes={ticketTypes}
          grupo={fiesta === true ? undefined : fiesta}
          onClose={() => setFiesta(null)}
          onSaved={refreshEvents}
        />
      )}

      {showForm && (
        <EventFormModal
          initial={editing}
          accounts={accounts}
          ticketTypes={ticketTypes}
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
          onSave={handleSave}
        />
      )}
    </div>
  );
};

// ────────────────────────────────────────────────────────────────────────────
// Tipos de entrada (ABM) — el catálogo; el precio se pone en cada evento
// ────────────────────────────────────────────────────────────────────────────
const TicketTypesAdmin = () => {
  const confirm = useConfirm();
  // Borrar un tipo del catálogo le pega a todos los eventos que lo venden:
  // sólo admin (ticket_types_delete_admin, v22).
  const puedeBorrar = usePuede("entradas:borrar");
  const [types, setTypes] = useState<TicketType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<TicketType | null>(null);
  const [showForm, setShowForm] = useState(false);

  const reload = async () => {
    setLoading(true);
    setTypes(await fetchTicketTypes());
    setLoading(false);
  };

  useEffect(() => {
    reload();
  }, []);

  const handleSave = async (data: TicketTypeInput) => {
    const result = editing
      ? await updateTicketType(editing.id, data)
      : await createTicketType(data);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo guardar el tipo de entrada");
      return;
    }
    toast.success(editing ? "Tipo actualizado" : "Tipo creado");
    setShowForm(false);
    setEditing(null);
    reload();
  };

  const handleToggleActive = async (t: TicketType) => {
    const result = await updateTicketType(t.id, { active: !t.active });
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo cambiar el estado");
      return;
    }
    toast.success(t.active ? "Tipo desactivado" : "Tipo activado");
    reload();
  };

  const handleDelete = async (t: TicketType) => {
    const ok = await confirm({
      title: "Eliminar tipo de entrada",
      description: `¿Seguro que querés eliminar "${t.name}"? Si algún evento lo vende, no se va a poder borrar: desactivalo en ese caso.`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const result = await deleteTicketType(t.id);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo eliminar");
      return;
    }
    toast.success("Tipo eliminado");
    reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground max-w-xl">
          Los tipos de entrada que existen (General, VIP, Backstage…). El{" "}
          <strong>precio no va acá</strong>: se define en cada evento, porque el mismo tipo
          vale distinto según la fecha.
        </p>
        <button
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
          className="btn-techno text-xs py-3 px-5 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nuevo tipo
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">Cargando tipos...</p>
      ) : types.length === 0 ? (
        <div className="bg-card border border-border py-12 text-center">
          <Ticket className="w-8 h-8 mx-auto mb-3 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No hay tipos de entrada. Creá al menos uno para poder vender.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {types.map((t) => (
            <div
              key={t.id}
              className={`bg-card border p-4 space-y-3 ${
                t.active ? "border-border" : "border-border/50 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold truncate">{t.name}</p>
                    {!t.active && (
                      <span className="text-[10px] tracking-wider uppercase border border-border px-1.5 py-0.5 text-muted-foreground">
                        Inactivo
                      </span>
                    )}
                  </div>
                  {t.description && (
                    <p className="text-xs text-muted-foreground mt-1">{t.description}</p>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-1">Orden: {t.sortOrder}</p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => {
                      setEditing(t);
                      setShowForm(true);
                    }}
                    className="p-2 hover:bg-foreground hover:text-background transition-colors"
                    aria-label="Editar"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {puedeBorrar && (
                    <button
                      onClick={() => handleDelete(t)}
                      className="p-2 hover:bg-destructive hover:text-destructive-foreground transition-colors"
                      aria-label="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <button
                onClick={() => handleToggleActive(t)}
                className="inline-flex items-center gap-1.5 text-[11px] tracking-wider uppercase border border-border px-2.5 py-1.5 hover:bg-foreground hover:text-background transition-colors"
              >
                {t.active ? <Undo2 className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                {t.active ? "Desactivar" : "Activar"}
              </button>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <TicketTypeFormModal
          initial={editing}
          nextOrder={types.length + 1}
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
          onSave={handleSave}
        />
      )}
    </div>
  );
};

const TicketTypeFormModal = ({
  initial,
  nextOrder,
  onClose,
  onSave,
}: {
  initial: TicketType | null;
  nextOrder: number;
  onClose: () => void;
  onSave: (data: TicketTypeInput) => void | Promise<void>;
}) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<TicketTypeInput>({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    sortOrder: initial?.sortOrder ?? nextOrder,
    active: initial?.active ?? true,
    isAbono: initial?.isAbono ?? false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Indicá el nombre del tipo de entrada");
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...form, name: form.name.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="relative flex h-[100dvh] w-full flex-col overflow-y-auto bg-background sm:h-auto sm:max-h-[92vh] sm:border sm:border-border max-w-lg">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background px-4 py-3 sm:p-6">
          <h2 className="title-sport text-lg font-black tracking-wide sm:text-2xl">
            {initial ? "EDITAR TIPO" : "NUEVO TIPO"}
          </h2>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center hover:bg-muted" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <FormField label="Nombre">
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input-techno"
              placeholder="VIP"
            />
          </FormField>

          <FormField label="Qué incluye (opcional)">
            <textarea
              value={form.description ?? ""}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-techno min-h-[70px]"
              placeholder="Acceso general + backstage y meet & greet"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Se le muestra al comprador debajo del nombre, en el modal de compra.
            </p>
          </FormField>

          <FormField label="Orden">
            <input
              type="number"
              min={0}
              value={form.sortOrder ?? 0}
              onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
              className="input-techno"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              De menor a mayor: define en qué orden se listan las entradas.
            </p>
          </FormField>

          {/* v28. Es una propiedad del TIPO y no del evento porque un abono es
              un abono siempre: lo que cambia por fecha es el precio, que vive
              en la relación evento↔tipo como el de cualquier otro. */}
          <label className="flex items-start gap-2 text-sm cursor-pointer border-t border-border pt-4">
            <input
              type="checkbox"
              checked={form.isAbono ?? false}
              onChange={(e) => setForm({ ...form, isAbono: e.target.checked })}
              className="accent-foreground mt-0.5"
            />
            <span>
              Es un <strong>abono</strong>
              <span className="block text-[11px] text-muted-foreground leading-relaxed">
                Vale para todos los días de una fiesta de varios días, no para una fecha.
                Al comprador se le muestra “Vale para los N días”.
              </span>
            </span>
          </label>

          <label className="flex items-center gap-2 text-sm cursor-pointer border-t border-border pt-4">
            <input
              type="checkbox"
              checked={form.active ?? true}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="accent-foreground"
            />
            Activo (se ofrece al armar un evento)
          </label>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-techno-outline flex-1" disabled={saving}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-techno flex-1 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? "Guardando..." : initial ? "Guardar cambios" : "Crear tipo"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ────────────────────────────────────────────────────────────────────────────
// Cuentas de cobro (ABM) — a qué cuenta transfiere la gente en cada evento
// ────────────────────────────────────────────────────────────────────────────
const AccountsAdmin = () => {
  const confirm = useConfirm();
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<PaymentAccount | null>(null);
  const [showForm, setShowForm] = useState(false);

  const reload = async () => {
    setLoading(true);
    setAccounts(await fetchPaymentAccounts());
    setLoading(false);
  };

  useEffect(() => {
    reload();
  }, []);

  const handleSave = async (data: PaymentAccountInput) => {
    const result = editing
      ? await updatePaymentAccount(editing.id, data)
      : await createPaymentAccount(data);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo guardar la cuenta");
      return;
    }
    toast.success(editing ? "Cuenta actualizada" : "Cuenta creada");
    setShowForm(false);
    setEditing(null);
    reload();
  };

  const handleToggleActive = async (a: PaymentAccount) => {
    if (a.isDefault && a.active) {
      toast.error("No podés desactivar la cuenta por defecto. Marcá otra primero.");
      return;
    }
    const result = await updatePaymentAccount(a.id, { active: !a.active });
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo cambiar el estado");
      return;
    }
    toast.success(a.active ? "Cuenta desactivada" : "Cuenta activada");
    reload();
  };

  const handleSetDefault = async (a: PaymentAccount) => {
    const result = await setDefaultAccount(a.id);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo marcar por defecto");
      return;
    }
    toast.success(`"${a.label}" queda como cuenta por defecto`);
    reload();
  };

  const handleDelete = async (a: PaymentAccount) => {
    const ok = await confirm({
      title: "Eliminar cuenta",
      description: `¿Seguro que querés eliminar "${a.label}"? Si algún evento la usa, no se va a poder borrar: desactivala en ese caso.`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const result = await deletePaymentAccount(a.id);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo eliminar");
      return;
    }
    toast.success("Cuenta eliminada");
    reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground max-w-xl">
          Cuentas a las que la gente transfiere. Cada evento usa una: es la que se muestra
          en el modal de compra y se copia al mensaje de WhatsApp.
        </p>
        <button
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
          className="btn-techno text-xs py-3 px-5 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nueva cuenta
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">Cargando cuentas...</p>
      ) : accounts.length === 0 ? (
        <div className="bg-card border border-border py-12 text-center">
          <CreditCard className="w-8 h-8 mx-auto mb-3 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No hay cuentas cargadas. Creá la primera para poder publicar eventos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {accounts.map((a) => (
            <div
              key={a.id}
              className={`bg-card border p-4 space-y-3 ${
                a.active ? "border-border" : "border-border/50 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold truncate">{a.label}</p>
                    {a.isDefault && (
                      <span className="inline-flex items-center gap-1 text-[10px] tracking-wider uppercase border border-foreground px-1.5 py-0.5">
                        <Star className="w-3 h-3" /> Por defecto
                      </span>
                    )}
                    {!a.active && (
                      <span className="text-[10px] tracking-wider uppercase border border-border px-1.5 py-0.5 text-muted-foreground">
                        Inactiva
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">{accountSummary(a)}</p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => {
                      setEditing(a);
                      setShowForm(true);
                    }}
                    className="p-2 hover:bg-foreground hover:text-background transition-colors"
                    aria-label="Editar"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(a)}
                    className="p-2 hover:bg-destructive hover:text-destructive-foreground transition-colors"
                    aria-label="Eliminar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="text-sm space-y-0.5 border-t border-border/50 pt-3">
                <p className="font-medium">{a.holderName}</p>
                <p className="text-muted-foreground">Nro de cuenta {a.accountNumber}</p>
                {a.accountType && <p className="text-muted-foreground">{a.accountType}</p>}
                {a.documentId && (
                  <p className="text-muted-foreground">Documento {a.documentId}</p>
                )}
                {a.notes && <p className="text-muted-foreground pt-1">{a.notes}</p>}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {!a.isDefault && (
                  <button
                    onClick={() => handleSetDefault(a)}
                    className="inline-flex items-center gap-1.5 text-[11px] tracking-wider uppercase border border-border px-2.5 py-1.5 hover:bg-foreground hover:text-background transition-colors"
                  >
                    <Star className="w-3 h-3" /> Marcar por defecto
                  </button>
                )}
                <button
                  onClick={() => handleToggleActive(a)}
                  className="inline-flex items-center gap-1.5 text-[11px] tracking-wider uppercase border border-border px-2.5 py-1.5 hover:bg-foreground hover:text-background transition-colors"
                >
                  {a.active ? <Undo2 className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                  {a.active ? "Desactivar" : "Activar"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <AccountFormModal
          initial={editing}
          isFirst={accounts.length === 0}
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
          onSave={handleSave}
        />
      )}
    </div>
  );
};

const AccountFormModal = ({
  initial,
  isFirst,
  onClose,
  onSave,
}: {
  initial: PaymentAccount | null;
  /** La primera cuenta del sistema arranca marcada por defecto. */
  isFirst: boolean;
  onClose: () => void;
  onSave: (data: PaymentAccountInput) => void | Promise<void>;
}) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<PaymentAccountInput>({
    label: initial?.label ?? "",
    holderName: initial?.holderName ?? "",
    bank: initial?.bank ?? "",
    accountType: initial?.accountType ?? "",
    accountNumber: initial?.accountNumber ?? "",
    documentId: initial?.documentId ?? "",
    notes: initial?.notes ?? "",
    active: initial?.active ?? true,
    isDefault: initial?.isDefault ?? isFirst,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label.trim() || !form.holderName.trim() || !form.bank.trim() || !form.accountNumber.trim()) {
      toast.error("Completá nombre, titular, banco y número de cuenta");
      return;
    }
    if (form.isDefault && !form.active) {
      toast.error("La cuenta por defecto no puede estar inactiva");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...form,
        label: form.label.trim(),
        holderName: form.holderName.trim(),
        bank: form.bank.trim(),
        accountNumber: form.accountNumber.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="relative flex h-[100dvh] w-full flex-col overflow-y-auto bg-background sm:h-auto sm:max-h-[92vh] sm:border sm:border-border max-w-lg">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background px-4 py-3 sm:p-6">
          <h2 className="title-sport text-lg font-black tracking-wide sm:text-2xl">
            {initial ? "EDITAR CUENTA" : "NUEVA CUENTA"}
          </h2>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center hover:bg-muted" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <FormField label="Nombre interno">
            <input
              type="text"
              required
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              className="input-techno"
              placeholder="Itaú Gabriel"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Sólo lo ves vos en el panel, para reconocer la cuenta.
            </p>
          </FormField>

          <FormField label="Titular">
            <input
              type="text"
              required
              value={form.holderName}
              onChange={(e) => setForm({ ...form, holderName: e.target.value })}
              className="input-techno"
              placeholder="GABRIEL CAFFAREL DALMAU"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Banco">
              <input
                type="text"
                required
                value={form.bank}
                onChange={(e) => setForm({ ...form, bank: e.target.value })}
                className="input-techno"
                placeholder="ITAÚ"
              />
            </FormField>
            <FormField label="Nro de cuenta">
              <input
                type="text"
                required
                value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                className="input-techno"
                placeholder="3483509"
              />
            </FormField>
          </div>

          <FormField label="Tipo de cuenta (opcional)">
            <input
              type="text"
              value={form.accountType ?? ""}
              onChange={(e) => setForm({ ...form, accountType: e.target.value })}
              className="input-techno"
              placeholder="CAJA DE AHORRO PESOS (UYU)"
            />
          </FormField>

          <FormField label="Documento del titular (opcional)">
            <input
              type="text"
              value={form.documentId ?? ""}
              onChange={(e) => setForm({ ...form, documentId: e.target.value })}
              className="input-techno"
              placeholder="1.234.567-8"
            />
          </FormField>

          <FormField label="Nota para el comprador (opcional)">
            <textarea
              value={form.notes ?? ""}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-techno min-h-[70px]"
              placeholder="Ej: poner el nombre del evento en el concepto"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Se muestra debajo de los datos en el modal de compra.
            </p>
          </FormField>

          <div className="space-y-2 border-t border-border pt-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDefault ?? false}
                onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                className="accent-foreground"
              />
              Cuenta por defecto (se propone al crear un evento)
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.active ?? true}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="accent-foreground"
              />
              Activa (se ofrece al crear eventos)
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-techno-outline flex-1" disabled={saving}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-techno flex-1 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? "Guardando..." : initial ? "Guardar cambios" : "Crear cuenta"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ────────────────────────────────────────────────────────────────────────────
// Event form modal with image upload, positioning & live preview
// ────────────────────────────────────────────────────────────────────────────

const EventFormModal = ({
  initial,
  accounts,
  ticketTypes,
  onClose,
  onSave,
}: {
  initial: AdminEvent | null;
  /** Cuentas de cobro disponibles (las carga EventsAdmin una sola vez). */
  accounts: PaymentAccount[];
  /** Catálogo de tipos de entrada, para elegir cuáles vende este evento. */
  ticketTypes: TicketType[];
  onClose: () => void;
  onSave: (data: NewEventInput, promos: EventPromoSelection[]) => void | Promise<void>;
}) => {
  const { uploadEventImage, events } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  /**
   * Promos del evento. Estado APARTE de `form` porque no son parte de
   * `NewEventInput`: viven en su propia tabla y se guardan después, con el id
   * del evento ya en la mano (ver `saveEventPromos`).
   */
  const [promosSel, setPromosSel] = useState<EventPromoSelection[]>(
    // Con la ventana, el cupo y el precio (v24): `saveEventPromos` borra y
    // reinserta, así que lo que no se cargue acá se pierde al guardar.
    () => (initial?.promos ?? []).map(seleccionDesdeEvento)
  );
  // Nombres de las promos, para que los errores digan cuál ("2x1: ...").
  const [nombresPromos, setNombresPromos] = useState<Record<string, string>>({});
  // ISO (UTC) → valor para <input type="datetime-local"> en hora local
  const isoToLocalInput = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  // `NewEventInput` y no un `Omit` escrito a mano: así el form no puede quedar
  // desalineado con lo que acepta `createEvent`/`updateEvent` (las promos, por
  // ejemplo, no van acá: se guardan aparte con `saveEventPromos`).
  const [form, setForm] = useState<NewEventInput>({
    name: initial?.name ?? "",
    // Vacío al crear: lo deriva la DB del nombre (trigger events_slug, v25).
    slug: initial?.slug ?? "",
    date: initial?.date ?? "",
    location: initial?.location ?? "",
    description: initial?.description ?? "",
    price: initial?.price ?? 0,
    capacity: initial?.capacity ?? 0,
    status: initial?.status ?? "activo",
    saleEndsAt: isoToLocalInput(initial?.saleEndsAt),
    // Al crear, se propone la cuenta marcada por defecto.
    paymentAccountId:
      initial?.paymentAccountId ?? accounts.find((a) => a.isDefault)?.id ?? "",
    tickets: initial?.tickets ?? [],
    image: initial?.image ?? "",
    imagePosition: initial?.imagePosition ?? { ...DEFAULT_IMAGE_TRANSFORM },
    instagramUrl: initial?.instagramUrl ?? "https://www.instagram.com/odisea.uy/",
    groupKey: initial?.groupKey ?? "",
    groupName: initial?.groupName ?? "",
    badge: initial?.badge ?? "",
    revealAt: isoToLocalInput(initial?.revealAt),
    ticketera: initial?.ticketera ?? false,
  });
  // Aparte de `form`: sólo se manda si es dólares o si cambió (ver handleSubmit).
  const [moneda, setMoneda] = useState<Moneda>(initial?.currency ?? "UYU");

  /**
   * Fiestas de varios días (v26). Los grupos que ya existen salen de los
   * eventos cargados, igual que los desplegables de ubicación de la pestaña
   * Usuarios (§6.9): un catálogo aparte sería una tabla y su CRUD para algo
   * que se usa una vez al año.
   */
  const grupos = useMemo(() => gruposExistentes(events), [events]);

  /**
   * ¿Lo que escribieron parece una FECHA y no el nombre de una fiesta?
   *
   * Es el error que cometió el autor la primera vez: en "crear una fiesta
   * nueva" puso "16 de Octubre". Se entiende —el campo está al lado de la
   * fecha y la pantalla habla de días— pero deja una fiesta llamada "16 de
   * Octubre" con un solo día adentro, que es justo lo contrario de agrupar.
   * Se avisa en vez de bloquear: un nombre es libre y puede haber una fiesta
   * que de verdad se llame así.
   */
  const pareceFecha = (txt: string) => {
    const t = txt.trim();
    // "16 de Octubre", "17/10", "18-10", "16 Oct"
    const diaPrimero =
      /^\d{1,2}\s*(de\s+)?([/-]|ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)/i;
    // "OCTUBRE 16", "OCT 16" — así lo escribió el autor en el segundo intento,
    // o sea que la primera versión del aviso no lo habría agarrado.
    const mesPrimero =
      /^(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-záéíóú]*\s+\d{1,2}\s*$/i;
    return diaPrimero.test(t) || mesPrimero.test(t);
  };
  const [modoGrupo, setModoGrupo] = useState<"no" | "existente" | "nuevo">(() => {
    if (!initial?.groupKey) return "no";
    return grupos.some((g) => g.key === initial.groupKey) ? "existente" : "nuevo";
  });

  // Sólo se ofrecen cuentas activas, pero si el evento ya usaba una que se
  // desactivó la seguimos mostrando: si no, al guardar se perdería sin aviso.
  const accountOptions = useMemo(
    () => accounts.filter((a) => a.active || a.id === form.paymentAccountId),
    [accounts, form.paymentAccountId]
  );

  /**
   * Reasignar la cuenta de cobro de un evento existente es sólo del admin.
   *
   * Al CREAR hay que poder elegirla (payment_account_id es not null, v13), así
   * que el candado es sólo al editar. Lo mismo está enforzado en la base con el
   * trigger `events_payment_account_lock` (v22): sin él, "el operador no toca
   * las cuentas" sería mentira — no puede crear ni editar una, pero podría
   * apuntarle el evento a otra.
   */
  const puedeCambiarCuenta = usePuede("evento:cuenta");
  const cuentaBloqueada = Boolean(initial) && !puedeCambiarCuenta;

  const setImagePosition = (updater: (p: ImageTransform) => ImageTransform) =>
    setForm((prev) => ({ ...prev, imagePosition: updater(prev.imagePosition) }));

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("El archivo debe ser una imagen");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("La imagen es muy grande (máx 10MB)");
      return;
    }
    setUploading(true);
    const result = await uploadEventImage(file);
    setUploading(false);
    if (!result.ok || !result.url) {
      toast.error(result.error ?? "No se pudo subir la imagen");
      return;
    }
    setForm((prev) => ({
      ...prev,
      image: result.url!,
      imagePosition: { ...DEFAULT_IMAGE_TRANSFORM },
    }));
    toast.success("Imagen subida");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFile(e.dataTransfer.files?.[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.date || !form.location) {
      toast.error("Completá nombre, fecha y lugar");
      return;
    }
    if (!form.image) {
      toast.error("Subí una imagen para el evento");
      return;
    }
    if (!form.paymentAccountId) {
      toast.error("Elegí a qué cuenta se cobra este evento");
      return;
    }
    if (form.tickets.length === 0) {
      toast.error("Agregá al menos un tipo de entrada");
      return;
    }
    if (form.tickets.some((t) => !(t.price > 0))) {
      toast.error("Poné el precio de cada tipo de entrada");
      return;
    }
    const problemaPromo = problemasPromos(promosSel, form.tickets, nombresPromos);
    if (problemaPromo) {
      toast.error(problemaPromo);
      return;
    }
    setSaving(true);
    try {
      // La etiqueta (v34) sólo viaja si hay algo que guardar o borrar. Si no, se
      // omite: así un evento se puede guardar aunque la migración no esté corrida.
      const { badge, revealAt, ticketera, ...sinEtiqueta } = form;
      const hayEtiqueta = (badge ?? "").trim() !== "" || !!initial?.badge;
      // La moneda (v48), igual: viaja si es dólares o si se le cambió a un evento
      // que ya existe. Un evento en pesos se guarda aunque falte la migración.
      const mandarMoneda = moneda !== "UYU" || (!!initial && initial.currency !== moneda);
      await onSave({
        ...(hayEtiqueta ? { ...sinEtiqueta, badge: badge ?? "" } : sinEtiqueta),
        ...(mandarMoneda ? { currency: moneda } : {}),
        // La ticketera (v59) sólo viaja si está prendida o si se apagó: así un
        // evento normal se guarda aunque la migración no esté corrida.
        ...(ticketera || initial?.ticketera ? { ticketera: !!ticketera } : {}),
        // El teaser (v49) sólo viaja si hay fecha o si había una que se borra: así
        // un evento normal se guarda aunque la migración no esté corrida.
        ...(revealAt || initial?.revealAt
          ? { revealAt: revealAt ? new Date(revealAt).toISOString() : "" }
          : {}),
        // datetime-local (hora local) → ISO UTC; vacío → "" (se guarda null)
        saleEndsAt: form.saleEndsAt ? new Date(form.saleEndsAt).toISOString() : "",
      }, promosSel);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="relative flex h-[100dvh] w-full flex-col overflow-y-auto bg-background sm:h-auto sm:max-h-[92vh] sm:border sm:border-border max-w-5xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background px-4 py-3 sm:p-6">
          <h2 className="title-sport text-lg font-black tracking-wide sm:text-2xl">
            {initial ? "EDITAR EVENTO" : "NUEVO EVENTO"}
          </h2>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center hover:bg-muted" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8">
          {/* Form fields */}
          <div className="space-y-4 order-2 lg:order-1">
            <FormField label="Imagen del evento">
              <div
                onDrop={handleDrop}
                onDragOver={(e) => e.preventDefault()}
                className="border-2 border-dashed border-border p-4 space-y-3"
              >
                {form.image ? (
                  <ImageEditorControls
                    transform={form.imagePosition}
                    setTransform={setImagePosition}
                    onChangeImage={() => fileInputRef.current?.click()}
                    uploading={uploading}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="w-full py-10 flex flex-col items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <Upload className="w-8 h-8" />
                    <span className="text-sm tracking-wide uppercase">
                      {uploading ? "Procesando imagen..." : "Subir imagen"}
                    </span>
                    <span className="text-xs">o arrastrá un archivo acá</span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                  className="hidden"
                />
              </div>
            </FormField>

            <FormField label="Nombre">
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-techno"
                placeholder="ODISEA CIUDAD"
              />
            </FormField>

            <CampoDireccion
              slug={form.slug ?? ""}
              esNuevo={!initial}
              nombreEvento={form.name}
              onChange={(v) => setForm({ ...form, slug: v })}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Fecha">
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="input-techno"
                />
              </FormField>
              <FormField label="Lugar">
                <input
                  type="text"
                  required
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="input-techno"
                  placeholder="Club..."
                />
              </FormField>
            </div>

            <FormField label="Descripción">
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input-techno min-h-[80px]"
                placeholder="Detalles del evento..."
              />
            </FormField>

            <CampoMoneda value={moneda} onChange={setMoneda} original={initial?.currency} />

            <FormField label="Entradas a la venta">
              <TicketsEditor
                catalog={ticketTypes}
                value={form.tickets}
                onChange={(tickets) => setForm((p) => ({ ...p, tickets }))}
                moneda={moneda}
              />
            </FormField>

            {/* Debajo de las entradas a propósito: una promo se aplica SOBRE un
                tipo de entrada, así que primero hay que haber elegido cuáles
                vende el evento. */}
            <FormField label="Promos de entrada">
              <EventPromosEditor
                tickets={form.tickets}
                value={promosSel}
                onChange={setPromosSel}
                onCatalogo={setNombresPromos}
                moneda={moneda}
              />
            </FormField>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Capacidad">
                <input
                  type="number"
                  min={0}
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                  className="input-techno"
                />
              </FormField>
              <FormField label="Estado">
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as AdminEvent["status"] })}
                  className="input-techno"
                >
                  <option value="activo">Activo</option>
                  <option value="agotado">Agotado</option>
                  <option value="finalizado">Finalizado</option>
                  <option value="cancelado">Cancelado</option>
                </select>
                {form.status === "cancelado" && (
                  <p className="mt-1 text-xs text-destructive">
                    Sale de la web y no se vende más. Sus ventas quedan en Entregas para devolver la plata y no se pueden borrar.
                  </p>
                )}
              </FormField>
            </div>

            <FormField label="Cuenta de cobro">
              <select
                required
                disabled={cuentaBloqueada}
                value={form.paymentAccountId}
                onChange={(e) => setForm({ ...form, paymentAccountId: e.target.value })}
                className="input-techno disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Elegí una cuenta...</option>
                {accountOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} · {accountSummary(a)}
                    {a.active ? "" : " (inactiva)"}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {cuentaBloqueada ? (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" /> Sólo el administrador puede cambiarle la cuenta
                    de cobro a un evento que ya existe.
                  </span>
                ) : accountOptions.length === 0 ? (
                  "No hay cuentas cargadas. Creá una en la pestaña Cuentas."
                ) : (
                  "Es la cuenta que ve el comprador en el modal de compra y en el mensaje de WhatsApp."
                )}
              </p>
            </FormField>

            <FormField label="Cierre de venta (opcional)">
              <input
                type="datetime-local"
                value={form.saleEndsAt ?? ""}
                onChange={(e) => setForm({ ...form, saleEndsAt: e.target.value })}
                className="input-techno"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Pasada esta fecha y hora, el card se muestra “Agotado” y se deshabilita la compra automáticamente.
              </p>
            </FormField>

            <FormField label="Revelar el evento el… (opcional)">
              <input
                type="datetime-local"
                value={form.revealAt ?? ""}
                onChange={(e) => setForm({ ...form, revealAt: e.target.value })}
                className="input-techno"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Para anunciar una fecha antes de venderla: hasta ese momento el evento se ve
                <strong> borroso, con candado y un contador</strong>, sin link ni compra. Llegada
                la hora se desbloquea solo, con el flyer y la venta abierta. Dejalo vacío para un
                evento normal. El nombre, la fecha y el lugar sí se ven; la descripción no.
              </p>
            </FormField>

            <FormField label="Etiqueta destacada (opcional)">
              <input
                type="text"
                maxLength={30}
                value={form.badge ?? ""}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                className="input-techno"
                placeholder="FREE ANTES DE 1:30"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Se ve como una pastilla sobre el flyer de la tarjeta y en la página del
                evento. Es sólo un letrero: no cambia el precio ni las entradas. Máximo 30
                caracteres.
              </p>
            </FormField>

            <FormField label="Ticketera">
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!form.ticketera}
                  onChange={(e) => setForm({ ...form, ticketera: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-celeste"
                />
                <span>
                  Usa ticketera: <b>entradas con QR por mail</b>
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    La venta sigue igual (WhatsApp y comprobante). Al confirmar el pago pasa a Por enviar,
                    y con "Mandar QR" le llega un mail con un QR por entrada y pasa a Enviadas. En la puerta se
                    escanean desde la pestaña Puerta. Los eventos sin tildar siguen como siempre.
                  </span>
                </span>
              </label>
            </FormField>

            <FormField label="Instagram (opcional)">
              <input
                type="url"
                value={form.instagramUrl ?? ""}
                onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                className="input-techno"
                placeholder="https://instagram.com/..."
              />
            </FormField>

            {/* ── Fiesta de varios días (v26) ──────────────────────────────
              Esto NO convierte el evento en varios días: cada día se carga
              como un evento aparte, con su fecha, sus entradas y su precio.
              Lo único que hace es decirle al sitio que van juntos, para que
              la home muestre una tarjeta y la página tenga el selector.
            */}
            <FormField label="Fiesta de varios días (opcional)">
              {/*
                La explicación va ARRIBA del campo, no debajo.
                Debajo no se leyó: el autor cargó un evento, puso el día en el
                nombre de la fiesta y pensó que desde ahí se agregaban los
                otros días. El formulario tiene que decir ANTES de que se
                toque nada que una fiesta de 3 días son 3 eventos.
              */}
              <div className="mb-2 border border-border bg-secondary/40 rounded-lg p-3">
                <p className="text-xs leading-relaxed">
                  ¿La fiesta dura varios días? <strong>Cargá un evento por día</strong> —cada
                  uno con su fecha, sus entradas y sus precios— y asignalos todos a la misma
                  fiesta acá.
                </p>
                <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                  En la home van a verse como <strong>una sola tarjeta</strong>, y adentro el
                  cliente elige el día.
                </p>
              </div>
              <select
                value={modoGrupo === "nuevo" ? "__nuevo__" : form.groupKey || ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "") {
                    setModoGrupo("no");
                    setForm({ ...form, groupKey: "", groupName: "" });
                  } else if (v === "__nuevo__") {
                    setModoGrupo("nuevo");
                    setForm({ ...form, groupKey: "", groupName: "" });
                  } else {
                    const g = grupos.find((x) => x.key === v);
                    setModoGrupo("existente");
                    setForm({ ...form, groupKey: v, groupName: g?.nombre ?? "" });
                  }
                }}
                className="input-techno"
              >
                <option value="">No, es de un solo día</option>
                {grupos.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.nombre} ({g.dias} {g.dias === 1 ? "día" : "días"})
                  </option>
                ))}
                <option value="__nuevo__">+ Crear una fiesta nueva…</option>
              </select>

              {modoGrupo === "nuevo" && (
                <>
                  <label className="label-techno mt-2 block" htmlFor="grupo-nombre">
                    Nombre de la fiesta — <strong>no</strong> el del día
                  </label>
                  <input
                    id="grupo-nombre"
                    type="text"
                    value={form.groupName ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        groupName: e.target.value,
                        // La clave sale del nombre. La DB la normaliza igual al
                        // guardar (trigger de v26); hacerlo acá es para que el
                        // desplegable reconozca el grupo sin recargar.
                        groupKey: claveDeGrupo(e.target.value),
                      })
                    }
                    className="input-techno"
                    placeholder="EXPO FIESTA OCTUBRE"
                    autoFocus
                  />
                  {pareceFecha(form.groupName ?? "") && (
                    <p className="mt-1.5 text-[11px] font-semibold text-charrua leading-relaxed">
                      Eso parece una fecha. Acá va el nombre de la fiesta entera (el mismo
                      para los tres días); la fecha de este día ya la pusiste arriba.
                    </p>
                  )}
                </>
              )}

              {modoGrupo !== "no" && (form.groupName ?? "").trim() && (
                <p className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                  Este evento va a ser <strong>un día</strong> de{" "}
                  <strong>{form.groupName}</strong>. Sus entradas, precios y promos son sólo
                  de este día. Para los otros días, creá un evento nuevo y elegí{" "}
                  <strong>{form.groupName}</strong> en esta lista.
                </p>
              )}
            </FormField>

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={onClose} className="btn-techno-outline flex-1" disabled={saving}>
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="btn-techno flex-1 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {saving ? "Guardando..." : initial ? "Guardar cambios" : "Crear evento"}
              </button>
            </div>
          </div>

          {/* Live preview */}
          <div className="order-1 lg:order-2 lg:sticky lg:top-24 self-start space-y-3">
            <p className="text-xs tracking-[0.25em] uppercase text-muted-foreground text-center">
              Vista previa del card
            </p>
            <EventCardPreview
              image={form.image}
              imagePosition={form.imagePosition}
              setImagePosition={setImagePosition}
              name={form.name || "NOMBRE DEL EVENTO"}
              date={form.date ? formatEventDate(form.date) : "FECHA"}
              location={form.location || "Lugar del evento"}
              description={form.description || "Descripción del evento..."}
              status={form.status}
            />
            <p className="text-[10px] text-center text-muted-foreground leading-relaxed">
              Arrastrá la imagen para reposicionarla · rueda del mouse para zoom
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};


// ────────────────────────────────────────────────────────────────────────────
// Controles dedicados (sliders X/Y/zoom + botones)
// ────────────────────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────────────────────────
// Card preview interactivo (drag + wheel zoom)
// ────────────────────────────────────────────────────────────────────────────


// ────────────────────────────────────────────────────────────────────────────
// Entregas de entradas (carga manual, agrupadas por evento)
// ────────────────────────────────────────────────────────────────────────────
/** La moneda es la del EVENTO de la venta (v48); sin decirla, pesos. */
const fmtMoney = (n: number, moneda: Moneda = "UYU") => fmtPrecio(n, moneda);

// ¿La entrega matchea el término de búsqueda? (nombre, email, documento, teléfono)
const deliveryMatches = (d: TicketDelivery, term: string) => {
  if (!term) return true;
  // Las notas también: así "salvador" o "paysandu" encuentran las ventas donde
  // el staff anotó a qué cuenta transfirió alguien. Sin tildes de los dos lados.
  const hay = `${d.firstName} ${d.lastName} ${d.email} ${d.documentId ?? ""} ${d.phone ?? ""} ${d.notes ?? ""}`;
  return foldText(hay).includes(foldText(term));
};

/**
 * El comentario que escribió el staff en la venta, a la vista en la lista.
 * Antes sólo se leía entrando a editar, y es justo lo que hay que ver de
 * pasada ("transfirió a la cuenta de Paysandú"). Lo automático no se muestra.
 */
const ComentarioVenta = ({ d }: { d: TicketDelivery }) => {
  const texto = comentarioDe(d.notes, d.tickets);
  if (!texto) return null;
  return (
    <p className="mt-1 flex items-start gap-1.5 text-xs text-foreground" title={texto}>
      <MessageSquare className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-celeste" aria-hidden />
      <span className="line-clamp-3 whitespace-pre-line">{texto}</span>
    </p>
  );
};

// Tarjeta compacta de estadística para el resumen de Entregas.
const MiniStat = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) => (
  <div className="bg-card border border-border p-3 md:p-4">
    <div className="flex items-center gap-2 text-muted-foreground mb-1">
      {icon}
      <span className="text-[11px] tracking-wider uppercase truncate">{label}</span>
    </div>
    <p className="text-lg md:text-2xl font-black text-tinta truncate">{value}</p>
  </div>
);

// Badge para marcar que la entrega es de un cliente registrado (datos del perfil).
const RegBadge = () => (
  <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider text-celeste-deep bg-celeste/10 border border-celeste/30 rounded-full px-1.5 py-0.5 whitespace-nowrap">
    Registrado
  </span>
);

/** Solicitud que cargó el propio cliente y todavía nadie verificó. */
const PendingBadge = () => (
  <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider text-charrua bg-charrua/10 border border-charrua/30 rounded-full px-1.5 py-0.5 whitespace-nowrap">
    A revisar
  </span>
);

// Botonera de acciones de una entrega. Compartida por las tarjetas (mobile) y la
// tabla (desktop) para no duplicar la lógica.
/**
 * Cuándo, cuánto y cómo se devolvió (v50), y si está el comprobante (v51).
 * Sólo en las devueltas. Tocar el comprobante abre la devolución para verlo,
 * agregarlo o corregir el monto y la nota.
 */
const InfoDevolucion = ({
  d,
  moneda,
  onAbrir,
}: {
  d: TicketDelivery;
  moneda: Moneda;
  onAbrir: (d: TicketDelivery) => void;
}) =>
  d.status === "devuelto" ? (
    <p className="text-xs text-destructive">
      Devuelta{d.refundedAt ? ` el ${formatEventDate(d.refundedAt.slice(0, 10))}` : ""}
      {d.refundAmount != null ? ` · ${fmtMoney(d.refundAmount, moneda)}` : ""}
      {d.refundNote ? ` · ${d.refundNote}` : ""}
      {" · "}
      <button
        type="button"
        onClick={() => onAbrir(d)}
        className={`inline-flex min-h-[28px] items-center gap-1 font-semibold underline underline-offset-2 ${
          d.refundReceiptPath ? "text-foreground" : "text-amber-600"
        }`}
      >
        <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
        {d.refundReceiptPath ? "Ver comprobante" : "Falta el comprobante"}
      </button>
    </p>
  ) : null;

const DeliveryActions = ({
  d,
  eventName,
  onSent,
  onPending,
  onConfirm,
  onEdit,
  onDelete,
  onVerComprobante,
  cancelado = false,
  onDevolver,
  onDeshacerDevolucion,
  comprobantes = 0,
  otraCuenta = false,
  onMover,
  onMail,
  ticketera = false,
  onQr,
}: {
  d: TicketDelivery;
  /** El evento usa la ticketera (v59): la venta confirmada se entrega con QR por mail. */
  ticketera?: boolean;
  /** Mandar (o reenviar) el mail con los QR. */
  onQr?: (d: TicketDelivery) => void;
  /**
   * Cambiar de lista (v53/v55): Por confirmar → Carrito abandonado, y vuelta;
   * Por enviar → Por confirmar (el pago no estaba bien confirmado).
   */
  onMover?: (d: TicketDelivery, a: "no_enviada" | "por_confirmar") => void;
  /** Mandarle el mail de recupero a este carrito abandonado. */
  onMail?: (d: TicketDelivery) => void;
  eventName: string;
  /** Cuántos comprobantes tiene (v45). */
  comprobantes?: number;
  /** Alguno se transfirió a una cuenta que no es la del evento (v45). */
  otraCuenta?: boolean;
  onSent: (d: TicketDelivery) => void;
  onPending: (d: TicketDelivery) => void;
  onConfirm: (d: TicketDelivery) => void;
  onEdit: (d: TicketDelivery) => void;
  onDelete: (d: TicketDelivery) => void;
  onVerComprobante: (d: TicketDelivery) => void;
  /** El evento se canceló (v50): en vez de confirmar o enviar, se devuelve. */
  cancelado?: boolean;
  onDevolver?: (d: TicketDelivery) => void;
  onDeshacerDevolucion?: (d: TicketDelivery) => void;
}) => {
  const sinConfirmar = esSinConfirmar(d.status);
  // Volver a mandar la confirmación (v39): el aviso sale al cargar la venta,
  // pero puede no haberse mandado ahí. Sólo mientras está por enviar.
  const urlRespuesta =
    d.status === "pending"
      ? whatsappUrl(
          d.phone,
          buildConfirmacionVenta({
            nombre: d.firstName,
            cantidad: d.quantity,
            evento: eventName,
            email: d.email,
            orderCode: d.orderCode,
          })
        )
      : null;
  return (
  <div className="flex flex-wrap items-center gap-1">
    {d.status === "devuelto" ? (
      <button
        onClick={() => onDeshacerDevolucion?.(d)}
        className="p-2 hover:bg-secondary transition-colors"
        title="Deshacer la devolución"
        aria-label="Deshacer la devolución"
      >
        <Undo2 className="w-4 h-4" />
      </button>
    ) : cancelado ? (
      // Evento cancelado (v50): no se confirma ni se envía nada, se devuelve.
      <button
        onClick={() => onDevolver?.(d)}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-destructive px-3 text-xs font-semibold text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground"
        title="Anotar que se le devolvió la plata"
      >
        <Undo2 className="w-4 h-4" /> Devolver
      </button>
    ) : sinConfirmar ? (
      // Un pedido de la web no se envía sin antes confirmar el pago (v40).
      <button
        onClick={() => onConfirm(d)}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-green-600 px-3 text-xs font-semibold text-green-700 transition-colors hover:bg-green-600 hover:text-white"
        title="Ya vi el comprobante: pasa a Por enviar"
      >
        <CheckCircle2 className="w-4 h-4" /> Confirmar pago
      </button>
    ) : d.status === "pending" ? (
      <>
        {ticketera && onQr && (
          // Con ticketera, "enviar" es mandar el mail con los QR (pasa sola a Enviadas).
          <button
            onClick={() => onQr(d)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-celeste px-3 text-xs font-semibold text-accent-foreground"
            title="Mandarle el mail con un QR por entrada"
          >
            <QrCode className="w-4 h-4" /> Mandar QR
          </button>
        )}
        <button
          onClick={() => onSent(d)}
          className="p-2 hover:bg-green-600 hover:text-white transition-colors"
          title="Marcar como enviada"
          aria-label="Marcar como enviada"
        >
          <CheckCircle2 className="w-4 h-4" />
        </button>
        {onMover && (
          <button
            onClick={() => onMover(d, "por_confirmar")}
            className="p-2 hover:bg-secondary transition-colors"
            title="No pagó: vuelve a Por confirmar"
            aria-label="Volver a Por confirmar"
          >
            <Undo2 className="w-4 h-4" />
          </button>
        )}
      </>
    ) : (
      <button
        onClick={() => onPending(d)}
        className="p-2 hover:bg-secondary transition-colors"
        title="Volver a pendientes"
        aria-label="Volver a pendientes"
      >
        <Undo2 className="w-4 h-4" />
      </button>
    )}
    {ticketera && onQr && d.status === "sent" && (
      <button
        onClick={() => onQr(d)}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold transition-colors hover:bg-secondary"
        title={
          d.entradasMailAt
            ? `QR mandado ${d.entradasMailCount > 1 ? `${d.entradasMailCount} veces, la última ` : ""}el ${new Date(d.entradasMailAt).toLocaleString("es-UY")}. Reenviar (mismos QR).`
            : "Todavía no se le mandó el QR"
        }
      >
        <QrCode className="w-4 h-4" /> {d.entradasMailAt ? "Reenviar QR" : "Mandar QR"}
      </button>
    )}
    {!cancelado && onMover && d.status === "por_confirmar" && (
      <button
        onClick={() => onMover(d, "no_enviada")}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold transition-colors hover:bg-secondary"
        title="No mandó el WhatsApp ni el comprobante: pasa a Carritos abandonados"
      >
        <ShoppingCart className="w-4 h-4" /> Abandonado
      </button>
    )}
    {!cancelado && d.status === "no_enviada" && (
      <>
        {onMail && (
          <button
            onClick={() => onMail(d)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-celeste px-3 text-xs font-semibold text-accent-foreground"
            title="Mandarle el mail para que termine la compra"
          >
            <Mail className="w-4 h-4" /> Mail
          </button>
        )}
        {onMover && (
          <button
            onClick={() => onMover(d, "por_confirmar")}
            className="p-2 hover:bg-secondary transition-colors"
            title="Volver a Por confirmar"
            aria-label="Volver a Por confirmar"
          >
            <Undo2 className="w-4 h-4" />
          </button>
        )}
      </>
    )}
    {/* Siempre, para poder agregar uno (v45). Con cantidad si hay más de
        uno, y en ámbar si alguno fue a la cuenta de otro evento. */}
    <button
      onClick={() => onVerComprobante(d)}
      className={`relative p-2 transition-colors ${
        otraCuenta
          ? "text-amber-600 hover:bg-amber-500/10"
          : comprobantes === 0
            ? "text-muted-foreground/50 hover:bg-secondary hover:text-foreground"
            : "hover:bg-secondary"
      }`}
      title={
        otraCuenta
          ? "Comprobantes: alguno fue a la cuenta de otro evento"
          : comprobantes === 0
            ? "Agregar comprobante"
            : `Comprobantes (${comprobantes})`
      }
      aria-label={comprobantes === 0 ? "Agregar comprobante" : `Ver comprobantes (${comprobantes})`}
    >
      <Receipt className="w-4 h-4" />
      {(comprobantes > 1 || otraCuenta) && (
        <span className="absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full bg-foreground px-1 text-center text-[10px] font-bold leading-4 text-background">
          {otraCuenta ? "!" : comprobantes}
        </span>
      )}
    </button>
    {urlRespuesta && (
      <a
        href={urlRespuesta}
        target="_blank"
        rel="noopener noreferrer"
        className="p-2 hover:bg-secondary transition-colors"
        title="Responder por WhatsApp (recibimos tu comprobante)"
        aria-label="Responder por WhatsApp"
      >
        <WhatsAppIcon className="w-4 h-4" />
      </a>
    )}
    <a
      href={`mailto:${d.email}?subject=${encodeURIComponent(`Tus entradas · ${eventName}`)}`}
      className="p-2 hover:bg-secondary transition-colors"
      title="Escribir email a mano"
      aria-label="Escribir email a mano"
    >
      <Mail className="w-4 h-4" />
    </a>
    <button
      onClick={() => onEdit(d)}
      className="p-2 hover:bg-secondary transition-colors"
      title="Editar"
      aria-label="Editar"
    >
      <Pencil className="w-4 h-4" />
    </button>
    <button
      onClick={() => onDelete(d)}
      className="p-2 hover:bg-destructive hover:text-destructive-foreground transition-colors"
      title="Eliminar"
      aria-label="Eliminar"
    >
      <Trash2 className="w-4 h-4" />
    </button>
  </div>
  );
};

/**
 * Número de pedido, origen y cuánto hace que espera (v40). Los pedidos no
 * vencen (v41): esperan en Por confirmar hasta que el staff los confirme o
 * los borre.
 */
const PedidoInfo = ({ d }: { d: TicketDelivery }) => {
  if (d.origin !== "web" && !d.orderCode) return null;
  const horas = Math.max(0, (Date.now() - new Date(d.createdAt).getTime()) / 3_600_000);
  const espera =
    horas < 1 ? "hace menos de 1 h" : horas < 48 ? `hace ${Math.floor(horas)} h` : `hace ${Math.floor(horas / 24)} días`;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
        #{d.orderCode ?? "—"}
      </span>
      <span>Web · {espera}</span>
    </p>
  );
};

/**
 * Orden no enviada (v53): si ya se le mandó el mail de recuperación, cuándo y
 * cuántas veces; y si la persona volvió a pedir por su cuenta (no se le manda).
 */
const InfoRecupero = ({ d, volvio }: { d: TicketDelivery; volvio: boolean }) => {
  if (d.status !== "no_enviada") return null;
  const hace = (iso: string) => {
    const h = Math.max(0, (Date.now() - new Date(iso).getTime()) / 3_600_000);
    return h < 1 ? "hace menos de 1 h" : h < 48 ? `hace ${Math.floor(h)} h` : `hace ${Math.floor(h / 24)} días`;
  };
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
      {d.recoverySentAt ? (
        <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400">
          <Mail className="h-3 w-3" /> Mail enviado {hace(d.recoverySentAt)}
          {d.recoveryCount > 1 ? ` (${d.recoveryCount} veces)` : ""}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <MailX className="h-3 w-3" /> Sin mail todavía
        </span>
      )}
      {volvio && (
        <span className="rounded bg-celeste/15 px-1.5 py-0.5 font-semibold text-celeste-deep">
          Volvió a pedir
        </span>
      )}
    </p>
  );
};

const DeliveriesAdmin = ({ irA }: { irA?: IrA | null }) => {
  const { events, users } = useAuth();
  const confirm = useConfirm();
  const [deliveries, setDeliveries] = useState<TicketDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<DeliveryStatus>("pending");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TicketDelivery | null>(null);
  // Cargar ventas pegando los mensajes de WhatsApp (CargarVentasModal).
  const [pasteOpen, setPasteOpen] = useState(false);
  const [prefill, setPrefill] = useState<DeliveryPrefill | null>(null);
  // La cola de ventas abrió el formulario para una de ellas: cuál, y qué pasó.
  const [revisandoIndex, setRevisandoIndex] = useState<number | null>(null);
  const [revisada, setRevisada] = useState<VentaRevisada | null>(null);
  const [verComprobante, setVerComprobante] = useState<TicketDelivery | null>(null);
  // La venta a la que se le está anotando la devolución (v50).
  const [devolviendo, setDevolviendo] = useState<TicketDelivery | null>(null);
  // Todos los comprobantes por venta (v45). `null` = falta la migración: se usa
  // el comprobante único de v39.
  const [mapaComprobantes, setMapaComprobantes] = useState<Map<string, ComprobanteVenta[]> | null>(null);
  const [cuentas, setCuentas] = useState<PaymentAccount[]>([]);
  // Evento, tipo de entrada, comprobante y origen (src/lib/filtrosEntregas.ts).
  const [filtros, setFiltrosState] = useState<FiltrosEntregas>(FILTROS_INICIALES);
  const setFiltros = (f: FiltrosEntregas) => {
    setFiltrosState(f);
    guardarEvento(f.evento);
  };

  // Si la lectura falla se muestra el error y NO una lista vacía (ver
  // fetchDeliveries): "no hay ventas" y "no pude leerlas" tienen que verse
  // distinto. Lo que ya estaba cargado se conserva.
  const [loadError, setLoadError] = useState<string | null>(null);

  // Al entrar, si hay pedidos nuevos de la web se abre ahí: es donde empieza
  // el trabajo. Una sola vez, para no sacar a nadie de la pestaña que eligió.
  const primeraCarga = useRef(true);

  const reload = async () => {
    try {
      // Los comprobantes son un adorno de esta lista: si fallan, las ventas se
      // muestran igual con el comprobante de siempre.
      const [data, mapa] = await Promise.all([
        fetchDeliveries(),
        fetchComprobantesVentas().catch(() => null),
      ]);
      setDeliveries(data);
      setMapaComprobantes(mapa);
      setLoadError(null);
      if (primeraCarga.current) {
        primeraCarga.current = false;
        if (data.some((d) => d.status === "por_confirmar")) setStatusFilter("por_confirmar");
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
    const channel = supabase
      .channel("ticket-deliveries-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ticket_deliveries" },
        () => reload()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "delivery_receipts" },
        () => reload()
      )
      .subscribe();
    // A qué cuenta fue cada comprobante (v45).
    fetchPaymentAccounts().then(setCuentas).catch(() => setCuentas([]));
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const eventosConVentas = useMemo(() => opcionesEventos(deliveries, events), [deliveries, events]);

  // Al entrar se abre en un evento y no en todos juntos: el que se eligió la
  // última vez en este navegador, o el próximo. Una sola vez, cuando ya hay
  // entregas y eventos; después manda lo que elija la persona.
  const eventoInicial = useRef(false);

  // Llegó desde el buscador o una tarea del inicio: todos los eventos, el
  // estado pedido y la búsqueda puesta. Gana sobre la elección automática de
  // evento y de pestaña de la primera carga, que si no la pisarían después.
  useEffect(() => {
    if (!irA) return;
    eventoInicial.current = true;
    setFiltrosState({ ...FILTROS_INICIALES, evento: TODOS });
    setSearch(irA.busqueda ?? "");
    if (irA.estado) {
      primeraCarga.current = false;
      setStatusFilter(irA.estado);
    }
  }, [irA?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (eventoInicial.current || loading || eventosConVentas.length === 0) return;
    eventoInicial.current = true;
    const guardado = eventoGuardado();
    const valido = guardado === TODOS || eventosConVentas.some((e) => e.id === guardado);
    setFiltrosState((f) => ({ ...f, evento: valido && guardado ? guardado : eventoPorDefecto(eventosConVentas) }));
  }, [loading, eventosConVentas]);

  const comprobantes = (d: TicketDelivery) => comprobantesDe(d, mapaComprobantes);
  const cuentaDelEvento = (d: TicketDelivery) => events.find((e) => e.id === d.eventId)?.paymentAccountId || undefined;
  const pagoAOtraCuenta = (d: TicketDelivery) => {
    const cuenta = cuentaDelEvento(d);
    return Boolean(cuenta) && comprobantes(d).some((c) => c.accountId && c.accountId !== cuenta);
  };
  const tieneComprobante = (d: TicketDelivery) => comprobantes(d).length > 0;
  // Pedidos repetidos: la misma persona con varios pedidos para el mismo evento
  // (ver pedidosRepetidos.ts). Se mira sobre TODAS las ventas, no sobre lo filtrado:
  // el repetido puede estar en otra pestaña (ya confirmado, ya enviado).
  const repetidos = useMemo(() => mapaRepetidos(deliveries), [deliveries]);
  const esRepetido = (d: TicketDelivery) => repetidos.has(d.id);
  /** El mismo archivo ya está en alguna venta: avisa dónde (v45, igual que v39). */
  const yaCargado = (hash: string) => {
    for (const d of deliveries) {
      if (comprobantes(d).some((c) => c.hash === hash)) {
        const ev = events.find((e) => e.id === d.eventId)?.name ?? "otro evento";
        return `Este comprobante ya está cargado en la venta de ${d.firstName} ${d.lastName} (${ev}).`;
      }
    }
    return null;
  };

  // Los contadores de cada pestaña reflejan la búsqueda y los filtros: al
  // tipear ves cuántos coinciden en cada estado al mismo tiempo.
  const term = search.trim().toLowerCase();
  const cuantos = (s: DeliveryStatus) =>
    deliveries.filter((d) => d.status === s && deliveryMatches(d, term) && pasaFiltros(d, filtros, tieneComprobante, undefined, esRepetido)).length;

  // Los botones de tipo salen de lo que se está mirando (evento, estado y
  // búsqueda), sin el filtro de tipo: si no, al elegir VIP desaparecería General.
  const tiposVisibles = useMemo(
    () =>
      opcionesTipos(
        deliveries.filter(
          (d) =>
            d.status === statusFilter &&
            deliveryMatches(d, term) &&
            pasaFiltros(d, { ...filtros, tipo: TODOS }, tieneComprobante, undefined, esRepetido)
        )
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deliveries, statusFilter, term, filtros, mapaComprobantes, repetidos]
  );

  // Lo mismo para los precios: sin el filtro de precio, y del tipo elegido.
  const preciosVisibles = useMemo(
    () =>
      opcionesPrecios(
        deliveries.filter(
          (d) =>
            d.status === statusFilter &&
            deliveryMatches(d, term) &&
            pasaFiltros(d, { ...filtros, precio: TODOS }, tieneComprobante, undefined, esRepetido)
        ),
        filtros.tipo
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deliveries, statusFilter, term, filtros, mapaComprobantes, repetidos]
  );

  // Moneda de cada venta = la de su evento (v48): las ventas no la guardan.
  const monedas = useMemo(() => new Map(events.map((e) => [e.id, e.currency])), [events]);
  const monedaDeVenta = (d: { eventId: string }): Moneda => monedas.get(d.eventId) ?? "UYU";
  // Eventos cancelados (v50): sus ventas se devuelven y no se borran.
  const cancelados = useMemo(() => new Set(events.filter((e) => e.status === "cancelado").map((e) => e.id)), [events]);
  const eventoCancelado = (eventId: string) => cancelados.has(eventId);
  // Ticketera (v59): los eventos que entregan las entradas con QR por mail.
  const conTicketera = useMemo(() => new Set(events.filter((e) => e.ticketera).map((e) => e.id)), [events]);
  const eventoConTicketera = (eventId: string) => conTicketera.has(eventId);

  // Órdenes no enviadas (v53): las que volvieron a pedir solas no reciben mail.
  const volvieron = useMemo(
    () => volvieronAPedir(deliveries.filter((d) => d.status === "no_enviada"), deliveries),
    [deliveries]
  );
  /**
   * Carritos abandonados separados en tres: sin mail todavía, ya les mandamos y
   * los que volvieron a pedir solos. Así "Seleccionar → Todas" toma sólo los del
   * grupo a la vista y no se les vuelve a mandar a los que ya recibieron uno.
   */
  const grupoDeCarrito = (d: TicketDelivery): GrupoCarrito =>
    volvieron.has(d.id) ? "volvieron" : d.recoverySentAt ? "con_mail" : "sin_mail";
  const [grupoCarritos, setGrupoCarritos] = useState<GrupoCarrito>("sin_mail");
  const cuantosCarritos = (g: GrupoCarrito) =>
    deliveries.filter(
      (d) =>
        d.status === "no_enviada" &&
        grupoDeCarrito(d) === g &&
        deliveryMatches(d, term) &&
        pasaFiltros(d, filtros, tieneComprobante, undefined, esRepetido)
    ).length;

  // Filtramos por estado + búsqueda + filtros y agrupamos por evento (con un
  // evento elegido queda un solo grupo).
  const groups = useMemo(() => {
    const rows = deliveries.filter(
      (d) =>
        d.status === statusFilter &&
        (statusFilter !== "no_enviada" || grupoDeCarrito(d) === grupoCarritos) &&
        deliveryMatches(d, term) &&
        pasaFiltros(d, filtros, tieneComprobante, undefined, esRepetido)
    );
    const byEvent = new Map<string, TicketDelivery[]>();
    for (const d of rows) {
      const list = byEvent.get(d.eventId) ?? [];
      list.push(d);
      byEvent.set(d.eventId, list);
    }
    return Array.from(byEvent.entries())
      .map(([eventId, list]) => {
        const event = events.find((e) => e.id === eventId);
        return {
          eventId,
          eventName: event?.name ?? "Evento eliminado",
          eventDate: event?.date ?? "",
          eventLocation: event?.location ?? "",
          currency: event?.currency ?? ("UYU" as Moneda),
          rows: ordenar(list, filtros.orden),
          // Con un tipo o un precio elegido, cuentan sólo esas entradas.
          totalTickets: list.reduce((a, d) => a + entradasQueCuentan(d, filtros), 0),
          totalValue: list.reduce((a, d) => a + d.value, 0),
          porTipo: entradasPorTipo(list),
        };
      })
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveries, statusFilter, term, events, filtros, mapaComprobantes, repetidos, volvieron, grupoCarritos]);

  // Borrar varias de una: sólo las que se están viendo (ver Seleccion.tsx).
  const sel = useSeleccion(useMemo(() => groups.flatMap((g) => g.rows.map((d) => d.id)), [groups]));

  /** A quiénes se les está por mandar el mail de recupero (uno o varios). */
  const [mailVentas, setMailVentas] = useState<TicketDelivery[] | null>(null);
  const [moviendo, setMoviendo] = useState(false);
  // La pregunta de "¿es otra compra?" antes de confirmar un pedido repetido.
  const [pregunta, setPregunta] = useState<PreguntaRepetido | null>(null);
  const respuestaRepetido = useRef<((r: RespuestaRepetido) => void) | null>(null);
  const preguntarRepetido = (p: PreguntaRepetido) =>
    new Promise<RespuestaRepetido>((resolver) => {
      respuestaRepetido.current = resolver;
      setPregunta(p);
    });
  const responderRepetido = (r: RespuestaRepetido) => {
    respuestaRepetido.current?.(r);
    respuestaRepetido.current = null;
    setPregunta(null);
  };
  const DESTINO = { no_enviada: "Carritos abandonados", por_confirmar: "Por confirmar" } as const;

  /**
   * Volver de Por enviar a Por confirmar (v55) deja de contar la venta: pide
   * confirmar. Los movimientos entre Por confirmar y Carritos no.
   */
  const confirmarVueltaAtras = (n: number) =>
    confirm({
      title: n === 1 ? "Volver a Por confirmar" : `Volver ${n} a Por confirmar`,
      description:
        "Deja de contar como venta (recaudación, cupos y stock) hasta que confirmes el pago de nuevo. El comprobante que tenga cargado no se borra.",
      confirmText: "Volver a Por confirmar",
    });

  /** Un solo pedido, desde su fila. */
  const moverUno = async (d: TicketDelivery, a: "no_enviada" | "por_confirmar") => {
    const de = d.status;
    if (de !== "por_confirmar" && de !== "no_enviada" && de !== "pending") return;
    if (de === "pending" && !(await confirmarVueltaAtras(1))) return;
    const r = await moverPedidos([d.id], de, a);
    await reload();
    if (!r.ok) return toast.error(r.error ?? "No se pudo mover");
    if (!r.movidos) return toast("Ese pedido ya había cambiado de estado.");
    toast.success(`${d.firstName} pasó a ${DESTINO[a]}`);
  };

  /** Pasa lo elegido de una lista a otra (ver `moverPedidos`). */
  const moverSeleccion = async (de: "por_confirmar" | "no_enviada" | "pending", a: "por_confirmar" | "no_enviada") => {
    const ids = sel.elegidas.filter((id) => deliveries.find((d) => d.id === id)?.status === de);
    if (!ids.length) return;
    if (de === "pending" && !(await confirmarVueltaAtras(ids.length))) return;
    setMoviendo(true);
    const r = await moverPedidos(ids, de, a);
    setMoviendo(false);
    await reload();
    sel.salir();
    if (!r.ok) return toast.error(r.error ?? "No se pudo mover");
    const destino = DESTINO[a];
    if (r.movidos < ids.length) {
      toast(`Se movieron ${r.movidos} de ${ids.length} a ${destino}: las demás ya habían cambiado de estado.`);
    } else toast.success(`${r.movidos} pasaron a ${destino}`);
  };
  const borrarSeleccion = async () => {
    const todas = deliveries.filter((d) => sel.elegidas.includes(d.id));
    const deCancelados = todas.filter((d) => eventoCancelado(d.eventId)).length;
    if (deCancelados) {
      toast.error(
        `${deCancelados} de las elegidas ${deCancelados === 1 ? "es" : "son"} de un evento cancelado: no se borran, hacen falta para devolver la plata.`
      );
      if (deCancelados === todas.length) return;
    }
    const elegidas = todas.filter((d) => !eventoCancelado(d.eventId));
    const n = elegidas.length;
    const confirmadas = elegidas.filter(esConfirmada).length;
    const ok = await confirm({
      title: `Borrar ${n} venta${n === 1 ? "" : "s"}`,
      description: `Se borran con sus comprobantes.${
        confirmadas ? ` ${confirmadas} ya ${confirmadas === 1 ? "tiene" : "tienen"} el pago confirmado.` : ""
      } No se puede deshacer.`,
      confirmText: `Borrar ${n}`,
      destructive: true,
    });
    if (!ok) return;
    setBorrandoLote(true);
    const r = await borrarVentas(elegidas, (id) => {
      const d = deliveries.find((x) => x.id === id);
      // Los de pago (v45) y el de la devolución (v51).
      return d ? [...comprobantes(d).map((c) => c.path), ...(d.refundReceiptPath ? [d.refundReceiptPath] : [])] : [];
    });
    setBorrandoLote(false);
    await reload();
    sel.salir();
    if (r.error || r.borradas < r.pedidas) {
      toast.error(`Se borraron ${r.borradas} de ${r.pedidas}${r.error ? `: ${r.error}` : ""}`);
    } else toast.success(`Se borraron ${r.borradas} venta${r.borradas === 1 ? "" : "s"}`);
  };

  // Resumen del evento elegido (o de todos), sin importar pestaña, búsqueda ni
  // los otros filtros. La plata y las entradas cuentan sólo lo CONFIRMADO: un
  // pedido de la web sin comprobante no es una venta, y sumarlo inflaría la
  // recaudación con gente que nunca pagó (v40).
  const summary = useMemo(() => {
    const delEvento =
      filtros.evento === TODOS ? deliveries : deliveries.filter((d) => d.eventId === filtros.evento);
    const confirmadas = delEvento.filter(esConfirmada);
    return {
      totalTickets: confirmadas.reduce((a, d) => a + d.quantity, 0),
      // Por moneda: con "Todos los eventos" puede haber fechas en pesos y en
      // dólares, y esas dos plata no se suman.
      totales: sumarPorMoneda(confirmadas, (d) => d.value, (d) => monedas.get(d.eventId) ?? "UYU"),
      porConfirmar: delEvento.filter((d) => d.status === "por_confirmar").length,
      pending: delEvento.filter((d) => d.status === "pending").length,
      sent: delEvento.filter((d) => d.status === "sent").length,
    };
  }, [deliveries, filtros.evento, monedas]);

  /**
   * Exporta a Excel con el formato de la planilla de siempre: una hoja por
   * evento, las enviadas en verde y un Resumen. Va TODO lo confirmado, no sólo
   * la pestaña abierta: la planilla es de todas las ventas.
   */
  const [exportando, setExportando] = useState(false);
  const [borrandoLote, setBorrandoLote] = useState(false);
  const exportarExcel = async () => {
    if (!deliveries.some(esConfirmada)) {
      toast.error("Todavía no hay ventas confirmadas para exportar");
      return;
    }
    setExportando(true);
    try {
      const cuentas = await fetchPaymentAccounts();
      const { hojas, filas } = await exportarVentasExcel(deliveries, events, cuentas);
      toast.success(`Excel listo: ${filas} venta(s) en ${hojas} evento(s)`);
    } catch (e) {
      toast.error(`No se pudo armar el Excel: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExportando(false);
    }
  };

  const openNew = () => {
    setEditing(null);
    setPrefill(null);
    setModalOpen(true);
  };
  const openEdit = (d: TicketDelivery) => {
    setEditing(d);
    setPrefill(null);
    setModalOpen(true);
  };

  const handleMarkSent = async (d: TicketDelivery) => {
    const result = await setDeliveryStatus(d.id, "sent");
    if (!result.ok) return toast.error(result.error ?? "No se pudo actualizar");
    await reload();
    toast.success("Marcada como enviada");
  };
  /**
   * El staff vio el comprobante de un pedido de la web (v40). Se pregunta
   * porque es justo el paso que convierte un pedido en una venta: un mensaje o
   * una captura no lo confirman solos.
   */
  const handleConfirm = async (d: TicketDelivery) => {
    // La persona tiene otros pedidos para este evento: antes de confirmar, que
    // el staff diga si es otra compra o el mismo pedido armado dos veces.
    const otros = repetidos.get(d.id);
    if (otros?.length) {
      const r = await preguntarRepetido({
        pedido: d,
        otros,
        moneda: monedaDeVenta(d),
        ticketera: eventoConTicketera(d.eventId),
        tieneComprobante: tieneComprobante(d),
      });
      if (r === "misma") return moverUno(d, "no_enviada");
      if (r !== "otra") return;
      return confirmarPago(d);
    }
    const ok = await confirm({
      title: "Confirmar pago",
      description: `¿Viste el comprobante de ${d.firstName} ${d.lastName} por ${fmtMoney(d.value, monedaDeVenta(d))}? Pasa a Por enviar.${
        tieneComprobante(d)
          ? ""
          : " No tiene el comprobante cargado: lo podés adjuntar después editando la venta, o confirmarlo con Cargar ventas pegando el mensaje y el comprobante."
      } Se guarda con los datos que tenía el pedido: si en el WhatsApp cambió el nombre o el documento (por ejemplo, la entrada es para otra persona), usá Cargar ventas, que toma los del mensaje.`,
      confirmText: "Sí, lo vi",
    });
    if (!ok) return;
    await confirmarPago(d);
  };
  /**
   * Vuelve a mostrar una venta en la lista y la marca un momento. Mientras un
   * modal está abierto la lista se pone al día sola (realtime): entran pedidos
   * nuevos arriba, o alguien del staff mueve otros, y al cerrar la fila que se
   * estaba mirando quedó en otro lado. Si ya no está en la lista (otro filtro u
   * otra pestaña), no hace nada.
   */
  const volverAVenta = (id: string) => {
    window.setTimeout(() => {
      const fila = Array.from(document.querySelectorAll<HTMLElement>(`[data-venta-id="${id}"]`)).find(
        (el) => el.offsetParent !== null
      );
      if (!fila) return;
      // "instant": el sitio tiene scroll-behavior: smooth y una animación
      // larga se puede cortar si la lista vuelve a cambiar en el medio.
      fila.scrollIntoView({ block: "center", behavior: "instant" });
      fila.animate([{ backgroundColor: "rgba(242, 92, 38, 0.28)" }, { backgroundColor: "transparent" }], {
        duration: 1800,
        easing: "ease-out",
      });
    }, 60);
  };
  /** Pasa el pedido a Por enviar. Con ticketera, los QR se mandan después con "Mandar QR". */
  const confirmarPago = async (d: TicketDelivery) => {
    const result = await setDeliveryStatus(d.id, "pending");
    if (!result.ok) return toast.error(result.error ?? "No se pudo confirmar");
    await reload();
    // Ticketera (v59): los QR NO salen solos al confirmar (pedido del autor,
    // "por las dudas"). La venta espera en Por enviar y se mandan con "Mandar QR",
    // después de revisarla.
    toast.success(
      eventoConTicketera(d.eventId)
        ? 'Pago confirmado: pasó a Por enviar. Revisalo y tocá "Mandar QR" para mandarle las entradas.'
        : "Pago confirmado: pasó a Por enviar"
    );
  };
  /**
   * Manda el mail con los QR (v59). Si falla, la venta queda en Por enviar con
   * el botón "Mandar QR" para reintentar: el pago ya quedó confirmado.
   */
  const entregarConQr = async (d: TicketDelivery, reenviar: boolean) => {
    await mandarEntradasConAviso(d.id, d.email, reenviar);
    await reload();
  };
  const handleQr = async (d: TicketDelivery) => {
    if (d.entradasMailAt) {
      const ok = await confirm({
        title: "Reenviar los QR",
        description: `¿Mandarle de nuevo el mail con sus ${d.quantity} QR a ${d.email}? Son los mismos QR: los que ya mandó siguen valiendo. Si el email está mal, corregilo antes editando la venta.`,
        confirmText: "Reenviar",
      });
      if (!ok) return;
    } else {
      // Mandar QR es el paso que entrega: se pregunta, y si la persona tiene
      // otros pedidos para el evento se avisa acá también (pedidosRepetidos.ts).
      const otros = repetidos.get(d.id) ?? [];
      const conQr = otros.filter((o) => o.entradasMailAt).length;
      const ok = await confirm({
        title: "Mandar los QR",
        description: `¿Mandarle a ${d.email} el mail con ${d.quantity === 1 ? "su QR" : `sus ${d.quantity} QR`}? Pasa a Enviadas.${
          otros.length
            ? ` Ojo: tiene ${otros.length + 1} pedidos para este evento${
                conQr ? ` y ${conQr === 1 ? "uno ya recibió" : `${conQr} ya recibieron`} los QR` : ""
              }. Fijate que no sea la misma compra.`
            : ""
        }`,
        confirmText: "Mandar QR",
        destructive: conQr > 0,
      });
      if (!ok) return;
    }
    await entregarConQr(d, !!d.entradasMailAt);
  };
  const handleDeshacerDevolucion = async (d: TicketDelivery) => {
    const ok = await confirm({
      title: "Deshacer la devolución",
      description: `¿${d.firstName} ${d.lastName} no recibió la devolución? Vuelve al estado que tenía y se borra lo anotado.`,
      confirmText: "Deshacer",
    });
    if (!ok) return;
    const r = await deshacerDevolucion(d);
    if (!r.ok) return toast.error(r.error ?? "No se pudo deshacer");
    await reload();
    toast.success("Devolución deshecha");
  };
  const handleMarkPending = async (d: TicketDelivery) => {
    const result = await setDeliveryStatus(d.id, "pending");
    if (!result.ok) return toast.error(result.error ?? "No se pudo actualizar");
    await reload();
    toast.success("Devuelta a pendientes");
  };
  const handleDelete = async (d: TicketDelivery) => {
    if (eventoCancelado(d.eventId)) {
      toast.error("El evento está cancelado: esta venta no se borra, hace falta para devolver la plata.");
      return;
    }
    const ok = await confirm({
      title: "Eliminar cliente",
      description: `¿Eliminar a ${d.firstName} ${d.lastName} de la lista? Esta acción no se puede deshacer.`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const result = await deleteDelivery(d.id);
    if (!result.ok) return toast.error(result.error ?? "No se pudo eliminar");
    // Borrar la fila no borra el archivo del bucket (misma lección que v17).
    for (const c of comprobantes(d)) await removeComprobante(c.path);
    if (d.refundReceiptPath) await removeComprobante(d.refundReceiptPath);
    await reload();
    toast.success("Cliente eliminado");
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground text-sm">Cargando entregas...</div>;

  return (
    <div className="space-y-5">
      {loadError && (
        <div role="alert" className="border border-charrua/40 bg-charrua/10 p-4 text-sm">
          <p className="font-semibold text-charrua">No se pudieron leer las entregas.</p>
          <p className="mt-1 text-muted-foreground">
            Lo que ves abajo puede estar incompleto o vacío aunque haya ventas cargadas. Detalle:{" "}
            <span className="break-words font-mono text-xs">{loadError}</span>
          </p>
          <button
            type="button"
            onClick={() => reload()}
            className="mt-2 text-xs font-semibold underline underline-offset-2"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Resumen general */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat icon={<DollarSign className="w-4 h-4" />} label="Recaudado" value={fmtTotales(summary.totales)} />
        <MiniStat icon={<Clock className="w-4 h-4" />} label="Por confirmar" value={String(summary.porConfirmar)} />
        <MiniStat icon={<Send className="w-4 h-4" />} label="Por enviar" value={String(summary.pending)} />
        <MiniStat icon={<CheckCircle2 className="w-4 h-4" />} label="Enviadas" value={String(summary.sent)} />
      </div>

      {eventosConVentas.length > 0 && (
        <FiltrosEntregasBarra
          filtros={filtros}
          onChange={setFiltros}
          eventos={eventosConVentas}
          tipos={tiposVisibles}
          precios={preciosVisibles}
          moneda={
            // Un evento elegido → su moneda. Con todos, sólo si coinciden: si
            // hay pesos y dólares mezclados el botón muestra el número solo.
            filtros.evento !== TODOS
              ? monedas.get(filtros.evento) ?? "UYU"
              : new Set(groups.map((g) => g.currency)).size === 1
                ? groups[0].currency
                : null
          }
        />
      )}

      {filtros.evento !== TODOS && eventoCancelado(filtros.evento) && (() => {
        const delEvento = deliveries.filter((d) => d.eventId === filtros.evento);
        const aDevolver = delEvento.filter((d) => d.status !== "devuelto");
        const devueltas = delEvento.filter((d) => d.status === "devuelto");
        const moneda = monedas.get(filtros.evento) ?? "UYU";
        const suma = (l: TicketDelivery[], f: (d: TicketDelivery) => number) => l.reduce((a, d) => a + f(d), 0);
        const porEstado = (st: TicketDelivery["status"]) => aDevolver.filter((d) => d.status === st).length;
        return (
          <div className="rounded-lg border border-destructive bg-destructive/5 p-3 text-sm">
            <p className="font-bold uppercase tracking-wide text-destructive">Evento cancelado</p>
            <p className="mt-1">
              A devolver: <b>{aDevolver.length}</b> venta{aDevolver.length === 1 ? "" : "s"} ·{" "}
              <b>{fmtMoney(suma(aDevolver, (d) => d.value), moneda)}</b>
              {aDevolver.length > 0 && (
                <span className="text-muted-foreground">
                  {" "}
                  ({porEstado("por_confirmar")} por confirmar, {porEstado("pending")} por enviar, {porEstado("sent")} enviadas)
                </span>
              )}
            </p>
            <p>
              Devueltas: <b>{devueltas.length}</b> · <b>{fmtMoney(suma(devueltas, (d) => d.refundAmount ?? d.value), moneda)}</b>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Las "por confirmar" son pedidos de la web: puede que esa persona todavía no haya transferido. Fijate el
              comprobante antes de devolver. Las ventas de este evento no se pueden borrar.
            </p>
          </div>
        );
      })()}

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        {/* El orden es el del camino de una venta (v40). */}
        <div className="flex flex-wrap rounded-lg border border-border overflow-hidden self-start">
          {/* "Vencidos" ya no existe (v41); la pestaña aparece sólo si quedó alguno. */}
          {(["por_confirmar", "no_enviada", "pending", "sent", "devuelto", "vencido"] as const)
            .filter(
              (s) =>
                (s !== "vencido" && s !== "devuelto") ||
                cuantos(s) > 0 ||
                statusFilter === s ||
                // Con un evento cancelado a la vista, "Devueltas" siempre.
                (s === "devuelto" && filtros.evento !== TODOS && eventoCancelado(filtros.evento))
            )
            .map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 sm:px-4 py-2 text-xs font-bold tracking-wider uppercase transition-colors ${
                statusFilter === s
                  ? "bg-foreground text-background"
                  : "bg-background text-muted-foreground hover:bg-secondary"
              }`}
            >
              {s === "no_enviada"
                ? "Carritos abandonados"
                : ESTADO_LABEL[s].replace("Enviada", "Enviadas").replace("Vencido", "Vencidos").replace("Devuelta", "Devueltas")}{" "}
              ({cuantos(s)})
            </button>
          ))}
        </div>

        {/* En celular el buscador va solo en su fila y los botones abajo: en una
            sola fila no entraban y el buscador quedaba aplastado a un ícono. */}
        <div className="flex flex-1 flex-wrap gap-2 sm:gap-3 lg:justify-end">
          <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, email, documento..."
              className="input-techno pl-10"
            />
          </div>
          <button
            onClick={() => setPasteOpen(true)}
            className="btn-techno-outline whitespace-nowrap inline-flex items-center gap-2 px-4 sm:px-7"
            title="Pegar uno o varios mensajes de WhatsApp y cargar las ventas"
          >
            <ClipboardPaste className="w-4 h-4" />{" "}
            <span className="hidden sm:inline">Cargar ventas</span>
          </button>
          <button
            onClick={exportarExcel}
            disabled={exportando}
            className="btn-techno-outline whitespace-nowrap inline-flex items-center gap-2 px-4 sm:px-7 disabled:opacity-50"
            title="Bajar la planilla de ventas en Excel: una hoja por evento, las enviadas en verde"
          >
            <Download className="w-4 h-4" />{" "}
            <span className="hidden sm:inline">{exportando ? "Armando…" : "Excel"}</span>
          </button>
          <BotonSeleccionar s={sel} />
          <button onClick={openNew} className="btn-celeste ml-auto whitespace-nowrap inline-flex items-center gap-2 px-5 sm:ml-0 sm:px-7">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </div>
      </div>

      {/* Carritos abandonados (v53/v55): qué son y qué se hace con ellos. */}
      {statusFilter === "no_enviada" && (
        <div className="border border-border bg-secondary/40 p-4 text-sm">
          <p className="flex items-center gap-2 font-bold">
            <ShoppingCart className="h-4 w-4" /> Carritos abandonados
          </p>
          <p className="mt-1 text-muted-foreground">
            Gente que armó el pedido en la web y tocó “Enviar por WhatsApp”, pero nunca mandó el mensaje ni el
            comprobante. Los pasás acá a mano desde Por confirmar. Para el cliente sigue figurando “Pago por confirmar”.
          </p>
          <ol className="mt-2 list-decimal space-y-0.5 pl-5">
            <li>
              Mandales el mail para que terminen la compra: con <b>Mail</b> en cada uno, con Seleccionar para varios, o
              desde la pestaña <b>Mails</b> como campaña.
            </li>
            <li>
              Si pagan: <b>Confirmar pago</b>, o pegá su mensaje en Cargar ventas, como siempre.
            </li>
            <li>Si no vuelven, borralos.</li>
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">
            Están separados en tres: <b>sin mail</b> (a los que todavía hay que escribirles), <b>ya les
            mandamos</b> y <b>volvieron a pedir</b> (ya compraron por su cuenta: no reciben nada y se pueden
            borrar). "Seleccionar → Todas" toma sólo los del grupo que estás mirando.
          </p>
        </div>
      )}
      {statusFilter === "no_enviada" && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Carritos abandonados por grupo">
          {GRUPOS_CARRITO.map((g) => {
            const n = cuantosCarritos(g.id);
            const activo = grupoCarritos === g.id;
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={activo}
                onClick={() => setGrupoCarritos(g.id)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  activo ? "border-foreground bg-foreground text-background" : "border-border hover:bg-secondary"
                }`}
              >
                {g.label}
                <span className={`rounded-full px-1.5 text-xs ${activo ? "bg-background/20" : "bg-secondary"}`}>{n}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Grupos por evento */}
      {groups.length === 0 ? (
        <div className="bg-card border border-border py-16 text-center text-muted-foreground text-sm">
          {hayFiltrosExtra(filtros) || term ? (
            <>
              Ninguna venta de esta pestaña coincide con la búsqueda o los filtros.{" "}
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setFiltros(limpiarFiltros(filtros));
                }}
                className="font-semibold text-foreground underline underline-offset-2"
              >
                Limpiar
              </button>
            </>
          ) : (
            {
              por_confirmar:
                "No hay pedidos por confirmar. Aparecen solos cuando alguien toca Enviar por WhatsApp en la web.",
              no_enviada: cuantos("no_enviada") > 0
                ? "Ninguno en este grupo: mirá los otros dos de arriba."
                : "No hay carritos abandonados. En Por confirmar, tocá \"Abandonado\" en los pedidos que nunca mandaron el WhatsApp ni el comprobante (o elegí varios con Seleccionar), y desde acá mandales el mail para que terminen la compra.",
              pending:
                "No hay clientes por enviar. Cargá uno pegando su mensaje de WhatsApp o con el botón Agregar.",
              sent: "Todavía no marcaste ninguna entrega como enviada.",
              vencido: "No hay pedidos vencidos.",
            }[statusFilter]
          )}
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.eventId} className="bg-card border border-border overflow-hidden">
            <div className="px-4 py-3 bg-secondary/50 border-b border-border space-y-1">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="w-4 h-4 text-celeste-deep shrink-0" />
                <span className="font-bold truncate">{g.eventName}</span>
                {g.eventDate && (
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    · {formatEventDate(g.eventDate)}
                  </span>
                )}
              </div>
              {g.eventLocation && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{g.eventLocation}</span>
                </div>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                <span><b className="text-foreground">{g.rows.length}</b> clientes</span>
                <span>
                  <b className="text-foreground">{g.totalTickets}</b> entradas
                  {filtros.tipo !== TODOS && tiposVisibles.find((t) => t.id === filtros.tipo)
                    ? ` ${tiposVisibles.find((t) => t.id === filtros.tipo)!.nombre}`
                    : ""}
                  {filtros.precio !== TODOS ? ` de ${fmtMoney(Number(filtros.precio), g.currency)}` : ""}
                </span>
                <span><b className="text-foreground">{fmtMoney(g.totalValue, g.currency)}</b> total</span>
              </div>
              {/* Cuántas hay que mandar de cada tipo: es lo que se prepara. */}
              {filtros.tipo === TODOS && filtros.precio === TODOS && g.porTipo.length > 1 && (
                <p className="text-xs text-muted-foreground">
                  {g.porTipo.map((t) => `${t.nombre} ${t.cantidad}`).join(" · ")}
                </p>
              )}
            </div>

            {/* Mobile: tarjetas apiladas */}
            <div className="md:hidden divide-y divide-border">
              {g.rows.map((d) => (
                <div key={d.id} data-venta-id={d.id} className={`p-4 space-y-2 ${sel.tildada(d.id) ? "bg-celeste/10" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    {sel.activo && (
                      <Casilla checked={sel.tildada(d.id)} onChange={() => sel.alternar(d.id)} etiqueta={`Seleccionar a ${d.firstName} ${d.lastName}`} />
                    )}
                    <div className="min-w-0 mr-auto">
                      <p className="font-semibold flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{d.firstName} {d.lastName}</span>
                        {d.userId && <RegBadge />}
                      </p>
                      <p className="text-xs text-muted-foreground font-mono break-all">{d.email}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold leading-tight">
                        {d.quantity}
                        <span className="text-xs font-normal text-muted-foreground"> entr.</span>
                      </p>
                      <p className="text-sm font-semibold">{fmtMoney(d.value, g.currency)}</p>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <PedidoInfo d={d} />
                    <InfoRecupero d={d} volvio={volvieron.has(d.id)} />
                    {d.tickets.length > 0 && (
                      <p className="text-foreground">{ticketsSummary(d.tickets)}</p>
                    )}
                    {d.phone && <p className="font-mono">{formatPhoneDisplay(d.phone)}</p>}
                    <ComentarioVenta d={d} />
                    <AvisoRepetidos d={d} otros={repetidos.get(d.id)} moneda={monedaDeVenta(d)} />
                    <InfoDevolucion d={d} moneda={monedaDeVenta(d)} onAbrir={setDevolviendo} />
                    {statusFilter === "sent" && d.sentAt && (
                      <p>Enviada el {formatEventDate(d.sentAt.slice(0, 10))}</p>
                    )}
                  </div>
                  <div className="pt-1">
                    <DeliveryActions
                      d={d}
                      eventName={g.eventName}
                      onSent={handleMarkSent}
                      onPending={handleMarkPending}
                      onConfirm={handleConfirm}
                      onEdit={openEdit}
                      onDelete={handleDelete}
                      onVerComprobante={setVerComprobante}
                      cancelado={eventoCancelado(d.eventId)}
                      onDevolver={setDevolviendo}
                      onDeshacerDevolucion={handleDeshacerDevolucion}
                      comprobantes={comprobantes(d).length}
                      otraCuenta={pagoAOtraCuenta(d)}
                      onMover={moverUno}
                      onMail={(v) => setMailVentas([v])}
                      ticketera={eventoConTicketera(d.eventId)}
                      onQr={handleQr}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: tabla */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm min-w-[820px]">
                <thead>
                  <tr className="border-b border-border text-left">
                    {sel.activo && (
                      <Th>
                        <Casilla
                          checked={g.rows.every((d) => sel.tildada(d.id))}
                          indeterminada={g.rows.some((d) => sel.tildada(d.id))}
                          onChange={() => sel.grupo(g.rows.map((d) => d.id), !g.rows.every((d) => sel.tildada(d.id)))}
                          etiqueta={`Seleccionar todas las de ${g.eventName}`}
                        />
                      </Th>
                    )}
                    <Th>Cliente</Th>
                    <Th>Contacto</Th>
                    <Th>Entradas</Th>
                    <Th>Total</Th>
                    {statusFilter === "sent" && <Th>Enviada</Th>}
                    <Th>Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((d) => (
                    <tr key={d.id} data-venta-id={d.id} className={`border-b border-border/50 hover:bg-secondary/30 ${sel.tildada(d.id) ? "bg-celeste/10" : ""}`}>
                      {sel.activo && (
                        <Td>
                          <Casilla checked={sel.tildada(d.id)} onChange={() => sel.alternar(d.id)} etiqueta={`Seleccionar a ${d.firstName} ${d.lastName}`} />
                        </Td>
                      )}
                      <Td>
                        <p className="font-semibold flex items-center gap-2">
                          {d.firstName} {d.lastName}
                          {d.userId && <RegBadge />}
                        </p>
                        <div className="text-xs text-muted-foreground">
                          <PedidoInfo d={d} />
                          <InfoRecupero d={d} volvio={volvieron.has(d.id)} />
                        </div>
                        <ComentarioVenta d={d} />
                        <AvisoRepetidos d={d} otros={repetidos.get(d.id)} moneda={monedaDeVenta(d)} />
                    <InfoDevolucion d={d} moneda={monedaDeVenta(d)} onAbrir={setDevolviendo} />
                      </Td>
                      <Td>
                        <p className="text-xs font-mono">{d.email}</p>
                        {d.phone && (
                          <p className="text-xs text-muted-foreground font-mono">
                            {formatPhoneDisplay(d.phone)}
                          </p>
                        )}
                      </Td>
                      <Td className="font-semibold">
                        {d.quantity}
                        {d.tickets.length > 0 && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            {ticketsSummary(d.tickets)}
                          </span>
                        )}
                      </Td>
                      <Td className="font-semibold">{fmtMoney(d.value, g.currency)}</Td>
                      {statusFilter === "sent" && (
                        <Td className="text-xs text-muted-foreground">
                          {d.sentAt ? formatEventDate(d.sentAt.slice(0, 10)) : "—"}
                        </Td>
                      )}
                      <Td>
                        <DeliveryActions
                          d={d}
                          eventName={g.eventName}
                          onSent={handleMarkSent}
                          onPending={handleMarkPending}
                          onConfirm={handleConfirm}
                          onEdit={openEdit}
                          onDelete={handleDelete}
                          onVerComprobante={setVerComprobante}
                      cancelado={eventoCancelado(d.eventId)}
                      onDevolver={setDevolviendo}
                      onDeshacerDevolucion={handleDeshacerDevolucion}
                          comprobantes={comprobantes(d).length}
                          otraCuenta={pagoAOtraCuenta(d)}
                          onMover={moverUno}
                          onMail={(v) => setMailVentas([v])}
                      ticketera={eventoConTicketera(d.eventId)}
                      onQr={handleQr}
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}

      {pasteOpen && (
        <CargarVentasModal
          events={events}
          users={users}
          existing={deliveries}
          // Con el formulario abierto la cola se esconde pero sigue montada:
          // al volver están las ventas que faltaban.
          oculto={modalOpen}
          revisada={revisada}
          onClose={() => {
            setPasteOpen(false);
            setRevisada(null);
          }}
          onSaved={async () => {
            setStatusFilter("pending");
            await reload();
          }}
          onRevisar={(index, data) => {
            setRevisandoIndex(index);
            setEditing(null);
            setPrefill(data);
            setModalOpen(true);
          }}
        />
      )}

      {modalOpen && (
        <DeliveryFormModal
          events={events}
          users={users}
          existing={deliveries}
          editing={editing}
          prefill={prefill}
          onClose={() => {
            setModalOpen(false);
            setPrefill(null);
            setRevisandoIndex(null);
          }}
          onSaved={(saved) => {
            setModalOpen(false);
            setPrefill(null);
            // Venía de la cola de "Cargar ventas": que la marque como cargada.
            if (revisandoIndex !== null) {
              setRevisada({ index: revisandoIndex, id: saved?.id, receiptPath: saved?.receiptPath });
              setRevisandoIndex(null);
            }
            // Un cliente nuevo nace "pendiente": mostramos esa lista para que se vea.
            if (!editing) setStatusFilter("pending");
            reload();
          }}
        />
      )}

      <BarraSeleccion
        s={sel}
        total={groups.reduce((a, g) => a + g.rows.length, 0)}
        nombre={["venta", "ventas"]}
        onBorrar={() => void borrarSeleccion()}
        borrando={borrandoLote}
        acciones={
          statusFilter === "por_confirmar" ? (
            <button
              type="button"
              onClick={() => void moverSeleccion("por_confirmar", "no_enviada")}
              disabled={sel.elegidas.length === 0 || moviendo}
              title="Nunca mandaron el WhatsApp ni el comprobante: pasan a Carritos abandonados para mandarles el mail"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-40"
            >
              <ShoppingCart className="h-4 w-4" /> {moviendo ? "Moviendo…" : "A carritos abandonados"}
            </button>
          ) : statusFilter === "pending" ? (
            <button
              type="button"
              onClick={() => void moverSeleccion("pending", "por_confirmar")}
              disabled={sel.elegidas.length === 0 || moviendo}
              title="No pagaron: vuelven a Por confirmar"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-40"
            >
              <Undo2 className="h-4 w-4" /> {moviendo ? "Moviendo…" : "A Por confirmar"}
            </button>
          ) : statusFilter === "no_enviada" ? (
            <>
              <button
                type="button"
                onClick={() => void moverSeleccion("no_enviada", "por_confirmar")}
                disabled={sel.elegidas.length === 0 || moviendo}
                title="Devolver a Por confirmar"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-40"
              >
                <Undo2 className="h-4 w-4" /> <span className="hidden sm:inline">Por confirmar</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setMailVentas(deliveries.filter((d) => sel.elegidas.includes(d.id) && d.status === "no_enviada"))
                }
                disabled={sel.elegidas.length === 0}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-celeste px-4 text-sm font-semibold text-accent-foreground disabled:opacity-40"
              >
                <Mail className="h-4 w-4" /> Mandar mail
              </button>
            </>
          ) : null
        }
      />

      {mailVentas && (
        <MailRecuperoModal
          ventas={mailVentas}
          eventos={events}
          yaVolvieron={volvieron}
          onClose={() => setMailVentas(null)}
          onEnviado={async () => {
            await reload();
          }}
        />
      )}

      <ConfirmarRepetidoDialog pregunta={pregunta} onResponder={responderRepetido} />

      {devolviendo && (
        <DevolucionModal
          venta={devolviendo}
          eventName={events.find((e) => e.id === devolviendo.eventId)?.name ?? "Evento eliminado"}
          moneda={monedaDeVenta(devolviendo)}
          onClose={() => setDevolviendo(null)}
          onHecho={reload}
        />
      )}

      {verComprobante && (() => {
        // La venta al día (después de agregar o quitar, `verComprobante` es la vieja).
        const venta = deliveries.find((x) => x.id === verComprobante.id) ?? verComprobante;
        return (
          <ComprobantesVentaModal
            venta={venta}
            comprobantes={comprobantes(venta)}
            conTabla={mapaComprobantes !== null}
            cuentas={cuentas}
            cuentaEvento={cuentaDelEvento(venta)}
            eventName={events.find((e) => e.id === venta.eventId)?.name ?? "Evento eliminado"}
            yaCargado={yaCargado}
            onCambio={reload}
            onClose={() => {
              setVerComprobante(null);
              volverAVenta(venta.id);
            }}
            onConfirmarPago={
              esSinConfirmar(venta.status) && !eventoCancelado(venta.eventId)
                ? () => {
                    setVerComprobante(null);
                    volverAVenta(venta.id);
                    void handleConfirm(venta);
                  }
                : undefined
            }
          />
        );
      })()}
    </div>
  );
};

type GrupoCarrito = "sin_mail" | "con_mail" | "volvieron";
const GRUPOS_CARRITO: { id: GrupoCarrito; label: string }[] = [
  { id: "sin_mail", label: "Sin mail todavía" },
  { id: "con_mail", label: "Ya les mandamos" },
  { id: "volvieron", label: "Volvieron a pedir" },
];

const DeliveryFormModal = ({
  events,
  users,
  existing,
  editing,
  prefill,
  onClose,
  onSaved,
}: {
  events: AdminEvent[];
  users: User[];
  existing: TicketDelivery[];
  editing: TicketDelivery | null;
  prefill?: DeliveryPrefill | null;
  onClose: () => void;
  /** Con qué id y qué comprobante quedó guardada (la cola de ventas lo necesita). */
  onSaved: (saved?: { id?: string; receiptPath?: string | null }) => void;
}) => {
  const confirm = useConfirm();

  /*
   * Comprobante (v39). El que viene de la cola (`prefill.receipt`) es de la
   * cola: si este formulario se cancela, no se borra acá. Lo que se sube ACÁ
   * y no se guarda sí se borra al cerrar, para no dejar archivos sueltos.
   */
  const comprobanteInicial: ComprobanteValor | null =
    prefill?.receipt ??
    (editing?.receiptPath
      ? { path: editing.receiptPath, hash: editing.receiptHash, tipo: editing.receiptPath }
      : null);
  const [comprobante, setComprobanteState] = useState<ComprobanteValor | null>(comprobanteInicial);
  const subidosAca = useRef<string[]>([]);
  const [verGuardado, setVerGuardado] = useState(false);

  const setComprobante = (valor: ComprobanteValor | null) => {
    const previo = comprobante;
    // Lo que se subió en este formulario y se reemplaza no lo usa nadie.
    if (previo && previo.path !== valor?.path && subidosAca.current.includes(previo.path)) {
      void removeComprobante(previo.path);
    }
    if (valor && valor.path !== comprobanteInicial?.path) subidosAca.current.push(valor.path);
    setComprobanteState(valor);
  };

  const cerrar = () => {
    for (const p of subidosAca.current) void removeComprobante(p);
    onClose();
  };
  // "registered": elegís un usuario ya registrado y sólo cargás las entradas.
  // "manual": tipeás nombre/mail/teléfono. Al editar siempre usamos manual, y
  // al venir de un mensaje pegado también: los datos ya están, hay que verlos.
  const [mode, setMode] = useState<"registered" | "manual">(
    !editing && !prefill && users.length > 0 ? "registered" : "manual"
  );
  const [form, setForm] = useState({
    eventId: prefill?.eventId || editing?.eventId || events[0]?.id || "",
    userId: prefill?.userId || editing?.userId || "",
    fullName:
      prefill?.fullName ??
      (editing ? `${editing.firstName} ${editing.lastName ?? ""}`.trim() : ""),
    // País sólo para el widget de teléfono (formato/bandera), no es ubicación del cliente.
    phoneCountry: prefill?.phoneCountry || editing?.country || DEFAULT_COUNTRY_CODE,
    phone:
      prefill?.phone ??
      (editing?.phone ? formatPhoneDisplay(editing.phone).replace(/^\+\d+\s*/, "") : ""),
    email: prefill?.email ?? editing?.email ?? "",
    quantity: prefill?.quantity ?? String(editing?.quantity ?? 1),
    value: prefill?.value ?? (editing ? String(editing.value) : ""),
    notes: prefill?.notes ?? editing?.notes ?? "",
  });
  const [saving, setSaving] = useState(false);

  // Desglose por tipo de entrada (v18): cantidad por ticketTypeId.
  const [lines, setLines] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const line of prefill?.lines ?? editing?.tickets ?? []) {
      initial[line.ticketTypeId] = line.quantity;
    }
    return initial;
  });

  /**
   * Promo aplicada en cada tipo de entrada (v24), por ticketTypeId. "" = sin
   * promo. Es de donde sale el cupo vendido de la promo: una venta cargada
   * sin esto no lo descuenta.
   */
  const [linePromos, setLinePromos] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const line of prefill?.lines ?? editing?.tickets ?? []) {
      if (line.promoId) initial[line.ticketTypeId] = line.promoId;
    }
    return initial;
  });

  const set = (field: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const selectedUser = users.find((u) => u.id === form.userId) ?? null;
  const selectedEvent = events.find((ev) => ev.id === form.eventId) ?? null;

  /**
   * Promos que se pueden elegir para un tipo: TODAS las del evento sobre ese
   * tipo, vigentes o no —la venta a veces se carga después de que la promo
   * venció—, más la que la entrega ya tenía aunque el evento la haya sacado
   * (mismo rescate que los tipos huérfanos de abajo).
   */
  const promosDelTipo = (ticketTypeId: string) => {
    const delEvento = (selectedEvent?.promos ?? []).filter((p) => p.ticketTypeId === ticketTypeId);
    const vieja = editing?.tickets.find((l) => l.ticketTypeId === ticketTypeId);
    const opciones = delEvento.map((p) => ({ promoId: p.promoId, name: p.name }));
    if (vieja?.promoId && !opciones.some((o) => o.promoId === vieja.promoId)) {
      opciones.push({ promoId: vieja.promoId, name: vieja.promoName ?? "Promo anterior" });
    }
    return opciones;
  };

  /**
   * Cuánto descuenta la promo elegida sobre una línea, para proponer el total.
   * Se calcula SIN ventana ni cupo: si el staff dice que se vendió con la
   * promo, se vendió con la promo, aunque la carga llegue tarde.
   */
  const descuentoLinea = (ticketTypeId: string, precio: number, cantidad: number, promoId?: string) => {
    if (!promoId) return 0;
    const promo = (selectedEvent?.promos ?? []).find(
      (p) => p.ticketTypeId === ticketTypeId && p.promoId === promoId
    );
    if (!promo) return 0;
    const sinLimites = { ...promo, active: true, startsAt: undefined, endsAt: undefined, remaining: undefined };
    return descuentoDe(sinLimites, precio, cantidad)?.monto ?? 0;
  };

  /**
   * Tipos que se pueden cargar: los del evento, más los que esta entrega ya
   * tiene aunque el evento haya dejado de venderlos. Sin ese rescate, al
   * guardar se borraría un desglose viejo que nadie pidió borrar.
   */
  const typeRows = useMemo(() => {
    const fromEvent = selectedEvent?.tickets ?? [];
    const known = new Set(fromEvent.map((t) => t.ticketTypeId));
    const orphans = (editing?.tickets ?? [])
      .filter((line) => !known.has(line.ticketTypeId))
      .map((line) => ({
        ticketTypeId: line.ticketTypeId,
        name: line.name,
        price: line.unitPrice,
        active: false,
        sortOrder: 999,
      }));
    return sortEventTickets([...fromEvent, ...orphans]);
  }, [selectedEvent, editing]);

  /**
   * Al tocar el desglose (cantidades o promo), la cantidad y el total se
   * recalculan solos, con el descuento de la promo elegida.
   */
  const recalcular = (nextLines: Record<string, number>, nextPromos: Record<string, string>) => {
    let qty = 0;
    let sum = 0;
    for (const row of typeRows) {
      const q = nextLines[row.ticketTypeId] ?? 0;
      qty += q;
      sum += q * row.price - descuentoLinea(row.ticketTypeId, row.price, q, nextPromos[row.ticketTypeId]);
    }
    // El total queda editable: puede cobrarse distinto (redondeo, cortesía).
    if (qty > 0) setForm((p) => ({ ...p, quantity: String(qty), value: String(sum) }));
  };

  const setLine = (ticketTypeId: string, quantity: number) => {
    const next = { ...lines, [ticketTypeId]: Math.max(0, quantity) };
    setLines(next);
    recalcular(next, linePromos);
  };

  const setLinePromo = (ticketTypeId: string, promoId: string) => {
    const next = { ...linePromos, [ticketTypeId]: promoId };
    setLinePromos(next);
    recalcular(lines, next);
  };

  const ticketLines: DeliveryTicketLine[] = typeRows
    .map((row) => ({
      ticketTypeId: row.ticketTypeId,
      name: row.name,
      quantity: lines[row.ticketTypeId] ?? 0,
      unitPrice: row.price,
      promoId: linePromos[row.ticketTypeId] || undefined,
    }))
    .filter((line) => line.quantity > 0);

  const linesQuantity = ticketLines.reduce((acc, line) => acc + line.quantity, 0);

  const switchMode = (m: "registered" | "manual") => {
    setMode(m);
    setForm((p) => ({ ...p, userId: "" })); // limpiar vínculo al cambiar de modo
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.eventId) return toast.error("Elegí el evento");

    const quantity = parseInt(form.quantity, 10);
    if (!Number.isFinite(quantity) || quantity < 1) return toast.error("La cantidad debe ser 1 o más");
    if (!form.value.trim()) return toast.error("Indicá el total de la compra");
    const value = parseFloat(form.value);
    if (!Number.isFinite(value) || value < 0) return toast.error("El total no es válido");

    let input: DeliveryInput;

    if (mode === "registered" && !editing) {
      // Cliente registrado: tomamos nombre/mail/teléfono del perfil.
      const u = users.find((x) => x.id === form.userId);
      if (!u) return toast.error("Elegí el cliente registrado");
      input = {
        eventId: form.eventId,
        userId: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone ?? null,
        email: u.email,
        quantity,
        value,
        notes: form.notes.trim() || null,
      };
    } else {
      // Manual (o edición): nombre completo, email y teléfono.
      const fullName = form.fullName.trim();
      if (!fullName) return toast.error("Indicá el nombre completo");

      const email = form.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast.error("Email inválido");

      if (!form.phone.trim()) return toast.error("Indicá el teléfono");
      const phoneE164 = normalizePhone(form.phone, form.phoneCountry as CountryCode);
      if (!phoneE164) return toast.error("Teléfono inválido");

      // Guardamos el nombre partido en nombre / resto para mantener el formato.
      const parts = fullName.split(/\s+/);
      const firstName = parts[0];
      const lastName = parts.slice(1).join(" ");

      input = {
        eventId: form.eventId,
        userId: form.userId || null, // preserva el vínculo si se editaba una registrada
        firstName,
        lastName,
        phone: phoneE164,
        email,
        quantity,
        value,
        notes: form.notes.trim() || null,
      };
    }

    // Duplicados (v39, ver duplicadosVenta.ts): sólo se frena lo que parece la
    // MISMA compra. Que la persona ya haya comprado para el evento es normal
    // —vuelve a comprar a la semana— y antes este aviso saltaba justo ahí.
    const fuertes = revisarDuplicados(
      {
        eventId: input.eventId,
        email: input.email,
        phone: input.phone,
        quantity: input.quantity,
        value: input.value,
        receiptHash: comprobante?.hash,
      },
      existing.filter((x) => x.id !== editing?.id),
      { nombreEvento: (id) => events.find((ev) => ev.id === id)?.name ?? "otro evento" }
    ).filter((a) => a.nivel === "fuerte");
    // Al editar sólo importa si se cambió el comprobante por uno ya usado.
    const aRevisar = editing
      ? fuertes.filter(() => comprobante?.path !== editing.receiptPath)
      : fuertes;
    if (aRevisar.length > 0) {
      const ok = await confirm({
        title: "Puede estar repetida",
        description: `${aRevisar.map((a) => a.texto).join(" ")} ¿La cargás igual?`,
        confirmText: "Cargar igual",
      });
      if (!ok) return;
    }

    // Comprobante: se manda sólo si cambió, así sin la migración v39 el resto
    // de la venta se sigue guardando.
    if ((comprobante?.path ?? null) !== (editing?.receiptPath ?? null)) {
      input.receiptPath = comprobante?.path ?? null;
      input.receiptHash = comprobante?.hash ?? null;
    }

    // Aviso y no bloqueo, mismo criterio que el duplicado y que v14: sin
    // desglose no se puede saber después qué tipo de entrada compró.
    if (typeRows.length > 0 && ticketLines.length === 0) {
      const ok = await confirm({
        title: "Sin tipo de entrada",
        description:
          "No cargaste el desglose, así que después no vas a poder saber qué entrada compró esta persona. ¿Guardar igual?",
        confirmText: "Guardar igual",
      });
      if (!ok) return;
    }

    setSaving(true);

    let deliveryId = editing?.id;
    if (editing) {
      const result = await updateDelivery(editing.id, input);
      if (!result.ok) {
        setSaving(false);
        return toast.error(result.error ?? "No se pudo guardar");
      }
    } else {
      const result = await createDelivery(input);
      if (!result.ok) {
        setSaving(false);
        return toast.error(result.error ?? "No se pudo guardar");
      }
      deliveryId = result.id;
    }

    // La venta ya quedó con su comprobante: lo subido acá ya no es huérfano, y
    // si se reemplazó uno guardado, el viejo no lo usa nadie más.
    subidosAca.current = [];
    if (editing?.receiptPath && input.receiptPath !== undefined && input.receiptPath !== editing.receiptPath) {
      void removeComprobante(editing.receiptPath);
    }
    const saved = { id: deliveryId, receiptPath: comprobante?.path ?? null };

    // El desglose vive en su propia tabla, así que se guarda recién con el id.
    if (deliveryId) {
      const result = await saveDeliveryTickets(deliveryId, ticketLines);
      if (!result.ok) {
        // La entrega ya se guardó: hay que decirlo, no tragarse el error.
        setSaving(false);
        toast.error(`Se guardó la entrega, pero no el desglose: ${result.error}`);
        onSaved(saved);
        return;
      }
    }

    setSaving(false);
    toast.success(editing ? "Cliente actualizado" : "Cliente agregado");
    onSaved(saved);
  };

  const total = (() => {
    const v = parseFloat(form.value || "0");
    return Number.isFinite(v) ? v : 0;
  })();

  const showManualFields = mode === "manual" || !!editing;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl bg-background border border-border h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 md:p-6 border-b border-border sticky top-0 bg-background z-10">
          <h2 className="title-sport text-xl md:text-2xl font-black tracking-wide">
            {editing ? "EDITAR CLIENTE" : "NUEVO CLIENTE"}
          </h2>
          <button onClick={cerrar} className="-mr-2 flex h-11 w-11 items-center justify-center hover:bg-muted" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 md:p-6 space-y-4">
          {/* Toggle registrado/manual — sólo al agregar (no al editar) */}
          {!editing && (
            <div className="inline-flex w-full rounded-lg border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => switchMode("registered")}
                className={`flex-1 px-3 py-2.5 text-xs font-bold tracking-wider uppercase transition-colors ${
                  mode === "registered"
                    ? "bg-foreground text-background"
                    : "bg-background text-muted-foreground hover:bg-secondary"
                }`}
              >
                Cliente registrado
              </button>
              <button
                type="button"
                onClick={() => switchMode("manual")}
                className={`flex-1 px-3 py-2.5 text-xs font-bold tracking-wider uppercase transition-colors ${
                  mode === "manual"
                    ? "bg-foreground text-background"
                    : "bg-background text-muted-foreground hover:bg-secondary"
                }`}
              >
                Carga manual
              </button>
            </div>
          )}

          <div>
            <FormField label="Evento">
              <select
                value={form.eventId}
                onChange={(e) => set("eventId", e.target.value)}
                required
                className="input-techno"
              >
                {events.length === 0 && <option value="">No hay eventos creados</option>}
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} · {formatEventDate(ev.date)}
                  </option>
                ))}
              </select>
            </FormField>
            {selectedEvent?.location && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {selectedEvent.location}
              </p>
            )}
          </div>

          {/* Modo REGISTRADO: elegir usuario + resumen (solo lectura) */}
          {!showManualFields && (
            <>
              <div>
                <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
                  Cliente registrado
                </span>
                <UserSearchSelect
                  users={users}
                  value={form.userId}
                  onChange={(id) => set("userId", id)}
                  placeholder="Buscá el cliente por nombre, email o documento..."
                />
              </div>

              {users.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No hay usuarios registrados todavía. Usá “Carga manual”.
                </p>
              )}

              {/* El buscador ya muestra nombre y email del elegido; acá va el resto. */}
              {selectedUser && (
                <p className="text-[11px] text-muted-foreground">
                  {selectedUser.phone
                    ? `Tel. ${formatPhoneDisplay(selectedUser.phone)} · `
                    : ""}
                  Nombre, email y teléfono se toman de su perfil.
                </p>
              )}
            </>
          )}

          {/* Modo MANUAL (o edición): nombre completo, email y teléfono */}
          {showManualFields && (
            <>
              <FormField label="Nombre completo">
                <input
                  value={form.fullName}
                  onChange={(e) => set("fullName", e.target.value)}
                  required
                  className="input-techno"
                  placeholder="Juan Pérez"
                />
              </FormField>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label="Email">
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                    required
                    className="input-techno"
                    placeholder="cliente@email.com"
                  />
                </FormField>
                <div>
                  <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
                    Teléfono
                  </span>
                  <PhoneInput
                    country={form.phoneCountry}
                    value={form.phone}
                    onCountryChange={(c) => set("phoneCountry", c)}
                    onChange={(v) => set("phone", v)}
                    required
                  />
                </div>
              </div>
            </>
          )}

          {/* Desglose por tipo de entrada (v18) */}
          {typeRows.length > 0 ? (
            <div>
              <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
                Tipo de entrada
              </span>
              <div className="border border-border divide-y divide-border">
                {typeRows.map((row) => {
                  const opcionesPromo = promosDelTipo(row.ticketTypeId);
                  return (
                    <div key={row.ticketTypeId} className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">
                            {row.name}
                            {!row.active && (
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                (ya no se vende)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {fmtMoney(row.price, selectedEvent?.currency)} c/u
                          </p>
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={lines[row.ticketTypeId] ?? 0}
                          onChange={(e) => setLine(row.ticketTypeId, parseInt(e.target.value, 10) || 0)}
                          className="input-techno w-20 text-center py-1.5"
                          aria-label={`Cantidad de ${row.name}`}
                        />
                      </div>
                      {/* Sólo si el tipo tiene promos y hay entradas cargadas:
                          si no, es un desplegable que no se puede usar. */}
                      {opcionesPromo.length > 0 && (lines[row.ticketTypeId] ?? 0) > 0 && (
                        <select
                          value={linePromos[row.ticketTypeId] ?? ""}
                          onChange={(e) => setLinePromo(row.ticketTypeId, e.target.value)}
                          className="input-techno mt-2 py-1.5 text-sm"
                          aria-label={`Promo aplicada en ${row.name}`}
                        >
                          <option value="">Sin promo</option>
                          {opcionesPromo.map((o) => (
                            <option key={o.promoId} value={o.promoId}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Al cargar el desglose, la cantidad y el total se calculan solos (y se pueden
                cambiar a mano).
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {form.eventId
                ? "Este evento no tiene tipos de entrada cargados, así que no hay desglose para elegir."
                : "Elegí el evento para cargar el tipo de entrada."}
            </p>
          )}

          {/* Datos de las entradas (siempre) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Cantidad de entradas">
              <input
                type="number"
                min={1}
                value={form.quantity}
                onChange={(e) => set("quantity", e.target.value)}
                required
                className="input-techno"
              />
            </FormField>
            <FormField label={`Total de la compra (${simbolo(selectedEvent?.currency ?? "UYU")})`}>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.value}
                onChange={(e) => set("value", e.target.value)}
                required
                className="input-techno"
                placeholder="0"
              />
            </FormField>
          </div>

          <p className="text-xs text-muted-foreground">
            Total registrado:{" "}
            <b className="text-foreground">{fmtMoney(total, selectedEvent?.currency)}</b>
          </p>

          {/* El desglose y la cantidad pueden diferir a propósito, pero conviene verlo. */}
          {linesQuantity > 0 && linesQuantity !== parseInt(form.quantity, 10) && (
            <p className="flex items-start gap-2 text-xs text-charrua">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              El desglose suma {linesQuantity} entrada/s y la cantidad dice {form.quantity || 0}.
            </p>
          )}

          <FormField label="Notas (opcional)">
            <textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={2}
              className="input-techno resize-none"
              placeholder="Comentarios internos..."
            />
          </FormField>

          <CampoComprobante
            valor={comprobante}
            onChange={setComprobante}
            onVer={() => setVerGuardado(true)}
          />

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <button type="button" onClick={cerrar} className="btn-techno-outline flex-1">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-celeste flex-1 disabled:opacity-60">
              {saving ? "Guardando..." : editing ? "Guardar cambios" : "Agregar cliente"}
            </button>
          </div>
        </form>
      </div>
      {verGuardado && comprobante && (
        <VerComprobanteModal
          path={comprobante.path}
          titulo={form.fullName}
          onClose={() => setVerGuardado(false)}
        />
      )}
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════════════
// CUMPLEAÑOS — promo de cumple: quién la reclamó y a quién ya se le dio el regalo
// ════════════════════════════════════════════════════════════════════════════

const MONTHS_CUMPLE = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** Día y mes del cumple, sin año ("14 de marzo"). */
const birthdayLabel = (iso: string) => {
  const [, m, d] = (iso ?? "").split("-").map(Number);
  return m && d ? `${d} de ${MONTHS_CUMPLE[m - 1]}` : "—";
};

/**
 * Días hasta el próximo cumple (0 = hoy). Cuenta en días calendario, no en
 * horas, para que "hoy" no dé -1 según la hora en la que se mire el panel.
 */
const daysToNextBirthday = (iso: string) => {
  const [, m, d] = (iso ?? "").split("-").map(Number);
  if (!m || !d) return Infinity;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(today.getFullYear(), m - 1, d);
  if (next < today) next = new Date(today.getFullYear() + 1, m - 1, d);
  return Math.round((next.getTime() - today.getTime()) / 86400000);
};

/** Documento formateado sólo si sabemos el formato (cédula uruguaya). */
const fmtDoc = (doc: string, country?: string) =>
  country === "UY" ? formatUruguayCedula(doc) : doc;

const birthdayMatches = (b: BirthdaySignup, term: string) => {
  if (!term) return true;
  const hay = `${b.firstName} ${b.lastName} ${b.email ?? ""} ${b.documentId} ${b.phone ?? ""}`.toLowerCase();
  return hay.includes(term);
};

/** Cuenta regresiva al cumple, para ver de un vistazo a quién hay que atender. */
const BirthdayCountdown = ({ birthDate }: { birthDate: string }) => {
  const days = daysToNextBirthday(birthDate);
  if (!Number.isFinite(days)) return null;
  const soon = days <= 7;
  return (
    <span
      className={`inline-flex items-center text-[10px] font-bold uppercase tracking-wider rounded-full px-1.5 py-0.5 whitespace-nowrap border ${
        soon
          ? "text-celeste-deep bg-celeste/10 border-celeste/30"
          : "text-muted-foreground bg-secondary border-border"
      }`}
    >
      {days === 0 ? "¡Hoy!" : days === 1 ? "Mañana" : `En ${days} días`}
    </span>
  );
};

// Botonera de un cumpleañero. Compartida por tarjetas (mobile) y tabla (desktop).
const BirthdayActions = ({
  b,
  onGift,
  onUngift,
  onPhoto,
  onEdit,
  onDelete,
  onApprove,
  onReject,
  onMessage,
}: {
  b: BirthdaySignup;
  onGift: (b: BirthdaySignup) => void;
  onUngift: (b: BirthdaySignup) => void;
  onPhoto: (b: BirthdaySignup) => void;
  onEdit: (b: BirthdaySignup) => void;
  onDelete: (b: BirthdaySignup) => void;
  onApprove: (b: BirthdaySignup) => void;
  onReject: (b: BirthdaySignup) => void;
  onMessage: (b: BirthdaySignup) => void;
}) => (
  <div className="flex items-center gap-1">
    {/* Ya aprobado: se le puede volver a escribir. El mensaje sale solo al
        aprobar, pero puede no haberse mandado ahí (sin teléfono en ese momento,
        o el encargado cerró el modal), y también sirve para reenviarlo. */}
    {b.status === "aprobado" && (
      <button
        onClick={() => onMessage(b)}
        disabled={!b.phone}
        className="p-2 transition-colors hover:bg-green-600 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-current"
        title={b.phone ? "Escribirle por WhatsApp" : "Sin teléfono cargado"}
        aria-label={b.phone ? "Escribirle por WhatsApp" : "Sin teléfono cargado"}
      >
        <WhatsAppIcon className="w-4 h-4" />
      </button>
    )}
    {/* Solicitud del cliente: primero se aprueba o se rechaza. Hasta entonces no
        tiene sentido ofrecer el regalo, porque no está verificada. */}
    {b.status === "pendiente" ? (
      <>
        <button
          onClick={() => onApprove(b)}
          className="p-2 hover:bg-green-600 hover:text-white transition-colors"
          title="Aprobar la solicitud"
          aria-label="Aprobar la solicitud"
        >
          <CheckCircle2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => onReject(b)}
          className="p-2 hover:bg-destructive hover:text-destructive-foreground transition-colors"
          title="Rechazar la solicitud"
          aria-label="Rechazar la solicitud"
        >
          <X className="w-4 h-4" />
        </button>
      </>
    ) : b.giftGiven ? (
      <button
        onClick={() => onUngift(b)}
        className="p-2 hover:bg-secondary transition-colors"
        title="Marcar regalo como NO entregado"
        aria-label="Marcar regalo como no entregado"
      >
        <Undo2 className="w-4 h-4" />
      </button>
    ) : (
      <button
        onClick={() => onGift(b)}
        className="p-2 hover:bg-green-600 hover:text-white transition-colors"
        title="Marcar regalo como entregado"
        aria-label="Marcar regalo como entregado"
      >
        <Gift className="w-4 h-4" />
      </button>
    )}
    <button
      onClick={() => onPhoto(b)}
      disabled={!b.idPhotoPath}
      className="p-2 hover:bg-secondary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      title={b.idPhotoPath ? "Ver foto del documento" : "Sin foto cargada"}
      aria-label="Ver foto del documento"
    >
      <Eye className="w-4 h-4" />
    </button>
    {b.email && (
      <a
        href={`mailto:${b.email}?subject=${encodeURIComponent("Tu promo de cumpleaños · ODÍSEA")}`}
        className="p-2 hover:bg-secondary transition-colors"
        title="Escribir email"
        aria-label="Escribir email"
      >
        <Mail className="w-4 h-4" />
      </a>
    )}
    <button
      onClick={() => onEdit(b)}
      className="p-2 hover:bg-secondary transition-colors"
      title="Editar"
      aria-label="Editar"
    >
      <Pencil className="w-4 h-4" />
    </button>
    <button
      onClick={() => onDelete(b)}
      className="p-2 hover:bg-destructive hover:text-destructive-foreground transition-colors"
      title="Eliminar"
      aria-label="Eliminar"
    >
      <Trash2 className="w-4 h-4" />
    </button>
  </div>
);

const BirthdaysAdmin = () => {
  const { events, users, currentUser } = useAuth();
  const confirm = useConfirm();
  const [rows, setRows] = useState<BirthdaySignup[]>([]);
  const [loading, setLoading] = useState(true);
  // "requests" = solicitudes que cargó el propio cliente y falta revisar.
  // El encargado de cumpleaños arranca ahí, que es donde empieza su trabajo; el
  // admin y el operador entran donde entraban siempre (la lista de regalos por
  // entregar), para no cambiarles el flujo.
  const [giftFilter, setGiftFilter] = useState<"requests" | "pending" | "given">(
    currentUser?.role === "cumples" ? "requests" : "pending"
  );
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BirthdaySignup | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<BirthdaySignup | null>(null);
  // Ficha a la que se le está por mandar el mensaje de WhatsApp.
  const [messaging, setMessaging] = useState<BirthdaySignup | null>(null);
  const [borrandoLote, setBorrandoLote] = useState(false);

  const reload = async () => {
    const data = await fetchBirthdays();
    setRows(data);
    setLoading(false);
  };

  useEffect(() => {
    reload();
    const channel = supabase
      .channel("birthday-signups-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "birthday_signups" },
        () => reload()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const term = search.trim().toLowerCase();
  // Las solicitudes sin revisar no cuentan en las listas de regalo: mezclarlas
  // haría perder la diferencia entre lo verificado y lo que afirma un cliente.
  const verified = useMemo(() => rows.filter((b) => b.status === "aprobado"), [rows]);
  const requestsCount = rows.filter(
    (b) => b.status === "pendiente" && birthdayMatches(b, term)
  ).length;
  const pendingCount = verified.filter((b) => !b.giftGiven && birthdayMatches(b, term)).length;
  const givenCount = verified.filter((b) => b.giftGiven && birthdayMatches(b, term)).length;

  // Filtramos por pestaña + búsqueda y agrupamos por evento. Los que todavía no
  // tienen evento asignado van juntos en un grupo al final.
  const groups = useMemo(() => {
    const list =
      giftFilter === "requests"
        ? rows.filter((b) => b.status === "pendiente" && birthdayMatches(b, term))
        : rows.filter(
            (b) =>
              b.status === "aprobado" &&
              b.giftGiven === (giftFilter === "given") &&
              birthdayMatches(b, term)
          );
    const byEvent = new Map<string, BirthdaySignup[]>();
    for (const b of list) {
      const key = b.eventId ?? "";
      const arr = byEvent.get(key) ?? [];
      arr.push(b);
      byEvent.set(key, arr);
    }
    return Array.from(byEvent.entries())
      .map(([eventId, list]) => {
        const event = eventId ? events.find((e) => e.id === eventId) : null;
        return {
          eventId,
          eventName: eventId ? event?.name ?? "Evento eliminado" : "Sin evento asignado",
          eventDate: event?.date ?? "",
          eventLocation: event?.location ?? "",
          // Primero el cumple más cercano: es el orden en el que hay que atenderlos.
          rows: [...list].sort(
            (a, b) => daysToNextBirthday(a.birthDate) - daysToNextBirthday(b.birthDate)
          ),
        };
      })
      .sort((a, b) => {
        if (!a.eventId) return 1; // "Sin evento" siempre último
        if (!b.eventId) return -1;
        return a.eventDate.localeCompare(b.eventDate);
      });
  }, [rows, giftFilter, term, events]);

  // Borrar varios de una: sólo los que se están viendo (ver Seleccion.tsx).
  const sel = useSeleccion(useMemo(() => groups.flatMap((g) => g.rows.map((b) => b.id)), [groups]));
  const borrarSeleccion = async () => {
    const elegidos = rows.filter((b) => sel.elegidas.includes(b.id));
    const n = elegidos.length;
    const ok = await confirm({
      title: `Borrar ${n} cumpleañero${n === 1 ? "" : "s"}`,
      description: "Se borran con la foto de su documento. No se puede deshacer.",
      confirmText: `Borrar ${n}`,
      destructive: true,
    });
    if (!ok) return;
    setBorrandoLote(true);
    const r = await borrarCumples(elegidos);
    setBorrandoLote(false);
    await reload();
    sel.salir();
    if (r.error || r.borradas < r.pedidas) {
      toast.error(`Se borraron ${r.borradas} de ${r.pedidas}${r.error ? `: ${r.error}` : ""}`);
    } else toast.success(`Se borraron ${r.borradas} cumpleañero${r.borradas === 1 ? "" : "s"}`);
  };

  // Resumen general (sin importar pestaña ni búsqueda). Cuenta sólo lo
  // verificado, igual que las listas de regalo: si sumara las solicitudes sin
  // revisar, las tarjetas mostrarían gente que no aparece en ninguna lista.
  // Las que faltan revisar tienen su propio contador en la pestaña "A revisar".
  const summary = useMemo(
    () => ({
      total: verified.length,
      pending: verified.filter((b) => !b.giftGiven).length,
      given: verified.filter((b) => b.giftGiven).length,
      thisWeek: verified.filter((b) => daysToNextBirthday(b.birthDate) <= 7).length,
    }),
    [verified]
  );

  // CSV de la lista visible. Nunca incluye la foto del documento: sólo si está
  // cargada o no (el archivo es sensible y vive en el bucket privado).
  const exportCsv = () => {
    const flat = groups.flatMap((g) => g.rows.map((b) => ({ b, eventName: g.eventName })));
    if (flat.length === 0) {
      toast.error("No hay nada para exportar en esta lista");
      return;
    }
    const headers = [
      "Evento", "Nombre", "Apellido", "Documento", "Fecha de nacimiento", "Edad",
      "Cumple", "Email", "Teléfono", "País", "Ciudad/Depto", "Regalo",
      "Fecha del regalo", "Foto cargada", "Registrado", "Notas",
    ];
    const lines = flat.map(({ b, eventName }) =>
      [
        eventName, b.firstName, b.lastName, fmtDoc(b.documentId, b.country),
        b.birthDate, ageFromBirthDate(b.birthDate), birthdayLabel(b.birthDate),
        b.email ?? "", b.phone ? formatPhoneDisplay(b.phone) : "",
        b.country ?? "", b.state ?? "",
        b.giftGiven ? "Entregado" : "Pendiente",
        b.giftGivenAt ? b.giftGivenAt.slice(0, 10) : "",
        b.idPhotoPath ? "Sí" : "No",
        b.userId ? "Sí" : "No",
        b.notes ?? "",
      ]
    );
    descargarCsv(
      `odisea-cumpleanos-${giftFilter === "pending" ? "sin-regalo" : "con-regalo"}`,
      headers,
      lines
    );
  };

  const openNew = () => {
    setEditing(null);
    setModalOpen(true);
  };
  const openEdit = (b: BirthdaySignup) => {
    setEditing(b);
    setModalOpen(true);
  };

  const handleGift = async (b: BirthdaySignup) => {
    const result = await setGiftGiven(b.id, true);
    if (!result.ok) return toast.error(result.error ?? "No se pudo actualizar");
    await reload();
    toast.success("Regalo marcado como entregado");
  };
  const handleUngift = async (b: BirthdaySignup) => {
    const result = await setGiftGiven(b.id, false);
    if (!result.ok) return toast.error(result.error ?? "No se pudo actualizar");
    await reload();
    toast.success("Regalo devuelto a pendientes");
  };
  /**
   * Acepta una solicitud del cliente: pasa a la lista verificada y se abre el
   * mensaje de WhatsApp.
   *
   * El modal se abre **después** de que la aprobación quedó guardada, no antes:
   * si el update falla no tiene que aparecer un mensaje que le diga a la persona
   * que su beneficio está confirmado cuando en la base no lo está.
   */
  const handleApprove = async (b: BirthdaySignup) => {
    // El beneficio es para una fecha (v46): sin evento no hay noche en la que
    // darle el regalo. La base igual lo rechazaría.
    if (!b.eventId) {
      toast.error(`Asignale un evento a ${b.firstName} antes de aprobarla`);
      return;
    }
    // El teléfono ahora es obligatorio en los dos formularios, pero hay fichas
    // viejas cargadas sin él. Avisar ANTES y no después: enterarse de que no se
    // le puede escribir cuando el botón ya salió gris es enterarse tarde. Mismo
    // criterio que el documento repetido y el menor de edad (v14): avisa, no
    // bloquea.
    if (!b.phone) {
      const ok = await confirm({
        title: "Sin teléfono",
        description: `${b.firstName} ${b.lastName} no tiene teléfono cargado, así que no vas a poder avisarle por WhatsApp. Podés aprobar igual y agregarle el número editando la ficha.`,
        confirmText: "Aprobar igual",
      });
      if (!ok) return;
    }
    const result = await setBirthdayStatus(b.id, "aprobado");
    if (!result.ok) return toast.error(result.error ?? "No se pudo aprobar");
    await reload();
    toast.success(`${b.firstName} aprobado: ya está en la lista`);
    setMessaging(b);
  };

  /**
   * Rechaza la solicitud: la BORRA, junto con la foto del documento. Antes
   * quedaba como 'rechazado' para tener el registro, pero era un registro que
   * no se podía ver ni gestionar en ninguna lista (y que igual sumaba en los
   * totales de arriba), además de guardar una cédula sin motivo. La persona
   * puede volver a enviar la solicitud corregida.
   */
  const handleReject = async (b: BirthdaySignup) => {
    const ok = await confirm({
      title: "Rechazar solicitud",
      description: `¿Rechazar la solicitud de ${b.firstName} ${b.lastName}? Se borra de la base junto con la foto de su documento. Puede volver a enviarla corregida.`,
      confirmText: "Rechazar",
      destructive: true,
    });
    if (!ok) return;
    const result = await deleteBirthday(b);
    if (!result.ok) return toast.error(result.error ?? "No se pudo rechazar");
    await reload();
    toast.success("Solicitud rechazada");
  };

  const handleDelete = async (b: BirthdaySignup) => {
    const ok = await confirm({
      title: "Eliminar cumpleañero",
      description: `¿Eliminar a ${b.firstName} ${b.lastName} de la lista? Se borra también la foto de su documento. Esta acción no se puede deshacer.`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const result = await deleteBirthday(b);
    if (!result.ok) return toast.error(result.error ?? "No se pudo eliminar");
    await reload();
    toast.success("Cumpleañero eliminado");
  };

  if (loading)
    return <div className="py-12 text-center text-muted-foreground text-sm">Cargando cumpleaños...</div>;

  const faltanEvento = sinEvento(rows);
  const pasados = deEventosPasados(rows, events);

  /**
   * Borra los cumpleañeros de eventos que ya pasaron, con la foto de su cédula
   * (v46). Uno por uno con `deleteBirthday`, que borra la fila Y el archivo:
   * desde la base no se pueden borrar los archivos del bucket.
   */
  const borrarPasados = async () => {
    const ok = await confirm({
      title: "Borrar los de eventos pasados",
      description: `Se borran ${pasados.length} cumpleañero(s) de eventos que ya pasaron, con la foto de su documento. No se puede deshacer.`,
      confirmText: `Borrar ${pasados.length}`,
      destructive: true,
    });
    if (!ok) return;
    let fallas = 0;
    for (const b of pasados) {
      const r = await deleteBirthday(b);
      if (!r.ok) fallas++;
    }
    await reload();
    if (fallas) toast.error(`Se borraron ${pasados.length - fallas}; ${fallas} no se pudieron borrar`);
    else toast.success(`Se borraron ${pasados.length} cumpleañero(s) de eventos pasados`);
  };

  return (
    <div className="space-y-5">
      {(faltanEvento.length > 0 || pasados.length > 0) && (
        <div className="space-y-2">
          {faltanEvento.length > 0 && (
            <div role="alert" className="rounded-lg border border-charrua/40 bg-charrua/10 p-3 text-sm">
              <p className="font-semibold text-charrua">
                {faltanEvento.length} cumpleañero(s) sin evento
              </p>
              <p className="mt-0.5 text-muted-foreground">
                El beneficio es para una fecha: asignales el evento con el selector que tienen debajo del
                nombre. Desde ahora no se puede reclamar ni cargar sin evento.
              </p>
            </div>
          )}
          {pasados.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm">
              <p className="text-muted-foreground">
                <b className="text-foreground">{pasados.length}</b> cumpleañero(s) de eventos que ya pasaron.
              </p>
              <button
                type="button"
                onClick={() => void borrarPasados()}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-charrua/50 px-3 text-xs font-semibold text-charrua transition-colors hover:bg-charrua hover:text-white"
              >
                <Trash2 className="h-4 w-4" /> Borrar los de eventos pasados
              </button>
            </div>
          )}
        </div>
      )}

      {/* Resumen general */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat icon={<Cake className="w-4 h-4" />} label="Cargados" value={String(summary.total)} />
        <MiniStat icon={<Gift className="w-4 h-4" />} label="Sin regalo" value={String(summary.pending)} />
        <MiniStat icon={<CheckCircle2 className="w-4 h-4" />} label="Con regalo" value={String(summary.given)} />
        <MiniStat icon={<Calendar className="w-4 h-4" />} label="Cumplen esta semana" value={String(summary.thisWeek)} />
      </div>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="inline-flex rounded-lg border border-border overflow-hidden self-start">
          <button
            onClick={() => setGiftFilter("requests")}
            className={`px-4 py-2 text-xs font-bold tracking-wider uppercase transition-colors ${
              giftFilter === "requests"
                ? "bg-foreground text-background"
                : requestsCount > 0
                  ? "bg-background text-charrua hover:bg-secondary"
                  : "bg-background text-muted-foreground hover:bg-secondary"
            }`}
          >
            A revisar ({requestsCount})
          </button>
          <button
            onClick={() => setGiftFilter("pending")}
            className={`px-4 py-2 text-xs font-bold tracking-wider uppercase transition-colors ${
              giftFilter === "pending"
                ? "bg-foreground text-background"
                : "bg-background text-muted-foreground hover:bg-secondary"
            }`}
          >
            Sin regalo ({pendingCount})
          </button>
          <button
            onClick={() => setGiftFilter("given")}
            className={`px-4 py-2 text-xs font-bold tracking-wider uppercase transition-colors ${
              giftFilter === "given"
                ? "bg-foreground text-background"
                : "bg-background text-muted-foreground hover:bg-secondary"
            }`}
          >
            Regalo dado ({givenCount})
          </button>
        </div>

        {/* En celular el buscador va solo en su fila y los botones abajo: en una
            sola fila no entraban y el buscador quedaba aplastado a un ícono. */}
        <div className="flex flex-1 flex-wrap gap-2 sm:gap-3 lg:justify-end">
          <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, documento, email..."
              className="input-techno pl-10"
            />
          </div>
          <button
            onClick={exportCsv}
            className="btn-techno-outline whitespace-nowrap inline-flex items-center gap-2 px-4 sm:px-7"
            title="Exportar la lista visible a CSV (Excel)"
          >
            <Download className="w-4 h-4" /> <span className="hidden sm:inline">Exportar</span>
          </button>
          <BotonSeleccionar s={sel} />
          <button onClick={openNew} className="btn-celeste ml-auto whitespace-nowrap inline-flex items-center gap-2 px-5 sm:ml-0 sm:px-7">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </div>
      </div>

      {/* Grupos por evento */}
      {groups.length === 0 ? (
        <div className="bg-card border border-border py-16 text-center text-muted-foreground text-sm">
          {giftFilter === "requests"
            ? "No hay solicitudes para revisar. Acá caen las que cargan los clientes registrados desde el sitio."
            : giftFilter === "pending"
              ? "No hay cumpleañeros pendientes. Agregá uno con el botón de arriba."
              : "Todavía no marcaste ningún regalo como entregado."}
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.eventId || "sin-evento"} className="bg-card border border-border overflow-hidden">
            <div className="px-4 py-3 bg-secondary/50 border-b border-border space-y-1">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="w-4 h-4 text-celeste-deep shrink-0" />
                <span className={`font-bold truncate ${g.eventId ? "" : "text-charrua"}`}>{g.eventName}</span>
                {g.eventDate && (
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    · {formatEventDate(g.eventDate)}
                  </span>
                )}
              </div>
              {g.eventLocation && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{g.eventLocation}</span>
                </div>
              )}
              <div className="text-xs text-muted-foreground">
                <b className="text-foreground">{g.rows.length}</b> cumpleañero/s
                {!g.eventId && " · asignales el evento debajo de cada nombre"}
              </div>
            </div>

            {/* Mobile: tarjetas apiladas */}
            <div className="md:hidden divide-y divide-border">
              {g.rows.map((b) => (
                <div key={b.id} className={`p-4 space-y-2 ${sel.tildada(b.id) ? "bg-celeste/10" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    {sel.activo && (
                      <Casilla checked={sel.tildada(b.id)} onChange={() => sel.alternar(b.id)} etiqueta={`Seleccionar a ${b.firstName} ${b.lastName}`} />
                    )}
                    <div className="min-w-0 mr-auto">
                      <p className="font-semibold flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{b.firstName} {b.lastName}</span>
                        {b.userId && <RegBadge />}
                        {b.status === "pendiente" && <PendingBadge />}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {birthdayLabel(b.birthDate)} · {ageFromBirthDate(b.birthDate)} años
                      </p>
                      {!b.eventId && <AsignarEventoCumple b={b} onListo={reload} />}
                    </div>
                    <BirthdayCountdown birthDate={b.birthDate} />
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p className="font-mono">{fmtDoc(b.documentId, b.country)}</p>
                    {b.email && <p className="font-mono break-all">{b.email}</p>}
                    {b.phone && <p className="font-mono">{formatPhoneDisplay(b.phone)}</p>}
                    {!b.idPhotoPath && (
                      <p className="text-charrua font-semibold">Falta la foto del documento</p>
                    )}
                    {b.giftGiven && b.giftGivenAt && (
                      <p>Regalo entregado el {formatEventDate(b.giftGivenAt.slice(0, 10))}</p>
                    )}
                  </div>
                  <div className="pt-1">
                    <BirthdayActions
                      b={b}
                      onGift={handleGift}
                      onUngift={handleUngift}
                      onApprove={handleApprove}
                      onReject={handleReject}
                      onMessage={setMessaging}
                      onPhoto={setViewingPhoto}
                      onEdit={openEdit}
                      onDelete={handleDelete}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: tabla */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm min-w-[880px]">
                <thead>
                  <tr className="border-b border-border text-left">
                    {sel.activo && (
                      <Th>
                        <Casilla
                          checked={g.rows.every((b) => sel.tildada(b.id))}
                          indeterminada={g.rows.some((b) => sel.tildada(b.id))}
                          onChange={() => sel.grupo(g.rows.map((b) => b.id), !g.rows.every((b) => sel.tildada(b.id)))}
                          etiqueta={`Seleccionar todos los de ${g.eventName}`}
                        />
                      </Th>
                    )}
                    <Th>Cumpleañero</Th>
                    <Th>Documento</Th>
                    <Th>Cumple</Th>
                    <Th>Contacto</Th>
                    <Th>Foto</Th>
                    {giftFilter === "given" && <Th>Regalo</Th>}
                    <Th>Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((b) => (
                    <tr key={b.id} className={`border-b border-border/50 hover:bg-secondary/30 ${sel.tildada(b.id) ? "bg-celeste/10" : ""}`}>
                      {sel.activo && (
                        <Td>
                          <Casilla checked={sel.tildada(b.id)} onChange={() => sel.alternar(b.id)} etiqueta={`Seleccionar a ${b.firstName} ${b.lastName}`} />
                        </Td>
                      )}
                      <Td>
                        <p className="font-semibold flex items-center gap-2 flex-wrap">
                          {b.firstName} {b.lastName}
                          {b.userId && <RegBadge />}
                          {b.status === "pendiente" && <PendingBadge />}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {ageFromBirthDate(b.birthDate)} años
                        </p>
                        {!b.eventId && <AsignarEventoCumple b={b} onListo={reload} />}
                      </Td>
                      <Td className="text-xs font-mono">{fmtDoc(b.documentId, b.country)}</Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <span className="text-xs">{birthdayLabel(b.birthDate)}</span>
                          <BirthdayCountdown birthDate={b.birthDate} />
                        </div>
                      </Td>
                      <Td>
                        {b.email && <p className="text-xs font-mono">{b.email}</p>}
                        {b.phone && (
                          <p className="text-xs text-muted-foreground font-mono">
                            {formatPhoneDisplay(b.phone)}
                          </p>
                        )}
                        {!b.email && !b.phone && <span className="text-xs text-muted-foreground">—</span>}
                      </Td>
                      <Td>
                        {b.idPhotoPath ? (
                          <span className="inline-flex items-center gap-1 text-xs text-green-700">
                            <ImageIcon className="w-3.5 h-3.5" /> Sí
                          </span>
                        ) : (
                          <span className="text-xs text-charrua font-semibold">Falta</span>
                        )}
                      </Td>
                      {giftFilter === "given" && (
                        <Td className="text-xs text-muted-foreground">
                          {b.giftGivenAt ? formatEventDate(b.giftGivenAt.slice(0, 10)) : "—"}
                        </Td>
                      )}
                      <Td>
                        <BirthdayActions
                          b={b}
                          onGift={handleGift}
                          onUngift={handleUngift}
                          onApprove={handleApprove}
                          onReject={handleReject}
                          onMessage={setMessaging}
                          onPhoto={setViewingPhoto}
                          onEdit={openEdit}
                          onDelete={handleDelete}
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}

      {modalOpen && (
        <BirthdayFormModal
          events={events}
          users={users}
          existing={rows}
          editing={editing}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false);
            // Un cumpleañero nuevo nace sin regalo: mostramos esa lista.
            if (!editing) setGiftFilter("pending");
            reload();
          }}
        />
      )}

      <BarraSeleccion
        s={sel}
        total={groups.reduce((a, g) => a + g.rows.length, 0)}
        nombre={["cumpleañero", "cumpleañeros"]}
        onBorrar={() => void borrarSeleccion()}
        borrando={borrandoLote}
      />

      {viewingPhoto && (
        <IdPhotoModal row={viewingPhoto} onClose={() => setViewingPhoto(null)} />
      )}

      {messaging && (
        <BirthdayWhatsAppModal
          row={messaging}
          event={events.find((e) => e.id === messaging.eventId) ?? null}
          encargado={currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : ""}
          onClose={() => setMessaging(null)}
        />
      )}
    </div>
  );
};

/**
 * Visor de la foto del documento. El bucket es privado: pedimos una URL firmada
 * al abrir (vence en 5 minutos) en vez de guardar un link permanente.
 */
const IdPhotoModal = ({ row, onClose }: { row: BirthdaySignup; onClose: () => void }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!row.idPhotoPath) return;
      const result = await getIdPhotoUrl(row.idPhotoPath);
      if (!alive) return;
      if (result.ok && result.url) setUrl(result.url);
      else setError(result.error ?? "No se pudo abrir la foto");
    })();
    return () => {
      alive = false;
    };
  }, [row.idPhotoPath]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl bg-background border border-border h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 md:p-6 border-b border-border sticky top-0 bg-background z-10">
          <div className="min-w-0">
            <h2 className="title-sport text-lg md:text-xl font-black tracking-wide truncate">
              {row.firstName} {row.lastName}
            </h2>
            <p className="text-xs font-mono text-muted-foreground">
              {fmtDoc(row.documentId, row.country)}
            </p>
          </div>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center hover:bg-muted" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 md:p-6 space-y-4">
          {error ? (
            <p className="text-sm text-charrua">{error}</p>
          ) : !url ? (
            <p className="text-sm text-muted-foreground text-center py-12">Abriendo foto...</p>
          ) : (
            <>
              <img
                src={url}
                alt={`Documento de ${row.firstName} ${row.lastName}`}
                className="w-full h-auto max-h-[60vh] object-contain bg-secondary border border-border"
              />
              <div className="flex flex-col sm:flex-row gap-3">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-techno-outline flex-1 inline-flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" /> Abrir en pestaña nueva
                </a>
                <button onClick={onClose} className="btn-celeste flex-1">
                  Cerrar
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Documento de identidad: el link es temporal (5 minutos) y sólo lo puede
                generar el staff. No compartir ni descargar sin necesidad.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * El mensaje de WhatsApp para el cumpleañero recién aprobado.
 *
 * **No manda nada solo, y es a propósito.** Se abre apenas se aprueba una
 * solicitud, muestra el texto ya armado y el encargado decide: puede editarlo
 * antes de enviar, o cerrar y no mandar nada. Un envío automático de verdad
 * necesitaría la API de WhatsApp Business; esto abre el chat con el texto
 * puesto, que es lo que el staff ya hacía a mano.
 *
 * El texto vive en `@/lib/birthdayMessage`, no acá: para cambiarlo se toca ese
 * archivo y nada más.
 */
const BirthdayWhatsAppModal = ({
  row,
  event,
  encargado,
  onClose,
}: {
  row: BirthdaySignup;
  event: AdminEvent | null;
  /** Nombre de quien está logueado: el mensaje se firma con él. */
  encargado: string;
  onClose: () => void;
}) => {
  // Editable: el texto armado es un punto de partida, no una camisa de fuerza.
  const [texto, setTexto] = useState(() => birthdayMessageFor(row, encargado, event));
  const url = buildBirthdayWhatsAppUrl(row.phone, texto);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success("Mensaje copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-xl bg-background border border-border h-full sm:h-auto sm:max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 p-4 md:p-6 border-b border-border">
          <div className="min-w-0">
            <h2 className="title-sport text-lg md:text-xl font-black tracking-wide">
              Avisarle a {row.firstName}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {row.phone ? (
                <>Se abre WhatsApp con {formatPhoneDisplay(row.phone)}</>
              ) : (
                <>Esta ficha no tiene teléfono cargado</>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 flex-shrink-0 items-center justify-center hover:bg-muted"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3">
          <label className="block text-sm font-medium" htmlFor="msg-cumple">
            Mensaje
          </label>
          <textarea
            id="msg-cumple"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={12}
            className="w-full border border-border bg-background p-3 text-base sm:text-sm leading-relaxed focus:outline-none focus:border-foreground"
          />
          <p className="text-[11px] text-muted-foreground">
            Sale desde <b>tu</b> WhatsApp, no desde el número de ODÍSEA — por eso el
            mensaje dice que le dejás tu número.
          </p>
        </div>

        <div className="flex-shrink-0 border-t border-border p-4 md:p-6 space-y-3">
          {!url && (
            <p className="text-xs text-charrua">
              Sin teléfono no se puede abrir el chat. Editá la ficha y agregale el
              número, o copiá el mensaje y mandáselo por otro lado.
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <button onClick={copiar} className="btn-techno-outline flex-1">
              Copiar mensaje
            </button>
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="btn-celeste flex-1 inline-flex items-center justify-center gap-2"
              >
                <WhatsAppIcon className="w-4 h-4" /> Abrir WhatsApp
              </a>
            ) : (
              <button
                disabled
                title="La ficha no tiene teléfono cargado"
                className="btn-celeste flex-1 inline-flex items-center justify-center gap-2 opacity-50 cursor-not-allowed"
              >
                <WhatsAppIcon className="w-4 h-4" /> Abrir WhatsApp
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const BirthdayFormModal = ({
  events,
  users,
  existing,
  editing,
  onClose,
  onSaved,
}: {
  events: AdminEvent[];
  users: User[];
  existing: BirthdaySignup[];
  editing: BirthdaySignup | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const confirm = useConfirm();
  // "registered": elegís un usuario ya registrado y se autocompletan sus datos
  // (igual quedan editables). "manual": se carga todo a mano.
  const [mode, setMode] = useState<"registered" | "manual">(
    !editing && users.length > 0 ? "registered" : "manual"
  );
  const [form, setForm] = useState({
    eventId: editing?.eventId ?? "",
    userId: editing?.userId ?? "",
    firstName: editing?.firstName ?? "",
    lastName: editing?.lastName ?? "",
    documentId: editing ? fmtDoc(editing.documentId, editing.country) : "",
    birthDate: editing?.birthDate ?? "",
    email: editing?.email ?? "",
    country: editing?.country || DEFAULT_COUNTRY_CODE,
    state: editing?.state ?? "",
    phone: editing?.phone ? formatPhoneDisplay(editing.phone).replace(/^\+\d+\s*/, "") : "",
    notes: editing?.notes ?? "",
    giftGiven: editing?.giftGiven ?? false,
  });
  const [saving, setSaving] = useState(false);

  // Foto del documento: se sube al elegirla y guardamos su ruta en el bucket.
  const originalPath = editing?.idPhotoPath ?? "";
  const [photoPath, setPhotoPath] = useState(originalPath);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Archivos subidos en esta sesión del modal: si se cancela, se limpian.
  const uploadedRef = useRef<string[]>([]);
  const savedRef = useRef(false);

  const set = (field: keyof typeof form, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  // Al editar, la foto ya guardada se muestra con una URL firmada.
  useEffect(() => {
    let alive = true;
    if (!originalPath) return;
    (async () => {
      const result = await getIdPhotoUrl(originalPath);
      if (alive && result.ok && result.url) setPhotoPreview(result.url);
    })();
    return () => {
      alive = false;
    };
  }, [originalPath]);

  const age = form.birthDate ? ageFromBirthDate(form.birthDate) : null;
  const isMinor = age !== null && age < 18;

  // Tope del selector de fecha: hoy. Se admite cargar a un menor (avisando al
  // guardar), porque puede cumplir los 18 antes del evento; lo único imposible
  // es haber nacido en el futuro.
  const maxBirthDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Trae los datos del perfil del usuario elegido (quedan editables).
  const pickUser = (id: string) => {
    const u = users.find((x) => x.id === id);
    if (!u) return setForm((p) => ({ ...p, userId: "" }));
    setForm((p) => ({
      ...p,
      userId: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      documentId: u.documentId ? fmtDoc(u.documentId, u.country ?? "UY") : "",
      birthDate: u.birthDate ?? "",
      email: u.email ?? "",
      country: u.country || DEFAULT_COUNTRY_CODE,
      state: u.state ?? "",
      phone: u.phone ? formatPhoneDisplay(u.phone).replace(/^\+\d+\s*/, "") : "",
    }));
  };

  const switchMode = (m: "registered" | "manual") => {
    setMode(m);
    setForm((p) => ({ ...p, userId: "" })); // al pasar a manual se corta el vínculo
  };

  // Única vía de subida: la usan el explorador de archivos, el arrastrar-soltar
  // y el pegado desde el portapapeles.
  const uploadPhoto = async (file: File) => {
    if (!file.type.startsWith("image/")) return toast.error("Tiene que ser una imagen");
    setUploading(true);
    const result = await uploadIdPhoto(file);
    setUploading(false);
    if (!result.ok || !result.path) {
      return toast.error(result.error ?? "No se pudo subir la foto");
    }
    // Si ya habíamos subido otra en esta sesión, la de antes queda huérfana: la borramos.
    if (photoPath && photoPath !== originalPath) await removeIdPhoto(photoPath);
    uploadedRef.current.push(result.path);
    setPhotoPath(result.path);
    setPhotoPreview(URL.createObjectURL(file));
    toast.success("Foto cargada");
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo
    if (file) await uploadPhoto(file);
  };

  // Arrastrar y soltar: se puede tirar la foto de la cédula sobre el recuadro
  // sin pasar por el explorador de archivos.
  const handleDragOver = (e: React.DragEvent) => {
    if (uploading) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Ignoramos los "leave" hacia un hijo del propio recuadro.
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (!file) return toast.error("Soltá un archivo de imagen");
    await uploadPhoto(file);
  };

  // Pegar (Ctrl+V) una captura o una foto copiada, sin guardarla antes en disco.
  const uploadRef = useRef(uploadPhoto);
  useEffect(() => {
    uploadRef.current = uploadPhoto;
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) =>
        f.type.startsWith("image/")
      );
      if (!file) return;
      e.preventDefault();
      void uploadRef.current(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const handleRemovePhoto = async () => {
    // La foto ya guardada se borra del bucket sólo cuando se guarda el cambio.
    if (photoPath && photoPath !== originalPath) await removeIdPhoto(photoPath);
    setPhotoPath("");
    setPhotoPreview(null);
  };

  // Cancelar: lo subido en esta sesión no quedó referenciado por ninguna ficha,
  // así que lo borramos del bucket para no dejar fotos de documentos huérfanas.
  const handleClose = async () => {
    if (!savedRef.current) {
      for (const p of uploadedRef.current) await removeIdPhoto(p);
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    if (!firstName) return toast.error("Indicá el nombre");
    if (!lastName) return toast.error("Indicá el apellido");

    if (!form.birthDate) return toast.error("Indicá la fecha de nacimiento");

    if (!form.country) return toast.error("Elegí el país");

    // Documento: guardamos sólo dígitos (y la K del RUT chileno).
    const documentId = form.documentId.replace(/[^\dkK]/g, "").toUpperCase();
    if (!documentId) return toast.error("Indicá el número de documento");
    if (!validateDocumentByCountry(documentId, form.country)) {
      return toast.error(`${documentLabelByCountry(form.country)} inválido`);
    }

    // El email es opcional, pero si viene tiene que ser válido.
    const email = form.email.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return toast.error("Email inválido");
    }

    /**
     * El teléfono es OBLIGATORIO.
     *
     * Era opcional cuando la ficha sólo servía para tener la lista de a quién
     * darle el regalo. Desde que al aprobar se le escribe por WhatsApp (v20),
     * una ficha sin teléfono es una ficha a la que no se le puede avisar — y el
     * encargado se entera recién cuando ya la aprobó y el botón está gris.
     *
     * El formulario del cliente (`BirthdayPromoModal`) ya lo exigía, así que
     * esto cierra la única puerta que quedaba abierta: la carga a mano.
     *
     * No va como `not null` en la base a propósito: hay fichas viejas cargadas
     * sin teléfono y un `not null` obligaría a inventarles uno o a borrarlas.
     * Se exige de acá en adelante; las viejas se editan cuando aparezcan.
     */
    if (!form.phone.trim()) return toast.error("Indicá el teléfono");
    const phoneE164 = normalizePhone(form.phone, form.country as CountryCode);
    if (!phoneE164) return toast.error("Teléfono inválido");

    // Menor de edad: avisa pero no bloquea. Es habitual que cumpla los 18 entre
    // la carga y la fecha del evento, y eso el sistema no lo puede decidir solo.
    if (ageFromBirthDate(form.birthDate) < 18) {
      const ok = await confirm({
        title: "Es menor de edad",
        description: `Hoy tiene ${ageFromBirthDate(
          form.birthDate
        )} años: cumple 18 el ${formatEventDate(
          eighteenthBirthday(form.birthDate)
        )}. Verificá que sea antes del evento. ¿Lo cargás igual?`,
        confirmText: "Cargar igual",
      });
      if (!ok) return;
    }

    // Aviso de repetido: mismo documento ya cargado (no bloquea, avisa).
    const dup = existing.find(
      (x) => x.id !== editing?.id && x.documentId.toUpperCase() === documentId
    );
    if (dup) {
      const ok = await confirm({
        title: "Ya está cargado",
        description: `${dup.firstName} ${dup.lastName} ya figura con ese documento (${
          dup.giftGiven ? "regalo entregado" : "regalo pendiente"
        }). ¿Querés cargarlo igual?`,
        confirmText: "Cargar igual",
      });
      if (!ok) return;
    }

    // La foto del documento es lo que valida la identidad: si falta, avisamos.
    if (!photoPath) {
      const ok = await confirm({
        title: "Sin foto del documento",
        description:
          "No cargaste la foto del frente del documento. Podés agregarla después editando la ficha. ¿Guardar así?",
        confirmText: "Guardar sin foto",
      });
      if (!ok) return;
    }

    if (!form.eventId) return toast.error("Elegí el evento al que va");
    const input: BirthdayInput = {
      eventId: form.eventId || null,
      userId: form.userId || null,
      firstName,
      lastName,
      documentId,
      birthDate: form.birthDate,
      email: email || null,
      phone: phoneE164,
      country: form.country,
      state: form.state.trim() || null,
      idPhotoPath: photoPath || null,
      giftGiven: form.giftGiven,
      notes: form.notes.trim() || null,
    };

    setSaving(true);
    const result = editing
      ? await updateBirthday(editing.id, input)
      : await createBirthday(input);
    setSaving(false);
    if (!result.ok) return toast.error(result.error ?? "No se pudo guardar");

    savedRef.current = true;
    // La foto anterior ya no se usa: recién ahora es seguro borrarla del bucket.
    if (originalPath && originalPath !== photoPath) await removeIdPhoto(originalPath);
    toast.success(editing ? "Cumpleañero actualizado" : "Cumpleañero agregado");
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl bg-background border border-border h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 md:p-6 border-b border-border sticky top-0 bg-background z-10">
          <h2 className="title-sport text-xl md:text-2xl font-black tracking-wide">
            {editing ? "EDITAR CUMPLEAÑERO" : "NUEVO CUMPLEAÑERO"}
          </h2>
          <button onClick={handleClose} className="p-2 hover:bg-muted" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 md:p-6 space-y-4">
          {/* Toggle registrado/manual — sólo al agregar (no al editar) */}
          {!editing && (
            <div className="inline-flex w-full rounded-lg border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => switchMode("registered")}
                className={`flex-1 px-3 py-2.5 text-xs font-bold tracking-wider uppercase transition-colors ${
                  mode === "registered"
                    ? "bg-foreground text-background"
                    : "bg-background text-muted-foreground hover:bg-secondary"
                }`}
              >
                Usuario registrado
              </button>
              <button
                type="button"
                onClick={() => switchMode("manual")}
                className={`flex-1 px-3 py-2.5 text-xs font-bold tracking-wider uppercase transition-colors ${
                  mode === "manual"
                    ? "bg-foreground text-background"
                    : "bg-background text-muted-foreground hover:bg-secondary"
                }`}
              >
                Carga manual
              </button>
            </div>
          )}

          {/* Selector de usuario registrado: autocompleta los datos del perfil */}
          {!editing && mode === "registered" && (
            <>
              <div>
                <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
                  Traer datos de un usuario
                </span>
                <UserSearchSelect users={users} value={form.userId} onChange={pickUser} />
              </div>
              <p className="text-xs text-muted-foreground">
                {users.length === 0
                  ? "No hay usuarios registrados todavía. Usá “Carga manual”."
                  : "Se completan nombre, documento, fecha de nacimiento y contacto desde su perfil. Podés ajustarlos."}
              </p>
            </>
          )}

          {editing && form.userId && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <RegBadge /> Ficha vinculada a un usuario registrado.
            </p>
          )}

          {/* Evento: obligatorio desde v46, el beneficio es para una fecha. */}
          <FormField label="Evento">
            <select
              value={form.eventId}
              onChange={(e) => set("eventId", e.target.value)}
              className="input-techno"
              required
            >
              <option value="" disabled>
                Elegí el evento
              </option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} · {formatEventDate(ev.date)}
                </option>
              ))}
            </select>
          </FormField>

          {/* Datos personales */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Nombre">
              <input
                value={form.firstName}
                onChange={(e) => set("firstName", e.target.value)}
                required
                className="input-techno"
                placeholder="Juan"
              />
            </FormField>
            <FormField label="Apellido">
              <input
                value={form.lastName}
                onChange={(e) => set("lastName", e.target.value)}
                required
                className="input-techno"
                placeholder="Pérez"
              />
            </FormField>
          </div>

          <LocationSelect
            country={form.country}
            state={form.state}
            onCountryChange={(c) => setForm((p) => ({ ...p, country: c, state: "" }))}
            onStateChange={(s) => setForm((p) => ({ ...p, state: s }))}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label={documentLabelByCountry(form.country)}>
              <input
                value={form.documentId}
                onChange={(e) => set("documentId", e.target.value)}
                required
                className="input-techno"
                placeholder={documentPlaceholderByCountry(form.country)}
              />
            </FormField>
            <div>
              <FormField label="Fecha de nacimiento">
                <input
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => set("birthDate", e.target.value)}
                  required
                  max={maxBirthDate}
                  min="1900-01-01"
                  className="input-techno"
                />
              </FormField>
              {age !== null && (
                <p className={`mt-1.5 text-xs ${isMinor ? "text-charrua font-semibold" : "text-muted-foreground"}`}>
                  {isMinor
                    ? `Menor de edad: cumple 18 el ${formatEventDate(
                        eighteenthBirthday(form.birthDate)
                      )}`
                    : `${age} años · cumple el ${birthdayLabel(form.birthDate)}`}
                </p>
              )}
            </div>
          </div>

          {/* Contacto (opcional) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Email (opcional)">
              <input
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                className="input-techno"
                placeholder="cliente@email.com"
              />
            </FormField>
            <div>
              <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
                Teléfono *
              </span>
              <PhoneInput
                country={form.country}
                value={form.phone}
                onCountryChange={(c) => setForm((p) => ({ ...p, country: c, state: "" }))}
                onChange={(v) => set("phone", v)}
              />
            </div>
          </div>

          {/* Foto del frente del documento */}
          <div>
            <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
              Foto del documento (frente)
            </span>
            <div
              onDragOver={handleDragOver}
              onDragEnter={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border p-3 space-y-3 transition-colors ${
                dragging ? "border-celeste bg-celeste/5" : "border-border"
              }`}
            >
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Frente del documento"
                  className="w-full max-h-56 object-contain bg-secondary"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="w-full h-28 flex flex-col items-center justify-center gap-1 border border-dashed border-border bg-secondary/50 text-muted-foreground text-xs hover:bg-secondary transition-colors disabled:opacity-60"
                >
                  <ImageIcon className="w-5 h-5" />
                  {uploading
                    ? "Subiendo..."
                    : dragging
                      ? "Soltá la foto acá"
                      : "Arrastrá la foto acá o hacé clic"}
                </button>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="btn-techno-outline flex-1 inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  {uploading ? "Subiendo..." : photoPath ? "Cambiar foto" : "Subir foto"}
                </button>
                {photoPath && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="btn-techno-outline flex-1 inline-flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" /> Quitar
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handlePickPhoto}
                className="hidden"
              />
              <p className="text-[11px] text-muted-foreground">
                Arrastrala sobre el recuadro, pegala con Ctrl+V o elegila del explorador.
                Una sola foto, sólo el frente. Se guarda en un depósito privado: nadie
                puede verla sin sesión de staff.
              </p>
            </div>
          </div>

          {/* Toggle del regalo */}
          <button
            type="button"
            onClick={() => set("giftGiven", !form.giftGiven)}
            className={`w-full flex items-center justify-between gap-3 border px-4 py-3 transition-colors ${
              form.giftGiven
                ? "border-green-600/40 bg-green-600/10"
                : "border-border bg-secondary/30 hover:bg-secondary/60"
            }`}
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Gift className="w-4 h-4" />
              {form.giftGiven ? "Regalo entregado" : "Regalo pendiente"}
            </span>
            <span
              className={`relative w-11 h-6 rounded-full transition-colors ${
                form.giftGiven ? "bg-green-600" : "bg-muted-foreground/30"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  form.giftGiven ? "translate-x-5" : ""
                }`}
              />
            </span>
          </button>

          <FormField label="Notas (opcional)">
            <textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={2}
              className="input-techno resize-none"
              placeholder="Qué regalo, con quién viene, etc."
            />
          </FormField>

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <button type="button" onClick={handleClose} className="btn-techno-outline flex-1">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploading || isMinor}
              className="btn-celeste flex-1 disabled:opacity-60"
            >
              {saving ? "Guardando..." : editing ? "Guardar cambios" : "Agregar cumpleañero"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Th = ({ children }: { children: React.ReactNode }) => (
  <th className="text-xs tracking-[0.15em] uppercase text-muted-foreground font-medium px-4 py-3">
    {children}
  </th>
);

const Td = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <td className={`px-4 py-3 align-middle ${className}`}>{children}</td>
);

/**
 * Fecha exacta en la que cumple 18. Se usa en el aviso de menor de edad: lo que
 * importa no es la edad de hoy sino si llega a los 18 antes del evento.
 */
const eighteenthBirthday = (birth: string) => {
  const d = new Date(birth);
  d.setFullYear(d.getFullYear() + 18);
  return d.toISOString().slice(0, 10);
};

const calcAge = (birth: string) => {
  if (!birth) return "—";
  const b = new Date(birth);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
};

// ────────────────────────────────────────────────────────────────────────────
// Apariencia — tema estacional del sitio (v19)
// ────────────────────────────────────────────────────────────────────────────
/**
 * Las muestras de color están escritas a mano y no salen de los tokens a
 * propósito: el panel NO se tematiza (ver isThemedPath en ThemeContext), así
 * que acá `bg-celeste` siempre daría el naranja de ODÍSEA. Para ver de qué
 * color es un tema hay que pintarlo literal.
 */
const THEME_SWATCHES: Record<SiteTheme, { colors: string[]; caption: string }> = {
  base: {
    colors: ["#FFFFFF", "#141414", "#F25C26", "#E54B3C"],
    caption: "Papel blanco, tinta y acento naranja. La identidad de siempre.",
  },
  halloween: {
    colors: ["#0B1D22", "#E8EFEE", "#FA7A1E", "#4FD1B3"],
    caption: "Noche verde azulada y fuego de calabaza, tomado del flyer de Halloween Colonia.",
  },
  navidad: {
    colors: ["#0C2018", "#F3EEE2", "#EF4A43", "#E6BC5A"],
    caption: "Pino de noche, rojo y dorado, con nieve de fondo en la home.",
  },
  "anio-nuevo": {
    colors: ["#0B0B10", "#F6F1E6", "#E3B34C", "#F4E2B5"],
    caption: "Negro de medianoche y dorado, con polvo dorado de fondo en la home.",
  },
};

const AppearanceAdmin = () => {
  const { siteTheme: theme, loading, setTheme } = useTheme();
  // El operador entra a esta pestaña sólo para el cartel (v30): el tema y la
  // comisión de ticketera siguen siendo del admin.
  const puedeTema = usePuede("apariencia");
  const confirm = useConfirm();
  const [saving, setSaving] = useState<SiteTheme | null>(null);

  const handlePick = async (next: SiteTheme) => {
    if (next === theme) return;

    // Cambia la cara pública del sitio para todo el mundo y al instante: se
    // pregunta antes, como al borrar un evento.
    const ok = await confirm({
      title: next === "base" ? "Volver al tema de siempre" : `Activar el tema ${THEME_LABELS[next]}`,
      description:
        next === "base"
          ? "El sitio vuelve a la paleta original de ODÍSEA para todos los visitantes, ahora mismo."
          : `Todos los visitantes van a ver el sitio con la paleta ${THEME_LABELS[next]} a partir de este momento. Lo podés apagar desde acá cuando quieras.`,
      confirmText: next === "base" ? "Volver al original" : "Activar",
    });
    if (!ok) return;

    setSaving(next);
    try {
      await setTheme(next);
      toast.success(
        next === "base"
          ? "El sitio volvió al tema de siempre"
          : `Tema ${THEME_LABELS[next]} activado`
      );
    } catch (err) {
      // Se distingue la tabla ausente del rechazo de RLS: mandar a revisar la
      // sesión cuando lo que falta es la migración es mandar al lugar
      // equivocado.
      //
      // El código que importa es PGRST205, no 42P01: entre el cliente y la DB
      // está PostgREST, que resuelve las tablas contra su propia caché de
      // esquema y contesta con SU código antes de que la consulta llegue a
      // Postgres. El 42P01 de Postgres se deja porque puede aparecer si la
      // tabla se borra con la caché ya cargada.
      const code = (err as { code?: string } | null)?.code;
      toast.error(
        code === "PGRST205" || code === "42P01"
          ? "Falta correr la migración v19_site_settings.sql en Supabase."
          : "No se pudo cambiar el tema. ¿Seguís con sesión de admin?"
      );
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>;
  }

  return (
    <div className="max-w-3xl">
      {puedeTema && (
        <>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
        Cambia la paleta de la parte pública del sitio (home, registro, login y perfil).
        El cambio es inmediato para todos: quien tenga el sitio abierto lo ve cambiar sin recargar.
        Este panel no cambia de color, para que siga siendo legible mientras trabajás.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {SITE_THEMES.map((t) => {
          const isActive = t === theme;
          const swatch = THEME_SWATCHES[t];
          return (
            <button
              key={t}
              type="button"
              onClick={() => handlePick(t)}
              disabled={saving !== null}
              aria-pressed={isActive}
              className={`text-left border rounded-2xl p-5 transition-all disabled:opacity-60 disabled:cursor-wait ${
                isActive
                  ? "border-celeste ring-2 ring-celeste/20 bg-celeste/[0.04]"
                  : "border-border hover:border-tinta/30 hover:-translate-y-0.5"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-sport text-xl font-black tracking-wide text-tinta">
                  {THEME_LABELS[t].toUpperCase()}
                </span>
                {isActive && (
                  <span className="badge-celeste">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Activo
                  </span>
                )}
              </div>

              <div className="flex gap-1.5 mb-3">
                {swatch.colors.map((c) => (
                  <span
                    key={c}
                    className="h-9 flex-1 rounded-lg border border-tinta/10"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">{swatch.caption}</p>

              {!isActive && (
                <span className="inline-block mt-3 text-xs font-semibold uppercase tracking-wider text-celeste-deep">
                  {saving === t ? "Activando…" : "Activar"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground mt-5">
        Para ver cómo quedó, abrí{" "}
        <Link to="/" className="text-celeste-deep font-semibold hover:underline">
          el sitio
        </Link>{" "}
        en otra pestaña.
      </p>
        </>
      )}

      <CartelEventosPanel />
    </div>
  );
};

/**
 * El cartel que llevan las tarjetas de los eventos activos en la home.
 *
 * Vive en `site_settings` (v19), que es exactamente lo que esa migración
 * anticipó: "la próxima bandera global no va a necesitar otra migración".
 *
 * **La advertencia de que no descuenta no es decoración.** Es el error que
 * este campo existe para evitar: cargar el "15% OFF" como una promo de verdad
 * (v21) hace que el sitio reste el porcentaje OTRA VEZ sobre un precio que ya
 * lo tiene. Si alguna vez hay que descontar de verdad, se hace en Promos.
 */
const CartelEventosPanel = () => {
  const { cartel, setCartel, comisionTicketera, setComisionTicketera } = useTheme();
  // La comisión de ticketera es del admin (v30): el operador sólo ve el cartel.
  const puedeComision = usePuede("apariencia");
  const [texto, setTexto] = useState(cartel);
  const [recargo, setRecargo] = useState(String(comisionTicketera));
  const [saving, setSaving] = useState(false);

  // El valor llega por red (y puede cambiarlo otro admin por realtime), así
  // que el campo se sincroniza cuando cambia afuera. Mientras se está
  // guardando no, o se pisaría lo que la persona está tipeando.
  useEffect(() => {
    if (!saving) setTexto(cartel);
  }, [cartel, saving]);

  useEffect(() => {
    if (!saving) setRecargo(String(comisionTicketera));
  }, [comisionTicketera, saving]);

  const limpio = texto.trim().slice(0, CARTEL_MAX);
  const comisionNum = puedeComision
    ? Math.min(Math.max(Math.round(Number(recargo) || 0), 0), COMISION_MAX)
    : comisionTicketera;
  const cambio = limpio !== cartel || comisionNum !== comisionTicketera;

  // El ejemplo se calcula con la MISMA función que el sitio, no con una cuenta
  // escrita acá: si alguna vez cambia el redondeo, el panel no puede quedar
  // mostrando otro número que la página de compra.
  const EJEMPLO = 600;
  const ejemploConComision = precioConComision(EJEMPLO, comisionNum);

  const guardar = async () => {
    setSaving(true);
    try {
      // En serie y no en paralelo: son dos upserts a la misma tabla y si el
      // segundo falla por RLS conviene que el error hable de uno solo.
      if (limpio !== cartel) await setCartel(limpio);
      if (comisionNum !== comisionTicketera) await setComisionTicketera(comisionNum);
      toast.success("Listo");
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      toast.error(
        code === "PGRST205" || code === "42P01"
          ? "Falta correr la migración v19_site_settings.sql en Supabase."
          : "No se pudo guardar. ¿Seguís con la sesión iniciada?"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={puedeComision ? "mt-10 border-t border-border pt-8" : ""}>
      <h3 className="font-sport text-xl font-black tracking-wide text-tinta">
        CARTEL EN LAS TARJETAS
      </h3>
      <p className="text-sm text-muted-foreground mt-2 mb-5 leading-relaxed">
        Es el texto del botón de compra de la tarjeta de cada evento que esté a la venta
        (por ejemplo, "COMPRAR · 15% OFF SOLO WEB"). Hasta 24 caracteres. Dejalo vacío para
        que el botón diga "Comprar entradas". El cambio es inmediato para todos.
      </p>

      <div className="border border-charrua/30 bg-charrua/[0.06] rounded-xl p-4 mb-5">
        <p className="text-xs leading-relaxed text-tinta">
          <strong>Es sólo un cartel: no descuenta nada.</strong> El precio que cargás en el
          evento tiene que ser el precio final, con el descuento ya aplicado. Si lo que
          querés es que el sitio calcule el descuento, va en la pestaña{" "}
          <strong>Promos</strong> — pero ojo, si cargás las dos cosas se descuenta dos veces.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1">
          <label htmlFor="cartel-eventos" className="label-techno">
            Texto del cartel
          </label>
          <input
            id="cartel-eventos"
            type="text"
            value={texto}
            maxLength={CARTEL_MAX}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="15% OFF"
            className="input-techno w-full"
          />
          <p className="text-xs text-muted-foreground mt-1">
            {limpio.length}/{CARTEL_MAX} caracteres
          </p>
        </div>

        <button
          type="button"
          onClick={guardar}
          disabled={saving || !cambio}
          className="btn-celeste px-6 py-3 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? "Guardando…" : "Guardar"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mt-3">
        {["15% OFF", "2x1", "ÚLTIMAS ENTRADAS", "PREVENTA"].map((sugerencia) => (
          <button
            key={sugerencia}
            type="button"
            onClick={() => setTexto(sugerencia)}
            className="text-[11px] font-semibold uppercase tracking-wide border border-border rounded-full px-3 py-1.5 hover:border-tinta/40 transition-colors"
          >
            {sugerencia}
          </button>
        ))}
      </div>

      {puedeComision && (
      <div className="mt-6 border-t border-border pt-6">
        <label htmlFor="cartel-comision" className="label-techno">
          Comisión de ticketera
        </label>
        <p className="text-xs text-muted-foreground mt-1 mb-2 leading-relaxed">
          Lo que las ticketeras le <strong>suman</strong> al precio de la entrada. El sitio lo
          usa para mostrar tachado lo que esa entrada costaría en una de ellas, al lado de lo
          que sale acá. En 0 no se tacha ningún precio.
        </p>
        <div className="flex items-center gap-2">
          <input
            id="cartel-comision"
            type="number"
            min={0}
            max={COMISION_MAX}
            step={1}
            value={recargo}
            onChange={(e) => setRecargo(e.target.value)}
            className="input-techno w-28"
          />
          <span className="text-sm text-muted-foreground">%</span>
        </div>

        {/* El ejemplo en vivo, con la misma función que usa el sitio. */}
        {comisionNum > 0 && (
          <div className="mt-3 border border-border rounded-xl p-4 bg-secondary/30">
            <p className="text-sm">
              Una entrada de <strong>${EJEMPLO}</strong> se va a mostrar así:{" "}
              <span className="text-muted-foreground line-through">
                ${ejemploConComision}
              </span>{" "}
              <strong>${EJEMPLO}</strong>
            </p>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              O sea: <strong>${ejemploConComision}</strong> es lo que costaría en una
              ticketera con {comisionNum}% de comisión, y <strong>${EJEMPLO}</strong> lo que
              sale acá. El precio que cargás en el evento es siempre el de acá.
            </p>
          </div>
        )}
      </div>
      )}

      {/* Cómo se va a ver. Las muestras de esta pestaña están escritas a mano
          y no salen de los tokens (el panel no se tematiza), así que el color
          es el naranja de siempre aunque el sitio esté en otro tema. */}
      <div className="mt-6">
        <p className="label-techno mb-2">Así se ve en la tarjeta</p>
        <div className="w-64 rounded-lg bg-tinta/90 p-3">
          <div className="mb-3 h-16 rounded-md bg-white/10" />
          <div className="flex min-h-[40px] items-center justify-center rounded-full bg-celeste px-3 text-center text-[11px] font-bold uppercase tracking-wide text-white">
            {limpio ? `Comprar · ${limpio}` : "Comprar entradas"}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Admin;
