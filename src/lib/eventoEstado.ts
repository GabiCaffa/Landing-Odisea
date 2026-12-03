/**
 * Estados de un evento (`events.status`). `cancelado` es de v50: el evento no
 * se hace y hay que devolverle la plata a quien compró.
 */
export type EstadoEvento = "activo" | "agotado" | "finalizado" | "cancelado";

/**
 * Ya no se muestra en la cara pública del sitio (home, selectores, cumpleaños):
 * terminó o se canceló. La página propia del evento sí sigue existiendo, para
 * los links que ya circulan.
 */
export const fueraDeVenta = (status: string): boolean => status === "finalizado" || status === "cancelado";

export const ESTADO_EVENTO_LABEL: Record<EstadoEvento, string> = {
  activo: "Activo",
  agotado: "Agotado",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};
