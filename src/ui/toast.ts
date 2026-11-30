/**
 * Notificador simple de mensajes efímeros (toasts)
 */
export type TipoToast = 'info' | 'exito' | 'error';

export class Toast {
  private static elemento: HTMLElement | null = null;
  private static timeoutId: number | null = null;

  static inicializar(): void {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.getElementById('app')?.appendChild(el);
    }
    this.elemento = el;
  }

  static mostrar(mensaje: string, tipo: TipoToast = 'info', duracionMs: number = 2500): void {
    if (!this.elemento) this.inicializar();
    if (!this.elemento) return;

    this.elemento.textContent = mensaje;
    this.elemento.classList.remove('toast-info', 'toast-exito', 'toast-error');
    this.elemento.classList.add(`toast-${tipo}`, 'show');

    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
    }

    this.timeoutId = window.setTimeout(() => {
      this.elemento?.classList.remove('show');
      this.timeoutId = null;
    }, duracionMs);
  }
}
