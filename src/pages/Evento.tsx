import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowRight, Box, Flame, Instagram, Lock, MapPin } from "lucide-react";
import ContadorReveal from "@/components/ContadorReveal";
import { esProximamente, useAhora } from "@/lib/proximamente";
import { NavNueva, PieNueva } from "@/components/nueva/MarcoNuevo";
import { RUTAS_HOME } from "@/components/nueva/rutasNueva";
import LoadingScreen from "@/components/LoadingScreen";
import { useAuth, formatEventDate } from "@/contexts/AuthContext";
import { imagenRedimensionada, srcSetRedimensionado } from "@/lib/imagenes";
import { promoVigente, textoVencimiento } from "@/lib/ticketPromos";
import { diasDelGrupo, etiquetaDeDia, eventoAgotado } from "@/lib/grupos";
import { useComisionTicketera, useSinTema } from "@/contexts/ThemeContext";
import { RUTA_APARTE, esFiestaAparte, fiestaAparte } from "@/lib/fiestasAparte";
import { precioConComision } from "@/lib/siteSettings";
import { loteAgotado, stockDelLote, stockEsAutomatico, textoStockLote } from "@/lib/ticketTypes";
import { rastrear } from "@/lib/pixel";
import VisorFlyer from "@/components/VisorFlyer";
import { stockAMostrar, useStockHoja } from "@/lib/stockHoja";
import { urlDeEvento, urlDeMapa } from "@/lib/rutas";
import { fmtPrecio } from "@/lib/moneda";
import { tieneCroquis } from "@/croquis/eventos";
import SorteoDestacado from "@/components/SorteoDestacado";
import { leerCarrito } from "@/lib/recuperarCarrito";
import { leerBeneficio } from "@/lib/beneficios";

const CompraEntradas = lazy(() => import("@/components/CompraEntradas"));

/**
 * Página de un evento: `/evento/<slug>` (v25).
 *
 * **Existe para ponerla en un anuncio y para compartirla por WhatsApp.** Eso
 * manda tres cosas:
 *
 * - **Tiene que cargar aunque el evento sea de hace cinco minutos.** Lee de
 *   Supabase como todo el resto del sitio, así que una fecha recién creada en
 *   el panel ya tiene página. Lo único que espera al próximo deploy es el
 *   `og:image` del preview, que se hornea en un archivo HTML real porque
 *   WhatsApp no ejecuta JavaScript.
 * - **No puede parpadear "no existe".** Quien llega desde un anuncio pagado y
 *   ve ese cartel medio segundo, se va. Por eso se espera a `eventsLoaded` —la
 *   bandera de "la consulta ya volvió"— y no a que `events` tenga algo: con una
 *   lista vacía las dos situaciones se ven iguales.
 * - **El formulario de compra está puesto, no detrás de un botón.** Un modal
 *   encima de una página que YA es de este evento es un paso de más, y acá cada
 *   paso cuesta ventas. Es el mismo componente que usan los modales de la home
 *   (`CompraEntradas` con `modo="pagina"`), no una copia: el cálculo del total
 *   y el armado del mensaje no pueden vivir en dos lados.
 *
 * **Fiestas de varios días (v26):** si el evento está agrupado, arriba del
 * formulario aparece un selector de día. Cada día es un evento aparte con sus
 * entradas y su precio, así que elegir un día es **ir a su página** —un
 * `<Link>` de verdad, no un estado— y por eso el link se puede compartir, abrir
 * en otra pestaña y volver con el botón de atrás. La compra sigue siendo de un
 * día: quien va viernes y domingo hace dos compras, que es lo que pidió el
 * autor.
 *
 * El título del documento **sí** se toca acá, al revés que en la home (§6.8).
 * Allá había un `document.title` que pisaba el escrito para Google; acá no hay
 * ningún título por evento en el `index.html` que se pueda pisar, y el que
 * hornea el build vive en el archivo del evento. Se restaura al salir: si no,
 * volver a la home por el link de arriba deja el nombre de la fiesta en la
 * pestaña.
 */
const Evento = () => {
  const { slug } = useParams<{ slug: string }>();
  const { events, eventsLoaded } = useAuth();
  const comisionTicketera = useComisionTicketera();
  const stockHoja = useStockHoja();
  // El flyer a tamaño grande, en la misma página (no en otra pestaña).
  const [flyerAbierto, setFlyerAbierto] = useState(false);

  // `/expofiesta` es la misma página sin el tramo del evento: la fiesta aparte
  // vigente. Se resuelve acá y no con un redirect para que la URL de los
  // anuncios no cambie y el tema se decida por la ruta, sin parpadeo.
  const { pathname, search } = useLocation();
  const enRutaAparte = pathname === RUTA_APARTE;
  const evento = useMemo(
    () => (enRutaAparte ? fiestaAparte(events) : events.find((e) => e.slug === slug)),
    [events, slug, enRutaAparte]
  );
  // Una fiesta aparte no lleva el tema estacional, entren por donde entren.
  useSinTema(!!evento && esFiestaAparte(evento));

  // Los días de la fiesta. Para un evento suelto es él solo, así que todo lo
  // de abajo funciona igual sin una sola rama extra.
  const dias = useMemo(
    () => (evento ? diasDelGrupo(events, evento) : []),
    [events, evento]
  );
  const enGrupo = dias.length > 1;
  // Para un grupo manda el nombre de la fiesta: es el que dice el anuncio por
  // el que llegó la persona. El del día va abajo del selector si es distinto.
  const titulo = (enGrupo && evento?.groupName) || evento?.name || "";
  // v49: se refresca en el momento de revelar el evento y la página se desbloquea sola.
  const ahora = useAhora([evento?.revealAt]);
  const proximo = esProximamente(evento?.revealAt, ahora);

  useEffect(() => {
    if (!evento) return;
    const previo = document.title;
    document.title = `${titulo} · ${formatEventDate(evento.date)} · ODISEA`;
    return () => {
      document.title = previo;
    };
  }, [evento, titulo]);

  // Píxel de Meta: alguien miró esta fecha. Una vez por evento, cuando ya se
  // sabe cuál es (los datos llegan después de la ruta). Una fiesta aparte (Expo)
  // va también a su píxel; si se entró por /evento/<slug> y no por /expofiesta,
  // su PageView lo manda esto, porque la ruta sola no dice que es de la Expo.
  const eventoId = evento?.id;
  const esAparte = !!evento && esFiestaAparte(evento);
  useEffect(() => {
    // Un teaser todavía no se vende: no cuenta como "vio el producto".
    if (!evento || esProximamente(evento.revealAt)) return;
    const minimo = evento.tickets.filter((t) => t.active).map((t) => t.price);
    rastrear(
      "ViewContent",
      {
        content_name: titulo,
        content_ids: [evento.slug],
        content_type: "product",
        ...(minimo.length ? { value: Math.min(...minimo), currency: evento.currency } : {}),
      },
      esAparte ? "web+expo" : "web"
    );
    if (esAparte && !enRutaAparte) rastrear("PageView", undefined, "expo");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventoId]);

  if (!eventsLoaded) return <LoadingScreen />;

  if (!evento) {
    return (
      <div className="nv flex flex-col">
        <NavNueva rutas={RUTAS_HOME} />
        <main className="nv-ancho flex flex-1 flex-col items-start justify-center gap-5 pb-16 pt-32">
          <h1 className="nv-display text-[clamp(3.4rem,12vw,8rem)]">
            No encontramos <span className="text-[var(--nv-acento)]">esa fecha</span>
          </h1>
          <p className="max-w-md text-[var(--nv-gris)]">
            Puede que ya haya pasado o que el link esté mal escrito. Mirá las próximas
            fechas en la página principal.
          </p>
          <Link to="/#eventos" className="nv-boton w-full sm:w-auto sm:min-w-[280px]">
            Ver todas las fechas <ArrowRight className="nv-flecha h-6 w-6" strokeWidth={2.5} />
          </Link>
        </main>
        <PieNueva rutas={RUTAS_HOME} />
        </div>
    );
  }

  // Teaser (v49): flyer borroso, contador y nada más. Sin entradas, promos ni compra.
  if (proximo && evento.revealAt) {
    return (
      <div className="nv flex flex-col">
        <NavNueva rutas={RUTAS_HOME} />
        <main className="nv-ancho flex flex-1 flex-col items-center justify-center gap-4 pb-16 pt-28 text-center">
          <div className="relative aspect-[4/5] w-full max-w-[260px] overflow-hidden bg-[var(--nv-noche-2)]">
            {evento.image && (
              <img
                // Versión diminuta y desenfocada: el flyer real no se descarga.
                src={imagenRedimensionada(evento.image, 48)}
                alt=""
                draggable={false}
                className="pointer-events-none h-full w-full scale-110 select-none object-cover blur-md"
              />
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40">
              <Lock className="h-8 w-8" aria-hidden="true" />
              <span className="nv-rotulo">Próximamente</span>
            </div>
          </div>
          <h1 className="nv-display mt-2 max-w-3xl text-[clamp(3rem,11vw,7rem)]">{titulo}</h1>
          <p className="nv-display text-2xl text-[var(--nv-acento)] sm:text-3xl">
            {formatEventDate(evento.date)} · {evento.location}
          </p>
          <p className="nv-rotulo mt-4 text-[var(--nv-gris)]">Se revela en</p>
          <ContadorReveal revealAt={evento.revealAt} />
          <Link to="/#eventos" className="nv-boton-linea mt-4">
            Ver todas las fechas
          </Link>
        </main>
        <PieNueva rutas={RUTAS_HOME} />
      </div>
    );
  }

  const entradas = evento.tickets.filter((t) => t.active);
  // Las que todavía se pueden comprar: un lote con cupo vendido entero (v43)
  // sigue en la lista —se muestra "Agotado"— pero no cuenta para el precio.
  const comprables = entradas.filter((t) => !loteAgotado(t));
  const promos = evento.promos.filter((p) => promoVigente(p));
  // Mismo criterio que la tarjeta del carrusel, para que no digan cosas
  // distintas: agotado si lo marcaron, si venció la venta o si no hay entradas.
  // Cancelado (v50): no se vende, y la página lo dice en vez de "agotado".
  const cancelado = evento.status === "cancelado";
  const agotado =
    cancelado ||
    evento.status === "agotado" ||
    comprables.length === 0 ||
    (evento.saleEndsAt ? new Date() >= new Date(evento.saleEndsAt) : false);

  // El tipo activo más barato, para el "desde $X" de arriba.
  const desde = comprables.length ? Math.min(...comprables.map((t) => t.price)) : 0;
  const desdeConComision = precioConComision(desde, comisionTicketera);
  // Cuántas quedan antes del cambio de lote (v29; automático desde v43).
  const stockLote = agotado
    ? undefined
    : stockAMostrar(stockHoja[evento.slug], stockDelLote(entradas), stockEsAutomatico(entradas));

  const partes = fechaPartida(evento.date);
  const etiquetas = [...new Map(promos.map((p) => [p.name, p])).values()];

  return (
    <div className="nv flex flex-col">
      <NavNueva rutas={RUTAS_HOME} />

      <main className="nv-evento">
        {/* El color del flyer, desenfocado, detrás del encabezado. */}
        {evento.image && (
          <div
            aria-hidden="true"
            className="nv-evento__aura"
            style={{ backgroundImage: `url("${imagenRedimensionada(evento.image, 160)}")` }}
          />
        )}

        <div className="nv-ancho nv-evento__grilla">
          {/* ── El flyer: entero, sin recortes. En celular es una miniatura al
              lado del título (la compra tiene que verse sin scrollear); en
              escritorio va grande y pegado mientras se baja. Tocarlo lo abre
              grande en la misma página. ─────────────────────────────────── */}
          <button
            type="button"
            onClick={() => setFlyerAbierto(true)}
            className="nv-evento__flyer"
            aria-label={`Ampliar el flyer de ${evento.name}`}
          >
            <img
              src={imagenRedimensionada(evento.image, 960)}
              srcSet={srcSetRedimensionado(evento.image) || undefined}
              sizes="(min-width: 768px) 520px, 120px"
              alt={evento.name}
              {...({ fetchpriority: "high" } as object)}
            />
            {agotado && (
              <span className="nv-evento__velo">
                <span className="nv-sello">{cancelado ? "Cancelado" : "Agotado"}</span>
              </span>
            )}
          </button>
          {flyerAbierto && (
            <VisorFlyer
              src={imagenRedimensionada(evento.image, 1600)}
              alt={evento.name}
              onClose={() => setFlyerAbierto(false)}
            />
          )}

          {/* ── Encabezado: fecha, nombre, lugar ─────────────────────────── */}
          <header className="nv-evento__cabecera">
            <p className="nv-display text-xl text-[var(--nv-acento)] sm:text-3xl">
              {partes.semana} {partes.dia} {partes.mes}
              <span className="text-[var(--nv-gris)]"> {partes.anio}</span>
            </p>
            <h1 className="nv-display nv-evento__titulo">{titulo}</h1>
            <p className="mt-2 flex items-start gap-1.5 text-sm text-[var(--nv-gris)] sm:text-base">
              <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
              <span>{evento.location}</span>
            </p>
          </header>

          {/* ── Todo lo demás: precio, día, promos, compra, descripción ───── */}
          <div className="nv-evento__resto">
            {(!agotado && (desde > 0 || evento.badge)) || stockLote !== undefined ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {!agotado && desde > 0 && (
                  // El precio arriba del pliegue: es lo que decide.
                  <p className="flex items-baseline gap-2">
                    <span className="nv-display text-3xl sm:text-4xl">
                      Desde {fmtPrecio(desde, evento.currency)}
                    </span>
                    {/* Tachado: lo que costaría en una ticketera, que le suma su
                        comisión. Ver COMISION_KEY en src/lib/siteSettings.ts. */}
                    {desdeConComision > 0 && (
                      <span className="text-sm text-[var(--nv-gris)] line-through tabular-nums">
                        {fmtPrecio(desdeConComision, evento.currency)}
                      </span>
                    )}
                  </p>
                )}
                {!agotado && evento.badge && (
                  // La etiqueta del evento (v34): sólo un letrero.
                  <span className="nv-etiqueta">{evento.badge}</span>
                )}
                {stockLote !== undefined && (
                  <p className="nv-rotulo flex w-full items-center gap-1.5 text-[var(--nv-acento)]">
                    <Flame className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                    {textoStockLote(stockLote)}
                  </p>
                )}
              </div>
            ) : null}

            {(evento.instagramUrl || tieneCroquis(evento.slug)) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {tieneCroquis(evento.slug) && (
                  // Un link a su propia página (/evento/<slug>/mapa): así el mapa
                  // se puede compartir y el botón de atrás lo cierra.
                  <Link to={urlDeMapa(evento.slug)} state={{ desdeEvento: true }} className="nv-boton-linea nv-boton-linea--chico">
                    <Box className="h-4 w-4" aria-hidden /> Mapa 3D
                  </Link>
                )}
                {evento.instagramUrl && (
                  <a
                    href={evento.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="nv-boton-linea nv-boton-linea--chico"
                  >
                    <Instagram className="h-4 w-4" /> Instagram
                  </a>
                )}
              </div>
            )}

            {/* ── El día de la fiesta (v26) ──────────────────────────────
                Arriba de las promos y las entradas: lo que se elija acá cambia
                todo lo de abajo. Son <Link>: cada día es su propia página. */}
            {enGrupo && (
              <div className="mt-6">
                <p className="nv-rotulo mb-2 text-[var(--nv-gris)]">¿Qué día vas?</p>
                <div className="flex flex-wrap gap-2">
                  {dias.map((d) => {
                    const { dia, fecha } = etiquetaDeDia(d.date);
                    const esteAgotado = eventoAgotado(d);
                    const activo = d.id === evento.id;
                    return (
                      <Link
                        key={d.id}
                        to={urlDeEvento(d.slug)}
                        aria-current={activo ? "page" : undefined}
                        className={`nv-dia ${activo ? "nv-dia--activo" : ""}`}
                      >
                        <span className="nv-display text-xl">{dia}</span>
                        <span className="text-xs font-semibold uppercase">{fecha}</span>
                        {/* El día agotado se muestra igual, apagado. */}
                        {esteAgotado && (
                          <span className="text-[10px] font-bold uppercase text-[var(--nv-acento)]">Agotado</span>
                        )}
                      </Link>
                    );
                  })}
                </div>
                {evento.name !== titulo && (
                  <p className="nv-rotulo mt-2 text-[var(--nv-acento)]">{evento.name}</p>
                )}
              </div>
            )}

            {/* ── Promos: deduplicadas por nombre (el mismo 2x1 en General y
                VIP es un solo cartel; sobre qué entrada aplica se ve abajo). */}
            {!agotado && etiquetas.length > 0 && (
              <div className="mt-6 space-y-2">
                {etiquetas.map((p) => (
                  <div key={p.name} className="nv-promo-evento">
                    <p className="nv-display text-2xl">{p.name}</p>
                    {p.description && <p className="text-sm text-[var(--nv-gris)]">{p.description}</p>}
                    {textoVencimiento(p.endsAt) && (
                      <p className="nv-rotulo mt-1 text-[var(--nv-acento)]">{textoVencimiento(p.endsAt)}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* ── La compra, sin modal de por medio. El componente es el de
                siempre (CompraEntradas): sólo cambia lo que lo rodea. ───── */}
            <div className="nv-evento__compra">
              {cancelado ? (
                <div className="border border-[var(--nv-acento)] p-5">
                  <p className="nv-display text-3xl text-[var(--nv-acento)]">Evento cancelado</p>
                  <p className="mt-2 text-sm text-[var(--nv-gris)]">
                    Si compraste una entrada, te vamos a escribir para devolverte el dinero.
                  </p>
                </div>
              ) : agotado ? (
                <div className="border border-[var(--nv-linea)] p-5">
                  <p className="nv-display text-3xl">Entradas agotadas</p>
                  <p className="mt-2 text-sm text-[var(--nv-gris)]">
                    Seguinos en Instagram para enterarte de las próximas fechas.
                  </p>
                </div>
              ) : (
                <>
                  {/* Si esta fiesta tiene un sorteo abierto (v58), se avisa arriba de las entradas. */}
                  <SorteoDestacado eventoId={evento.id} />
                  <Suspense
                    fallback={<p className="py-6 text-center text-sm text-[var(--nv-gris)]">Cargando entradas...</p>}
                  >
                    <CompraEntradas
                      modo="pagina"
                      eventId={evento.id}
                      eventName={evento.name}
                      eventDate={formatEventDate(evento.date)}
                      eventLocation={evento.location}
                      tickets={entradas}
                      promos={evento.promos}
                      diasDeLaFiesta={dias.length}
                      // El carrito abandonado que vuelve desde el mail (v60).
                      recuperado={leerCarrito(search, entradas)}
                      // El beneficio de los que ya compraron, del link del mail (v68).
                      beneficio={leerBeneficio(search)}
                    />
                  </Suspense>
                </>
              )}
            </div>

            {/* ── La descripción, DESPUÉS de las entradas (decisión del autor):
                quien ya decidió comprar no tiene que pasar por arriba de un
                párrafo; quien quiere leer, baja. ──────────────────────────── */}
            {evento.description && (
              <div className="mt-10 border-t border-[var(--nv-linea)] pt-6">
                <p className="nv-rotulo mb-3 text-[var(--nv-gris)]">Sobre la fecha</p>
                <p className="whitespace-pre-line leading-relaxed text-[var(--nv-hueso)]/85">{evento.description}</p>
              </div>
            )}
          </div>
        </div>
      </main>

      <PieNueva rutas={RUTAS_HOME} />
    </div>
  );
};

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const DIAS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

/** Día, mes, año y día de la semana cortando el ISO: `new Date(iso)` lo pasa a UTC y corre el día. */
const fechaPartida = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return {
    dia: String(d).padStart(2, "0"),
    mes: MESES[m - 1] ?? "",
    anio: String(a),
    semana: DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] ?? "",
  };
};

export default Evento;
