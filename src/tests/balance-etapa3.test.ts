/**
 * balance-etapa3.test.ts
 * Tests de la Etapa 3: gastos fijos del local, merma de pizzas horneadas,
 * variabilidad determinista en rango (±15%) y reparto FIFO cronológico justo.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { MotorJuego } from '../core/motor-juego';

describe('Etapa 3: Gastos fijos, merma, variabilidad y FIFO justo', () => {
  let motor: MotorJuego;

  beforeEach(() => {
    motor = new MotorJuego();
  });

  it('cobra gastos fijos del local al cierre y lleva a quiebra si se opera pasivamente', () => {
    expect(motor.obtenerGastoFijoDiario()).toBe(50);
    const resumen = motor.abrirPizzeria()!;
    expect(resumen.gastosFijos).toBe(50);
    expect(resumen.capitalFinal).toBe(1950);
    expect(motor.obtenerHistorial().some((t) => t.tipo === 'gasto_fijo')).toBe(true);
  });

  it('descarta las pizzas horneadas no vendidas al cierre (merma) pero conserva insumos en bodega', () => {
    // Compramos 20 de cada insumo base, producimos 18 margaritas (sobrarán algunas tras vender 10–14)
    motor.comprarInsumo('masa', 20);
    motor.comprarInsumo('salsa', 20);
    motor.comprarInsumo('queso', 20);
    motor.producirPizza('margarita', 18);

    const resumen = motor.abrirPizzeria()!;
    const vendidas = resumen.ventas.find((v) => v.pizzaId === 'margarita')!.vendidas;
    const sobrantesEsperadas = 18 - vendidas;

    expect(resumen.pizzasDescartadas).toBe(sobrantesEsperadas);
    expect(sobrantesEsperadas).toBeGreaterThan(0);
    expect(motor.obtenerPizzas('margarita')).toBe(0);
    // Los 2 insumos crudos de cada tipo siguen en bodega
    expect(motor.obtenerInsumo('masa')).toBe(2);
    expect(motor.obtenerInsumo('salsa')).toBe(2);
    expect(motor.obtenerInsumo('queso')).toBe(2);
    expect(resumen.mensajesEducativos.some((m) => m.includes('Descartaste'))).toBe(true);
  });

  it('calcula rango de demanda ±15% y la demanda real cae siempre dentro del rango de forma determinista', () => {
    const rango = motor.calcularRangoDemanda('margarita');
    expect(rango.esperada).toBe(12);
    expect(rango.min).toBe(10);
    expect(rango.max).toBe(14);

    // Mismo estado y misma semilla producen exactamente la misma demanda
    const copia = new MotorJuego();
    copia.importarEstado(motor.exportarEstado());

    const r1 = motor.abrirPizzeria()!;
    const r2 = copia.abrirPizzeria()!;

    const d1 = r1.ventas.find((v) => v.pizzaId === 'margarita')!.demanda;
    const d2 = r2.ventas.find((v) => v.pizzaId === 'margarita')!.demanda;
    expect(d1).toBe(d2);
    expect(d1).toBeGreaterThanOrEqual(rango.min);
    expect(d1).toBeLessThanOrEqual(rango.max);
  });

  it('reparte capacidad de cajeros en orden cronológico FIFO justo (Hawaiana también es atendida)', () => {
    // Producimos pizzas de los 3 tipos con capacidad de atención limitada a 15
    motor.contratarEmpleado('cocinero');
    motor.comprarYProducirPizza('margarita', 10);
    motor.comprarYProducirPizza('pepperoni', 10);
    motor.comprarYProducirPizza('hawaiana', 10);

    const resumen = motor.abrirPizzeria()!;
    const hawaiana = resumen.ventas.find((v) => v.pizzaId === 'hawaiana')!;
    // Antes Hawaiana siempre vendía 0 porque Margarita(12)+Pepperoni(11) consumían los 15 cajeros.
    // Con FIFO cronológico real, Hawaiana vende pizzas según el horario en que llegan sus clientes.
    expect(hawaiana.vendidas).toBeGreaterThan(0);
    expect(resumen.eventosLineaTiempo?.length).toBeGreaterThan(0);
  });
});
