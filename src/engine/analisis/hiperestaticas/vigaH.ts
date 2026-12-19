/**
 * Módulo 2.10 — Vigas hiperestáticas por el método de las fuerzas (deformaciones compatibles / flexibilidad),
 * con apoyos elásticos y asentamientos, y comprobación con el método de rigidez.
 * La estructura primaria se elige automáticamente: un voladizo desde el primer empotramiento o, si no hay, una viga
 * simple entre el primer y el último apoyo vertical. Los coeficientes de flexibilidad f_ij y los desplazamientos
 * Δ_i0 de la primaria se obtienen resolviendo la primaria (portico2d).
 * Referencias: Hibbeler, "Análisis estructural", cap. 10; Kassimali, "Análisis estructural", cap. 13.
 * Convenciones de entrada: cargas hacia abajo positivas, momentos concentrados horarios positivos, asentamientos
 * hacia abajo positivos. Salida: reacciones hacia arriba positivas, momentos de reacción antihorarios positivos,
 * momento flector positivo si tracciona abajo, deflexión hacia arriba positiva. Unidades: N, mm.
 */
import { resolver } from '../../numerico/lineal';
import {
  analizarPortico,
  type Apoyo,
  type CargaElemento,
  type CargaNodal,
  type ModeloPortico,
  type ResultadoPortico,
} from '../portico2d';
import { Traza, n, type Resultado } from '../../traza';
import { ErrorEntrada, Validador } from '../../validacion';

export type TipoApoyoH = 'articulado' | 'empotrado' | 'libre' | 'resorte';

export interface ApoyoH {
  tipo: TipoApoyoH;
  /** Rigidez del resorte vertical (N/mm), solo para 'resorte'. */
  k?: number;
  /** Asentamiento hacia abajo (mm), solo para apoyos rígidos. */
  asentamiento?: number;
}

export type CargaH =
  | { tipo: 'puntual'; x: number; P: number }
  | { tipo: 'distribuida'; x1: number; x2: number; w1: number; w2: number }
  | { tipo: 'momento'; x: number; M: number };

export interface EntradaVigaH {
  tramos: { L: number; EI: number }[];
  apoyos: ApoyoH[];
  cargas: CargaH[];
}

export interface Redundante {
  nodo: number;
  tipo: 'fuerza' | 'momento';
  valor: number;
  rigidez: number;
}

export interface PuntoVigaH {
  x: number;
  V: number;
  M: number;
  v: number;
}

export interface ValoresVigaH {
  xs: number[];
  grado: number;
  redundantes: Redundante[];
  F: number[][];
  D0: number[];
  reacciones: { nodo: number; R: number; M: number }[];
  diagrama: PuntoVigaH[];
  Mmax: PuntoVigaH;
  Mmin: PuntoVigaH;
  vMax: PuntoVigaH;
  rigidez: ResultadoPortico;
}

const A_GRANDE = 1e12;

function validar(e: EntradaVigaH) {
  const v = new Validador();
  v.condicion(e.tramos.length >= 1, 'Defina al menos un tramo.');
  v.condicion(e.apoyos.length === e.tramos.length + 1, 'Debe haber una condición de apoyo en cada nudo.');
  e.tramos.forEach((t, k) => {
    v.rango(t.L, `Luz del tramo ${k + 1}`, 100, 500000, 'mm');
    v.condicion(t.EI > 0, `EI del tramo ${k + 1} debe ser mayor que cero.`);
  });
  e.apoyos.forEach((a, k) => {
    if (a.tipo === 'resorte')
      v.condicion((a.k ?? 0) > 0, `Nudo ${k + 1}: la rigidez del resorte debe ser mayor que cero.`);
  });
  const L = e.tramos.reduce((s, t) => s + t.L, 0);
  e.cargas.forEach((c, k) => {
    if (c.tipo === 'distribuida') {
      v.condicion(
        c.x1 >= 0 && c.x2 <= L + 1e-6 && c.x2 > c.x1,
        `Carga ${k + 1}: el tramo cargado debe estar dentro de la viga y x2 > x1.`,
      );
    } else
      v.condicion(c.x >= 0 && c.x <= L + 1e-6, `Carga ${k + 1}: la posición debe estar dentro de la viga.`);
  });
  v.lanzar();
}

/** Convierte las cargas por abscisa global en cargas de elementos y nudos del modelo de rigidez. */
function cargasModelo(e: EntradaVigaH, xs: number[]): { nodales: CargaNodal[]; elems: CargaElemento[] } {
  const nodales: CargaNodal[] = [];
  const elems: CargaElemento[] = [];
  const tramo = (x: number) => {
    for (let k = 0; k < e.tramos.length; k++) if (x <= xs[k + 1] + 1e-9) return k;
    return e.tramos.length - 1;
  };
  const nodoEn = (x: number) => xs.findIndex((xa) => Math.abs(xa - x) < 1e-6);
  for (const c of e.cargas) {
    if (c.tipo === 'distribuida') {
      const w = (x: number) => c.w1 + ((c.w2 - c.w1) * (x - c.x1)) / (c.x2 - c.x1);
      for (let k = 0; k < e.tramos.length; k++) {
        const a = Math.max(c.x1, xs[k]);
        const b = Math.min(c.x2, xs[k + 1]);
        if (b - a <= 1e-9) continue;
        elems.push({
          tipo: 'distribuida',
          elem: k,
          dir: 'globalY',
          w1: -w(a),
          w2: -w(b),
          a: a - xs[k],
          b: b - xs[k],
        });
      }
    } else {
      const j = nodoEn(c.x);
      if (j >= 0)
        nodales.push(
          c.tipo === 'puntual' ? { nodo: j, fx: 0, fy: -c.P, m: 0 } : { nodo: j, fx: 0, fy: 0, m: -c.M },
        );
      else {
        const k = tramo(c.x);
        elems.push(
          c.tipo === 'puntual'
            ? { tipo: 'puntual', elem: k, dir: 'globalY', P: -c.P, a: c.x - xs[k] }
            : { tipo: 'momento', elem: k, M: -c.M, a: c.x - xs[k] },
        );
      }
    }
  }
  return { nodales, elems };
}

export function calcularVigaH(e: EntradaVigaH): Resultado<ValoresVigaH> {
  validar(e);
  const t = new Traza();
  const xs = [0];
  e.tramos.forEach((tr) => xs.push(xs[xs.length - 1] + tr.L));
  const nodos = xs.map((x) => ({ x, y: 0 }));
  const elementos = e.tramos.map((tr, k) => ({ i: k, j: k + 1, E: 1, A: A_GRANDE, I: tr.EI }));
  const { nodales, elems } = cargasModelo(e, xs);

  // Restricciones de la estructura real
  const verticales = e.apoyos
    .map((a, k) => ({ a, k }))
    .filter(({ a }) => a.tipo !== 'libre')
    .map(({ k }) => k);
  const empotrados = e.apoyos.map((a, k) => ({ a, k })).filter(({ a }) => a.tipo === 'empotrado');
  // Estructura primaria
  let primaria: { nodo: number; uy: boolean; rz: boolean }[];
  if (empotrados.length) primaria = [{ nodo: empotrados[0].k, uy: true, rz: true }];
  else if (verticales.length >= 2)
    primaria = [
      { nodo: verticales[0], uy: true, rz: false },
      { nodo: verticales[verticales.length - 1], uy: true, rz: false },
    ];
  else
    throw new ErrorEntrada([
      'La viga es inestable: necesita un empotramiento o al menos dos apoyos verticales.',
    ]);
  const enPrimaria = (nodo: number, comp: 'uy' | 'rz') => primaria.some((p) => p.nodo === nodo && p[comp]);
  const redund: { nodo: number; tipo: 'fuerza' | 'momento'; k: number; asent: number }[] = [];
  e.apoyos.forEach((a, nodo) => {
    if (a.tipo === 'libre') return;
    if (!enPrimaria(nodo, 'uy'))
      redund.push({
        nodo,
        tipo: 'fuerza',
        k: a.tipo === 'resorte' ? a.k! : Infinity,
        asent: a.tipo === 'resorte' ? 0 : (a.asentamiento ?? 0),
      });
    if (a.tipo === 'empotrado' && !enPrimaria(nodo, 'rz'))
      redund.push({ nodo, tipo: 'momento', k: Infinity, asent: 0 });
  });
  const ux = primaria[0].nodo;
  const apoyosPrimaria: Apoyo[] = primaria.map((p) => {
    const a = e.apoyos[p.nodo];
    const resorte = a.tipo === 'resorte';
    return {
      nodo: p.nodo,
      ux: p.nodo === ux,
      uy: !resorte,
      rz: p.rz,
      ky: resorte ? a.k : undefined,
      dy: resorte ? undefined : -(a.asentamiento ?? 0),
    };
  });
  const base = (
    cargasNodales: CargaNodal[],
    cargasElementos: CargaElemento[],
    apoyos: Apoyo[],
  ): ModeloPortico => ({
    nodos,
    elementos,
    apoyos,
    cargasNodales,
    cargasElementos,
  });
  const desplazamiento = (r: ResultadoPortico, q: (typeof redund)[number]) =>
    r.desplazamientos[q.nodo][q.tipo === 'fuerza' ? 1 : 2];

  t.seccion('Grado de indeterminación y estructura primaria', 'Hibbeler, Análisis estructural, cap. 10');
  t.valor('Grado de indeterminación (redundantes)', redund.length, '');
  t.paso({
    descripcion: empotrados.length
      ? `Estructura primaria: voladizo empotrado en el nudo ${primaria[0].nodo + 1}.`
      : `Estructura primaria: viga simple apoyada en los nudos ${primaria[0].nodo + 1} y ${primaria[1].nodo + 1}.`,
  });
  redund.forEach((q, i) =>
    t.paso({
      descripcion: `X${i + 1}: ${q.tipo === 'fuerza' ? 'reacción vertical' : 'momento de empotramiento'} en el nudo ${q.nodo + 1}${Number.isFinite(q.k) ? ` (resorte k = ${n(q.k)} N/mm)` : ''}`,
    }),
  );

  // Primaria con cargas (y asentamientos de sus propios apoyos)
  const r0 = analizarPortico(base(nodales, elems, apoyosPrimaria));
  const D0 = redund.map((q) => desplazamiento(r0, q));
  // Flexibilidades: X_j = 1 (fuerza hacia arriba o momento antihorario)
  const apoyosSinAsent = apoyosPrimaria.map((a) => ({ ...a, dy: a.dy === undefined ? undefined : 0 }));
  const unit = redund.map((q) =>
    analizarPortico(
      base(
        [{ nodo: q.nodo, fx: 0, fy: q.tipo === 'fuerza' ? 1 : 0, m: q.tipo === 'momento' ? 1 : 0 }],
        [],
        apoyosSinAsent,
      ),
    ),
  );
  const F = redund.map((qi) => unit.map((ru) => desplazamiento(ru, qi)));
  // Compatibilidad: Δ_i0 + Σ f_ij X_j = d_i, con d_i = −X_i/k (resorte) o −asentamiento (apoyo rígido)
  redund.forEach((q, i) => {
    if (Number.isFinite(q.k)) F[i][i] += 1 / q.k;
  });
  const rhs = redund.map((q, i) => (q.tipo === 'fuerza' ? -q.asent : 0) - D0[i]);
  if (redund.length) {
    t.seccion('Ecuaciones de compatibilidad', 'Método de las fuerzas');
    t.paso({
      descripcion:
        'Desplazamientos de la primaria en la dirección de cada redundante y coeficientes de flexibilidad (unidades N y mm).',
      formula:
        '\\Delta_{i0} + \\sum_j f_{ij}X_j = d_i,\\qquad f_{ii} \\mathrel{+}= 1/k_i \\text{ (resortes)}',
    });
    D0.forEach((d, i) =>
      t.valor(`Δ${i + 1},0 (primaria con cargas)`, d, redund[i].tipo === 'fuerza' ? 'mm' : 'rad'),
    );
    F.forEach((fila, i) =>
      t.paso({
        descripcion: `Fila ${i + 1} de la matriz de flexibilidad`,
        formula: `f_{${i + 1}j} = [${fila.map((x) => n(x, 6)).join(',\\ ')}]`,
      }),
    );
  }
  const X = redund.length ? resolver(F, rhs) : [];
  X.forEach((x, i) =>
    t.valor(
      `X${i + 1}`,
      redund[i].tipo === 'fuerza' ? x / 1e3 : x / 1e6,
      redund[i].tipo === 'fuerza' ? 'kN' : 'kN·m',
      'X = \\mathbf{F}^{-1}(\\mathbf{d} - \\boldsymbol{\\Delta}_0)',
    ),
  );

  // Estructura real por rigidez (diagramas y comprobación)
  const apoyosReales: Apoyo[] = e.apoyos
    .map((a, nodo) => ({ a, nodo }))
    .filter(({ a }) => a.tipo !== 'libre')
    .map(({ a, nodo }) => ({
      nodo,
      ux: nodo === ux,
      uy: a.tipo !== 'resorte',
      rz: a.tipo === 'empotrado',
      ky: a.tipo === 'resorte' ? a.k : undefined,
      dy: a.tipo === 'resorte' ? undefined : -(a.asentamiento ?? 0),
    }));
  const rr = analizarPortico(base(nodales, elems, apoyosReales), 96);
  t.seccion('Comprobación con el método de rigidez');
  const escala = Math.max(1, ...X.map(Math.abs));
  redund.forEach((q, i) => {
    const R = rr.reacciones.find((x) => x.nodo === q.nodo)?.R ?? [0, 0, 0];
    const Rk = q.tipo === 'fuerza' ? R[1] : R[2];
    t.verificar(`X${i + 1}: diferencia relativa con rigidez`, Math.abs(Rk - X[i]) / escala, '<=', 1e-6, '');
  });
  const cargaTotal =
    nodales.reduce((s, c) => s + c.fy, 0) +
    elems.reduce((s, c) => {
      if (c.tipo === 'puntual') return s + c.P;
      if (c.tipo === 'distribuida') return s + ((c.w1 + c.w2) / 2) * ((c.b ?? 0) - (c.a ?? 0));
      return s;
    }, 0);
  const sumR = rr.reacciones.reduce((s, x) => s + x.R[1], 0);
  t.verificar(
    'Equilibrio vertical: ΣR + ΣP = 0 (relativo)',
    Math.abs(sumR + cargaTotal) / Math.max(1, Math.abs(cargaTotal)),
    '<=',
    1e-6,
    '',
  );

  const diagrama: PuntoVigaH[] = rr.elementos.flatMap((el, k) =>
    el.diagrama.map((p) => ({ x: xs[k] + p.x, V: p.V, M: p.M, v: p.v })),
  );
  const Mmax = diagrama.reduce((b, p) => (p.M > b.M ? p : b), diagrama[0]);
  const Mmin = diagrama.reduce((b, p) => (p.M < b.M ? p : b), diagrama[0]);
  const vMax = diagrama.reduce((b, p) => (Math.abs(p.v) > Math.abs(b.v) ? p : b), diagrama[0]);
  t.seccion('Resultados');
  t.valor(`Momento positivo máximo (x = ${n(Mmax.x / 1e3, 3)} m)`, Mmax.M / 1e6, 'kN·m');
  t.valor(`Momento negativo máximo (x = ${n(Mmin.x / 1e3, 3)} m)`, Mmin.M / 1e6, 'kN·m');
  t.valor(`Deflexión máxima (x = ${n(vMax.x / 1e3, 3)} m)`, vMax.v, 'mm');
  return t.resultado({
    xs,
    grado: redund.length,
    redundantes: redund.map((q, i) => ({ nodo: q.nodo, tipo: q.tipo, valor: X[i], rigidez: q.k })),
    F,
    D0,
    reacciones: rr.reacciones.map((x) => ({ nodo: x.nodo, R: x.R[1], M: x.R[2] })),
    diagrama,
    Mmax,
    Mmin,
    vMax,
    rigidez: rr,
  });
}
