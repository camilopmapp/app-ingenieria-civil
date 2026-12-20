/**
 * Módulo 2.14 — Método matricial de rigidez paso a paso (didáctico) para pórticos y armaduras planas.
 * Muestra la numeración de grados de libertad, la matriz local k', la transformación T, la matriz global de cada
 * elemento K = Tᵀk'T, el ensamblaje, la partición, la solución, las reacciones y las fuerzas en los extremos.
 * El cálculo se hace aquí de forma explícita y se compara con el motor general `portico2d`.
 * Referencias: Kassimali, "Matrix Analysis of Structures", 2.ª ed., caps. 3, 5 y 6; Hibbeler, "Análisis
 * estructural", caps. 14–16. Unidades internas: N, mm, rad. La traza muestra las matrices en kN y m.
 */
import { multiplicar, multVector, resolver, transponer, type Matriz } from '../../numerico/lineal';
import { Traza, n, type Resultado } from '../../traza';
import { ErrorEntrada } from '../../validacion';
import {
  analizarPortico,
  cargasEquivalentes,
  cargasLocales,
  rigidezLocal,
  transformacion,
  validarModelo,
  type ModeloPortico,
} from '../portico2d';

export interface PasoElemento {
  L: number;
  c: number;
  s: number;
  /** Números de código (g.d.l. globales, base 0) de los extremos i y j. */
  codigos: number[];
  kLocal: Matriz;
  T: Matriz;
  kGlobal: Matriz;
  /** Cargas nodales equivalentes en ejes locales y globales. */
  fEqLocal: number[];
  fEqGlobal: number[];
  uLocal: number[];
  /** Fuerzas en los extremos en ejes locales: f' = k'u' − f'eq. */
  fLocal: number[];
}

export interface ValoresMatricial {
  ndof: number;
  libres: number[];
  restringidos: number[];
  elementos: PasoElemento[];
  K: Matriz;
  /** Vector de cargas nodales (directas + equivalentes). */
  F: number[];
  Kff: Matriz;
  Kfr: Matriz;
  Krf: Matriz;
  Krr: Matriz;
  u: number[];
  /** Reacciones en los g.d.l. restringidos (y fuerzas de resortes). */
  R: number[];
  asimetria: number;
  difRigidez: number;
}

/** Tipo de g.d.l.: 0 y 1 traslación, 2 giro. */
const esGiro = (g: number) => g % 3 === 2;
/** Factores de presentación a kN y m. */
const fK = (p: number, q: number) => (esGiro(p) ? 1e-3 : 1) * (esGiro(q) ? 1e-3 : 1);
const fF = (p: number) => (esGiro(p) ? 1e-6 : 1e-3);
const fU = (p: number) => (esGiro(p) ? 1 : 1e-3);

function latexMatriz(A: Matriz, filas: number[], cols: number[], f: (p: number, q: number) => number) {
  const cuerpo = A.map((fila, a) => fila.map((x, b) => n(x * f(filas[a], cols[b]), 4)).join(' & ')).join(
    ' \\\\ ',
  );
  return `\\begin{bmatrix} ${cuerpo} \\end{bmatrix}`;
}
const latexVector = (v: number[], gl: number[], f: (p: number) => number) =>
  `\\begin{Bmatrix} ${v.map((x, k) => n(x * f(gl[k]), 5)).join(' \\\\ ')} \\end{Bmatrix}`;

const LIMITE_TRAZA = 18;

export function calcularMatricial(m: ModeloPortico): Resultado<ValoresMatricial> {
  validarModelo(m);
  if (m.elementos.some((e) => !e.armadura && (e.articI || e.articJ)))
    throw new ErrorEntrada([
      'El módulo didáctico no admite articulaciones internas en elementos de pórtico; use elementos de armadura o el módulo de pórticos.',
    ]);
  const soloArmadura = (k: number) => !m.elementos.some((e) => !e.armadura && (e.i === k || e.j === k));
  const momentoEnArmadura = m.cargasNodales.findIndex((q) => Math.abs(q.m) > 0 && soloArmadura(q.nodo));
  if (momentoEnArmadura >= 0)
    throw new ErrorEntrada([
      `Carga nodal ${momentoEnArmadura + 1}: un momento en el nudo ${m.cargasNodales[momentoEnArmadura].nodo + 1}, al que solo llegan barras de armadura, no tiene rigidez que lo resista.`,
    ]);
  const t = new Traza();
  const nn = m.nodos.length;
  const ndof = 3 * nn;
  const gl = (k: number) => [...Array(k).keys()];

  t.seccion('1. Numeración de grados de libertad', 'Kassimali, sec. 3.2');
  t.paso({
    descripcion:
      'Cada nudo n tiene tres g.d.l. globales: 3n−2 (desplazamiento X), 3n−1 (desplazamiento Y) y 3n (giro). ' +
      'Unidades de la traza: kN, m y rad.',
  });

  // Restricciones e impuestos
  const restr = new Array<boolean>(ndof).fill(false);
  const impuesto = new Array<number>(ndof).fill(0);
  const resorte = new Array<number>(ndof).fill(0);
  for (const a of m.apoyos) {
    const b = 3 * a.nodo;
    ([a.ux, a.uy, a.rz] as boolean[]).forEach((r, k) => {
      if (r) {
        restr[b + k] = true;
        impuesto[b + k] = [a.dx, a.dy, a.dr][k] ?? 0;
      } else resorte[b + k] += [a.kx, a.ky, a.kr][k] ?? 0;
    });
  }
  // En nudos donde solo llegan barras de armadura, el giro no tiene rigidez: se restringe.
  for (let k = 0; k < nn; k++) {
    if (soloArmadura(k)) restr[3 * k + 2] = true;
  }
  const libres = gl(ndof).filter((p) => !restr[p]);
  const restringidos = gl(ndof).filter((p) => restr[p]);
  t.paso({
    descripcion: `G.d.l. libres (${libres.length}): ${libres.map((p) => p + 1).join(', ') || 'ninguno'}`,
  });
  t.paso({
    descripcion: `G.d.l. restringidos (${restringidos.length}): ${restringidos.map((p) => p + 1).join(', ')}`,
  });

  // Elementos
  const K: Matriz = Array.from({ length: ndof }, () => new Array<number>(ndof).fill(0));
  const F = new Array<number>(ndof).fill(0);
  const pasos: PasoElemento[] = m.elementos.map((e, k) => {
    const ni = m.nodos[e.i];
    const nj = m.nodos[e.j];
    const L = Math.hypot(nj.x - ni.x, nj.y - ni.y);
    const c = (nj.x - ni.x) / L;
    const s = (nj.y - ni.y) / L;
    const arm = !!e.armadura;
    const kLocal = rigidezLocal(e.E, e.A, e.I, L, arm);
    const T = transformacion(c, s);
    const kGlobal = multiplicar(transponer(T), multiplicar(kLocal, T));
    const fEqLocal = cargasEquivalentes(cargasLocales(m, k, L, c, s), L, arm);
    const fEqGlobal = multVector(transponer(T), fEqLocal);
    const codigos = [3 * e.i, 3 * e.i + 1, 3 * e.i + 2, 3 * e.j, 3 * e.j + 1, 3 * e.j + 2];
    codigos.forEach((p, a) => {
      F[p] += fEqGlobal[a];
      codigos.forEach((q, b) => (K[p][q] += kGlobal[a][b]));
    });
    t.seccion(`2.${k + 1}. Elemento ${k + 1} (nudos ${e.i + 1} → ${e.j + 1}${arm ? ', armadura' : ''})`);
    t.paso({
      descripcion: 'Longitud y cosenos directores',
      formula: 'L = \\sqrt{\\Delta x^2 + \\Delta y^2},\\quad c = \\Delta x/L,\\quad s = \\Delta y/L',
      sustitucion: `L = ${n(L / 1000, 4)}\\ \\text{m},\\ c = ${n(c, 4)},\\ s = ${n(s, 4)}`,
    });
    t.paso({ descripcion: `Números de código: ${codigos.map((p) => p + 1).join(', ')}` });
    t.paso({
      descripcion: 'Matriz de rigidez local k′',
      formula: `k' = ${latexMatriz(kLocal, [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], fK)}`,
    });
    t.paso({
      descripcion: 'Matriz de transformación T',
      formula: `T = ${latexMatriz(T, [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], () => 1)}`,
    });
    t.paso({
      descripcion: 'Matriz de rigidez global del elemento',
      formula: `K_e = T^T k' T = ${latexMatriz(kGlobal, codigos, codigos, fK)}`,
    });
    if (fEqLocal.some((x) => Math.abs(x) > 0))
      t.paso({
        descripcion:
          'Cargas nodales equivalentes de las cargas en el elemento (opuestas a las de empotramiento)',
        formula: `F_e = T^T f'_{eq} = ${latexVector(fEqGlobal, codigos, fF)}`,
      });
    return {
      L,
      c,
      s,
      codigos,
      kLocal,
      T,
      kGlobal,
      fEqLocal,
      fEqGlobal,
      uLocal: [],
      fLocal: [],
    };
  });
  for (const q of m.cargasNodales) {
    F[3 * q.nodo] += q.fx;
    F[3 * q.nodo + 1] += q.fy;
    F[3 * q.nodo + 2] += q.m;
  }
  resorte.forEach((k, p) => (K[p][p] += k));

  t.seccion('3. Ensamblaje de la matriz de rigidez y del vector de cargas', 'Kassimali, sec. 3.7');
  t.paso({
    descripcion:
      'Cada término de K_e se suma en la fila y columna indicadas por los números de código. Los resortes se suman en la diagonal.',
  });
  if (ndof <= LIMITE_TRAZA) {
    t.paso({
      descripcion: 'Matriz de rigidez de la estructura',
      formula: `K = ${latexMatriz(K, gl(ndof), gl(ndof), fK)}`,
    });
    t.paso({ descripcion: 'Vector de cargas', formula: `F = ${latexVector(F, gl(ndof), fF)}` });
  } else
    t.nota(
      `La estructura tiene ${ndof} g.d.l.; las matrices completas se muestran en las tablas de resultados.`,
    );

  // Simetría
  let maxK = 0;
  let asim = 0;
  for (let p = 0; p < ndof; p++)
    for (let q = 0; q < ndof; q++) {
      maxK = Math.max(maxK, Math.abs(K[p][q]));
      asim = Math.max(asim, Math.abs(K[p][q] - K[q][p]));
    }
  const asimetria = maxK ? asim / maxK : 0;

  // Partición
  const sub = (fs: number[], cs: number[]) => fs.map((p) => cs.map((q) => K[p][q]));
  const Kff = sub(libres, libres);
  const Kfr = sub(libres, restringidos);
  const Krf = sub(restringidos, libres);
  const Krr = sub(restringidos, restringidos);
  t.seccion('4. Partición y solución', 'Kassimali, sec. 3.8');
  t.paso({
    descripcion: 'Partición en g.d.l. libres (f) y restringidos (r)',
    formula:
      '\\begin{Bmatrix} F_f \\\\ F_r + R \\end{Bmatrix} = \\begin{bmatrix} K_{ff} & K_{fr} \\\\ K_{rf} & K_{rr} \\end{bmatrix} \\begin{Bmatrix} u_f \\\\ u_r \\end{Bmatrix} \\;\\Rightarrow\\; u_f = K_{ff}^{-1}(F_f - K_{fr}u_r)',
  });
  if (libres.length <= LIMITE_TRAZA && libres.length)
    t.paso({ descripcion: 'Submatriz K_ff', formula: `K_{ff} = ${latexMatriz(Kff, libres, libres, fK)}` });
  const ur = restringidos.map((p) => impuesto[p]);
  if (ur.some((x) => x !== 0))
    t.paso({
      descripcion: 'Desplazamientos impuestos u_r',
      formula: `u_r = ${latexVector(ur, restringidos, fU)}`,
    });
  const rhs = libres.map((p, a) => F[p] - Kfr[a].reduce((s, k, b) => s + k * ur[b], 0));
  let uf: number[] = [];
  if (libres.length) {
    try {
      uf = resolver(Kff, rhs);
    } catch {
      throw new ErrorEntrada(['La matriz K_ff es singular: la estructura es inestable o le faltan apoyos.']);
    }
    if (!uf.every(Number.isFinite) || Math.max(...uf.map(Math.abs)) > 1e12)
      throw new ErrorEntrada(['La matriz K_ff es singular: la estructura es inestable o le faltan apoyos.']);
  }
  const u = impuesto.slice();
  libres.forEach((p, a) => (u[p] = uf[a]));
  if (libres.length && libres.length <= LIMITE_TRAZA)
    t.paso({
      descripcion: 'Desplazamientos de los g.d.l. libres (m y rad)',
      formula: `u_f = ${latexVector(uf, libres, fU)}`,
    });

  // Reacciones: R = K_rf u_f + K_rr u_r − F_r (más fuerzas de resortes en g.d.l. libres)
  const R = new Array<number>(ndof).fill(0);
  restringidos.forEach((p) => (R[p] = K[p].reduce((s, k, q) => s + k * u[q], 0) - F[p]));
  libres.forEach((p) => {
    if (resorte[p]) R[p] = -resorte[p] * u[p];
  });
  t.seccion('5. Reacciones');
  t.paso({
    descripcion: 'Reacciones en los g.d.l. restringidos (kN y kN·m)',
    formula: `R = K_{rf}u_f + K_{rr}u_r - F_r = ${latexVector(
      restringidos.map((p) => R[p]),
      restringidos,
      fF,
    )}`,
  });

  // Fuerzas en los extremos
  t.seccion('6. Fuerzas en los extremos de los elementos', 'Kassimali, sec. 3.9');
  t.paso({ descripcion: 'Para cada elemento', formula: "u' = T\\,u_e,\\qquad f' = k'u' - f'_{eq}" });
  pasos.forEach((p, k) => {
    p.uLocal = multVector(
      p.T,
      p.codigos.map((g) => u[g]),
    );
    p.fLocal = multVector(p.kLocal, p.uLocal).map((x, a) => x - p.fEqLocal[a]);
    if (m.elementos[k].armadura) {
      // Componente transversal de cargas en barras de armadura: reacción simple en los extremos
      p.fLocal[1] = -p.fEqLocal[1];
      p.fLocal[4] = -p.fEqLocal[4];
      p.fLocal[2] = p.fLocal[5] = 0;
    }
    t.paso({
      descripcion: `Elemento ${k + 1}: [Nᵢ, Vᵢ, Mᵢ, Nⱼ, Vⱼ, Mⱼ] en ejes locales (kN y kN·m)`,
      formula: `f'_{${k + 1}} = ${latexVector(p.fLocal, [0, 1, 2, 3, 4, 5], fF)}`,
    });
  });

  // Comprobaciones
  t.seccion('7. Comprobaciones');
  t.verificar('Simetría de K: máx |Kij − Kji| / máx |K|', asimetria, '<=', 1e-12, '');
  let Fx = 0;
  let Fy = 0;
  let Mo = 0;
  // Cargas aplicadas (directas y en elementos, por sus resultantes equivalentes) más reacciones
  for (let k = 0; k < nn; k++) {
    const { x, y } = m.nodos[k];
    const fx = F[3 * k] + R[3 * k];
    const fy = F[3 * k + 1] + R[3 * k + 1];
    const mz = F[3 * k + 2] + R[3 * k + 2];
    Fx += fx;
    Fy += fy;
    Mo += mz + x * fy - y * fx;
  }
  const escalaF = Math.max(1, ...F.map(Math.abs), ...R.map(Math.abs));
  const escalaM =
    escalaF * Math.max(1, ...m.nodos.map((p) => Math.hypot(p.x, p.y))) +
    Math.max(0, ...F.filter((_, p) => esGiro(p)).map(Math.abs));
  t.verificar('Equilibrio ΣFx = 0 (relativo)', Math.abs(Fx) / escalaF, '<=', 1e-8, '');
  t.verificar('Equilibrio ΣFy = 0 (relativo)', Math.abs(Fy) / escalaF, '<=', 1e-8, '');
  t.verificar('Equilibrio ΣM respecto al origen = 0 (relativo)', Math.abs(Mo) / escalaM, '<=', 1e-8, '');
  // Comparación con el motor general
  const ref = analizarPortico(m, 4);
  const escalaU = Math.max(1e-12, ...u.map(Math.abs));
  const difRigidez = Math.max(...ref.desplazamientos.flat().map((x, p) => Math.abs(x - u[p]))) / escalaU;
  t.verificar(
    'Desplazamientos iguales a los del motor general de pórticos (relativo)',
    difRigidez,
    '<=',
    1e-8,
    '',
  );

  return t.resultado({
    ndof,
    libres,
    restringidos,
    elementos: pasos,
    K,
    F,
    Kff,
    Kfr,
    Krf,
    Krr,
    u,
    R,
    asimetria,
    difRigidez,
  });
}
