/** Tipos de `_recupero.js` (lo importa también el panel). */
export declare const SITIO: string;
export declare const VARIABLES: string[];
export declare const ASUNTO_POR_DEFECTO: string;
export declare const HTML_POR_DEFECTO: string;
export declare function valoresDe(
  p: { nombre?: string; evento?: string; fecha?: string; slug?: string | null; pedido?: string | null },
  sitio?: string
): Record<string, string>;
export declare function rellenar(texto: string, valores: Record<string, string>, html: boolean): string;
export declare function armarAsunto(asunto: string, valores: Record<string, string>): string;
