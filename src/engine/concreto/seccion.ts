/**
 * Resistencia de secciones de concreto reforzado por compatibilidad de deformaciones con el bloque
 * rectangular equivalente (NSR-10 C.10.2). Unidades: N, mm, MPa.
 */
import { ALFA_BLOQUE, BETA1, EPS_COMPRESION_G420, EPS_CU, EPS_TRACCION, PHI } from '../norma/nsr10/concreto';
import { ES_REFUERZO } from '../norma/nsr10/materiales';

/** Franja horizontal de concreto: desde y0 hasta y1 (medidos desde la fibra extrema a compresión), ancho b. */
export interface Franja {
  y0: number;
  y1: number;
  b: number;
}
/** Capa de acero a profundidad y (desde la fibra a compresión) con área As. */
export interface Capa {
  y: number;
  As: number;
}

/** C.10.2.7.3 */
export function beta1(fc: number): number {
  if (fc <= BETA1.fcLimite) return BETA1.valorBase;
  return Math.max(BETA1.minimo, BETA1.valorBase - (BETA1.decremento * (fc - BETA1.fcLimite)) / BETA1.cada);
}

/** Límite de deformación controlada por compresión (C.10.3.3): fy/Es, o 0.002 para Grado 420. */
export const epsCompresion = (fy: number, Es = ES_REFUERZO): number =>
  Math.abs(fy - 420) < 1e-9 ? EPS_COMPRESION_G420 : fy / Es;

/** C.9.3.2: φ según εt, con transición lineal entre el límite de compresión y 0.005. */
export function phiFlexion(epsT: number, fy: number, espiral = false, Es = ES_REFUERZO): number {
  const phiC = espiral ? PHI.compresionEspiral : PHI.compresionOtros;
  const ey = epsCompresion(fy, Es);
  if (epsT >= EPS_TRACCION) return PHI.traccion;
  if (epsT <= ey) return phiC;
  return phiC + ((PHI.traccion - phiC) * (epsT - ey)) / (EPS_TRACCION - ey);
}

export const rectangulo = (b: number, h: number): Franja[] => [{ y0: 0, y1: h, b }];
/** Sección T con ala a compresión (bf, hf) y alma bw de altura total h. */
export const seccionT = (bf: number, hf: number, bw: number, h: number): Franja[] => [
  { y0: 0, y1: hf, b: bf },
  { y0: hf, y1: h, b: bw },
];

export function areaFranjas(f: Franja[]): number {
  return f.reduce((s, x) => s + x.b * (x.y1 - x.y0), 0);
}
export function centroideFranjas(f: Franja[]): number {
  return f.reduce((s, x) => s + x.b * (x.y1 - x.y0) * ((x.y0 + x.y1) / 2), 0) / areaFranjas(f);
}
export function alturaFranjas(f: Franja[]): number {
  return Math.max(...f.map((x) => x.y1));
}

/** Área y centroide de la zona comprimida de profundidad a. */
function bloque(f: Franja[], a: number): { A: number; y: number } {
  let A = 0;
  let M = 0;
  for (const x of f) {
    const t = Math.min(x.y1, a) - x.y0;
    if (t <= 0) continue;
    A += x.b * t;
    M += x.b * t * (x.y0 + t / 2);
  }
  return { A, y: A > 0 ? M / A : 0 };
}

/** Ancho de la sección a la profundidad y. */
function anchoEn(f: Franja[], y: number): number {
  return f.filter((x) => y >= x.y0 && y <= x.y1).reduce((m, x) => Math.max(m, x.b), 0);
}

export interface EstadoSeccion {
  c: number;
  a: number;
  /** Fuerza axial resistente nominal (compresión positiva), N. */
  P: number;
  /** Momento nominal respecto a yRef (positivo comprime la fibra superior), N·mm. */
  M: number;
  epsT: number;
  dt: number;
  Cc: number;
  esfuerzos: number[];
}

/**
 * Fuerzas internas para una profundidad del eje neutro c (C.10.2): ε en la fibra extrema = 0.003,
 * acero elastoplástico (C.10.2.4), bloque 0.85 f'c en a = β1 c (C.10.2.7), sin tracción del concreto (C.10.2.5).
 * El acero dentro del bloque comprimido descuenta el concreto desplazado.
 */
export function estado(
  f: Franja[],
  capas: Capa[],
  fc: number,
  fy: number,
  c: number,
  yRef: number,
  Es = ES_REFUERZO,
): EstadoSeccion {
  const h = alturaFranjas(f);
  const a = Math.min(beta1(fc) * c, h);
  const bl = bloque(f, a);
  const Cc = ALFA_BLOQUE * fc * bl.A;
  let P = Cc;
  let M = Cc * (yRef - bl.y);
  const esfuerzos: number[] = [];
  for (const s of capas) {
    const eps = (EPS_CU * (c - s.y)) / c;
    let fs = Math.max(-fy, Math.min(fy, Es * eps));
    if (s.y < a && fs > 0 && anchoEn(f, s.y) > 0) fs -= ALFA_BLOQUE * fc;
    esfuerzos.push(fs);
    P += fs * s.As;
    M += fs * s.As * (yRef - s.y);
  }
  const dt = capas.length ? Math.max(...capas.map((s) => s.y)) : h;
  const epsT = (EPS_CU * (dt - c)) / c;
  return { c, a, P, M, epsT, dt, Cc, esfuerzos };
}

/** Busca c tal que la fuerza axial resistente sea igual a Pobjetivo (flexión pura: 0). Bisección. */
export function ejeNeutroPara(
  f: Franja[],
  capas: Capa[],
  fc: number,
  fy: number,
  Pobjetivo = 0,
  Es = ES_REFUERZO,
): EstadoSeccion {
  const h = alturaFranjas(f);
  let lo = 1e-6 * h;
  let hi = 50 * h;
  const yRef = centroideFranjas(f);
  const g = (c: number) => estado(f, capas, fc, fy, c, yRef, Es).P - Pobjetivo;
  if (g(lo) > 0) return estado(f, capas, fc, fy, lo, yRef, Es);
  if (g(hi) < 0) throw new Error('No existe eje neutro para la carga axial dada.');
  for (let k = 0; k < 200; k++) {
    const m = (lo + hi) / 2;
    if (g(m) > 0) hi = m;
    else lo = m;
    if (hi - lo < 1e-9 * h) break;
  }
  return estado(f, capas, fc, fy, (lo + hi) / 2, yRef, Es);
}
