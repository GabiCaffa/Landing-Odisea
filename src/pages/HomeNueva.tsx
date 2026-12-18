import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUp, Camera, Instagram, Lock, Mail, Menu, Play, X } from "lucide-react";
import "@fontsource/big-shoulders-display/latin-800.css";
import "@fontsource/big-shoulders-display/latin-900.css";
import "@/components/nueva/nueva.css";
import { formatEventDate, isStaffRole, useAuth } from "@/contexts/AuthContext";
import { agruparEventos, compararParaHome, type EntradaCarrusel } from "@/lib/grupos";
import { fueraDeVenta } from "@/lib/eventoEstado";
import { esProximamente, useAhora } from "@/lib/proximamente";
import { RUTA_APARTE, esFiestaAparte } from "@/lib/fiestasAparte";
import { imagenRedimensionada, srcSetRedimensionado } from "@/lib/imagenes";
import { promoVigente } from "@/lib/ticketPromos";
import { stockDelLote } from "@/lib/ticketTypes";
import { urlDeEvento } from "@/lib/rutas";
import { type GaleriaItem, useAlbumes, useGaleria } from "@/lib/galeria";
import { type SiteBanner, fetchBannersActivos } from "@/lib/banners";
import { useHayPedidos } from "@/lib/pedidosWeb";
import { useStockHoja, stockAMostrar } from "@/lib/stockHoja";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import HeroBanners from "@/components/HeroBanners";
import ContadorReveal from "@/components/ContadorReveal";
import PromoDestacada from "@/components/PromoDestacada";
import SorteoDestacado from "@/components/SorteoDestacado";
import VotacionDestacada from "@/components/VotacionDestacada";
import GanadoresDestacados from "@/components/GanadoresDestacados";
import { EventPickerOverlay, type PickerEvent } from "@/components/PromosSection";
import { Miniatura, Visor } from "@/components/GaleriaAnteriores";

const CompraEntradas = lazy(() => import("@/components/CompraEntradas"));
const BirthdayPromoModal = lazy(() => import("@/components/BirthdayPromoModal"));

/**
 * MAQUETA de la home nueva, en /nueva. No reemplaza a la home: sirve para ver
 * la dirección de diseño con los datos reales antes de decidir. Los estilos
 * viven en `components/nueva/nueva.css`, bajo `.nv`.
 *
 * Tiene lo mismo que la home de hoy: el carrusel de banners del panel, los
 * avisos de promo / sorteo / votación, el catálogo de fechas (con flyer
 * siempre a la vista), las promos que abren la compra directa y el cumpleaños,
 * y las fotos con álbumes y visor. La compra es la de siempre: cada fecha lleva
 * a su página (`/evento/<slug>`).
 */

const WHATSAPP = "https://wa.me/59892592179";
const INSTAGRAM = "https://www.instagram.com/odisea.uy/";
const MAIL = "odiseaoficialcolonia@gmail.com";

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const DIAS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

/** Día, mes y día de la semana cortando el ISO (sin `new Date(iso)`: UTC corre el día). */
const partesFecha = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  const semana = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return {
    dia: String(d).padStart(2, "0"),
    mes: MESES[m - 1] ?? "",
    semana: DIAS[semana] ?? "",
    corta: `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}`,
  };
};

const destinoDe = (e: EntradaCarrusel) => (esFiestaAparte(e.destino) ? RUTA_APARTE : urlDeEvento(e.destino.slug));

/** Aparece al entrar en pantalla. Vuelve a mirar en cada render: el contenido llega por red. */
const useAparecer = () => {
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const nodos = raiz.current?.querySelectorAll(".nv-aparece:not(.nv-visible)") ?? [];
    if (!("IntersectionObserver" in window)) {
      nodos.forEach((n) => n.classList.add("nv-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entradas) =>
        entradas.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("nv-visible");
            io.unobserve(en.target);
          }
        }),
      { threshold: 0.08 }
    );
    nodos.forEach((n) => io.observe(n));
    return () => io.disconnect();
  });
  return raiz;
};

// ─── Header ──────────────────────────────────────────────────────────────────

const Nav = () => {
  const { currentUser, logout } = useAuth();
  const hayPedidos = useHayPedidos(Boolean(currentUser));
  const [abierto, setAbierto] = useState(false);
  const navigate = useNavigate();
  const staff = currentUser && isStaffRole(currentUser.role);

  useEffect(() => {
    if (!abierto) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", esc);
    };
  }, [abierto]);

  const links = [
    { href: "#fechas", texto: "Fechas" },
    { href: "#promos", texto: "Promos" },
    { href: "#fotos", texto: "Fotos" },
  ];

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--nv-linea)] bg-[rgba(11,11,12,0.78)] backdrop-blur-md">
        <div className="nv-ancho flex h-16 items-center justify-between gap-3">
          <Link to="/nueva" className="nv-display text-[2rem] leading-none tracking-tight">
            ODÍSEA
          </Link>
          <nav className="hidden items-center gap-7 md:flex">
            {links.map((l) => (
              <a key={l.href} href={l.href} className="nv-rotulo py-3 hover:text-[var(--nv-naranja)]">
                {l.texto}
              </a>
            ))}
            {(currentUser || hayPedidos) && (
              <Link to="/pedidos" className="nv-rotulo py-3 hover:text-[var(--nv-naranja)]">
                Mis pedidos
              </Link>
            )}
            {staff && (
              <Link to="/admin" className="nv-rotulo py-3 text-[var(--nv-gris)] hover:text-[var(--nv-hueso)]">
                Panel
              </Link>
            )}
            {currentUser ? (
              <Link to="/perfil" className="nv-avatar" aria-label="Mi perfil">
                {currentUser.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt="" />
                ) : (
                  <span>{currentUser.firstName?.[0] ?? "?"}</span>
                )}
              </Link>
            ) : (
              <Link to="/login" className="nv-rotulo py-3 text-[var(--nv-gris)] hover:text-[var(--nv-hueso)]">
                Ingresar
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-2">
            <a href="#fechas" className="nv-boton !min-h-[40px] !px-3 !text-base">
              Entradas
            </a>
            <button
              type="button"
              onClick={() => setAbierto(true)}
              className="flex h-11 w-11 items-center justify-center md:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-6 w-6" />
            </button>
          </div>
        </div>
      </header>

      {/* Menú del celular: pantalla completa, letras grandes, todo a un toque. */}
      {abierto && (
        <div className="nv-menu" role="dialog" aria-modal="true" aria-label="Menú">
          <div className="nv-ancho flex h-16 items-center justify-between">
            <span className="nv-display text-[2rem]">ODÍSEA</span>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="flex h-11 w-11 items-center justify-center"
              aria-label="Cerrar menú"
            >
              <X className="h-7 w-7" />
            </button>
          </div>
          <nav className="nv-ancho mt-6 flex flex-col">
            {links.map((l, i) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setAbierto(false)}
                className="nv-menu__link"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                {l.texto}
              </a>
            ))}
            {(currentUser || hayPedidos) && (
              <Link to="/pedidos" className="nv-menu__link" style={{ animationDelay: "150ms" }}>
                Mis pedidos
              </Link>
            )}
            {currentUser ? (
              <Link to="/perfil" className="nv-menu__link" style={{ animationDelay: "200ms" }}>
                Mi perfil
              </Link>
            ) : (
              <Link to="/login" className="nv-menu__link" style={{ animationDelay: "200ms" }}>
                Ingresar
              </Link>
            )}
            {staff && (
              <Link to="/admin" className="nv-menu__link" style={{ animationDelay: "250ms" }}>
                Panel
              </Link>
            )}
          </nav>
          <div className="nv-ancho mt-auto flex flex-wrap gap-3 pb-8 pt-10">
            <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="nv-boton-linea">
              <WhatsAppIcon className="h-5 w-5" /> WhatsApp
            </a>
            <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="nv-boton-linea">
              <Instagram className="h-5 w-5" /> Instagram
            </a>
            {currentUser && (
              <button
                type="button"
                onClick={async () => {
                  setAbierto(false);
                  await logout();
                  navigate("/nueva");
                }}
                className="nv-boton-linea text-[var(--nv-gris)]"
              >
                Cerrar sesión
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};

// ─── Carrusel principal ──────────────────────────────────────────────────────

/**
 * El carrusel de banners que carga el staff desde el panel (v27), el mismo
 * componente de hoy. Sin banners, la próxima fecha a pantalla completa.
 */
const CarruselPrincipal = ({ principal }: { principal?: EntradaCarrusel }) => {
  const [banners, setBanners] = useState<SiteBanner[] | null>(null);
  useEffect(() => {
    let vivo = true;
    fetchBannersActivos().then((b) => vivo && setBanners(b));
    return () => {
      vivo = false;
    };
  }, []);

  if (banners === null) return <div className="nv-banners-reserva" aria-hidden="true" />;
  if (banners.length > 0)
    return (
      <div className="nv-banners">
        <HeroBanners banners={banners} />
      </div>
    );
  return principal ? <HeroFecha e={principal} /> : <div className="h-16" />;
};

const HeroFecha = ({ e }: { e: EntradaCarrusel }) => {
  const f = partesFecha(e.destino.date);
  const flyer = e.destino.image;
  const teaser = e.revealAt ? esProximamente(e.revealAt) : false;
  return (
    <section className="nv-hero">
      {flyer && (
        <div
          aria-hidden="true"
          className="nv-hero__aura"
          style={{ backgroundImage: `url("${imagenRedimensionada(flyer, 160)}")` }}
        />
      )}
      <div className="nv-ancho grid w-full items-end gap-8 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="nv-rotulo mb-5 flex items-center gap-3 text-[var(--nv-naranja)]">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--nv-naranja)]" />
            Próxima fecha
          </p>
          <h1 className="nv-display nv-hero__titulo">{e.nombre}</h1>
          <p className="nv-display mt-5 text-3xl sm:text-4xl">
            {f.semana} {f.corta}
            {e.lugar && <span className="text-[var(--nv-gris)]"> · {e.lugar}</span>}
          </p>
          <Link to={destinoDe(e)} className="nv-boton mt-8 w-full sm:w-auto sm:min-w-[280px]">
            {e.agotado ? "Ver la fecha" : teaser ? "Ver qué se viene" : "Comprar entradas"}
            <ArrowRight className="nv-flecha h-6 w-6" strokeWidth={2.5} />
          </Link>
        </div>
        {flyer && !teaser && (
          <Link to={destinoDe(e)} className="order-first justify-self-start lg:order-none lg:justify-self-end">
            <img
              src={imagenRedimensionada(flyer, 800)}
              alt={`Flyer de ${e.nombre}`}
              className="nv-hero__flyer"
              {...({ fetchpriority: "high" } as object)}
            />
          </Link>
        )}
      </div>
    </section>
  );
};

const Cinta = ({ fechas }: { fechas: EntradaCarrusel[] }) => {
  if (fechas.length === 0) return null;
  const items = fechas.map((e) => `${e.nombre} ${partesFecha(e.destino.date).corta}`);
  // Se repite hasta llenar y se duplica entera: la animación corre la mitad y vuelve sin salto.
  const base = Array.from({ length: Math.max(2, Math.ceil(8 / items.length)) }, () => items).flat();
  return (
    <div className="nv-cinta" aria-hidden="true">
      <div className="nv-cinta__pista">
        {[...base, ...base].map((t, i) => (
          <span key={i} className="nv-cinta__item">
            {t} <span className="text-[0.9em]">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
};

// ─── Catálogo de fechas ──────────────────────────────────────────────────────

/** La etiqueta que va sobre el flyer: la promo vigente o la etiqueta del evento. */
const etiquetaDe = (e: EntradaCarrusel): string | null => {
  const promo = e.dias.flatMap((d) => d.promos).find((p) => promoVigente(p));
  return promo?.name ?? e.destino.badge ?? null;
};

/** Ancho de la tarjeta según la pantalla: 2 columnas en celular, 3 y 4 después. */
const TAMANOS = "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw";

/** La proporción de todas las tarjetas: la de un flyer de 800×1000. */
const FORMATO = 4 / 5;

/**
 * Qué franja de cada flyer se ve en el 4:5, en % (`object-position` vertical),
 * elegida mirando el arte. Sólo hace falta para los que NO son 4:5: un flyer de
 * historia (9:16) en 4:5 muestra el 70 % de su alto, y hay que decidir qué 70 %.
 * Lo que no está acá va al 40 % (los títulos suelen ir arriba).
 *
 * MAQUETA: al pasar a la home real esto es el encuadre del panel, con la vista
 * previa en 4:5 (hoy ese control está pensado para la tarjeta 4:3).
 */
const ENCUADRE: Record<string, number> = {
  "odisea-navidad-canelones": 57, // de "24.12" a los logos; quedan afuera las estrellas
  "oversize-xxl-09-01": 40, // de "the mood is" a los pies; se cortan los logos de abajo
};

/**
 * El color del borde de una imagen (promedio de las cuatro esquinas), para
 * completar un flyer más ancho que 4:5 con su propio fondo en vez de recortarlo.
 * Supabase sirve las imágenes con CORS, así que el canvas se puede leer; si no,
 * queda en `null` y la imagen se recorta como las demás.
 */
const colorDeBorde = (img: HTMLImageElement): string | null => {
  try {
    const c = document.createElement("canvas");
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 24, 24);
    const px = [ctx.getImageData(0, 0, 1, 1), ctx.getImageData(23, 0, 1, 1), ctx.getImageData(0, 23, 1, 1), ctx.getImageData(23, 23, 1, 1)];
    const prom = [0, 1, 2].map((i) => Math.round(px.reduce((a, p) => a + p.data[i], 0) / 4));
    return `rgb(${prom.join(",")})`;
  } catch {
    return null;
  }
};

/**
 * El flyer en el formato único. Tres casos según su forma real:
 * - 4:5 (casi todos): entero, sin tocar.
 * - más alto (historias 9:16): se recorta a lo alto con el encuadre de arriba.
 * - más ancho (cuadrado, apaisado): entero, y las franjas que faltan arriba y
 *   abajo se pintan con el color de su propio borde, así no se nota el agregado.
 */
const FlyerTarjeta = ({ imagen, slug, nombre }: { imagen: string; slug: string; nombre: string }) => {
  const [relleno, setRelleno] = useState<string | null>(null);
  const src = imagenRedimensionada(imagen, 640);
  const srcSet = srcSetRedimensionado(imagen) || undefined;
  const y = ENCUADRE[slug] ?? 40;

  const alCargar = (ev: React.SyntheticEvent<HTMLImageElement>) => {
    const img = ev.currentTarget;
    const proporcion = img.naturalWidth / img.naturalHeight;
    // Hasta un 6 % más ancho que 4:5 se recorta sin que se note (800×988, 800×996).
    if (proporcion > FORMATO * 1.06) setRelleno(colorDeBorde(img));
  };

  return (
    <img
      src={src}
      srcSet={srcSet}
      sizes={TAMANOS}
      alt={`Flyer de ${nombre}`}
      loading="lazy"
      crossOrigin="anonymous"
      onLoad={alCargar}
      className="nv-tarjeta__img"
      style={
        relleno
          ? { objectFit: "contain", backgroundColor: relleno }
          : { objectPosition: `50% ${y}%` }
      }
    />
  );
};

const TarjetaFecha = ({
  e,
  ahora,
  stockHoja,
}: {
  e: EntradaCarrusel;
  ahora: number;
  stockHoja?: number;
}) => {
  const f = partesFecha(e.destino.date);
  const teaser = e.revealAt ? esProximamente(e.revealAt, ahora) : false;
  const etiqueta = !e.agotado && !teaser ? etiquetaDe(e) : null;
  const tickets = e.dias.flatMap((d) => d.tickets);
  const quedan = stockAMostrar(stockDelLote(tickets), stockHoja);
  const varios = e.dias.length > 1;
  const imagen = e.destino.image;

  const contenido = (
    <>
      <div className="nv-tarjeta__flyer">
        {imagen ? (
          teaser ? (
            // Teaser (v49): se pide a 48 px y se desenfoca, así no se baja el flyer real.
            <img src={imagenRedimensionada(imagen, 48)} alt="" className="nv-tarjeta__img nv-tarjeta__img--borrosa" />
          ) : (
            <FlyerTarjeta imagen={imagen} slug={e.destino.slug} nombre={e.nombre} />
          )
        ) : (
          <span className="nv-display flex h-full items-center justify-center p-4 text-center text-3xl text-[var(--nv-gris)]">
            {e.nombre}
          </span>
        )}

        {etiqueta && <span className="nv-tarjeta__etiqueta">{etiqueta}</span>}

        {teaser && (
          <span className="nv-tarjeta__velo">
            <Lock className="h-7 w-7" />
            <span className="nv-rotulo">Muy pronto</span>
            {e.revealAt && <ContadorReveal revealAt={e.revealAt} className="nv-contador" />}
          </span>
        )}
        {e.agotado && (
          <span className="nv-tarjeta__velo">
            <span className="nv-sello">Agotado</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 pt-3">
        <span className="nv-display text-[1.35rem] leading-none text-[var(--nv-naranja)] sm:text-[1.6rem]">
          {varios ? e.fecha : `${f.semana} ${f.dia} ${f.mes}`}
        </span>
        <span className="nv-display nv-tarjeta__nombre">{e.nombre}</span>
        <span className="nv-rotulo nv-tarjeta__lugar !text-[0.7rem] text-[var(--nv-gris)]">{e.lugar || "\u00a0"}</span>
        {quedan !== undefined && !e.agotado && !teaser && (
          <span className="text-xs font-semibold text-[var(--nv-naranja)]">
            {quedan === 1 ? "Queda 1 entrada" : `Quedan ${quedan} entradas`} en este lote
          </span>
        )}
        <span aria-hidden="true" className="block h-2" />
        <span className={`nv-tarjeta__cta ${e.agotado || teaser ? "nv-tarjeta__cta--apagado" : ""}`}>
          {e.agotado ? "Ver la fecha" : teaser ? "Se revela pronto" : varios ? `Elegí tu día (${e.dias.length})` : "Comprar"}
          {!teaser && <ArrowRight className="nv-flecha h-5 w-5" strokeWidth={2.5} />}
        </span>
      </div>
    </>
  );

  // El teaser no lleva a ningún lado todavía; el resto, a su página de siempre.
  return teaser ? (
    <div className="nv-tarjeta nv-aparece">{contenido}</div>
  ) : (
    <Link to={destinoDe(e)} className={`nv-tarjeta nv-aparece ${e.agotado ? "nv-tarjeta--agotada" : ""}`}>
      {contenido}
    </Link>
  );
};

const Fechas = ({ fechas, ahora }: { fechas: EntradaCarrusel[]; ahora: number }) => {
  const stockHoja = useStockHoja();
  return (
    <section id="fechas" className="nv-ancho scroll-mt-16 py-16 md:py-24">
      <div className="nv-aparece mb-8 flex items-end justify-between gap-6 md:mb-12">
        <h2 className="nv-display text-[clamp(3.6rem,13vw,9rem)]">
          Fechas<span className="text-[var(--nv-naranja)]">.</span>
        </h2>
        <p className="nv-rotulo max-w-[11rem] pb-2 text-right text-[var(--nv-gris)] sm:max-w-[16rem]">
          Precio directo, sin cargo de ticketera
        </p>
      </div>
      {fechas.length === 0 ? (
        <p className="nv-display text-4xl text-[var(--nv-gris)]">Nuevas fechas muy pronto.</p>
      ) : (
        <div className="nv-catalogo">
          {fechas.map((e) => (
            <TarjetaFecha key={e.key} e={e} ahora={ahora} stockHoja={stockHoja[e.destino.slug]} />
          ))}
        </div>
      )}
    </section>
  );
};

// ─── Promos (mismas acciones que la home de hoy) ─────────────────────────────

const Promos = ({ ahora }: { ahora: number }) => {
  const { events } = useAuth();
  const [eligiendo, setEligiendo] = useState(false);
  const [cumple, setCumple] = useState(false);
  const [compra, setCompra] = useState<PickerEvent | null>(null);

  // Lo mismo que "Precio directo" de PromosSection: los activos con entradas a la venta.
  const comprables = useMemo<PickerEvent[]>(
    () =>
      events
        .filter((e) => e.status === "activo" && e.tickets.some((t) => t.active) && !esProximamente(e.revealAt, ahora))
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((e) => ({
          id: e.id,
          name: e.name,
          date: formatEventDate(e.date),
          location: e.location,
          tickets: e.tickets.filter((t) => t.active),
          promos: e.promos,
          currency: e.currency,
        })),
    [events, ahora]
  );

  const PROMOS = [
    {
      titulo: "Precio directo",
      texto:
        "Comprá por nuestro canal de ventas al valor vigente de preventa. Pagás por transferencia y te confirmamos rápido.",
      accion: "Comprar directo",
      onClick: () => setEligiendo(true),
    },
    {
      titulo: "Tu cumple, tu fiesta",
      texto: "Si tu cumpleaños cae cerca del evento tenés un beneficio especial. Reclamalo desde tu cuenta.",
      accion: "Reclamar beneficio",
      onClick: () => setCumple(true),
    },
    {
      titulo: "Vengan juntos",
      texto: "Coordiná con tu grupo y paguen en un solo pago para acceder al beneficio.",
      accion: "Consultar",
      href: `${WHATSAPP}?text=Hola!%20Quiero%20info%20sobre%20la%20Promo%20Grupos`,
    },
  ];

  return (
    <section id="promos" className="scroll-mt-16 bg-[var(--nv-noche-2)] py-16 md:py-24">
      <div className="nv-ancho">
        <h2 className="nv-display nv-aparece mb-8 text-[clamp(3.2rem,10vw,7.5rem)] md:mb-12">
          Promos <span className="nv-contorno">web</span>
        </h2>
        <div className="grid md:grid-cols-3">
          {PROMOS.map((p, i) => {
            const clase =
              "nv-rotulo mt-2 inline-flex min-h-11 items-center gap-2 text-[var(--nv-naranja)] hover:text-[var(--nv-hueso)]";
            return (
              <div key={p.titulo} className="nv-promo nv-aparece" style={{ transitionDelay: `${i * 90}ms` }}>
                <span className="nv-display nv-promo__numero">0{i + 1}</span>
                <h3 className="nv-display text-[2.6rem]">{p.titulo}</h3>
                <p className="max-w-sm text-[0.95rem] leading-relaxed text-[var(--nv-gris)]">{p.texto}</p>
                {p.href ? (
                  <a href={p.href} target="_blank" rel="noopener noreferrer" className={clase}>
                    {p.accion} <ArrowRight className="h-4 w-4" />
                  </a>
                ) : (
                  <button type="button" onClick={p.onClick} className={`${clase} text-left`}>
                    {p.accion} <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {eligiendo && (
        <EventPickerOverlay
          events={comprables}
          onSelect={(e) => {
            setEligiendo(false);
            setCompra(e);
          }}
          onClose={() => setEligiendo(false)}
        />
      )}
      {cumple && (
        <Suspense fallback={null}>
          <BirthdayPromoModal isOpen onClose={() => setCumple(false)} />
        </Suspense>
      )}
      {compra && (
        <Suspense fallback={null}>
          <CompraEntradas
            isOpen
            onClose={() => setCompra(null)}
            eventId={compra.id}
            eventName={compra.name}
            eventDate={compra.date}
            eventLocation={compra.location}
            tickets={compra.tickets}
            promos={compra.promos}
          />
        </Suspense>
      )}
    </section>
  );
};

// ─── Fotos (álbumes + fotos sueltas con visor) ───────────────────────────────

const Fotos = () => {
  const todos = useGaleria();
  const albumes = useAlbumes();
  const [abierto, setAbierto] = useState<number | null>(null);
  if (!todos || !albumes) return null;
  const sueltos = todos.filter((i) => !i.albumId);
  const conFotos = albumes
    .map((album) => ({ album, fotos: todos.filter((i) => i.albumId === album.id) }))
    .filter((a) => a.fotos.length > 0 || !!a.album.linkUrl);
  if (sueltos.length === 0 && conFotos.length === 0) return null;

  const portada = (fotos: GaleriaItem[]) => {
    const f = fotos.find((x) => x.kind === "image") ?? fotos[0];
    return f ? imagenRedimensionada(f.kind === "image" ? f.url : f.posterUrl, 900) : null;
  };

  return (
    <section id="fotos" className="scroll-mt-16 py-16 md:py-24">
      <div className="nv-ancho nv-aparece mb-8 flex items-end justify-between gap-6">
        <h2 className="nv-display text-[clamp(3.2rem,10vw,7.5rem)]">
          Lo que <span className="text-[var(--nv-naranja)]">pasó</span>
        </h2>
      </div>

      {conFotos.length > 0 && (
        <div className="nv-ancho mb-6 grid gap-3 sm:grid-cols-2">
          {conFotos.map(({ album, fotos }) => {
            const src = portada(fotos);
            const props = album.linkUrl
              ? { href: album.linkUrl, target: "_blank", rel: "noopener noreferrer" }
              : { href: `/fotos/${album.slug}` };
            return (
              <a key={album.id} {...props} className="nv-album nv-aparece">
                {src ? <img src={src} alt="" loading="lazy" /> : <Camera className="h-10 w-10 opacity-40" />}
                <span className="nv-album__texto">
                  <span className="nv-rotulo text-[var(--nv-naranja)]">Álbum</span>
                  <span className="nv-display text-4xl sm:text-5xl">Fotos {album.title}</span>
                </span>
                <ArrowRight className="nv-album__flecha h-7 w-7" />
              </a>
            );
          })}
        </div>
      )}

      {sueltos.length > 0 && (
        <div className="nv-fotos px-5 md:px-10">
          {sueltos.slice(0, 16).map((g, i) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setAbierto(i)}
              className="nv-foto"
              aria-label={`${g.kind === "video" ? "Ver video" : "Ver foto"}${g.caption ? `: ${g.caption}` : ""}`}
            >
              <Miniatura item={g} grande={false} />
              {g.kind === "video" && (
                <span className="nv-foto__play">
                  <Play className="h-5 w-5 fill-current" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {abierto !== null && (
        <Visor items={sueltos.slice(0, 16)} indice={abierto} onCambiar={setAbierto} onCerrar={() => setAbierto(null)} />
      )}
    </section>
  );
};

// ─── Footer ──────────────────────────────────────────────────────────────────

const Pie = () => {
  const { currentUser } = useAuth();
  const columnas: { titulo: string; links: { texto: string; to?: string; href?: string }[] }[] = [
    {
      titulo: "Fiestas",
      links: [
        { texto: "Próximas fechas", href: "#fechas" },
        { texto: "Promos", href: "#promos" },
        { texto: "Fotos", href: "#fotos" },
      ],
    },
    {
      titulo: "Tu cuenta",
      links: currentUser
        ? [
            { texto: "Mis pedidos", to: "/pedidos" },
            { texto: "Mi perfil", to: "/perfil" },
          ]
        : [
            { texto: "Ingresar", to: "/login" },
            { texto: "Crear cuenta", to: "/registro" },
            { texto: "Mis pedidos", to: "/pedidos" },
          ],
    },
    {
      titulo: "Legal",
      links: [
        { texto: "Términos y condiciones", to: "/terminos" },
        { texto: "Política de privacidad", to: "/privacidad" },
      ],
    },
  ];

  return (
    <footer className="nv-pie">
      {/* Llamado final: la última cosa que se ve tiene que llevar a comprar. */}
      <div className="nv-ancho flex flex-col gap-6 border-b border-[var(--nv-linea)] py-14 md:flex-row md:items-end md:justify-between md:py-20">
        <h2 className="nv-display text-[clamp(3rem,9vw,7rem)]">
          ¿Nos vemos en <span className="text-[var(--nv-naranja)]">la próxima?</span>
        </h2>
        <a href="#fechas" className="nv-boton w-full md:w-auto md:min-w-[300px]">
          Ver fechas <ArrowRight className="nv-flecha h-6 w-6" strokeWidth={2.5} />
        </a>
      </div>

      <div className="nv-ancho grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 space-y-4 lg:col-span-1">
          <p className="nv-display text-4xl">ODÍSEA</p>
          <p className="max-w-xs text-sm leading-relaxed text-[var(--nv-gris)]">
            Productora de fiestas de música electrónica en Uruguay. Colonia del Sacramento.
          </p>
          <div className="flex gap-2">
            <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="nv-icono" aria-label="Instagram">
              <Instagram className="h-5 w-5" />
            </a>
            <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="nv-icono" aria-label="WhatsApp">
              <WhatsAppIcon className="h-5 w-5" />
            </a>
            <a href={`mailto:${MAIL}`} className="nv-icono" aria-label="Mail">
              <Mail className="h-5 w-5" />
            </a>
          </div>
        </div>
        {columnas.map((c) => (
          <div key={c.titulo}>
            <p className="nv-rotulo mb-4 text-[var(--nv-naranja)]">{c.titulo}</p>
            <ul className="space-y-1">
              {c.links.map((l) => (
                <li key={l.texto}>
                  {l.to ? (
                    <Link to={l.to} className="nv-pie__link">
                      {l.texto}
                    </Link>
                  ) : (
                    <a href={l.href} className="nv-pie__link">
                      {l.texto}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="nv-ancho flex flex-wrap items-center justify-between gap-4 border-t border-[var(--nv-linea)] py-5 text-xs text-[var(--nv-gris)]">
        <span>
          © {new Date().getFullYear()} ODÍSEA · Pagás por transferencia · {MAIL}
        </span>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="inline-flex min-h-11 items-center gap-2 hover:text-[var(--nv-hueso)]"
        >
          Volver arriba <ArrowUp className="h-4 w-4" />
        </button>
      </div>

      <p aria-hidden="true" className="nv-display nv-pie__marca select-none whitespace-nowrap">
        ODÍSEA
      </p>
    </footer>
  );
};

// ─── Página ──────────────────────────────────────────────────────────────────

const HomeNueva = () => {
  const { events } = useAuth();
  const ahora = useAhora(events.map((e) => e.revealAt));
  const fechas = useMemo(
    () => agruparEventos(events.filter((e) => !fueraDeVenta(e.status))).sort(compararParaHome),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, ahora]
  );
  const principal = fechas.find((e) => !e.agotado) ?? fechas[0];
  const raiz = useAparecer();

  useEffect(() => {
    const antes = document.title;
    document.title = "ODÍSEA · Maqueta";
    return () => {
      document.title = antes;
    };
  }, []);

  return (
    <div ref={raiz} className="nv">
      <Nav />
      <main>
        <CarruselPrincipal principal={principal} />
        <Cinta fechas={fechas.filter((e) => !e.agotado)} />
        {/* Los avisos de siempre: votación, ganadores, sorteo y la promo que vence antes. */}
        <div className="nv-avisos nv-ancho">
          <VotacionDestacada />
          <GanadoresDestacados />
          <SorteoDestacado />
          <PromoDestacada />
        </div>
        <Fechas fechas={fechas} ahora={ahora} />
        <Promos ahora={ahora} />
        <Fotos />
      </main>
      <Pie />
    </div>
  );
};

export default HomeNueva;
