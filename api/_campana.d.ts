/** Tipos de `_campana.js` (lo importa también el panel). */
export declare const SITIO: string;
export declare const VARIABLES_CAMPANA: string[];
export declare const VARIABLES_CARRITO: string[];
export declare const VARIABLES_EVENTO: string[];
export declare function hoyUruguay(ahora?: Date): string;
export declare function faltanPara(fecha: string, hoy?: string): string;
export declare const ASUNTO_CARRITO: string;
export declare const ASUNTO_CAMPANA: string;
export declare const HTML_CAMPANA: string;
export declare function codificarEmail(email: string): string;
export declare function decodificarEmail(e: string): string;
export declare function linkBaja(email: string, firma: string, sitio?: string): string;
export declare function linkBajaUnClick(email: string, firma: string, sitio?: string): string;
export declare function conBaja(html: string): string;
export declare function rellenar(texto: string, valores: Record<string, string>, html: boolean): string;
export declare function armarAsunto(asunto: string, valores: Record<string, string>): string;
export declare function armarMailCampana(
  p: { asunto: string; html: string; from?: string; replyTo?: string },
  d: {
    email: string;
    nombre?: string;
    firma: string;
    evento?: string | null;
    fecha?: string | null;
    slug?: string | null;
    pedido?: string | null;
  },
  sitio?: string,
  hoy?: string
): {
  from?: string;
  to: string[];
  subject: string;
  html: string;
  headers: Record<string, string>;
  reply_to?: string;
};
