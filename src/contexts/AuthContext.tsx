import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { supabase, EVENT_IMAGES_BUCKET } from "@/lib/supabase";
import { traerTodo } from "@/lib/traerTodo";
import { EventTicket, eventTicketFromDb, fetchStockLotes, sortEventTickets } from "@/lib/ticketTypes";
import { Moneda, monedaDe } from "@/lib/moneda";
import {
  EventPromo,
  eventPromoFromDb,
  fetchCuposRestantes,
  cupoKey,
} from "@/lib/ticketPromos";

export type { EventTicket };

export type UserRole = "admin" | "operador" | "moderador" | "cumples" | "puerta" | "user";

/**
 * Staff = puede entrar al panel. Qué ve adentro lo decide `adminPermisos.ts`,
 * no esta función:
 *
 *   admin      → todo
 *   operador   → todo menos cambiar roles y dar de baja usuarios   (v52)
 *   moderador  → el contenido del sitio, sin nada de plata         (v52)
 *   cumples    → SÓLO Cumpleaños                                   (v20)
 *   puerta     → SÓLO la Puerta: escanear los QR                   (v63)
 *
 * Esto es sólo el guard de la ruta. La separación de verdad está en la base:
 * `is_staff()` protege la plata (ventas, historia, caja) y NO incluye al
 * moderador ni a `cumples`. Si esto estuviera sólo en el front, alcanzaría
 * con una consulta a Supabase para saltearlo.
 */
export const isStaffRole = (role?: UserRole | null) =>
  role === "admin" ||
  role === "operador" ||
  role === "moderador" ||
  role === "cumples" ||
  role === "puerta";

/** Única cuenta autorizada como admin. Inmutable: enforzado también en la DB. */
export const OFFICIAL_ADMIN_EMAIL = "lisoftuy@gmail.com";

export const isOfficialAdmin = (email?: string | null) =>
  (email ?? "").trim().toLowerCase() === OFFICIAL_ADMIN_EMAIL;

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  documentId: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  phone?: string; // E.164
  country?: string; // ISO 3166-1 alpha-2
  state?: string;
  /** Ciudad o localidad. Nullable: los perfiles anteriores a v23 no la tienen. */
  city?: string;
  createdAt: string;
}

export interface ProfileUpdate {
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  avatarUrl?: string | null;
  phone?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
}


export const AVATARS_BUCKET = "avatars";

export type ImageFit = "cover" | "contain";

export interface ImageTransform {
  x: number;
  y: number;
  scale: number;
  fit: ImageFit;
}

export const DEFAULT_IMAGE_TRANSFORM: ImageTransform = {
  x: 50,
  y: 50,
  scale: 1,
  fit: "cover",
};

export interface AdminEvent {
  id: string;
  name: string;
  /**
   * Tramo de la URL pública del evento (v25): /evento/<slug>.
   *
   * Lo genera y garantiza único un trigger en la DB, así que acá nunca viene
   * vacío. Es lo que se publica en un anuncio: cambiarlo rompe los links ya
   * repartidos.
   */
  slug: string;
  date: string;
  location: string;
  description: string;
  price: number;
  capacity: number;
  /** `cancelado` (v50): no se hace; sus ventas quedan para devolver la plata. */
  status: "activo" | "agotado" | "finalizado" | "cancelado";
  /** ISO datetime. Pasado este momento la venta se cierra sola (queda "agotado"). */
  saleEndsAt?: string;
  /** Cuenta a la que transfiere la gente de este evento (payment_accounts.id). */
  paymentAccountId: string;
  /**
   * Tipos de entrada que vende el evento, con su precio. El evento no tiene
   * precio propio: `price` es el más barato de estos (lo calcula la DB).
   */
  tickets: EventTicket[];
  /**
   * Promos de entrada del evento (v21). Vacío = sin promos.
   *
   * No entran en `NewEventInput` aunque sean parte del evento: se guardan en su
   * propia tabla después de crearlo, igual que las entradas (v15). Por eso
   * `createEvent` devuelve el `id`.
   */
  promos: EventPromo[];
  image: string;
  imagePosition: ImageTransform;
  instagramUrl?: string;
  /**
   * Fiesta de varios días (v26). Los eventos con el mismo `groupKey` son días
   * de la misma fiesta: una sola tarjeta en la home y un selector de día en la
   * página.
   *
   * **Siguen siendo eventos separados en todo lo demás**: cada día tiene sus
   * entradas, sus precios, su venta y su propia URL. Agrupar es sólo decirle
   * al sitio que van juntos.
   *
   * `undefined` = evento suelto, que es como están casi todos.
   */
  groupKey?: string;
  /** Nombre que muestra la tarjeta agrupada. Repetido en los días del grupo. */
  groupName?: string;
  /**
   * v32: lugar elegido a mano en la grilla de la home (0 = primero). `undefined`
   * = sin orden elegido: va por fecha, después de los que tienen número.
   */
  homeOrder?: number;
  /**
   * v34: etiqueta corta ("FREE ANTES DE 1:30"), pastilla sobre el flyer y en la
   * página del evento. Es sólo un letrero: no calcula nada ni toca el precio.
   */
  badge?: string;
  /**
   * v49: cuándo se revela el evento y se abre la venta (ISO). Mientras sea futuro,
   * la web lo muestra como teaser: flyer borroso, contador y sin compra. Vacío =
   * evento normal.
   */
  revealAt?: string;
  /**
   * v59: el evento usa la ticketera. Al confirmar el pago de una venta, al
   * comprador le llega un mail con un QR por entrada y en la puerta se escanea.
   * Los demás eventos siguen como siempre. Sin la migración corrida es `false`.
   */
  ticketera?: boolean;
  /**
   * v48: moneda en la que se vende el evento ENTERO (entradas, promos, total y
   * ventas). Nunca falta: sin la migración corrida es pesos.
   */
  currency: Moneda;
  createdAt: string;
}

/**
 * `promos` queda AFUERA: no es parte de crear un evento.
 *
 * Igual que las entradas (v15) y que el desglose de una entrega (v18), las
 * promos viven en su propia tabla y se guardan **después**, con el `id` del
 * evento ya en la mano (`saveEventPromos`). `tickets` sigue adentro por
 * compatibilidad con el form —`eventToDb` lo ignora—, pero para algo nuevo no
 * tiene sentido repetir eso.
 */
export type NewEventInput = Omit<AdminEvent, "id" | "createdAt" | "promos" | "slug" | "currency"> & {
  /** Vacío o ausente = lo deriva la DB del nombre (trigger `events_slug`, v25). */
  slug?: string;
  /**
   * Opcional a propósito: los formularios la mandan sólo si es dólares o si
   * cambió. Ausente, la base pone pesos —y guardar un evento antes de correr
   * v48 sigue andando—.
   */
  currency?: Moneda;
};

interface AuthResult {
  ok: boolean;
  error?: string;
  user?: User;
  needsEmailConfirmation?: boolean;
}

interface AuthContextValue {
  currentUser: User | null;
  users: User[];
  events: AdminEvent[];
  /** La primera consulta de eventos ya volvió (con o sin error). */
  eventsLoaded: boolean;
  /**
   * Vuelve a leer los eventos con sus entradas y promos embebidas.
   *
   * Hace falta porque el realtime **sólo escucha la tabla `events`**, y las
   * entradas y las promos viven en tablas aparte. Al guardar un evento se
   * actualiza `events` primero —lo que dispara una recarga— y recién después
   * se guardan las entradas y las promos: esa recarga llega con el estado
   * ANTERIOR, y como nada más la vuelve a disparar, la pantalla quedaba
   * mostrando lo viejo aunque en la base estuviera bien guardado. Quien guarda
   * llama a esto al final.
   */
  refreshEvents: () => Promise<void>;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (data: {
    firstName: string;
    lastName: string;
    birthDate: string;
    documentId: string;
    email: string;
    password: string;
    phone: string;
    country: string;
    state?: string;
    city?: string;
  }) => Promise<AuthResult>;
  resendConfirmation: (email: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  deleteUser: (id: string) => Promise<{ ok: boolean; error?: string }>;
  promoteUser: (id: string, role: UserRole) => Promise<{ ok: boolean; error?: string }>;
  createEvent: (data: NewEventInput) => Promise<{ ok: boolean; error?: string; id?: string }>;
  updateEvent: (id: string, data: Partial<NewEventInput>) => Promise<{ ok: boolean; error?: string }>;
  deleteEvent: (id: string) => Promise<{ ok: boolean; error?: string }>;
  uploadEventImage: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>;
  // ── Perfil propio ───────────────────────────────────────────────────────
  updateProfile: (data: ProfileUpdate) => Promise<{ ok: boolean; error?: string }>;
  uploadAvatar: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>;
  removeAvatar: () => Promise<{ ok: boolean; error?: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  changeEmail: (newEmail: string) => Promise<{ ok: boolean; error?: string }>;
  deleteMyAccount: (password: string) => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updatePasswordWithSession: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Helpers de normalización DB ↔ App ──────────────────────────────────────
function normalizeImageTransform(p: any): ImageTransform {
  return {
    x: typeof p?.x === "number" ? p.x : 50,
    y: typeof p?.y === "number" ? p.y : 50,
    scale: typeof p?.scale === "number" ? p.scale : 1,
    fit: p?.fit === "contain" ? "contain" : "cover",
  };
}

function eventFromDb(row: any): AdminEvent {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug ?? "",
    date: row.date,
    location: row.location,
    description: row.description ?? "",
    price: Number(row.price),
    capacity: row.capacity,
    status: row.status,
    saleEndsAt: row.sale_ends_at ?? undefined,
    paymentAccountId: row.payment_account_id ?? "",
    tickets: sortEventTickets((row.event_ticket_types ?? []).map(eventTicketFromDb)),
    promos: (row.event_ticket_promos ?? []).map(eventPromoFromDb),
    image: row.image_url ?? "",
    imagePosition: normalizeImageTransform(row.image_position),
    instagramUrl: row.instagram_url ?? undefined,
    groupKey: row.group_key ?? undefined,
    groupName: row.group_name ?? undefined,
    homeOrder: row.home_order ?? undefined,
    badge: row.badge ?? undefined,
    revealAt: row.reveal_at ?? undefined,
    ticketera: row.ticketera === true,
    currency: monedaDe(row.currency),
    createdAt: row.created_at,
  };
}

function eventToDb(e: Partial<NewEventInput>) {
  const out: Record<string, any> = {};
  if (e.name !== undefined) out.name = e.name;
  if (e.date !== undefined) out.date = e.date;
  if (e.location !== undefined) out.location = e.location;
  if (e.description !== undefined) out.description = e.description;
  // price NO se escribe: lo deriva la DB del tipo de entrada más barato
  // (trigger sync_event_price). Ver supabase/v15_ticket_types.sql.
  // Vacío se manda como null para que el trigger lo derive del nombre en vez
  // de guardar un slug en blanco.
  if (e.slug !== undefined) out.slug = e.slug.trim() || null;
  if (e.capacity !== undefined) out.capacity = e.capacity;
  if (e.status !== undefined) out.status = e.status;
  if (e.saleEndsAt !== undefined) out.sale_ends_at = e.saleEndsAt || null;
  if (e.paymentAccountId !== undefined) out.payment_account_id = e.paymentAccountId;
  if (e.image !== undefined) out.image_url = e.image || null;
  if (e.imagePosition !== undefined) out.image_position = e.imagePosition;
  if (e.instagramUrl !== undefined) out.instagram_url = e.instagramUrl || null;
  // Vacío se manda como null, no como '': un string en blanco sería un grupo
  // llamado "" del que todos los eventos sin grupo serían miembros. (El
  // trigger de v26 lo limpia igual; esto es el lado de acá de la misma regla.)
  if (e.groupKey !== undefined) out.group_key = e.groupKey?.trim() || null;
  if (e.groupName !== undefined) out.group_name = e.groupName?.trim() || null;
  // Vacío = sin etiqueta. El formulario sólo manda este campo si cambió (ver
  // `handleSubmit`), así guardar un evento antes de correr v34 sigue andando.
  if (e.badge !== undefined) out.badge = e.badge.trim() || null;
  // Sólo viaja si el formulario la mandó (v49): vacío = sin teaser (se guarda null).
  if (e.revealAt !== undefined) out.reveal_at = e.revealAt || null;
  // Igual que la etiqueta: sólo viaja si el formulario la mandó (v48).
  if (e.currency !== undefined) out.currency = e.currency;
  // Igual que la etiqueta: sólo viaja si el formulario la mandó (v59).
  if (e.ticketera !== undefined) out.ticketera = e.ticketera;
  return out;
}

function profileFromDb(row: any): User {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    birthDate: row.birth_date,
    documentId: row.document_id,
    email: row.email,
    role: row.role,
    avatarUrl: row.avatar_url ?? undefined,
    phone: row.phone ?? undefined,
    country: row.country ?? undefined,
    state: row.state ?? undefined,
    city: row.city ?? undefined,
    createdAt: row.created_at,
  };
}

// ─── Provider ───────────────────────────────────────────────────────────────
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [loading, setLoading] = useState(true);
  /**
   * ¿Ya volvió la primera consulta de eventos?
   *
   * `loading` es de la SESIÓN y se apaga mucho antes. Sin esta bandera, la
   * página de un evento no puede distinguir "todavía cargando" de "no existe"
   * y muestra un cartel de no encontrado por un instante — justo a quien llega
   * desde un anuncio.
   */
  const [eventsLoaded, setEventsLoaded] = useState(false);

  const loadProfile = useCallback(async (userId: string): Promise<User | null> => {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data) return null;
    return profileFromDb(data);
  }, []);

  const loadEvents = useCallback(async () => {
    const [{ data, error }, cupos, lotes] = await Promise.all([
      supabase
        .from("events")
        // Los tipos de entrada y las promos vienen embebidos: el sitio los
        // necesita para el modal de compra y así evitamos una consulta por
        // evento. Las promos traen adentro la fila del catálogo (el
        // mecanismo); la ventana, el cupo y el precio especial son de la
        // fila de unión (v24).
        .select("*, event_ticket_types(*, ticket_types(*)), event_ticket_promos(*, ticket_promos(*))")
        .order("date", { ascending: true }),
      // En paralelo y no embebido: lo vendido sale de las entregas, que el
      // público no puede leer. Si falla, las promos quedan sin `remaining` y
      // se muestran igual (ver EventPromo.remaining).
      fetchCuposRestantes(),
      // Lo que queda de cada lote con cupo (v43), por el mismo motivo.
      fetchStockLotes(),
    ]);
    if (error || !data) {
      setEventsLoaded(true);
      return;
    }
    const eventos = data.map(eventFromDb);
    if (lotes) {
      for (const e of eventos) {
        for (const t of e.tickets) {
          const quedan = lotes.get(`${e.id}:${t.ticketTypeId}`);
          if (quedan !== undefined) t.quedan = quedan;
        }
      }
    }
    if (cupos) {
      for (const e of eventos) {
        for (const p of e.promos) {
          const restantes = cupos.get(cupoKey(e.id, p.promoId, p.ticketTypeId));
          if (restantes !== undefined) p.remaining = restantes;
        }
      }
    }
    setEvents(eventos);
    setEventsLoaded(true);
  }, []);

  const loadUsers = useCallback(async () => {
    // De a páginas: de una sola vez Supabase devuelve como máximo 1000 y el
    // panel se quedaba clavado en ese número (ver traerTodo).
    try {
      const data = await traerTodo((desde, hasta) =>
        supabase
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(desde, hasta)
      );
      setUsers(data.map(profileFromDb));
    } catch {
      // Igual que antes: si no se pudo leer, la lista queda como estaba.
    }
  }, []);

  // Init: sesión + eventos + subscripciones
  useEffect(() => {
    let mounted = true;

    // Los eventos son públicos: no dependen de la sesión, así que los pedimos
    // en paralelo en vez de esperar a getSession()/loadProfile().
    loadEvents();

    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (mounted && session?.user) {
        const profile = await loadProfile(session.user.id);
        if (mounted) setCurrentUser(profile);
      }
      if (mounted) setLoading(false);
    })();

    // IMPORTANTE: la callback debe ser síncrona. Cualquier llamada async a
    // Supabase desde acá puede causar deadlock con el lock interno de auth.
    // Por eso diferimos con setTimeout(0).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      // Sólo "deslogueamos" en la UI ante un sign-out real (o sesión ausente).
      if (event === "SIGNED_OUT" || !session?.user) {
        setCurrentUser(null);
        setUsers([]);
        return;
      }
      // TOKEN_REFRESHED se dispara solo (~cada hora) al renovar el token: la
      // sesión sigue viva, así que NO recargamos el perfil. Recargarlo acá era
      // lo que deslogueaba al usuario si esa consulta fallaba de forma transitoria.
      if (event === "TOKEN_REFRESHED") return;
      const userId = session.user.id;
      setTimeout(() => {
        if (!mounted) return;
        loadProfile(userId).then((profile) => {
          // Si el perfil no cargó (red intermitente), mantenemos el usuario
          // actual en vez de mandarlo a null y sacarlo de la sesión.
          if (mounted && profile) setCurrentUser(profile);
        });
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile, loadEvents]);

  // Si el currentUser es staff (admin u operador), traer todos los usuarios +
  // suscribirse. El operador los necesita para el selector "cliente registrado".
  useEffect(() => {
    if (!isStaffRole(currentUser?.role)) return;
    loadUsers();
    const channel = supabase
      .channel("profiles-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
        loadUsers();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.role, loadUsers]);

  // Realtime de eventos para todos
  useEffect(() => {
    const channel = supabase
      .channel("events-changes")
      // Recargamos en vez de parchear con el payload: el evento que llega por
      // realtime es sólo la fila de `events`, sin los tipos de entrada
      // embebidos, y parchear dejaría los eventos sin entradas para comprar.
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => {
        loadEvents();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadEvents]);

  // ─── Acciones ─────────────────────────────────────────────────────────────
  const login: AuthContextValue["login"] = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error)
      return {
        ok: false,
        error: translateAuthError(error.message),
        needsEmailConfirmation: error.message.toLowerCase().includes("email not confirmed"),
      };
    if (!data.user) return { ok: false, error: "No se pudo iniciar sesión" };
    const profile = await loadProfile(data.user.id);
    if (!profile) return { ok: false, error: "Cuenta sin perfil. Contactá al admin." };
    setCurrentUser(profile);
    return { ok: true, user: profile };
  };

  const register: AuthContextValue["register"] = async (data) => {
    const email = data.email.trim().toLowerCase();
    const documentId = data.documentId.replace(/\D/g, "");

    // 1. Verificar cédula previo al signUp (UX más limpio que esperar al trigger)
    const { data: docExists } = await supabase.rpc("document_id_exists", { doc: documentId });
    if (docExists) {
      return { ok: false, error: "Ya existe una cuenta con esa cédula" };
    }

    // 2. signUp con metadata. El trigger handle_new_user() crea el profile automáticamente.
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password: data.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          first_name: data.firstName,
          last_name: data.lastName,
          birth_date: data.birthDate,
          document_id: documentId,
          phone: data.phone,
          country: data.country,
          state: data.state ?? null,
          city: data.city ?? null,
        },
      },
    });

    if (signUpError) return { ok: false, error: translateAuthError(signUpError.message) };
    if (!signUpData.user) return { ok: false, error: "No se pudo crear la cuenta" };
    // Con "Confirm email" prendido, un email que YA tiene cuenta no da error:
    // Supabase devuelve un usuario sin identidades (para no revelar qué mails
    // existen) y no manda nada. Sin esto, la persona espera un mail que nunca llega.
    if (signUpData.user.identities?.length === 0) {
      return { ok: false, error: "Ya existe una cuenta con ese email" };
    }

    // 3. Si requiere confirmación de email, signUpData.session viene null
    if (!signUpData.session) {
      return { ok: true, needsEmailConfirmation: true };
    }

    const profile = await loadProfile(signUpData.user.id);
    if (profile) setCurrentUser(profile);
    return { ok: true, user: profile ?? undefined };
  };

  // Reenvía el correo de confirmación a una cuenta que se registró pero nunca
  // confirmó. Evita tener que borrar el usuario a mano desde el dashboard.
  const resendConfirmation: AuthContextValue["resendConfirmation"] = async (email) => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return { ok: true };
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setCurrentUser(null);
    setUsers([]);
  };

  const deleteUser: AuthContextValue["deleteUser"] = async (id) => {
    if (id === currentUser?.id) return { ok: false, error: "No podés eliminar tu propia cuenta" };
    const target = users.find((u) => u.id === id);
    if (isOfficialAdmin(target?.email)) {
      return { ok: false, error: "La cuenta admin oficial no se puede eliminar" };
    }
    const { error } = await supabase.from("profiles").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const promoteUser: AuthContextValue["promoteUser"] = async (id, role) => {
    const target = users.find((u) => u.id === id);
    if (isOfficialAdmin(target?.email)) {
      return { ok: false, error: "El rol de la cuenta admin oficial no se puede cambiar" };
    }
    if (role === "admin") {
      return { ok: false, error: `Solo ${OFFICIAL_ADMIN_EMAIL} puede ser admin` };
    }
    const { error } = await supabase.from("profiles").update({ role }).eq("id", id);
    if (error) return { ok: false, error: error.message };
    if (currentUser?.id === id) setCurrentUser({ ...currentUser, role });
    return { ok: true };
  };

  const createEvent: AuthContextValue["createEvent"] = async (data) => {
    // Devolvemos el id porque los tipos de entrada se guardan después, y para
    // eso hay que saber a qué evento colgarlos.
    const { data: row, error } = await supabase
      .from("events")
      .insert(eventToDb(data))
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, id: row.id as string };
  };

  const updateEvent: AuthContextValue["updateEvent"] = async (id, data) => {
    const { error } = await supabase.from("events").update(eventToDb(data)).eq("id", id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const deleteEvent: AuthContextValue["deleteEvent"] = async (id) => {
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) {
      // FK restrict desde ticket_deliveries: el evento tiene entregas cargadas.
      if (error.code === "23503" || error.message.toLowerCase().includes("foreign key")) {
        return {
          ok: false,
          error:
            "No se puede borrar: este evento tiene clientes cargados en Entregas. Vaciá su lista primero.",
        };
      }
      return { ok: false, error: error.message };
    }
    return { ok: true };
  };

  const uploadEventImage: AuthContextValue["uploadEventImage"] = async (file) => {
    try {
      // Las tarjetas se muestran a 280-320px; 800px cubre pantallas retina (2x)
      // sin servir imágenes innecesariamente pesadas en el plan free.
      const blob = await compressImageToBlob(file, 800, 0.8);
      const ext = "jpg";
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from(EVENT_IMAGES_BUCKET)
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error) return { ok: false, error: error.message };
      const { data } = supabase.storage.from(EVENT_IMAGES_BUCKET).getPublicUrl(path);
      return { ok: true, url: data.publicUrl };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  };

  // ── Perfil propio ─────────────────────────────────────────────────────────
  const refreshProfile = async () => {
    if (!currentUser) return;
    const profile = await loadProfile(currentUser.id);
    if (profile) setCurrentUser(profile);
  };

  const updateProfile: AuthContextValue["updateProfile"] = async (data) => {
    if (!currentUser) return { ok: false, error: "No autenticado" };
    const row: Record<string, any> = {};
    if (data.firstName !== undefined) row.first_name = data.firstName;
    if (data.lastName !== undefined) row.last_name = data.lastName;
    if (data.birthDate !== undefined) row.birth_date = data.birthDate;
    if (data.avatarUrl !== undefined) row.avatar_url = data.avatarUrl;
    if (data.phone !== undefined) row.phone = data.phone;
    if (data.country !== undefined) row.country = data.country;
    if (data.state !== undefined) row.state = data.state;
    if (data.city !== undefined) row.city = data.city;
    if (Object.keys(row).length === 0) return { ok: true };

    const { error } = await supabase.from("profiles").update(row).eq("id", currentUser.id);
    if (error) return { ok: false, error: error.message };
    await refreshProfile();
    return { ok: true };
  };

  const uploadAvatar: AuthContextValue["uploadAvatar"] = async (file) => {
    if (!currentUser) return { ok: false, error: "No autenticado" };
    try {
      const blob = await compressImageToBlob(file, 512, 0.9);
      // Archivo dentro de la carpeta del user → RLS habilita escritura
      const path = `${currentUser.id}/avatar-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from(AVATARS_BUCKET)
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (uploadError) return { ok: false, error: uploadError.message };
      const { data } = supabase.storage.from(AVATARS_BUCKET).getPublicUrl(path);
      // cache-buster por si reescriben el mismo path
      const url = `${data.publicUrl}?v=${Date.now()}`;
      const upd = await updateProfile({ avatarUrl: url });
      if (!upd.ok) return { ok: false, error: upd.error };
      return { ok: true, url };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  };

  const removeAvatar: AuthContextValue["removeAvatar"] = async () => {
    if (!currentUser?.avatarUrl) return { ok: true };
    // borramos el archivo de Storage (best-effort)
    try {
      const match = currentUser.avatarUrl.match(/avatars\/(.+?)(\?|$)/);
      if (match) {
        await supabase.storage.from(AVATARS_BUCKET).remove([match[1]]);
      }
    } catch {
      /* ignoramos errores de borrado del file físico */
    }
    return updateProfile({ avatarUrl: null });
  };

  const changePassword: AuthContextValue["changePassword"] = async (currentPassword, newPassword) => {
    if (!currentUser) return { ok: false, error: "No autenticado" };
    // Re-auth con la contraseña actual para validar
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: currentUser.email,
      password: currentPassword,
    });
    if (reauthError) return { ok: false, error: "Contraseña actual incorrecta" };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return { ok: true };
  };

  const changeEmail: AuthContextValue["changeEmail"] = async (newEmail) => {
    const email = newEmail.trim().toLowerCase();
    const { error } = await supabase.auth.updateUser(
      { email },
      { emailRedirectTo: `${window.location.origin}/login` }
    );
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return { ok: true };
  };

  const deleteMyAccount: AuthContextValue["deleteMyAccount"] = async (password) => {
    if (!currentUser) return { ok: false, error: "No autenticado" };
    // Verificar contraseña antes
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: currentUser.email,
      password,
    });
    if (reauthError) return { ok: false, error: "Contraseña incorrecta" };

    const { error } = await supabase.rpc("delete_my_account");
    if (error) return { ok: false, error: error.message };
    await supabase.auth.signOut();
    setCurrentUser(null);
    return { ok: true };
  };

  const requestPasswordReset: AuthContextValue["requestPasswordReset"] = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return { ok: true };
  };

  const updatePasswordWithSession: AuthContextValue["updatePasswordWithSession"] = async (newPassword) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return { ok: true };
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        users,
        events,
        eventsLoaded,
        refreshEvents: loadEvents,
        loading,
        login,
        register,
        resendConfirmation,
        logout,
        deleteUser,
        promoteUser,
        createEvent,
        updateEvent,
        deleteEvent,
        uploadEventImage,
        updateProfile,
        uploadAvatar,
        removeAvatar,
        changePassword,
        changeEmail,
        deleteMyAccount,
        requestPasswordReset,
        updatePasswordWithSession,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
};

// ─── Helpers públicos ───────────────────────────────────────────────────────
export const validateDocumentId = (doc: string) => {
  const clean = doc.replace(/[^\d]/g, "");
  return clean.length >= 7 && clean.length <= 8;
};

const MONTHS_ES = [
  "ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
  "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE",
];

export const formatEventDate = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS_ES[m - 1]} ${y}`;
};

export const compressImageToBlob = (
  file: File,
  maxWidth = 1200,
  quality = 0.85
): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("No se pudo procesar la imagen"));
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo crear la imagen"))),
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => reject(new Error("Imagen inválida"));
      img.src = ev.target?.result as string;
    };
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
    reader.readAsDataURL(file);
  });

// Traducción de mensajes comunes de Supabase Auth
function translateAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email o contraseña incorrectos";
  if (m.includes("user already registered")) return "Ya existe una cuenta con ese email";
  if (m.includes("email not confirmed")) return "Confirmá tu email antes de ingresar";
  if (m.includes("password should be at least")) return "La contraseña es muy corta";
  if (m.includes("rate limit")) return "Demasiados intentos, esperá un momento";
  // Falla del SMTP (Resend) al mandar confirmación, reseteo o cambio de email.
  if (m.includes("error sending") || m.includes("email address not authorized")) {
    return "No pudimos enviarte el email. Probá de nuevo en unos minutos o escribinos a odiseaoficialcolonia@gmail.com";
  }
  return msg;
}
