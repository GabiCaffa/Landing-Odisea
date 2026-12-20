import { MapPin } from "lucide-react";
import type { UbicacionEvento } from "@/lib/ubicaciones";

/**
 * Los campos de la ubicación privada del evento (v62), dentro del formulario
 * del evento. Se guarda al guardar el evento; se manda desde Ventas → Ubicación.
 */
const UbicacionCampos = ({
  valor,
  onChange,
  estado,
}: {
  valor: UbicacionEvento;
  onChange: (u: UbicacionEvento) => void;
  /** "cargando" mientras se lee la guardada; un texto si no se pudo leer. */
  estado: "cargando" | "lista" | string;
}) => {
  const bloqueado = estado === "cargando" || (estado !== "lista" && estado !== "cargando");
  return (
    <div className="space-y-3 border border-border p-4">
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0 text-celeste" />
        <div>
          <p className="text-xs font-bold uppercase tracking-wide">Ubicación para los que tienen entrada</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            No se muestra en la web: se manda por mail desde <b>Ventas → Ubicación</b> a los que tienen el pago
            confirmado o una invitación. Dejala vacía si el lugar ya es público.
          </p>
        </div>
      </div>
      {estado === "cargando" && <p className="text-xs text-muted-foreground">Cargando la ubicación…</p>}
      {estado !== "lista" && estado !== "cargando" && <p className="text-xs text-charrua">{estado}</p>}
      <div>
        <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Lugar o dirección
        </label>
        <input
          type="text"
          maxLength={200}
          disabled={bloqueado}
          value={valor.lugar}
          onChange={(e) => onChange({ ...valor, lugar: e.target.value })}
          className="input-techno"
          placeholder="Chacra Los Pinos, Ruta 1 km 170"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Link de Google Maps (opcional)
        </label>
        <input
          type="url"
          maxLength={1000}
          disabled={bloqueado}
          value={valor.mapsUrl}
          onChange={(e) => onChange({ ...valor, mapsUrl: e.target.value })}
          className="input-techno"
          placeholder="https://maps.app.goo.gl/..."
        />
        <p className="mt-1 text-[11px] text-muted-foreground">
          En Google Maps: el lugar → Compartir → Copiar vínculo. Sin link, el botón del mail busca la dirección.
        </p>
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Indicaciones (opcional)
        </label>
        <textarea
          rows={3}
          maxLength={1500}
          disabled={bloqueado}
          value={valor.indicaciones}
          onChange={(e) => onChange({ ...valor, indicaciones: e.target.value })}
          className="input-techno resize-y"
          placeholder="Abre a las 23 hs. Hay estacionamiento en la entrada. Traé abrigo."
        />
      </div>
    </div>
  );
};

export default UbicacionCampos;
