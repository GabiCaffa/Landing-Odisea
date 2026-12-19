import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUp, Instagram, Mail, Menu, X } from "lucide-react";
import "@fontsource/big-shoulders-display/latin-800.css";
import "@fontsource/big-shoulders-display/latin-900.css";
import "./nueva.css";
import { isStaffRole, useAuth } from "@/contexts/AuthContext";
import { useHayPedidos } from "@/lib/pedidosWeb";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import { INSTAGRAM, MAIL, RUTAS_HOME, RUTAS_INICIO, WHATSAPP, type RutasNueva } from "./rutasNueva";
import LogoOdisea from "./LogoOdisea";

/**
 * Header y footer del diseño nuevo (`.nv`), compartidos por la home y la página
 * del evento. La letra y los estilos se importan
 * acá, así viajan sólo con las páginas que los usan (no con la landing).
 */

/**
 * Un link a una sección: `#x` en la misma página es un ancla común; `/#x`
 * (desde otra página) navega dentro de la app, sin recargar el sitio, y
 * ScrollToTop baja a la sección cuando aparece.
 */
const Ir = ({ href, ...resto }: { href: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
  href.startsWith("/") ? <Link to={href} {...resto} /> : <a href={href} {...resto} />;

// ─── Header ──────────────────────────────────────────────────────────────────

export const NavNueva = ({ rutas = RUTAS_INICIO }: { rutas?: RutasNueva }) => {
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
    { href: rutas.fechas, texto: "Fechas" },
    { href: rutas.promos, texto: "Promos" },
    { href: rutas.fotos, texto: "Fotos" },
  ];

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--nv-linea)] bg-[rgba(11,11,12,0.78)] backdrop-blur-md">
        <div className="nv-ancho flex h-16 items-center justify-between gap-3">
          <Link to={rutas.inicio} className="flex items-center py-2" aria-label="ODISEA, ir al inicio">
            <LogoOdisea className="h-[22px] w-auto md:h-6" titulo="" />
          </Link>
          <nav className="hidden items-center gap-7 md:flex">
            {links.map((l) => (
              <Ir key={l.href} href={l.href} className="nv-rotulo py-3 hover:text-[var(--nv-acento)]">
                {l.texto}
              </Ir>
            ))}
            {(currentUser || hayPedidos) && (
              <Link to="/pedidos" className="nv-rotulo py-3 hover:text-[var(--nv-acento)]">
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
            <Ir href={rutas.fechas} className="nv-boton !min-h-[40px] !px-3 !text-base">
              Entradas
            </Ir>
            <button
              type="button"
              onClick={() => setAbierto(true)}
              className="flex h-11 w-11 items-center justify-center"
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
            <LogoOdisea className="h-[22px] w-auto" />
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
              <Ir
                key={l.href}
                href={l.href}
                onClick={() => setAbierto(false)}
                className="nv-menu__link"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                {l.texto}
              </Ir>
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
                  navigate(rutas.inicio);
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

// ─── Footer ──────────────────────────────────────────────────────────────────

export const PieNueva = ({ rutas = RUTAS_INICIO }: { rutas?: RutasNueva }) => {
  const { currentUser } = useAuth();
  const columnas: { titulo: string; links: { texto: string; to?: string; href?: string }[] }[] = [
    {
      titulo: "Fiestas",
      links: [
        { texto: "Próximas fechas", href: rutas.fechas },
        { texto: "Promos", href: rutas.promos },
        { texto: "Fotos", href: rutas.fotos },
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
          ¿Nos vemos en <span className="text-[var(--nv-acento)]">la próxima?</span>
        </h2>
        <Ir href={rutas.fechas} className="nv-boton w-full md:w-auto md:min-w-[300px]">
          Ver fechas <ArrowRight className="nv-flecha h-6 w-6" strokeWidth={2.5} />
        </Ir>
      </div>

      <div className="nv-ancho grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 space-y-4 lg:col-span-1">
          <LogoOdisea className="h-9 w-auto" />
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
            <p className="nv-rotulo mb-4 text-[var(--nv-acento)]">{c.titulo}</p>
            <ul className="space-y-1">
              {c.links.map((l) => (
                <li key={l.texto}>
                  {l.to ? (
                    <Link to={l.to} className="nv-pie__link">
                      {l.texto}
                    </Link>
                  ) : (
                    <Ir href={l.href} className="nv-pie__link">
                      {l.texto}
                    </Ir>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="nv-ancho flex flex-wrap items-center justify-between gap-4 border-t border-[var(--nv-linea)] py-5 text-xs text-[var(--nv-gris)]">
        <span>
          © {new Date().getFullYear()} ODISEA · Pagás por transferencia · {MAIL}
        </span>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="inline-flex min-h-11 items-center gap-2 hover:text-[var(--nv-hueso)]"
        >
          Volver arriba <ArrowUp className="h-4 w-4" />
        </button>
      </div>

      <div aria-hidden="true" className="nv-pie__marca select-none">
        <LogoOdisea registrada degrade titulo="" className="h-auto w-full" />
      </div>
    </footer>
  );
};


/**
 * Página suelta con el diseño nuevo (login, registro…): header, el contenido
 * y el footer, con los links a las secciones de la home.
 */
export const PaginaNueva = ({ children }: { children: React.ReactNode }) => (
  // `nv-legado`: adapta las clases de siempre (title-sport, btn-techno,
  // tarjetas redondeadas) al diseño nuevo, sólo en estas páginas.
  <div className="nv nv-legado flex flex-col">
    <NavNueva rutas={RUTAS_HOME} />
    <main className="flex-1 pb-16 pt-28 md:pt-36">{children}</main>
    <PieNueva rutas={RUTAS_HOME} />
  </div>
);

/** El encabezado de esas páginas: una línea chica en naranja y el título enorme. */
export const TituloPagina = ({ antes, titulo, resaltado }: { antes: string; titulo: string; resaltado: string }) => (
  <div className="mb-8 md:mb-10">
    <p className="nv-rotulo mb-3 text-[var(--nv-acento)]">{antes}</p>
    <h1 className="nv-display text-[clamp(3.4rem,14vw,6.5rem)]">
      {titulo} <span className="text-[var(--nv-acento)]">{resaltado}</span>
    </h1>
  </div>
);
