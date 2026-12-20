/** Tipos de `_ubicacion.js` (lo importa también el panel, para la vista previa). */
export declare const SITIO: string;
export declare function linkMaps(mapsUrl: string | null | undefined, lugar: string | null | undefined): string | null;
export declare function armarMailUbicacion(
  p: {
    nombre?: string;
    evento: string;
    fecha: string;
    flyer?: string | null;
    lugar: string;
    mapsUrl?: string | null;
    indicaciones?: string | null;
  },
  sitio?: string
): { asunto: string; html: string; texto: string };
export declare function destinatariosUbicacion(
  ventas: { id: string; email: string; first_name?: string; status: string; ubicacion_mail_at?: string | null }[],
  op?: { desde?: string | null }
): { email: string; nombre: string; ids: string[]; recibida: boolean }[];
