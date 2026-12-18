/** Datos compartidos del diseño nuevo (header, footer y páginas). */

export const WHATSAPP = "https://wa.me/59892592179";
export const INSTAGRAM = "https://www.instagram.com/odisea.uy/";
export const MAIL = "odiseaoficialcolonia@gmail.com";

/** A dónde llevan el logo y los links de secciones. */
export interface RutasNueva {
  inicio: string;
  fechas: string;
  promos: string;
  fotos: string;
}

/** En la home, las secciones están en la misma página (mismos ids de siempre). */
export const RUTAS_INICIO: RutasNueva = { inicio: "/", fechas: "#eventos", promos: "#promos", fotos: "#anteriores" };

/** Desde otra página, a las secciones de la home de verdad. */
export const RUTAS_HOME: RutasNueva = { inicio: "/", fechas: "/#eventos", promos: "/#promos", fotos: "/#anteriores" };
