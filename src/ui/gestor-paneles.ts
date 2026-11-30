import type { MotorJuego } from '../core/motor-juego';
import type { RegistroDiario, ResumenJornada } from '../core/tipos';
import {
  CAPITAL_INICIAL,
  INSUMOS,
  INSUMO_IDS,
  RECETAS,
  MEJORAS,
  TIPOS_EMPLEADO,
  PRECIO_VENTA_MIN,
  PRECIO_VENTA_MAX,
  type InsumoId,
} from '../config/game-config';
import { Toast } from './toast';
import { escaparHTML, formatearBs } from './formato';

export type TipoEstacion =
  | 'bodega'
  | 'horno'
  | 'mostrador'
  | 'oficina'
  | 'resumen'
  | 'partida'
  | 'glosario'
  | 'confirmar_apertura';

export class GestorPaneles {
  private motor: MotorJuego;
  private overlay: HTMLElement;
  private alActualizar: (sonidoCompra?: boolean) => void;
  private alAvanzarDia: () => void;
  private alReiniciarPartida: () => void;
  private alExportarPartida: () => void;
  private alImportarPartida: (archivo: File) => void;
  private alRepetirTutorial?: () => void;
  private alConfirmarApertura?: () => void;

  constructor(
    motor: MotorJuego,
    alActualizar: (sonidoCompra?: boolean) => void,
    alAvanzarDia: () => void,
    alReiniciarPartida: () => void,
    alExportarPartida: () => void,
    alImportarPartida: (archivo: File) => void,
    alRepetirTutorial?: () => void,
    alConfirmarApertura?: () => void
  ) {
    this.motor = motor;
    this.alActualizar = alActualizar;
    this.alAvanzarDia = alAvanzarDia;
    this.alReiniciarPartida = alReiniciarPartida;
    this.alExportarPartida = alExportarPartida;
    this.alImportarPartida = alImportarPartida;
    this.alRepetirTutorial = alRepetirTutorial;
    this.alConfirmarApertura = alConfirmarApertura;

    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    document.getElementById('app')?.appendChild(this.overlay);

    // Evitar que cualquier clic o toque dentro del overlay se propague hacia Phaser
    this.overlay.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.overlay.addEventListener('mousedown', (e) => e.stopPropagation());
    this.overlay.addEventListener('mouseup', (e) => e.stopPropagation());
    this.overlay.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.overlay.addEventListener('touchend', (e) => e.stopPropagation());
    this.overlay.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = e.target as HTMLElement | null;
      // Soporte táctil/clic para tooltips (?) en móvil y escritorio
      if (target?.classList.contains('tooltip-badge')) {
        const yaAbierto = target.classList.contains('tooltip-open');
        this.overlay.querySelectorAll('.tooltip-badge.tooltip-open').forEach((el) => el.classList.remove('tooltip-open'));
        if (!yaAbierto) target.classList.add('tooltip-open');
        return;
      }
      this.overlay.querySelectorAll('.tooltip-badge.tooltip-open').forEach((el) => el.classList.remove('tooltip-open'));
      if (e.target === this.overlay) {
        // En pantalla de resumen o game over no se cierra haciendo click afuera
        if (this.motor.fase !== 'cerrar') {
          this.cerrar();
        }
      }
    });

    // Cerrar panel con tecla Escape (excepto resumen/quiebra obligatorio)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.overlay.classList.contains('hidden') && this.motor.fase !== 'cerrar') {
        this.cerrar();
      }
    });
  }

  estaAbierto(): boolean {
    return !this.overlay.classList.contains('hidden');
  }

  cerrar(): void {
    this.overlay.classList.add('hidden');
    this.overlay.innerHTML = '';
  }

  /** Ejecuta un re-render del panel conservando la posición de scroll de .panel-body */
  private reRenderConScroll(card: HTMLElement, renderFn: () => void): void {
    const scrollPrevio = card.querySelector('.panel-body')?.scrollTop ?? 0;
    renderFn();
    const nuevoBody = card.querySelector('.panel-body');
    if (nuevoBody && scrollPrevio > 0) {
      nuevoBody.scrollTop = scrollPrevio;
    }
  }

  abrir(tipo: TipoEstacion, datosExtra?: ResumenJornada): void {
    this.overlay.innerHTML = '';
    this.overlay.classList.remove('hidden');

    const card = document.createElement('div');
    card.className = 'panel-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');

    switch (tipo) {
      case 'bodega':
        this.renderBodega(card);
        break;
      case 'horno':
        this.renderHorno(card);
        break;
      case 'mostrador':
        this.renderMostrador(card);
        break;
      case 'oficina':
        this.renderOficina(card);
        break;
      case 'resumen':
        this.renderResumen(card, datosExtra);
        break;
      case 'partida':
        this.renderPartida(card);
        break;
      case 'glosario':
        this.renderGlosario(card);
        break;
      case 'confirmar_apertura':
        this.renderConfirmarApertura(card);
        break;
    }

    this.overlay.appendChild(card);
  }

  // ─── PANEL 1: BODEGA (Compra de Insumos) ───
  private renderBodega(card: HTMLElement): void {
    const totalBodega = this.motor.obtenerTotalBodega();
    const capBodega = this.motor.obtenerCapacidadBodega();
    const evento = this.motor.obtenerEventoDia();
    const bannerEvento = evento && evento.insumoAfectado
      ? `<div class="evento-banner">${evento.icono} <strong>${escaparHTML(evento.titulo)}:</strong> ${escaparHTML(evento.descripcion)}</div>`
      : '';

    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">📦 Bodega de Insumos</div>
        <button class="btn-close" id="btn-cerrar-modal" aria-label="Cerrar">&times;</button>
      </div>
      <div class="panel-body">
        ${bannerEvento}
        <div class="panel-info-row">
          <span>
            Capacidad ocupada: <strong>${totalBodega} / ${capBodega}</strong> un.
            <span class="tooltip-badge" tabindex="0" data-tooltip="Capacidad: límite máximo de insumos que caben en tu bodega al mismo tiempo.">?</span>
          </span>
          <span>
            Espacio libre: <strong>${capBodega - totalBodega}</strong>
            <span class="tooltip-badge" tabindex="0" data-tooltip="Espacio libre: unidades adicionales de insumos que aún caben en tu bodega.">?</span>
          </span>
        </div>
        <div class="item-list" id="lista-insumos"></div>
      </div>
    `;

    card.querySelector('#btn-cerrar-modal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cerrar();
    });

    const contenedor = card.querySelector('#lista-insumos')!;
    for (const id of INSUMO_IDS) {
      const info = INSUMOS[id];
      const stock = this.motor.obtenerInsumo(id);
      const costo = this.motor.obtenerCostoInsumo(id);

      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-details">
          <div class="item-name">${escaparHTML(info.nombre)}</div>
          <div class="item-sub">En stock: ${stock} un. | Costo: Bs ${formatearBs(costo)} c/u</div>
        </div>
        <div class="item-controls">
          <button class="btn-mini btn-comprar" data-id="${id}" data-cant="1">+1 (Bs ${formatearBs(costo)})</button>
          <button class="btn-mini btn-comprar" data-id="${id}" data-cant="5">+5 (Bs ${formatearBs(costo * 5)})</button>
          <button class="btn-mini btn-comprar" data-id="${id}" data-cant="10">+10 (Bs ${formatearBs(costo * 10)})</button>
          <button class="btn-mini btn-comprar" data-id="${id}" data-cant="25">+25 (Bs ${formatearBs(costo * 25)})</button>
        </div>
      `;
      contenedor.appendChild(row);
    }

    card.querySelectorAll('.btn-comprar').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const id = target.getAttribute('data-id')!;
        const cant = parseInt(target.getAttribute('data-cant')!, 10);
        const res = this.motor.comprarInsumo(id, cant);
        Toast.mostrar(res.mensaje, res.exito ? 'exito' : 'error');
        if (res.exito) {
          this.alActualizar(true);
        }
        this.reRenderConScroll(card, () => this.renderBodega(card));
      });
    });
  }

  // ─── PANEL 2: HORNO (Producción de Pizzas) ───
  private renderHorno(card: HTMLElement): void {
    const produccionUsada = this.motor.produccionUsadaHoy;
    const capacidadProduccion = this.motor.obtenerCapacidadProduccion();
    const restante = capacidadProduccion - produccionUsada;

    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">🔥 Horno y Cocina (Producción)</div>
        <button class="btn-close" id="btn-cerrar-modal">&times;</button>
      </div>
      <div class="panel-body">
        <div class="panel-info-row">
          <span>
            Capacidad diaria: <strong>${produccionUsada} / ${capacidadProduccion}</strong> pizzas
            <span class="tooltip-badge" tabindex="0" data-tooltip="Capacidad de producción: máximo de pizzas que puedes hornear hoy (dueño + cocineros + hornos).">?</span>
          </span>
          <span>Disponible hoy: <strong>${restante}</strong></span>
        </div>
        <div class="item-list" id="lista-recetas"></div>
      </div>
    `;

    card.querySelector('#btn-cerrar-modal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cerrar();
    });

    const contenedor = card.querySelector('#lista-recetas')!;
    for (const receta of RECETAS) {
      const stock = this.motor.obtenerPizzas(receta.id);
      const costoUnitario = this.motor.obtenerCostoUnitarioPizza(receta.id);
      const maxProd = this.motor.obtenerMaxProducible(receta.id);
      const loteRapido = Math.min(5, Math.max(1, restante));
      const reqTxt = Object.entries(receta.insumos)
        .map(([insumo, cant]) => `${cant} ${INSUMOS[insumo as InsumoId]?.nombre ?? insumo}`)
        .join(', ');

      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-details">
          <div class="item-name">${escaparHTML(receta.nombre)} <span class="badge-costo">Costo: Bs ${formatearBs(costoUnitario)}/u</span></div>
          <div class="item-sub">Pizzas listas: ${stock} | Receta: ${escaparHTML(reqTxt)}</div>
        </div>
        <div class="item-controls">
          <button class="btn-mini btn-producir" data-id="${receta.id}" data-cant="1" ${maxProd < 1 ? 'disabled' : ''}>+1</button>
          <button class="btn-mini btn-producir" data-id="${receta.id}" data-cant="5" ${maxProd < 5 ? 'disabled' : ''}>+5</button>
          <button class="btn-mini btn-producir" data-id="${receta.id}" data-cant="${maxProd}" ${maxProd <= 0 ? 'disabled' : ''} title="Produce el máximo posible con tus insumos actuales">+Máx (${maxProd})</button>
          <button class="btn-mini btn-compra-rapida" data-id="${receta.id}" data-cant="${loteRapido}" ${restante <= 0 ? 'disabled' : ''} title="Compra solo los insumos faltantes y hornea en un clic">⚡ +${loteRapido}</button>
        </div>
      `;
      contenedor.appendChild(row);
    }

    card.querySelectorAll('.btn-producir').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const id = target.getAttribute('data-id')!;
        const cant = parseInt(target.getAttribute('data-cant')!, 10);
        const res = this.motor.producirPizza(id, cant);
        Toast.mostrar(res.mensaje, res.exito ? 'exito' : 'error');
        if (res.exito) {
          this.alActualizar(true);
        }
        this.reRenderConScroll(card, () => this.renderHorno(card));
      });
    });

    card.querySelectorAll('.btn-compra-rapida').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const id = target.getAttribute('data-id')!;
        const cant = parseInt(target.getAttribute('data-cant')!, 10);
        const res = this.motor.comprarYProducirPizza(id, cant);
        Toast.mostrar(res.mensaje, res.exito ? 'exito' : 'error');
        if (res.exito) {
          this.alActualizar(true);
        }
        this.reRenderConScroll(card, () => this.renderHorno(card));
      });
    });
  }

  // ─── PANEL 3: MOSTRADOR (Precios y Ventas) ───
  private renderMostrador(card: HTMLElement): void {
    const atencion = this.motor.obtenerCapacidadAtencion();
    const sueldos = this.motor.obtenerSueldosDiariosComprometidos();
    const gastosFijos = this.motor.obtenerGastoFijoDiario();
    const costosFijosTotal = sueldos + gastosFijos;
    const puntoEq = this.motor.obtenerPuntoEquilibrioPizzas();
    const textoEquilibrio = Number.isFinite(puntoEq)
      ? `⚖️ Punto de equilibrio hoy: necesitas vender aprox. <strong>${puntoEq} pizzas</strong> para cubrir <strong>Bs ${formatearBs(costosFijosTotal)}</strong> (Bs ${formatearBs(gastosFijos)} local + Bs ${formatearBs(sueldos)} sueldos).`
      : '⚠️ Tus precios están por debajo del costo: con estos márgenes no alcanzas el punto de equilibrio.';

    const evento = this.motor.obtenerEventoDia();
    const bannerEvento = evento && evento.factorDemanda
      ? `<div class="evento-banner">${evento.icono} <strong>${escaparHTML(evento.titulo)}:</strong> ${escaparHTML(evento.descripcion)}</div>`
      : '';

    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">🏪 Mostrador y Fijación de Precios</div>
        <button class="btn-close" id="btn-cerrar-modal" aria-label="Cerrar">&times;</button>
      </div>
      <div class="panel-body">
        ${bannerEvento}
        <div class="panel-info-row">
          <span>
            Capacidad de atención: <strong>${atencion}</strong> clientes/día
            <span class="tooltip-badge" tabindex="0" data-tooltip="Capacidad de atención: máximo de clientes que pueden ser cobrados hoy (dueño + cajeros + mejoras).">?</span>
          </span>
          <span>Día: <strong>${this.motor.nombreDia}</strong> (Factor: ${this.motor.factorDia})</span>
        </div>
        <div class="didactica-banner">${textoEquilibrio}</div>
        <div class="item-list" id="lista-precios"></div>
      </div>
    `;

    card.querySelector('#btn-cerrar-modal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cerrar();
    });

    const contenedor = card.querySelector('#lista-precios')!;
    for (const receta of RECETAS) {
      const precioActual = this.motor.obtenerPrecioVenta(receta.id);
      const costoUnitario = this.motor.obtenerCostoUnitarioPizza(receta.id);
      const { margenBs, margenPct } = this.motor.obtenerMargenUnitarioPizza(receta.id, precioActual);
      const rangoDemanda = this.motor.calcularRangoDemanda(receta.id);
      const stock = this.motor.obtenerPizzas(receta.id);
      const margenClass = margenBs > 0 ? 'margen-pos' : 'margen-neg';
      const demandaTexto = rangoDemanda.min === rangoDemanda.max
        ? `${rangoDemanda.esperada}`
        : `${rangoDemanda.min}–${rangoDemanda.max}`;

      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-details">
          <div class="item-name">
            ${escaparHTML(receta.nombre)}
            <span class="badge-margen ${margenClass}" data-margen-id="${receta.id}">
              Margen: Bs ${formatearBs(margenBs)} (${margenPct}%)
            </span>
          </div>
          <div class="item-sub">Costo: Bs ${formatearBs(costoUnitario)} | Ref: Bs ${receta.precioReferencia} | Stock: ${stock} | Demanda est.: ${demandaTexto}</div>
        </div>
        <div class="item-controls">
          <span>Bs</span>
          <input type="number" inputmode="numeric" class="price-input" data-id="${receta.id}" value="${precioActual}" min="${PRECIO_VENTA_MIN}" max="${PRECIO_VENTA_MAX}" step="1" />
          <button class="btn-mini btn-guardar-precio" data-id="${receta.id}">Fijar</button>
        </div>
      `;
      contenedor.appendChild(row);
    }

    // Actualizar etiqueta de margen en vivo mientras el alumno edita el precio
    card.querySelectorAll('.price-input').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const input = e.currentTarget as HTMLInputElement;
        const id = input.getAttribute('data-id')!;
        const val = Number(input.value);
        const badge = card.querySelector(`[data-margen-id="${id}"]`);
        if (!badge || !Number.isFinite(val) || val <= 0) return;
        const { margenBs, margenPct } = this.motor.obtenerMargenUnitarioPizza(id, val);
        badge.textContent = `Margen: Bs ${formatearBs(margenBs)} (${margenPct}%)`;
        badge.classList.toggle('margen-pos', margenBs > 0);
        badge.classList.toggle('margen-neg', margenBs <= 0);
      });
    });

    card.querySelectorAll('.btn-guardar-precio').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const id = target.getAttribute('data-id')!;
        const input = card.querySelector(`input[data-id="${id}"]`) as HTMLInputElement;
        const crudo = input.value.trim();
        const nuevoPrecio = Number(crudo);
        if (crudo === '' || !Number.isInteger(nuevoPrecio)) {
          Toast.mostrar(`Ingresa un precio entero entre Bs ${PRECIO_VENTA_MIN} y Bs ${PRECIO_VENTA_MAX}.`, 'error');
          input.value = String(this.motor.obtenerPrecioVenta(id));
          return;
        }
        const res = this.motor.fijarPrecio(id, nuevoPrecio);
        Toast.mostrar(res.mensaje, res.exito ? 'exito' : 'error');
        if (res.exito) {
          this.alActualizar(false);
        }
        this.reRenderConScroll(card, () => this.renderMostrador(card));
      });
    });
  }

  // ─── PANEL 4: OFICINA (Empleados y Mejoras) ───
  private renderOficina(card: HTMLElement): void {
    const sueldosComprometidos = this.motor.obtenerSueldosDiariosComprometidos();

    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">💼 Oficina de Personal y Mejoras</div>
        <button class="btn-close" id="btn-cerrar-modal">&times;</button>
      </div>
      <div class="panel-body">
        <div class="panel-info-row">
          <span>Nivel: <strong>Nivel ${this.motor.nivel}</strong> (Máx. ${this.motor.nivel} por rol)</span>
          <span>Sueldos diarios: <strong>Bs ${formatearBs(sueldosComprometidos)}/día</strong></span>
        </div>
        <div class="didactica-banner">
          💡 <strong>Consejo de gestión:</strong> los empleados suman capacidad pero generan un <em>gasto fijo diario</em> aunque no vendas; las mejoras se pagan una sola vez.
        </div>
        
        <h4 style="margin-top: 6px;">Personal</h4>
        <div class="item-list" id="lista-empleados"></div>

        <h4 style="margin-top: 10px;">Mejoras de Infraestructura</h4>
        <div class="item-list" id="lista-mejoras"></div>
      </div>
    `;

    card.querySelector('#btn-cerrar-modal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cerrar();
    });

    // Empleados
    const contenedorEmp = card.querySelector('#lista-empleados')!;
    for (const tipo of TIPOS_EMPLEADO) {
      const contratados = this.motor.obtenerEmpleados(tipo.id);
      const alTope = contratados >= this.motor.nivel;
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-details">
          <div class="item-name">${escaparHTML(tipo.nombre)} (${contratados}/${this.motor.nivel})</div>
          <div class="item-sub">${escaparHTML(tipo.efecto)} | Sueldo: Bs ${formatearBs(tipo.sueldoDiario)}/día</div>
        </div>
        <div class="item-controls">
          <button class="btn-mini btn-contratar" data-id="${tipo.id}" ${alTope ? 'disabled' : ''}>Contratar</button>
          <button class="btn-mini btn-despedir" data-id="${tipo.id}" ${contratados <= 0 ? 'disabled' : ''}>Despedir</button>
        </div>
      `;
      contenedorEmp.appendChild(row);
    }

    // Mejoras
    const roiOrientativo: Record<string, string> = {
      horno_mediano: 'ROI aprox.: ~3 días a plena capacidad',
      bodega_ampliada: 'Permite compras mayores sin frenar producción',
      batidora_industrial: 'Ahorra ~Bs 1.2 por pizza (ROI aprox. ~25 días)',
      caja_moderna: 'ROI aprox.: ~4 días con demanda alta',
      horno_industrial: 'ROI aprox.: ~4 días a plena capacidad',
      salon_comedor: 'Atrae +15% clientes diarios de forma permanente',
      reparto_delivery: 'Impulsa +25% ventas y +15 atención para dominar Nivel 4–5',
    };

    const contenedorMej = card.querySelector('#lista-mejoras')!;
    for (const mej of MEJORAS) {
      const comprada = this.motor.tieneMejora(mej.bit);
      const nivelReq = mej.nivelRequerido;
      const puedeComprar = !comprada && this.motor.nivel >= nivelReq && this.motor.capital >= mej.costo;
      const notaRoi = roiOrientativo[mej.id] ?? '';

      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-details">
          <div class="item-name">${escaparHTML(mej.nombre)} ${comprada ? '✅' : ''}</div>
          <div class="item-sub">${escaparHTML(mej.descripcion)} | Requiere Nivel ${nivelReq} | Costo: Bs ${formatearBs(mej.costo)}</div>
          ${notaRoi && !comprada ? `<div class="item-roi">📈 ${escaparHTML(notaRoi)}</div>` : ''}
        </div>
        <div class="item-controls">
          <button class="btn-mini btn-comprar-mejora" data-id="${mej.id}" ${!puedeComprar ? 'disabled' : ''}>
            ${comprada ? 'Adquirida' : 'Comprar'}
          </button>
        </div>
      `;
      contenedorMej.appendChild(row);
    }

    // Event listeners
    card.querySelectorAll('.btn-contratar').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-id')!;
        const res = this.motor.contratarEmpleado(id);
        Toast.mostrar(res.mensaje, res.exito ? 'exito' : 'error');
        if (res.exito) {
          this.alActualizar(false);
        }
        this.reRenderConScroll(card, () => this.renderOficina(card));
      });
    });

    card.querySelectorAll('.btn-despedir').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-id')!;
        const res = this.motor.despedirEmpleado(id);
        Toast.mostrar(res.mensaje, res.exito ? 'exito' : 'error');
        if (res.exito) {
          this.alActualizar(false);
        }
        this.reRenderConScroll(card, () => this.renderOficina(card));
      });
    });

    card.querySelectorAll('.btn-comprar-mejora').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-id')!;
        const res = this.motor.comprarMejora(id);
        Toast.mostrar(res.mensaje, res.exito ? 'exito' : 'error');
        if (res.exito) {
          this.alActualizar(true);
        }
        this.reRenderConScroll(card, () => this.renderOficina(card));
      });
    });
  }

  // ─── PANEL 5: RESUMEN DE CIERRE DE JORNADA ───
  private renderResumen(card: HTMLElement, resumen?: ResumenJornada): void {
    if (!resumen) return;

    const gananciaClass = resumen.ganancia >= 0 ? 'ganancia-pos' : 'ganancia-neg';
    const gananciaSigno = resumen.ganancia >= 0 ? '+' : '';

    let filasVentasHtml = '';
    for (const v of resumen.ventas) {
      const receta = RECETAS.find((r) => r.id === v.pizzaId);
      filasVentasHtml += `
        <div class="item-row" style="padding: 6px 12px;">
          <div>
            <strong>${escaparHTML(receta?.nombre ?? v.pizzaId)}:</strong> ${v.vendidas} vendidas (Demanda: ${v.demanda})
            <div class="item-sub">Ingreso: Bs ${formatearBs(v.ingreso)} | Perdidas por stock: ${v.perdidaPorStock} | Perdidas por cajeros: ${v.perdidaPorCajeros}</div>
          </div>
        </div>
      `;
    }

    let mensajesEduHtml = '';
    if (resumen.mensajesEducativos.length > 0) {
      mensajesEduHtml = `
        <div class="mensajes-educativos">
          <strong>💡 Análisis y Consecuencias de tus Decisiones:</strong>
          ${resumen.mensajesEducativos.map((m) => `<div class="mensaje-edu">• ${escaparHTML(m)}</div>`).join('')}
        </div>
      `;
    }

    const mostrarVictoria = this.motor.victoria && !this.motor.victoriaMostrada;
    let bannerFinal = '';
    if (resumen.quiebra) {
      bannerFinal = `
        <div class="banner-quiebra">
          💥 <strong>¡QUIEBRA!</strong> Tu capital cayó a Bs ${formatearBs(resumen.capitalFinal)}. No pudiste cubrir los gastos del negocio.
        </div>
      `;
    } else if (mostrarVictoria) {
      bannerFinal = `
        <div class="banner-victoria">
          🏆 <strong>¡VICTORIA EMPRESARIAL!</strong> Alcanzaste el Nivel 5 (Bs 25.000+ de capital histórico).
        </div>
      `;
    }

    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">📊 Resumen del Día ${resumen.dia} (${escaparHTML(resumen.nombreDia)})</div>
      </div>
      <div class="panel-body">
        ${bannerFinal}
        <div class="resumen-finanzas">
          <div class="finanza-box">
            <div class="item-sub">
              Ingreso por Ventas
              <span class="tooltip-badge" tabindex="0" data-tooltip="Ingreso: dinero total que entra por vender pizzas, antes de restar costos y gastos.">?</span>
            </div>
            <strong style="color: var(--accent-green);">+ Bs ${formatearBs(resumen.ingresos)}</strong>
          </div>
          <div class="finanza-box">
            <div class="item-sub">
              Costo de Insumos
              <span class="tooltip-badge" tabindex="0" data-tooltip="Costo: inversión en ingredientes necesarios para fabricar el producto.">?</span>
            </div>
            <strong style="color: var(--accent-red);">- Bs ${formatearBs(resumen.costoInsumos)}</strong>
          </div>
          <div class="finanza-box">
            <div class="item-sub">
              Inversión en Mejoras
              <span class="tooltip-badge" tabindex="0" data-tooltip="Inversión de capital en equipamiento permanente de la pizzería.">?</span>
            </div>
            <strong style="color: var(--accent-red);">- Bs ${formatearBs(resumen.costoMejoras)}</strong>
          </div>
          <div class="finanza-box">
            <div class="item-sub">
              Gasto en Sueldos
              <span class="tooltip-badge" tabindex="0" data-tooltip="Gasto: pago operativo fijo (como sueldos) que se paga al cierre aunque no haya ventas.">?</span>
            </div>
            <strong style="color: var(--accent-red);">- Bs ${formatearBs(resumen.sueldos)}</strong>
          </div>
          <div class="finanza-box">
            <div class="item-sub">
              Gastos Fijos Local
              <span class="tooltip-badge" tabindex="0" data-tooltip="Alquiler, luz y gas del local. Se cobra cada día según el nivel de la pizzería.">?</span>
            </div>
            <strong style="color: var(--accent-red);">- Bs ${formatearBs(resumen.gastosFijos)}</strong>
          </div>
          <div class="finanza-box ${gananciaClass}">
            <div class="item-sub">Ganancia Neta del Día</div>
            <strong>${gananciaSigno} Bs ${formatearBs(resumen.ganancia)}</strong>
          </div>
        </div>

        ${resumen.pizzasDescartadas > 0
        ? `<div class="didactica-banner" style="font-size: 12px; border-color: rgba(235,59,90,0.45); background: rgba(235,59,90,0.12);">🗑️ <strong>Merma del día:</strong> se descartaron <strong>${resumen.pizzasDescartadas} pizza(s) horneada(s)</strong> que no se vendieron al cierre. Los insumos crudos en bodega sí se conservan.</div>`
        : ''}

        ${resumen.costoInsumos > 0 && this.motor.obtenerTotalBodega() > 0
        ? `<div class="didactica-banner" style="font-size: 12px;">📦 <strong>Flujo de caja vs. bodega:</strong> compraste insumos por Bs ${formatearBs(resumen.costoInsumos)} hoy, y te quedan <strong>${this.motor.obtenerTotalBodega()} insumos crudos</strong> en bodega para usar mañana.</div>`
        : ''}

        <div class="panel-info-row">
          <span>Capital final: <strong>Bs ${formatearBs(resumen.capitalFinal)}</strong></span>
          <span>Nivel actual: <strong>Nivel ${this.motor.nivel}</strong></span>
        </div>

        ${this.generarDesgloseVisualHTML(resumen)}

        ${this.generarGraficoCapitalSVG(this.motor.obtenerHistorialDiario())}

        <h4 style="margin-top: 4px;">Detalle de Ventas</h4>
        <div class="item-list">${filasVentasHtml}</div>

        ${mensajesEduHtml}

        ${this.generarHistorialMovimientosHTML()}

        <div style="margin-top: 10px; display: flex; justify-content: flex-end; gap: 8px;">
          ${resumen.quiebra
        ? `<button id="btn-reintentar" class="btn-action" style="background: var(--accent-red);">💥 Reiniciar Partida</button>`
        : mostrarVictoria
          ? `<button id="btn-reintentar" class="btn-secondary">🔄 Nueva Partida</button>
             <button id="btn-siguiente-dia" class="btn-action">➡️ Seguir Jugando</button>`
          : `<button id="btn-siguiente-dia" class="btn-action">➡️ Iniciar Día Siguiente</button>`
      }
        </div>
      </div>
    `;

    card.querySelector('#btn-siguiente-dia')?.addEventListener('click', () => {
      this.alAvanzarDia();
      this.cerrar();
    });

    card.querySelector('#btn-reintentar')?.addEventListener('click', () => {
      this.alReiniciarPartida();
      this.cerrar();
    });
  }

  /** Desglose visual horizontal: Ingresos vs Costos vs Fijos/Sueldos */
  private generarDesgloseVisualHTML(resumen: ResumenJornada): string {
    const costos = resumen.costoInsumos + resumen.costoMejoras;
    const fijos = resumen.sueldos + resumen.gastosFijos;
    const maxVal = Math.max(1, resumen.ingresos, costos, fijos);
    const pctIng = Math.round((resumen.ingresos / maxVal) * 100);
    const pctCos = Math.round((costos / maxVal) * 100);
    const pctFij = Math.round((fijos / maxVal) * 100);

    return `
      <div class="chart-box">
        <div class="chart-title">📊 Ingresos vs Costos vs Fijos/Sueldos</div>
        <div class="bar-row">
          <span class="bar-label">Ingresos</span>
          <div class="bar-track"><div class="bar-fill bar-ingresos" style="width:${pctIng}%"></div></div>
          <span class="bar-val">Bs ${formatearBs(resumen.ingresos)}</span>
        </div>
        <div class="bar-row">
          <span class="bar-label">Costos</span>
          <div class="bar-track"><div class="bar-fill bar-costos" style="width:${pctCos}%"></div></div>
          <span class="bar-val">Bs ${formatearBs(costos)}</span>
        </div>
        <div class="bar-row">
          <span class="bar-label">Fijos</span>
          <div class="bar-track"><div class="bar-fill bar-sueldos" style="width:${pctFij}%"></div></div>
          <span class="bar-val">Bs ${formatearBs(fijos)}</span>
        </div>
      </div>
    `;
  }

  /** Gráfico de línea del capital por día dibujado a mano con SVG (sin librerías) */
  private generarGraficoCapitalSVG(registros: readonly RegistroDiario[]): string {
    const puntosDatos = [
      { dia: 0, capital: CAPITAL_INICIAL },
      ...registros.map((r) => ({ dia: r.dia, capital: r.capitalFinal })),
    ];

    const w = 480;
    const h = 110;
    const padX = 42;
    const padY = 16;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2;

    const valores = puntosDatos.map((p) => p.capital);
    const minCap = Math.min(...valores, 0);
    const maxCap = Math.max(...valores, CAPITAL_INICIAL + 500);
    const rango = Math.max(1, maxCap - minCap);

    const coords = puntosDatos.map((p, idx) => {
      const x = padX + (puntosDatos.length === 1 ? innerW / 2 : (idx / (puntosDatos.length - 1)) * innerW);
      const y = padY + innerH - ((p.capital - minCap) / rango) * innerH;
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...p };
    });

    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const circulos = coords
      .map(
        (c) =>
          `<circle cx="${c.x}" cy="${c.y}" r="3.5" fill="#f7b731" stroke="#121420" stroke-width="1.5"><title>Día ${c.dia}: Bs ${c.capital}</title></circle>`
      )
      .join('');

    return `
      <div class="chart-box">
        <div class="chart-title">📈 Evolución del Capital (Bs)</div>
        <svg viewBox="0 0 ${w} ${h}" class="capital-svg" aria-label="Gráfico de capital por día">
          <line x1="${padX}" y1="${padY}" x2="${padX}" y2="${h - padY}" stroke="#4b6584" stroke-width="1" />
          <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#4b6584" stroke-width="1" />
          <text x="${padX - 4}" y="${padY + 6}" text-anchor="end" fill="#a4b0be" font-size="9">${maxCap}</text>
          <text x="${padX - 4}" y="${h - padY}" text-anchor="end" fill="#a4b0be" font-size="9">${minCap}</text>
          <polyline fill="none" stroke="#f7b731" stroke-width="2.5" stroke-linejoin="round" points="${polyline}" />
          ${circulos}
        </svg>
      </div>
    `;
  }

  /** Historial de movimientos leyendo el buffer circular (más recientes primero) */
  private generarHistorialMovimientosHTML(): string {
    const movimientos = this.motor.obtenerHistorial().slice(-15).reverse();
    if (movimientos.length === 0) return '';

    const filas = movimientos
      .map((m) => {
        const signo = m.monto > 0 ? '+' : '';
        const color = m.monto > 0 ? 'var(--accent-green)' : m.monto < 0 ? 'var(--accent-red)' : 'var(--text-muted)';
        const montoStr = m.monto === 0 ? '—' : `${signo}Bs ${formatearBs(m.monto)}`;
        return `
          <div class="hist-row">
            <span class="hist-desc">Día ${m.dia} · ${escaparHTML(m.descripcion)}</span>
            <span class="hist-monto" style="color:${color};">${montoStr}</span>
          </div>
        `;
      })
      .join('');

    return `
      <details class="hist-details">
        <summary>📜 Historial de Movimientos (${this.motor.obtenerHistorial().length} en buffer)</summary>
        <div class="hist-list">${filas}</div>
      </details>
    `;
  }

  // ─── PANEL 6: GESTIÓN DE PARTIDA ───
  private renderPartida(card: HTMLElement): void {
    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">💾 Gestión de Partida</div>
        <button class="btn-close" id="btn-cerrar-modal">&times;</button>
      </div>
      <div class="panel-body">
        <p class="item-sub">El progreso se guarda automáticamente en tu navegador al cerrar cada jornada.</p>

        <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 10px;">
          <button id="btn-exportar" class="btn-secondary" style="padding: 10px;">📥 Exportar Partida (.json)</button>
          
          <label class="btn-secondary" style="padding: 10px; text-align: center; cursor: pointer;">
            📤 Importar Partida (.json)
            <input type="file" id="input-importar" accept=".json" style="display: none;" />
          </label>

          <button id="btn-repetir-tutorial" class="btn-secondary" style="padding: 10px;">🎓 Repetir Tutorial</button>

          <button id="btn-nueva-partida" class="btn-mini" style="background: var(--accent-red); padding: 10px; margin-top: 10px;">
            ⚠️ Iniciar Nueva Partida (Borrar progreso)
          </button>
        </div>
      </div>
    `;

    card.querySelector('#btn-cerrar-modal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cerrar();
    });

    card.querySelector('#btn-exportar')?.addEventListener('click', () => {
      this.alExportarPartida();
    });

    const fileInput = card.querySelector('#input-importar') as HTMLInputElement;
    fileInput?.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) {
        this.alImportarPartida(fileInput.files[0]);
        this.cerrar();
      }
    });

    card.querySelector('#btn-repetir-tutorial')?.addEventListener('click', () => {
      this.alRepetirTutorial?.();
      this.cerrar();
    });

    card.querySelector('#btn-nueva-partida')?.addEventListener('click', () => {
      if (confirm('¿Estás seguro de que deseas reiniciar la partida desde cero?')) {
        this.alReiniciarPartida();
        this.cerrar();
      }
    });
  }

  // ─── PANEL 7: GLOSARIO ECONÓMICO ───
  private renderGlosario(card: HTMLElement): void {
    const conceptos: Array<{ termino: string; definicion: string; ejemplo: string }> = [
      {
        termino: 'Ingreso',
        definicion: 'Todo el dinero que entra a tu caja por las ventas del día, antes de restar costos o gastos.',
        ejemplo: 'Vender 10 Margaritas a Bs 35 = Bs 350 de ingreso.',
      },
      {
        termino: 'Costo Variable',
        definicion: 'Inversión en ingredientes que crece según cuántas pizzas produces.',
        ejemplo: 'Una Margarita usa masa (4) + salsa (2) + queso (6) = Bs 12.',
      },
      {
        termino: 'Gasto Fijo',
        definicion: 'Pago operativo que debes cubrir al cerrar el día aunque no vendas ninguna pizza.',
        ejemplo: 'Un cocinero cuesta Bs 120/día vendas 0 o 35 pizzas.',
      },
      {
        termino: 'Margen Unitario',
        definicion: 'Ganancia bruta que deja cada pizza vendida: Precio de venta − Costo de receta.',
        ejemplo: 'Bs 35 − Bs 12 = Bs 23 de margen (66%).',
      },
      {
        termino: 'Punto de Equilibrio',
        definicion: 'Cantidad mínima de pizzas que debes vender hoy para cubrir tus gastos fijos sin perder dinero.',
        ejemplo: 'Si pagas Bs 120 en sueldos y ganas Bs 23 por pizza, necesitas vender 6 pizzas.',
      },
      {
        termino: 'Liquidez y Capital',
        definicion: 'Dinero disponible en caja para pagar insumos, mejoras y sueldos. Si cae bajo Bs 0 al cierre, quiebras.',
        ejemplo: 'Evita gastar todo tu capital en bodega si tienes sueldos pendientes.',
      },
      {
        termino: 'Retorno de Inversión (ROI)',
        definicion: 'Tiempo que tarda una mejora en pagarse sola gracias a las ventas extra o ahorros que genera.',
        ejemplo: 'El Horno mediano (Bs 800) se paga en pocos días si te permite vender 15 pizzas más.',
      },
    ];

    const itemsHtml = conceptos
      .map(
        (c) => `
          <div class="glosario-item">
            <div class="glosario-term">📘 ${escaparHTML(c.termino)}</div>
            <div class="glosario-def">${escaparHTML(c.definicion)}</div>
            <div class="glosario-ej">Ej.: ${escaparHTML(c.ejemplo)}</div>
          </div>
        `
      )
      .join('');

    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">📘 Glosario Económico</div>
        <button class="btn-close" id="btn-cerrar-modal">&times;</button>
      </div>
      <div class="panel-body">
        <p class="item-sub">Conceptos básicos de administración aplicados directamente a tu pizzería:</p>
        <div class="item-list">${itemsHtml}</div>
      </div>
    `;

    card.querySelector('#btn-cerrar-modal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cerrar();
    });
  }

  // ─── PANEL 8: CONFIRMACIÓN PREVENTIVA DE APERTURA ───
  private renderConfirmarApertura(card: HTMLElement): void {
    const sueldos = this.motor.obtenerSueldosDiariosComprometidos();
    const fijos = this.motor.obtenerGastoFijoDiario();
    const totalFijos = sueldos + fijos;
    const avisoSueldos = `Al cerrar tendrás que cubrir <strong>Bs ${formatearBs(totalFijos)}</strong> en gastos fijos y sueldos sin generar ingresos.`;

    card.innerHTML = `
      <div class="panel-header">
        <div class="panel-title">⚠️ ¿Abrir sin pizzas listas?</div>
        <button class="btn-close" id="btn-cerrar-modal">&times;</button>
      </div>
      <div class="panel-body">
        <p style="font-size: 14px; line-height: 1.5;">
          Actualmente tienes <strong>0 pizzas terminadas</strong> para vender. ${avisoSueldos}
        </p>
        <p class="item-sub">
          Tip: entra al <strong>🔥 Horno & Cocina</strong> para producir pizzas (o usa el botón rápido <strong>⚡ +5</strong>).
        </p>
        <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 12px;">
          <button id="btn-volver-preparar" class="btn-action">🔥 Volver a preparar</button>
          <button id="btn-abrir-igual" class="btn-secondary">Abrir de todas formas</button>
        </div>
      </div>
    `;

    card.querySelector('#btn-cerrar-modal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cerrar();
    });

    card.querySelector('#btn-volver-preparar')?.addEventListener('click', () => {
      this.cerrar();
    });

    card.querySelector('#btn-abrir-igual')?.addEventListener('click', () => {
      this.cerrar();
      this.alConfirmarApertura?.();
    });
  }
}

