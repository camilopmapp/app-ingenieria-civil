/**
 * Capa única de conversión de unidades.
 *
 * Unidades internas (ver DECISIONES.md, punto 3):
 *  - Estructural y geotecnia: N, mm, MPa (= N/mm²), s.
 *  - Hidráulica, vías y topografía: SI base (m, s, Pa, m³/s).
 *
 * Cada magnitud ("dimensión") declara su unidad interna y las unidades de interfaz disponibles
 * con el factor que convierte de la unidad de interfaz a la interna: interno = valor × factor (+ desplazamiento).
 */

/** Aceleración de la gravedad usada para kgf ↔ N (NSR-10 usa 9.8 m/s²; DECISIONES.md, punto 4). */
export const G_NSR = 9.8;
const KGF = G_NSR; // N

export interface UnidadDef {
  simbolo: string;
  factor: number;
  desplazamiento?: number;
}

export interface DimensionDef {
  nombre: string;
  interna: string;
  unidades: UnidadDef[];
  /** Unidad por defecto en sistema SI de interfaz y en sistema técnico (kgf). */
  si: string;
  tecnico: string;
}

const d = (
  nombre: string,
  interna: string,
  si: string,
  tecnico: string,
  unidades: [string, number][],
): DimensionDef => ({
  nombre,
  interna,
  si,
  tecnico,
  unidades: unidades.map(([simbolo, factor]) => ({ simbolo, factor })),
});

export const DIMENSIONES = {
  adimensional: d('adimensional', '', '', '', [['', 1]]),
  // ---- Estructural (N, mm, MPa) ----
  longitud: d('longitud', 'mm', 'm', 'm', [
    ['mm', 1],
    ['cm', 10],
    ['m', 1000],
    ['in', 25.4],
    ['ft', 304.8],
  ]),
  longitudSeccion: d('longitud de sección', 'mm', 'mm', 'cm', [
    ['mm', 1],
    ['cm', 10],
    ['m', 1000],
    ['in', 25.4],
  ]),
  area: d('área', 'mm²', 'mm²', 'cm²', [
    ['mm²', 1],
    ['cm²', 100],
    ['m²', 1e6],
    ['in²', 645.16],
  ]),
  inercia: d('momento de inercia', 'mm⁴', 'mm⁴', 'cm⁴', [
    ['mm⁴', 1],
    ['cm⁴', 1e4],
    ['m⁴', 1e12],
    ['in⁴', 416231.4256],
  ]),
  moduloSeccion: d('módulo de sección', 'mm³', 'mm³', 'cm³', [
    ['mm³', 1],
    ['cm³', 1e3],
    ['m³', 1e9],
    ['in³', 16387.064],
  ]),
  volumen: d('volumen', 'mm³', 'm³', 'm³', [
    ['mm³', 1],
    ['cm³', 1e3],
    ['m³', 1e9],
    ['L', 1e6],
  ]),
  fuerza: d('fuerza', 'N', 'kN', 'tf', [
    ['N', 1],
    ['kN', 1e3],
    ['MN', 1e6],
    ['kgf', KGF],
    ['tf', 1000 * KGF],
    ['kip', 4448.2216],
  ]),
  rigidezFlexion: d('rigidez a flexión EI', 'N·mm²', 'kN·m²', 'tf·m²', [
    ['N·mm²', 1],
    ['kN·m²', 1e9],
    ['tf·m²', KGF * 1e9],
    ['kgf·cm²', KGF * 100],
  ]),
  momento: d('momento', 'N·mm', 'kN·m', 'tf·m', [
    ['N·mm', 1],
    ['N·m', 1e3],
    ['kN·m', 1e6],
    ['kgf·m', KGF * 1000],
    ['kgf·cm', KGF * 10],
    ['tf·m', KGF * 1e6],
    ['kip·ft', 4448.2216 * 304.8],
  ]),
  fuerzaPorLongitud: d('carga distribuida', 'N/mm', 'kN/m', 'tf/m', [
    ['N/mm', 1],
    ['N/m', 1e-3],
    ['kN/m', 1],
    ['kgf/m', KGF / 1000],
    ['tf/m', KGF],
  ]),
  esfuerzo: d('esfuerzo', 'MPa', 'MPa', 'kgf/cm²', [
    ['MPa', 1],
    ['kPa', 1e-3],
    ['Pa', 1e-6],
    ['GPa', 1e3],
    ['kgf/cm²', KGF / 100],
    ['tf/m²', (1000 * KGF) / 1e6],
    ['psi', 0.0068947573],
    ['ksi', 6.8947573],
  ]),
  /** Presiones de superficie y de suelo (misma dimensión que esfuerzo, distinta unidad por defecto). */
  presion: d('presión', 'MPa', 'kPa', 'tf/m²', [
    ['MPa', 1],
    ['kPa', 1e-3],
    ['Pa', 1e-6],
    ['kN/m²', 1e-3],
    ['kgf/cm²', KGF / 100],
    ['tf/m²', (1000 * KGF) / 1e6],
    ['kgf/m²', KGF / 1e6],
  ]),
  pesoUnitario: d('peso unitario', 'N/mm³', 'kN/m³', 'tf/m³', [
    ['N/mm³', 1],
    ['kN/m³', 1e-6],
    ['tf/m³', (1000 * KGF) / 1e9],
    ['kgf/m³', KGF / 1e9],
  ]),
  densidad: d('densidad', 'kg/m³', 'kg/m³', 'kg/m³', [
    ['kg/m³', 1],
    ['g/cm³', 1000],
    ['t/m³', 1000],
  ]),
  rigidezResorte: d('rigidez', 'N/mm', 'kN/m', 'tf/m', [
    ['N/mm', 1],
    ['kN/m', 1],
    ['kN/mm', 1000],
    ['tf/m', KGF],
  ]),
  moduloBalasto: d('módulo de balasto', 'N/mm³', 'kN/m³', 'kgf/cm³', [
    ['N/mm³', 1],
    ['kN/m³', 1e-6],
    ['MN/m³', 1e-3],
    ['kgf/cm³', KGF / 1000],
  ]),
  angulo: d('ángulo', 'rad', '°', '°', [
    ['rad', 1],
    ['°', Math.PI / 180],
    ['grad', Math.PI / 200],
  ]),
  tiempo: d('tiempo', 's', 's', 's', [
    ['s', 1],
    ['min', 60],
    ['h', 3600],
    ['día', 86400],
    ['año', 365.25 * 86400],
  ]),
  masa: d('masa', 'kg', 'kg', 'kg', [
    ['kg', 1],
    ['t', 1000],
    ['g', 1e-3],
  ]),
  aceleracion: d('aceleración', 'm/s²', 'm/s²', 'm/s²', [
    ['m/s²', 1],
    ['g', G_NSR],
    ['cm/s²', 0.01],
  ]),
  // ---- Hidráulica / vías (SI base) ----
  longitudH: d('longitud', 'm', 'm', 'm', [
    ['m', 1],
    ['cm', 0.01],
    ['mm', 0.001],
    ['km', 1000],
    ['ft', 0.3048],
    ['in', 0.0254],
  ]),
  /** Diámetros y rugosidades de tuberías: interna en m, se muestran en mm. */
  diametroH: d('diámetro', 'm', 'mm', 'mm', [
    ['mm', 0.001],
    ['cm', 0.01],
    ['m', 1],
    ['in', 0.0254],
  ]),
  areaH: d('área', 'm²', 'm²', 'm²', [
    ['m²', 1],
    ['cm²', 1e-4],
    ['ha', 1e4],
    ['km²', 1e6],
  ]),
  volumenH: d('volumen', 'm³', 'm³', 'm³', [
    ['m³', 1],
    ['L', 1e-3],
    ['hm³', 1e6],
  ]),
  caudal: d('caudal', 'm³/s', 'L/s', 'L/s', [
    ['m³/s', 1],
    ['L/s', 1e-3],
    ['m³/h', 1 / 3600],
    ['m³/día', 1 / 86400],
    ['ft³/s', 0.028316847],
  ]),
  velocidad: d('velocidad', 'm/s', 'm/s', 'm/s', [
    ['m/s', 1],
    ['km/h', 1 / 3.6],
    ['ft/s', 0.3048],
  ]),
  presionH: d('presión', 'Pa', 'kPa', 'm.c.a.', [
    ['Pa', 1],
    ['kPa', 1e3],
    ['MPa', 1e6],
    ['m.c.a.', 9806.65],
    ['bar', 1e5],
    ['psi', 6894.7573],
    ['kgf/cm²', 98066.5],
  ]),
  fuerzaH: d('fuerza', 'N', 'kN', 'kN', [
    ['N', 1],
    ['kN', 1e3],
    ['kgf', KGF],
    ['tf', 1000 * KGF],
  ]),
  potencia: d('potencia', 'W', 'kW', 'kW', [
    ['W', 1],
    ['kW', 1e3],
    ['HP', 745.7],
    ['CV', 735.5],
  ]),
  intensidad: d('intensidad de lluvia', 'mm/h', 'mm/h', 'mm/h', [
    ['mm/h', 1],
    ['L/s·ha', 1 / 2.7778],
  ]),
  viscosidadCinematica: d('viscosidad cinemática', 'm²/s', 'm²/s', 'm²/s', [
    ['m²/s', 1],
    ['cSt', 1e-6],
  ]),
  temperatura: {
    nombre: 'temperatura',
    interna: '°C',
    si: '°C',
    tecnico: '°C',
    unidades: [
      { simbolo: '°C', factor: 1 },
      { simbolo: 'K', factor: 1, desplazamiento: -273.15 },
    ],
  },
  porcentaje: d('porcentaje', '%', '%', '%', [
    ['%', 1],
    ['fracción', 100],
  ]),
  // ---- Circuitos ----
  voltaje: d('tensión', 'V', 'V', 'V', [
    ['V', 1],
    ['mV', 1e-3],
    ['kV', 1e3],
  ]),
  corriente: d('corriente', 'A', 'A', 'A', [
    ['A', 1],
    ['mA', 1e-3],
  ]),
  resistencia: d('resistencia', 'Ω', 'Ω', 'Ω', [
    ['Ω', 1],
    ['kΩ', 1e3],
    ['MΩ', 1e6],
  ]),
  capacitancia: d('capacitancia', 'F', 'μF', 'μF', [
    ['F', 1],
    ['mF', 1e-3],
    ['μF', 1e-6],
    ['nF', 1e-9],
    ['pF', 1e-12],
  ]),
  inductancia: d('inductancia', 'H', 'mH', 'mH', [
    ['H', 1],
    ['mH', 1e-3],
    ['μH', 1e-6],
  ]),
  frecuencia: d('frecuencia', 'Hz', 'Hz', 'Hz', [
    ['Hz', 1],
    ['kHz', 1e3],
    ['rad/s', 1 / (2 * Math.PI)],
  ]),
} satisfies Record<string, DimensionDef>;

export type Dimension = keyof typeof DIMENSIONES;
export type SistemaUnidades = 'si' | 'tecnico';

function buscar(dim: Dimension, simbolo: string): UnidadDef {
  const u = (DIMENSIONES[dim] as DimensionDef).unidades.find((x) => x.simbolo === simbolo);
  if (!u) throw new Error(`Unidad "${simbolo}" no definida para ${DIMENSIONES[dim].nombre}`);
  return u;
}

/** Convierte un valor expresado en `simbolo` a la unidad interna de la dimensión. */
export function aInterna(valor: number, dim: Dimension, simbolo: string): number {
  const u = buscar(dim, simbolo);
  return (valor + (u.desplazamiento ?? 0)) * u.factor;
}

/** Convierte un valor interno a la unidad `simbolo`. */
export function deInterna(valor: number, dim: Dimension, simbolo: string): number {
  const u = buscar(dim, simbolo);
  return valor / u.factor - (u.desplazamiento ?? 0);
}

/** Convierte entre dos unidades de la misma dimensión. */
export function convertir(valor: number, dim: Dimension, de: string, a: string): number {
  return deInterna(aInterna(valor, dim, de), dim, a);
}

export function unidadPorDefecto(dim: Dimension, sistema: SistemaUnidades): string {
  return sistema === 'si' ? DIMENSIONES[dim].si : DIMENSIONES[dim].tecnico;
}

export function unidadesDe(dim: Dimension): string[] {
  return (DIMENSIONES[dim] as DimensionDef).unidades.map((u) => u.simbolo);
}

/** Formato numérico en español de Colombia con cifras significativas razonables. */
export function formatear(valor: number, decimales?: number): string {
  if (!Number.isFinite(valor)) return '—';
  const abs = Math.abs(valor);
  let dec = decimales;
  if (dec === undefined) {
    if (abs === 0) dec = 0;
    else if (abs >= 1000) dec = 0;
    else if (abs >= 100) dec = 1;
    else if (abs >= 1) dec = 2;
    else if (abs >= 0.01) dec = 4;
    else dec = 6;
  }
  if (abs !== 0 && (abs < 1e-6 || abs >= 1e12)) return valor.toExponential(3).replace('.', ',');
  return valor.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: dec });
}
