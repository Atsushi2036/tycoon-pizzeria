/**
 * etapa4.test.ts
 * Tests de la Etapa 4: eventos contextuales deterministas (Bolivia)
 * y mejoras de Niveles 3–4 (Salón comedor renovado y Servicio de Delivery).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { MotorJuego } from '../core/motor-juego';

describe('Etapa 4: Eventos contextuales y mejoras N3–N4', () => {
  let motor: MotorJuego;

  beforeEach(() => {
    motor = new MotorJuego();
  });

  it('no dispara eventos en los días 1 y 2 para no abrumar el inicio', () => {
    expect(motor.obtenerEventoDia()).toBeNull();
    motor.abrirPizzeria();
    motor.avanzarDia();
    expect(motor.dia).toBe(2);
    expect(motor.obtenerEventoDia()).toBeNull();
  });

  it('genera eventos deterministas a partir del día 3 y aplica sus efectos en demanda o costos', () => {
    // Buscamos un día >= 3 con evento de demanda y uno de bloqueo de queso de forma determinista
    const e = motor.exportarEstado();
    e.capital = 50000;
    e.capitalMaxHistorico = 50000;
    e.semillaPartida = 424242;
    motor.importarEstado(e);

    let vioEventoDemanda = false;
    let vioBloqueoQueso = false;

    for (let d = 1; d <= 40; d++) {
      const ev = motor.obtenerEventoDia();
      if (ev) {
        // Verificar determinismo con otra instancia en el mismo día y semilla
        const copia = new MotorJuego();
        copia.importarEstado(motor.exportarEstado());
        expect(copia.obtenerEventoDia()?.id).toBe(ev.id);

        if (ev.insumoAfectado === 'queso') {
          vioBloqueoQueso = true;
          // Costo base queso = 6; +40% = 8.4
          expect(motor.obtenerCostoInsumo('queso')).toBe(8.4);
        }
        if (ev.factorDemanda && ev.factorDemanda !== 1) {
          vioEventoDemanda = true;
        }
      }
      motor.abrirPizzeria();
      motor.avanzarDia();
    }

    expect(vioEventoDemanda).toBe(true);
    expect(vioBloqueoQueso).toBe(true);
  });

  it('mejora salon_comedor (bit 5, N3) incrementa la demanda diaria en +15%', () => {
    const e = motor.exportarEstado();
    e.capital = 10000;
    e.capitalMaxHistorico = 10000; // Nivel 3
    motor.importarEstado(e);

    const demandaAntes = motor.calcularDemanda('margarita');
    expect(motor.comprarMejora('salon_comedor').exito).toBe(true);
    expect(motor.tieneMejora(5)).toBe(true);

    const demandaDespues = motor.calcularDemanda('margarita');
    expect(demandaDespues).toBeGreaterThan(demandaAntes);
  });

  it('mejora reparto_delivery (bit 6, N4) aumenta demanda (+25%) y atención (+15)', () => {
    const e = motor.exportarEstado();
    e.capital = 15000;
    e.capitalMaxHistorico = 15000; // Nivel 4
    motor.importarEstado(e);

    const atencionAntes = motor.obtenerCapacidadAtencion();
    const demandaAntes = motor.calcularDemanda('margarita');

    expect(motor.comprarMejora('reparto_delivery').exito).toBe(true);
    expect(motor.tieneMejora(6)).toBe(true);

    expect(motor.obtenerCapacidadAtencion()).toBe(atencionAntes + 15);
    expect(motor.calcularDemanda('margarita')).toBeGreaterThan(demandaAntes);
  });
});
