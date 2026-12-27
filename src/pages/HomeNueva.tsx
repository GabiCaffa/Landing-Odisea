import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Camera, Lock, Play } from "lucide-react";
import { NavNueva, PieNueva } from "@/components/nueva/MarcoNuevo";
import { WHATSAPP } from "@/components/nueva/rutasNueva";
import { formatEventDate, useAuth } from "@/contexts/AuthContext";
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
import { useStockHoja, stockAMostrar } from "@/lib/stockHoja";
import HeroBanners from "@/components/HeroBanners";
import CuentaRegresiva from "@/components/CuentaRegresiva";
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
 * La home (`/`), con el diseño nuevo. Los estilos viven en
 * `components/nueva/nueva.css`, bajo `.nv`, y no usa el tema estacional.
 *
 * Tiene el carrusel de banners del panel, los avisos de promo / sorteo /
 * votación, el catálogo de fechas (flyer en 4:5), las promos que abren la
 * compra directa y el cumpleaños, y las fotos con álbumes y visor. La compra es
 * la de siempre: cada fecha lleva a su página (`/evento/<slug>`).
 */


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
    const el = raiz.current;
    if (!el) return;
    const mostrar = (n: Element) => n.classList.add("nv-visible");
    if (!("IntersectionObserver" in window)) {
      el.querySelectorAll(".nv-aparece").forEach(mostrar);
      return;
    }
    const io = new IntersectionObserver(
      (entradas) =>
        entradas.forEach((en) => {
          if (en.isIntersecting) {
            mostrar(en.target);
            io.unobserve(en.target);
          }
        }),
      { threshold: 0.08 }
    );
    const observar = () => el.querySelectorAll(".nv-aparece:not(.nv-visible)").forEach((n) => io.observe(n));
    observar();
    // Las secciones que llegan por red (fotos, álbumes, promos) aparecen DESPUÉS
    // y las monta un componente hijo, sin que esta página se vuelva a dibujar:
    // sin esto quedaban invisibles hasta que algo más la hiciera re-renderizar.
    const mo = new MutationObserver(observar);
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
    };
  }, []);
  return raiz;
};

// ─── Carrusel principal ──────────────────────────────────────────────────────

/**
 * El carrusel de banners que carga el staff desde el panel (v27), el mismo
 * componente de hoy. Sin banners, las fechas a la venta a pantalla completa,
 * pasando solas (`HeroFechas`).
 */
const CarruselPrincipal = ({ fechas }: { fechas: EntradaCarrusel[] }) => {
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
        {/* Con banners no hay un título en texto: éste es para buscadores y lectores de pantalla. */}
        <h1 className="sr-only">ODISEA · Fiestas y eventos en Uruguay</h1>
        <HeroBanners banners={banners} />
      </div>
    );
  return fechas.length > 0 ? <HeroFechas fechas={fechas} /> : <div className="h-16" />;
};

/** Cuántas fechas pasan como máximo en el hero, y cada cuánto. */
const MAX_FECHAS_HERO = 4;
const MS_POR_FECHA = 6000;

/**
 * Las fechas que van en el hero: las que se pueden comprar (ni agotadas ni
 * teaser), en el orden de la home. Si no hay ninguna, la primera que haya,
 * como antes.
 */
const fechasDelHero = (fechas: EntradaCarrusel[], ahora = Date.now()): EntradaCarrusel[] => {
  const aLaVenta = fechas.filter((e) => !e.agotado && !(e.revealAt && esProximamente(e.revealAt, ahora)));
  if (aLaVenta.length > 0) return aLaVenta.slice(0, MAX_FECHAS_HERO);
  return fechas.slice(0, 1);
};

/**
 * El hero de la próxima fecha, con varias fechas que van pasando solas.
 *
 * - **Todas las diapositivas se apilan en la misma celda de la grilla** y sólo
 *   cambia cuál se ve (opacidad). Así el hero mide lo que la más alta y lo de
 *   abajo no salta cuando una fecha tiene el nombre más largo que otra.
 * - Avanza cada 6 s, se frena con la pestaña oculta, fuera de pantalla, con el
 *   mouse encima o con `prefers-reduced-motion` (mismas reglas que `HeroBanners`).
 * - Los puntitos eligen una; también se desliza con el dedo.
 * - Un solo `<h1>` (la primera); las demás llevan el mismo estilo en un `<p>`.
 */
const HeroFechas = ({ fechas }: { fechas: EntradaCarrusel[] }) => {
  const [actual, setActual] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [visible, setVisible] = useState(true);
  const ref = useRef<HTMLElement>(null);
  const toque = useRef<number | null>(null);
  const total = fechas.length;
  const i = actual < total ? actual : 0;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.2 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (total <= 1 || pausa || !visible) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => {
      if (!document.hidden) setActual((n) => (n + 1) % total);
    }, MS_POR_FECHA);
    return () => window.clearTimeout(id);
  }, [total, pausa, visible, actual]);

  const ir = (n: number) => setActual(((n % total) + total) % total);

  return (
    <section
      ref={ref}
      className="nv-hero"
      aria-roledescription={total > 1 ? "carrusel" : undefined}
      aria-label={total > 1 ? "Próximas fechas" : undefined}
      onMouseEnter={() => setPausa(true)}
      onMouseLeave={() => setPausa(false)}
      onTouchStart={(ev) => (toque.current = ev.touches[0].clientX)}
      onTouchEnd={(ev) => {
        if (toque.current === null || total <= 1) return;
        const dx = ev.changedTouches[0].clientX - toque.current;
        toque.current = null;
        if (Math.abs(dx) > 50) ir(i + (dx < 0 ? 1 : -1));
      }}
    >
      {fechas.map((e, n) =>
        e.destino.image ? (
          <div
            key={e.destino.id}
            aria-hidden="true"
            className="nv-hero__aura"
            style={{
              backgroundImage: `url("${imagenRedimensionada(e.destino.image, 160)}")`,
              opacity: n === i ? undefined : 0,
            }}
          />
        ) : null
      )}
      <div className="nv-ancho grid w-full">
        {fechas.map((e, n) => (
          <DiapositivaFecha key={e.destino.id} e={e} primera={n === 0} activa={n === i} />
        ))}
        {total > 1 && (
          <div className="nv-hero__puntos" role="group" aria-label="Elegir fecha">
            {fechas.map((e, n) => (
              <button
                key={e.destino.id}
                type="button"
                className={`nv-hero__punto ${n === i ? "nv-hero__punto--activo" : ""}`}
                aria-label={`Ver ${e.nombre}`}
                aria-current={n === i ? "true" : undefined}
                onClick={() => ir(n)}
              >
                <span />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

const DiapositivaFecha = ({ e, primera, activa }: { e: EntradaCarrusel; primera: boolean; activa: boolean }) => {
  const f = partesFecha(e.destino.date);
  const flyer = e.destino.image;
  const teaser = e.revealAt ? esProximamente(e.revealAt) : false;
  const Titulo = primera ? "h1" : "p";
  // Un nombre largo ("PARADISE - 2 FANCY X ODISEA X SET") a 13rem no entra en una pantalla.
  const largo = e.nombre.trim().length > 16;
  // "Centro de Convenciones de Punta del Este - Av. Pedragosa…": en el hero va sólo el lugar.
  const lugar = e.lugar?.split(" - ")[0].trim();
  return (
    <div
      className={`nv-hero__diapo grid w-full items-end gap-8 lg:grid-cols-[1fr_auto] ${activa ? "nv-hero__diapo--activa" : ""}`}
      aria-hidden={activa ? undefined : true}
      // Las que no se ven no reciben el foco del teclado.
      {...(activa ? {} : ({ inert: "" } as object))}
    >
      <div>
        <p className="nv-rotulo mb-5 flex items-center gap-3 text-[var(--nv-acento)]">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--nv-acento)]" />
          {primera ? "Próxima fecha" : "También a la venta"}
        </p>
        <Titulo className={`nv-display nv-hero__titulo ${largo ? "nv-hero__titulo--largo" : ""}`}>{e.nombre}</Titulo>
        <p className="nv-display mt-5 text-3xl sm:text-4xl">
          {f.semana} {f.corta}
          {lugar && <span className="text-[var(--nv-gris)]"> · {lugar}</span>}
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
            loading={primera ? "eager" : "lazy"}
            {...(primera ? ({ fetchpriority: "high" } as object) : {})}
          />
        </Link>
      )}
    </div>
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
 * Lo que no está acá usa el encuadre del panel (y, si no se tocó, el 40 %).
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
const FlyerTarjeta = ({
  imagen,
  slug,
  nombre,
  focoY,
}: {
  imagen: string;
  slug: string;
  nombre: string;
  /** El encuadre vertical cargado en el panel (`imagePosition.y`). */
  focoY?: number;
}) => {
  const [relleno, setRelleno] = useState<string | null>(null);
  const src = imagenRedimensionada(imagen, 640);
  const srcSet = srcSetRedimensionado(imagen) || undefined;
  // `object-position` en % significa lo mismo en 4:3 que en 4:5 (0 = arriba,
  // 100 = abajo), así que el encuadre del panel sirve. Si quedó en el centro
  // por defecto, se sube un poco: los títulos suelen ir arriba.
  const y = ENCUADRE[slug] ?? (focoY !== undefined && focoY !== 50 ? focoY : 40);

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
            <FlyerTarjeta imagen={imagen} slug={e.destino.slug} nombre={e.nombre} focoY={e.destino.imagePosition?.y} />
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
        <span className="nv-display text-[1.35rem] leading-none text-[var(--nv-acento)] sm:text-[1.6rem]">
          {varios ? e.fecha : `${f.semana} ${f.dia} ${f.mes}`}
        </span>
        <span className="nv-display nv-tarjeta__nombre">{e.nombre}</span>
        <span className="nv-rotulo nv-tarjeta__lugar !text-[0.7rem] text-[var(--nv-gris)]">{e.lugar || "\u00a0"}</span>
        {quedan !== undefined && !e.agotado && !teaser && (
          <span className="text-xs font-semibold text-[var(--nv-acento)]">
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
    <section id="eventos" className="nv-ancho scroll-mt-16 py-16 md:py-24">
      <div className="nv-aparece mb-8 flex items-end justify-between gap-6 md:mb-12">
        <h2 className="nv-display text-[clamp(3.6rem,13vw,9rem)]">
          Fechas<span className="text-[var(--nv-acento)]">.</span>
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
              "nv-rotulo mt-2 inline-flex min-h-11 items-center gap-2 text-[var(--nv-acento)] hover:text-[var(--nv-hueso)]";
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
    <section id="anteriores" className="scroll-mt-16 py-16 md:py-24">
      <div className="nv-ancho nv-aparece mb-8 flex items-end justify-between gap-6">
        <h2 className="nv-display text-[clamp(3.2rem,10vw,7.5rem)]">
          Lo que <span className="text-[var(--nv-acento)]">pasó</span>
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
                  <span className="nv-rotulo text-[var(--nv-acento)]">Álbum</span>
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

// ─── Página ──────────────────────────────────────────────────────────────────

const HomeNueva = () => {
  const { events } = useAuth();
  const ahora = useAhora(events.map((e) => e.revealAt));
  const fechas = useMemo(
    () => agruparEventos(events.filter((e) => !fueraDeVenta(e.status))).sort(compararParaHome),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, ahora]
  );
  const delHero = useMemo(() => fechasDelHero(fechas, ahora), [fechas, ahora]);
  const raiz = useAparecer();

  // El título de la home vive en index.html y en ningún otro lado (§6.8): no se toca acá.

  return (
    <div ref={raiz} className="nv">
      <NavNueva />
      <main>
        <CarruselPrincipal fechas={delHero} />
        <Cinta fechas={fechas.filter((e) => !e.agotado)} />
        {/* Sólo con el tema Año Nuevo: cuánto falta para el 2027. */}
        <CuentaRegresiva />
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
      <PieNueva />
    </div>
  );
};

export default HomeNueva;
