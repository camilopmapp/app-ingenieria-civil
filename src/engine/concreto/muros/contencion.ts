/**
 * Módulo 3.12 — Muros de contención en voladizo (concreto reforzado) y de gravedad (concreto simple).
 * Estabilidad (NSR-10 H.6.7 y Tabla H.6.9-1): deslizamiento sin empuje pasivo, volcamiento, excentricidad y presión
 * sobre el suelo. Empuje activo de Rankine (relleno horizontal o inclinado) sobre el respaldo virtual (plano vertical
 * por el extremo del talón) y, en sismo, Mononobe-Okabe con el coeficiente seudoestático K_ST (H.5.2.5).
 * Diseño estructural: pantalla y zapata por flexión (C.10, C.14.1.2) y cortante (C.11), con H mayorado por 1.6
 * (B.2.4.2.6); muro de gravedad con los esfuerzos del concreto simple (C.22.5).
 * Ejes: x horizontal desde el borde exterior de la puntera hacia el relleno, y vertical desde el fondo de la base.
 * Todo por metro de longitud de muro (b = 1000 mm). Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import { PHI, RECUBRIMIENTO, VC_COEF, cuantiaRetraccion } from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import {
  CONCRETO_SIMPLE,
  DESPLANTE_MIN_MURO,
  ESPESOR_DOS_CAPAS,
  FACTOR_EMPUJE,
  FS_MUROS,
  NUMERAL_SIN_PASIVO,
  NUMERAL_SISMO_MUROS,
  SEPARACION_MURO,
  cuantiaHorizontalMuro,
  cuantiaVerticalMuro,
} from '../../norma/nsr10/muros';
import { pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { longitudGancho } from '../desarrollo';
import { disenarFlexion } from '../flexion';

export type TipoMuro = 'voladizo' | 'gravedad';

export interface EntradaMuro {
  tipo: TipoMuro;
  /** Altura total: del fondo de la base a la corona (el relleno llega a la corona), mm */
  H: number;
  /** Voladizo: espesor de la pantalla en la corona y en la base, puntera, talón y espesor de la zapata */
  t1: number;
  t2: number;
  puntera: number;
  talon: number;
  hz: number;
  /** Gravedad: ancho de la corona, ancho de la base e inclinación horizontal de la cara exterior */
  corona: number;
  base: number;
  taludExterior: number;
  /** Profundidad del fondo de la base bajo el terreno frente al muro, mm */
  Df: number;
  /** Relleno: peso unitario (N/mm³), ángulo de fricción (°), inclinación de la superficie (°) */
  gammaRelleno: number;
  phiRelleno: number;
  beta: number;
  /** Sobrecarga uniforme sobre el relleno (N/mm², carga viva) */
  sobrecarga: number;
  /** Suelo de fundación: ángulo de fricción (°), cohesión (MPa) y presión admisible (MPa) */
  phiFundacion: number;
  cFundacion: number;
  qadm: number;
  /** Sismo: coeficiente seudoestático horizontal K_ST (0 = sin sismo) y presión admisible en sismo */
  kh: number;
  qadmSismo: number;
  /** Materiales y refuerzo */
  fc: number;
  fy: number;
  gammaMuro: number;
  barraPantalla: number;
  barraZapata: number;
  barraHorizontal: number;
  /** Longitud del muro para cantidades de obra, mm */
  largo: number;
}

const gRef = pesoUnitario(DENSIDADES['Concreto reforzado']);

export const muroPorDefecto: EntradaMuro = {
  tipo: 'voladizo',
  H: 4000,
  t1: 250,
  t2: 400,
  puntera: 1000,
  talon: 2300,
  hz: 500,
  corona: 500,
  base: 2600,
  taludExterior: 600,
  Df: 1200,
  gammaRelleno: 18e-6,
  phiRelleno: 32,
  beta: 0,
  sobrecarga: 10e-3,
  phiFundacion: 32,
  cFundacion: 0.01,
  qadm: 0.2,
  kh: 0,
  qadmSismo: 0.3,
  fc: 21,
  fy: 420,
  gammaMuro: gRef,
  barraPantalla: 5,
  barraZapata: 5,
  barraHorizontal: 4,
  largo: 10000,
};

/** Coeficiente activo de Rankine para relleno inclinado β (empuje paralelo a la superficie). */
export function kaRankine(phiGrados: number, betaGrados: number): number {
  const f = (phiGrados * Math.PI) / 180;
  const b = (betaGrados * Math.PI) / 180;
  const r = Math.sqrt(Math.cos(b) ** 2 - Math.cos(f) ** 2);
  return (Math.cos(b) * (Math.cos(b) - r)) / (Math.cos(b) + r);
}

/**
 * Coeficiente sísmico activo de Mononobe-Okabe (respaldo vertical, kv = 0), con fricción δ sobre el respaldo.
 * Con kh = 0 y δ = β coincide con Rankine.
 */
export function kaeMononobeOkabe(
  phiGrados: number,
  betaGrados: number,
  deltaGrados: number,
  kh: number,
): number {
  const r = Math.PI / 180;
  const f = phiGrados * r;
  const b = betaGrados * r;
  const d = deltaGrados * r;
  const th = Math.atan(kh);
  const raiz = (Math.sin(f + d) * Math.sin(f - th - b)) / (Math.cos(d + th) * Math.cos(b));
  return Math.cos(f - th) ** 2 / (Math.cos(th) * Math.cos(d + th) * (1 + Math.sqrt(Math.max(0, raiz))) ** 2);
}

type P = [number, number];
function areaCentroide(pol: P[]): { A: number; x: number; y: number } {
  let A = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pol.length; i++) {
    const [x1, y1] = pol[i];
    const [x2, y2] = pol[(i + 1) % pol.length];
    const c = x1 * y2 - x2 * y1;
    A += c;
    cx += (x1 + x2) * c;
    cy += (y1 + y2) * c;
  }
  A /= 2;
  return Math.abs(A) < 1e-9 ? { A: 0, x: 0, y: 0 } : { A: Math.abs(A), x: cx / (6 * A), y: cy / (6 * A) };
}

export interface Fuerza {
  nombre: string;
  V: number; // N/mm, + hacia abajo
  H: number; // N/mm, + hacia la puntera (volcante)
  x: number; // brazo de V respecto a la puntera
  y: number; // brazo de H respecto al fondo de la base
}

export interface Estabilidad {
  sismo: boolean;
  fuerzas: Fuerza[];
  V: number;
  Hs: number;
  MR: number;
  MO: number;
  FSdes: number;
  FSvol: number;
  e: number;
  qmax: number;
  qmin: number;
}

export interface ValoresMuro {
  B: number;
  Hv: number; // altura del respaldo virtual
  Ka: number;
  Kae: number;
  muro: P[];
  relleno: P[];
  estatico: Estabilidad;
  sismico?: Estabilidad;
  pantalla?: {
    Mu: number;
    Vu: number;
    phiVc: number;
    d: number;
    As: number;
    s: number;
    sVertExt: number;
    sHorExt: number;
    sHorInt: number;
    perfil: { y: number; Mu: number; As: number }[];
  };
  zapata?: {
    MuPuntera: number;
    MuTalon: number;
    VuPuntera: number;
    VuTalon: number;
    phiVcP: number;
    phiVcT: number;
    AsInf: number;
    AsSup: number;
    sInf: number;
    sSup: number;
    sLong: number;
  };
  gravedad?: { y: number; traccion: number; compresion: number; Vu: number; phiVn: number }[];
  cantidades: CantidadesObra;
}

export function validarMuro(e: EntradaMuro): void {
  const v = new Validador();
  v.rango(e.H, 'Altura total H', 1000, 12000, 'mm');
  v.rango(e.Df, 'Profundidad de desplante', 0, e.H, 'mm');
  v.rango(e.gammaRelleno, 'Peso unitario del relleno', 12e-6, 24e-6, 'N/mm³');
  v.rango(e.phiRelleno, 'Ángulo de fricción del relleno', 15, 45, '°');
  v.rango(e.beta, 'Inclinación del relleno', 0, 35, '°');
  v.condicion(e.beta < e.phiRelleno, 'La inclinación del relleno debe ser menor que su ángulo de fricción.');
  v.rango(e.sobrecarga, 'Sobrecarga', 0, 0.05, 'MPa');
  v.rango(e.phiFundacion, 'Ángulo de fricción de la fundación', 0, 45, '°');
  v.rango(e.cFundacion, 'Cohesión de la fundación', 0, 0.2, 'MPa');
  v.rango(e.qadm, 'Presión admisible', 0.02, 2, 'MPa').rango(
    e.qadmSismo,
    'Presión admisible en sismo',
    0.02,
    3,
    'MPa',
  );
  v.rango(e.kh, 'Coeficiente sísmico K_ST', 0, 0.6, '');
  v.condicion(
    e.kh === 0 || e.phiRelleno - e.beta - (Math.atan(e.kh) * 180) / Math.PI > 0,
    'Con ese coeficiente sísmico la cuña de Mononobe-Okabe no existe (φ − β − θ ≤ 0).',
  );
  v.rango(e.fc, "f'c", 14, 50, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.gammaMuro, 'Peso unitario del muro', 18e-6, 26e-6, 'N/mm³');
  v.rango(e.largo, 'Longitud del muro', 1000, 200000, 'mm');
  if (e.tipo === 'voladizo') {
    v.rango(e.hz, 'Espesor de la zapata', 200, 2000, 'mm');
    v.rango(e.t1, 'Espesor de la pantalla en la corona', 150, 1500, 'mm');
    v.rango(e.t2, 'Espesor de la pantalla en la base', e.t1, 2000, 'mm');
    v.rango(e.puntera, 'Puntera', 0, 6000, 'mm').rango(e.talon, 'Talón', 0, 8000, 'mm');
    v.condicion(e.H - e.hz >= 500, 'La pantalla debe tener al menos 500 mm de altura.');
  } else {
    v.rango(e.corona, 'Ancho de la corona', 200, 3000, 'mm');
    v.rango(e.base, 'Ancho de la base', e.corona, 10000, 'mm');
    v.rango(e.taludExterior, 'Talud de la cara exterior', 0, e.base - e.corona, 'mm');
  }
  v.lanzar();
}

function presiones(V: number, M: number, B: number): { e: number; qmax: number; qmin: number } {
  // M: momento neto respecto a la puntera
  const xr = M / V;
  const e = B / 2 - xr;
  if (Math.abs(e) <= B / 6)
    return { e, qmax: (V / B) * (1 + (6 * Math.abs(e)) / B), qmin: (V / B) * (1 - (6 * Math.abs(e)) / B) };
  const a = 3 * Math.min(xr, B - xr);
  return { e, qmax: a > 0 ? (2 * V) / a : Infinity, qmin: 0 };
}

export function calcularMuro(e: EntradaMuro): Resultado<ValoresMuro> {
  validarMuro(e);
  const t = new Traza();
  const r = Math.PI / 180;
  const vol = e.tipo === 'voladizo';
  const B = vol ? e.puntera + e.t2 + e.talon : e.base;
  // Polígonos del muro y del relleno sobre el talón (hasta el respaldo virtual x = B)
  let muro: P[];
  let xRespaldo: number; // x de la cara interior del muro en la corona
  let partes: { nombre: string; pol: P[] }[];
  if (vol) {
    const x0 = e.puntera;
    const xb = e.puntera + e.t2;
    partes = [
      {
        nombre: 'Zapata',
        pol: [
          [0, 0],
          [B, 0],
          [B, e.hz],
          [0, e.hz],
        ],
      },
      {
        nombre: 'Pantalla',
        pol: [
          [x0, e.hz],
          [xb, e.hz],
          [xb, e.H],
          [xb - e.t1, e.H],
        ],
      },
    ];
    muro = [
      [0, 0],
      [B, 0],
      [B, e.hz],
      [xb, e.hz],
      [xb, e.H],
      [xb - e.t1, e.H],
      [x0, e.hz],
      [0, e.hz],
    ];
    xRespaldo = xb;
  } else {
    const xc = e.taludExterior;
    partes = [
      {
        nombre: 'Cuerpo del muro',
        pol: [
          [0, 0],
          [B, 0],
          [xc + e.corona, e.H],
          [xc, e.H],
        ],
      },
    ];
    muro = partes[0].pol;
    xRespaldo = xc + e.corona;
  }
  const tb = Math.tan(e.beta * r);
  const Hv = e.H + (B - xRespaldo) * tb;
  const relleno: P[] = vol
    ? [
        [xRespaldo, e.hz],
        [B, e.hz],
        [B, Hv],
        [xRespaldo, e.H],
      ]
    : [
        [B, 0],
        [B, Hv],
        [xRespaldo, e.H],
      ];

  t.seccion('Geometría', 'NSR-10 H.6');
  t.valor(
    'Ancho de la base',
    B,
    'mm',
    vol ? 'B = b_p + t_2 + b_t' : 'B',
    vol ? `${n(e.puntera)} + ${n(e.t2)} + ${n(e.talon)}` : undefined,
  );
  t.valor(
    'Altura del respaldo virtual',
    Hv,
    'mm',
    "H' = H + (B - x_r)\\tan\\beta",
    `${n(e.H)} + ${n(B - xRespaldo)}\\tan ${n(e.beta)}°`,
  );
  t.verificar(
    'Desplante de la base bajo el terreno exterior',
    e.Df,
    '>=',
    DESPLANTE_MIN_MURO.valor,
    'mm',
    DESPLANTE_MIN_MURO.numeral,
  );

  // Empujes
  t.seccion('Empuje activo de Rankine sobre el respaldo virtual', 'NSR-10 H.6.4');
  const Ka = kaRankine(e.phiRelleno, e.beta);
  t.valor(
    'Coeficiente de empuje activo',
    Ka,
    '',
    'K_a = \\cos\\beta\\,\\frac{\\cos\\beta - \\sqrt{\\cos^2\\beta - \\cos^2\\phi}}{\\cos\\beta + \\sqrt{\\cos^2\\beta - \\cos^2\\phi}}',
    `\\phi = ${n(e.phiRelleno)}°,\\ \\beta = ${n(e.beta)}°`,
    'NSR-10 H.6.4',
  );
  const cb = Math.cos(e.beta * r);
  const sbt = Math.sin(e.beta * r);
  const Pa = 0.5 * Ka * e.gammaRelleno * Hv ** 2;
  const Pq = Ka * e.sobrecarga * Hv;
  t.valor(
    'Empuje del relleno',
    Pa,
    'kN/m',
    "P_a = \\tfrac12 K_a\\gamma H'^2",
    `\\tfrac12\\cdot${n(Ka, 4)}\\cdot${n(e.gammaRelleno * 1e6, 1)}\\cdot${n(Hv / 1e3, 3)}^2`,
    'NSR-10 H.6.4',
  );
  if (e.sobrecarga > 0)
    t.valor(
      'Empuje de la sobrecarga',
      Pq,
      'kN/m',
      "P_q = K_a q H'",
      `${n(Ka, 4)}\\cdot${n(e.sobrecarga * 1e3, 1)}\\cdot${n(Hv / 1e3, 3)}`,
      'NSR-10 H.6.6',
    );
  t.nota(
    "El empuje actúa paralelo a la superficie del relleno (ángulo β) sobre el respaldo virtual, a H'/3 (relleno) y H'/2 (sobrecarga).",
  );

  // Fuerzas verticales (peso propio y relleno)
  const fuerzas: Fuerza[] = [];
  for (const p of partes) {
    const g = areaCentroide(p.pol);
    fuerzas.push({ nombre: p.nombre, V: g.A * e.gammaMuro, H: 0, x: g.x, y: g.y });
  }
  const gr = areaCentroide(relleno);
  fuerzas.push({ nombre: 'Relleno sobre el talón', V: gr.A * e.gammaRelleno, H: 0, x: gr.x, y: gr.y });
  fuerzas.push({ nombre: 'Empuje del relleno', V: Pa * sbt, H: Pa * cb, x: B, y: Hv / 3 });
  if (Pq > 0) fuerzas.push({ nombre: 'Empuje de la sobrecarga', V: Pq * sbt, H: Pq * cb, x: B, y: Hv / 2 });
  const Wq = e.sobrecarga * (B - xRespaldo);

  const tanD = Math.tan(((2 / 3) * e.phiFundacion * Math.PI) / 180);
  const ca = (2 / 3) * e.cFundacion;
  const estabilidad = (
    fs: Fuerza[],
    sismo: boolean,
    lim: typeof FS_MUROS.estatico,
    qadm: number,
  ): Estabilidad => {
    const V = fs.reduce((s, f) => s + f.V, 0);
    const Hs = fs.reduce((s, f) => s + f.H, 0);
    const MR = fs.reduce((s, f) => s + f.V * f.x, 0);
    const MO = fs.reduce((s, f) => s + f.H * f.y, 0);
    const FSdes = (V * tanD + ca * B) / Hs;
    const FSvol = MR / MO;
    const pr = presiones(V, MR - MO, B);
    const tit = sismo ? ' (seudoestático)' : ' (estático)';
    t.valor(
      'Fuerza resistente al deslizamiento' + tit,
      V * tanD + ca * B,
      'kN/m',
      'R = \\Sigma V\\tan(\\tfrac23\\phi_f) + \\tfrac23 c_f B',
      `${n(V, 1)}\\tan(${n((2 / 3) * e.phiFundacion, 1)}°) + ${n(ca * 1e3, 1)}\\cdot${n(B / 1e3, 3)}`,
      NUMERAL_SIN_PASIVO,
    );
    t.verificar(
      'Factor de seguridad al deslizamiento' + tit,
      FSdes,
      '>=',
      lim.deslizamiento,
      '',
      FS_MUROS.numeral,
    );
    t.valor(
      'Momento resistente / momento volcante' + tit,
      FSvol,
      '',
      'FS_v = \\Sigma M_R/\\Sigma M_O',
      `${n(MR / 1e3, 2)}/${n(MO / 1e3, 2)}\\ \\text{(kN·m/m)}`,
      FS_MUROS.numeral,
    );
    t.verificar(
      'Factor de seguridad al volcamiento' + tit,
      FSvol,
      '>=',
      lim.volcamiento,
      '',
      FS_MUROS.numeral,
    );
    t.valor(
      'Excentricidad de la resultante' + tit,
      pr.e,
      'mm',
      'e = \\frac{B}{2} - \\frac{\\Sigma M_R - \\Sigma M_O}{\\Sigma V}',
      `\\frac{${n(B)}}{2} - \\frac{${n((MR - MO) / 1e3, 2)}\\ \\text{kN·m/m}}{${n(V, 1)}\\ \\text{kN/m}}`,
    );
    t.verificar('Excentricidad e/B' + tit, Math.abs(pr.e) / B, '<=', lim.excentricidad, '', FS_MUROS.numeral);
    t.valor(
      'Presión máxima sobre el suelo' + tit,
      pr.qmax * 1e3,
      'kPa',
      Math.abs(pr.e) <= B / 6
        ? 'q = \\frac{\\Sigma V}{B}\\left(1 \\pm \\frac{6e}{B}\\right)'
        : 'q_{max} = \\frac{2\\Sigma V}{3(B/2 - e)}',
      `\\Sigma V = ${n(V / 1, 1)}\\ \\text{kN/m}`,
    );
    t.verificar(
      'Presión máxima ≤ admisible' + tit,
      pr.qmax * 1e3,
      '<=',
      qadm * 1e3,
      'kPa',
      'NSR-10 H.6.7(c) y H.4',
    );
    return { sismo, fuerzas: fs, V, Hs, MR, MO, FSdes, FSvol, e: pr.e, qmax: pr.qmax, qmin: pr.qmin };
  };

  t.seccion('Estabilidad estática', FS_MUROS.numeral);
  t.nota(
    'No se incluye el empuje pasivo frente a la puntera ni el suelo sobre ella (H.6.7(b)); la sobrecarga sobre el talón no se cuenta como fuerza estabilizante.',
  );
  const estatico = estabilidad(fuerzas, false, FS_MUROS.estatico, e.qadm);
  // Presión con la sobrecarga sobre el talón (puede gobernar la presión máxima)
  if (Wq > 0) {
    const conQ = presiones(estatico.V + Wq, estatico.MR - estatico.MO + (Wq * (xRespaldo + B)) / 2, B);
    t.verificar(
      'Presión máxima con la sobrecarga sobre el talón',
      conQ.qmax * 1e3,
      '<=',
      e.qadm * 1e3,
      'kPa',
      'NSR-10 H.6.7(c) y H.4',
    );
    estatico.qmax = Math.max(estatico.qmax, conQ.qmax);
  }

  let sismico: Estabilidad | undefined;
  let Kae = Ka;
  if (e.kh > 0) {
    t.seccion('Estabilidad seudoestática (Mononobe-Okabe)', NUMERAL_SISMO_MUROS);
    Kae = kaeMononobeOkabe(e.phiRelleno, e.beta, e.beta, e.kh);
    const th = Math.atan(e.kh);
    t.valor(
      'Coeficiente sísmico activo',
      Kae,
      '',
      'K_{AE} = \\frac{\\cos^2(\\phi-\\theta)}{\\cos\\theta\\cos(\\delta+\\theta)\\left[1+\\sqrt{\\frac{\\sin(\\phi+\\delta)\\sin(\\phi-\\theta-\\beta)}{\\cos(\\delta+\\theta)\\cos\\beta}}\\right]^2}',
      `\\theta = \\arctan K_{ST} = ${n((th * 180) / Math.PI, 2)}°,\\ \\delta = \\beta`,
      NUMERAL_SISMO_MUROS,
    );
    const dP = 0.5 * (Kae - Ka) * e.gammaRelleno * Hv ** 2;
    t.valor(
      'Incremento dinámico del empuje',
      dP,
      'kN/m',
      "\\Delta P_{AE} = \\tfrac12(K_{AE}-K_a)\\gamma H'^2",
      undefined,
      NUMERAL_SISMO_MUROS,
    );
    t.nota(
      "El incremento dinámico se aplica a 0.6 H' (Seed y Whitman). La sobrecarga se mantiene; las fuerzas de inercia del muro y del relleno sobre el talón son K_ST·W.",
    );
    const fs: Fuerza[] = [
      ...fuerzas,
      { nombre: 'Incremento dinámico del empuje', V: dP * sbt, H: dP * cb, x: B, y: 0.6 * Hv },
      ...fuerzas
        .filter((f) => f.H === 0)
        .map((f) => ({ nombre: `Inercia: ${f.nombre}`, V: 0, H: e.kh * f.V, x: f.x, y: f.y })),
    ];
    sismico = estabilidad(fs, true, FS_MUROS.seudoestatico, e.qadmSismo);
  }

  const items: ItemAcero[] = [];
  let pantalla: ValoresMuro['pantalla'];
  let zapata: ValoresMuro['zapata'];
  let gravedad: ValoresMuro['gravedad'];
  const fH = FACTOR_EMPUJE.incrementa;
  const KaH = Ka * cb;

  if (vol) {
    const hp = e.H - e.hz;
    // ---- Pantalla ----
    t.seccion('Pantalla: flexión y cortante (b = 1 m)', 'NSR-10 C.14.1.2, C.10 y C.11');
    const dbP = barra(e.barraPantalla).db;
    const rec = e.barraPantalla <= 5 ? RECUBRIMIENTO.expuestoNo5yMenores : RECUBRIMIENTO.expuestoNo6aNo18;
    const espesor = (y: number) => e.t2 - ((e.t2 - e.t1) * y) / hp; // y desde la base de la pantalla
    const MuH = (z: number) =>
      1000 * fH * KaH * ((e.gammaRelleno * z ** 3) / 6 + (e.sobrecarga * z ** 2) / 2);
    const VuH = (z: number) => 1000 * fH * KaH * ((e.gammaRelleno * z ** 2) / 2 + e.sobrecarga * z);
    let MuE = 0;
    let VuE = 0;
    if (e.kh > 0) {
      const dK = (Kae - Ka) * cb;
      const dPp = 0.5 * dK * e.gammaRelleno * hp ** 2;
      const Wp = areaCentroide(partes[1].pol);
      MuE = 1000 * (dPp * 0.6 * hp + e.kh * Wp.A * e.gammaMuro * (Wp.y - e.hz));
      VuE = 1000 * (dPp + e.kh * Wp.A * e.gammaMuro);
    }
    const MuB = MuH(hp) + MuE;
    t.valor(
      'Momento mayorado en la base de la pantalla',
      MuB / 1e6,
      'kN·m/m',
      'M_u = 1.6K_a\\cos\\beta\\left(\\frac{\\gamma h_p^3}{6} + \\frac{q h_p^2}{2}\\right)' +
        (e.kh > 0 ? ' + 1.0E' : ''),
      `1.6\\cdot${n(KaH, 4)}\\left(\\frac{${n(e.gammaRelleno * 1e6, 1)}\\cdot${n(hp / 1e3, 3)}^3}{6} + \\frac{${n(e.sobrecarga * 1e3, 1)}\\cdot${n(hp / 1e3, 3)}^2}{2}\\right)`,
      FACTOR_EMPUJE.numeral,
    );
    if (e.kh > 0)
      t.nota(
        'En sismo se suma, con factor 1.0, el incremento dinámico sobre la pantalla (a 0.6 h_p) y la inercia de la pantalla (B.2.4-5 con H mayorado por 1.6).',
      );
    const d = e.t2 - rec - dbP / 2;
    const rhoT = cuantiaRetraccion(e.fy);
    const flex = disenarFlexion(t, {
      Mu: MuB,
      g: { b: 1000, h: e.t2 },
      d,
      dp: rec,
      fc: e.fc,
      fy: e.fy,
      positivo: true,
      asMin: {
        valor: rhoT * 1000 * e.t2,
        formula: 'A_{s,min} = \\rho_t\\,b\\,t_2',
        sustitucion: `${n(rhoT, 4)}\\cdot1000\\cdot${n(e.t2)}`,
        numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
      },
    });
    t.verificar('Pantalla sin refuerzo a compresión', flex.doble ? 1 : 0, '<=', 0, '', 'NSR-10 C.10.3.4');
    const sMaxP = Math.min(SEPARACION_MURO.factorH * e.t2, SEPARACION_MURO.maximo);
    const Ab = barra(e.barraPantalla).area;
    const s = Math.max(75, Math.min(sMaxP, Math.floor((Ab * 1000) / flex.As / 10) * 10));
    t.valor(
      `Refuerzo vertical interior (cara del relleno): ${barra(e.barraPantalla).id} c/${s} mm`,
      flex.As,
      'mm²/m',
      's \\le \\min(3t,\\ 450)',
      undefined,
      SEPARACION_MURO.numeral,
    );
    const VuB = VuH(hp - d) + VuE;
    const phiVc = PHI.cortante * VC_COEF * raizFc(e.fc) * 1000 * d;
    t.verificar(
      'Cortante a d de la base de la pantalla: Vu ≤ φVc',
      VuB / 1e3,
      '<=',
      phiVc / 1e3,
      'kN/m',
      'NSR-10 C.11.2.1.1',
    );
    // Perfil de acero requerido (para cortes de barras)
    const perfil: { y: number; Mu: number; As: number }[] = [];
    for (let i = 0; i <= 10; i++) {
      const y = (hp * i) / 10;
      const z = hp - y;
      const tt = espesor(y);
      const dd = tt - rec - dbP / 2;
      const Mu = MuH(z) + (MuB - MuH(hp)) * (z / hp) ** 2;
      const Rn = Mu / (PHI.traccion * 1000 * dd ** 2);
      const rho = ((0.85 * e.fc) / e.fy) * (1 - Math.sqrt(Math.max(0, 1 - (2 * Rn) / (0.85 * e.fc))));
      perfil.push({ y, Mu, As: Math.max(rho * 1000 * dd, rhoT * 1000 * tt) });
    }
    t.nota(
      'El perfil de acero requerido con la altura (gráfico) permite cortar la mitad de las barras donde el momento lo admita, prolongándolas d o 12db (C.12.10.3).',
    );
    // Refuerzo mínimo de muro (C.14.3)
    t.seccion('Refuerzo mínimo de la pantalla', 'NSR-10 C.14.1.2 y C.14.3');
    const tProm = (e.t1 + e.t2) / 2;
    const rhoH = cuantiaHorizontalMuro(e.barraHorizontal, e.fy);
    const rhoV = cuantiaVerticalMuro(e.barraPantalla, e.fy);
    const AsH = rhoH * 1000 * tProm;
    t.valor(
      'Refuerzo horizontal mínimo total',
      AsH,
      'mm²/m',
      'A_{sh} = \\rho_t\\,b\\,t_{prom}',
      `${n(rhoH, 4)}\\cdot1000\\cdot${n(tProm)}`,
      'NSR-10 C.14.3.3',
    );
    const dosCapas = e.t2 > ESPESOR_DOS_CAPAS.valor;
    const AbH = barra(e.barraHorizontal).area;
    const sMaxH = Math.min(SEPARACION_MURO.factorH * e.t1, SEPARACION_MURO.maximo);
    const fExt = dosCapas ? ESPESOR_DOS_CAPAS.exterior.max : 1;
    const sHorExt = Math.max(75, Math.min(sMaxH, Math.floor((AbH * 1000) / (fExt * AsH) / 10) * 10));
    const sHorInt = dosCapas
      ? Math.max(75, Math.min(sMaxH, Math.floor((AbH * 1000) / ((1 - fExt) * AsH) / 10) * 10))
      : 0;
    t.valor(
      dosCapas
        ? `Horizontal: cara exterior ${barra(e.barraHorizontal).id} c/${sHorExt} mm (2/3), cara interior c/${sHorInt} mm (1/3)`
        : `Horizontal: una capa ${barra(e.barraHorizontal).id} c/${sHorExt} mm`,
      AsH,
      'mm²/m',
      dosCapas ? '\\tfrac23 A_{sh}\\ \\text{exterior},\\ \\tfrac13 A_{sh}\\ \\text{interior}' : 'A_{sh}',
      undefined,
      ESPESOR_DOS_CAPAS.numeral,
    );
    const AsVext = dosCapas ? (rhoV * 1000 * tProm) / 2 : 0;
    const sVertExt = dosCapas
      ? Math.max(75, Math.min(sMaxH, Math.floor((AbH * 1000) / AsVext / 10) * 10))
      : 0;
    if (dosCapas)
      t.valor(
        `Vertical exterior (cara expuesta): ${barra(e.barraHorizontal).id} c/${sVertExt} mm`,
        AsVext,
        'mm²/m',
        'A_{sv,ext} = \\tfrac12\\rho_v\\,b\\,t_{prom}',
        `\\tfrac12\\cdot${n(rhoV, 4)}\\cdot1000\\cdot${n(tProm)}`,
        'NSR-10 C.14.3.2 y C.14.3.4',
      );
    t.verificar(
      'Refuerzo vertical interior ≥ mínimo de muro',
      flex.As,
      '>=',
      rhoV * 1000 * tProm * (dosCapas ? 0.5 : 1),
      'mm²/m',
      'NSR-10 C.14.3.2',
    );
    // Anclaje en la zapata
    const ldh = longitudGancho({ numero: e.barraPantalla, fc: e.fc, fy: e.fy }, t);
    t.verificar(
      'Anclaje con gancho de las barras de la pantalla en la zapata',
      ldh,
      '<=',
      e.hz - RECUBRIMIENTO.contraSuelo - 2 * barra(e.barraZapata).db,
      'mm',
      'NSR-10 C.12.5 y C.15.8',
    );
    pantalla = { Mu: MuB, Vu: VuB, phiVc, d, As: flex.As, s, sVertExt, sHorExt, sHorInt, perfil };

    // ---- Zapata ----
    t.seccion('Zapata: presiones mayoradas, flexión y cortante', 'NSR-10 B.2.4.2.6, C.15 y C.11');
    const xb = e.puntera + e.t2;
    // Casos: (I) 1.2D + 1.6H + 1.6L ; (II) 0.9D + 1.6H
    const casos = [
      { nombre: '1.2D + 1.6H + 1.6L', fD: 1.2, fL: 1.6 },
      { nombre: '0.9D + 1.6H', fD: 0.9, fL: 0 },
    ];
    let MuP = 0;
    let MuT = 0;
    let VuP = 0;
    let VuT = 0;
    const dbZ = barra(e.barraZapata).db;
    const dInf = e.hz - RECUBRIMIENTO.contraSuelo - dbZ / 2;
    const dSup = e.hz - RECUBRIMIENTO.expuestoNo5yMenores - dbZ / 2;
    const gz = e.gammaMuro * e.hz;
    for (const c of casos) {
      const V =
        fuerzas.reduce((s2, f) => s2 + c.fD * (f.H === 0 ? f.V : 0) + fH * (f.H !== 0 ? f.V : 0), 0) +
        c.fL * Wq;
      const M =
        fuerzas.reduce((s2, f) => s2 + (f.H === 0 ? c.fD * f.V * f.x : fH * (f.V * f.x - f.H * f.y)), 0) +
        c.fL * Wq * ((xRespaldo + B) / 2);
      const pr = presiones(V, M, B);
      // distribución lineal (o triangular) de q(x)
      const xr = M / V;
      const qx = (x: number) => {
        if (Math.abs(pr.e) <= B / 6) {
          const q0 = (V / B) * (1 + (6 * pr.e) / B); // en la puntera
          const q1 = (V / B) * (1 - (6 * pr.e) / B);
          return q0 + ((q1 - q0) * x) / B;
        }
        const a = 3 * Math.min(xr, B - xr);
        const desdePuntera = xr < B / 2;
        const u = desdePuntera ? x : B - x;
        return u <= a ? pr.qmax * (1 - u / a) : 0;
      };
      const N = 200;
      // Puntera: momento en la cara de la pantalla
      let mP = 0;
      let vP = 0;
      for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) * e.puntera) / N;
        const dx = e.puntera / N;
        const w = qx(x) - c.fD * gz;
        mP += w * dx * (e.puntera - x);
        if (x < e.puntera - dInf) vP += w * dx;
      }
      // Talón: momento en la cara posterior de la pantalla (tracción arriba)
      let mT = 0;
      let vT = 0;
      for (let i = 0; i < N; i++) {
        const x = xb + ((i + 0.5) * e.talon) / N;
        const dx = e.talon / N;
        const ySup = e.H + (x - xb) * tb; // superficie del relleno
        const abajo = c.fD * (gz + e.gammaRelleno * (ySup - e.hz)) + c.fL * e.sobrecarga;
        const w = abajo - qx(x);
        mT += w * dx * (x - xb);
        vT += w * dx;
      }
      // Componente vertical del empuje en el extremo del talón (mayorada 1.6)
      const PvH = fH * (Pa + Pq) * sbt;
      mT += PvH * e.talon;
      vT += PvH;
      MuP = Math.max(MuP, 1000 * mP);
      MuT = Math.max(MuT, 1000 * mT);
      VuP = Math.max(VuP, 1000 * vP);
      VuT = Math.max(VuT, 1000 * vT);
      t.valor(
        `Caso ${c.nombre}: momentos en la puntera / el talón`,
        mP / 1e3,
        'kN·m/m',
        'M_u = \\int (q_u - w_u)\\,x\\,dx',
        `M_{talón} = ${n(mT / 1e3, 2)}\\ \\text{kN·m/m};\\ q_{max} = ${n(pr.qmax * 1e3, 1)}\\ \\text{kPa}`,
        FACTOR_EMPUJE.numeral,
      );
    }
    t.nota(
      'La sobrecarga se incluye sobre el talón en el caso con carga viva; el peso del relleno es carga muerta D.',
    );
    const rhoTz = cuantiaRetraccion(e.fy);
    const asMinZ = (d0: number) => ({
      valor: rhoTz * 1000 * e.hz,
      formula: 'A_{s,min} = \\rho_t\\,b\\,h_z',
      sustitucion: `${n(rhoTz, 4)}\\cdot1000\\cdot${n(e.hz)}`,
      numeral: 'NSR-10 C.10.5.4',
      d0,
    });
    const fP = disenarFlexion(t, {
      Mu: Math.max(MuP, 1),
      g: { b: 1000, h: e.hz },
      d: dInf,
      dp: 50,
      fc: e.fc,
      fy: e.fy,
      positivo: true,
      asMin: asMinZ(dInf),
    });
    const fT = disenarFlexion(t, {
      Mu: Math.max(MuT, 1),
      g: { b: 1000, h: e.hz },
      d: dSup,
      dp: 75,
      fc: e.fc,
      fy: e.fy,
      positivo: false,
      asMin: asMinZ(dSup),
    });
    const sMaxZ = Math.min(SEPARACION_MURO.factorH * e.hz, SEPARACION_MURO.maximo);
    const AbZ = barra(e.barraZapata).area;
    const sInf = Math.max(75, Math.min(sMaxZ, Math.floor((AbZ * 1000) / fP.As / 10) * 10));
    const sSup = Math.max(75, Math.min(sMaxZ, Math.floor((AbZ * 1000) / fT.As / 10) * 10));
    t.valor(
      `Refuerzo inferior (puntera): ${barra(e.barraZapata).id} c/${sInf} mm`,
      fP.As,
      'mm²/m',
      'A_s',
      undefined,
      'NSR-10 C.10',
    );
    t.valor(
      `Refuerzo superior (talón): ${barra(e.barraZapata).id} c/${sSup} mm`,
      fT.As,
      'mm²/m',
      'A_s',
      undefined,
      'NSR-10 C.10',
    );
    const phiVcP = PHI.cortante * VC_COEF * raizFc(e.fc) * 1000 * dInf;
    const phiVcT = PHI.cortante * VC_COEF * raizFc(e.fc) * 1000 * dSup;
    t.verificar(
      'Cortante en la puntera (a d de la cara): Vu ≤ φVc',
      VuP / 1e3,
      '<=',
      phiVcP / 1e3,
      'kN/m',
      'NSR-10 C.11.2.1.1',
    );
    t.verificar(
      'Cortante en el talón (en la cara, la reacción no comprime): Vu ≤ φVc',
      VuT / 1e3,
      '<=',
      phiVcT / 1e3,
      'kN/m',
      'NSR-10 C.11.1.3',
    );
    const AsLong = rhoTz * 1000 * e.hz;
    const sLong = Math.max(75, Math.min(sMaxZ, Math.floor((AbZ * 1000) / (AsLong / 2) / 10) * 10));
    t.valor(
      `Refuerzo longitudinal de la zapata (cada cara): ${barra(e.barraZapata).id} c/${sLong} mm`,
      AsLong,
      'mm²/m',
      'A_s = \\rho_t\\,b\\,h_z\\ (\\text{repartido en dos caras})',
      undefined,
      'NSR-10 C.7.12.2.1',
    );
    zapata = {
      MuPuntera: MuP,
      MuTalon: MuT,
      VuPuntera: VuP,
      VuTalon: VuT,
      phiVcP,
      phiVcT,
      AsInf: fP.As,
      AsSup: fT.As,
      sInf,
      sSup,
      sLong,
    };

    // Cantidades
    const L = e.largo;
    const nVert = Math.ceil(L / s) + 1;
    const hBarraP = hp + e.hz - RECUBRIMIENTO.contraSuelo + 12 * dbP;
    items.push({
      numero: e.barraPantalla,
      cantidad: nVert,
      longitud: hBarraP,
      descripcion: `Pantalla vertical interior c/${s} (con gancho)`,
    });
    const nH = Math.ceil(hp / sHorExt) + 1;
    items.push({
      numero: e.barraHorizontal,
      cantidad: nH,
      longitud: L,
      descripcion: `Pantalla horizontal exterior c/${sHorExt}`,
    });
    if (dosCapas) {
      items.push({
        numero: e.barraHorizontal,
        cantidad: Math.ceil(hp / sHorInt) + 1,
        longitud: L,
        descripcion: `Pantalla horizontal interior c/${sHorInt}`,
      });
      items.push({
        numero: e.barraHorizontal,
        cantidad: Math.ceil(L / sVertExt) + 1,
        longitud: hp,
        descripcion: `Pantalla vertical exterior c/${sVertExt}`,
      });
    }
    const largoZ = B - 2 * RECUBRIMIENTO.contraSuelo;
    items.push({
      numero: e.barraZapata,
      cantidad: Math.ceil(L / sInf) + 1,
      longitud: largoZ,
      descripcion: `Zapata inferior c/${sInf}`,
    });
    items.push({
      numero: e.barraZapata,
      cantidad: Math.ceil(L / sSup) + 1,
      longitud: largoZ,
      descripcion: `Zapata superior c/${sSup}`,
    });
    items.push({
      numero: e.barraZapata,
      cantidad: 2 * (Math.ceil(largoZ / sLong) + 1),
      longitud: L,
      descripcion: `Zapata longitudinal c/${sLong} (2 caras)`,
    });
  } else {
    // ---- Gravedad: esfuerzos en secciones horizontales del cuerpo (concreto simple) ----
    t.seccion('Cuerpo de concreto simple: secciones horizontales', CONCRETO_SIMPLE.numeral);
    t.nota(
      'Cargas: 0.9D (peso propio, el más desfavorable para la tracción) y 1.6H. Se desprecia el peso del relleno sobre la cara interior inclinada (conservador).',
    );
    gravedad = [];
    const xc = e.taludExterior;
    const ft = CONCRETO_SIMPLE.phi * CONCRETO_SIMPLE.traccion * raizFc(e.fc);
    const fcmp = CONCRETO_SIMPLE.phi * CONCRETO_SIMPLE.compresion * e.fc;
    for (let i = 0; i < 10; i++) {
      const y = (e.H * i) / 10;
      const z = e.H - y;
      const xf = xc * (y / e.H);
      const xbk = B + (xc + e.corona - B) * (y / e.H);
      const h = xbk - xf;
      const sup = areaCentroide([
        [xf, y],
        [xbk, y],
        [xc + e.corona, e.H],
        [xc, e.H],
      ]);
      const Pu = 0.9 * sup.A * e.gammaMuro;
      const Hu = fH * KaH * ((e.gammaRelleno * z ** 2) / 2 + e.sobrecarga * z);
      const Mo = fH * KaH * ((e.gammaRelleno * z ** 3) / 6 + (e.sobrecarga * z ** 2) / 2);
      const xs = (xf + xbk) / 2;
      const M = Mo - Pu * (sup.x - xs); // + tracción en la cara interior
      const S = (1000 * h ** 2) / 6;
      const sigT = (Math.abs(M) * 1000) / S - (Pu * 1000) / (1000 * h);
      const sigC = (Math.abs(M) * 1000) / S + (Pu * 1000) / (1000 * h);
      const phiVn = CONCRETO_SIMPLE.phi * CONCRETO_SIMPLE.cortante * raizFc(e.fc) * 1000 * h;
      gravedad.push({ y, traccion: sigT, compresion: sigC, Vu: 1000 * Hu, phiVn });
    }
    const peor = gravedad.reduce((a, b) => (b.traccion / ft > a.traccion / ft ? b : a));
    t.valor(
      `Esfuerzo de tracción por flexión máximo (sección a y = ${n(peor.y)} mm)`,
      peor.traccion,
      'MPa',
      '\\frac{M_u}{S_m} - \\frac{P_u}{A_g}',
      undefined,
      'NSR-10 C.22-7',
    );
    t.verificar(
      "Tracción por flexión ≤ φ0.42√f'c",
      Math.max(...gravedad.map((g) => g.traccion)),
      '<=',
      ft,
      'MPa',
      'NSR-10 C.22-7 y C.9.3.5',
    );
    t.verificar(
      "Compresión por flexión ≤ φ0.85f'c",
      Math.max(...gravedad.map((g) => g.compresion)),
      '<=',
      fcmp,
      'MPa',
      'NSR-10 C.22-3 y C.9.3.5',
    );
    const vPeor = gravedad.reduce((a, b) => (b.Vu / b.phiVn > a.Vu / a.phiVn ? b : a));
    t.verificar(
      "Cortante Vu ≤ φ0.11√f'c b h (sección más exigida)",
      vPeor.Vu / 1e3,
      '<=',
      vPeor.phiVn / 1e3,
      'kN/m',
      'NSR-10 C.22-9 y C.9.3.5',
    );
  }

  // Concreto y formaleta
  const Am = areaCentroide(muro).A;
  const volumen = Am * e.largo;
  const formaleta = vol
    ? (2 * (e.H - e.hz) + 2 * e.hz) * e.largo
    : (Math.hypot(e.taludExterior, e.H) + Math.hypot(B - e.taludExterior - e.corona, e.H)) * e.largo;
  const cant = cantidades(items, volumen, formaleta);

  return t.resultado({
    B,
    Hv,
    Ka,
    Kae,
    muro,
    relleno,
    estatico,
    sismico,
    pantalla,
    zapata,
    gravedad,
    cantidades: cant,
  });
}
