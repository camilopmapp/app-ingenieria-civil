/**
 * Análisis elástico de elementos continuos en una dirección (vigas y franjas de losa) con el método de
 * rigidez: casos D y L por tramo, patrones de carga viva de C.8.11.2 y envolventes de 1.4D y 1.2D + 1.6L.
 * Unidades internas: N, mm.
 */
import {
  analizarPortico,
  fuerzasInternas,
  type ModeloPortico,
  type ResultadoPortico,
} from '../analisis/portico2d';

export type TipoApoyoContinuo = 'articulado' | 'empotrado' | 'libre';

export interface TramoContinuo {
  L: number;
  wD: number; // N/mm, hacia abajo positivo (incluye peso propio)
  wL: number;
}

export interface ModeloContinuo {
  tramos: TramoContinuo[];
  apoyos: TipoApoyoContinuo[];
  anchoApoyos: number[];
  E: number;
  I: number[];
  A: number;
  patronVivo: boolean;
}

export interface EstacionContinua {
  tramo: number;
  x: number;
  xg: number;
  MuMax: number;
  MuMin: number;
  VuMax: number;
  VuMin: number;
  MD: number;
  /** Momento vivo positivo de servicio con el patrón más desfavorable. */
  ML: number;
  /** Momento vivo negativo de servicio con el patrón más desfavorable (≤ 0). */
  MLneg: number;
}

export const COMBINACIONES_DL = [
  { id: 'C.9-1', d: 1.4, l: 0 },
  { id: 'C.9-2', d: 1.2, l: 1.6 },
];

export function modeloPortico(m: ModeloContinuo, I: number[], carga: (k: number) => number): ModeloPortico {
  const xs = [0];
  m.tramos.forEach((t) => xs.push(xs[xs.length - 1] + t.L));
  const mp: ModeloPortico = {
    nodos: xs.map((x) => ({ x, y: 0 })),
    elementos: m.tramos.map((_, k) => ({ i: k, j: k + 1, E: m.E, A: m.A, I: I[k] })),
    apoyos: m.apoyos
      .map((a, k) => ({ a, k }))
      .filter(({ a }) => a !== 'libre')
      .map(({ a, k }) => ({ nodo: k, ux: true, uy: true, rz: a === 'empotrado' })),
    cargasNodales: [],
    cargasElementos: [],
  };
  m.tramos.forEach((_, k) => {
    const w = carga(k);
    if (w !== 0) mp.cargasElementos.push({ tipo: 'distribuida', elem: k, dir: 'globalY', w1: -w, w2: -w });
  });
  return mp;
}

/** Patrones de carga viva de C.8.11.2: todos, adyacentes, alternos y aislados. */
export function patronesVivos(nt: number, activos: boolean): number[][] {
  const res: number[][] = [[...Array(nt).keys()]];
  if (!activos || nt === 1) return res;
  for (let k = 0; k + 1 < nt; k++) res.push([k, k + 1]);
  res.push([...Array(nt).keys()].filter((k) => k % 2 === 0));
  res.push([...Array(nt).keys()].filter((k) => k % 2 === 1));
  for (let k = 0; k < nt; k++) res.push([k]);
  return res;
}

export interface ResultadoContinuo {
  estaciones: EstacionContinua[];
  reaccionesMax: number[];
  patrones: number[][];
}

/** Envolventes mayoradas. `extra(k)` agrega abscisas de interés por tramo. */
export function envolvente(m: ModeloContinuo, extra: (k: number) => number[] = () => []): ResultadoContinuo {
  const nt = m.tramos.length;
  const casoD = modeloPortico(m, m.I, (k) => m.tramos[k].wD);
  const rD = analizarPortico(casoD);
  const casosL = m.tramos.map((_, j) => modeloPortico(m, m.I, (k) => (k === j ? m.tramos[k].wL : 0)));
  const rL = casosL.map((c) => analizarPortico(c));
  const pats = patronesVivos(nt, m.patronVivo);
  const estaciones: EstacionContinua[] = [];
  let xg0 = 0;
  for (let k = 0; k < nt; k++) {
    const L = m.tramos[k].L;
    const xs = new Set<number>();
    for (let q = 0; q <= 40; q++) xs.add((L * q) / 40);
    extra(k).forEach((x) => x > 0 && x < L && xs.add(x));
    for (const x of [...xs].sort((a, b) => a - b)) {
      const izq = x < L;
      const fD = fuerzasInternas(casoD, rD, k, x, izq);
      const fL = rL.map((r, j) => fuerzasInternas(casosL[j], r, k, x, izq));
      let MuMax = -Infinity;
      let MuMin = Infinity;
      let VuMax = -Infinity;
      let VuMin = Infinity;
      for (const c of COMBINACIONES_DL)
        for (const p of pats) {
          const M = c.d * fD.M + c.l * p.reduce((s, j) => s + fL[j].M, 0);
          const V = c.d * fD.V + c.l * p.reduce((s, j) => s + fL[j].V, 0);
          MuMax = Math.max(MuMax, M);
          MuMin = Math.min(MuMin, M);
          VuMax = Math.max(VuMax, V);
          VuMin = Math.min(VuMin, V);
        }
      estaciones.push({
        tramo: k,
        x,
        xg: xg0 + x,
        MuMax,
        MuMin,
        VuMax,
        VuMin,
        MD: fD.M,
        ML: m.patronVivo
          ? fL.reduce((a, f) => a + Math.max(0, f.M), 0)
          : Math.max(
              0,
              fL.reduce((a, f) => a + f.M, 0),
            ),
        MLneg: m.patronVivo
          ? fL.reduce((a, f) => a + Math.min(0, f.M), 0)
          : Math.min(
              0,
              fL.reduce((a, f) => a + f.M, 0),
            ),
      });
    }
    xg0 += L;
  }
  const reaccionesMax = m.apoyos.map((_, nodo) => {
    const RD = rD.reacciones.find((r) => r.nodo === nodo)?.R[1] ?? 0;
    const RLs = rL.map((r) => r.reacciones.find((x) => x.nodo === nodo)?.R[1] ?? 0);
    return Math.max(1.4 * RD, ...pats.map((p) => 1.2 * RD + 1.6 * p.reduce((s, j) => s + RLs[j], 0)));
  });
  return { estaciones, reaccionesMax, patrones: pats };
}

/** Análisis de servicio con inercias por tramo y factores de D y L. */
export function servicio(
  m: ModeloContinuo,
  I: number[],
  fD: number,
  fL: number,
  cargado: (k: number) => boolean = () => true,
): ResultadoPortico {
  return analizarPortico(
    modeloPortico(m, I, (k) => fD * m.tramos[k].wD + (cargado(k) ? fL : 0) * m.tramos[k].wL),
  );
}

/** Deflexión interpolada en x del tramo k. */
export function deflexionEn(r: ResultadoPortico, k: number, x: number): number {
  const d = r.elementos[k].diagrama;
  for (let q = 1; q < d.length; q++)
    if (d[q].x >= x) {
      const h = d[q].x - d[q - 1].x;
      return h > 0 ? d[q - 1].v + ((d[q].v - d[q - 1].v) * (x - d[q - 1].x)) / h : d[q].v;
    }
  return d[d.length - 1].v;
}

export function deflexionMaxima(r: ResultadoPortico, k: number): number {
  return Math.max(...r.elementos[k].diagrama.map((p) => Math.abs(p.v)));
}
