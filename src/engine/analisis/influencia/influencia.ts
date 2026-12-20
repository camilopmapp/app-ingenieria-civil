/**
 * Módulo 2.7 — Líneas de influencia de vigas continuas (isostáticas o hiperestáticas) y efecto máximo de trenes
 * de cargas y de carga distribuida de carril. La línea se obtiene moviendo una carga unitaria hacia abajo y
 * resolviendo cada posición por el método de rigidez (portico2d); en vigas hiperestáticas equivale al principio de
 * Müller-Breslau. Referencias: Hibbeler, "Análisis estructural", caps. 6 y 10; Kassimali, cap. 8 y 9.
 * Convenciones: reacción positiva hacia arriba; momento positivo si tracciona abajo; cortante positivo si la cara
 * izquierda de la sección sube (V = R_A para carga a la derecha en una viga simple). Unidades: N, mm.
 */
import { analizarPortico, fuerzasInternas, type ModeloPortico } from '../portico2d';
import { Traza, n, type Resultado } from '../../traza';
import { ErrorEntrada, Validador } from '../../validacion';

export type ApoyoViga = 'articulado' | 'empotrado' | 'libre';
export type Efecto = { tipo: 'reaccion'; apoyo: number } | { tipo: 'cortante' | 'momento'; x: number };

export interface TrenCargas {
  nombre: string;
  cargas: number[];
  separaciones: number[];
  variable?: { indice: number; min: number; max: number };
}

export interface EntradaInfluencia {
  tramos: { L: number; EI: number }[];
  apoyos: ApoyoViga[];
  efecto: Efecto;
  tren: TrenCargas | null;
  /** Carga distribuida de carril (N/mm), aplicada donde aumenta el efecto. */
  carril: number;
  /** Puntos de la línea por tramo. */
  puntosPorTramo?: number;
}

export interface PuntoLinea {
  x: number;
  y: number;
}

export interface PosicionTren {
  valor: number;
  /** Abscisa del primer eje (el que va adelante en el sentido de avance). */
  xPrimerEje: number;
  sentido: 'derecha' | 'izquierda';
  separacion: number[];
  ejes: { x: number; P: number; y: number }[];
}

export interface ValoresInfluencia {
  linea: PuntoLinea[];
  /** Abscisas de los apoyos. */
  xApoyos: number[];
  longitud: number;
  max: PosicionTren | null;
  min: PosicionTren | null;
  carril: { positivo: number; negativo: number; areaPositiva: number; areaNegativa: number };
  unidadEfecto: 'fuerza' | 'momento';
}

const EPS = 1e-6;

function modelo(e: EntradaInfluencia, xs: number[]): ModeloPortico {
  return {
    nodos: xs.map((x) => ({ x, y: 0 })),
    elementos: e.tramos.map((t, k) => ({ i: k, j: k + 1, E: 1, A: 1e12, I: t.EI })),
    apoyos: e.apoyos
      .map((a, k) => ({ a, k }))
      .filter(({ a }) => a !== 'libre')
      .map(({ a, k }) => ({ nodo: k, ux: true, uy: true, rz: a === 'empotrado' })),
    cargasNodales: [],
    cargasElementos: [],
  };
}

/** Valor del efecto para una carga unitaria hacia abajo en la abscisa global x. */
function efectoUnitario(e: EntradaInfluencia, xs: number[], x: number): number {
  const m = modelo(e, xs);
  const k = Math.min(e.tramos.length - 1, Math.max(0, xs.findIndex((xa, q) => q > 0 && x <= xa + 1e-9) - 1));
  const a = x - xs[k];
  if (a <= 1e-9) m.cargasNodales.push({ nodo: k, fx: 0, fy: -1, m: 0 });
  else if (a >= e.tramos[k].L - 1e-9) m.cargasNodales.push({ nodo: k + 1, fx: 0, fy: -1, m: 0 });
  else m.cargasElementos.push({ tipo: 'puntual', elem: k, dir: 'globalY', P: -1, a });
  const r = analizarPortico(m, 4);
  const ef = e.efecto;
  if (ef.tipo === 'reaccion') return r.reacciones.find((q) => q.nodo === ef.apoyo)?.R[1] ?? 0;
  // Sección: tramo que la contiene; la carga exactamente en la sección se toma a la derecha
  // Si la sección está en el extremo derecho (x = longitud total) no hay tramo "a la derecha": se usa el último.
  const iDer = xs.findIndex((xa, q) => q > 0 && ef.x < xa - 1e-9);
  const ks = iDer < 0 ? e.tramos.length - 1 : Math.min(e.tramos.length - 1, Math.max(0, iDer - 1));
  const f = fuerzasInternas(m, r, ks, ef.x - xs[ks], false);
  return ef.tipo === 'momento' ? f.M : f.V;
}

function validar(e: EntradaInfluencia) {
  const v = new Validador();
  v.condicion(e.tramos.length >= 1, 'Defina al menos un tramo.');
  v.condicion(e.apoyos.length === e.tramos.length + 1, 'Debe haber un apoyo por cada extremo de tramo.');
  e.tramos.forEach((t, k) => {
    v.rango(t.L, `Luz del tramo ${k + 1}`, 100, 500000, 'mm');
    v.condicion(t.EI > 0, `EI del tramo ${k + 1} debe ser mayor que cero.`);
  });
  const total = e.tramos.reduce((s, t) => s + t.L, 0);
  if (e.efecto.tipo === 'reaccion') {
    const a = e.apoyos[e.efecto.apoyo];
    v.condicion(
      a !== undefined && a !== 'libre',
      'El efecto de reacción debe corresponder a un nudo con apoyo (no a un extremo libre).',
    );
  } else v.rango(e.efecto.x, 'Abscisa de la sección', 0, total, 'mm');
  v.condicion(e.carril >= 0, 'La carga de carril no puede ser negativa.');
  if (e.tren) {
    v.condicion(e.tren.cargas.length >= 1, 'El tren debe tener al menos un eje.');
    v.condicion(
      e.tren.separaciones.length === e.tren.cargas.length - 1,
      'El tren debe tener una separación entre cada par de ejes consecutivos.',
    );
    e.tren.separaciones.forEach((s, k) =>
      v.condicion(s > 0, `Separación ${k + 1} del tren debe ser positiva.`),
    );
    e.tren.cargas.forEach((p, k) => v.condicion(Number.isFinite(p), `Carga del eje ${k + 1} inválida.`));
  }
  v.lanzar();
}

/** Interpolación lineal sobre la línea muestreada (con saltos representados por abscisas repetidas). */
function evaluar(linea: PuntoLinea[], x: number, lado: 'izq' | 'der' = 'der'): number {
  if (x < linea[0].x - 1e-9 || x > linea[linea.length - 1].x + 1e-9) return 0;
  let lo = 0;
  let hi = linea.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (linea[mid].x < x || (lado === 'der' && linea[mid].x === x)) lo = mid;
    else hi = mid;
  }
  const a = linea[lo];
  const b = linea[hi];
  if (b.x - a.x <= 1e-12) return lado === 'der' ? b.y : a.y;
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}

export function calcularInfluencia(e: EntradaInfluencia): Resultado<ValoresInfluencia> {
  validar(e);
  const t = new Traza();
  const xs = [0];
  e.tramos.forEach((tr) => xs.push(xs[xs.length - 1] + tr.L));
  const total = xs[xs.length - 1];
  const nP = e.puntosPorTramo ?? 120;
  // Línea de influencia muestreada
  const abscisas = new Set<number>();
  e.tramos.forEach((tr, k) => {
    for (let q = 0; q <= nP; q++) abscisas.add(xs[k] + (tr.L * q) / nP);
  });
  const ef = e.efecto;
  const linea: PuntoLinea[] = [];
  for (const x of [...abscisas].sort((a, b) => a - b)) {
    if (ef.tipo !== 'reaccion' && Math.abs(x - ef.x) < 1e-9) continue;
    linea.push({ x, y: efectoUnitario(e, xs, x) });
  }
  if (ef.tipo !== 'reaccion') {
    // Sección: valores a la izquierda y a la derecha (salto del cortante)
    const yi = ef.x > 0 ? efectoUnitario(e, xs, ef.x - EPS) : null;
    const yd = ef.x < total ? efectoUnitario(e, xs, ef.x + EPS) : null;
    const pts: PuntoLinea[] = [];
    if (yi !== null) pts.push({ x: ef.x, y: yi });
    if (yd !== null) pts.push({ x: ef.x, y: yd });
    linea.push(...pts);
    linea.sort((a, b) => a.x - b.x);
  }
  {
    const ym = Math.max(...linea.map((p) => Math.abs(p.y)), 1e-300);
    linea.forEach((p) => {
      if (Math.abs(p.y) <= 1e-12 * ym) p.y = 0;
    });
  }
  if (linea.some((p) => !Number.isFinite(p.y)))
    throw new ErrorEntrada(['La viga es inestable: revise los apoyos.']);
  const unidadEfecto = ef.tipo === 'momento' ? 'momento' : 'fuerza';
  const fac = unidadEfecto === 'momento' ? 1e-3 : 1; // ordenadas de M en m por kN para la traza
  const nombreEf =
    ef.tipo === 'reaccion'
      ? `reacción en el apoyo ${ef.apoyo + 1}`
      : `${ef.tipo === 'momento' ? 'momento' : 'cortante'} en x = ${n(ef.x / 1e3, 3)} m`;
  t.seccion(`Línea de influencia de la ${nombreEf}`, 'Hibbeler, Análisis estructural, caps. 6 y 10');
  t.paso({
    descripcion:
      'Se recorre la viga con una carga unitaria hacia abajo y en cada posición se resuelve la estructura (en hiperestáticas equivale al principio de Müller-Breslau).',
    formula: 'y(x) = \\text{efecto producido por } P = 1 \\text{ en } x',
  });
  const yMax = linea.reduce((b, p) => (p.y > b.y ? p : b), linea[0]);
  const yMin = linea.reduce((b, p) => (p.y < b.y ? p : b), linea[0]);
  t.valor(
    `Ordenada máxima (en x = ${n(yMax.x / 1e3, 3)} m)`,
    yMax.y * fac,
    unidadEfecto === 'momento' ? 'm' : '',
  );
  t.valor(
    `Ordenada mínima (en x = ${n(yMin.x / 1e3, 3)} m)`,
    yMin.y * fac,
    unidadEfecto === 'momento' ? 'm' : '',
  );

  // Carga de carril: áreas positiva y negativa (con cruces por cero interpolados)
  let aPos = 0;
  let aNeg = 0;
  for (let q = 1; q < linea.length; q++) {
    const p0 = linea[q - 1];
    const p1 = linea[q];
    const h = p1.x - p0.x;
    if (h <= 0) continue;
    if (p0.y * p1.y >= 0) {
      const a = ((p0.y + p1.y) * h) / 2;
      if (a > 0) aPos += a;
      else aNeg += a;
    } else {
      const xc = (p0.y * h) / (p0.y - p1.y);
      const a0 = (p0.y * xc) / 2;
      const a1 = (p1.y * (h - xc)) / 2;
      for (const a of [a0, a1]) {
        if (a > 0) aPos += a;
        else aNeg += a;
      }
    }
  }
  const carril = {
    positivo: e.carril * aPos,
    negativo: e.carril * aNeg,
    areaPositiva: aPos,
    areaNegativa: aNeg,
  };
  if (e.carril > 0) {
    t.seccion('Carga distribuida de carril');
    t.valor(
      'Efecto máximo positivo',
      carril.positivo / (unidadEfecto === 'momento' ? 1e6 : 1e3),
      unidadEfecto === 'momento' ? 'kN·m' : 'kN',
      'w\\int y^{+}\\,dx',
      `${n(e.carril)}\\cdot${n(aPos * fac, 4)}`,
    );
    t.valor(
      'Efecto máximo negativo',
      carril.negativo / (unidadEfecto === 'momento' ? 1e6 : 1e3),
      unidadEfecto === 'momento' ? 'kN·m' : 'kN',
      'w\\int y^{-}\\,dx',
      `${n(e.carril)}\\cdot${n(aNeg * fac, 4)}`,
    );
  }

  // Tren de cargas
  let max: PosicionTren | null = null;
  let min: PosicionTren | null = null;
  if (e.tren) {
    const tren = e.tren;
    const quiebres = [...new Set(linea.map((p) => p.x))];
    const variantes: number[][] = [];
    if (tren.variable) {
      const { indice, min: s0, max: s1 } = tren.variable;
      const pasos = Math.max(1, Math.ceil((s1 - s0) / 100));
      for (let q = 0; q <= pasos; q++) {
        const sep = [...tren.separaciones];
        sep[indice] = s0 + ((s1 - s0) * q) / pasos;
        variantes.push(sep);
      }
    } else variantes.push(tren.separaciones);
    const evaluarTren = (
      sep: number[],
      x0: number,
      sentido: 'derecha' | 'izquierda',
      lado: 'izq' | 'der',
    ): PosicionTren => {
      // El primer eje va adelante: avanzando hacia la derecha, los demás quedan a su izquierda
      const off = [0];
      sep.forEach((s) => off.push(off[off.length - 1] + s));
      const signo = sentido === 'derecha' ? -1 : 1;
      const ejes = tren.cargas.map((P, i) => {
        const x = x0 + signo * off[i];
        return { x, P, y: evaluar(linea, x, lado) };
      });
      return {
        valor: ejes.reduce((s, q) => s + q.P * q.y, 0),
        xPrimerEje: x0,
        sentido,
        separacion: sep,
        ejes,
      };
    };
    for (const sep of variantes) {
      const largo = sep.reduce((a, b) => a + b, 0);
      for (const sentido of ['derecha', 'izquierda'] as const) {
        const signo = sentido === 'derecha' ? -1 : 1;
        // Posiciones candidatas: cada eje sobre cada quiebre de la línea
        const cand = new Set<number>();
        const off = [0];
        sep.forEach((s) => off.push(off[off.length - 1] + s));
        for (const q of quiebres) for (const o of off) cand.add(q - signo * o);
        for (const x0 of cand) {
          if (sentido === 'derecha' ? x0 - largo > total || x0 < 0 : x0 + largo < 0 || x0 > total) continue;
          for (const lado of ['izq', 'der'] as const) {
            const p = evaluarTren(sep, x0, sentido, lado);
            if (!max || p.valor > max.valor + 1e-9) max = p;
            if (!min || p.valor < min.valor - 1e-9) min = p;
          }
        }
      }
    }
    // Residuos numéricos del análisis (≈1e-15 de la escala) se llevan a cero
    const escala =
      tren.cargas.reduce((a, P) => a + Math.abs(P), 0) * Math.max(...linea.map((p) => Math.abs(p.y)), 1e-12);
    for (const p of [max, min] as (PosicionTren | null)[])
      if (p) {
        if (Math.abs(p.valor) <= 1e-9 * escala) p.valor = 0;
        p.ejes.forEach((q) => {
          if (Math.abs(q.y) <= 1e-9 * Math.max(...linea.map((z) => Math.abs(z.y)))) q.y = 0;
        });
      }
    const u = unidadEfecto === 'momento' ? 'kN·m' : 'kN';
    const d = unidadEfecto === 'momento' ? 1e6 : 1e3;
    t.seccion(`Tren de cargas: ${tren.nombre}`, 'Hibbeler, Análisis estructural, cap. 6');
    t.paso({
      descripcion:
        'Se prueba cada posición con un eje sobre cada punto de quiebre de la línea, en ambos sentidos de avance' +
        (tren.variable ? ' y con la separación variable cada 100 mm' : '') +
        '.',
      formula: '\\text{Efecto} = \\sum P_i\\,y(x_i)',
    });
    if (max)
      t.valor(
        `Efecto máximo positivo (primer eje en x = ${n((max as PosicionTren).xPrimerEje / 1e3, 3)} m, avance hacia la ${(max as PosicionTren).sentido})`,
        (max as PosicionTren).valor / d,
        u,
      );
    if (min)
      t.valor(
        `Efecto máximo negativo (primer eje en x = ${n((min as PosicionTren).xPrimerEje / 1e3, 3)} m, avance hacia la ${(min as PosicionTren).sentido})`,
        (min as PosicionTren).valor / d,
        u,
      );
  }
  return t.resultado({
    linea,
    xApoyos: xs,
    longitud: total,
    max,
    min,
    carril,
    unidadEfecto,
  });
}
