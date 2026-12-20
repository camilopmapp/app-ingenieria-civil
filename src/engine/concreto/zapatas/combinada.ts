/**
 * Módulo 3.7 — Zapatas combinadas rectangulares de dos columnas (NSR-10 C.15), por el método rígido: la presión
 * del suelo varía linealmente a lo largo de la zapata. Longitudinalmente la zapata se analiza como una viga de
 * ancho B cargada por la presión neta hacia arriba y por las columnas (repartidas en su ancho) hacia abajo.
 * Transversalmente se diseña una franja bajo cada columna.
 * Ejes: x a lo largo de la zapata con origen en el borde izquierdo; columnas centradas en el ancho B.
 * Momento positivo = tracción en la cara inferior. Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import {
  ALTURA_ZAPATA,
  APLASTAMIENTO,
  GANCHOS,
  PHI,
  PUNZONAMIENTO,
  RECUBRIMIENTO,
  SEPARACION_MAX_LOSA,
  VC_COEF,
  cuantiaRetraccion,
  gammaF,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { longitudDesarrollo, longitudGancho } from '../desarrollo';
import { disenarFlexion } from '../flexion';

export interface ColumnaCombinada {
  cx: number; // dimensión a lo largo de la zapata, mm
  cy: number; // dimensión en el ancho, mm
  D: number; // carga muerta de servicio, N
  L: number; // carga viva de servicio, N
}

export interface EntradaCombinada {
  fc: number;
  fy: number;
  h: number;
  recubrimiento: number; // libre contra el suelo (cara inferior)
  barraLong: number;
  barraTrans: number;
  columnas: [ColumnaCombinada, ColumnaCombinada];
  /** Distancia entre ejes de columnas, mm. */
  separacion: number;
  /** Distancia del borde izquierdo al eje de la columna 1, mm. */
  voladizoIzq: number;
  /** Si es verdadero, L y B se calculan para presión uniforme con la presión admisible neta. */
  dimensionar: boolean;
  Lz: number; // longitud (si no se dimensiona)
  B: number; // ancho (si no se dimensiona)
  qadm: number; // MPa
  Df: number; // mm
  gammaRelleno: number; // N/mm³
}

export const combinadaPorDefecto: EntradaCombinada = {
  fc: 21,
  fy: 420,
  h: 800,
  recubrimiento: 75,
  barraLong: 7,
  barraTrans: 5,
  columnas: [
    { cx: 450, cy: 450, D: 600e3, L: 400e3 },
    { cx: 500, cy: 500, D: 900e3, L: 600e3 },
  ],
  separacion: 5000,
  voladizoIzq: 225,
  dimensionar: true,
  Lz: 6450,
  B: 3300,
  qadm: 0.15,
  Df: 1500,
  gammaRelleno: 18e-6,
};

export interface EstacionCombinada {
  x: number;
  V: number;
  M: number;
}

export interface PunzonamientoColumna {
  bo: number;
  lados: number;
  Vu: number;
  Munb: number;
  vu: number;
  phiVc: number;
}

export interface FranjaTransversal {
  x0: number;
  x1: number;
  Mu: number;
  As: number;
  nBarras: number;
  Vu: number;
  phiVc: number;
}

export interface ValoresCombinada {
  Lz: number;
  B: number;
  x1: number;
  x2: number;
  qmaxServicio: number;
  qminServicio: number;
  /** Presión neta mayorada por unidad de longitud en los extremos (N/mm), combinación que gobierna. */
  estaciones: EstacionCombinada[][];
  combinaciones: string[];
  MuPos: number;
  MuNeg: number;
  xMuNeg: number;
  VuMax: number;
  phiVc: number;
  d: number;
  dT: number;
  AsInf: number;
  AsSup: number;
  nInf: number;
  nSup: number;
  punzonamiento: PunzonamientoColumna[];
  franjas: FranjaTransversal[];
  nReparticion: number;
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
}

const redondear50 = (x: number) => Math.ceil(x / 50 - 1e-9) * 50;

/** Simpson compuesto. */
function simpson(f: (x: number) => number, a: number, b: number, m = 64): number {
  if (b <= a) return 0;
  const h = (b - a) / m;
  let s = f(a) + f(b);
  for (let i = 1; i < m; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return (s * h) / 3;
}

/**
 * Presión lineal por unidad de longitud w(x) (N/mm) en equilibrio con P y su excentricidad e respecto al centro,
 * sin tracción: trapecio si |e| ≤ L/6, triángulo en otro caso.
 */
export function presionLineal(P: number, e: number, L: number): (x: number) => number {
  if (Math.abs(e) >= L / 2) throw new Error('La resultante cae fuera de la zapata: aumente su longitud.');
  if (Math.abs(e) <= L / 6) return (x) => (P / L) * (1 + (12 * e * (x - L / 2)) / (L * L));
  const lc = 3 * (L / 2 - Math.abs(e));
  const wmax = (2 * P) / lc;
  return e > 0 ? (x) => Math.max(0, wmax * (1 - (L - x) / lc)) : (x) => Math.max(0, wmax * (1 - x / lc));
}

export function validarCombinada(e: EntradaCombinada): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.h, 'h', 250, 3000, 'mm').rango(e.recubrimiento, 'Recubrimiento', 50, 150, 'mm');
  e.columnas.forEach((c, k) => {
    v.rango(c.cx, `Columna ${k + 1}: cx`, 150, 3000, 'mm').rango(
      c.cy,
      `Columna ${k + 1}: cy`,
      150,
      3000,
      'mm',
    );
    v.rango(c.D, `Columna ${k + 1}: D`, 0, 1e9, 'N').rango(c.L, `Columna ${k + 1}: L`, 0, 1e9, 'N');
  });
  v.condicion(
    e.columnas[0].D + e.columnas[0].L > 0 && e.columnas[1].D + e.columnas[1].L > 0,
    'Las dos columnas deben tener carga de servicio de compresión.',
  );
  v.rango(e.separacion, 'Separación entre ejes', 500, 30000, 'mm');
  v.condicion(
    e.separacion >= (e.columnas[0].cx + e.columnas[1].cx) / 2 + 100,
    'Las columnas se traslapan: aumente la separación entre ejes.',
  );
  v.condicion(
    e.voladizoIzq >= e.columnas[0].cx / 2,
    'La distancia del borde al eje de la columna 1 debe ser al menos cx/2.',
  );
  v.rango(e.qadm, 'Presión admisible', 0.005, 5, 'MPa').rango(
    e.Df,
    'Profundidad de desplante',
    0,
    10000,
    'mm',
  );
  v.condicion(e.Df === 0 || e.Df >= e.h, 'La profundidad de desplante debe ser mayor o igual que h.');
  v.rango(e.gammaRelleno, 'Peso unitario del relleno', 0, 30e-6, 'N/mm³');
  if (!e.dimensionar) {
    v.rango(e.Lz, 'Longitud de la zapata', 1000, 40000, 'mm').rango(
      e.B,
      'Ancho de la zapata',
      500,
      20000,
      'mm',
    );
    v.condicion(
      e.Lz >= e.voladizoIzq + e.separacion + e.columnas[1].cx / 2,
      'La columna 2 queda fuera de la zapata: aumente la longitud.',
    );
  }
  v.lanzar();
}

export function calcularCombinada(e: EntradaCombinada): Resultado<ValoresCombinada> {
  validarCombinada(e);
  const t = new Traza();
  const [c1, c2] = e.columnas;
  const x1 = e.voladizoIzq;
  const x2 = e.voladizoIzq + e.separacion;
  const { h } = e;
  const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const relleno = Math.max(0, e.Df - h);

  // Dimensionamiento
  t.seccion('Dimensiones en planta', 'NSR-10 C.15.2.2');
  const P1s = c1.D + c1.L;
  const P2s = c2.D + c2.L;
  const Ps = P1s + P2s;
  let Lz = e.Lz;
  let B = e.B;
  if (e.dimensionar) {
    const xr = (P2s * e.separacion) / Ps;
    t.valor(
      'Posición de la resultante de servicio desde el eje de la columna 1',
      xr,
      'mm',
      'x_R = \\frac{P_2\\,s}{P_1 + P_2}',
      `\\frac{${n(P2s / 1e3)}\\cdot${n(e.separacion)}}{${n(Ps / 1e3)}}`,
    );
    Lz = redondear50(2 * (x1 + xr));
    t.valor(
      'Longitud para presión uniforme (redondeada a 50 mm)',
      Lz,
      'mm',
      'L = 2(a_1 + x_R)',
      `2(${n(x1)} + ${n(xr, 0)})`,
    );
    const qneta = e.qadm - gc * h - e.gammaRelleno * relleno;
    if (qneta <= 0)
      throw new Error('El peso de la zapata y del relleno supera la presión admisible: revise h, Df o qadm.');
    t.valor(
      'Presión admisible neta',
      qneta * 1e3,
      'kPa',
      'q_n = q_{adm} - \\gamma_c h - \\gamma_r (D_f - h)',
      `${n(e.qadm * 1e3)} - ${n(gc * 1e6, 1)}\\cdot${n(h / 1e3, 2)} - ${n(e.gammaRelleno * 1e6, 1)}\\cdot${n(relleno / 1e3, 2)}`,
      'NSR-10 Tabla B.3.2-1',
    );
    B = redondear50(Ps / (qneta * Lz));
    t.valor(
      'Ancho requerido (redondeado a 50 mm)',
      B,
      'mm',
      'B = \\frac{P_1 + P_2}{q_n L}',
      `\\frac{${n(Ps / 1e3)}\\ \\text{kN}}{${n(qneta * 1e3)}\\cdot${n(Lz / 1e3, 2)}}`,
    );
  }
  if (Lz < x2 + c2.cx / 2) throw new Error('La columna 2 queda fuera de la zapata.');
  if (B < Math.max(c1.cy, c2.cy)) throw new Error('El ancho B es menor que el de las columnas.');
  t.valor('Dimensiones L × B', (Lz * B) / 1e6, 'm²', 'L \\times B', `${n(Lz)} \\times ${n(B)}`);

  // Presión de servicio
  t.seccion('Presión de contacto con cargas de servicio', 'NSR-10 C.15.2.2');
  const W = (gc * h + e.gammaRelleno * relleno) * Lz * B;
  const Pt = Ps + W;
  const ecc = (P1s * x1 + P2s * x2 + (W * Lz) / 2) / Pt - Lz / 2;
  t.valor(
    'Excentricidad de la resultante (con peso propio y relleno)',
    ecc,
    'mm',
    'e = \\frac{\\sum P_i x_i}{\\sum P_i} - \\frac{L}{2}',
    `P = ${n(Pt / 1e3)}\\ \\text{kN}`,
  );
  const ws = presionLineal(Pt, ecc, Lz);
  const qmaxS = Math.max(ws(0), ws(Lz)) / B;
  const qminS = Math.min(ws(0), ws(Lz)) / B;
  t.valor(
    'Presión máxima de servicio',
    qmaxS * 1e3,
    'kPa',
    Math.abs(ecc) <= Lz / 6
      ? 'q = \\frac{P}{BL}\\left(1 \\pm \\frac{6e}{L}\\right)'
      : 'q = \\frac{2P}{3B(L/2 - |e|)}',
    `q_{min} = ${n(qminS * 1e3)}\\ \\text{kPa}`,
    'NSR-10 C.15.2.2',
  );
  if (Math.abs(ecc) > Lz / 6)
    t.advertir('La resultante cae fuera del tercio central: parte de la zapata se despega.');
  t.verificar(
    'Presión máxima de servicio ≤ admisible',
    qmaxS * 1e3,
    '<=',
    e.qadm * 1e3,
    'kPa',
    'NSR-10 C.15.2.2',
  );

  // Alturas efectivas
  t.seccion('Alturas efectivas y recubrimientos', 'NSR-10 C.7.7.1');
  const dbL = barra(e.barraLong).db;
  const dbT = barra(e.barraTrans).db;
  t.verificar(
    'Recubrimiento contra el suelo',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.contraSuelo,
    'mm',
    `${RECUBRIMIENTO.numeral}(a)`,
  );
  const recSup = e.barraLong >= 6 ? RECUBRIMIENTO.expuestoNo6aNo18 : RECUBRIMIENTO.expuestoNo5yMenores;
  const d = h - e.recubrimiento - dbL / 2; // longitudinal inferior en la capa más baja
  const dSup = h - recSup - dbL / 2;
  const dT = h - e.recubrimiento - dbL - dbT / 2;
  t.valor(
    'Altura efectiva longitudinal inferior',
    d,
    'mm',
    'd = h - r - d_b/2',
    `${n(h)} - ${n(e.recubrimiento)} - ${n(dbL / 2, 1)}`,
  );
  t.valor(
    'Altura efectiva longitudinal superior (cara en contacto con el relleno)',
    dSup,
    'mm',
    'd = h - r_{sup} - d_b/2',
    `${n(h)} - ${n(recSup)} - ${n(dbL / 2, 1)}`,
    `${RECUBRIMIENTO.numeral}(b)`,
  );
  t.valor('Altura efectiva transversal', dT, 'mm', 'd_t = h - r - d_{bL} - d_{bT}/2', undefined);
  t.verificar(
    'Altura sobre el refuerzo inferior',
    h - e.recubrimiento - dbL - dbT,
    '>=',
    ALTURA_ZAPATA.sobreSuelo,
    'mm',
    'NSR-10 C.15.7',
  );

  // Cargas mayoradas y análisis longitudinal
  t.seccion('Análisis longitudinal con cargas mayoradas (presión neta)', 'NSR-10 C.9.2.1 y C.15.2.1');
  t.nota(
    'El peso propio de la zapata y del relleno se equilibra con presión uniforme y no produce cortante ni flexión: el diseño usa la presión neta de las columnas.',
    'NSR-10 C.15.2.1',
  );
  const combos = [
    { nombre: '1.4D', P1: 1.4 * c1.D, P2: 1.4 * c2.D },
    { nombre: '1.2D + 1.6L', P1: 1.2 * c1.D + 1.6 * c1.L, P2: 1.2 * c2.D + 1.6 * c2.L },
  ];
  const cols = [
    { x: x1, c: c1 },
    { x: x2, c: c2 },
  ];
  // Puntos de estación: malla uniforme más caras de columnas y secciones a d
  const xs = new Set<number>();
  for (let k = 0; k <= 200; k++) xs.add((Lz * k) / 200);
  for (const { x, c } of cols)
    for (const s of [-1, 1]) {
      xs.add(x + (s * c.cx) / 2);
      xs.add(x + s * (c.cx / 2 + d));
      xs.add(x);
    }
  const estX = [...xs].filter((x) => x >= 0 && x <= Lz).sort((a, b) => a - b);
  const estaciones: EstacionCombinada[][] = [];
  const wCombos: ((x: number) => number)[] = [];
  for (const cb of combos) {
    const Pu = cb.P1 + cb.P2;
    const eu = (cb.P1 * x1 + cb.P2 * x2) / Pu - Lz / 2;
    const w = presionLineal(Pu, eu, Lz);
    wCombos.push(w);
    const Ps2 = [cb.P1, cb.P2];
    const est = estX.map((x) => {
      let V = simpson(w, 0, x);
      let M = simpson((s) => w(s) * (x - s), 0, x);
      cols.forEach(({ x: xc, c }, k) => {
        const a = xc - c.cx / 2;
        const b = Math.min(x, xc + c.cx / 2);
        if (b <= a) return;
        const q = Ps2[k] / c.cx;
        V -= q * (b - a);
        M -= q * (b - a) * (x - (a + b) / 2);
      });
      return { x, V, M };
    });
    estaciones.push(est);
    t.valor(
      `${cb.nombre}: presión neta en los extremos`,
      (Math.max(w(0), w(Lz)) / B) * 1e3,
      'kPa',
      'q_u = \\frac{P_u}{BL}\\left(1 \\pm \\frac{6e_u}{L}\\right)',
      `P_u = ${n(Pu / 1e3)}\\ \\text{kN},\\ e_u = ${n(eu, 0)}\\ \\text{mm},\\ q_{u,izq} = ${n((w(0) / B) * 1e3)},\\ q_{u,der} = ${n((w(Lz) / B) * 1e3)}`,
    );
  }
  const todas = estaciones.flat();
  const MuPos = Math.max(0, ...todas.map((s) => s.M));
  const negs = todas.reduce((a, s) => (s.M < a.M ? s : a), todas[0]);
  const MuNeg = Math.max(0, -negs.M);
  t.valor('Momento máximo positivo (tracción abajo)', MuPos / 1e6, 'kN·m', 'M_u^+ = \\max M(x)', undefined);
  t.valor(
    'Momento máximo negativo (tracción arriba)',
    MuNeg / 1e6,
    'kN·m',
    'M_u^- = \\max(-M(x))',
    `x = ${n(negs.x, 0)}\\ \\text{mm}`,
  );

  // Cortante en una dirección
  t.seccion('Cortante en una dirección (longitudinal)', 'NSR-10 C.11.11.1.1');
  const fueraDeD = (x: number) => cols.every(({ x: xc, c }) => Math.abs(x - xc) >= c.cx / 2 + d - 1e-6);
  const VuMax = Math.max(...todas.filter((s) => fueraDeD(s.x)).map((s) => Math.abs(s.V)), 0);
  const phiVc = PHI.cortante * VC_COEF * raizFc(e.fc) * B * d;
  t.valor(
    'Cortante máximo a d o más de las caras',
    VuMax / 1e3,
    'kN',
    'V_u',
    undefined,
    'NSR-10 C.11.11.1.1',
  );
  t.valor(
    'Resistencia del concreto',
    phiVc / 1e3,
    'kN',
    "\\phi V_c = 0.75\\cdot0.17\\lambda\\sqrt{f'_c}\\,B\\,d",
    `0.75\\cdot0.17\\sqrt{${n(e.fc)}}\\cdot${n(B)}\\cdot${n(d)}`,
    'NSR-10 C.11.2.1.1',
  );
  t.verificar('Vu ≤ φVc (una dirección)', VuMax / 1e3, '<=', phiVc / 1e3, 'kN', 'NSR-10 C.11.11.1.1');

  // Flexión longitudinal
  const rhoT = cuantiaRetraccion(e.fy);
  const sMax = Math.min(SEPARACION_MAX_LOSA.factorH * h, SEPARACION_MAX_LOSA.maximo);
  const asMinB = {
    valor: rhoT * B * h,
    formula: 'A_{s,min} = \\rho_t\\,B\\,h',
    sustitucion: `${n(rhoT, 4)}\\cdot${n(B)}\\cdot${n(h)}`,
    numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
  };
  const barras = (As: number, ancho: number, num: number) => {
    const util = ancho - 2 * e.recubrimiento - barra(num).db;
    const nb = Math.max(2, Math.ceil(As / barra(num).area - 1e-9), Math.ceil(util / sMax) + 1);
    return { nb, sep: util / (nb - 1) };
  };
  t.seccion('Flexión longitudinal: refuerzo inferior', 'NSR-10 C.15.4');
  const dzI = disenarFlexion(t, {
    Mu: Math.max(MuPos, 1),
    g: { b: B, h },
    d,
    dp: recSup,
    fc: e.fc,
    fy: e.fy,
    positivo: true,
    asMin: asMinB,
  });
  const inf = barras(dzI.As, B, e.barraLong);
  t.valor(
    `Refuerzo inferior: ${inf.nb} ${barra(e.barraLong).id}`,
    inf.nb * barra(e.barraLong).area,
    'mm²',
    'n A_b',
    `s = ${n(inf.sep, 0)}\\ \\text{mm}`,
  );
  t.verificar('Separación del refuerzo inferior', inf.sep, '<=', sMax, 'mm', 'NSR-10 C.10.5.4');
  t.seccion('Flexión longitudinal: refuerzo superior', 'NSR-10 C.15.4');
  const dzS = disenarFlexion(t, {
    Mu: Math.max(MuNeg, 1),
    g: { b: B, h },
    d: dSup,
    dp: e.recubrimiento,
    fc: e.fc,
    fy: e.fy,
    positivo: false,
    asMin: asMinB,
  });
  const sup = barras(dzS.As, B, e.barraLong);
  t.valor(
    `Refuerzo superior: ${sup.nb} ${barra(e.barraLong).id}`,
    sup.nb * barra(e.barraLong).area,
    'mm²',
    'n A_b',
    `s = ${n(sup.sep, 0)}\\ \\text{mm}`,
  );
  t.verificar('Separación del refuerzo superior', sup.sep, '<=', sMax, 'mm', 'NSR-10 C.10.5.4');
  t.verificar('Sin refuerzo a compresión', dzI.doble || dzS.doble ? 1 : 0, '<=', 0, '', 'NSR-10 C.10.3.4');

  // Desarrollo
  t.seccion('Desarrollo del refuerzo longitudinal', 'NSR-10 C.15.6 y C.12.2');
  const ldSup = longitudDesarrollo({
    numero: e.barraLong,
    fc: e.fc,
    fy: e.fy,
    superior: true,
    cb: Math.min(recSup + dbL / 2, sup.sep / 2),
  });
  const dispSup = Math.min(negs.x, Lz - negs.x) - recSup;
  t.valor('ℓd barras superiores', ldSup, 'mm', '\\ell_d', undefined, 'NSR-10 C.12.2.3');
  t.verificar(
    'Barras superiores: longitud desde el momento máximo hasta el extremo ≥ ℓd',
    dispSup,
    '>=',
    ldSup,
    'mm',
    'NSR-10 C.12.10.3',
  );
  const ldInf = longitudDesarrollo({
    numero: e.barraLong,
    fc: e.fc,
    fy: e.fy,
    superior: false,
    cb: Math.min(e.recubrimiento + dbL / 2, inf.sep / 2),
  });
  const ldhL = longitudGancho({ numero: e.barraLong, fc: e.fc, fy: e.fy });
  // Barras inferiores: el momento positivo máximo está bajo las columnas; se desarrollan hacia el extremo
  const xPos = todas.reduce((a, s) => (s.M > a.M ? s : a), todas[0]).x;
  const dispInf = Math.min(xPos, Lz - xPos) - e.recubrimiento;
  const anclajeInf = ldInf <= dispInf ? 'recto' : ldhL <= dispInf ? 'gancho' : 'insuficiente';
  t.verificar(
    `Barras inferiores: longitud desde el momento máximo hasta el extremo ≥ ${anclajeInf === 'recto' ? 'ℓd' : 'ℓdh (gancho a 90°)'}`,
    dispInf,
    '>=',
    anclajeInf === 'recto' ? ldInf : ldhL,
    'mm',
    'NSR-10 C.15.6',
  );

  // Punzonamiento
  t.seccion('Cortante en dos direcciones (punzonamiento)', PUNZONAMIENTO.numeral);
  const dp = (d + dT) / 2;
  const rf = raizFc(e.fc);
  const punz: PunzonamientoColumna[] = cols.map(({ x: xc, c }, k) => {
    const xa = Math.max(0, xc - c.cx / 2 - dp / 2);
    const xb = Math.min(Lz, xc + c.cx / 2 + dp / 2);
    const b2 = Math.min(B, c.cy + dp);
    const ladosY = c.cy + dp < B; // lados paralelos a x
    const segs: { len: number; xm: number; paraleloX: boolean }[] = [];
    if (xa > 0) segs.push({ len: b2, xm: xa, paraleloX: false });
    if (xb < Lz) segs.push({ len: b2, xm: xb, paraleloX: false });
    if (ladosY) for (let s = 0; s < 2; s++) segs.push({ len: xb - xa, xm: (xa + xb) / 2, paraleloX: true });
    if (!segs.length) throw new Error(`La columna ${k + 1} ocupa toda la zapata: no hay sección crítica.`);
    const lados = segs.length;
    const bo = segs.reduce((s, g) => s + g.len, 0);
    const xcg = segs.reduce((s, g) => s + g.len * g.xm, 0) / bo;
    let Jc = 0;
    for (const g of segs)
      Jc += g.paraleloX
        ? (dp * g.len ** 3) / 12 + (g.len * dp ** 3) / 12 + g.len * dp * (g.xm - xcg) ** 2
        : g.len * dp * (g.xm - xcg) ** 2;
    const cMax = Math.max(
      ...segs.filter((g) => !g.paraleloX).map((g) => Math.abs(g.xm - xcg)),
      (xb - xa) / 2,
    );
    const alfa =
      lados >= 4
        ? PUNZONAMIENTO.alfaS.interior
        : lados === 3
          ? PUNZONAMIENTO.alfaS.borde
          : PUNZONAMIENTO.alfaS.esquina;
    const beta = Math.max(c.cx, c.cy) / Math.min(c.cx, c.cy);
    const vc = Math.min(
      PUNZONAMIENTO.coefA * (1 + 2 / beta) * rf,
      PUNZONAMIENTO.coefB * ((alfa * dp) / bo + 2) * rf,
      PUNZONAMIENTO.coefC * rf,
    );
    const gv = 1 - gammaF(xb - xa, b2);
    let peor = { Vu: 0, Munb: 0, vu: 0 };
    combos.forEach((cb, j) => {
      const w = wCombos[j];
      const Pu = k === 0 ? cb.P1 : cb.P2;
      const frac = b2 / B;
      const R = frac * simpson(w, xa, xb);
      const xR = R > 0 ? (frac * simpson((s) => w(s) * s, xa, xb)) / R : xcg;
      const Vu = Pu - R;
      const Munb = Math.abs(Pu * (xc - xcg) - R * (xR - xcg));
      const vu = Vu / (bo * dp) + (Jc > 0 ? (gv * Munb * cMax) / Jc : 0);
      if (vu > peor.vu) peor = { Vu, Munb, vu };
    });
    t.valor(
      `Columna ${k + 1}: perímetro crítico (${lados} lados, αs = ${alfa})`,
      bo,
      'mm',
      'b_o',
      `d = ${n(dp, 0)}\\ \\text{mm}`,
      'NSR-10 C.11.11.1.2',
    );
    t.valor(
      `Columna ${k + 1}: esfuerzo cortante mayorado`,
      peor.vu,
      'MPa',
      'v_u = \\frac{V_u}{b_o d} + \\frac{\\gamma_v M_{unb}\\,c}{J_c}',
      `V_u = ${n(peor.Vu / 1e3)}\\ \\text{kN},\\ M_{unb} = ${n(peor.Munb / 1e6)}\\ \\text{kN·m},\\ \\gamma_v = ${n(gv, 3)}`,
      'NSR-10 C.11.11.7.2',
    );
    t.verificar(`Columna ${k + 1}: vu ≤ φvc`, peor.vu, '<=', PHI.cortante * vc, 'MPa', PUNZONAMIENTO.numeral);
    return { bo, lados, ...peor, phiVc: PHI.cortante * vc };
  });
  t.nota(
    'El momento no balanceado es el de la carga de la columna y la reacción del suelo dentro del perímetro respecto al centroide de la sección crítica (nulo en columnas interiores con presión uniforme).',
    'NSR-10 C.11.11.7.1',
  );

  // Franjas transversales
  const franjas: FranjaTransversal[] = cols.map(({ x: xc, c }, k) => {
    t.seccion(`Franja transversal bajo la columna ${k + 1}`, 'NSR-10 C.15.4');
    const x0 = Math.max(0, xc - c.cx / 2 - dT / 2);
    const x1f = Math.min(Lz, xc + c.cx / 2 + dT / 2);
    const bt = x1f - x0;
    const Pu = Math.max(...combos.map((cb) => (k === 0 ? cb.P1 : cb.P2)));
    const vol = (B - c.cy) / 2;
    const Mu = ((Pu / B) * vol ** 2) / 2;
    t.valor(
      'Ancho de la franja (columna + d/2 a cada lado, dentro de la zapata)',
      bt,
      'mm',
      'b_t = c_x + d_t',
      `${n(c.cx)} + ${n(dT, 0)}`,
    );
    t.valor(
      'Momento en la cara de la columna',
      Mu / 1e6,
      'kN·m',
      'M_u = \\frac{P_u}{B}\\frac{(B - c_y)^2}{8}',
      `\\frac{${n(Pu / 1e3)}}{${n(B / 1e3, 2)}}\\cdot\\frac{(${n(B / 1e3, 2)} - ${n(c.cy / 1e3, 2)})^2}{8}`,
      'NSR-10 C.15.4.2',
    );
    const dz = disenarFlexion(t, {
      Mu: Math.max(Mu, 1),
      g: { b: bt, h },
      d: dT,
      dp: recSup,
      fc: e.fc,
      fy: e.fy,
      positivo: true,
      asMin: {
        valor: rhoT * bt * h,
        formula: 'A_{s,min} = \\rho_t\\,b_t\\,h',
        sustitucion: `${n(rhoT, 4)}\\cdot${n(bt, 0)}\\cdot${n(h)}`,
        numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
      },
    });
    const Ab = barra(e.barraTrans).area;
    const nb = Math.max(2, Math.ceil(dz.As / Ab - 1e-9), Math.ceil(bt / sMax) + 1);
    t.valor(
      `Refuerzo transversal: ${nb} ${barra(e.barraTrans).id}`,
      nb * Ab,
      'mm²',
      'n A_b',
      `s = ${n(bt / nb, 0)}\\ \\text{mm}`,
    );
    const Vu = (Pu / B) * Math.max(0, vol - dT);
    const phiVcT = PHI.cortante * VC_COEF * rf * bt * dT;
    t.verificar(
      `Columna ${k + 1}: cortante transversal a d de la cara`,
      Vu / 1e3,
      '<=',
      phiVcT / 1e3,
      'kN',
      'NSR-10 C.11.11.1.1',
    );
    const ldT = longitudDesarrollo({
      numero: e.barraTrans,
      fc: e.fc,
      fy: e.fy,
      superior: false,
      cb: Math.min(e.recubrimiento + dbT / 2, bt / nb / 2),
    });
    const ldhT = longitudGancho({ numero: e.barraTrans, fc: e.fc, fy: e.fy });
    const disp = vol - e.recubrimiento;
    t.verificar(
      `Columna ${k + 1}: anclaje transversal desde la cara ≥ ${ldT <= disp ? 'ℓd' : 'ℓdh (gancho a 90°)'}`,
      disp,
      '>=',
      ldT <= disp ? ldT : ldhT,
      'mm',
      'NSR-10 C.15.6',
    );
    // Aplastamiento
    const A1 = c.cx * c.cy;
    // A2: mayor área semejante y concéntrica dentro del apoyo con pendiente 1:2 (C.10.14.1)
    const rx = Math.min((2 * Math.min(xc, Lz - xc)) / c.cx, (c.cx + 4 * h) / c.cx);
    const ry = Math.min(B / c.cy, (c.cy + 4 * h) / c.cy);
    const fac = Math.max(1, Math.min(APLASTAMIENTO.maxFactor, rx, ry));
    const phiPn = PHI.aplastamiento * APLASTAMIENTO.coef * e.fc * A1 * fac;
    t.verificar(
      `Columna ${k + 1}: Pu ≤ φPn de aplastamiento en la zapata`,
      Pu / 1e3,
      '<=',
      phiPn / 1e3,
      'kN',
      'NSR-10 C.15.8.1.1 y C.10.14.1',
    );
    return { x0, x1: x1f, Mu, As: dz.As, nBarras: nb, Vu, phiVc: phiVcT };
  });

  // Repartición transversal fuera de las franjas
  t.seccion('Refuerzo transversal de repartición', 'NSR-10 C.7.12.2.1');
  const largoFuera = Lz - franjas.reduce((s, f) => s + (f.x1 - f.x0), 0);
  const AsRep = rhoT * h; // mm²/mm
  const sRep = Math.min(sMax, barra(e.barraTrans).area / AsRep);
  const nRep = Math.max(0, Math.ceil(largoFuera / sRep));
  t.valor(
    'Separación del refuerzo transversal fuera de las franjas',
    sRep,
    'mm',
    's = \\min\\left(\\frac{A_b}{\\rho_t h},\\ 3h,\\ 450\\right)',
    `\\frac{${n(barra(e.barraTrans).area)}}{${n(rhoT, 4)}\\cdot${n(h)}}`,
    'NSR-10 C.7.12.2.1 y C.10.5.4',
  );

  // Cantidades
  const gL = anclajeInf === 'recto' ? 0 : 2 * GANCHOS.g90.extension * dbL;
  const despiece: ItemAcero[] = [
    {
      numero: e.barraLong,
      cantidad: inf.nb,
      longitud: Lz - 2 * e.recubrimiento + gL,
      descripcion: 'Longitudinal inferior',
    },
    {
      numero: e.barraLong,
      cantidad: sup.nb,
      longitud: Lz - 2 * recSup,
      descripcion: 'Longitudinal superior',
    },
    {
      numero: e.barraTrans,
      cantidad: franjas.reduce((s, f) => s + f.nBarras, 0),
      longitud: B - 2 * e.recubrimiento,
      descripcion: 'Transversal bajo columnas',
    },
    {
      numero: e.barraTrans,
      cantidad: nRep,
      longitud: B - 2 * e.recubrimiento,
      descripcion: 'Transversal de repartición',
    },
  ];
  const cant = cantidades(despiece, Lz * B * h, 2 * (Lz + B) * h);
  t.nota('Las cantidades no incluyen los pasadores (dowels) de las columnas ni desperdicios.');

  return t.resultado({
    Lz,
    B,
    x1,
    x2,
    qmaxServicio: qmaxS,
    qminServicio: qminS,
    estaciones,
    combinaciones: combos.map((c) => c.nombre),
    MuPos,
    MuNeg,
    xMuNeg: negs.x,
    VuMax,
    phiVc,
    d,
    dT,
    AsInf: dzI.As,
    AsSup: dzS.As,
    nInf: inf.nb,
    nSup: sup.nb,
    punzonamiento: punz,
    franjas,
    nReparticion: nRep,
    cantidades: cant,
    despiece,
  });
}
