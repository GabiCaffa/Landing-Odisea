/** Tipos de `_beneficio.js` (lo importa también el panel, para la vista previa). */
export declare const SITIO: string;
export declare const VARIABLES_BENEFICIO: string[];
export declare const ASUNTO_BENEFICIO: string;
export declare const HTML_BENEFICIO: string;
type TramoMail = { desde: string; hasta: string; porcentaje: number };
export declare function momento(iso: string | null | undefined): string;
export declare function tramosQueQuedan(tramos: TramoMail[], ahora?: number): TramoMail[];
export declare function renglonesTramos(tramos: TramoMail[], ahora?: number): string[];
export declare function descuentoDeHoy(tramos: TramoMail[], ahora?: number): string;
export declare function linkBeneficio(slug: string | null, codigo: string, sitio?: string): string;
export declare function armarMailBeneficio(
  p: { asunto: string; html: string; from?: string; replyTo?: string },
  d: { email: string; nombre?: string; codigo: string; firma: string },
  b: { evento: string; fecha: string; slug: string | null; tramos: TramoMail[] },
  sitio?: string,
  ahora?: number
): { from?: string; to: string[]; subject: string; html: string; headers: Record<string, string>; reply_to?: string };
