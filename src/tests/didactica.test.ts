/**
 * didactica.test.ts
 * Tests de la Etapa 2: costo unitario, margen, punto de equilibrio,
 * progreso de nivel y compra+producción atómica.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { MotorJuego } from '../core/motor-juego';

describe('Etapa 2: Métricas didácticas y agilidad de producción', () => {
  let motor: MotorJuego;

  beforeEach(() => {
    motor = new MotorJuego();
  });

  it('calcula costo unitario y margen correctamente (con y sin Batidora industrial)', () => {
    // Margarita base: masa (4) + salsa (2) + queso (6) = Bs 12
    expect(motor.obtenerCostoUnitarioPizza('margarita')).toBe(12);
    const margenBase = motor.obtenerMargenUnitarioPizza('margarita'); // precio ref 35
    expect(margenBase.margenBs).toBe(23);
    expect(margenBase.margenPct).toBe(66);

    // Con Batidora industrial (-10% masa/salsa/queso): 3.6 + 1.8 + 5.4 = Bs 10.8
    const e = motor.exportarEstado();
    e.capital = 5000;
    e.capitalMaxHistorico = 5000;
    motor.importarEstado(e);
    motor.comprarMejora('batidora_industrial');

    expect(motor.obtenerCostoUnitarioPizza('margarita')).toBe(10.8);
    expect(motor.obtenerMargenUnitarioPizza('margarita', 35).margenBs).toBe(24.2);
  });

  it('calcula el punto de equilibrio diario según sueldos, gastos fijos y márgenes', () => {
    // Sin empleados → Bs 50 de gasto fijo del local / ~23.75 Bs de margen = 3 pizzas
    expect(motor.obtenerPuntoEquilibrioPizzas()).toBe(3);

    // 1 cocinero (Bs 120) + Bs 50 local = Bs 170 → ceil(170/23.75) = 8
    motor.contratarEmpleado('cocinero');
    const pe = motor.obtenerPuntoEquilibrioPizzas();
    expect(pe).toBeGreaterThanOrEqual(7);
    expect(pe).toBeLessThanOrEqual(8);

    // Si los precios bajan por debajo del costo, punto de equilibrio es Infinity
    motor.fijarPrecio('margarita', 10);
    motor.fijarPrecio('pepperoni', 10);
    motor.fijarPrecio('hawaiana', 10);
    expect(motor.obtenerPuntoEquilibrioPizzas()).toBe(Infinity);
  });

  it('calcula progreso hacia el siguiente nivel y maneja nivel máximo', () => {
    const p1 = motor.obtenerProgresoNivel();
    expect(p1.siguienteNivel).toBe(2);
    expect(p1.meta).toBe(3000);
    expect(p1.porcentaje).toBe(67); // 2000 / 3000

    const e = motor.exportarEstado();
    e.capital = 25000;
    e.capitalMaxHistorico = 25000;
    motor.importarEstado(e);

    const pMax = motor.obtenerProgresoNivel();
    expect(pMax.siguienteNivel).toBeNull();
    expect(pMax.porcentaje).toBe(100);
  });

  it('comprarYProducirPizza compra solo los insumos faltantes y produce en un paso', () => {
    // Ya tenemos 2 de masa; para 5 margaritas solo debe comprar 3 masa, 5 salsa, 5 queso
    motor.comprarInsumo('masa', 2); // -8 Bs
    const capitalAntes = motor.capital;

    const res = motor.comprarYProducirPizza('margarita', 5);
    expect(res.exito).toBe(true);
    expect(motor.obtenerPizzas('margarita')).toBe(5);
    expect(motor.obtenerInsumo('masa')).toBe(0);
    expect(motor.obtenerInsumo('salsa')).toBe(0);
    expect(motor.obtenerInsumo('queso')).toBe(0);
    // Costo faltantes: 3*4 + 5*2 + 5*6 = 12 + 10 + 30 = 52 Bs
    expect(motor.capital).toBe(capitalAntes - 52);
  });

  it('comprarYProducirPizza es atómica si falta saldo o espacio en bodega', () => {
    // Dejar casi sin saldo
    const e = motor.exportarEstado();
    e.capital = 20;
    motor.importarEstado(e);

    const res = motor.comprarYProducirPizza('margarita', 5); // necesita 60 Bs
    expect(res.exito).toBe(false);
    expect(motor.capital).toBe(20);
    expect(motor.obtenerTotalBodega()).toBe(0);
    expect(motor.obtenerPizzas('margarita')).toBe(0);
  });

  it('obtenerMaxProducible respeta el mínimo entre insumos disponibles y capacidad restante', () => {
    motor.comprarInsumo('masa', 8);
    motor.comprarInsumo('salsa', 6);
    motor.comprarInsumo('queso', 10);
    expect(motor.obtenerMaxProducible('margarita')).toBe(6);

    motor.producirPizza('margarita', 4);
    expect(motor.obtenerMaxProducible('margarita')).toBe(2);
  });
});
