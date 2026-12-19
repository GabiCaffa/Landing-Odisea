import { useId } from "react";
import { LOGO_ALTO, LOGO_ANCHO, LOGO_ANCHO_LETRAS, LOGO_LETRAS, LOGO_REGISTRADA } from "./logoTrazado";

/**
 * El logo de ODISEA en vector, pintado con el color del texto (`currentColor`):
 * blanco sobre fondo oscuro, negro sobre claro, sin archivos aparte. Sale del
 * PNG del logo con `scripts/logo-a-svg.mjs`. Se le da el alto por clase
 * (`h-6`, `h-8`…) y el ancho sale solo.
 *
 * `registrada` agrega el ®: en el header queda de 2 px y no se lee, así que va
 * sólo donde el logo es grande. `degrade` lo pinta con el degradé del diseño
 * (`--nv-grad-1..3` de nueva.css) en vez del color del texto.
 */
const LogoOdisea = ({
  className,
  registrada = false,
  degrade = false,
  titulo = "ODISEA",
}: {
  className?: string;
  registrada?: boolean;
  degrade?: boolean;
  /** Texto para lectores de pantalla. Vacío = decorativo. */
  titulo?: string;
}) => {
  const ancho = registrada ? LOGO_ANCHO : LOGO_ANCHO_LETRAS;
  // useId da ":r1:"; los dos puntos no van en un url(#…), se sacan.
  const id = "logo-grad-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const relleno = degrade ? `url(#${id})` : "currentColor";
  return (
    <svg
      viewBox={`0 0 ${ancho} ${LOGO_ALTO}`}
      className={className}
      fill={relleno}
      fillRule="evenodd"
      role={titulo ? "img" : undefined}
      aria-label={titulo || undefined}
      aria-hidden={titulo ? undefined : true}
      style={{ aspectRatio: `${ancho} / ${LOGO_ALTO}` }}
    >
      {degrade && (
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0" style={{ stopColor: "var(--nv-grad-1)" }} />
            <stop offset="0.52" style={{ stopColor: "var(--nv-grad-2)" }} />
            <stop offset="1" style={{ stopColor: "var(--nv-grad-3)" }} />
          </linearGradient>
        </defs>
      )}
      <path d={LOGO_LETRAS} />
      {registrada && <path d={LOGO_REGISTRADA} />}
    </svg>
  );
};

export default LogoOdisea;
