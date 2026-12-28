import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { X, Check, ChevronDown } from "lucide-react";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import PhoneInput from "./PhoneInput";
import AuthPromptStep from "./AuthPromptStep";
import { Link, useNavigate } from "react-router-dom";
import ModalShell from "./ModalShell";
import { useAuth } from "@/contexts/AuthContext";
import { normalizePhone, formatPhoneDisplay, usableDocumentId } from "@/lib/validators";
import { DEFAULT_COUNTRY_CODE } from "@/lib/locations";
import { CountryCode } from "libphonenumber-js";
import { PaymentAccount, fetchAccountForEvent } from "@/lib/paymentAccounts";
import { EventTicket, loteAgotado } from "@/lib/ticketTypes";
import {
  EventPromo,
  mejorDescuento,
  promoVigente,
  textoVencimiento,
} from "@/lib/ticketPromos";
import { useComisionTicketera, useTheme } from "@/contexts/ThemeContext";
import { precioConComision } from "@/lib/siteSettings";
import { buildPurchaseMessage } from "@/lib/purchaseMessage";
import type { CarritoRecuperado } from "@/lib/recuperarCarrito";
import { BeneficioVisto, descuentoBeneficio, fmtMomento, precioConBeneficio, verBeneficio } from "@/lib/beneficios";
import { generarCodigoPedido, guardarPedidoLocal, prepararPedidoWeb, registrarPedidoWeb } from "@/lib/pedidosWeb";
import { rastrear } from "@/lib/pixel";
import { Moneda, fmtSimple } from "@/lib/moneda";
import { esFiestaAparte } from "@/lib/fiestasAparte";
import { toast } from "sonner";
import {
  DATOS_CUENTA_VACIOS,
  DatosCuenta,
  faltaParaCuenta,
  partirNombre,
  recordarVolverA,
} from "@/lib/cuentaDesdePedido";

// Los campos de la cuenta van aparte: traen el catálogo de ciudades, que no
// tiene por qué bajar quien compra sin crear cuenta.
const CamposCuentaCompra = lazy(() => import("./CamposCuentaCompra"));

interface CompraEntradasProps {
  /**
   * Dónde se está dibujando.
   *
   * - `modal`: sobre el sitio, con velo y botón de cerrar. Lo usan las
   *   secciones de promos de la home.
   * - `pagina`: dentro de la página del evento, sin cáscara. Ahí un modal
   *   encima de una página que ya es de ese evento es un paso de más, y en una
   *   página a la que se llega desde un anuncio cada paso cuesta ventas.
   *
   * **Es un parámetro y no dos componentes** porque lo que está en juego es el
   * camino de la plata: las cantidades, los descuentos, el total y el armado
   * del mensaje tienen que salir del MISMO código. Dos copias que algún día
   * muestran números distintos es exactamente lo que no puede pasar.
   */
  modo?: "modal" | "pagina";
  /** Sólo en modo `modal`. */
  isOpen?: boolean;
  /** Sólo en modo `modal`. */
  onClose?: () => void;
  eventId?: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  tickets: EventTicket[];
  /** Promos de entrada del evento (v21). Vacío = sin promos. */
  promos?: EventPromo[];
  /**
   * Cuántos días tiene la fiesta (v26). 1 o ausente = evento suelto.
   *
   * Sólo sirve para rotular el ABONO ("vale para los 3 días"). No toca precios
   * ni cantidades: el abono se cobra como cualquier otra entrada.
   */
  diasDeLaFiesta?: number;
  /**
   * Nombre de una entrada que arranca con 1 elegida. La usa el mapa 3D: al
   * entrar caminando al VIP, la compra se abre con el VIP puesto. Es sólo el
   * valor inicial del contador: precio, descuentos y mensaje no cambian.
   */
  preseleccion?: string;
  /** Abrir el modal por encima del mapa 3D, que va a pantalla completa. */
  encima?: boolean;
  /**
   * El carrito abandonado que vuelve desde el link del mail (v60): arranca con
   * esas cantidades y con ESE número de pedido, así al enviar la base reemplaza
   * el carrito abandonado en vez de crear otro pedido.
   */
  recuperado?: CarritoRecuperado | null;
  /**
   * El código del beneficio para los que ya compraron (v68), que viene en el
   * link del mail (`?beneficio=…`). Se aplica sólo si el mail escrito es el del
   * código y hoy hay un tramo vigente: lo decide la base (`ver_beneficio`).
   */
  beneficio?: string | null;
}

type Step = "auth-prompt" | "purchase";

/** El cartel del beneficio (v68): qué descuento hay hoy y si ya se aplicó. */
const AvisoBeneficio = ({ b, pct }: { b: BeneficioVisto; pct: number }) => {
  const saludo = b.nombre ? `${b.nombre}, ` : "";
  let texto: React.ReactNode;
  if (b.porcentaje === null) {
    texto = b.proximoPorcentaje
      ? <>Tu beneficio de <b>{b.proximoPorcentaje}% OFF</b> arranca el {fmtMomento(b.proximoDesde)}.</>
      : <>Este beneficio ya terminó. Igual podés comprar al precio de la web.</>;
  } else if (pct > 0) {
    texto = (
      <>
        <b>{saludo}ya tenés tu {pct}% OFF aplicado</b> por haber comprado antes. Vale hasta el {fmtMomento(b.hasta)}
        {b.proximoPorcentaje ? `; después, ${b.proximoPorcentaje}% OFF` : ""}.
      </>
    );
  } else if (b.coincide === false) {
    texto = (
      <>
        <b>Tu {b.porcentaje}% OFF</b> se aplica comprando con el mismo mail con el que compraste antes (al que te
        llegó el link).
      </>
    );
  } else {
    texto = (
      <>
        <b>{saludo}tenés {b.porcentaje}% OFF</b> por haber comprado antes. Poné el mail con el que compraste y se
        aplica solo.
      </>
    );
  }
  return (
    <div
      className={`rounded-lg border px-3 py-2 text-xs ${
        pct > 0 ? "border-celeste bg-celeste/15" : "border-celeste/40 bg-celeste/5"
      }`}
    >
      <p>{texto}</p>
    </div>
  );
};

const CompraEntradas = ({
  modo = "modal",
  isOpen = true,
  onClose,
  eventId,
  eventName,
  eventDate,
  eventLocation,
  tickets,
  promos = [],
  diasDeLaFiesta = 1,
  preseleccion,
  encima = false,
  recuperado = null,
  beneficio = null,
}: CompraEntradasProps) => {
  const { currentUser, events, register } = useAuth();
  // Moneda del evento (v48). Todo precio de esta pantalla, el total y el
  // mensaje salen de acá. Sin evento (no debería pasar) es pesos.
  const moneda: Moneda = (eventId ? events.find((e) => e.id === eventId)?.currency : undefined) ?? "UYU";
  const plata = (n: number) => fmtSimple(n, moneda);
  const navigate = useNavigate();
  // Arriba del "if (!isOpen) return null" de abajo, como el resto de los
  // hooks: puesto donde se usa cambiaria el orden de los hooks entre renders.
  const comisionTicketera = useComisionTicketera();
  const { theme } = useTheme();

  /**
   * En la página se entra derecho al formulario.
   *
   * El paso de "iniciá sesión o seguí como invitado" es un empujón a
   * registrarse, y en el modal está bien porque ahí la persona ya decidió
   * comprar. En la página del evento —que es a la que llega alguien desde un
   * anuncio— es una pared antes de ver siquiera el precio. El empujón no se
   * pierde: queda como una línea arriba del formulario.
   */
  const [step, setStep] = useState<Step>(modo === "pagina" ? "purchase" : "auth-prompt");

  const [quantities, setQuantities] = useState<{ [key: string]: number }>(() =>
    tickets.reduce(
      (acc, t) => ({
        ...acc,
        [t.name]: recuperado ? (recuperado.cantidades[t.name] ?? 0) : t.name === preseleccion ? 1 : 0,
      }),
      {}
    )
  );
  // El número del pedido recuperado, fijo desde que se abrió la página.
  const pedidoRecuperado = useRef(recuperado?.pedido ?? null);
  const [avisoRecuperado, setAvisoRecuperado] = useState(recuperado);

  const [country, setCountry] = useState(currentUser?.country ?? DEFAULT_COUNTRY_CODE);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
  });

  /**
   * Con sesión, los datos se muestran resumidos en vez de tres campos grandes.
   *
   * Ya los tenemos del perfil: repetirlos como formulario es pedirle a la
   * persona que revise algo que no tiene que tocar, y en una página a la que se
   * llega desde un anuncio cada pantalla de más cuesta ventas. Los que FALTAN
   * sí se muestran como campo, ahí mismo.
   *
   * Va acá arriba y no donde se usa: debajo está el `if (!isOpen) return null`,
   * y un hook después de un return temprano cambia el orden de los hooks entre
   * renders.
   */
  const [editandoDatos, setEditandoDatos] = useState(false);

  /**
   * El perfil vino SIN teléfono: se muestra el campo suelto.
   *
   * Se decide UNA vez, al cargar el perfil, y no mirando si el campo está
   * vacío en cada render. Mirándolo en cada render, el primer dígito lo dejaba
   * "no vacío", el campo se desmontaba y el teclado se cerraba: había que
   * tocar de nuevo por cada número.
   */
  const [telefonoSuelto, setTelefonoSuelto] = useState(false);

  /**
   * Sin sesión, antes de enviar se pregunta si quiere crear la cuenta para
   * seguir su pedido (v44: los pedidos se ven sólo con la cuenta). `null` =
   * todavía no contestó; con `true` aparecen los campos que faltan. Ver
   * `src/lib/cuentaDesdePedido.ts`.
   */
  const [quiereCuenta, setQuiereCuenta] = useState<boolean | null>(null);
  const [datosCuenta, setDatosCuenta] = useState<DatosCuenta>(DATOS_CUENTA_VACIOS);

  // Cuenta de cobro del evento (la carga el admin desde el panel).
  const [account, setAccount] = useState<PaymentAccount | null>(null);

  /**
   * Número del pedido que se registra al tocar "Enviar" (v40). Uno por
   * apertura: si la persona toca dos veces, o vuelve y cambia el carrito, es el
   * MISMO pedido y la base lo reemplaza en vez de duplicarlo.
   */
  const codigoPedido = useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen) return;
    codigoPedido.current = pedidoRecuperado.current ?? generarCodigoPedido();
    prepararPedidoWeb();
  }, [isOpen, currentUser]);

  // Si el user ya está logueado, saltamos el prompt y prellenamos
  useEffect(() => {
    if (!isOpen) return;
    if (currentUser) {
      setStep("purchase");
      setTelefonoSuelto(!currentUser.phone);
      setCountry(currentUser.country ?? DEFAULT_COUNTRY_CODE);
      setFormData({
        name: `${currentUser.firstName} ${currentUser.lastName}`,
        email: currentUser.email,
        phone: currentUser.phone
          ? formatPhoneDisplay(currentUser.phone).replace(/^\+\d+\s*/, "")
          : "",
      });
    } else if (modo === "modal") {
      setStep("auth-prompt");
    }
    // `modo` no va en las dependencias: no cambia en la vida de un montaje, y
    // ponerlo sugeriría que este efecto reacciona a él.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentUser]);

  // Datos de transferencia del evento. Si el evento no tiene cuenta (o falla la
  // consulta) no inventamos nada: se oculta el bloque y se pide por WhatsApp.
  useEffect(() => {
    if (!isOpen || !eventId) {
      setAccount(null);
      return;
    }
    let active = true;
    fetchAccountForEvent(eventId).then((acc) => {
      if (active) setAccount(acc);
    });
    return () => {
      active = false;
    };
  }, [isOpen, eventId]);

  /**
   * El "ahora" contra el que se miran las promos (v24), refrescado cada 30 s
   * mientras el modal está abierto. Sin esto, una promo que vence con el modal
   * abierto se seguiría aplicando en el total y en el mensaje. 30 s y no 1 s:
   * acá el vencimiento se muestra en minutos, y cada tic recalcula el carrito.
   */
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!isOpen) return;
    setAhora(Date.now());
    const id = window.setInterval(() => setAhora(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  /**
   * El beneficio del link (v68). Se vuelve a preguntar cuando cambia el mail
   * (medio segundo después de dejar de escribir) y cuando termina el tramo de
   * hoy, así a la medianoche pasa solo del 30% al 20%.
   */
  const [benef, setBenef] = useState<BeneficioVisto | null>(null);
  const [emailBenef, setEmailBenef] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setEmailBenef(formData.email.trim().toLowerCase()), 500);
    return () => window.clearTimeout(id);
  }, [formData.email]);
  const cambioTramo = [benef?.hasta, benef?.proximoDesde].filter(
    (t): t is string => !!t && Date.parse(t) <= ahora
  ).length;
  useEffect(() => {
    if (!isOpen || !beneficio || !eventId) {
      setBenef(null);
      return;
    }
    let vivo = true;
    verBeneficio(beneficio, eventId, emailBenef).then((b) => {
      if (vivo) setBenef(b);
    });
    return () => {
      vivo = false;
    };
  }, [isOpen, beneficio, eventId, emailBenef, cambioTramo]);

  if (!isOpen) return null;

  const cerrar = () => onClose?.();

  const updateQuantity = (ticketName: string, change: number) => {
    setQuantities((prev) => ({
      ...prev,
      [ticketName]: Math.max(0, prev[ticketName] + change),
    }));
  };

  const getSelectedTickets = () => tickets.filter((t) => quantities[t.name] > 0);

  /**
   * Cada tipo de entrada con su promo ya resuelta.
   *
   * Se calcula una sola vez y de acá salen las tres cosas que tienen que dar lo
   * mismo: lo que se ve en pantalla, el TOTAL y el mensaje de WhatsApp. Antes
   * el total se recalculaba en dos lugares; con descuentos de por medio eso es
   * pedir que algún día muestren números distintos.
   */
  // El beneficio del link (v68), si es del mail escrito y hoy vale.
  const pctBeneficio = benef?.coincide && benef.porcentaje ? benef.porcentaje : 0;
  const lineas = tickets.map((t) => {
    const qty = quantities[t.name] ?? 0;
    const bruto = t.price * qty;
    const promo = qty > 0 ? mejorDescuento(promos, t.ticketTypeId, t.price, qty, ahora) : null;
    // Beneficio y promo no se suman: gana el que más descuenta (como dos promos, v21).
    const montoBeneficio = qty > 0 && pctBeneficio ? descuentoBeneficio(t.price, qty, comisionTicketera, pctBeneficio) : 0;
    const usaBeneficio = montoBeneficio > (promo?.monto ?? 0);
    const d = usaBeneficio ? null : promo;
    return {
      ticket: t,
      qty,
      bruto,
      descuento: d,
      beneficio: usaBeneficio ? montoBeneficio : 0,
      subtotal: bruto - (usaBeneficio ? montoBeneficio : (d?.monto ?? 0)),
      // Lo que costaría en una ticketera: el número tachado. Es COSMÉTICO
      // —no entra en el total ni en el mensaje de WhatsApp, que siguen
      // saliendo de `subtotal`— y se calcula por unidad y se multiplica (y no
      // al revés) para que la cuenta del total coincida exactamente con lo que
      // dice cada fila: redondear la suma puede dar un peso de diferencia con
      // la suma de los redondeos.
      conComision: precioConComision(t.price, comisionTicketera) * qty,
    };
  });

  const total = lineas.reduce((acc, l) => acc + l.subtotal, 0);
  const ahorro = lineas.reduce((acc, l) => acc + (l.descuento?.monto ?? 0) + l.beneficio, 0);
  const usaBeneficio = lineas.some((l) => l.beneficio > 0);
  /** Lo que esta misma compra costaría en una ticketera. 0 si no hay
   *  comisión configurada, o sea si no hay que tachar nada. */
  const totalConComision =
    comisionTicketera > 0 ? lineas.reduce((acc, l) => acc + l.conComision, 0) : 0;

  /**
   * El número que va tachado al lado del total, y el ahorro que se muestra.
   *
   * `totalConComision` sale del BRUTO con la comisión encima, así que cubre
   * las dos cosas de una: la comisión que acá no se cobra y las promos de v21.
   * Sin comisión configurada se cae al comportamiento de siempre —tachar sólo
   * cuando hay promo— y entonces no cambia nada de lo que ya existía.
   */
  const totalTachado =
    totalConComision > 0 ? totalConComision : ahorro > 0 ? total + ahorro : 0;
  const ahorroMostrado = totalTachado > 0 ? totalTachado - total : 0;

  /** Promos vigentes de un tipo, para mostrarlas aunque todavía no se apliquen. */
  const promosDe = (ticketTypeId: string) =>
    promos.filter((p) => p.ticketTypeId === ticketTypeId && promoVigente(p, ahora));

  const buildMessage = () => {
    const selected = getSelectedTickets();
    if (selected.length === 0) return null;

    const phoneE164 = normalizePhone(formData.phone, country as CountryCode);
    if (!phoneE164) return null;

    // El formato vive en @/lib/purchaseMessage, al lado del parser que lo lee
    // en el panel para cargar la entrega. No armar el texto acá.
    return buildPurchaseMessage({
      fullName: formData.name,
      email: formData.email,
      phoneE164,
      documentId: usableDocumentId(currentUser?.documentId),
      eventName,
      eventDate,
      // Los subtotales salen de `lineas`, ya con la promo descontada, así que
      // los ítems del mensaje suman el TOTAL y el importador del panel no
      // necesita saber nada de promos para que la cuenta cierre.
      items: selected.map((t) => {
        const l = lineas.find((x) => x.ticket.name === t.name)!;
        return { name: t.name, qty: l.qty, price: t.price, subtotal: l.subtotal };
      }),
      promos: lineas
        .filter((l) => l.descuento)
        .map((l) => ({
          label: l.descuento!.promo.name,
          ticketName: l.ticket.name,
          monto: l.descuento!.monto,
        })),
      beneficios: lineas
        .filter((l) => l.beneficio > 0)
        .map((l) => ({
          label: `${benef?.beneficio || "Beneficio"} ${pctBeneficio}%`,
          ticketName: l.ticket.name,
          monto: l.beneficio,
        })),
      total,
      currency: moneda,
      account,
      // Sin evento no hay pedido que registrar, y entonces tampoco número.
      orderCode: eventId ? codigoPedido.current : null,
    });
  };

  /** Abre WhatsApp y registra el pedido. Devuelve si se envió. */
  const handleSubmit = (e?: React.MouseEvent<HTMLButtonElement>, conCuenta = false): boolean => {
    if (!formData.name.trim() || !formData.email.trim() || !formData.phone.trim()) {
      toast.error("Completá tus datos");
      return false;
    }
    const phoneE164 = normalizePhone(formData.phone, country as CountryCode);
    if (!phoneE164) {
      toast.error("Teléfono inválido");
      return false;
    }
    const message = buildMessage();
    if (!message) return false;
    const url = `https://wa.me/59892592179?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
    // Año Nuevo: confeti dorado desde el botón. Va DESPUÉS de abrir WhatsApp
    // para no demorar ni un cuadro lo que importa; en el celular casi no se
    // llega a ver porque se abre la app, en la compu sí.
    if (theme === "anio-nuevo" && e) {
      const r = e.currentTarget.getBoundingClientRect();
      void import("@/efectos/motorEfectos").then(({ estallido }) =>
        estallido(r.left + r.width / 2, r.top + r.height / 2)
      );
    }
    // El pedido "por confirmar" (v40) sale DESPUÉS de abrir WhatsApp: esperar
    // la respuesta antes haría que el celular bloquee la ventana nueva. Si no
    // se guarda, el staff carga la venta a mano como siempre.
    if (eventId && codigoPedido.current) {
      const codigo = codigoPedido.current;
      // Queda en "Mis pedidos" de este navegador, aunque no tenga cuenta (v44).
      guardarPedidoLocal(codigo);
      // Al volver de WhatsApp, el cliente tiene a mano dónde seguir su pedido
      // (v43). El link también va en el mensaje que mandó.
      // Con cuenta nueva el aviso es otro: el de confirmar el mail.
      if (!conCuenta) toast.success(`Tu pedido es el #${codigo}`, {
        description: "Mandanos el comprobante por WhatsApp. Podés ver en qué está tu pedido cuando quieras.",
        duration: 15000,
        action: { label: "Ver pedido", onClick: () => window.location.assign(`/pedido/${codigo}`) },
      });
      void registrarPedidoWeb({
        code: codigoPedido.current,
        eventId,
        fullName: formData.name,
        email: formData.email,
        phoneE164,
        documentId: usableDocumentId(currentUser?.documentId),
        lines: lineas
          .filter((l) => l.qty > 0)
          .map((l) => ({
            ticketTypeId: l.ticket.ticketTypeId,
            quantity: l.qty,
            unitPrice: l.ticket.price,
            promoId: l.descuento?.promo.promoId ?? null,
          })),
        total,
        beneficio: usaBeneficio ? beneficio : null,
      });
    }
    // Píxel de Meta: la compra se cierra por WhatsApp, así que no hay un
    // "Purchase" real que medir. Mandar el mensaje es el momento de mayor
    // intención, y es lo que se le da a Meta para optimizar los anuncios.
    // `total` ya viene con las promos aplicadas.
    const evento = eventId ? events.find((e) => e.id === eventId) : undefined;
    rastrear(
      "Lead",
      {
        content_name: eventName,
        ...(evento ? { content_ids: [evento.slug] } : {}),
        content_type: "product",
        value: total,
        currency: moneda,
      },
      evento && esFiestaAparte(evento) ? "web+expo" : "web"
    );
    // `cerrar` y no `onClose()`: en la página del evento no hay `onClose`, y
    // llamarlo tiraba un error después de cada envío (no se veía porque era lo
    // último; con la cuenta, cortaba el registro que viene después).
    cerrar();
    return true;
  };

  /**
   * "Crear cuenta y enviar": WhatsApp se abre PRIMERO, en este mismo toque, y
   * la cuenta se crea después en paralelo (si se esperara al registro, el
   * celular bloquearía la ventana). Si el registro falla el pedido ya salió:
   * sólo se avisa, y quien ya tenía cuenta va a ingresar.
   */
  const crearCuentaYEnviar = (e: React.MouseEvent<HTMLButtonElement>) => {
    const falta = faltaParaCuenta(datosCuenta, formData.name, country);
    if (falta) {
      toast.error(falta);
      return;
    }
    const phoneE164 = normalizePhone(formData.phone, country as CountryCode);
    const codigo = eventId ? codigoPedido.current : null;
    const email = formData.email.trim();
    if (!phoneE164 || !handleSubmit(e, true)) return;

    const volverA = codigo ? `/pedido/${codigo}` : "/pedidos";
    recordarVolverA(volverA);
    void register({
      ...partirNombre(formData.name),
      birthDate: datosCuenta.birthDate,
      documentId: datosCuenta.documentId.replace(/\D/g, ""),
      email,
      password: datosCuenta.password,
      phone: phoneE164,
      country,
      state: datosCuenta.state.trim(),
      city: datosCuenta.city.trim(),
    }).then((r) => {
      if (r.ok) {
        toast.success("Revisá tu email para activar tu cuenta", {
          description: `Te mandamos un link a ${email}. Al confirmarla vas a ver tu pedido${codigo ? ` #${codigo}` : ""}.`,
          duration: 20000,
        });
        return;
      }
      // Ya tenía cuenta (por email o por documento): con ingresar alcanza,
      // porque el pedido es de su mismo email.
      const yaTiene = /ya existe/i.test(r.error ?? "");
      toast.error(yaTiene ? "Ya tenés una cuenta" : "Tu pedido se envió, pero no pudimos crear la cuenta", {
        // El documento puede ser de otro por un error de tipeo: se dice cuál chocó.
        description: yaTiene
          ? `${r.error}. Si es tuya, ingresá con el email del pedido y lo vas a ver en "Mis pedidos".`
          : r.error,
        duration: 20000,
        action: yaTiene
          ? { label: "Ingresar", onClick: () => navigate("/login", { state: { from: volverA } }) }
          : undefined,
      });
    });
  };

  const hasSelectedTickets = getSelectedTickets().length > 0;
  const datosCompletos =
    !!formData.name.trim() && !!formData.email.trim() && !!formData.phone.trim();
  const isFormValid = datosCompletos && hasSelectedTickets;

  /**
   * Por qué el botón está apagado, en castellano.
   *
   * Antes quedaba gris y la pantalla no decía nada: el caso real que lo destapó
   * fue el de alguien con sesión iniciada **sin teléfono en el perfil** — los
   * otros dos campos venían llenos, así que el formulario se veía completo y el
   * botón no andaba. Un botón apagado sin motivo es un callejón sin salida.
   */
  const faltaPara = (() => {
    if (!hasSelectedTickets) return "Elegí al menos una entrada";
    const faltan: string[] = [];
    if (!formData.name.trim()) faltan.push("tu nombre");
    if (!formData.email.trim()) faltan.push("tu email");
    if (!formData.phone.trim()) faltan.push("tu teléfono");
    if (faltan.length === 0) return null;
    // "tu nombre, tu email y tu teléfono" — la última coma pasa a "y".
    return `Falta ${faltan.join(", ").replace(/, ([^,]*)$/, " y $1")}`;
  })();

  const datosResumidos = Boolean(currentUser) && !editandoDatos;

  // Crear la cuenta en la compra: sólo sin sesión y con el pedido completo.
  const preguntaCuenta = !currentUser && isFormValid && quiereCuenta === null;
  const conCuenta = !currentUser && quiereCuenta === true;
  const faltaCuenta = conCuenta ? faltaParaCuenta(datosCuenta, formData.name, country) : null;

  /**
   * Modo compacto: todo el flujo tiene que entrar en UNA pantalla, sin scroll.
   *
   * Es lo que pidió el autor para la página del evento. La cuenta, en un
   * teléfono de 375×812 (quedan 743 px bajo el header): el layout anterior
   * sumaba ~1400 px. Acá se recorta cada bloque —filas de entrada en una sola
   * línea, campos más bajos, los datos de la transferencia plegados— hasta
   * ~580 px con dos tipos de entrada.
   *
   * **Tiene un techo**: con ~6 tipos de entrada vuelve a no entrar. Es el
   * precio de esta decisión frente a hacerlo en pasos, que escalaba sin
   * límite.
   */
  const compacto = modo === "pagina";

  const claseCuerpo = compacto
    ? "space-y-4"
    : "flex-1 space-y-6 overflow-y-auto p-4 sm:space-y-8 sm:p-6";
  /**
   * En el modal el pie va FIJO; en la página, no.
   *
   * En el modal es un hijo flex que no se encoge, y tiene que serlo: el panel
   * tiene alto fijo y el cuerpo scrollea adentro, así que si el total viviera
   * al final del contenido quedaría debajo del pliegue (§6.5).
   *
   * En la página se intentó con `sticky bottom-0` y **no funciona**: el pie es
   * el último hijo de su contenedor, así que no hay rango donde pegarse —
   * sticky necesita contenido debajo dentro del mismo contenedor—. Medido:
   * quedaba 47 px por debajo del viewport. Y hacerlo `fixed` sería peor,
   * porque chocaría con la barra de `AvisoCiudad`, que también es fija abajo.
   *
   * Igual acá no hace falta: en una página, bajar hasta el final de un
   * formulario para ver el total y enviar es lo que todo el mundo espera. El
   * problema de §6.5 era de una hoja de alto fijo, no de una página.
   */
  const clasePie =
    modo === "modal"
      ? "flex-shrink-0 space-y-3 border-t border-border bg-background p-4 sm:p-6"
      : "mt-3 space-y-2 border-t border-border pt-3";
  const contenido = (
    <>
      {/*
        Encabezado FIJO. Antes era `sticky` dentro del panel que scrolleaba, con
        `p-6` y el título en `text-2xl`: medido en un celular de 360 px se comía
        157 px, el 23% del modal, y un nombre largo de evento lo hacía crecer
        todavía más. Ahora es un hijo flex que no se encoge, y las medidas suben
        recién en `sm:`.
      */}
      {modo === "modal" && (
      <div className="flex flex-shrink-0 items-start justify-between gap-3 border-b border-border p-4 sm:p-6">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight sm:text-2xl">{eventName}</h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            {eventDate} • {eventLocation}
          </p>
        </div>
        <button
          onClick={onClose}
          // 44x44 es el mínimo táctil de las guías de accesibilidad; venía de
          // 40x40, que en un pulgar se falla.
          className="-mr-2 -mt-1 flex h-11 w-11 flex-shrink-0 items-center justify-center transition-colors hover:bg-muted"
          aria-label="Cerrar"
        >
          <X className="h-6 w-6" />
        </button>
      </div>
      )}

      {step === "auth-prompt" ? (
        <div className="flex-1 overflow-y-auto">
          <AuthPromptStep
            subtitle="Si ya tenés cuenta, tus datos se completan solos. Si no, podés continuar como invitado."
            loginHint="Acelera la compra: tus datos se completan solos"
            registerHint="Te lleva un minuto y queda guardado para próximas compras"
            onContinue={() => setStep("purchase")}
          />
        </div>
      ) : (
        <>
          {/* El cuerpo es lo ÚNICO que scrollea. */}
          <div
            className={claseCuerpo}
            style={{ fontFamily: "Inter, sans-serif", letterSpacing: "normal" }}
          >
            {avisoRecuperado && (
              <div className="flex items-start gap-2 rounded-lg border border-celeste/40 bg-celeste/10 px-3 py-2 text-xs">
                <p className="min-w-0 flex-1">
                  <b>Retomamos tu pedido #{avisoRecuperado.pedido}.</b>{" "}
                  {Object.keys(avisoRecuperado.cantidades).length > 0
                    ? "Revisá las entradas, completá tus datos y tocá Enviar."
                    : "Elegí tus entradas, completá tus datos y tocá Enviar."}
                  {avisoRecuperado.faltan > 0 && " Alguna de las que habías elegido ya no está a la venta."}
                </p>
                <button
                  type="button"
                  onClick={() => setAvisoRecuperado(null)}
                  className="-my-1 -mr-1 flex h-8 w-8 flex-shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
                  aria-label="Cerrar aviso"
                >
                  ×
                </button>
              </div>
            )}
            {benef && (
              <AvisoBeneficio b={benef} pct={pctBeneficio} />
            )}
            {/* Banner usuario logueado */}
            {!currentUser && modo === "pagina" && (
              // Reemplaza al paso de autenticación que el modal muestra antes:
              // invita a entrar sin bloquear la compra.
              <p className="truncate text-[11px] text-muted-foreground">
                ¿Tenés cuenta?{" "}
                <Link to="/login" className="font-semibold text-foreground underline underline-offset-2">
                  Iniciá sesión
                </Link>{" "}
                y se completan solos.
              </p>
            )}
            {currentUser &&
              (compacto ? (
                // Una línea: en modo compacto una caja de 60 px para decir algo
                // que la persona ya sabe es espacio que le falta al formulario.
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Check className="h-3.5 w-3.5 flex-shrink-0" />
                  Conectado como{" "}
                  <span className="font-semibold text-foreground">{currentUser.firstName}</span>
                </p>
              ) : (
                <div className="flex items-center gap-3 border border-border bg-secondary/40 p-3">
                  <Check className="h-4 w-4 flex-shrink-0 text-foreground" />
                  <p className="text-xs text-muted-foreground">
                    Conectado como{" "}
                    <span className="font-semibold text-foreground">{currentUser.firstName}</span>.
                    Tus datos ya están cargados.
                  </p>
                </div>
              ))}

            {/* Ticket Selection */}
            <div>
              <h3
                className={
                  compacto
                    ? "mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                    : "mb-3 text-base font-medium sm:mb-4 sm:text-lg"
                }
              >
                {compacto ? "Entradas" : "Seleccionar entradas"}
              </h3>
              <div className={compacto ? "space-y-2" : "space-y-3"}>
                {tickets.map((ticket) => {
                  // Lo que costaría en una ticketera, por UNIDAD. El del
                  // total se arma sumando `l.conComision` de cada línea, así
                  // los dos números cierran.
                  const conComision = precioConComision(ticket.price, comisionTicketera);
                  // El ABONO (v28) vale para todos los días. Se dice acá y no
                  // sólo en el nombre del tipo: el comprador está mirando la
                  // página de UN día y tiene que entender que esto no es de
                  // ese día. Con un solo día no se muestra nada: ahí "abono"
                  // no significa nada distinto de una entrada.
                  const rotuloAbono =
                    ticket.isAbono && diasDeLaFiesta > 1
                      ? `Vale para los ${diasDeLaFiesta} días`
                      : null;
                  return (
                  <div
                    key={ticket.name}
                    // En celular el nombre va arriba y el contador abajo: con
                    // los dos en la misma fila, un nombre como "Backstage +23"
                    // se partía en dos líneas contra el contador.
                    // Compacto: nombre y contador SIEMPRE en la misma línea,
                    // con el nombre truncado. §6.5 los apilaba en celular para
                    // que un nombre largo no se partiera contra el contador;
                    // acá se resuelve truncando, que cuesta 0 px de alto.
                    className={
                      compacto
                        ? "flex items-center justify-between gap-3 border border-border p-2.5 transition-colors hover:bg-muted/50"
                        : "flex flex-col gap-3 border border-border p-3 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                    }
                  >
                    <div className="min-w-0 flex-1">
                      {/*
                        El número tachado es lo que esa entrada costaría en
                        una TICKETERA, que le suma su comisión por servicio.
                        Acá no se cobra, y eso es lo que dice el cartel
                        "15% OFF". Es cosmético —no entra en el total ni en el
                        mensaje— pero tiene que estar: el precio de comparación
                        es lo que hace entendible el porcentaje que se anuncia.

                        Va ANTES del precio real y más chico, que es el orden
                        en que se lee: primero lo que se tacha, después lo que
                        se paga.
                      */}
                      {compacto ? (
                        <p className="flex items-baseline gap-2 leading-tight">
                          <span className="truncate font-medium">{ticket.name}</span>
                          <span className="flex flex-shrink-0 items-baseline gap-1.5 text-sm">
                            {conComision > 0 && (
                              <span className="text-xs text-muted-foreground line-through tabular-nums">
                                {plata(conComision)}
                              </span>
                            )}
                            <span className="text-muted-foreground">{plata(ticket.price)}</span>
                          </span>
                        </p>
                      ) : (
                        <>
                          <p className="font-medium leading-tight">{ticket.name}</p>
                          <p className="flex items-baseline gap-1.5 text-sm text-muted-foreground">
                            {conComision > 0 && (
                              <span className="text-xs line-through tabular-nums">
                                {plata(conComision)}
                              </span>
                            )}
                            <span>{plata(ticket.price)}</span>
                          </p>
                        </>
                      )}
                      {rotuloAbono && (
                        <p className="mt-0.5 text-[11px] font-bold uppercase tracking-wide text-celeste-deep">
                          {rotuloAbono}
                        </p>
                      )}
                      {/* Lote con cupo automático (v43): agotado, o las últimas. */}
                      {loteAgotado(ticket) ? (
                        <p className="mt-0.5 text-[11px] font-bold uppercase tracking-wide text-charrua">
                          Agotado
                        </p>
                      ) : ticket.quedan !== undefined && ticket.quedan <= 20 ? (
                        <p className="mt-0.5 text-[11px] font-semibold text-charrua">
                          {ticket.quedan === 1 ? "Queda 1" : `Quedan ${ticket.quedan}`}
                        </p>
                      ) : null}
                      {/* La descripción del tipo de entrada se cae en compacto:
                          son ~18 px por fila para un texto que casi siempre
                          repite el nombre ("Acceso general al evento"). */}
                      {ticket.description && !compacto && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {ticket.description}
                        </p>
                      )}
                      {/*
                        La promo se muestra ANTES de que se aplique: si sólo
                        apareciera al llegar a la cantidad, nadie se enteraría de
                        que existe y nunca la usaría. Se nombra la etiqueta que
                        escribió el admin ("2x1") — nunca el mecanismo interno
                        ("cada 2, 1 al 100%"), que no le dice nada al cliente.
                      */}
                      {pctBeneficio > 0 && (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-celeste px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent-foreground">
                          {pctBeneficio}% OFF · {plata(precioConBeneficio(ticket.price, comisionTicketera, pctBeneficio))} c/u
                        </p>
                      )}
                      {promosDe(ticket.ticketTypeId).map((p) => {
                        const l = lineas.find((x) => x.ticket.name === ticket.name);
                        const aplicada = l?.descuento?.promo.promoId === p.promoId;
                        const vence = textoVencimiento(p.endsAt, ahora);
                        // Si se piden más entradas de las que quedan en promo,
                        // hay que decirlo: si no, el total "no cierra" y parece
                        // un error del sitio.
                        const excede =
                          aplicada && p.remaining !== undefined && (l?.qty ?? 0) > p.remaining;
                        return (
                          <div key={p.id} className="mt-1.5">
                            <p
                              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                                aplicada
                                  ? "bg-celeste text-accent-foreground"
                                  : "border border-celeste/40 text-celeste-deep"
                              }`}
                            >
                              {p.name}
                              {p.kind === "precio_especial" && p.specialPrice !== undefined
                                ? ` · ${plata(p.specialPrice)}`
                                : ""}
                              {aplicada && l?.descuento ? ` · −${plata(l.descuento.monto)}` : ""}
                            </p>
                            {(vence || p.remaining !== undefined) && (
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {[
                                  vence,
                                  p.remaining !== undefined
                                    ? `Quedan ${p.remaining} en promo`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                            {excede && (
                              <p className="mt-0.5 text-[11px] font-medium text-foreground">
                                La promo cubre {p.remaining} entrada
                                {p.remaining === 1 ? "" : "s"}; el resto va a precio normal.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-shrink-0 items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(ticket.name, -1)}
                        className="flex h-11 w-11 items-center justify-center border border-border text-lg transition-colors hover:bg-foreground hover:text-background disabled:opacity-40"
                        disabled={quantities[ticket.name] === 0}
                        aria-label={`Quitar una entrada ${ticket.name}`}
                      >
                        −
                      </button>
                      <span
                        className="w-8 text-center text-lg font-medium tabular-nums"
                        aria-live="polite"
                      >
                        {quantities[ticket.name]}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(ticket.name, 1)}
                        // Sin más lugar en el lote (v43): ni agotado ni pasarse del cupo.
                        disabled={
                          loteAgotado(ticket) ||
                          (ticket.quedan !== undefined && quantities[ticket.name] >= ticket.quedan)
                        }
                        className="flex h-11 w-11 items-center justify-center border border-border text-lg transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
                        aria-label={`Agregar una entrada ${ticket.name}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>

            {/* Form */}
            {hasSelectedTickets && (
              <div>
                {!compacto && (
                  <h3 className="mb-3 text-base font-medium sm:mb-4 sm:text-lg">Tus datos</h3>
                )}
                {datosResumidos && (
                  <div className="mb-4 flex items-start justify-between gap-3 border border-border bg-secondary/30 p-3">
                    <div className="min-w-0 text-sm">
                      {formData.name.trim() && (
                        <p className="truncate font-medium">{formData.name}</p>
                      )}
                      {formData.email.trim() && (
                        <p className="truncate text-xs text-muted-foreground">{formData.email}</p>
                      )}
                      {formData.phone.trim() ? (
                        <p className="text-xs text-muted-foreground">{formData.phone}</p>
                      ) : (
                        <p className="text-xs font-semibold text-charrua">Falta tu teléfono</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditandoDatos(true)}
                      className="flex-shrink-0 text-xs font-semibold uppercase tracking-wider underline underline-offset-2 hover:text-celeste-deep"
                    >
                      Editar
                    </button>
                  </div>
                )}

                {/* El teléfono suelto: es el que más falta en los perfiles, y
                    sin él el botón no se habilita. Aparece acá mismo para no
                    obligar a entrar en "Editar" por un solo campo. */}
                {datosResumidos && telefonoSuelto && (
                  <div className="mb-4">
                    <label className={compacto ? "mb-0.5 block text-[10px] uppercase tracking-wider text-muted-foreground" : "mb-2 block text-sm font-medium"}>Teléfono *</label>
                    <PhoneInput
                      country={country}
                      value={formData.phone}
                      onCountryChange={setCountry}
                      onChange={(v) => setFormData({ ...formData, phone: v })}
                      autoComplete="tel"
                    />
                  </div>
                )}

                <div className={datosResumidos ? "hidden" : compacto ? "space-y-2" : "space-y-4"}>
                  <div>
                    <label className={compacto ? "mb-0.5 block text-[10px] uppercase tracking-wider text-muted-foreground" : "mb-2 block text-sm font-medium"} htmlFor="compra-nombre">
                      Nombre completo *
                    </label>
                    <input
                      id="compra-nombre"
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      // text-base = 16px. Por debajo de eso Safari de iOS hace
                      // zoom al enfocar el campo y descoloca todo el modal.
                      className={`w-full border border-border bg-background text-base transition-colors focus:border-foreground focus:outline-none ${compacto ? "px-2.5 py-2" : "p-3"}`}
                      placeholder="Tu nombre completo"
                      autoComplete="name"
                    />
                  </div>
                  <div>
                    <label className={compacto ? "mb-0.5 block text-[10px] uppercase tracking-wider text-muted-foreground" : "mb-2 block text-sm font-medium"} htmlFor="compra-email">
                      Email *
                    </label>
                    <input
                      id="compra-email"
                      type="email"
                      inputMode="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className={`w-full border border-border bg-background text-base transition-colors focus:border-foreground focus:outline-none ${compacto ? "px-2.5 py-2" : "p-3"}`}
                      placeholder="tu@email.com"
                      autoComplete="email"
                    />
                  </div>
                  <div>
                    <label className={compacto ? "mb-0.5 block text-[10px] uppercase tracking-wider text-muted-foreground" : "mb-2 block text-sm font-medium"}>Teléfono *</label>
                    <PhoneInput
                      country={country}
                      value={formData.phone}
                      onCountryChange={setCountry}
                      onChange={(v) => setFormData({ ...formData, phone: v })}
                      autoComplete="tel"
                    />
                  </div>
                </div>
              </div>
            )}

            {hasSelectedTickets && !currentUser && quiereCuenta && (
              <Suspense fallback={null}>
                <CamposCuentaCompra
                  datos={datosCuenta}
                  onChange={setDatosCuenta}
                  email={formData.email.trim()}
                  country={country}
                  onCountryChange={setCountry}
                  compacto={compacto}
                />
              </Suspense>
            )}

            {/*
              Datos para transferencia.

              **No depende de `isFormValid`, y va PLEGADO.** Antes aparecía —y
              encima expandido en el modal— justo cuando se completaba el
              último campo, que para alguien sin cuenta es el teléfono: medido,
              al primer dígito el contenido crecía **337 px de golpe** (576 →
              913) debajo del dedo. En un celular, con el teclado abierto y el
              navegador reacomodando el scroll, eso se siente como que el campo
              "te cortó" — fue lo que reportó el autor.

              Plegado y siempre presente, el alto no cambia mientras se escribe
              y además el comprador puede ver a dónde transfiere ANTES de
              cargar sus datos, que es cuando quiere saberlo. El bloque entero
              viaja igual en el mensaje de WhatsApp.
            */}
            {hasSelectedTickets && (
              <details className="group space-y-3 border border-border bg-secondary/30 p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-base font-medium">
                  Datos para transferencia
                  <ChevronDown className="h-4 w-4 flex-shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                {account ? (
                  <div className="space-y-1 text-sm">
                    <p className="font-medium">{account.holderName}</p>
                    {/* break-words: un número de cuenta largo desbordaba el
                        modal a lo ancho en celular. */}
                    <p className="break-words text-muted-foreground">
                      Nro de cuenta {account.accountNumber}
                    </p>
                    <p className="text-muted-foreground">BANCO {account.bank}</p>
                    {account.accountType && (
                      <p className="text-muted-foreground">{account.accountType}</p>
                    )}
                    {account.documentId && (
                      <p className="break-words text-muted-foreground">
                        Documento del titular {account.documentId}
                      </p>
                    )}
                    {account.notes && (
                      <p className="pt-1 text-muted-foreground">{account.notes}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Te pasamos los datos de la cuenta por WhatsApp al enviar el mensaje.
                  </p>
                )}
                <div className="mt-4 border-t border-border/50 pt-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    <strong>Importante:</strong> Transfiere el monto total de{" "}
                    <strong>{plata(total)}</strong> a la cuenta indicada. Si te equivocas con el monto,
                    nos pondremos en contacto contigo: si es menor no enviaremos las entradas, y
                    si es mayor devolveremos el dinero en un plazo de 90 días.
                  </p>
                </div>
                <div className="mt-3 border-t border-border/50 pt-3">
                  <p className="text-xs text-muted-foreground">
                    📎 <strong>No olvides adjuntar el comprobante de transferencia</strong> (foto
                    o PDF) cuando envíes el mensaje de WhatsApp.
                  </p>
                </div>
              </details>
            )}
          </div>

          {/*
            Pie FIJO con el total y el botón.

            Antes los dos vivían al final del contenido que scrollea, así que en
            un celular quedaban debajo del pliegue: había que bajar hasta el
            fondo para ver cuánto se estaba por pagar y para poder enviar. En un
            flujo que cobra plata, el total y el CTA tienen que estar siempre a
            la vista. El `env(safe-area-inset-bottom)` lo despega de la barra de
            gestos del iPhone.
          */}
          <div
            className={clasePie}
            style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
          >
            {hasSelectedTickets && (
              <div className="flex items-center justify-between">
                {/* El ahorro va junto al total y no arriba: es el número que
                    convence, y arriba se lo come el scroll del cuerpo.
                    En la PÁGINA va en la misma línea y no debajo: apilado son
                    16 px, y ahí el presupuesto es la pantalla entera (v25). En
                    el modal el cuerpo scrollea, así que sigue apilado. */}
                <div className={compacto ? "flex items-baseline gap-2" : undefined}>
                  <span className="text-sm font-medium text-muted-foreground">Total</span>
                  {ahorroMostrado > 0 &&
                    (compacto ? (
                      <span className="text-xs font-semibold text-celeste-deep">
                        Ahorrás {plata(ahorroMostrado)}
                      </span>
                    ) : (
                      <p className="text-xs font-semibold text-celeste-deep">
                        Ahorrás {plata(ahorroMostrado)}
                      </p>
                    ))}
                </div>
                <div className="text-right">
                  {totalTachado > 0 && (
                    <span className="mr-2 text-sm text-muted-foreground line-through tabular-nums">
                      {plata(totalTachado)}
                    </span>
                  )}
                  <span className="text-2xl font-semibold tabular-nums">{plata(total)}</span>
                </div>
              </div>
            )}
            {/* Sin sesión, antes de enviar: ¿crear la cuenta? Cada respuesta es
                el toque que abre WhatsApp, así el celular no lo bloquea. */}
            {preguntaCuenta ? (
              <div className="space-y-2">
                <p className="text-center text-sm font-semibold">
                  ¿Querés crear tu cuenta para seguir tu pedido?
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setQuiereCuenta(true)} className="btn-celeste flex-1">
                    Sí, crear cuenta
                  </button>
                  <button onClick={(e) => handleSubmit(e)} className="btn-techno-outline flex-1">
                    No, enviar
                  </button>
                </div>
              </div>
            ) : conCuenta ? (
              <>
                <button
                  onClick={crearCuentaYEnviar}
                  disabled={!isFormValid || Boolean(faltaCuenta)}
                  className="btn-techno w-full disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <WhatsAppIcon className="h-5 w-5" />
                  <span>Crear cuenta y enviar</span>
                </button>
                <button
                  onClick={(e) => handleSubmit(e)}
                  disabled={!isFormValid}
                  className="mx-auto block text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-50"
                >
                  Enviar sin crear cuenta
                </button>
              </>
            ) : (
              <button
                onClick={(e) => handleSubmit(e)}
                disabled={!isFormValid}
                className="btn-techno w-full disabled:cursor-not-allowed disabled:opacity-50"
              >
                <WhatsAppIcon className="h-5 w-5" />
                <span>Enviar por WhatsApp</span>
              </button>
            )}
            {conCuenta && isFormValid && faltaCuenta ? (
              <p className="text-center text-xs font-semibold text-charrua">{faltaCuenta}</p>
            ) : isFormValid ? (
              <p className="text-center text-xs text-muted-foreground">
                Recordá adjuntar el comprobante de pago en WhatsApp
              </p>
            ) : (
              faltaPara && (
                <p className="text-center text-xs font-semibold text-charrua">{faltaPara}</p>
              )
            )}
          </div>
        </>
      )}
    </>
  );

  if (modo === "pagina") return contenido;

  return (
    <ModalShell onClose={cerrar} etiqueta={`Comprar entradas para ${eventName}`} capa={encima ? "z-[90]" : undefined}>
      {contenido}
    </ModalShell>
  );
};

export default CompraEntradas;
