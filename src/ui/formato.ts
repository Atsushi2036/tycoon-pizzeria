/**
 * formato.ts
 * Utilidades de formateo seguro para la capa de interfaz (DOM).
 */

/** Escapa caracteres especiales HTML para prevenir inyección XSS en innerHTML */
export function escaparHTML(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Formatea montos en Bolivianos (Bs) sin deriva de punto flotante */
export function formatearBs(valor: number): string {
  const redondeado = Math.round(valor * 100) / 100;
  if (Number.isInteger(redondeado)) {
    return redondeado.toLocaleString('es-BO');
  }
  return redondeado.toLocaleString('es-BO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
