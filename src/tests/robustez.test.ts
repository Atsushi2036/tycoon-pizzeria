/**
 * robustez.test.ts
 * Tests de regresión de la Etapa 1: validación estricta, precisión monetaria,
 * prevención de exploits y blindaje de importación/persistencia.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { MotorJuego } from '../core/motor-juego';
import type { EstadoJuego } from '../core/tipos';
import { escaparHTML, formatearBs } from '../ui/formato';

describe('Etapa 1: Robustez, seguridad y cierre de exploits', () => {
  let motor: MotorJuego;

  beforeEach(() => {
    motor = new MotorJuego();
  });

  // ─── 1.1 Validación numérica estricta ───
  it('rechaza precios NaN, Infinity o decimales sin corromper el capital', () => {
    expect(motor.fijarPrecio('margarita', NaN).exito).toBe(false);
    expect(motor.fijarPrecio('margarita', Infinity).exito).toBe(false);
    expect(motor.fijarPrecio('margarita', 35.5).exito).toBe(false);
    expect(motor.obtenerPrecioVenta('margarita')).toBe(35);

    motor.comprarInsumo('masa', 5);
    motor.comprarInsumo('salsa', 5);
    motor.comprarInsumo('queso', 5);
    motor.producirPizza('margarita', 5);
    const resumen = motor.abrirPizzeria()!;
    expect(Number.isFinite(resumen.ingresos)).toBe(true);
    expect(Number.isFinite(motor.capital)).toBe(true);
  });

  it('rechaza cantidades NaN, negativas o fraccionarias en compra y producción', () => {
    expect(motor.comprarInsumo('masa', NaN).exito).toBe(false);
    expect(motor.comprarInsumo('masa', 0.5).exito).toBe(false);
    expect(motor.comprarInsumo('masa', -3).exito).toBe(false);
    expect(motor.obtenerInsumo('masa')).toBe(0);
    expect(motor.capital).toBe(2000);

    motor.comprarInsumo('masa', 5);
    motor.comprarInsumo('salsa', 5);
    motor.comprarInsumo('queso', 5);
    expect(motor.producirPizza('margarita', NaN).exito).toBe(false);
    expect(motor.producirPizza('margarita', 1.5).exito).toBe(false);
    expect(motor.obtenerPizzas('margarita')).toBe(0);
  });

  // ─── 1.2 Precisión monetaria ───
  it('mantiene precisión monetaria exacta con descuento de Batidora industrial', () => {
    const estado = motor.exportarEstado();
    estado.capital = 9000;
    estado.capitalMaxHistorico = 9000;
    motor.importarEstado(estado);

    expect(motor.comprarMejora('batidora_industrial').exito).toBe(true);
    expect(motor.comprarInsumo('masa', 7).exito).toBe(true);  // 7 * 3.6 = 25.2
    expect(motor.comprarInsumo('salsa', 3).exito).toBe(true); // 3 * 1.8 = 5.4

    expect(motor.costoInsumosHoy).toBe(30.6);
    expect(motor.capital).toBe(7969.4);
  });

  // ─── 1.3 Blindaje de importación y XSS ───
  it('rechaza archivos importados con precios XSS, claves desconocidas o valores corruptos', () => {
    const malicioso = motor.exportarEstado();
    (malicioso.preciosVenta as Record<string, unknown>).margarita = '<img src=x onerror=alert(1)>';
    expect(motor.importarEstado(malicioso).exito).toBe(false);

    const claveDesconocida = motor.exportarEstado();
    (claveDesconocida.inventarioInsumos as Record<string, number>).veneno = 10;
    expect(motor.importarEstado(claveDesconocida).exito).toBe(false);

    const stockNegativo = motor.exportarEstado();
    stockNegativo.inventarioPizzas.margarita = -5;
    expect(motor.importarEstado(stockNegativo).exito).toBe(false);

    const faseInvalida = motor.exportarEstado();
    (faseInvalida as unknown as { fase: string }).fase = 'abrir';
    expect(motor.importarEstado(faseInvalida as EstadoJuego).exito).toBe(false);
  });

  it('recalcula el nivel autoritativamente al importar según capitalMaxHistorico', () => {
    const estado = motor.exportarEstado();
    estado.capital = 2000;
    estado.capitalMaxHistorico = 2000;
    estado.nivel = 5; // manipulado
    expect(motor.importarEstado(estado).exito).toBe(true);
    expect(motor.nivel).toBe(1);
  });

  it('escapa caracteres peligrosos HTML y formatea Bs limpiamente', () => {
    expect(escaparHTML('<img src="x" onerror=\'alert(1)\'>')).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt;'
    );
    expect(formatearBs(7969.400000000001)).toMatch(/7[.,]?969[.,]40/);
  });

  // ─── 1.4 Cierre de exploits ───
  it('impide despedir un cocinero tras usar su capacidad de producción (cierra exploit gratis)', () => {
    motor.contratarEmpleado('cocinero'); // capacidad: 20 + 15 = 35
    motor.comprarInsumo('masa', 35);
    motor.comprarInsumo('salsa', 35);
    motor.comprarInsumo('queso', 35);
    expect(motor.producirPizza('margarita', 35).exito).toBe(true);

    const resDespido = motor.despedirEmpleado('cocinero');
    expect(resDespido.exito).toBe(false);
    expect(motor.obtenerEmpleados('cocinero')).toBe(1);

    const resumen = motor.abrirPizzeria()!;
    expect(resumen.sueldos).toBe(120);
  });

  it('permite despedir un cocinero si aún no se usó su capacidad extra (corrige clic accidental)', () => {
    motor.contratarEmpleado('cocinero');
    expect(motor.despedirEmpleado('cocinero').exito).toBe(true);
    expect(motor.obtenerEmpleados('cocinero')).toBe(0);
  });

  it('bloquea avanzarDia() cuando el jugador está en quiebra', () => {
    motor.comprarInsumo('pepperoni', 100);
    motor.comprarInsumo('jamon', 100);
    motor.comprarMejora('bodega_ampliada');
    motor.contratarEmpleado('cocinero');

    const resumen = motor.abrirPizzeria()!;
    expect(resumen.quiebra).toBe(true);
    expect(motor.quiebra).toBe(true);

    const diaAntes = motor.dia;
    motor.avanzarDia();
    expect(motor.dia).toBe(diaAntes);
    expect(motor.fase).toBe('cerrar');
  });

  it('conserva la misma semillaPartida al avanzar días y persiste ultimoResumen en fase cerrar', () => {
    const semillaInicial = motor.semillaPartida;
    const resumen = motor.abrirPizzeria()!;
    expect(motor.ultimoResumen).toEqual(resumen);

    // Exportar e importar en fase cerrar conserva ultimoResumen
    const copia = new MotorJuego();
    expect(copia.importarEstado(motor.exportarEstado()).exito).toBe(true);
    expect(copia.ultimoResumen?.dia).toBe(resumen.dia);

    motor.avanzarDia();
    expect(motor.semillaPartida).toBe(semillaInicial);
    expect(motor.ultimoResumen).toBeNull();
  });

  it('muestra el mensaje de victoria solo una vez al alcanzar Nivel 5', () => {
    const estado = motor.exportarEstado();
    estado.capital = 26000;
    estado.capitalMaxHistorico = 26000;
    motor.importarEstado(estado);
    // Forzamos victoriaMostrada=false simulando que recién cruza el umbral hoy
    const e2 = motor.exportarEstado();
    e2.victoriaMostrada = false;
    motor.importarEstado(e2);

    const r1 = motor.abrirPizzeria()!;
    expect(r1.mensajesEducativos.some((m) => m.includes('FELICITACIONES'))).toBe(true);

    motor.avanzarDia();
    expect(motor.victoriaMostrada).toBe(true);

    const r2 = motor.abrirPizzeria()!;
    expect(r2.mensajesEducativos.some((m) => m.includes('FELICITACIONES'))).toBe(false);
  });
});
