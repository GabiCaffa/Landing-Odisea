import { useMemo } from "react";
import EventCard from "./EventCard";
import CarruselEventos from "./CarruselEventos";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { useAuth } from "@/contexts/AuthContext";
import { agruparEventos, compararParaHome } from "@/lib/grupos";
import { RUTA_APARTE, esFiestaAparte } from "@/lib/fiestasAparte";
import { useStockHoja } from "@/lib/stockHoja";
import { useTheme } from "@/contexts/ThemeContext";
import SpookySpiders from "./SpookySpiders";
import { useAhora } from "@/lib/proximamente";
import { esBlackFriday, promoVigente } from "@/lib/ticketPromos";
import { fueraDeVenta } from "@/lib/eventoEstado";

/**
 * Las próximas fechas, como un carrusel con la elegida grande al centro y las
 * vecinas asomando a los costados (`CarruselEventos`).
 *
 * Fue un carrusel, después un grid y ahora vuelve a ser carrusel. El grid se
 * puso porque el anterior escondía las fechas: se veía UNA tarjeta y nadie
 * sabía que había más. Este las deja asomar a ambos lados y suma puntitos, y
 * las tarjetas pasan a ser verticales con el flyer grande (`vertical`): el
 * flyer es lo que más vende y en la fila compacta era una miniatura de 104 px.
 */
const EventsSection = () => {
  const { events } = useAuth();
  const { theme } = useTheme();
  // Las entradas que quedan según las ventas anotadas en el Google Sheets.
  const stockHoja = useStockHoja();
  // Se refresca al llegar la hora de revelar un evento: la tarjeta se desbloquea sola.
  const ahora = useAhora(events.map((e) => e.revealAt));
  const { ref: headerRef, isVisible: headerVisible } = useScrollReveal({ threshold: 0.3 });
  const { ref: gridContainerRef, isVisible: gridVisible } = useScrollReveal({ threshold: 0.1 });

  /**
   * Eventos activos y agotados, ordenados por fecha, **con los días de una
   * misma fiesta colapsados en una sola tarjeta** (v26).
   *
   * Una fiesta de tres días son tres eventos en la base; acá tiene que ser una
   * tarjeta, o la home de una fecha de fin de semana largo es la misma imagen
   * tres veces seguidas. Qué día se compra se elige adentro.
   *
   * **Los agotados van al final.** Una tarjeta que ya no se puede comprar no
   * tiene por qué ocupar el primer lugar de la pantalla: el sort es estable, así
   * que dentro de cada grupo se conserva el orden por fecha.
   *
   * **Las fiestas aparte (Expo) también van acá**, a pedido del cliente, y
   * además tienen su acceso bajo el banner. Se distinguen en un solo punto: su
   * tarjeta no linkea a `/evento/<slug>` sino a `/expofiesta`, la página sin el
   * tema estacional (ver `destinoDe` más abajo).
   */
  const visibleEvents = useMemo(
    () =>
      // El orden lo elige el staff desde el panel (v32); sin elegir, por fecha.
      agruparEventos(events.filter((e) => !fueraDeVenta(e.status))).sort(compararParaHome),
    // `ahora` fuerza el recálculo en el momento del desbloqueo (v49).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, ahora]
  );

  // Black Friday vigente en alguna fiesta: todas las tarjetas a la venta van en
  // negro (las demás muestran su "15% OFF", sin cambiar precio).
  const modoBlack = visibleEvents.some((e) =>
    e.dias.some((d) => d.promos.some((p) => esBlackFriday(p) && promoVigente(p)))
  );

  /** A dónde lleva la tarjeta. Una fiesta aparte va a su página sin tema. */
  const destinoDe = (entrada: (typeof visibleEvents)[number]) =>
    esFiestaAparte(entrada.destino) ? RUTA_APARTE : undefined;

  return (
    <section id="eventos" className="section-padding scroll-mt-16 bg-secondary/40 relative overflow-hidden">
      {/* Va ANTES del contenido y en z-0; el contenedor de abajo lleva z-10.
          Así, cuando la araña pasa por detrás de una tarjeta, gana la tarjeta:
          es la regla que la decoración anterior no respetaba.
          Sólo con Halloween: su `position: absolute` vive en el CSS de ese tema
          y, con cualquier otro, sus cajas de 420 px quedaban en el flujo y
          abrían ~1.700 px de vacío antes del título. */}
      {theme === "halloween" && <SpookySpiders />}

      <div className="container-odisea relative z-10">
        {/* Section header */}
        <div
          ref={headerRef}
          className={`text-center mb-8 md:mb-10 transition-all duration-700 ${headerVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
        >
          <p className="eyebrow mb-3">Calendario</p>
          <h2 className="title-sport text-5xl sm:text-6xl md:text-7xl lg:text-8xl mb-4 text-tinta">
            PRÓXIMOS <span className="highlight-celeste">EVENTOS</span>
          </h2>
          <div className={`mx-auto h-px w-16 bg-celeste transition-all duration-500 delay-200 ${headerVisible ? 'scale-x-100' : 'scale-x-0'}`} />
        </div>

        {/* El ref vive en un wrapper SIEMPRE montado para que el
            IntersectionObserver se enganche aunque los eventos lleguen async */}
        <div
          ref={gridContainerRef}
          className={`transition-all duration-700 ${gridVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-12'}`}
        >
          {visibleEvents.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">
              No hay eventos disponibles en este momento.
            </p>
          ) : (
            <CarruselEventos>
              {visibleEvents.map((entrada) => (
                <div key={entrada.key} className="flex w-full">
                  {/*
                    La tarjeta muestra lo del GRUPO (nombre, rango de fechas) y
                    linkea al primer día que todavía venda, pero el flyer, la
                    descripción y el Instagram salen de ese día: son los datos
                    que el grupo no tiene, porque no es una fila en la base
                    sino dos columnas repetidas (v26).

                    `soldOut` y `tickets` vienen ya resueltos del grupo. La
                    tarjeta sabe calcular "agotado" sola, pero para un grupo la
                    cuenta es otra —lo está sólo si lo están TODOS los días— así
                    que se la damos hecha y le pasamos las entradas de todos.
                    Por lo mismo no va `saleEndsAt`: el cierre de un día no
                    cierra la fiesta.
                  */}
                  <EventCard
                    slug={entrada.destino.slug}
                    destino={destinoDe(entrada)}
                    stockHoja={stockHoja[entrada.destino.slug]}
                    image={entrada.destino.image}
                    imagePosition={entrada.destino.imagePosition}
                    name={entrada.nombre}
                    date={entrada.fecha}
                    location={entrada.lugar}
                    description={entrada.destino.description}
                    instagramUrl={entrada.destino.instagramUrl}
                    soldOut={entrada.agotado}
                    tickets={entrada.dias.flatMap((d) => d.tickets.filter((t) => t.active))}
                    promos={entrada.dias.flatMap((d) => d.promos)}
                    dias={entrada.dias.length}
                    etiqueta={entrada.destino.badge}
                    revealAt={entrada.revealAt}
                    modoBlack={modoBlack}
                    vertical
                  />
                </div>
              ))}
            </CarruselEventos>
          )}
        </div>
      </div>
    </section>
  );
};

export default EventsSection;
