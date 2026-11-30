import Phaser from 'phaser';
import { MotorJuego } from './core/motor-juego';
import { generarLineaTiempo } from './core/generador-linea-tiempo';
import { ControladorReproduccion } from './core/controlador-reproduccion';
import { GestorHUD } from './ui/gestor-hud';
import { GestorPaneles, type TipoEstacion } from './ui/gestor-paneles';
import { GestorTutorial } from './ui/gestor-tutorial';
import { GestorDev } from './ui/gestor-dev';
import { GestorAudio } from './ui/audio';
import { EscenaPrincipal } from './scenes/escena-principal';
import { Toast } from './ui/toast';
import { SAVE_KEY } from './config/game-config';
import { ANCHO_JUEGO, ALTO_JUEGO } from './config/escena-config';
import type { EstadoJuego, ResumenJornada } from './core/tipos';
import './style.css';

class AplicacionJuego {
  private motor: MotorJuego;
  private hud!: GestorHUD;
  private paneles!: GestorPaneles;
  private tutorial!: GestorTutorial;
  private devPanel!: GestorDev;
  private audio = new GestorAudio();
  private nivelAnterior = 1;
  private ventasAudioPrevias = 0;
  private juegoPhaser!: Phaser.Game;
  private escena!: EscenaPrincipal;
  private controladorReproduccion: ControladorReproduccion | null = null;
  private ultimoResumen: ResumenJornada | null = null;
  private errorCargaAuto: string | null = null;

  constructor() {
    this.motor = new MotorJuego();
    this.cargarPartidaAuto();

    // 1. Crear primero el contenedor de Phaser en el DOM
    const app = document.getElementById('app');
    if (app) {
      const gameContainer = document.createElement('div');
      gameContainer.id = 'game-container';
      app.appendChild(gameContainer);
    }

    Toast.inicializar();
    // 2. Iniciar UI (HUD y modales superpuestos)
    this.iniciarUI();
    // 3. Iniciar Phaser en #game-container
    this.iniciarPhaser();

    if (this.errorCargaAuto) {
      Toast.mostrar(this.errorCargaAuto, 'error', 4000);
    }
  }

  private iniciarUI(): void {
    this.nivelAnterior = this.motor.nivel;
    const soporteFullscreen = Boolean(document.documentElement.requestFullscreen);
    this.hud = new GestorHUD(
      this.motor,
      () => this.manejarBotonPrincipal(),
      () => this.paneles.abrir('partida'),
      () => this.audio.alternarSilencio(),
      this.audio.estaSilenciado,
      () => this.paneles.abrir('glosario'),
      soporteFullscreen ? () => this.alternarPantallaCompleta() : undefined,
      (estacion) => this.seleccionarEstacion(estacion)
    );

    this.paneles = new GestorPaneles(
      this.motor,
      (sonidoCompra = false) => this.actualizarTodo(true, sonidoCompra),
      () => this.avanzarDia(),
      () => this.reiniciarPartida(),
      () => this.exportarPartida(),
      (archivo) => this.importarPartida(archivo),
      () => this.repetirTutorial(),
      () => this.ejecutarAperturaJornada()
    );

    this.tutorial = new GestorTutorial(this.motor, () => this.saltarTutorial());
    this.devPanel = new GestorDev(this.motor);

    // Atajos de teclado 1–4 para abrir estaciones durante la preparación
    window.addEventListener('keydown', (e) => {
      if (this.controladorReproduccion || this.motor.fase !== 'preparar') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mapa: Record<string, TipoEstacion> = {
        '1': 'bodega',
        '2': 'horno',
        '3': 'mostrador',
        '4': 'oficina',
      };
      const estacion = mapa[e.key];
      if (estacion) {
        this.seleccionarEstacion(estacion);
      }
    });

    // Ocultar pantalla de carga inicial una vez montada la UI
    document.getElementById('loading-screen')?.remove();
  }

  private seleccionarEstacion(estacion: TipoEstacion): void {
    if (this.paneles.estaAbierto()) {
      return;
    }
    if (this.controladorReproduccion) {
      Toast.mostrar('La pizzería está abierta. Espera el cierre o pulsa Saltar.');
      return;
    }
    if (this.motor.fase === 'preparar') {
      this.motor.evaluarProgresoTutorial(estacion);
      this.paneles.abrir(estacion);
      this.actualizarTutorial();
    } else if (this.motor.fase === 'cerrar') {
      Toast.mostrar('La jornada está cerrada. Revisa el resumen o inicia el día siguiente.');
    }
  }

  private alternarPantallaCompleta(): void {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignorar si el navegador bloquea pantalla completa
    }
  }

  private refrescarEscalaPhaser(): void {
    if (!this.juegoPhaser?.scale) return;
    this.juegoPhaser.scale.refresh();
  }

  private iniciarPhaser(): void {
    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: 'game-container',
      width: ANCHO_JUEGO,
      height: ALTO_JUEGO,
      backgroundColor: '#121420',
      pixelArt: true,
      roundPixels: true,
      input: {
        touch: {
          capture: false,
        },
      },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [EscenaPrincipal],
    };

    this.juegoPhaser = new Phaser.Game(config);

    // Recalcular escala del canvas al rotar teléfono o cambiar tamaño de visualViewport
    const alRedimensionar = () => this.refrescarEscalaPhaser();
    window.addEventListener('resize', alRedimensionar);
    window.visualViewport?.addEventListener('resize', alRedimensionar);
    window.addEventListener('orientationchange', () => {
      this.refrescarEscalaPhaser();
      window.setTimeout(() => this.refrescarEscalaPhaser(), 250);
    });

    // Conectar eventos cuando la escena esté lista
    this.juegoPhaser.events.once('ready', () => {
      this.escena = this.juegoPhaser.scene.getScene('EscenaPrincipal') as EscenaPrincipal;
      this.escena.events.once('create', () => {
        this.sincronizarEscenaConNucleo(false);
        this.actualizarTutorial();
        if (this.motor.quiebra) {
          this.paneles.abrir('resumen', this.obtenerResumenOQuiebra());
        }
      });
      this.escena.scene.restart({
        alSeleccionarEstacion: (estacion: TipoEstacion) => {
          this.seleccionarEstacion(estacion);
        },
      });
    });
  }

  private manejarBotonPrincipal(): void {
    if (this.controladorReproduccion) return;

    if (this.motor.fase === 'preparar') {
      if (this.motor.obtenerTotalPizzasTerminadas() === 0) {
        this.paneles.abrir('confirmar_apertura');
        return;
      }
      this.ejecutarAperturaJornada();
    } else if (this.motor.fase === 'cerrar') {
      if (this.motor.quiebra) {
        this.paneles.abrir('resumen', this.obtenerResumenOQuiebra());
      } else if (this.ultimoResumen) {
        this.paneles.abrir('resumen', this.ultimoResumen);
      } else {
        this.avanzarDia();
      }
    }
  }

  private ejecutarAperturaJornada(): void {
    if (this.controladorReproduccion || this.motor.fase !== 'preparar') return;
    this.paneles.cerrar();

    // Guardar el número de cajeros antes de abrir (no cambia al cerrar, pero es claro)
    const numCajeros = this.motor.obtenerEmpleados('cajero');
    const precios = this.motor.obtenerPreciosVenta();
    const resumen = this.motor.abrirPizzeria();
    if (!resumen) return;

    this.ultimoResumen = resumen;
    // Persistir inmediatamente el cierre para evitar save-scumming al recargar
    this.guardarPartidaAuto();

    // Generar línea de tiempo determinista a partir del resultado del núcleo
    const eventos = generarLineaTiempo(resumen, this.motor.semillaPartida, resumen.dia);
    const ctrl = new ControladorReproduccion({
      eventos,
      resumen,
      preciosVenta: precios,
    });
    this.controladorReproduccion = ctrl;
    this.ventasAudioPrevias = 0;

    this.hud.setEnReproduccion(true);
    this.actualizarBarraReproduccion();
    this.devPanel.setContextoDia(eventos, ctrl);

    this.escena.iniciarReproduccion(
      ctrl,
      numCajeros,
      () => this.actualizarBarraReproduccion(),
      () => this.finalizarReproduccion()
    );
  }

  private obtenerResumenOQuiebra(): ResumenJornada {
    if (this.ultimoResumen) return this.ultimoResumen;
    return {
      dia: this.motor.dia,
      nombreDia: this.motor.nombreDia,
      ingresos: 0,
      costoInsumos: this.motor.costoInsumosHoy,
      sueldos: 0,
      gastosFijos: this.motor.obtenerGastoFijoDiario(),
      costoMejoras: this.motor.costoMejorasHoy,
      ganancia: 0,
      capitalFinal: this.motor.capital,
      pizzasDescartadas: 0,
      ventas: [],
      mensajesEducativos: [
        '⚠️ ¡Tu capital es negativo! No pudiste cubrir los costos y la pizzería quebró.',
      ],
      quiebra: this.motor.quiebra,
    };
  }

  private actualizarBarraReproduccion(): void {
    if (!this.controladorReproduccion) return;
    const ctrl = this.controladorReproduccion;
    if (ctrl.ventasEnVivo > this.ventasAudioPrevias && !ctrl.terminado) {
      this.ventasAudioPrevias = ctrl.ventasEnVivo;
      this.audio.reproducirVenta();
    }
    this.devPanel.render();
    this.hud.renderReproduccion(ctrl, {
      alAlternarPausa: () => {
        ctrl.alternarPausa();
        this.actualizarBarraReproduccion();
      },
      alCambiarVelocidad: (v) => {
        ctrl.fijarVelocidad(v);
        this.actualizarBarraReproduccion();
      },
      alSaltarDia: () => {
        ctrl.saltar();
        this.escena.limpiarReproduccion();
        this.finalizarReproduccion();
      },
    });
  }

  private finalizarReproduccion(): void {
    const resumen = this.ultimoResumen ?? this.controladorReproduccion?.resumen ?? null;
    this.controladorReproduccion = null;
    this.hud.setEnReproduccion(false);
    this.guardarPartidaAuto();
    this.actualizarTodo();
    if (resumen) {
      this.paneles.abrir('resumen', resumen);
    }
  }

  private avanzarDia(): void {
    if (this.motor.quiebra) {
      this.paneles.abrir('resumen', this.obtenerResumenOQuiebra());
      return;
    }
    this.ultimoResumen = null;
    this.motor.avanzarDia();
    this.guardarPartidaAuto();
    this.actualizarTodo(false, false);
    const evento = this.motor.obtenerEventoDia();
    if (evento) {
      Toast.mostrar(`${evento.icono} ${evento.titulo}: ${evento.descripcion}`, 'info', 4500);
    } else {
      Toast.mostrar(`Comenzando ${this.motor.nombreDia}. ¡Buena suerte con las ventas!`, 'info');
    }
  }

  private actualizarTodo(animar = true, sonidoCompra = false): void {
    if (animar) {
      if (this.motor.nivel > this.nivelAnterior) {
        this.audio.reproducirSubirNivel();
      } else if (sonidoCompra) {
        this.audio.reproducirCompra();
      }
    }
    this.nivelAnterior = this.motor.nivel;

    this.motor.evaluarProgresoTutorial();
    if (animar && this.motor.fase === 'preparar') {
      this.guardarPartidaAuto();
    }
    this.hud.render();
    this.sincronizarEscenaConNucleo(animar);
    this.actualizarTutorial();
    this.devPanel?.render();
  }

  private actualizarTutorial(): void {
    if (!this.tutorial) return;
    const paso = this.tutorial.render(Boolean(this.controladorReproduccion));
    const estacionObjetivo = this.controladorReproduccion ? null : (paso?.estacion ?? null);
    if (this.escena) {
      this.escena.resaltarEstacionTutorial(estacionObjetivo);
    }
    this.hud.resaltarEstacionTutorial(estacionObjetivo);
  }

  private saltarTutorial(): void {
    this.motor.saltarTutorial();
    this.guardarPartidaAuto();
    this.actualizarTutorial();
    Toast.mostrar('Tutorial saltado. Puedes repetirlo desde 💾 Partida.');
  }

  private repetirTutorial(): void {
    this.motor.reiniciarTutorial();
    this.motor.evaluarProgresoTutorial();
    this.guardarPartidaAuto();
    this.actualizarTutorial();
    Toast.mostrar('Tutorial reiniciado.');
  }

  private sincronizarEscenaConNucleo(animar: boolean): void {
    if (!this.escena) return;
    this.escena.sincronizarConNucleo(
      {
        mejorasCompradas: this.motor.mejorasCompradas,
        cocineros: this.motor.obtenerEmpleados('cocinero'),
        cajeros: this.motor.obtenerEmpleados('cajero'),
        nivel: this.motor.nivel,
      },
      animar
    );
  }

  // ─── Guardado y Persistencia ───
  private guardarPartidaAuto(): void {
    try {
      const estado = this.motor.exportarEstado();
      localStorage.setItem(SAVE_KEY, JSON.stringify(estado));
    } catch (e) {
      console.warn('No se pudo guardar automáticamente en localStorage', e);
    }
  }

  private cargarPartidaAuto(): void {
    try {
      const datos = localStorage.getItem(SAVE_KEY);
      if (datos) {
        const parsed = JSON.parse(datos) as EstadoJuego;
        const res = this.motor.importarEstado(parsed);
        if (res.exito) {
          this.ultimoResumen = this.motor.ultimoResumen;
        } else {
          this.errorCargaAuto = `No se pudo cargar el guardado anterior (${res.mensaje}). Se inició una partida nueva.`;
        }
      }
    } catch (e) {
      console.warn('Error cargando guardado automático', e);
      this.errorCargaAuto = 'El guardado automático estaba dañado. Se inició una partida nueva.';
    }
  }

  private reiniciarPartida(): void {
    localStorage.removeItem(SAVE_KEY);
    this.ultimoResumen = null;
    this.motor.reiniciar();
    this.actualizarTodo(false, false);
    Toast.mostrar('Partida reiniciada desde cero.', 'info');
  }

  private exportarPartida(): void {
    const estado = this.motor.exportarEstado();
    const blob = new Blob([JSON.stringify(estado, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pizzeria_save_dia${this.motor.dia}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    Toast.mostrar('Partida descargada exitosamente.', 'exito');
  }

  private importarPartida(archivo: File): void {
    const lector = new FileReader();
    lector.onload = (e) => {
      try {
        const contenido = e.target?.result as string;
        const estado = JSON.parse(contenido) as EstadoJuego;
        const res = this.motor.importarEstado(estado);
        if (res.exito) {
          this.ultimoResumen = this.motor.ultimoResumen;
          this.guardarPartidaAuto();
          this.actualizarTodo(false, false);
          Toast.mostrar(res.mensaje, 'exito');
          if (this.motor.quiebra) {
            this.paneles.abrir('resumen', this.obtenerResumenOQuiebra());
          }
        } else {
          Toast.mostrar(`Error al importar: ${res.mensaje}`, 'error', 4000);
        }
      } catch {
        Toast.mostrar('El archivo seleccionado no es un JSON válido.', 'error', 4000);
      }
    };
    lector.readAsText(archivo);
  }
}

// Iniciar aplicación al cargar el DOM
window.addEventListener('DOMContentLoaded', () => {
  new AplicacionJuego();
});
