import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Instagram } from "lucide-react";
import "@fontsource/big-shoulders-display/latin-800.css";
import "@fontsource/big-shoulders-display/latin-900.css";
import "@/components/nueva/nueva.css";
import { useAuth } from "@/contexts/AuthContext";
import { agruparEventos, compararParaHome, type EntradaCarrusel } from "@/lib/grupos";
import { fueraDeVenta } from "@/lib/eventoEstado";
import { esProximamente, useAhora } from "@/lib/proximamente";
import { RUTA_APARTE, esFiestaAparte } from "@/lib/fiestasAparte";
import { imagenRedimensionada } from "@/lib/imagenes";
import { promoVigente } from "@/lib/ticketPromos";
import { stockDelLote } from "@/lib/ticketTypes";
import { urlDeEvento } from "@/lib/rutas";
import { useGaleria } from "@/lib/galeria";
import WhatsAppIcon from "@/components/WhatsAppIcon";

/**
 * MAQUETA de la home nueva, en /nueva. No reemplaza a la home: sirve para ver
 * la dirección de diseño con los datos reales antes de decidir. Los estilos
 * viven en `components/nueva/nueva.css`, bajo `.nv`.
 *
 * Lo que NO cambia: la compra. Cada fecha lleva a su página de siempre
 * (`/evento/<slug>`), donde el flujo de compra es el mismo.
 */

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const DIAS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

/** Día, mes y día de la semana cortando el ISO (sin `new Date(iso)`: UTC corre el día). */
const partesFecha = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  const semana = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return { dia: String(d).padStart(2, "0"), mes: MESES[m - 1] ?? "", semana: DIAS[semana] ?? "", corta: `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}` };
};

const destinoDe = (e: EntradaCarrusel) => (esFiestaAparte(e.destino) ? RUTA_APARTE : urlDeEvento(e.destino.slug));

/** Lo que dice la etiqueta de la fila: lo más urgente que sea verdad. */
const estadoDe = (e: EntradaCarrusel, ahora: number): { texto: string; lleno?: boolean } | null => {
  if (e.agotado) return { texto: "Agotado" };
  if (e.revealAt && esProximamente(e.revealAt, ahora)) return { texto: "Muy pronto" };
  const promo = e.dias.flatMap((d) => d.promos).find((p) => promoVigente(p));
  if (promo) return { texto: promo.name, lleno: true };
  const quedan = stockDelLote(e.dias.flatMap((d) => d.tickets));
  if (quedan !== undefined && quedan <= 100) return { texto: `Quedan ${quedan}`, lleno: true };
  return null;
};

/** Aparece al entrar en pantalla. Un solo observer para toda la página. */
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
      { threshold: 0.12 }
    );
    nodos.forEach((n) => io.observe(n));
    return () => io.disconnect();
  });
  return raiz;
};

const Nav = () => {
  const { currentUser } = useAuth();
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--nv-linea)] bg-[rgba(11,11,12,0.72)] backdrop-blur-md">
      <div className="nv-ancho flex h-16 items-center justify-between gap-4">
        <Link to="/nueva" className="nv-display text-[2rem] leading-none tracking-tight">
          ODÍSEA
        </Link>
        <nav className="flex items-center gap-1 sm:gap-6">
          <a href="#fechas" className="nv-rotulo hidden px-2 py-3 hover:text-[var(--nv-naranja)] sm:block">
            Fechas
          </a>
          <a href="#promos" className="nv-rotulo hidden px-2 py-3 hover:text-[var(--nv-naranja)] sm:block">
            Promos
          </a>
          <a href="#fotos" className="nv-rotulo hidden px-2 py-3 hover:text-[var(--nv-naranja)] md:block">
            Fotos
          </a>
          <Link
            to={currentUser ? "/pedidos" : "/login"}
            className="nv-rotulo px-2 py-3 text-[var(--nv-gris)] hover:text-[var(--nv-hueso)]"
          >
            {currentUser ? "Mis pedidos" : "Ingresar"}
          </Link>
          <a href="#fechas" className="nv-boton !min-h-[40px] !px-3 !text-base">
            Entradas
          </a>
        </nav>
      </div>
    </header>
  );
};

const Hero = ({ e }: { e: EntradaCarrusel }) => {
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
          <h1 className="nv-display nv-hero__titulo nv-aparece">{e.nombre}</h1>
          <div className="nv-aparece mt-6 flex flex-wrap items-center gap-x-6 gap-y-2" style={{ transitionDelay: "120ms" }}>
            <span className="nv-display text-3xl sm:text-4xl">
              {f.semana} {f.corta}
            </span>
            {e.lugar && <span className="nv-display text-3xl text-[var(--nv-gris)] sm:text-4xl">{e.lugar}</span>}
          </div>
          <div className="nv-aparece mt-8 flex flex-wrap gap-3" style={{ transitionDelay: "220ms" }}>
            <Link to={destinoDe(e)} className="nv-boton w-full sm:w-auto sm:min-w-[280px]">
              {e.agotado ? "Ver la fecha" : teaser ? "Ver qué se viene" : "Comprar entradas"}
              <ArrowRight className="nv-flecha h-6 w-6" strokeWidth={2.5} />
            </Link>
            <a href="#fechas" className="nv-boton-linea">
              Todas las fechas
            </a>
          </div>
        </div>
        {flyer && !teaser && (
          // En celular va ARRIBA del título (order-first) y ocupa el lugar que
          // quedaría vacío; en escritorio, a la derecha.
          <Link to={destinoDe(e)} className="nv-aparece order-first justify-self-start lg:order-none lg:justify-self-end" style={{ transitionDelay: "300ms" }}>
            <img
              src={imagenRedimensionada(flyer, 640)}
              alt={`Flyer de ${e.nombre}`}
              className="nv-hero__flyer -rotate-2 transition-transform duration-500 hover:rotate-0"
              // React 18 no conoce la prop camelCase: va en minúsculas y por spread (§v27).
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

const Fechas = ({ fechas, ahora }: { fechas: EntradaCarrusel[]; ahora: number }) => (
  <section id="fechas" className="nv-ancho scroll-mt-16 py-20 md:py-28">
    <div className="nv-aparece mb-10 flex items-end justify-between gap-6 md:mb-14">
      <h2 className="nv-display text-[clamp(4rem,14vw,10rem)]">
        Fechas<span className="text-[var(--nv-naranja)]">.</span>
      </h2>
      <p className="nv-rotulo hidden max-w-[16rem] pb-3 text-right text-[var(--nv-gris)] md:block">
        Precio directo, sin cargo de ticketera
      </p>
    </div>
    {fechas.length === 0 ? (
      <p className="nv-display text-4xl text-[var(--nv-gris)]">Nuevas fechas muy pronto.</p>
    ) : (
      <div>
        {fechas.map((e, i) => {
          const f = partesFecha(e.destino.date);
          const estado = estadoDe(e, ahora);
          const teaser = e.revealAt ? esProximamente(e.revealAt, ahora) : false;
          return (
            <Link
              key={e.key}
              to={destinoDe(e)}
              className={`nv-fila nv-aparece ${e.agotado ? "nv-fila--apagada" : ""}`}
              style={{ transitionDelay: `${Math.min(i, 6) * 60}ms` }}
            >
              {/* Fecha: en celular, el número grande con el mes abajo. */}
              <div className="leading-none">
                <span className="nv-display block text-[2.6rem] md:text-[4.5rem]">{f.dia}</span>
                <span className="nv-rotulo mt-1 block text-[var(--nv-gris)]">
                  {f.semana} · {f.mes}
                </span>
              </div>
              <div className="min-w-0">
                <span className="nv-display nv-fila__nombre block break-words">{e.nombre}</span>
                <span className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--nv-gris)] md:hidden">
                  {e.lugar && <span>{e.lugar}</span>}
                  {estado && (
                    <span className={`nv-chip ${estado.lleno ? "nv-chip--lleno" : ""}`}>{estado.texto}</span>
                  )}
                </span>
              </div>
              <div className="hidden flex-col items-end gap-2 md:flex">
                {e.lugar && <span className="nv-rotulo text-[var(--nv-gris)]">{e.lugar}</span>}
                {estado && <span className={`nv-chip ${estado.lleno ? "nv-chip--lleno" : ""}`}>{estado.texto}</span>}
              </div>
              {/* En celular, el flyer chico en lugar de la flecha: el flyer vende. */}
              {e.destino.image && !teaser ? (
                <img
                  src={imagenRedimensionada(e.destino.image, 160)}
                  alt=""
                  loading="lazy"
                  className="h-[76px] w-[60px] object-cover md:hidden"
                />
              ) : (
                <ArrowUpRight className="nv-fila__flecha h-8 w-8 md:hidden" strokeWidth={1.5} />
              )}
              <ArrowUpRight className="nv-fila__flecha hidden h-12 w-12 md:block" strokeWidth={1.5} />
              {e.destino.image && !teaser && (
                <img src={imagenRedimensionada(e.destino.image, 440)} alt="" className="nv-fila__vista" loading="lazy" />
              )}
            </Link>
          );
        })}
      </div>
    )}
  </section>
);

// Mismos textos y acciones que PromosSection de la home de hoy: la maqueta cambia
// cómo se ve, no lo que se promete.
const PROMOS = [
  {
    titulo: "Precio directo",
    texto:
      "Comprá por nuestro canal de ventas al valor vigente de preventa. Pagás por transferencia y te confirmamos rápido.",
    accion: "Comprar directo",
    href: "#fechas",
  },
  {
    titulo: "Tu cumple, tu fiesta",
    texto: "Si tu cumpleaños cae cerca del evento tenés un beneficio especial. Reclamalo desde tu cuenta.",
    accion: "Reclamar beneficio",
    href: "/#promos",
  },
  {
    titulo: "Vengan juntos",
    texto: "Coordiná con tu grupo y paguen en un solo pago para acceder al beneficio.",
    accion: "Consultar",
    href: "https://wa.me/59892592179?text=Hola!%20Quiero%20info%20sobre%20la%20Promo%20Grupos",
  },
];

const Promos = () => (
  <section id="promos" className="scroll-mt-16 bg-[var(--nv-noche-2)] py-20 md:py-28">
    <div className="nv-ancho">
      <h2 className="nv-display nv-aparece mb-10 text-[clamp(3.2rem,10vw,7.5rem)] md:mb-14">
        Promos <span className="nv-contorno">web</span>
      </h2>
      <div className="grid md:grid-cols-3">
        {PROMOS.map((p, i) => (
          <div key={p.titulo} className="nv-promo nv-aparece" style={{ transitionDelay: `${i * 90}ms` }}>
            <span className="nv-display nv-promo__numero">0{i + 1}</span>
            <h3 className="nv-display text-[2.6rem]">{p.titulo}</h3>
            <p className="max-w-sm text-[0.95rem] leading-relaxed text-[var(--nv-gris)]">{p.texto}</p>
            <a
              href={p.href}
              {...(p.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="nv-rotulo mt-2 inline-flex items-center gap-2 py-3 text-[var(--nv-naranja)] hover:text-[var(--nv-hueso)]"
            >
              {p.accion} <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        ))}
      </div>
    </div>
  </section>
);

const Fotos = () => {
  const galeria = useGaleria();
  const fotos = (galeria ?? []).filter((g) => g.kind === "image" || g.posterUrl).slice(0, 12);
  if (fotos.length === 0) return null;
  return (
    <section id="fotos" className="scroll-mt-16 py-20 md:py-28">
      <div className="nv-ancho nv-aparece mb-8 flex items-end justify-between gap-6">
        <h2 className="nv-display text-[clamp(3.2rem,10vw,7.5rem)]">
          Lo que <span className="text-[var(--nv-naranja)]">pasó</span>
        </h2>
        <a href="/#anteriores" className="nv-rotulo hidden pb-3 text-[var(--nv-gris)] hover:text-[var(--nv-hueso)] sm:block">
          Ver todo →
        </a>
      </div>
      <div className="nv-fotos px-5 md:px-10">
        {fotos.map((g) => (
          <img
            key={g.id}
            src={imagenRedimensionada(g.kind === "image" ? g.url : g.posterUrl, 600)}
            alt={g.caption || "Foto de una fiesta de ODÍSEA"}
            loading="lazy"
          />
        ))}
      </div>
    </section>
  );
};

const Pie = () => (
  <footer className="overflow-hidden border-t border-[var(--nv-linea)] pt-14">
    <div className="nv-ancho grid gap-8 pb-10 md:grid-cols-[1fr_auto]">
      <p className="nv-display max-w-xl text-4xl md:text-5xl">
        Fiestas de música electrónica en Uruguay. <span className="text-[var(--nv-gris)]">Desde Colonia.</span>
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <a href="https://www.instagram.com/odisea.uy/" target="_blank" rel="noopener noreferrer" className="nv-boton-linea">
          <Instagram className="h-5 w-5" /> Instagram
        </a>
        <a href="https://wa.me/59892592179" target="_blank" rel="noopener noreferrer" className="nv-boton-linea">
          <WhatsAppIcon className="h-5 w-5" /> WhatsApp
        </a>
      </div>
    </div>
    <div className="nv-ancho flex flex-wrap gap-x-6 border-t border-[var(--nv-linea)] py-4 text-xs text-[var(--nv-gris)]">
      <span>© {new Date().getFullYear()} ODÍSEA</span>
      <Link to="/terminos" className="py-2 hover:text-[var(--nv-hueso)]">
        Términos
      </Link>
      <Link to="/privacidad" className="py-2 hover:text-[var(--nv-hueso)]">
        Privacidad
      </Link>
    </div>
    <p aria-hidden="true" className="nv-display nv-pie__marca select-none whitespace-nowrap px-2 text-[var(--nv-naranja)]">
      ODÍSEA
    </p>
  </footer>
);

const HomeNueva = () => {
  const { events, eventsLoaded } = useAuth();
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
        {principal ? (
          <Hero e={principal} />
        ) : (
          <section className="nv-hero">
            <div className="nv-ancho">
              <h1 className="nv-display nv-hero__titulo">{eventsLoaded ? "Muy pronto" : " "}</h1>
            </div>
          </section>
        )}
        <Cinta fechas={fechas.filter((e) => !e.agotado)} />
        <Fechas fechas={fechas} ahora={ahora} />
        <Promos />
        <Fotos />
      </main>
      <Pie />
    </div>
  );
};

export default HomeNueva;
