/**
 * Análisis de pórticos y armaduras planas por el método de rigidez (desplazamientos).
 * Unidades internas: N, mm, MPa (N/mm²), rad.
 * Referencias: Kassimali, "Matrix Analysis of Structures", 2.ª ed., caps. 3–7; McGuire, Gallagher y Ziemian,
 * "Matrix Structural Analysis", 2.ª ed.
 *
 * Convenciones:
 * - Ejes globales: X a la derecha, Y hacia arriba, giro antihorario positivo.
 * - Ejes locales del elemento: x de i a j; y a 90° antihorario.
 * - Fuerzas internas: N positiva a tracción; V = suma de fuerzas locales +y a la izquierda del corte;
 *   M positivo cuando tracciona la fibra del lado −y local (en vigas horizontales i→j hacia la derecha: momento positivo).
 */
import { ErrorEntrada } from '../validacion';
import { ceros, ErrorSingular, gauss5, resolver, type Matriz } from '../numerico/lineal';

export interface Nodo {
  x: number;
  y: number;
}

export interface Apoyo {
  nodo: number;
  ux: boolean;
  uy: boolean;
  rz: boolean;
  /** Resortes (N/mm, N·mm/rad) en direcciones no restringidas. */
  kx?: number;
  ky?: number;
  kr?: number;
  /** Desplazamientos impuestos en direcciones restringidas (asentamientos), mm y rad. */
  dx?: number;
  dy?: number;
  dr?: number;
}

export interface Elemento {
  i: number;
  j: number;
  E: number;
  A: number;
  I: number;
  /** Articulación (momento nulo) en el extremo i / j. */
  articI?: boolean;
  articJ?: boolean;
  /** Elemento de armadura: solo fuerza axial (equivale a articulado en ambos extremos). */
  armadura?: boolean;
}

export type Direccion = 'globalX' | 'globalY' | 'localX' | 'localY';

export type CargaElemento =
  | {
      tipo: 'distribuida';
      elem: number;
      dir: Direccion;
      /** Intensidad al inicio y al final del tramo cargado, N/mm (por unidad de longitud del elemento). */
      w1: number;
      w2: number;
      /** Inicio y fin del tramo cargado medidos desde el nudo i, mm. Si se omiten, toda la longitud. */
      a?: number;
      b?: number;
    }
  | { tipo: 'puntual'; elem: number; dir: Direccion; P: number; a: number }
  | { tipo: 'momento'; elem: number; M: number; a: number };

export interface CargaNodal {
  nodo: number;
  fx: number;
  fy: number;
  m: number;
}

export interface ModeloPortico {
  nodos: Nodo[];
  elementos: Elemento[];
  apoyos: Apoyo[];
  cargasNodales: CargaNodal[];
  cargasElementos: CargaElemento[];
}

export interface PuntoDiagrama {
  x: number;
  N: number;
  V: number;
  M: number;
  /** Desplazamientos locales (axial, transversal) en el punto, mm. */
  u: number;
  v: number;
}

export interface ResultadoElemento {
  L: number;
  c: number;
  s: number;
  /** Fuerzas en los extremos en ejes locales, actuando sobre el elemento: [Ni, Vi, Mi, Nj, Vj, Mj]. */
  extremos: number[];
  diagrama: PuntoDiagrama[];
  kLocal: Matriz;
  T: Matriz;
  kGlobal: Matriz;
  fEquivLocal: number[];
}

export interface ResultadoPortico {
  /** Desplazamientos por nudo: [ux, uy, rz]. */
  desplazamientos: [number, number, number][];
  /** Reacciones por nudo apoyado: [Rx, Ry, Mz] (incluye resortes). */
  reacciones: { nodo: number; R: [number, number, number] }[];
  elementos: ResultadoElemento[];
  K: Matriz;
  F: number[];
  libres: number[];
  restringidos: number[];
  /** Grados de libertad de giro fijados automáticamente (nudos solo con elementos articulados). */
  girosAuto: number[];
}

/** Matriz de rigidez local 6×6 de un elemento de pórtico plano. */
export function rigidezLocal(E: number, A: number, I: number, L: number, armadura = false): Matriz {
  const k = ceros(6);
  const a = (E * A) / L;
  k[0][0] = k[3][3] = a;
  k[0][3] = k[3][0] = -a;
  if (armadura) return k;
  const b = (12 * E * I) / L ** 3;
  const c = (6 * E * I) / L ** 2;
  const d = (4 * E * I) / L;
  const e = (2 * E * I) / L;
  const v = [
    [b, c, -b, c],
    [c, d, -c, e],
    [-b, -c, b, -c],
    [c, e, -c, d],
  ];
  const idx = [1, 2, 4, 5];
  for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) k[idx[p]][idx[q]] = v[p][q];
  return k;
}

export function transformacion(c: number, s: number): Matriz {
  const T = ceros(6);
  for (const o of [0, 3]) {
    T[o][o] = c;
    T[o][o + 1] = s;
    T[o + 1][o] = -s;
    T[o + 1][o + 1] = c;
    T[o + 2][o + 2] = 1;
  }
  return T;
}

const mult = (A: Matriz, B: Matriz) =>
  A.map((f) => B[0].map((_, j) => f.reduce((s, a, k) => s + a * B[k][j], 0)));
const tr = (A: Matriz) => A[0].map((_, j) => A.map((f) => f[j]));
const mv = (A: Matriz, x: number[]) => A.map((f) => f.reduce((s, a, j) => s + a * x[j], 0));

/** Funciones de forma de Hermite y lineales evaluadas en x ∈ [0, L]: [N1..N6] y sus derivadas. */
function formas(x: number, L: number) {
  const z = x / L;
  return {
    N: [
      1 - z,
      1 - 3 * z * z + 2 * z ** 3,
      L * (z - 2 * z * z + z ** 3),
      z,
      3 * z * z - 2 * z ** 3,
      L * (-z * z + z ** 3),
    ],
    dN: [
      -1 / L,
      (-6 * z + 6 * z * z) / L,
      1 - 4 * z + 3 * z * z,
      1 / L,
      (6 * z - 6 * z * z) / L,
      -2 * z + 3 * z * z,
    ],
  };
}

export interface CargaLocal {
  /** px, py (N/mm) por tramos: lista de trapecios */
  trapecios: { a: number; b: number; px1: number; px2: number; py1: number; py2: number }[];
  puntuales: { a: number; px: number; py: number }[];
  momentos: { a: number; M: number }[];
}

function componentesLocales(dir: Direccion, w: number, c: number, s: number): [number, number] {
  switch (dir) {
    case 'localX':
      return [w, 0];
    case 'localY':
      return [0, w];
    case 'globalX':
      return [w * c, -w * s];
    case 'globalY':
      return [w * s, w * c];
  }
}

export function cargasLocales(m: ModeloPortico, e: number, L: number, c: number, s: number): CargaLocal {
  const r: CargaLocal = { trapecios: [], puntuales: [], momentos: [] };
  for (const q of m.cargasElementos) {
    if (q.elem !== e) continue;
    if (q.tipo === 'distribuida') {
      const a = q.a ?? 0;
      const b = q.b ?? L;
      const [px1, py1] = componentesLocales(q.dir, q.w1, c, s);
      const [px2, py2] = componentesLocales(q.dir, q.w2, c, s);
      r.trapecios.push({ a, b, px1, px2, py1, py2 });
    } else if (q.tipo === 'puntual') {
      const [px, py] = componentesLocales(q.dir, q.P, c, s);
      r.puntuales.push({ a: q.a, px, py });
    } else r.momentos.push({ a: q.a, M: q.M });
  }
  return r;
}

const interp = (t: { a: number; b: number }, v1: number, v2: number, x: number) =>
  t.b === t.a ? v1 : v1 + ((v2 - v1) * (x - t.a)) / (t.b - t.a);

/** Vector de cargas nodales equivalentes local: ∫ Nᵀ p dx + Σ Nᵀ(a) P + Σ dNᵀ(a) M. */
export function cargasEquivalentes(cl: CargaLocal, L: number, armadura: boolean): number[] {
  const f = new Array<number>(6).fill(0);
  for (const t of cl.trapecios) {
    for (let k = 0; k < 6; k++) {
      const axial = k === 0 || k === 3;
      if (!axial && armadura) continue;
      f[k] += gauss5(
        (x) => formas(x, L).N[k] * (axial ? interp(t, t.px1, t.px2, x) : interp(t, t.py1, t.py2, x)),
        t.a,
        t.b,
      );
    }
  }
  for (const p of cl.puntuales) {
    const { N } = formas(p.a, L);
    f[0] += N[0] * p.px;
    f[3] += N[3] * p.px;
    if (!armadura) for (const k of [1, 2, 4, 5]) f[k] += N[k] * p.py;
  }
  for (const mm of cl.momentos) {
    if (armadura) continue;
    const { dN } = formas(mm.a, L);
    for (const k of [1, 2, 4, 5]) f[k] += dN[k] * mm.M;
  }
  if (armadura) {
    // En armaduras, la componente transversal de las cargas se transmite como reacción simple a los nudos.
    for (const t of cl.trapecios) {
      const W = gauss5((x) => interp(t, t.py1, t.py2, x), t.a, t.b);
      const Wx = gauss5((x) => x * interp(t, t.py1, t.py2, x), t.a, t.b);
      f[4] += Wx / L;
      f[1] += W - Wx / L;
    }
    for (const p of cl.puntuales) {
      f[1] += p.py * (1 - p.a / L);
      f[4] += (p.py * p.a) / L;
    }
  }
  return f;
}

/** Condensa los g.d.l. liberados (2 y/o 5) de k y f. Devuelve k*, f* (6×6 con filas nulas) y el operador de recuperación. */
function condensar(k: Matriz, f: number[], lib: number[]) {
  if (!lib.length) return { kc: k, fc: f };
  const c = [0, 1, 2, 3, 4, 5].filter((x) => !lib.includes(x));
  const krr = lib.map((p) => lib.map((q) => k[p][q]));
  // inversa de krr (1×1 o 2×2)
  let inv: Matriz;
  if (lib.length === 1) inv = [[1 / krr[0][0]]];
  else {
    const det = krr[0][0] * krr[1][1] - krr[0][1] * krr[1][0];
    inv = [
      [krr[1][1] / det, -krr[0][1] / det],
      [-krr[1][0] / det, krr[0][0] / det],
    ];
  }
  const kc = ceros(6);
  const fc = new Array<number>(6).fill(0);
  for (const p of c) {
    fc[p] = f[p];
    for (let a = 0; a < lib.length; a++)
      for (let b = 0; b < lib.length; b++) fc[p] -= k[p][lib[a]] * inv[a][b] * f[lib[b]];
    for (const q of c) {
      let v = k[p][q];
      for (let a = 0; a < lib.length; a++)
        for (let b = 0; b < lib.length; b++) v -= k[p][lib[a]] * inv[a][b] * k[lib[b]][q];
      kc[p][q] = v;
    }
  }
  return { kc, fc, inv, lib, c };
}

export function validarModelo(m: ModeloPortico): void {
  const err: string[] = [];
  if (m.nodos.length < 2) err.push('Defina al menos dos nudos.');
  if (!m.elementos.length) err.push('Defina al menos un elemento.');
  m.nodos.forEach((n, i) => {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) err.push(`Nudo ${i + 1}: coordenadas inválidas.`);
  });
  m.elementos.forEach((e, k) => {
    const t = `Elemento ${k + 1}`;
    if (!(e.i >= 0 && e.i < m.nodos.length && e.j >= 0 && e.j < m.nodos.length))
      err.push(`${t}: los nudos deben existir (1 a ${m.nodos.length}).`);
    else if (e.i === e.j) err.push(`${t}: el nudo inicial y el final deben ser distintos.`);
    else {
      const L = Math.hypot(m.nodos[e.j].x - m.nodos[e.i].x, m.nodos[e.j].y - m.nodos[e.i].y);
      if (!(L > 0)) err.push(`${t}: longitud nula.`);
    }
    if (!(e.E > 0)) err.push(`${t}: E debe ser mayor que cero.`);
    if (!(e.A > 0)) err.push(`${t}: A debe ser mayor que cero.`);
    if (!e.armadura && !(e.I > 0)) err.push(`${t}: I debe ser mayor que cero.`);
  });
  m.apoyos.forEach((a, k) => {
    if (!(a.nodo >= 0 && a.nodo < m.nodos.length)) err.push(`Apoyo ${k + 1}: el nudo no existe.`);
  });
  m.cargasElementos.forEach((q, k) => {
    if (!(q.elem >= 0 && q.elem < m.elementos.length))
      err.push(`Carga en elemento ${k + 1}: el elemento no existe.`);
  });
  m.cargasNodales.forEach((q, k) => {
    if (!(q.nodo >= 0 && q.nodo < m.nodos.length)) err.push(`Carga nodal ${k + 1}: el nudo no existe.`);
  });
  if (!m.apoyos.length) err.push('Defina al menos un apoyo.');
  if (err.length) throw new ErrorEntrada(err);
}

export function analizarPortico(m: ModeloPortico, puntosPorElemento = 48): ResultadoPortico {
  validarModelo(m);
  const nn = m.nodos.length;
  const ndof = 3 * nn;
  const K = ceros(ndof);
  const F = new Array<number>(ndof).fill(0);
  const datos = m.elementos.map((e, k) => {
    const ni = m.nodos[e.i];
    const nj = m.nodos[e.j];
    const L = Math.hypot(nj.x - ni.x, nj.y - ni.y);
    const c = (nj.x - ni.x) / L;
    const s = (nj.y - ni.y) / L;
    const arm = !!e.armadura;
    const kl = rigidezLocal(e.E, e.A, e.I, L, arm);
    const cl = cargasLocales(m, k, L, c, s);
    for (const t of cl.trapecios)
      if (!(t.a >= -1e-9 && t.b <= L + 1e-9 && t.b >= t.a))
        throw new ErrorEntrada([
          `Elemento ${k + 1}: el tramo de carga distribuida debe estar entre 0 y ${L.toFixed(0)} mm.`,
        ]);
    for (const p of [...cl.puntuales, ...cl.momentos])
      if (!(p.a >= -1e-9 && p.a <= L + 1e-9))
        throw new ErrorEntrada([
          `Elemento ${k + 1}: la posición de la carga puntual debe estar entre 0 y ${L.toFixed(0)} mm.`,
        ]);
    const feq = cargasEquivalentes(cl, L, arm);
    const lib = arm ? [] : [...(e.articI ? [2] : []), ...(e.articJ ? [5] : [])];
    const cond = condensar(kl, feq, lib);
    const T = transformacion(c, s);
    const kg = mult(tr(T), mult(cond.kc, T));
    const fg = mv(tr(T), cond.fc);
    const dofs = [3 * e.i, 3 * e.i + 1, 3 * e.i + 2, 3 * e.j, 3 * e.j + 1, 3 * e.j + 2];
    for (let p = 0; p < 6; p++) {
      F[dofs[p]] += fg[p];
      for (let q = 0; q < 6; q++) K[dofs[p]][dofs[q]] += kg[p][q];
    }
    return { e, L, c, s, kl, cl, feq, cond, T, kg, dofs, arm, lib };
  });

  // Giros sin rigidez (nudos conectados solo por extremos articulados o armaduras)
  const rigidoEnGiro = new Array<boolean>(nn).fill(false);
  for (const d of datos) {
    if (d.arm) continue;
    if (!d.e.articI) rigidoEnGiro[d.e.i] = true;
    if (!d.e.articJ) rigidoEnGiro[d.e.j] = true;
  }
  const restr = new Array<boolean>(ndof).fill(false);
  const impuesto = new Array<number>(ndof).fill(0);
  for (const a of m.apoyos) {
    const b = 3 * a.nodo;
    if (a.ux) {
      restr[b] = true;
      impuesto[b] = a.dx ?? 0;
    } else if (a.kx) K[b][b] += a.kx;
    if (a.uy) {
      restr[b + 1] = true;
      impuesto[b + 1] = a.dy ?? 0;
    } else if (a.ky) K[b + 1][b + 1] += a.ky;
    if (a.rz) {
      restr[b + 2] = true;
      impuesto[b + 2] = a.dr ?? 0;
    } else if (a.kr) K[b + 2][b + 2] += a.kr;
  }
  for (const q of m.cargasNodales) {
    F[3 * q.nodo] += q.fx;
    F[3 * q.nodo + 1] += q.fy;
    F[3 * q.nodo + 2] += q.m;
  }
  const girosAuto: number[] = [];
  for (let n = 0; n < nn; n++) {
    const g = 3 * n + 2;
    if (!rigidoEnGiro[n] && !restr[g] && Math.abs(K[g][g]) < 1e-12) {
      if (Math.abs(F[g]) > 0)
        throw new ErrorEntrada([
          `Nudo ${n + 1}: hay un momento aplicado en un nudo articulado; no puede resistirse.`,
        ]);
      restr[g] = true;
      girosAuto.push(n);
    }
  }
  const libres = [...Array(ndof).keys()].filter((i) => !restr[i]);
  const restringidos = [...Array(ndof).keys()].filter((i) => restr[i]);
  const u = impuesto.slice();
  if (libres.length) {
    const Kff = libres.map((p) => libres.map((q) => K[p][q]));
    const rhs = libres.map((p) => F[p] - restringidos.reduce((s, q) => s + K[p][q] * u[q], 0));
    let uf: number[];
    try {
      uf = resolver(Kff, rhs);
    } catch (e) {
      if (e instanceof ErrorSingular)
        throw new ErrorEntrada([
          'La estructura es inestable (mecanismo) o le faltan apoyos. Revise apoyos y articulaciones.',
        ]);
      throw e;
    }
    libres.forEach((p, k) => (u[p] = uf[k]));
    const maxU = Math.max(...uf.map(Math.abs));
    if (!Number.isFinite(maxU) || maxU > 1e12)
      throw new ErrorEntrada([
        'La estructura es inestable (mecanismo) o le faltan apoyos. Revise apoyos y articulaciones.',
      ]);
  }

  const reacciones: ResultadoPortico['reacciones'] = [];
  for (const a of m.apoyos) {
    const b = 3 * a.nodo;
    const R: [number, number, number] = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const g = b + k;
      const conRestr = [a.ux, a.uy, a.rz][k];
      const kResorte = [a.kx, a.ky, a.kr][k] ?? 0;
      if (conRestr) R[k] = K[g].reduce((s, kv, q) => s + kv * u[q], 0) - F[g];
      else if (kResorte) R[k] = -kResorte * u[g];
    }
    const prev = reacciones.find((r) => r.nodo === a.nodo);
    if (prev) for (let k = 0; k < 3; k++) prev.R[k] += R[k];
    else reacciones.push({ nodo: a.nodo, R });
  }

  const elementos: ResultadoElemento[] = datos.map((d) => {
    const ug = d.dofs.map((g) => u[g]);
    const ul = mv(d.T, ug);
    // Recupera giros liberados
    if (d.cond.inv && d.cond.lib && d.cond.c) {
      const { inv, lib, c } = d.cond;
      const rhs = lib.map((p) => d.feq[p] - c.reduce((s, q) => s + d.kl[p][q] * ul[q], 0));
      lib.forEach((p, a) => (ul[p] = lib.reduce((s, _, b) => s + inv[a][b] * rhs[b], 0)));
    }
    const ext = mv(d.kl, ul).map((v, k) => v - d.feq[k]);
    if (d.arm) {
      // En armaduras la fuerza transversal se reparte como reacción simple
      ext[1] = -d.feq[1];
      ext[4] = -d.feq[4];
      ext[2] = ext[5] = 0;
    }
    return {
      L: d.L,
      c: d.c,
      s: d.s,
      extremos: ext,
      diagrama: diagrama(d.L, ext, d.cl, ul, d.e, puntosPorElemento),
      kLocal: d.kl,
      T: d.T,
      kGlobal: d.kg,
      fEquivLocal: d.feq,
    };
  });

  return {
    desplazamientos: m.nodos.map((_, n) => [u[3 * n], u[3 * n + 1], u[3 * n + 2]]),
    reacciones,
    elementos,
    K,
    F,
    libres,
    restringidos,
    girosAuto,
  };
}

/** Fuerzas internas en la sección x (con cargas a la izquierda incluidas si x > a, o x ≥ a cuando 'derecha'). */
export function fuerzasEn(x: number, ext: number[], cl: CargaLocal, derecha = false) {
  let N = -ext[0];
  let V = ext[1];
  let M = -ext[2] + ext[1] * x;
  for (const t of cl.trapecios) {
    const b = Math.min(t.b, x);
    if (b <= t.a) continue;
    N -= gauss5((z) => interp(t, t.px1, t.px2, z), t.a, b);
    V += gauss5((z) => interp(t, t.py1, t.py2, z), t.a, b);
    M += gauss5((z) => interp(t, t.py1, t.py2, z) * (x - z), t.a, b);
  }
  for (const p of cl.puntuales) {
    if (p.a < x || (derecha && p.a <= x)) {
      N -= p.px;
      V += p.py;
      M += p.py * (x - p.a);
    }
  }
  for (const mm of cl.momentos) if (mm.a < x || (derecha && mm.a <= x)) M -= mm.M;
  return { N, V, M };
}

function diagrama(
  L: number,
  ext: number[],
  cl: CargaLocal,
  ul: number[],
  e: Elemento,
  n: number,
): PuntoDiagrama[] {
  const xs = new Set<number>();
  for (let k = 0; k <= n; k++) xs.add((L * k) / n);
  const saltos = new Set<number>();
  for (const p of [...cl.puntuales, ...cl.momentos]) if (p.a > 0 && p.a < L) saltos.add(p.a);
  for (const t of cl.trapecios) [t.a, t.b].forEach((v) => v > 0 && v < L && xs.add(v));
  saltos.forEach((v) => xs.add(v));
  const orden = [...xs].sort((a, b) => a - b);
  const pts: { x: number; N: number; V: number; M: number }[] = [];
  for (const x of orden) {
    if (saltos.has(x)) {
      pts.push({ x, ...fuerzasEn(x, ext, cl, false) });
      pts.push({ x, ...fuerzasEn(x, ext, cl, true) });
    } else pts.push({ x, ...fuerzasEn(x, ext, cl, x >= L) });
  }
  // Integración de curvatura (M/EI) y deformación axial (N/EA) con corrección para cumplir u, v en los extremos.
  const EI = e.E * e.I;
  const EA = e.E * e.A;
  const sub: { x: number; M: number; N: number }[] = [];
  const fino = Math.max(4 * n, 200);
  const xsF = new Set<number>(orden);
  for (let k = 0; k <= fino; k++) xsF.add((L * k) / fino);
  for (const x of [...xsF].sort((a, b) => a - b)) {
    const f = fuerzasEn(x, ext, cl, saltos.has(x));
    sub.push({ x, M: f.M, N: f.N });
  }
  const th = [0];
  const D = [0];
  const ua = [0];
  for (let k = 1; k < sub.length; k++) {
    const h = sub[k].x - sub[k - 1].x;
    const kp = e.armadura ? 0 : sub[k - 1].M / EI;
    const kq = e.armadura ? 0 : sub[k].M / EI;
    th.push(th[k - 1] + ((kp + kq) * h) / 2);
    D.push(D[k - 1] + th[k - 1] * h + ((2 * kp + kq) * h * h) / 6);
    ua.push(ua[k - 1] + ((sub[k - 1].N + sub[k].N) * h) / (2 * EA));
  }
  const last = sub.length - 1;
  const cv = (ul[4] - ul[1] - D[last]) / L;
  const cu = (ul[3] - ul[0] - ua[last]) / L;
  const desp = (x: number) => {
    let k = sub.findIndex((p) => p.x >= x - 1e-9);
    if (k < 0) k = last;
    return { v: ul[1] + cv * x + D[k], u: ul[0] + cu * x + ua[k] };
  };
  return pts.map((p) => ({ ...p, ...desp(p.x) }));
}

/** Fuerzas internas (N, V, M) del elemento e en la abscisa local x, para un modelo ya analizado. */
export function fuerzasInternas(
  m: ModeloPortico,
  r: ResultadoPortico,
  e: number,
  x: number,
  derecha = false,
) {
  const el = r.elementos[e];
  const cl = cargasLocales(m, e, el.L, el.c, el.s);
  return fuerzasEn(x, el.extremos, cl, derecha);
}
