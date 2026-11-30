/**
 * motor-juego.ts
 * Motor principal del juego: gestiona el estado y orquesta las operaciones del negocio.
 * PROHIBIDO importar Phaser o tocar el DOM aquí.
 */

import {
  CAPITAL_INICIAL,
  BODEGA_CAPACIDAD_INICIAL,
  INSUMOS,
  INSUMO_IDS,
  RECETAS,
  PIZZA_IDS,
  PRECIO_VENTA_MIN,
  PRECIO_VENTA_MAX,
  TIPOS_EMPLEADO,
  PRODUCCION_BASE_DUENO,
  ATENCION_BASE_DUENO,
  PRODUCCION_POR_COCINERO,
  ATENCION_POR_CAJERO,
  CLIENTES_BASE_DIA,
  FACTOR_DIA,
  NOMBRES_DIAS,
  PREFERENCIA_PIZZA,
  PRECIO_FACTOR_COEF,
  PRECIO_FACTOR_MIN,
  PRECIO_FACTOR_MAX,
  VARIABILIDAD_DEMANDA,
  GASTO_FIJO_POR_NIVEL,
  FACTOR_NIVEL_DEMANDA,
  MEJORAS,
  MEJORA_EFECTOS,
  EVENTOS_DIA,
  DIA_INICIO_EVENTOS,
  PROBABILIDAD_EVENTO_DIA,
  NIVELES,
  NIVEL_VICTORIA,
  HISTORIAL_TAMANO,
  HISTORIAL_DIARIO_MAX,
  TUTORIAL_PASOS,
  TUTORIAL_BIT_COMPLETADO,
  SAVE_VERSION,
  type EventoDiaConfig,
  type InsumoId,
} from '../config/game-config';

import type {
  EstadoJuego,
  EventoCliente,
  FaseJornada,
  RegistroDiario,
  ResultadoOperacion,
  ResultadoVentaPizza,
  ResumenJornada,
  TipoEventoCliente,
  Transaccion,
} from './tipos';

import { BufferCircular } from './buffer-circular';
import { activarBit, consultarBit } from './mascara-bits';
import { calcularSemillaDia, generarSemillaPartida, mulberry32 } from './prng';
import { generarHoraLlegada } from './generador-linea-tiempo';

/** Redondea un monto monetario en Bs a 2 decimales para evitar deriva binaria */
function redondearBs(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * Clase principal del motor de juego.
 * Encapsula todo el estado y las operaciones del negocio.
 */
export class MotorJuego {
  // ─── Estado del juego ───

  /** Capital actual en Bs */
  private _capital: number;

  /** Capital máximo histórico (define el nivel) */
  private _capitalMaxHistorico: number;

  /** Día actual (empieza en 1) */
  private _dia: number;

  /** Fase actual de la jornada */
  private _fase: FaseJornada;

  /** Nivel actual del jugador */
  private _nivel: number;

  /**
   * Inventario de insumos: Map<InsumoId, cantidad>.
   * Justificación: acceso O(1) por id.
   */
  private _inventarioInsumos: Map<string, number>;

  /**
   * Inventario de pizzas terminadas: Map<pizzaId, cantidad>.
   * Justificación: acceso O(1) por id.
   */
  private _inventarioPizzas: Map<string, number>;

  /** Empleados contratados: rolId → cantidad */
  private _empleados: Map<string, number>;

  /** Máscara de bits de mejoras compradas. Consulta/modificación O(1). */
  private _mejorasCompradas: number;

  /** Precios de venta fijados por el jugador: pizzaId → precio */
  private _preciosVenta: Map<string, number>;

  /** Costo acumulado de insumos en la jornada actual (para el resumen) */
  private _costoInsumosHoy: number;

  /** Costo acumulado de mejoras en la jornada actual (para el resumen) */
  private _costoMejorasHoy: number;

  /** Pizzas producidas hoy (para controlar capacidad) */
  private _produccionUsadaHoy: number;

  /** Semilla fija de la partida para el PRNG de la línea de tiempo */
  private _semillaPartida: number;

  /**
   * Historial de transacciones: buffer circular de tamaño fijo.
   * Justificación: inserción O(1), sin reasignación de memoria.
   */
  private _historial: BufferCircular<Transaccion>;

  /** Registro acotado por día para gráficos e historial de capital */
  private _historialDiario: RegistroDiario[];

  /** Máscara de bits del progreso del tutorial */
  private _tutorialProgreso: number;

  /** Último resumen de jornada (persiste en fase 'cerrar' ante recargas) */
  private _ultimoResumen: ResumenJornada | null;

  /** Indica si la celebración de victoria ya fue mostrada al jugador */
  private _victoriaMostrada: boolean;

  constructor() {
    this._capital = CAPITAL_INICIAL;
    this._capitalMaxHistorico = CAPITAL_INICIAL;
    this._dia = 1;
    this._fase = 'preparar';
    this._nivel = 1;
    this._inventarioInsumos = new Map<string, number>();
    this._inventarioPizzas = new Map<string, number>();
    this._empleados = new Map<string, number>();
    this._mejorasCompradas = 0;
    this._preciosVenta = new Map<string, number>();
    this._costoInsumosHoy = 0;
    this._costoMejorasHoy = 0;
    this._produccionUsadaHoy = 0;
    this._semillaPartida = generarSemillaPartida();
    this._historial = new BufferCircular<Transaccion>(HISTORIAL_TAMANO);
    this._historialDiario = [];
    this._tutorialProgreso = 0;
    this._ultimoResumen = null;
    this._victoriaMostrada = false;

    // Inicializar inventarios a 0
    for (const id of INSUMO_IDS) {
      this._inventarioInsumos.set(id, 0);
    }
    for (const id of PIZZA_IDS) {
      this._inventarioPizzas.set(id, 0);
    }

    // Inicializar empleados a 0
    for (const tipo of TIPOS_EMPLEADO) {
      this._empleados.set(tipo.id, 0);
    }

    // Inicializar precios de venta a los de referencia
    for (const receta of RECETAS) {
      this._preciosVenta.set(receta.id, receta.precioReferencia);
    }
  }

  // ─── Getters públicos ───

  get capital(): number { return this._capital; }
  get capitalMaxHistorico(): number { return this._capitalMaxHistorico; }
  get dia(): number { return this._dia; }
  get fase(): FaseJornada { return this._fase; }
  get nivel(): number { return this._nivel; }
  get mejorasCompradas(): number { return this._mejorasCompradas; }
  get costoInsumosHoy(): number { return this._costoInsumosHoy; }
  get costoMejorasHoy(): number { return this._costoMejorasHoy; }
  get produccionUsadaHoy(): number { return this._produccionUsadaHoy; }
  get semillaPartida(): number { return this._semillaPartida; }
  get tutorialProgreso(): number { return this._tutorialProgreso; }
  get ultimoResumen(): ResumenJornada | null { return this._ultimoResumen; }
  get victoriaMostrada(): boolean { return this._victoriaMostrada; }

  /** Nombre del día de la semana actual */
  get nombreDia(): string {
    return NOMBRES_DIAS[(this._dia - 1) % 7];
  }

  /** Factor del día de la semana actual */
  get factorDia(): number {
    return FACTOR_DIA[(this._dia - 1) % 7];
  }

  /** Obtiene la cantidad de un insumo */
  obtenerInsumo(id: string): number {
    return this._inventarioInsumos.get(id) ?? 0;
  }

  /** Obtiene la cantidad de pizzas de un tipo */
  obtenerPizzas(id: string): number {
    return this._inventarioPizzas.get(id) ?? 0;
  }

  /** Obtiene la cantidad de empleados de un rol */
  obtenerEmpleados(rolId: string): number {
    return this._empleados.get(rolId) ?? 0;
  }

  /** Obtiene el precio de venta de una pizza */
  obtenerPrecioVenta(pizzaId: string): number {
    return this._preciosVenta.get(pizzaId) ?? 0;
  }

  /** Obtiene el total de unidades de insumos en bodega */
  obtenerTotalBodega(): number {
    let total = 0;
    for (const cant of this._inventarioInsumos.values()) {
      total += cant;
    }
    return total;
  }

  /** Obtiene la capacidad máxima de la bodega (incluye mejoras) */
  obtenerCapacidadBodega(): number {
    let cap = BODEGA_CAPACIDAD_INICIAL;
    if (consultarBit(this._mejorasCompradas, 1)) { // bodega_ampliada
      cap += MEJORA_EFECTOS.bodega_ampliada.bodegaExtra;
    }
    return cap;
  }

  /** Obtiene la capacidad de producción total (dueño + cocineros + mejoras) */
  obtenerCapacidadProduccion(): number {
    let cap = PRODUCCION_BASE_DUENO;
    cap += this.obtenerEmpleados('cocinero') * PRODUCCION_POR_COCINERO;
    if (consultarBit(this._mejorasCompradas, 0)) { // horno_mediano
      cap += MEJORA_EFECTOS.horno_mediano.produccionExtra;
    }
    if (consultarBit(this._mejorasCompradas, 4)) { // horno_industrial
      cap += MEJORA_EFECTOS.horno_industrial.produccionExtra;
    }
    return cap;
  }

  /** Obtiene la capacidad de atención total (dueño + cajeros + mejoras) */
  obtenerCapacidadAtencion(): number {
    let cap = ATENCION_BASE_DUENO;
    cap += this.obtenerEmpleados('cajero') * ATENCION_POR_CAJERO;
    if (consultarBit(this._mejorasCompradas, 3)) { // caja_moderna
      cap += MEJORA_EFECTOS.caja_moderna.atencionExtra;
    }
    if (consultarBit(this._mejorasCompradas, 6)) { // reparto_delivery
      cap += MEJORA_EFECTOS.reparto_delivery.atencionExtra;
    }
    return cap;
  }

  /**
   * Evento contextual determinista del día actual (solo a partir de DIA_INICIO_EVENTOS).
   * Retorna null si es un día normal sin evento especial.
   */
  obtenerEventoDia(): EventoDiaConfig | null {
    if (this._dia < DIA_INICIO_EVENTOS || EVENTOS_DIA.length === 0) {
      return null;
    }
    const semillaEvento = calcularSemillaDia((this._semillaPartida ^ 0x5a5a5a5a) >>> 0, this._dia);
    const rng = mulberry32(semillaEvento);
    if (rng() >= PROBABILIDAD_EVENTO_DIA) {
      return null;
    }
    const idx = Math.floor(rng() * EVENTOS_DIA.length);
    return EVENTOS_DIA[idx] ?? null;
  }

  /** Obtiene el costo efectivo de un insumo (aplica descuentos de mejoras y eventos del día) */
  obtenerCostoInsumo(insumoId: string): number {
    let costo: number = INSUMOS[insumoId as InsumoId]?.costo ?? 0;
    // Batidora industrial: -10% para masa, salsa y queso
    if (consultarBit(this._mejorasCompradas, 2)) { // batidora_industrial
      const afectados = MEJORA_EFECTOS.batidora_industrial.insumosAfectados as readonly string[];
      if (afectados.includes(insumoId)) {
        costo = redondearBs(costo * (1 - MEJORA_EFECTOS.batidora_industrial.descuentoInsumos));
      }
    }
    // Evento contextual del día (ej. bloqueo en carretera encarece queso)
    const evento = this.obtenerEventoDia();
    if (evento && evento.insumoAfectado === insumoId && evento.factorCostoInsumo) {
      costo = redondearBs(costo * evento.factorCostoInsumo);
    }
    return costo;
  }

  /** Consulta si una mejora está comprada */
  tieneMejora(bit: number): boolean {
    return consultarBit(this._mejorasCompradas, bit);
  }

  // ─── Métricas didácticas y financieras ───

  /** Costo variable unitario actual de fabricar una pizza (considerando descuentos) */
  obtenerCostoUnitarioPizza(pizzaId: string): number {
    const receta = RECETAS.find(r => r.id === pizzaId);
    if (!receta) return 0;
    let total = 0;
    for (const [insumoId, cant] of Object.entries(receta.insumos)) {
      total += this.obtenerCostoInsumo(insumoId) * cant;
    }
    return redondearBs(total);
  }

  /** Margen unitario en Bs y porcentaje para una pizza a su precio actual (o uno dado) */
  obtenerMargenUnitarioPizza(
    pizzaId: string,
    precioOpcional?: number
  ): { margenBs: number; margenPct: number } {
    const precio = precioOpcional ?? this.obtenerPrecioVenta(pizzaId);
    const costo = this.obtenerCostoUnitarioPizza(pizzaId);
    const margenBs = redondearBs(precio - costo);
    const margenPct = precio > 0 ? Math.round((margenBs / precio) * 100) : 0;
    return { margenBs, margenPct };
  }

  /** Total de sueldos diarios comprometidos con la plantilla actual */
  obtenerSueldosDiariosComprometidos(): number {
    let total = 0;
    for (const tipo of TIPOS_EMPLEADO) {
      total += this.obtenerEmpleados(tipo.id) * tipo.sueldoDiario;
    }
    return redondearBs(total);
  }

  /** Gasto fijo diario del local (alquiler, luz y gas) según el nivel actual */
  obtenerGastoFijoDiario(): number {
    const idx = Math.max(0, Math.min(this._nivel - 1, GASTO_FIJO_POR_NIVEL.length - 1));
    return GASTO_FIJO_POR_NIVEL[idx];
  }

  /**
   * Punto de equilibrio aproximado (en pizzas/día) para cubrir sueldos + gastos fijos del local,
   * usando el margen promedio ponderado según la preferencia de los clientes.
   */
  obtenerPuntoEquilibrioPizzas(): number {
    const costosFijos = redondearBs(this.obtenerSueldosDiariosComprometidos() + this.obtenerGastoFijoDiario());
    if (costosFijos <= 0) return 0;

    let margenPonderado = 0;
    for (const receta of RECETAS) {
      const pref = PREFERENCIA_PIZZA[receta.id] ?? 0;
      const { margenBs } = this.obtenerMargenUnitarioPizza(receta.id);
      margenPonderado += pref * margenBs;
    }

    if (margenPonderado <= 0) return Infinity;
    return Math.ceil(costosFijos / margenPonderado);
  }

  /** Progreso del capital máximo histórico hacia el siguiente nivel */
  obtenerProgresoNivel(): {
    actual: number;
    meta: number;
    porcentaje: number;
    siguienteNivel: number | null;
  } {
    const siguiente = NIVELES.find(n => n.nivel === this._nivel + 1) ?? null;
    if (!siguiente) {
      const ultimo = NIVELES[NIVELES.length - 1];
      return {
        actual: this._capitalMaxHistorico,
        meta: ultimo.capitalRequerido,
        porcentaje: 100,
        siguienteNivel: null,
      };
    }
    const actualCfg = NIVELES.find(n => n.nivel === this._nivel) ?? NIVELES[0];
    const base = actualCfg.capitalRequerido;
    const rango = Math.max(1, siguiente.capitalRequerido - base);
    const pct = Math.max(0, Math.min(100, Math.round(((this._capitalMaxHistorico - base) / rango) * 100)));
    return {
      actual: this._capitalMaxHistorico,
      meta: siguiente.capitalRequerido,
      porcentaje: pct,
      siguienteNivel: siguiente.nivel,
    };
  }

  /** Total de pizzas listas para la venta en inventario */
  obtenerTotalPizzasTerminadas(): number {
    let total = 0;
    for (const cant of this._inventarioPizzas.values()) {
      total += cant;
    }
    return total;
  }

  /** Máximo de pizzas de un tipo que pueden producirse ahora con insumos actuales y capacidad restante */
  obtenerMaxProducible(pizzaId: string): number {
    const receta = RECETAS.find(r => r.id === pizzaId);
    if (!receta) return 0;
    let maxPorInsumos = Infinity;
    for (const [insumoId, cantReq] of Object.entries(receta.insumos)) {
      const disp = this.obtenerInsumo(insumoId);
      maxPorInsumos = Math.min(maxPorInsumos, Math.floor(disp / cantReq));
    }
    const capRestante = Math.max(0, this.obtenerCapacidadProduccion() - this._produccionUsadaHoy);
    return Math.max(0, Math.min(maxPorInsumos, capRestante));
  }

  // ─── Tutorial (máscara de bits) ───

  /** Indica si el tutorial sigue activo (no completado ni saltado) */
  tutorialActivo(): boolean {
    return !consultarBit(this._tutorialProgreso, TUTORIAL_BIT_COMPLETADO);
  }

  /** Marca un paso del tutorial como completado */
  completarPasoTutorial(bit: number): void {
    this._tutorialProgreso = activarBit(this._tutorialProgreso, bit);
    const todos = TUTORIAL_PASOS.every((p) => consultarBit(this._tutorialProgreso, p.bit));
    if (todos) {
      this._tutorialProgreso = activarBit(this._tutorialProgreso, TUTORIAL_BIT_COMPLETADO);
    }
  }

  /** Salta el tutorial marcándolo como completado */
  saltarTutorial(): void {
    this._tutorialProgreso = activarBit(this._tutorialProgreso, TUTORIAL_BIT_COMPLETADO);
  }

  /** Reinicia el tutorial para repetirlo desde el paso 1 */
  reiniciarTutorial(): void {
    this._tutorialProgreso = 0;
  }

  /**
   * Evalúa automáticamente las metas del tutorial según el estado actual.
   * Si se visitó una estación (ej. 'mostrador'), puede pasarse como parámetro.
   */
  evaluarProgresoTutorial(estacionVisitada?: string): void {
    if (!this.tutorialActivo()) return;

    // Paso 0: comprar insumos básicos (o haber producido ya pizzas)
    if (
      (this.obtenerInsumo('masa') >= 10 &&
        this.obtenerInsumo('salsa') >= 10 &&
        this.obtenerInsumo('queso') >= 10) ||
      this._produccionUsadaHoy >= 10 ||
      this.obtenerPizzas('margarita') >= 10
    ) {
      this.completarPasoTutorial(0);
    }

    // Paso 1: producir al menos 10 margaritas
    if (this.obtenerPizzas('margarita') >= 10 || this._produccionUsadaHoy >= 10) {
      this.completarPasoTutorial(1);
    }

    // Paso 2: revisar el mostrador
    if (estacionVisitada === 'mostrador') {
      this.completarPasoTutorial(2);
    }

    // Paso 3: abrir la pizzería (si los pasos previos ya estaban o se abrió)
    if (this._fase !== 'preparar') {
      this.completarPasoTutorial(3);
    }
  }

  /** Obtiene el historial de transacciones */
  obtenerHistorial(): Transaccion[] {
    return this._historial.obtenerTodos();
  }

  /** Obtiene el registro acotado por día */
  obtenerHistorialDiario(): readonly RegistroDiario[] {
    return [...this._historialDiario];
  }

  /** Obtiene copia de inventarios (para lectura) */
  obtenerInventarioInsumos(): Map<string, number> {
    return new Map(this._inventarioInsumos);
  }

  obtenerInventarioPizzas(): Map<string, number> {
    return new Map(this._inventarioPizzas);
  }

  obtenerEmpleadosTodos(): Map<string, number> {
    return new Map(this._empleados);
  }

  obtenerPreciosVenta(): Map<string, number> {
    return new Map(this._preciosVenta);
  }

  // ─── Operaciones del negocio ───

  /**
   * Compra insumos.
   * Valida: saldo suficiente y espacio en bodega.
   * Operación atómica: descuenta dinero y agrega insumos en un solo paso.
   */
  comprarInsumo(insumoId: string, cantidad: number): ResultadoOperacion {
    if (this._fase !== 'preparar') {
      return { exito: false, mensaje: 'Solo puedes comprar insumos en la fase de preparación.' };
    }
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      return { exito: false, mensaje: 'La cantidad debe ser un número entero mayor a 0.' };
    }
    if (!(insumoId in INSUMOS)) {
      return { exito: false, mensaje: `Insumo "${insumoId}" no existe.` };
    }

    const costoUnitario = this.obtenerCostoInsumo(insumoId);
    const costoTotal = redondearBs(costoUnitario * cantidad);

    if (costoTotal > this._capital) {
      return { exito: false, mensaje: `Saldo insuficiente. Necesitas Bs ${costoTotal} y tienes Bs ${this._capital}.` };
    }

    const espacioDisponible = this.obtenerCapacidadBodega() - this.obtenerTotalBodega();
    if (cantidad > espacioDisponible) {
      return { exito: false, mensaje: `Sin espacio en bodega. Espacio disponible: ${espacioDisponible} unidades.` };
    }

    // Operación atómica: descontar dinero y agregar insumos
    this._capital = redondearBs(this._capital - costoTotal);
    this._inventarioInsumos.set(insumoId, this.obtenerInsumo(insumoId) + cantidad);
    this._costoInsumosHoy = redondearBs(this._costoInsumosHoy + costoTotal);

    // Registrar en historial
    this._registrarTransaccion({
      tipo: 'compra_insumo',
      descripcion: `Compra: ${cantidad}× ${INSUMOS[insumoId as InsumoId].nombre} a Bs ${costoUnitario} c/u`,
      monto: -costoTotal,
      dia: this._dia,
      timestamp: Date.now(),
    });

    return { exito: true, mensaje: `Compraste ${cantidad}× ${INSUMOS[insumoId as InsumoId].nombre} por Bs ${costoTotal}.` };
  }

  /**
   * Produce pizzas.
   * Valida: insumos suficientes y capacidad de producción disponible.
   * Operación atómica: consume insumos y agrega pizzas en un solo paso.
   */
  producirPizza(pizzaId: string, cantidad: number): ResultadoOperacion {
    if (this._fase !== 'preparar') {
      return { exito: false, mensaje: 'Solo puedes producir pizzas en la fase de preparación.' };
    }
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      return { exito: false, mensaje: 'La cantidad debe ser un número entero mayor a 0.' };
    }

    const receta = RECETAS.find(r => r.id === pizzaId);
    if (!receta) {
      return { exito: false, mensaje: `Pizza "${pizzaId}" no existe.` };
    }

    // Verificar capacidad de producción
    const capacidadRestante = this.obtenerCapacidadProduccion() - this._produccionUsadaHoy;
    if (cantidad > capacidadRestante) {
      return { exito: false, mensaje: `Capacidad de producción insuficiente. Puedes producir ${capacidadRestante} pizzas más hoy.` };
    }

    // Verificar insumos suficientes
    for (const [insumoId, cantidadNecesaria] of Object.entries(receta.insumos)) {
      const necesario = cantidadNecesaria * cantidad;
      const disponible = this.obtenerInsumo(insumoId);
      if (disponible < necesario) {
        return { exito: false, mensaje: `Insumos insuficientes: necesitas ${necesario}× ${INSUMOS[insumoId as InsumoId].nombre} y tienes ${disponible}.` };
      }
    }

    // Operación atómica: consumir insumos y agregar pizzas
    for (const [insumoId, cantidadNecesaria] of Object.entries(receta.insumos)) {
      const actual = this.obtenerInsumo(insumoId);
      this._inventarioInsumos.set(insumoId, actual - cantidadNecesaria * cantidad);
    }
    this._inventarioPizzas.set(pizzaId, this.obtenerPizzas(pizzaId) + cantidad);
    this._produccionUsadaHoy += cantidad;

    this._registrarTransaccion({
      tipo: 'produccion',
      descripcion: `Producción: ${cantidad}× ${receta.nombre}`,
      monto: 0,
      dia: this._dia,
      timestamp: Date.now(),
    });

    return { exito: true, mensaje: `Produjiste ${cantidad}× ${receta.nombre}.` };
  }

  /**
   * Compra únicamente los insumos faltantes para producir `cantidad` pizzas de `pizzaId`
   * y las produce inmediatamente. Validación atómica: si falta saldo, espacio o capacidad,
   * no se descuenta ni compra nada.
   */
  comprarYProducirPizza(pizzaId: string, cantidad: number): ResultadoOperacion {
    if (this._fase !== 'preparar') {
      return { exito: false, mensaje: 'Solo puedes producir pizzas en la fase de preparación.' };
    }
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      return { exito: false, mensaje: 'La cantidad debe ser un número entero mayor a 0.' };
    }

    const receta = RECETAS.find(r => r.id === pizzaId);
    if (!receta) {
      return { exito: false, mensaje: `Pizza "${pizzaId}" no existe.` };
    }

    const capacidadRestante = this.obtenerCapacidadProduccion() - this._produccionUsadaHoy;
    if (cantidad > capacidadRestante) {
      return {
        exito: false,
        mensaje: `Capacidad de producción insuficiente. Puedes producir ${capacidadRestante} pizzas más hoy.`,
      };
    }

    // Calcular faltantes, costo total y espacio requerido en bodega
    const faltantes: Array<{ insumoId: string; cantidad: number; costoUnitario: number }> = [];
    let costoTotalFaltantes = 0;
    let unidadesAComprar = 0;

    for (const [insumoId, cantPorPizza] of Object.entries(receta.insumos)) {
      const necesario = cantPorPizza * cantidad;
      const disponible = this.obtenerInsumo(insumoId);
      if (disponible < necesario) {
        const falta = necesario - disponible;
        const costoUnitario = this.obtenerCostoInsumo(insumoId);
        faltantes.push({ insumoId, cantidad: falta, costoUnitario });
        costoTotalFaltantes = redondearBs(costoTotalFaltantes + falta * costoUnitario);
        unidadesAComprar += falta;
      }
    }

    if (costoTotalFaltantes > this._capital) {
      return {
        exito: false,
        mensaje: `Saldo insuficiente. Necesitas Bs ${costoTotalFaltantes} en insumos faltantes y tienes Bs ${this._capital}.`,
      };
    }

    const espacioDisponible = this.obtenerCapacidadBodega() - this.obtenerTotalBodega();
    if (unidadesAComprar > espacioDisponible) {
      return {
        exito: false,
        mensaje: `Sin espacio en bodega para los insumos faltantes (necesitas ${unidadesAComprar}, disponible: ${espacioDisponible}).`,
      };
    }

    // Ejecutar compras faltantes y luego producción
    for (const item of faltantes) {
      const resCompra = this.comprarInsumo(item.insumoId, item.cantidad);
      if (!resCompra.exito) return resCompra;
    }

    const resProd = this.producirPizza(pizzaId, cantidad);
    if (!resProd.exito) return resProd;

    if (costoTotalFaltantes > 0) {
      return {
        exito: true,
        mensaje: `Compraste insumos faltantes (Bs ${costoTotalFaltantes}) y produjiste ${cantidad}× ${receta.nombre}.`,
      };
    }
    return resProd;
  }

  /**
   * Fija el precio de venta de una pizza.
   * Valida: rango permitido.
   */
  fijarPrecio(pizzaId: string, precio: number): ResultadoOperacion {
    if (this._fase !== 'preparar') {
      return { exito: false, mensaje: 'Solo puedes fijar precios en la fase de preparación.' };
    }

    const receta = RECETAS.find(r => r.id === pizzaId);
    if (!receta) {
      return { exito: false, mensaje: `Pizza "${pizzaId}" no existe.` };
    }

    if (!Number.isFinite(precio) || !Number.isInteger(precio) || precio < PRECIO_VENTA_MIN || precio > PRECIO_VENTA_MAX) {
      return { exito: false, mensaje: `El precio debe ser un entero entre Bs ${PRECIO_VENTA_MIN} y Bs ${PRECIO_VENTA_MAX}.` };
    }

    this._preciosVenta.set(pizzaId, precio);
    return { exito: true, mensaje: `Precio de ${receta.nombre} fijado a Bs ${precio}.` };
  }

  /**
   * Contrata un empleado.
   * Valida: máximo por nivel. Sueldo se paga al cierre.
   */
  contratarEmpleado(rolId: string): ResultadoOperacion {
    if (this._fase !== 'preparar') {
      return { exito: false, mensaje: 'Solo puedes contratar en la fase de preparación.' };
    }

    const tipo = TIPOS_EMPLEADO.find(t => t.id === rolId);
    if (!tipo) {
      return { exito: false, mensaje: `Rol "${rolId}" no existe.` };
    }

    const actual = this.obtenerEmpleados(rolId);
    if (actual >= this._nivel) {
      return { exito: false, mensaje: `Máximo de ${tipo.nombre}s alcanzado para nivel ${this._nivel} (máx: ${this._nivel}).` };
    }

    this._empleados.set(rolId, actual + 1);
    return { exito: true, mensaje: `Contrataste un ${tipo.nombre}. Total: ${actual + 1}.` };
  }

  /**
   * Despide un empleado.
   * Valida: que haya al menos uno contratado.
   */
  despedirEmpleado(rolId: string): ResultadoOperacion {
    if (this._fase !== 'preparar') {
      return { exito: false, mensaje: 'Solo puedes despedir en la fase de preparación.' };
    }

    const tipo = TIPOS_EMPLEADO.find(t => t.id === rolId);
    if (!tipo) {
      return { exito: false, mensaje: `Rol "${rolId}" no existe.` };
    }

    const actual = this.obtenerEmpleados(rolId);
    if (actual <= 0) {
      return { exito: false, mensaje: `No tienes ${tipo.nombre}s contratados.` };
    }

    // Evitar exploit de contratar cocinero, producir usando su capacidad y despedirlo antes de pagar sueldo
    if (rolId === 'cocinero') {
      const capacidadSinCocinero = this.obtenerCapacidadProduccion() - PRODUCCION_POR_COCINERO;
      if (this._produccionUsadaHoy > capacidadSinCocinero) {
        return {
          exito: false,
          mensaje: `No puedes despedir a este Cocinero hoy porque ya usaste su capacidad de producción (${this._produccionUsadaHoy} pizzas producidas).`,
        };
      }
    }

    this._empleados.set(rolId, actual - 1);
    return { exito: true, mensaje: `Despediste un ${tipo.nombre}. Total: ${actual - 1}.` };
  }

  /**
   * Compra una mejora.
   * Valida: nivel requerido, saldo suficiente, no estar ya comprada.
   * Operación atómica.
   */
  comprarMejora(mejoraId: string): ResultadoOperacion {
    if (this._fase !== 'preparar') {
      return { exito: false, mensaje: 'Solo puedes comprar mejoras en la fase de preparación.' };
    }

    const mejora = MEJORAS.find(m => m.id === mejoraId);
    if (!mejora) {
      return { exito: false, mensaje: `Mejora "${mejoraId}" no existe.` };
    }

    if (consultarBit(this._mejorasCompradas, mejora.bit)) {
      return { exito: false, mensaje: `Ya compraste "${mejora.nombre}".` };
    }

    if (this._nivel < mejora.nivelRequerido) {
      return { exito: false, mensaje: `Necesitas nivel ${mejora.nivelRequerido} para "${mejora.nombre}". Tu nivel: ${this._nivel}.` };
    }

    if (this._capital < mejora.costo) {
      return { exito: false, mensaje: `Saldo insuficiente. "${mejora.nombre}" cuesta Bs ${mejora.costo} y tienes Bs ${this._capital}.` };
    }

    // Operación atómica
    this._capital = redondearBs(this._capital - mejora.costo);
    this._mejorasCompradas = activarBit(this._mejorasCompradas, mejora.bit);
    this._costoMejorasHoy = redondearBs(this._costoMejorasHoy + mejora.costo);

    this._registrarTransaccion({
      tipo: 'compra_mejora',
      descripcion: `Mejora: ${mejora.nombre} (${mejora.descripcion})`,
      monto: -mejora.costo,
      dia: this._dia,
      timestamp: Date.now(),
    });

    return { exito: true, mensaje: `Compraste "${mejora.nombre}" por Bs ${mejora.costo}. ${mejora.descripcion}.` };
  }

  // ─── Simulación de jornada ───

  /**
   * Calcula el factor de precio para una pizza.
   * factorPrecio = clamp(1 - 1.5 * (precio / precioReferencia - 1), 0, 1.5)
   */
  calcularFactorPrecio(precio: number, precioReferencia: number): number {
    const factor = 1 - PRECIO_FACTOR_COEF * (precio / precioReferencia - 1);
    return Math.max(PRECIO_FACTOR_MIN, Math.min(PRECIO_FACTOR_MAX, factor));
  }

  /**
   * Calcula la demanda base esperada de una pizza para el día actual.
   * demanda = floor(clientesBase * factorDía * preferencia * factorPrecio)
   */
  calcularDemanda(pizzaId: string): number {
    const receta = RECETAS.find(r => r.id === pizzaId);
    if (!receta) return 0;

    const precio = this.obtenerPrecioVenta(pizzaId);
    const factorPrecio = this.calcularFactorPrecio(precio, receta.precioReferencia);
    const preferencia = PREFERENCIA_PIZZA[pizzaId] ?? 0;
    const factorNivel = FACTOR_NIVEL_DEMANDA[Math.max(0, Math.min(this._nivel - 1, FACTOR_NIVEL_DEMANDA.length - 1))];

    let bonusMejoras = 1;
    if (consultarBit(this._mejorasCompradas, 5)) { // salon_comedor
      bonusMejoras += MEJORA_EFECTOS.salon_comedor.bonusDemanda;
    }
    if (consultarBit(this._mejorasCompradas, 6)) { // reparto_delivery
      bonusMejoras += MEJORA_EFECTOS.reparto_delivery.bonusDemanda;
    }

    const evento = this.obtenerEventoDia();
    const factorEvento = evento?.factorDemanda ?? 1;

    return Math.floor(
      CLIENTES_BASE_DIA * this.factorDia * factorNivel * bonusMejoras * factorEvento * preferencia * factorPrecio
    );
  }

  /**
   * Rango estimado de demanda para mostrar en el Mostrador (±15% de variabilidad diaria).
   */
  calcularRangoDemanda(pizzaId: string): { min: number; max: number; esperada: number } {
    const esperada = this.calcularDemanda(pizzaId);
    const min = Math.max(0, Math.floor(esperada * (1 - VARIABILIDAD_DEMANDA)));
    const max = Math.ceil(esperada * (1 + VARIABILIDAD_DEMANDA));
    return { min, max, esperada };
  }

  /**
   * Abre la pizzería: simula las ventas del día con variabilidad determinista (±15%)
   * y atención FIFO cronológica real entre todas las recetas.
   * Al cierre cobra sueldos + gastos fijos y descarta pizzas horneadas sobrantes (merma).
   */
  abrirPizzeria(): ResumenJornada | null {
    if (this._fase !== 'preparar') {
      return null;
    }

    this._fase = 'abrir';

    // ─── Simulación de ventas FIFO cronológica con PRNG determinista del día ───
    const semillaDia = calcularSemillaDia(this._semillaPartida, this._dia);
    const rng = mulberry32(semillaDia);
    const capacidadAtencion = this.obtenerCapacidadAtencion();

    // 1. Calcular demanda real del día (±15% determinista) y generar llegadas por horario
    const llegadas: Array<{ horaLlegada: number; pizzaId: string }> = [];
    const contadores = new Map<string, { demanda: number; vendidas: number; perdidaPorStock: number; perdidaPorCajeros: number }>();

    for (const receta of RECETAS) {
      const demandaBase = this.calcularDemanda(receta.id);
      const factorVariabilidad = (1 - VARIABILIDAD_DEMANDA) + rng() * (2 * VARIABILIDAD_DEMANDA);
      const demandaReal = demandaBase > 0 ? Math.max(0, Math.round(demandaBase * factorVariabilidad)) : 0;

      contadores.set(receta.id, {
        demanda: demandaReal,
        vendidas: 0,
        perdidaPorStock: 0,
        perdidaPorCajeros: 0,
      });

      for (let i = 0; i < demandaReal; i++) {
        llegadas.push({
          horaLlegada: generarHoraLlegada(rng),
          pizzaId: receta.id,
        });
      }
    }

    // 2. Ordenar cronológicamente para repartir cajeros con justicia (FIFO real entre recetas)
    llegadas.sort((a, b) => a.horaLlegada - b.horaLlegada);

    let clientesAtendidos = 0;
    const stockRestante = new Map<string, number>();
    for (const receta of RECETAS) {
      stockRestante.set(receta.id, this.obtenerPizzas(receta.id));
    }

    const eventosLineaTiempo: EventoCliente[] = [];

    for (const llegada of llegadas) {
      const cont = contadores.get(llegada.pizzaId)!;
      const stockActual = stockRestante.get(llegada.pizzaId) ?? 0;

      let resultado: TipoEventoCliente;
      if (stockActual <= 0) {
        resultado = 'sin_stock';
        cont.perdidaPorStock++;
      } else if (clientesAtendidos >= capacidadAtencion) {
        resultado = 'sin_cajeros';
        cont.perdidaPorCajeros++;
      } else {
        resultado = 'atendido';
        stockRestante.set(llegada.pizzaId, stockActual - 1);
        clientesAtendidos++;
        cont.vendidas++;
      }

      eventosLineaTiempo.push({
        horaLlegada: llegada.horaLlegada,
        pizzaId: llegada.pizzaId,
        resultado,
      });
    }

    // 3. Consolidar resultados por receta e ingresos
    const resultadosVentas: ResultadoVentaPizza[] = [];
    let ingresosTotal = 0;

    for (const receta of RECETAS) {
      const cont = contadores.get(receta.id)!;
      const precio = this.obtenerPrecioVenta(receta.id);
      const ingreso = redondearBs(cont.vendidas * precio);

      resultadosVentas.push({
        pizzaId: receta.id,
        demanda: cont.demanda,
        vendidas: cont.vendidas,
        ingreso,
        perdidaPorStock: cont.perdidaPorStock,
        perdidaPorCajeros: cont.perdidaPorCajeros,
      });

      this._inventarioPizzas.set(receta.id, stockRestante.get(receta.id) ?? 0);
      ingresosTotal = redondearBs(ingresosTotal + ingreso);

      if (cont.vendidas > 0) {
        this._registrarTransaccion({
          tipo: 'venta',
          descripcion: `Venta: ${cont.vendidas}× ${receta.nombre} a Bs ${precio}`,
          monto: ingreso,
          dia: this._dia,
          timestamp: Date.now(),
        });
      }
    }

    // Registrar ingresos
    this._capital = redondearBs(this._capital + ingresosTotal);

    // ─── Fase CERRAR: pagar sueldos, gastos fijos y descartar pizzas sobrantes ───
    this._fase = 'cerrar';

    let sueldosTotal = 0;
    for (const tipo of TIPOS_EMPLEADO) {
      const cantidad = this.obtenerEmpleados(tipo.id);
      const sueldo = redondearBs(cantidad * tipo.sueldoDiario);
      sueldosTotal = redondearBs(sueldosTotal + sueldo);

      if (sueldo > 0) {
        this._registrarTransaccion({
          tipo: 'sueldo',
          descripcion: `Sueldo: ${cantidad}× ${tipo.nombre} a Bs ${tipo.sueldoDiario}`,
          monto: -sueldo,
          dia: this._dia,
          timestamp: Date.now(),
        });
      }
    }

    const gastosFijos = this.obtenerGastoFijoDiario();
    if (gastosFijos > 0) {
      this._registrarTransaccion({
        tipo: 'gasto_fijo',
        descripcion: `Gastos fijos del local (alquiler/servicios Nivel ${this._nivel})`,
        monto: -gastosFijos,
        dia: this._dia,
        timestamp: Date.now(),
      });
    }

    this._capital = redondearBs(this._capital - sueldosTotal - gastosFijos);

    // Merma: las pizzas horneadas que no se vendieron en el día se descartan al cierre
    let pizzasDescartadas = 0;
    let costoMermaBs = 0;
    for (const receta of RECETAS) {
      const sobrantes = this.obtenerPizzas(receta.id);
      if (sobrantes > 0) {
        pizzasDescartadas += sobrantes;
        costoMermaBs = redondearBs(costoMermaBs + sobrantes * this.obtenerCostoUnitarioPizza(receta.id));
        this._inventarioPizzas.set(receta.id, 0);
      }
    }

    // ─── Actualizar nivel ───
    if (this._capital > this._capitalMaxHistorico) {
      this._capitalMaxHistorico = this._capital;
    }
    this._actualizarNivel();

    // ─── Generar mensajes educativos ───
    const mensajes = this._generarMensajesEducativos(resultadosVentas, pizzasDescartadas, costoMermaBs);

    // ─── Calcular ganancia del día y guardar registro diario acotado ───
    const ganancia = redondearBs(
      ingresosTotal - this._costoInsumosHoy - sueldosTotal - gastosFijos - this._costoMejorasHoy
    );

    this._historialDiario.push({
      dia: this._dia,
      capitalFinal: this._capital,
      ingresos: ingresosTotal,
      costos: redondearBs(this._costoInsumosHoy + this._costoMejorasHoy),
      sueldos: redondearBs(sueldosTotal + gastosFijos),
    });
    if (this._historialDiario.length > HISTORIAL_DIARIO_MAX) {
      this._historialDiario.shift();
    }

    const resumen: ResumenJornada = {
      dia: this._dia,
      nombreDia: this.nombreDia,
      ingresos: ingresosTotal,
      costoInsumos: this._costoInsumosHoy,
      sueldos: sueldosTotal,
      gastosFijos,
      costoMejoras: this._costoMejorasHoy,
      ganancia,
      capitalFinal: this._capital,
      pizzasDescartadas,
      ventas: resultadosVentas,
      mensajesEducativos: mensajes,
      quiebra: this._capital < 0,
      eventosLineaTiempo,
    };

    this._ultimoResumen = resumen;

    return resumen;
  }

  /**
   * Avanza al siguiente día (desde fase 'cerrar' a 'preparar' del día siguiente).
   * Bloqueado si el jugador está en quiebra.
   */
  avanzarDia(): void {
    if (this._fase !== 'cerrar' || this.quiebra) return;

    if (this.victoria) {
      this._victoriaMostrada = true;
    }

    this._dia++;
    this._fase = 'preparar';
    this._costoInsumosHoy = 0;
    this._costoMejorasHoy = 0;
    this._produccionUsadaHoy = 0;
    this._ultimoResumen = null;
  }

  /**
   * Verifica si el jugador ha ganado (nivel 5).
   */
  get victoria(): boolean {
    return this._nivel >= NIVEL_VICTORIA;
  }

  /**
   * Verifica si el jugador ha quebrado.
   */
  get quiebra(): boolean {
    return this._capital < 0 && this._fase === 'cerrar';
  }

  // ─── Serialización (guardado/carga) ───

  /**
   * Exporta el estado completo del juego como objeto serializable.
   */
  exportarEstado(): EstadoJuego {
    return {
      capital: this._capital,
      capitalMaxHistorico: this._capitalMaxHistorico,
      dia: this._dia,
      fase: this._fase,
      nivel: this._nivel,
      inventarioInsumos: Object.fromEntries(this._inventarioInsumos),
      inventarioPizzas: Object.fromEntries(this._inventarioPizzas),
      empleados: Object.fromEntries(this._empleados),
      mejorasCompradas: this._mejorasCompradas,
      preciosVenta: Object.fromEntries(this._preciosVenta),
      costoInsumosHoy: this._costoInsumosHoy,
      costoMejorasHoy: this._costoMejorasHoy,
      produccionUsadaHoy: this._produccionUsadaHoy,
      semillaPartida: this._semillaPartida,
      historialDiario: [...this._historialDiario],
      tutorialProgreso: this._tutorialProgreso,
      ultimoResumen: this._ultimoResumen,
      victoriaMostrada: this._victoriaMostrada,
      version: SAVE_VERSION,
    };
  }

  /**
   * Importa un estado previamente exportado.
   * Valida versión (migrando v1–v4 → v5), tipos, rangos e IDs válidos antes de cargar.
   */
  importarEstado(estado: EstadoJuego): ResultadoOperacion {
    // Validar objeto
    if (!estado || typeof estado !== 'object' || Array.isArray(estado)) {
      return { exito: false, mensaje: 'El archivo de guardado está vacío o corrupto.' };
    }

    // Validar versión y migrar partidas v1/v2/v3/v4 → v5
    if (
      estado.version !== SAVE_VERSION &&
      estado.version !== 1 &&
      estado.version !== 2 &&
      estado.version !== 3 &&
      estado.version !== 4
    ) {
      return { exito: false, mensaje: `Versión incompatible. Esperada: ${SAVE_VERSION}, recibida: ${estado.version}.` };
    }

    const esObjetoPlano = (v: unknown): v is Record<string, unknown> =>
      Boolean(v) && typeof v === 'object' && !Array.isArray(v);

    // Validar campos escalares requeridos y tipos
    if (
      typeof estado.capital !== 'number' || !Number.isFinite(estado.capital) ||
      typeof estado.dia !== 'number' || !Number.isInteger(estado.dia) || estado.dia < 1 ||
      typeof estado.nivel !== 'number' || !Number.isInteger(estado.nivel) || estado.nivel < 1 ||
      typeof estado.mejorasCompradas !== 'number' || !Number.isInteger(estado.mejorasCompradas) || estado.mejorasCompradas < 0 ||
      (estado.fase !== 'preparar' && estado.fase !== 'cerrar') ||
      !esObjetoPlano(estado.inventarioInsumos) ||
      !esObjetoPlano(estado.inventarioPizzas) ||
      !esObjetoPlano(estado.empleados) ||
      !esObjetoPlano(estado.preciosVenta)
    ) {
      return { exito: false, mensaje: 'El archivo de guardado tiene una estructura o campos inválidos.' };
    }

    // Validar capitalMaxHistorico
    const capMax = typeof estado.capitalMaxHistorico === 'number' && Number.isFinite(estado.capitalMaxHistorico)
      ? Math.max(estado.capitalMaxHistorico, estado.capital)
      : Math.max(CAPITAL_INICIAL, estado.capital);

    // Validar acumuladores diarios opcionales
    const costoInsumosHoy = estado.costoInsumosHoy ?? 0;
    const costoMejorasHoy = estado.costoMejorasHoy ?? 0;
    const produccionUsadaHoy = estado.produccionUsadaHoy ?? 0;
    if (
      typeof costoInsumosHoy !== 'number' || !Number.isFinite(costoInsumosHoy) || costoInsumosHoy < 0 ||
      typeof costoMejorasHoy !== 'number' || !Number.isFinite(costoMejorasHoy) || costoMejorasHoy < 0 ||
      typeof produccionUsadaHoy !== 'number' || !Number.isInteger(produccionUsadaHoy) || produccionUsadaHoy < 0
    ) {
      return { exito: false, mensaje: 'El archivo de guardado contiene contadores diarios inválidos.' };
    }

    // Validar mapas: solo claves conocidas y valores numéricos válidos en rango
    const insumosValidos = new Set<string>(INSUMO_IDS);
    const nuevoInvInsumos = new Map<string, number>();
    for (const id of INSUMO_IDS) nuevoInvInsumos.set(id, 0);
    for (const [k, v] of Object.entries(estado.inventarioInsumos)) {
      if (!insumosValidos.has(k) || typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
        return { exito: false, mensaje: `Inventario de insumos inválido en "${k}".` };
      }
      nuevoInvInsumos.set(k, v);
    }

    const pizzasValidas = new Set<string>(PIZZA_IDS);
    const nuevoInvPizzas = new Map<string, number>();
    for (const id of PIZZA_IDS) nuevoInvPizzas.set(id, 0);
    for (const [k, v] of Object.entries(estado.inventarioPizzas)) {
      if (!pizzasValidas.has(k) || typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
        return { exito: false, mensaje: `Inventario de pizzas inválido en "${k}".` };
      }
      nuevoInvPizzas.set(k, v);
    }

    const rolesValidos = new Set<string>(TIPOS_EMPLEADO.map(t => t.id));
    const nuevosEmpleados = new Map<string, number>();
    for (const tipo of TIPOS_EMPLEADO) nuevosEmpleados.set(tipo.id, 0);
    for (const [k, v] of Object.entries(estado.empleados)) {
      if (!rolesValidos.has(k) || typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
        return { exito: false, mensaje: `Cantidad de empleados inválida en "${k}".` };
      }
      nuevosEmpleados.set(k, v);
    }

    const nuevosPrecios = new Map<string, number>();
    for (const receta of RECETAS) nuevosPrecios.set(receta.id, receta.precioReferencia);
    for (const [k, v] of Object.entries(estado.preciosVenta)) {
      if (
        !pizzasValidas.has(k) ||
        typeof v !== 'number' ||
        !Number.isInteger(v) ||
        v < PRECIO_VENTA_MIN ||
        v > PRECIO_VENTA_MAX
      ) {
        return { exito: false, mensaje: `Precio de venta inválido en "${k}".` };
      }
      nuevosPrecios.set(k, v);
    }

    // Migración v1 → v2: asignar semilla si no existía
    const semilla = (typeof estado.semillaPartida === 'number' && Number.isFinite(estado.semillaPartida))
      ? estado.semillaPartida
      : generarSemillaPartida();

    // Validar historial diario
    const historialDiarioLimpio: RegistroDiario[] = [];
    if (Array.isArray(estado.historialDiario)) {
      for (const reg of estado.historialDiario.slice(-HISTORIAL_DIARIO_MAX)) {
        if (
          esObjetoPlano(reg) &&
          typeof reg.dia === 'number' && Number.isInteger(reg.dia) && reg.dia >= 1 &&
          typeof reg.capitalFinal === 'number' && Number.isFinite(reg.capitalFinal) &&
          typeof reg.ingresos === 'number' && Number.isFinite(reg.ingresos) &&
          typeof reg.costos === 'number' && Number.isFinite(reg.costos) &&
          typeof reg.sueldos === 'number' && Number.isFinite(reg.sueldos)
        ) {
          historialDiarioLimpio.push({
            dia: reg.dia,
            capitalFinal: redondearBs(reg.capitalFinal),
            ingresos: redondearBs(reg.ingresos),
            costos: redondearBs(reg.costos),
            sueldos: redondearBs(reg.sueldos),
          });
        }
      }
    }

    // Validar ultimoResumen opcional (solo si está en fase 'cerrar')
    let resumenCargado: ResumenJornada | null = null;
    if (estado.fase === 'cerrar' && esObjetoPlano(estado.ultimoResumen)) {
      const r = estado.ultimoResumen as unknown as ResumenJornada;
      if (
        typeof r.dia === 'number' && Number.isInteger(r.dia) &&
        typeof r.nombreDia === 'string' &&
        typeof r.ingresos === 'number' && Number.isFinite(r.ingresos) &&
        typeof r.costoInsumos === 'number' && Number.isFinite(r.costoInsumos) &&
        typeof r.sueldos === 'number' && Number.isFinite(r.sueldos) &&
        typeof r.costoMejoras === 'number' && Number.isFinite(r.costoMejoras) &&
        typeof r.ganancia === 'number' && Number.isFinite(r.ganancia) &&
        typeof r.capitalFinal === 'number' && Number.isFinite(r.capitalFinal) &&
        typeof r.quiebra === 'boolean' &&
        Array.isArray(r.ventas) &&
        Array.isArray(r.mensajesEducativos)
      ) {
        resumenCargado = {
          ...r,
          gastosFijos: typeof r.gastosFijos === 'number' && Number.isFinite(r.gastosFijos) ? r.gastosFijos : 0,
          pizzasDescartadas: typeof r.pizzasDescartadas === 'number' && Number.isInteger(r.pizzasDescartadas) ? r.pizzasDescartadas : 0,
        };
      }
    }

    // Cargar estado validado
    this._capital = redondearBs(estado.capital);
    this._capitalMaxHistorico = redondearBs(capMax);
    this._dia = estado.dia;
    this._fase = estado.fase;
    this._mejorasCompradas = estado.mejorasCompradas;
    this._costoInsumosHoy = redondearBs(costoInsumosHoy);
    this._costoMejorasHoy = redondearBs(costoMejorasHoy);
    this._produccionUsadaHoy = produccionUsadaHoy;
    this._semillaPartida = semilla;
    this._historialDiario = historialDiarioLimpio;
    this._tutorialProgreso =
      typeof estado.tutorialProgreso === 'number' && Number.isInteger(estado.tutorialProgreso) && estado.tutorialProgreso >= 0
        ? estado.tutorialProgreso
        : (estado.dia > 1 ? activarBit(0, TUTORIAL_BIT_COMPLETADO) : 0);

    this._inventarioInsumos = nuevoInvInsumos;
    this._inventarioPizzas = nuevoInvPizzas;
    this._empleados = nuevosEmpleados;
    this._preciosVenta = nuevosPrecios;
    this._ultimoResumen = resumenCargado;

    // Recalcular nivel autoritativamente desde capitalMaxHistorico
    this._actualizarNivel();

    this._victoriaMostrada =
      typeof estado.victoriaMostrada === 'boolean'
        ? estado.victoriaMostrada
        : (this.victoria && this._fase === 'preparar');

    // Limpiar historial (no se guarda)
    this._historial.limpiar();

    return { exito: true, mensaje: 'Partida importada correctamente.' };
  }

  /**
   * Reinicia el juego a su estado inicial.
   */
  reiniciar(): void {
    this._capital = CAPITAL_INICIAL;
    this._capitalMaxHistorico = CAPITAL_INICIAL;
    this._dia = 1;
    this._fase = 'preparar';
    this._nivel = 1;
    this._mejorasCompradas = 0;
    this._costoInsumosHoy = 0;
    this._costoMejorasHoy = 0;
    this._produccionUsadaHoy = 0;
    this._semillaPartida = generarSemillaPartida();
    this._ultimoResumen = null;
    this._victoriaMostrada = false;

    this._inventarioInsumos.clear();
    this._inventarioPizzas.clear();
    this._empleados.clear();
    this._preciosVenta.clear();
    this._historial.limpiar();
    this._historialDiario = [];
    this._tutorialProgreso = 0;

    for (const id of INSUMO_IDS) {
      this._inventarioInsumos.set(id, 0);
    }
    for (const id of PIZZA_IDS) {
      this._inventarioPizzas.set(id, 0);
    }
    for (const tipo of TIPOS_EMPLEADO) {
      this._empleados.set(tipo.id, 0);
    }
    for (const receta of RECETAS) {
      this._preciosVenta.set(receta.id, receta.precioReferencia);
    }
  }

  // ─── Métodos privados ───

  /** Registra una transacción en el historial (buffer circular, O(1)) */
  private _registrarTransaccion(transaccion: Transaccion): void {
    this._historial.insertar(transaccion);
  }

  /** Actualiza el nivel basado en el capital máximo histórico */
  private _actualizarNivel(): void {
    for (let i = NIVELES.length - 1; i >= 0; i--) {
      if (this._capitalMaxHistorico >= NIVELES[i].capitalRequerido) {
        this._nivel = NIVELES[i].nivel;
        return;
      }
    }
  }

  /**
   * Genera máximo 3 mensajes causales concretos ordenados por mayor impacto en Bs.
   */
  private _generarMensajesEducativos(
    ventas: ResultadoVentaPizza[],
    pizzasDescartadas = 0,
    costoMermaBs = 0
  ): string[] {
    interface CandidatoMensaje {
      texto: string;
      impactoBs: number;
    }

    const candidatos: CandidatoMensaje[] = [];

    if (pizzasDescartadas > 0) {
      candidatos.push({
        texto: `Descartaste ${pizzasDescartadas} pizza(s) horneada(s) sin vender al cierre (merma de ≈Bs ${costoMermaBs}). Ajusta tu producción al rango de demanda.`,
        impactoBs: Math.max(1, costoMermaBs),
      });
    }

    for (const venta of ventas) {
      const receta = RECETAS.find(r => r.id === venta.pizzaId);
      if (!receta) continue;

      const precio = this.obtenerPrecioVenta(venta.pizzaId);
      const factorPrecio = this.calcularFactorPrecio(precio, receta.precioReferencia);

      // Pérdida por falta de stock (impacto = clientes perdidos * precio)
      if (venta.perdidaPorStock > 0) {
        const impactoBs = venta.perdidaPorStock * precio;
        candidatos.push({
          texto: `Perdiste ${venta.perdidaPorStock} cliente(s) de ${receta.nombre} por falta de stock (−Bs ${impactoBs} potenciales).`,
          impactoBs,
        });
      }

      // Pérdida por falta de cajeros (impacto = clientes perdidos * precio)
      if (venta.perdidaPorCajeros > 0) {
        const impactoBs = venta.perdidaPorCajeros * precio;
        candidatos.push({
          texto: `Perdiste ${venta.perdidaPorCajeros} cliente(s) de ${receta.nombre} por falta de cajeros (−Bs ${impactoBs} potenciales).`,
          impactoBs,
        });
      }

      // Precio alto reduciendo la demanda
      if (factorPrecio < 0.8) {
        const reduccion = Math.round((1 - factorPrecio) * 100);
        const preferencia = PREFERENCIA_PIZZA[venta.pizzaId] ?? 0;
        const demandaBase = Math.floor(CLIENTES_BASE_DIA * this.factorDia * preferencia);
        const perdidosPrecio = Math.max(0, demandaBase - venta.demanda);
        const impactoBs = perdidosPrecio * receta.precioReferencia;
        candidatos.push({
          texto: `Tu precio de ${receta.nombre} (Bs ${precio}) redujo la demanda un ${reduccion}% (−Bs ${impactoBs} potenciales).`,
          impactoBs,
        });
      }

      // Precio bajo atrayendo demanda
      if (factorPrecio > 1.2 && venta.vendidas > 0) {
        const impactoBs = Math.round(venta.vendidas * Math.max(0, receta.precioReferencia - precio));
        candidatos.push({
          texto: `El precio bajo de ${receta.nombre} (Bs ${precio}) atrae muchos clientes. ¿Podrías ganar más subiendo el precio?`,
          impactoBs,
        });
      }
    }

    // Alertas críticas con máxima prioridad
    if (this._capital < 0) {
      candidatos.push({
        texto: '⚠️ ¡Tu capital es negativo! No pudiste cubrir los costos y la pizzería quebró.',
        impactoBs: 1_000_000,
      });
    } else if (this._capital < 300) {
      candidatos.push({
        texto: '⚠️ Alerta de liquidez: Tu capital es bajo. Evita contratar personal adicional hasta consolidar ventas.',
        impactoBs: 500_000,
      });
    }

    if (this.victoria && !this._victoriaMostrada) {
      candidatos.push({
        texto: '🏆 ¡FELICITACIONES! Has alcanzado el Nivel 5 (Bs 25.000) y completado exitosamente la simulación.',
        impactoBs: 1_000_000,
      });
    }

    const ventasTotales = ventas.reduce((sum, v) => sum + v.vendidas, 0);
    if (ventasTotales === 0) {
      candidatos.push({
        texto: 'No vendiste ninguna pizza hoy. Asegúrate de adquirir insumos en la Bodega y producirlas en el Horno antes de abrir.',
        impactoBs: 400_000,
      });
    }

    candidatos.sort((a, b) => b.impactoBs - a.impactoBs);
    return candidatos.slice(0, 3).map(c => c.texto);
  }
}

