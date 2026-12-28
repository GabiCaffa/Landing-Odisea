import { useAuth, type UserRole } from "@/contexts/AuthContext";

/**
 * Quién puede hacer qué dentro del panel (v22).
 *
 * Reemplaza a `TABS_POR_ROL`, que era una lista de pestañas y ya no alcanza:
 * desde v22 el operador **entra** a casi todas las pestañas pero adentro no
 * puede hacer todo. "Ve Eventos" y "puede borrar un evento" son dos preguntas
 * distintas, y una lista de pestañas sólo contesta la primera.
 *
 * **Esto es comodidad, no seguridad.** Lo que separa de verdad son las
 * políticas RLS, y cada permiso de acá tiene su espejo en la base:
 *
 *   eventos          → events_insert/update_manager        (v22)
 *   eventos:borrar   → events_delete_admin                 (v22; is_direccion() v52)
 *   cuentas          → payment_accounts_*_admin            (v13; is_direccion() v52)
 *   usuarios:editar  → profiles_update/delete_admin        (schema)
 *   apariencia       → site_settings_*_admin               (v19; is_direccion() v52)
 *   apariencia:cartel→ site_settings_write_cartel_manager  (v30)
 *   banners          → site_banners_write_manager          (v30)
 *   galeria          → gallery_items_write_manager         (v33)
 *   votacion         → contests*_write_manager             (v35)
 *   entregas         → is_staff()                          (v11)
 *   cumples          → is_birthday_staff()                 (v20)
 *   evento:cuenta    → trigger events_payment_account_lock (v22; is_direccion() v52)
 *   caja             → cash_movements_staff = is_staff()   (v52)
 *   mails            → mail_campanas_staff = is_staff()    (v54)
 *
 * Si acá se agrega un permiso que la base no tiene, el botón aparece y la
 * acción falla con un error de RLS. Al tocar esta tabla, mirar la migración.
 */

export type AdminTab =
  | "dashboard"
  | "events"
  | "tickets"
  | "promos"
  | "accounts"
  | "users"
  | "appearance"
  | "banners"
  | "gallery"
  | "voting"
  | "raffles"
  | "benefits"
  | "deliveries"
  | "history"
  | "expenses"
  | "transfers"
  | "mails"
  | "door"
  | "birthdays";

export type Permiso =
  /** Ver el resumen general. */
  | "dashboard"
  /** Crear y editar eventos. */
  | "eventos"
  /** Borrar un evento entero. */
  | "eventos:borrar"
  /** Crear y editar el catálogo de tipos de entrada. */
  | "entradas"
  /** Borrar un tipo del catálogo (le pega a todos los eventos que lo usan). */
  | "entradas:borrar"
  /** Crear y editar promos. */
  | "promos"
  /** Borrar una promo del catálogo. */
  | "promos:borrar"
  /** Cuentas de cobro: a dónde va la plata. */
  | "cuentas"
  /** Reasignar la cuenta de cobro de un evento que ya existe. */
  | "evento:cuenta"
  /** Ver la lista de usuarios. */
  | "usuarios"
  /** Cambiar roles y dar de baja usuarios. */
  | "usuarios:editar"
  /**
   * Cambiar el TEMA del sitio público y la comisión de ticketera (el precio
   * tachado). Sólo admin: una es la paleta entera del sitio y la otra un número
   * con consecuencias legales.
   */
  | "apariencia"
  /**
   * Editar el texto del cartel de las tarjetas ("15% OFF SOLO WEB"). Es lo
   * único de `site_settings` que el operador puede escribir (v30): la política
   * es por clave, `cartel_eventos`, y no por tabla. Es también el permiso que
   * abre la pestaña Apariencia: adentro, el tema y la comisión siguen
   * pidiendo "apariencia".
   */
  | "apariencia:cartel"
  /**
   * Banners del hero (v27). Desde v30 también del operador: son contenido que
   * se cambia a diario con los anuncios, y el tema (otro permiso) sigue siendo
   * del admin.
   */
  | "banners"
  /**
   * Fotos y videos de eventos anteriores (v33). Admin y operador, como los
   * banners: es contenido que se carga a medida que pasan las fiestas.
   */
  | "galeria"
  /** Votación de disfraces (v35). Admin y operador: la base lo enforza con `is_manager()`. */
  | "votacion"
  /** Entregas de entradas (incluye ver la recaudación). */
  | "entregas"
  /**
   * Gastos de la web y transferencias al administrador o a terceros (v52), con
   * el saldo. Es plata: mismo corte que Entregas (`is_staff()`).
   */
  | "caja"
  /** Campañas de mail a registrados y compradores (v54). Mismo corte que la plata: la audiencia son los compradores. */
  | "mails"
  /**
   * La puerta de un evento con ticketera (v59): escanear los QR. Ve el nombre de
   * quien compró, así que es staff (`is_staff()`), como Entregas.
   */
  | "puerta"
  /**
   * En la Puerta, buscar al comprador por cédula, nombre o teléfono: lee las
   * ventas (`is_staff()`). El rol `puerta` (v63) no lo tiene: sólo escanea.
   */
  | "puerta:buscar"
  /** Promo de cumpleaños. */
  | "cumples";

const TODOS: readonly Permiso[] = [
  "dashboard",
  "eventos",
  "eventos:borrar",
  "entradas",
  "entradas:borrar",
  "promos",
  "promos:borrar",
  "cuentas",
  "evento:cuenta",
  "usuarios",
  "usuarios:editar",
  "apariencia",
  "apariencia:cartel",
  "banners",
  "galeria",
  "votacion",
  "entregas",
  "caja",
  "mails",
  "puerta",
  "puerta:buscar",
  "cumples",
];

const PERMISOS: Record<UserRole, readonly Permiso[]> = {
  admin: TODOS,

  /**
   * Desde v52 el operador puede lo mismo que el admin, menos una cosa:
   * cambiar roles y dar de baja usuarios. Quién entra al panel lo sigue
   * decidiendo una sola cuenta (el admin único de v6); la lista de usuarios
   * la ve entera.
   */
  operador: TODOS.filter((p) => p !== "usuarios:editar"),

  /**
   * El moderador (v52) gestiona el contenido del sitio pero NO ve plata: ni
   * ventas, ni historia, ni gastos, ni transferencias, ni cuentas de cobro, ni
   * la lista de usuarios (que trae lo que gastó cada uno). Tampoco borra
   * eventos ni catálogos, ni cambia el tema o la comisión.
   */
  moderador: [
    "dashboard",
    "eventos",
    "entradas",
    "promos",
    "banners",
    "galeria",
    "votacion",
    "apariencia:cartel",
    "cumples",
  ],

  /** Sólo la promo de cumpleaños. Sin dashboard: no ve ventas ni montos. */
  cumples: ["cumples"],

  /**
   * La gente de la entrada (v63): SÓLO la pestaña Puerta, sin buscar
   * compradores. Escanea, valida un código a mano, deshace un ingreso y ve
   * "entraron X de Y". La base lo enforza con `is_puerta()`.
   */
  puerta: ["puerta"],

  user: [],
};

export const puede = (role: UserRole | undefined | null, permiso: Permiso): boolean =>
  role ? PERMISOS[role]?.includes(permiso) ?? false : false;

/**
 * El mismo chequeo, para componentes: `const puedeBorrar = usePuede("eventos:borrar")`.
 *
 * Existe para que esconder un botón sea una línea. Si cuesta tres, termina no
 * haciéndose — y un botón que la base va a rechazar con un error de RLS es
 * peor que no tenerlo.
 */
export const usePuede = (permiso: Permiso): boolean => {
  const { currentUser } = useAuth();
  return puede(currentUser?.role, permiso);
};

/**
 * Qué permiso hace falta para entrar a cada pestaña.
 *
 * El sidebar y el ruteo leen los dos de acá, así que no puede pasar que
 * aparezca un botón que la pestaña después rechaza.
 */
export const PERMISO_DE_TAB: Record<AdminTab, Permiso> = {
  dashboard: "dashboard",
  events: "eventos",
  tickets: "entradas",
  promos: "promos",
  accounts: "cuentas",
  users: "usuarios",
  appearance: "apariencia:cartel",
  banners: "banners",
  gallery: "galeria",
  voting: "votacion",
  // Sorteos entre compradores (v58): ve nombres, mails y teléfonos de los que compraron.
  raffles: "entregas",
  // Beneficio para los que ya compraron (v68): la lista son los mails de los compradores.
  benefits: "entregas",
  deliveries: "entregas",
  // La historia son montos y compradores: lo mismo que Entregas (v47).
  history: "entregas",
  expenses: "caja",
  transfers: "caja",
  mails: "mails",
  door: "puerta",
  birthdays: "cumples",
};

/** Orden en que se muestran, de lo más usado a lo más administrativo. */
export const ORDEN_TABS: readonly AdminTab[] = [
  "dashboard",
  "events",
  "tickets",
  "promos",
  "deliveries",
  "door",
  "history",
  "transfers",
  "expenses",
  "mails",
  "benefits",
  "birthdays",
  "accounts",
  "users",
  "banners",
  "gallery",
  "voting",
  "raffles",
  "appearance",
];

export const tabsDe = (role: UserRole | undefined | null): AdminTab[] =>
  ORDEN_TABS.filter((t) => puede(role, PERMISO_DE_TAB[t]));

/**
 * El rótulo del panel sigue al rol: a quien sólo gestiona cumpleaños decirle
 * "Panel Admin" es confuso, porque no es admin de nada.
 */
export const rotuloDePanel = (role: UserRole | undefined | null): string => {
  if (role === "cumples") return "Panel Cumpleaños";
  if (role === "puerta") return "Panel Puerta";
  if (role === "operador") return "Panel Operador";
  if (role === "moderador") return "Panel Moderador";
  return "Panel Admin";
};
