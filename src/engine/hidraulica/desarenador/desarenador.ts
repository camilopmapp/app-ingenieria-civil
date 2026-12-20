/**
 * Módulo 5.17 — Desarenador convencional de flujo horizontal (Res. 330 de 2017, art. 55).
 * Velocidad de asentamiento de la partícula de diseño en régimen laminar (Stokes), de transición o turbulento
 * (coeficiente de arrastre CD = 24/Re + 3/√Re + 0,34, Fair, Geyer y Okun), con la viscosidad y la densidad del
 * agua en función de la temperatura. Dos modos: dimensionar (dada la profundidad, la relación L/B y el factor
 * θ/t de Hazen) o revisar un desarenador existente.
 * Referencias: López Cualla, "Elementos de diseño para acueductos y alcantarillados", cap. 9; Fair, Geyer y Okun,
 * "Purificación de aguas y tratamiento y remoción de aguas residuales", cap. 25. Unidades SI: m, s, m³/s.
 */
import { DESARENADOR } from '../../norma/ras/acueducto';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

export const G = 9.80665;

/** Viscosidad dinámica del agua (Pa·s), ecuación de Vogel: μ = A·10^{B/(T − C)}, T en K. */
export function viscosidadDinamica(T: number): number {
  return 2.414e-5 * 10 ** (247.8 / (T + 273.15 - 140));
}

/** Densidad del agua (kg/m³) entre 0 y 40 °C, ecuación de Thiesen. */
export function densidadAgua(T: number): number {
  return 1000 * (1 - ((T + 288.9414) / (508929.2 * (T + 68.12963))) * (T - 3.9863) ** 2);
}

export const viscosidadCinematica = (T: number) => viscosidadDinamica(T) / densidadAgua(T);

export type Regimen = 'laminar' | 'transición' | 'turbulento';

/**
 * Velocidad de asentamiento de una esfera (m/s). Stokes si Re < 1; si no, se itera con
 * Vs = √(4 g (Ss − 1) d / (3 CD)) y CD = 24/Re + 3/√Re + 0,34.
 */
export function velocidadAsentamiento(
  d: number,
  Ss: number,
  nu: number,
): { Vs: number; Re: number; CD: number; regimen: Regimen } {
  const stokes = (G * (Ss - 1) * d * d) / (18 * nu);
  const Re0 = (stokes * d) / nu;
  if (Re0 < 1) return { Vs: stokes, Re: Re0, CD: 24 / Re0, regimen: 'laminar' };
  let Vs = stokes;
  let Re = Re0;
  let CD = 0;
  for (let i = 0; i < 200; i++) {
    CD = 24 / Re + 3 / Math.sqrt(Re) + 0.34;
    const nv = Math.sqrt((4 * G * (Ss - 1) * d) / (3 * CD));
    // Amortiguado para asegurar convergencia.
    const v = 0.5 * (Vs + nv);
    if (Math.abs(v - Vs) < 1e-12) {
      Vs = v;
      break;
    }
    Vs = v;
    Re = (Vs * d) / nu;
  }
  Re = (Vs * d) / nu;
  return { Vs, Re, CD, regimen: Re < 1e3 ? 'transición' : 'turbulento' };
}

export type ModoDesarenador = 'disenar' | 'revisar';

export interface EntradaDesarenador {
  modo: ModoDesarenador;
  /** Caudal de diseño (QMD) (m³/s). */
  Q: number;
  /** Temperatura del agua (°C). */
  T: number;
  /** Diámetro de la partícula de diseño (m). */
  d: number;
  Ss: number;
  /** Profundidad útil de sedimentación (m). */
  H: number;
  /** Diseño: relación largo/ancho y factor θ/t de Hazen. */
  relacionLB: number;
  factorHazen: number;
  /** Revisión: largo y ancho útiles existentes (m). */
  L: number;
  B: number;
  /** Número de módulos en paralelo que reparten el caudal. */
  modulos: number;
}

export interface SalidaDesarenador {
  nu: number;
  Vs: number;
  Re: number;
  CD: number;
  regimen: Regimen;
  t: number;
  theta: number;
  L: number;
  B: number;
  H: number;
  As: number;
  Vh: number;
  carga: number;
  Qmodulo: number;
}

function validar(e: EntradaDesarenador): void {
  const v = new Validador();
  v.positivo(e.Q, 'Caudal de diseño');
  v.rango(e.T, 'Temperatura del agua', 0, 40, '°C');
  v.rango(e.d, 'Diámetro de la partícula', 1e-5, 5e-3, 'm');
  v.rango(e.Ss, 'Gravedad específica de la partícula', 1.05, 5);
  v.rango(e.H, 'Profundidad útil', 0.3, 6, 'm');
  v.entero(e.modulos, 'Número de módulos', 1, 10);
  if (e.modo === 'disenar') {
    v.rango(e.relacionLB, 'Relación L/B', 1, 20);
    v.rango(e.factorHazen, 'Factor θ/t', 1, 10);
  } else {
    v.positivo(e.L, 'Largo útil L');
    v.positivo(e.B, 'Ancho útil B');
  }
  v.lanzar();
}

export function calcularDesarenador(e: EntradaDesarenador): Resultado<SalidaDesarenador> {
  validar(e);
  const t = new Traza();
  const N = DESARENADOR.numeral;

  t.seccion('Partícula de diseño', N);
  t.verificar(
    'Diámetro de la partícula de diseño ≤ 0,1 mm',
    e.d * 1000,
    '<=',
    DESARENADOR.diametroMin * 1000,
    'mm',
    N,
  );
  if (Math.abs(e.Ss - DESARENADOR.gravedadEspecifica) > 1e-9)
    t.advertir(
      `El art. 55 fija la gravedad específica de la arena en ${DESARENADOR.gravedadEspecifica}; se usó ${e.Ss}.`,
    );
  const mu = viscosidadDinamica(e.T);
  const rho = densidadAgua(e.T);
  t.valor(
    'Viscosidad dinámica del agua (Vogel)',
    mu * 1000,
    'mPa·s',
    '\\mu = 2{,}414\\times10^{-5}\\,10^{247{,}8/(T-140)}',
    `T = ${n(e.T + 273.15, 2)}\\ \\text{K}`,
  );
  t.valor('Densidad del agua (Thiesen)', rho, 'kg/m³', '\\rho(T)');
  const nu = t.valor('Viscosidad cinemática', mu / rho, 'm²/s', '\\nu = \\mu/\\rho');
  const s = velocidadAsentamiento(e.d, e.Ss, nu);
  if (s.regimen === 'laminar')
    t.valor(
      'Velocidad de asentamiento (Stokes)',
      s.Vs,
      'm/s',
      'V_s = \\frac{g(S_s-1)d^2}{18\\nu}',
      `\\frac{${n(G)}\\times ${n(e.Ss - 1)}\\times (${n(e.d, 6)})^2}{18\\times ${n(nu, 9)}}`,
    );
  else {
    t.valor('Coeficiente de arrastre', s.CD, '', 'C_D = \\frac{24}{Re} + \\frac{3}{\\sqrt{Re}} + 0{,}34');
    t.valor('Velocidad de asentamiento (iterada)', s.Vs, 'm/s', 'V_s = \\sqrt{\\frac{4g(S_s-1)d}{3C_D}}');
  }
  t.valor('Número de Reynolds de la partícula', s.Re, '', 'Re = V_s d/\\nu');
  t.nota(`Régimen ${s.regimen}.`);

  t.seccion('Dimensiones', 'López Cualla, cap. 9');
  const Qm = e.Q / e.modulos;
  if (e.modulos > 1) t.valor('Caudal por módulo', Qm, 'm³/s', 'Q_m = Q/N', `${n(e.Q, 5)}/${e.modulos}`);
  const tt = t.valor(
    'Tiempo de caída de la partícula en la profundidad útil',
    e.H / s.Vs,
    's',
    't = H/V_s',
    `${n(e.H)}/${n(s.Vs, 5)}`,
  );
  let L: number;
  let B: number;
  if (e.modo === 'disenar') {
    const theta0 = e.factorHazen * tt;
    const theta = t.valor(
      'Período de retención',
      Math.max(theta0, DESARENADOR.retencionMin),
      's',
      '\\theta = \\max(a\\,t,\\ 20\\ \\text{min})',
      `\\max(${n(e.factorHazen)}\\times ${n(tt, 1)},\\ 1200)`,
      N,
    );
    const V = t.valor('Volumen útil del módulo', Qm * theta, 'm³', 'V = Q_m\\,\\theta');
    const As = V / e.H;
    B = t.valor('Ancho útil', Math.sqrt(As / e.relacionLB), 'm', 'B = \\sqrt{\\frac{V/H}{L/B}}');
    L = t.valor('Largo útil', e.relacionLB * B, 'm', 'L = (L/B)\\,B');
  } else {
    L = e.L;
    B = e.B;
  }
  const As = t.valor('Área superficial', L * B, 'm²', 'A_s = L\\,B');
  const theta = t.valor('Período de retención', (L * B * e.H) / Qm, 's', '\\theta = \\frac{L\\,B\\,H}{Q_m}');
  const carga = t.valor('Carga superficial', Qm / As, 'm/s', 'q = Q_m/A_s');
  const Vh = t.valor(
    'Velocidad horizontal',
    Qm / (B * e.H),
    'm/s',
    'V_h = \\frac{Q_m}{B\\,H}',
    `\\frac{${n(Qm, 5)}}{${n(B)}\\times ${n(e.H)}}`,
  );

  t.seccion('Verificaciones del art. 55', N);
  t.verificar('Velocidad horizontal < 0,25 m/s', Vh, '<', DESARENADOR.velocidadHorizontalMax, 'm/s', N);
  t.verificar('Relación Vh/Vs < 20', Vh / s.Vs, '<', DESARENADOR.relacionVhVsMax, '', N);
  t.verificar('Tiempo de retención ≥ 20 min', theta / 60, '>=', DESARENADOR.retencionMin / 60, 'min', N);
  t.verificar(
    'Carga superficial ≤ velocidad de asentamiento (la partícula alcanza el fondo)',
    carga,
    '<=',
    s.Vs,
    'm/s',
    'Teoría de Hazen',
  );
  t.nota(
    'El art. 55 exige además rebose lateral cerca a la entrada, paso directo para limpieza, almacenamiento de arenas y evacuación con pendiente superior al 10 %.',
    N,
  );

  return t.resultado({
    nu,
    Vs: s.Vs,
    Re: s.Re,
    CD: s.CD,
    regimen: s.regimen,
    t: tt,
    theta,
    L,
    B,
    H: e.H,
    As,
    Vh,
    carga,
    Qmodulo: Qm,
  });
}
