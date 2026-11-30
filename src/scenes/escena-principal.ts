import Phaser from 'phaser';
import type { TipoEstacion } from '../ui/gestor-paneles';
import type { EventoCliente } from '../core/tipos';
import { ColaFIFO } from '../core/cola-fifo';
import { ControladorReproduccion } from '../core/controlador-reproduccion';
import { consultarBit } from '../core/mascara-bits';
import { MEJORAS } from '../config/game-config';
import {
  registrarTexturasEntorno,
  registrarTexturasMuebles,
  registrarTexturasPersonajesYEfectos,
} from './pixel-art';
import {
  ANCHO_JUEGO,
  ALTO_JUEGO,
  PLANO_LOCAL,
  PUERTA_ENTRADA,
  ESTACIONES_CONFIG,
  ZONA_MESAS,
  POSICIONES_INTERIOR,
  RUTAS_CLIENTES,
  type ConfigEstacion,
} from '../config/escena-config';

export interface DatosEscenaPrincipal {
  alSeleccionarEstacion: (estacion: TipoEstacion) => void;
}

export interface EstadoVisualNucleo {
  mejorasCompradas: number;
  cocineros: number;
  cajeros: number;
  nivel: number;
}

interface ClienteVisual {
  contenedor: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  pizzaKey: string;
  pasoAnim: number;
  evento: EventoCliente;
  estado: 'entrando' | 'en_fila' | 'atendiendo' | 'saliendo';
  objetivoX: number;
  objetivoY: number;
  waypointIdx: number;
  waypoints: Array<{ x: number; y: number }>;
  puestoIdx: number;
  tiempoRestanteAtencion: number;
}

export class EscenaPrincipal extends Phaser.Scene {
  private alSeleccionarEstacion!: (estacion: TipoEstacion) => void;

  // Estado de reproducción del día (Fase 9)
  private controlador: ControladorReproduccion | null = null;
  private alTickReproduccion: (() => void) | null = null;
  private alTerminarReproduccion: (() => void) | null = null;
  private colaMostrador = new ColaFIFO<ClienteVisual>();
  private clientesActivos: ClienteVisual[] = [];
  private puestosOcupados: Array<ClienteVisual | null> = [];
  private capaClientes!: Phaser.GameObjects.Layer;

  // Capa dinámica de mejoras y personal (Fase 10)
  private capaMejoras!: Phaser.GameObjects.Container;
  private capaPersonal!: Phaser.GameObjects.Container;
  private ultimoEstadoVisual: EstadoVisualNucleo | null = null;

  // Animación de fuego, humo del horno y luz ambiental (Etapas 2–4)
  private spriteHorno: Phaser.GameObjects.Image | null = null;
  private tipoHornoActual: 'base' | 'mediano' | 'industrial' = 'base';
  private timerFuego: Phaser.Time.TimerEvent | null = null;
  private timerHumo: Phaser.Time.TimerEvent | null = null;
  private frameFuego = 0;
  private capaLuzDia: Phaser.GameObjects.Rectangle | null = null;

  // Resaltado del tutorial (Fase 12)
  private marcoTutorial: Phaser.GameObjects.Graphics | null = null;
  private tweenTutorial: Phaser.Tweens.Tween | null = null;

  constructor() {
    super({ key: 'EscenaPrincipal' });
  }

  init(datos: DatosEscenaPrincipal): void {
    this.alSeleccionarEstacion = datos.alSeleccionarEstacion;
  }

  create(): void {
    // 0. Generar texturas pixel art en código (escala ×2 → 480×320 efectivos)
    registrarTexturasEntorno(this);
    registrarTexturasMuebles(this);
    registrarTexturasPersonajesYEfectos(this);
    this.spriteHorno = null;
    this.frameFuego = 0;
    if (this.timerFuego) {
      this.timerFuego.remove(false);
      this.timerFuego = null;
    }
    if (this.timerHumo) {
      this.timerHumo.remove(false);
      this.timerHumo = null;
    }

    // 1. Fondo exterior y pisos de cada ambiente
    this.dibujarExteriorYPisos();

    // 1b. Decoración a ras de suelo (alfombra de oficina bajo muebles)
    this.dibujarDecoracionSuelo();

    // 2. Paredes perimetrales, tabiques interiores y puerta principal
    this.dibujarParedesYPuerta();

    // 2b. Props ambientales pixel art (plantas, archivador, cuadros, cajones, tacho)
    this.dibujarDecoracionAmbiental();

    // 3. Mobiliario cenital base (estantes, cocina, mostrador, mesas, oficina)
    this.dibujarBodega();
    this.dibujarCocinaYHorno();
    this.dibujarMostrador();
    this.dibujarZonaMesas();
    this.dibujarOficina();

    // 3b. Capas dinámicas leídas desde el núcleo (mejoras y personal)
    this.capaMejoras = this.add.container(0, 0);
    this.capaPersonal = this.add.container(0, 0);

    // 4. Zonas clicables con resaltado hover para las 4 estaciones
    for (const cfg of Object.values(ESTACIONES_CONFIG)) {
      this.crearZonaInteractivaEstacion(cfg);
    }

    // 5. Capa para clientes animados durante la reproducción
    this.capaClientes = this.add.layer();

    // 5b. Capa de iluminación ambiental mañana → tarde → noche (debajo del tutorial)
    this.capaLuzDia = this.add
      .rectangle(0, 0, ANCHO_JUEGO, ALTO_JUEGO, 0x000000, 0)
      .setOrigin(0, 0)
      .setDepth(40);

    // 6. Marco de resaltado del tutorial (encima de todo)
    this.marcoTutorial = this.add.graphics();
    this.marcoTutorial.setDepth(50);

    // 7. Animación sutil del fuego y humo del horno (salvo prefers-reduced-motion)
    const reducirMovimiento =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reducirMovimiento) {
      this.timerFuego = this.time.addEvent({
        delay: 260,
        loop: true,
        callback: () => {
          this.frameFuego = 1 - this.frameFuego;
          if (this.spriteHorno && this.spriteHorno.active) {
            this.spriteHorno.setTexture(`horno_${this.tipoHornoActual}_${this.frameFuego}`);
          }
        },
      });

      this.timerHumo = this.time.addEvent({
        delay: 900,
        loop: true,
        callback: () => this.spawnearHumoHorno(),
      });
    }
  }

  /** Resalta con un marco dorado pulsante la estación indicada por el tutorial */
  resaltarEstacionTutorial(estacion: 'bodega' | 'horno' | 'mostrador' | null): void {
    if (!this.marcoTutorial) return;

    if (this.tweenTutorial) {
      this.tweenTutorial.stop();
      this.tweenTutorial = null;
    }

    this.marcoTutorial.clear();
    this.marcoTutorial.setAlpha(1);

    if (!estacion) return;

    const cfg = ESTACIONES_CONFIG[estacion];
    this.marcoTutorial.lineStyle(4, 0xf7b731, 1);
    this.marcoTutorial.strokeRoundedRect(cfg.x - 2, cfg.y - 2, cfg.ancho + 4, cfg.alto + 4, 10);

    const reducirMovimiento =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!reducirMovimiento) {
      this.tweenTutorial = this.tweens.add({
        targets: this.marcoTutorial,
        alpha: 0.25,
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /**
   * Sincroniza las mejoras y el personal visibles con el estado del núcleo.
   * Todo se dibuja a partir del estado del núcleo, nunca al revés.
   */
  sincronizarConNucleo(estado: EstadoVisualNucleo, animar = true): void {
    if (!this.capaMejoras || !this.capaPersonal) return;

    const previo = this.ultimoEstadoVisual;
    const cambioMejoras = !previo || previo.mejorasCompradas !== estado.mejorasCompradas;
    const cambioPersonal = !previo || previo.cocineros !== estado.cocineros || previo.cajeros !== estado.cajeros;
    this.ultimoEstadoVisual = { ...estado };

    if (cambioMejoras) {
      this.spriteHorno = null;
      this.capaMejoras.removeAll(true);
      this.dibujarMejorasDesdeMascara(estado.mejorasCompradas, previo, animar);
    }

    if (cambioPersonal) {
      this.capaPersonal.removeAll(true);
      this.dibujarPersonalDesdeNucleo(estado.cocineros, estado.cajeros, previo, animar);
    }

    // Aviso de subida de nivel
    if (animar && previo && estado.nivel > previo.nivel) {
      this.mostrarAvisoNivel(estado.nivel);
    }
  }

  private dibujarMejorasDesdeMascara(
    mascara: number,
    previo: EstadoVisualNucleo | null,
    animar: boolean
  ): void {
    const recienComprada = (bit: number) =>
      animar && previo !== null && !consultarBit(previo.mejorasCompradas, bit) && consultarBit(mascara, bit);

    // 1. Horno (base vs mediano bit 0 vs industrial bit 4) en pixel art con fuego animado
    const { hornoBase } = POSICIONES_INTERIOR;
    const tieneIndustrial = consultarBit(mascara, 4);
    const tieneMediano = consultarBit(mascara, 0);
    this.tipoHornoActual = tieneIndustrial ? 'industrial' : tieneMediano ? 'mediano' : 'base';

    const contHorno = this.add.container(hornoBase.x, hornoBase.y);
    this.spriteHorno = this.add.image(0, 0, `horno_${this.tipoHornoActual}_${this.frameFuego}`);
    contHorno.add(this.spriteHorno);
    this.capaMejoras.add(contHorno);

    if (recienComprada(4)) {
      this.animarAparicion(contHorno);
      const m = MEJORAS.find((x) => x.bit === 4);
      if (m) this.mostrarTextoFlotante(hornoBase.x, hornoBase.y - 55, `−Bs ${m.costo}`, '#ff6b6b');
    } else if (recienComprada(0)) {
      this.animarAparicion(contHorno);
      const m = MEJORAS.find((x) => x.bit === 0);
      if (m) this.mostrarTextoFlotante(hornoBase.x, hornoBase.y - 55, `−Bs ${m.costo}`, '#ff6b6b');
    }

    // 2. Bodega ampliada (bit 1): estantes extra pixel art
    if (consultarBit(mascara, 1)) {
      const contBodegaExtra = this.add.container(0, 0);
      POSICIONES_INTERIOR.estantesBodegaExtra.forEach((est) => {
        contBodegaExtra.add(
          this.add.image(est.x + est.ancho / 2, est.y + est.alto / 2, 'mueble_estante_oro')
        );
      });
      this.capaMejoras.add(contBodegaExtra);

      if (recienComprada(1)) {
        this.animarAparicion(contBodegaExtra);
        const m = MEJORAS.find((x) => x.bit === 1);
        if (m) this.mostrarTextoFlotante(280, 150, `−Bs ${m.costo}`, '#f39c12');
      }
    }

    // 3. Batidora industrial (bit 2)
    if (consultarBit(mascara, 2)) {
      const bat = POSICIONES_INTERIOR.batidoraIndustrial;
      const contBat = this.add.container(bat.x, bat.y);
      contBat.add(this.add.image(0, 0, 'mejora_batidora'));
      this.capaMejoras.add(contBat);

      if (recienComprada(2)) {
        this.animarAparicion(contBat);
        const m = MEJORAS.find((x) => x.bit === 2);
        if (m) this.mostrarTextoFlotante(bat.x, bat.y - 28, `−Bs ${m.costo}`, '#54a0ff');
      }
    }

    // 4. Caja registradora (base vs caja moderna bit 3)
    const caja = POSICIONES_INTERIOR.cajaRegistradora;
    const contCaja = this.add.container(caja.x + caja.ancho / 2, caja.y - 4);
    contCaja.add(this.add.image(0, 0, consultarBit(mascara, 3) ? 'caja_moderna' : 'caja_base'));
    this.capaMejoras.add(contCaja);

    if (recienComprada(3)) {
      this.animarAparicion(contCaja);
      const m = MEJORAS.find((x) => x.bit === 3);
      if (m) this.mostrarTextoFlotante(caja.x + 22, caja.y - 32, `−Bs ${m.costo}`, '#2ecc71');
    }

    // 5. Salón comedor renovado (bit 5): manteles y centros de mesa dorados
    if (consultarBit(mascara, 5)) {
      for (const mesa of ZONA_MESAS.mesas) {
        const contMesa = this.add.container(mesa.x, mesa.y);
        contMesa.add(this.add.image(0, 0, 'mejora_mesa_mantel'));
        this.capaMejoras.add(contMesa);
        if (recienComprada(5)) {
          this.animarAparicion(contMesa);
        }
      }
      if (recienComprada(5)) {
        const m = MEJORAS.find((x) => x.bit === 5);
        if (m) this.mostrarTextoFlotante(255, 530, `−Bs ${m.costo}`, '#f7b731');
      }
    }

    // 6. Servicio de Delivery (bit 6): scooter con caja térmica cerca de la entrada
    if (consultarBit(mascara, 6)) {
      const delX = 355;
      const delY = 584;
      const contDel = this.add.container(delX, delY);
      contDel.add(this.add.image(0, 0, 'mejora_scooter'));
      this.capaMejoras.add(contDel);

      if (recienComprada(6)) {
        this.animarAparicion(contDel);
        const m = MEJORAS.find((x) => x.bit === 6);
        if (m) this.mostrarTextoFlotante(delX, delY - 24, `−Bs ${m.costo}`, '#ff9f43');
      }
    }
  }

  private dibujarPersonalDesdeNucleo(
    cocineros: number,
    cajeros: number,
    previo: EstadoVisualNucleo | null,
    animar: boolean
  ): void {
    // Cocineros
    for (let i = 0; i < Math.min(cocineros, POSICIONES_INTERIOR.puestosCocineros.length); i++) {
      const pos = POSICIONES_INTERIOR.puestosCocineros[i];
      const esNuevo = animar && previo !== null && i >= previo.cocineros;
      this.crearEmpleadoVisual(pos.x, pos.y, 'cocinero', esNuevo);
    }

    // Cajeros
    for (let i = 0; i < Math.min(cajeros, POSICIONES_INTERIOR.puestosCajeros.length); i++) {
      const pos = POSICIONES_INTERIOR.puestosCajeros[i];
      const esNuevo = animar && previo !== null && i >= previo.cajeros;
      this.crearEmpleadoVisual(pos.x, pos.y, 'cajero', esNuevo);
    }
  }

  private crearEmpleadoVisual(
    x: number,
    y: number,
    rol: 'cocinero' | 'cajero',
    esNuevo: boolean
  ): void {
    const cont = this.add.container(x, y);
    const sprite = this.add.image(0, 0, rol === 'cocinero' ? 'personaje_cocinero' : 'personaje_cajero');
    cont.add(sprite);
    this.capaPersonal.add(cont);

    if (esNuevo) {
      this.animarAparicion(cont);
    }

    const reducirMovimiento =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reducirMovimiento) {
      // Animación suave de "trabajo"
      this.tweens.add({
        targets: cont,
        y: y - 3,
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /** Genera una nubecita pixel art de humo sobre la chimenea del horno */
  private spawnearHumoHorno(): void {
    const x = POSICIONES_INTERIOR.hornoBase.x + 14;
    const y = POSICIONES_INTERIOR.hornoBase.y - 16;
    const humo = this.add.image(x, y, 'fx_humo').setScale(0.7).setAlpha(0.75);
    this.capaMejoras.add(humo);

    this.tweens.add({
      targets: humo,
      y: y - 28,
      x: x + 4,
      scaleX: 1.3,
      scaleY: 1.3,
      alpha: 0,
      duration: 1400,
      ease: 'Sine.easeOut',
      onComplete: () => humo.destroy(),
    });
  }

  /** Moneda pixel art flotante al completar una venta en mostrador */
  private mostrarMonedaVenta(x: number, y: number): void {
    const moneda = this.add.image(x, y, 'fx_moneda').setDepth(35);
    this.tweens.add({
      targets: moneda,
      y: y - 26,
      alpha: 0,
      duration: 550,
      ease: 'Cubic.easeOut',
      onComplete: () => moneda.destroy(),
    });
  }

  private animarAparicion(target: Phaser.GameObjects.Container): void {
    target.setScale(0.2);
    this.tweens.add({
      targets: target,
      scaleX: 1,
      scaleY: 1,
      duration: 380,
      ease: 'Back.easeOut',
    });
  }

  private mostrarTextoFlotante(x: number, y: number, texto: string, color: string): void {
    const txt = this.add.text(x, y, texto, {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '15px',
      fontStyle: 'bold',
      color,
      stroke: '#121420',
      strokeThickness: 4,
    }).setOrigin(0.5);

    this.tweens.add({
      targets: txt,
      y: y - 36,
      alpha: 0,
      duration: 1200,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private mostrarAvisoNivel(nuevoNivel: number): void {
    const banner = this.add.text(
      ANCHO_JUEGO / 2,
      140,
      `⭐ ¡SUBISTE A NIVEL ${nuevoNivel}! ⭐`,
      {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#f7b731',
        backgroundColor: 'rgba(15, 18, 32, 0.9)',
        padding: { x: 16, y: 8 },
        stroke: '#000000',
        strokeThickness: 4,
      }
    ).setOrigin(0.5);

    banner.setScale(0.5);
    this.tweens.add({
      targets: banner,
      scaleX: 1,
      scaleY: 1,
      duration: 300,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: banner,
          y: 110,
          alpha: 0,
          delay: 1400,
          duration: 600,
          onComplete: () => banner.destroy(),
        });
      },
    });
  }

  /** Inicia la reproducción visual de la jornada en la escena */
  iniciarReproduccion(
    controlador: ControladorReproduccion,
    numCajeros: number,
    alTick: () => void,
    alTerminar: () => void
  ): void {
    this.limpiarReproduccion();
    this.controlador = controlador;
    this.alTickReproduccion = alTick;
    this.alTerminarReproduccion = alTerminar;

    const totalPuestos = Math.min(
      RUTAS_CLIENTES.puestosMostrador.length,
      1 + Math.max(0, numCajeros)
    );
    this.puestosOcupados = new Array(totalPuestos).fill(null);
  }

  /** Detiene y limpia todos los clientes visuales (ej. al pulsar Saltar día) */
  limpiarReproduccion(): void {
    for (const cliente of this.clientesActivos) {
      cliente.contenedor.destroy();
    }
    this.clientesActivos = [];
    this.colaMostrador.limpiar();
    this.puestosOcupados = [];
    this.controlador = null;
    this.alTickReproduccion = null;
    this.alTerminarReproduccion = null;
    if (this.capaLuzDia) {
      this.capaLuzDia.setAlpha(0);
    }
  }

  override update(_time: number, delta: number): void {
    if (!this.controlador) return;

    const deltaSeg = delta / 1000;
    const nuevosEventos = this.controlador.avanzar(deltaSeg);

    for (const ev of nuevosEventos) {
      this.spawnearCliente(ev);
    }

    if (!this.controlador.pausado) {
      this.actualizarClientes(deltaSeg * this.controlador.velocidad);
    }

    this.actualizarLuzAmbiental(this.controlador.obtenerProgreso());
    this.alTickReproduccion?.();

    if (this.controlador.terminado) {
      const callbackFin = this.alTerminarReproduccion;
      this.limpiarReproduccion();
      callbackFin?.();
    }
  }

  /** Ajusta el tinte ambiental del día (08:00 mañana → mediodía → atardecer → 20:00 noche) */
  private actualizarLuzAmbiental(progreso: number): void {
    if (!this.capaLuzDia) return;

    if (progreso < 0.25) {
      const alpha = 0.06 * (1 - progreso / 0.25);
      this.capaLuzDia.setFillStyle(0xffeaa7, alpha);
    } else if (progreso < 0.65) {
      this.capaLuzDia.setAlpha(0);
    } else if (progreso < 0.85) {
      const t = (progreso - 0.65) / 0.20;
      this.capaLuzDia.setFillStyle(0xff9f43, 0.12 * t);
    } else {
      const t = Math.min(1, (progreso - 0.85) / 0.15);
      this.capaLuzDia.setFillStyle(0x1b2a4a, 0.12 + 0.10 * t);
    }
  }

  private spawnearCliente(evento: EventoCliente): void {
    const pizzaKey =
      evento.pizzaId === 'margarita' || evento.pizzaId === 'pepperoni' || evento.pizzaId === 'hawaiana'
        ? evento.pizzaId
        : 'margarita';

    const contenedor = this.add.container(
      RUTAS_CLIENTES.entradaExterior.x,
      RUTAS_CLIENTES.entradaExterior.y
    );

    const sprite = this.add.image(0, 0, `cliente_${pizzaKey}_0`);
    contenedor.add(sprite);
    this.capaClientes.add(contenedor);

    const cliente: ClienteVisual = {
      contenedor,
      sprite,
      pizzaKey,
      pasoAnim: 0,
      evento,
      estado: 'entrando',
      objetivoX: RUTAS_CLIENTES.entradaInterior.x,
      objetivoY: RUTAS_CLIENTES.entradaInterior.y,
      waypointIdx: 0,
      waypoints: [
        RUTAS_CLIENTES.entradaInterior,
        RUTAS_CLIENTES.pasilloEspera,
      ],
      puestoIdx: -1,
      tiempoRestanteAtencion: 0,
    };

    this.clientesActivos.push(cliente);
  }

  private actualizarClientes(deltaEscalado: number): void {
    const velocidadPx = 150; // px/seg a x1
    const paso = velocidadPx * deltaEscalado;

    // 1. Mover clientes
    for (const cliente of this.clientesActivos) {
      if (cliente.estado === 'atendiendo') {
        cliente.tiempoRestanteAtencion -= deltaEscalado;
        if (cliente.tiempoRestanteAtencion <= 0) {
          this.finalizarAtencionCliente(cliente);
        }
        continue;
      }

      const dx = cliente.objetivoX - cliente.contenedor.x;
      const dy = cliente.objetivoY - cliente.contenedor.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= paso || dist < 1) {
        cliente.contenedor.setPosition(cliente.objetivoX, cliente.objetivoY);
        this.alLlegarADestino(cliente);
      } else {
        cliente.contenedor.x += (dx / dist) * paso;
        cliente.contenedor.y += (dy / dist) * paso;
        cliente.pasoAnim += deltaEscalado * 6;
        const frame = Math.floor(cliente.pasoAnim) % 2;
        cliente.sprite.setTexture(`cliente_${cliente.pizzaKey}_${frame}`);
      }
    }

    // 2. Asignar frente de la ColaFIFO a puestos libres del mostrador
    for (let i = 0; i < this.puestosOcupados.length; i++) {
      if (this.puestosOcupados[i] === null && !this.colaMostrador.estaVacia()) {
        const siguiente = this.colaMostrador.desencolar()!;
        this.puestosOcupados[i] = siguiente;
        siguiente.estado = 'atendiendo';
        siguiente.puestoIdx = i;
        const puesto = RUTAS_CLIENTES.puestosMostrador[i];
        siguiente.contenedor.setPosition(puesto.x, puesto.y);
        siguiente.tiempoRestanteAtencion = 0.45;
      }
    }

    // 3. Reacomodar posiciones visuales de quienes esperan en la ColaFIFO
    const enFila = this.colaMostrador.obtenerTodos();
    enFila.forEach((c, idx) => {
      const posVisible = Math.min(idx, RUTAS_CLIENTES.filaMaxVisible - 1);
      c.objetivoX = RUTAS_CLIENTES.filaInicio.x;
      c.objetivoY = RUTAS_CLIENTES.filaInicio.y + posVisible * RUTAS_CLIENTES.filaEspaciadoY;
    });

    // 4. Eliminar clientes que ya salieron del local
    this.clientesActivos = this.clientesActivos.filter((c) => {
      if (c.estado === 'saliendo' && c.waypointIdx >= c.waypoints.length) {
        c.contenedor.destroy();
        return false;
      }
      return true;
    });
  }

  private alLlegarADestino(cliente: ClienteVisual): void {
    if (cliente.estado === 'entrando') {
      cliente.waypointIdx++;
      if (cliente.waypointIdx < cliente.waypoints.length) {
        const sig = cliente.waypoints[cliente.waypointIdx];
        cliente.objetivoX = sig.x;
        cliente.objetivoY = sig.y;
      } else {
        // Llegó al mostrador: entra a la ColaFIFO real
        cliente.estado = 'en_fila';
        this.colaMostrador.encolar(cliente);
      }
    } else if (cliente.estado === 'saliendo') {
      cliente.waypointIdx++;
      if (cliente.waypointIdx < cliente.waypoints.length) {
        const sig = cliente.waypoints[cliente.waypointIdx];
        cliente.objetivoX = sig.x;
        cliente.objetivoY = sig.y;
      }
    }
  }

  private finalizarAtencionCliente(cliente: ClienteVisual): void {
    if (cliente.puestoIdx >= 0 && cliente.puestoIdx < this.puestosOcupados.length) {
      this.puestosOcupados[cliente.puestoIdx] = null;
    }

    // Indicador visual del resultado (atendido o causa de pérdida)
    let textoEtiqueta = '🍕';
    let colorTexto = '#2ecc71';
    if (cliente.evento.resultado === 'atendido') {
      const caja = this.add.image(0, 6, 'fx_caja_pizza');
      cliente.contenedor.add(caja);
      this.mostrarMonedaVenta(cliente.contenedor.x, cliente.contenedor.y - 10);
    } else if (cliente.evento.resultado === 'sin_stock') {
      textoEtiqueta = '❌ Sin stock';
      colorTexto = '#ff6b6b';
    } else if (cliente.evento.resultado === 'sin_cajeros') {
      textoEtiqueta = '⏳ Sin cajeros';
      colorTexto = '#feca57';
    }

    const aviso = this.add.text(0, -18, textoEtiqueta, {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: colorTexto,
      backgroundColor: 'rgba(15,18,32,0.75)',
      padding: { x: 4, y: 1 },
    }).setOrigin(0.5);
    cliente.contenedor.add(aviso);

    cliente.estado = 'saliendo';
    cliente.waypointIdx = 0;
    cliente.waypoints = [
      RUTAS_CLIENTES.salidaInterior,
      RUTAS_CLIENTES.salidaExterior,
    ];
    cliente.objetivoX = cliente.waypoints[0].x;
    cliente.objetivoY = cliente.waypoints[0].y;
  }

  /** Dibuja el fondo exterior y los pisos diferenciados de cada zona en pixel art */
  private dibujarExteriorYPisos(): void {
    // Fondo exterior (adoquín nocturno)
    this.add.tileSprite(0, 0, ANCHO_JUEGO, ALTO_JUEGO, 'tile_exterior').setOrigin(0, 0);

    // Piso general del salón de comidas (damero cálido)
    this.add
      .tileSprite(PLANO_LOCAL.x, PLANO_LOCAL.y, PLANO_LOCAL.ancho, PLANO_LOCAL.alto, 'tile_salon')
      .setOrigin(0, 0);

    // Piso Bodega (tablones de madera)
    const bod = ESTACIONES_CONFIG.bodega;
    this.add.tileSprite(bod.x, bod.y, bod.ancho, bod.alto, 'tile_bodega').setOrigin(0, 0);

    // Piso Cocina & Horno (cerámica gris-azulada)
    const hor = ESTACIONES_CONFIG.horno;
    this.add.tileSprite(hor.x, hor.y, hor.ancho, hor.alto, 'tile_cocina').setOrigin(0, 0);

    // Piso Oficina (parquet azulado)
    const ofi = ESTACIONES_CONFIG.oficina;
    this.add.tileSprite(ofi.x, ofi.y, ofi.ancho, ofi.alto, 'tile_oficina').setOrigin(0, 0);

    // Sombra sutil (ambient occlusion) en bordes interiores debajo de paredes
    const ao = this.add.graphics();
    ao.fillStyle(0x000000, 0.24);
    ao.fillRect(PLANO_LOCAL.x + 6, PLANO_LOCAL.y + 6, PLANO_LOCAL.ancho - 12, 10);
    ao.fillStyle(0x000000, 0.16);
    ao.fillRect(PLANO_LOCAL.x + 6, PLANO_LOCAL.y + 6, 8, PLANO_LOCAL.alto - 12);
    // Transición suave bajo Bodega y Cocina
    ao.fillStyle(0x000000, 0.18);
    ao.fillRect(bod.x, bod.y + bod.alto + 4, 250, 7);
    ao.fillRect(hor.x + 120, hor.y + hor.alto + 4, hor.ancho - 120, 7);
    ao.fillRect(ofi.x + 70, ofi.y + 4, ofi.ancho - 70, 7);
  }

  /** Dibuja alfombras y elementos planos a ras de suelo debajo del mobiliario */
  private dibujarDecoracionSuelo(): void {
    this.add.image(805, 493, 'prop_alfombra_oficina');
  }

  /** Dibuja las paredes exteriores, divisiones internas con pasos y puerta de entrada */
  private dibujarParedesYPuerta(): void {
    const { x, y, ancho, alto } = PLANO_LOCAL;
    const grosor = 12;
    const mitad = grosor / 2;
    const puertaIzq = PUERTA_ENTRADA.x - PUERTA_ENTRADA.ancho / 2;
    const puertaDer = PUERTA_ENTRADA.x + PUERTA_ENTRADA.ancho / 2;

    // Sombra proyectada de las paredes exteriores e interiores
    const sombra = this.add.graphics();
    sombra.fillStyle(0x000000, 0.25);
    sombra.fillRect(x, y + mitad, ancho, 6);

    // Paredes perimetrales (ladrillo pixel art)
    this.add.tileSprite(x - mitad, y - mitad, ancho + grosor, grosor, 'tile_pared_h').setOrigin(0, 0);
    this.add.tileSprite(x - mitad, y - mitad, grosor, alto + grosor, 'tile_pared_v').setOrigin(0, 0);
    this.add.tileSprite(x + ancho - mitad, y - mitad, grosor, alto + grosor, 'tile_pared_v').setOrigin(0, 0);

    // Pared inferior dividida por el vano de la puerta principal
    this.add
      .tileSprite(x - mitad, y + alto - mitad, puertaIzq - (x - mitad), grosor, 'tile_pared_h')
      .setOrigin(0, 0);
    this.add
      .tileSprite(puertaDer, y + alto - mitad, x + ancho + mitad - puertaDer, grosor, 'tile_pared_h')
      .setOrigin(0, 0);

    // Tapete de bienvenida y marco de puerta principal en pixel art
    this.add.image(PUERTA_ENTRADA.x, PUERTA_ENTRADA.y - 18, 'prop_tapete');
    this.add.image(PUERTA_ENTRADA.x, PUERTA_ENTRADA.y, 'prop_puerta');

    this.add.text(PUERTA_ENTRADA.x, PUERTA_ENTRADA.y - 36, '▲ ENTRADA', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#f7b731',
    }).setOrigin(0.5);

    // Tabiques internos (con vanos/pasillos abiertos conservando coordenadas)
    const bod = ESTACIONES_CONFIG.bodega;
    const hor = ESTACIONES_CONFIG.horno;
    const ofi = ESTACIONES_CONFIG.oficina;
    const gTabique = 10;
    const mTab = gTabique / 2;

    // División vertical Bodega / Cocina (con paso abierto abajo)
    this.add.tileSprite(bod.x + bod.ancho - mTab, bod.y, gTabique, 150, 'tile_pared_v').setOrigin(0, 0);
    // Pared inferior Bodega (con paso hacia salón)
    this.add.tileSprite(bod.x, bod.y + bod.alto - mTab, 250, gTabique, 'tile_pared_h').setOrigin(0, 0);
    // Pared inferior Cocina (con paso detrás del mostrador)
    this.add
      .tileSprite(hor.x + 120, hor.y + hor.alto - mTab, hor.ancho - 120, gTabique, 'tile_pared_h')
      .setOrigin(0, 0);
    // Paredes Oficina (arriba e izquierda con puerta)
    this.add
      .tileSprite(ofi.x + 70, ofi.y - mTab, ofi.ancho - 70, gTabique, 'tile_pared_h')
      .setOrigin(0, 0);
    this.add
      .tileSprite(ofi.x - mTab, ofi.y + 70, gTabique, ofi.alto - 70, 'tile_pared_v')
      .setOrigin(0, 0);
  }

  /** Dibuja los props pixel art ambientales (plantas, archivador, cuadros, cajones, tacho) */
  private dibujarDecoracionAmbiental(): void {
    // Oficina: archivador sobre la pared superior
    this.add.image(790, 394, 'prop_archivador');

    // Plantas en 4 esquinas despejadas (sin obstruir rutas ni estaciones)
    this.add.image(48, 590, 'prop_planta');
    this.add.image(196, 590, 'prop_planta');
    this.add.image(618, 590, 'prop_planta');
    this.add.image(906, 398, 'prop_planta');

    // Bodega: cajones de madera apilados en esquina superior derecha
    this.add.image(376, 108, 'prop_caja_madera');
    this.add.image(372, 134, 'prop_caja_madera').setScale(0.9);

    // Cocina: tacho metálico en esquina superior izquierda
    this.add.image(432, 104, 'prop_basurero');

    // Cuadros decorativos de pizza en paredes
    this.add.image(700, 88, 'prop_cuadro_pizza');
    this.add.image(68, 310, 'prop_cuadro_pizza');
  }

  /** Dibuja los estantes y cajas de insumos dentro de la Bodega en pixel art */
  private dibujarBodega(): void {
    POSICIONES_INTERIOR.estantesBodega.forEach((est) => {
      this.add.image(est.x + est.ancho / 2, est.y + est.alto / 2, 'mueble_estante');
    });

    // Etiqueta de zona
    const bod = ESTACIONES_CONFIG.bodega;
    this.crearEtiquetaZona(bod.x + 275, bod.y + 32, bod.titulo, bod.subtitulo, '#f39c12');
  }

  /** Dibuja el mesón de preparación en pixel art (el horno se dibuja dinámicamente según mejoras) */
  private dibujarCocinaYHorno(): void {
    const { mesonCocina } = POSICIONES_INTERIOR;
    this.add.image(mesonCocina.x + mesonCocina.ancho / 2, mesonCocina.y + mesonCocina.alto / 2, 'mueble_meson');

    const hor = ESTACIONES_CONFIG.horno;
    this.crearEtiquetaZona(hor.x + 200, hor.y + 205, hor.titulo, hor.subtitulo, '#ff6b6b');
  }

  /** Dibuja el mostrador de atención y vitrina en pixel art (la caja se dibuja dinámicamente) */
  private dibujarMostrador(): void {
    const mos = ESTACIONES_CONFIG.mostrador;
    this.add.image(mos.x + mos.ancho / 2, mos.y + 21, 'mueble_mostrador');

    this.crearEtiquetaZona(mos.x + mos.ancho / 2, mos.y + 66, mos.titulo, mos.subtitulo, '#2ecc71');
  }

  /** Dibuja las mesas y sillas del comedor en pixel art */
  private dibujarZonaMesas(): void {
    for (const m of ZONA_MESAS.mesas) {
      const dist = m.radio + 9;
      const offsets = [
        [0, -dist],
        [0, dist],
        [-dist, 0],
        [dist, 0],
      ];
      for (const [ox, oy] of offsets) {
        this.add.image(m.x + ox, m.y + oy, 'mueble_silla');
      }
      this.add.image(m.x, m.y, 'mueble_mesa');
    }

    this.add.text(95, 448, '🍽️ COMEDOR', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#a4b0be',
    }).setOrigin(0.5);
  }

  /** Dibuja el mobiliario de la Oficina en pixel art */
  private dibujarOficina(): void {
    const esc = POSICIONES_INTERIOR.escritorioOficina;
    this.add.image(esc.x + esc.ancho / 2, esc.y + esc.alto / 2, 'mueble_escritorio');
    this.add.image(esc.x + esc.ancho / 2, esc.y + esc.alto + 18, 'mueble_silla_oficina');

    const ofi = ESTACIONES_CONFIG.oficina;
    this.crearEtiquetaZona(ofi.x + ofi.ancho / 2, ofi.y + 210, ofi.titulo, ofi.subtitulo, '#54a0ff');
  }

  /** Helper para dibujar etiqueta legible en cada zona */
  private crearEtiquetaZona(
    cx: number,
    cy: number,
    titulo: string,
    subtitulo: string,
    colorTitulo: string
  ): void {
    this.add.text(cx, cy - 7, titulo, {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: colorTitulo,
      backgroundColor: 'rgba(15, 18, 32, 0.78)',
      padding: { x: 8, y: 3 },
    }).setOrigin(0.5);

    this.add.text(cx, cy + 13, subtitulo, {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '11px',
      color: '#dfe4ea',
    }).setOrigin(0.5);
  }

  /** Crea la zona interactiva clicable y el borde hover de una estación */
  private crearZonaInteractivaEstacion(cfg: ConfigEstacion): void {
    const bordeHover = this.add.graphics();
    bordeHover.lineStyle(3, cfg.colorAcento, 0.95);
    bordeHover.strokeRoundedRect(cfg.x + 2, cfg.y + 2, cfg.ancho - 4, cfg.alto - 4, 8);
    bordeHover.fillStyle(cfg.colorAcento, 0.08);
    bordeHover.fillRoundedRect(cfg.x + 2, cfg.y + 2, cfg.ancho - 4, cfg.alto - 4, 8);
    bordeHover.setAlpha(0);

    const zona = this.add.zone(cfg.x + cfg.ancho / 2, cfg.y + cfg.alto / 2, cfg.ancho, cfg.alto);
    zona.setInteractive({ useHandCursor: true });

    zona.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch) return;
      this.tweens.add({
        targets: bordeHover,
        alpha: 1,
        duration: 120,
      });
    });

    zona.on('pointerout', () => {
      this.tweens.add({
        targets: bordeHover,
        alpha: 0,
        duration: 120,
      });
    });

    zona.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch) {
        bordeHover.setAlpha(0.85);
        this.time.delayedCall(140, () => {
          bordeHover.setAlpha(0);
        });
      }
      this.alSeleccionarEstacion(cfg.id);
    });
  }
}
