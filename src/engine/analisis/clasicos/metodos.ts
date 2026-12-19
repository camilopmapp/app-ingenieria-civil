/**
 * Módulos 2.1 (Cross), 2.2 (Kani) y 2.3 (pendiente-deflexión) para vigas continuas y pórticos sin
 * desplazamiento lateral. Referencias: Hibbeler, "Análisis estructural", caps. 11 y 12; Kani, "Cálculo de
 * pórticos de varios pisos"; McCormac, "Análisis de estructuras", cap. de distribución de momentos.
 */
import { resolver } from '../../numerico/lineal';
import { Traza, n, type Resultado } from '../../traza';
import {
  extremos,
  longitud,
  nudoLibre,
  posproceso,
  reaccionesViga,
  validarClasico,
  type Extremo,
  type ModeloClasico,
  type ResultadoBarraClasica,
} from './modelo';

export interface ValoresClasico {
  extremos: Extremo[];
  /** Momentos finales [M_ij, M_ji] por barra, horario positivo. */
  momentos: [number, number][];
  barras: ResultadoBarraClasica[];
  reacciones: number[] | null;
  /** Tabla de iteraciones (Cross: filas de distribución y transporte; Kani: momentos de giro por ciclo). */
  iteraciones: { etiqueta: string; valores: number[] }[];
  ciclos: number;
  giros?: number[]; // pendiente-deflexión: θ por nudo (rad)
}

const tolerancia = (ex: Extremo[]) => 1e-9 * Math.max(1, ...ex.map((e) => Math.abs(e.MEP)));

function cerrar(
  t: Traza,
  m: ModeloClasico,
  ex: Extremo[],
  M: number[],
): Omit<ValoresClasico, 'iteraciones' | 'ciclos'> {
  const momentos = m.barras.map((_, k) => [M[2 * k], M[2 * k + 1]] as [number, number]);
  t.seccion('Equilibrio de los nudos', 'Hibbeler, cap. 12');
  m.nodos.forEach((nd, k) => {
    if (!nudoLibre(nd)) return;
    const suma = ex.reduce((s, e, q) => (e.nodo === k ? s + M[q] : s), 0) - (nd.M ?? 0);
    t.verificar(
      `Nudo ${k + 1}: ΣM extremos = momento externo`,
      Math.abs(suma) / 1e6,
      '<=',
      (1e-6 * Math.max(1, ...M.map(Math.abs))) / 1e6 + 1e-9,
      'kN·m',
    );
  });
  const barras = posproceso(m, momentos);
  barras.forEach((b, k) =>
    t.valor(
      `Barra ${k + 1}: momentos finales M_ij / M_ji`,
      b.Mi / 1e6,
      'kN·m',
      'M_{ij},\\ M_{ji}',
      `${n(b.Mi / 1e6, 3)} \\ / \\ ${n(b.Mj / 1e6, 3)}\\ \\text{kN·m}`,
    ),
  );
  return { extremos: ex, momentos, barras, reacciones: reaccionesViga(m, barras) };
}

function datosIniciales(t: Traza, m: ModeloClasico, ex: Extremo[]) {
  t.seccion('Rigideces, factores de distribución y momentos de empotramiento', 'Hibbeler, cap. 12');
  ex.forEach((e) =>
    t.valor(
      `Barra ${e.barra + 1}, extremo en nudo ${e.nodo + 1}: FD = ${n(e.FD, 4)}`,
      e.MEP / 1e6,
      'kN·m',
      'K = \\frac{4EI}{L},\\ FD = \\frac{K}{\\sum K},\\ MEP',
      `K = ${n(e.K / 1e6, 2)}\\ \\text{kN·m/rad},\\ L = ${n(longitud(m, m.barras[e.barra]) / 1000, 3)}\\ \\text{m}`,
    ),
  );
}

export function calcularCross(m: ModeloClasico, maxCiclos = 200): Resultado<ValoresClasico> {
  validarClasico(m);
  const t = new Traza();
  const ex = extremos(m);
  datosIniciales(t, m, ex);
  t.seccion('Distribución de momentos (Cross)', 'Hibbeler, sec. 12.2');
  const M = ex.map((e) => e.MEP);
  const iteraciones: ValoresClasico['iteraciones'] = [{ etiqueta: 'MEP', valores: [...M] }];
  const tol = tolerancia(ex);
  let ciclos = 0;
  for (; ciclos < maxCiclos; ciclos++) {
    const dist = ex.map(() => 0);
    let maxDes = 0;
    m.nodos.forEach((nd, k) => {
      if (!nudoLibre(nd)) return;
      const des = ex.reduce((s, e, q) => (e.nodo === k ? s + M[q] : s), 0) - (nd.M ?? 0);
      maxDes = Math.max(maxDes, Math.abs(des));
      ex.forEach((e, q) => {
        if (e.nodo === k) dist[q] = -des * e.FD;
      });
    });
    if (maxDes <= tol) break;
    dist.forEach((d, q) => (M[q] += d));
    const trans = ex.map(() => 0);
    ex.forEach((e, q) => {
      if (dist[q] === 0) return;
      const r = ex.findIndex((o) => o.barra === e.barra && o.nodo === e.lejano && o !== e);
      trans[r] += e.FT * dist[q];
    });
    trans.forEach((d, q) => (M[q] += d));
    iteraciones.push(
      { etiqueta: `Dist. ${ciclos + 1}`, valores: dist },
      { etiqueta: `Transp. ${ciclos + 1}`, valores: trans },
    );
  }
  iteraciones.push({ etiqueta: 'Final', valores: [...M] });
  t.valor('Ciclos de distribución hasta el equilibrio', ciclos, '', '\\text{desbalance} < 10^{-9}\\max|MEP|');
  t.verificar('Convergencia del método', ciclos, '<', maxCiclos, 'ciclos');
  return t.resultado({ ...cerrar(t, m, ex, M), iteraciones, ciclos });
}

export function calcularKani(m: ModeloClasico, maxCiclos = 200): Resultado<ValoresClasico> {
  validarClasico(m);
  const t = new Traza();
  const ex = extremos(m);
  datosIniciales(t, m, ex);
  t.seccion('Iteración de Kani (sin desplazamiento de nudos)', 'Kani; McCormac');
  t.nota("Factor de giro μ_ij = −½·FD_ij. Momento de giro M'_ij = μ_ij (ΣMEP_i − M_ext + Σ M'_ji).");
  const giro = ex.map(() => 0);
  const iteraciones: ValoresClasico['iteraciones'] = [];
  const tol = tolerancia(ex);
  let ciclos = 0;
  for (; ciclos < maxCiclos; ciclos++) {
    let cambio = 0;
    m.nodos.forEach((nd, k) => {
      if (!nudoLibre(nd)) return;
      const suma =
        ex.reduce((s, e) => (e.nodo === k ? s + e.MEP : s), 0) -
        (nd.M ?? 0) +
        ex.reduce((s, e) => {
          if (e.nodo !== k || e.K === 0) return s;
          const r = ex.findIndex((o) => o.barra === e.barra && o.nodo === e.lejano && o !== e);
          return s + giro[r];
        }, 0);
      ex.forEach((e, q) => {
        if (e.nodo !== k) return;
        const nuevo = -0.5 * e.FD * suma;
        cambio = Math.max(cambio, Math.abs(nuevo - giro[q]));
        giro[q] = nuevo;
      });
    });
    iteraciones.push({ etiqueta: `Ciclo ${ciclos + 1}`, valores: [...giro] });
    if (cambio <= tol) break;
  }
  const M = ex.map((e, q) => {
    if (e.K === 0) return e.MEP;
    const r = ex.findIndex((o) => o.barra === e.barra && o.nodo === e.lejano && o !== e);
    return e.MEP + 2 * giro[q] + giro[r];
  });
  t.valor('Ciclos hasta la convergencia', ciclos + 1, '', "M_{ij} = MEP_{ij} + 2M'_{ij} + M'_{ji}");
  t.verificar('Convergencia del método', ciclos, '<', maxCiclos, 'ciclos');
  return t.resultado({ ...cerrar(t, m, ex, M), iteraciones, ciclos: ciclos + 1 });
}

export function calcularPendienteDeflexion(m: ModeloClasico): Resultado<ValoresClasico> {
  validarClasico(m);
  const t = new Traza();
  const ex = extremos(m);
  datosIniciales(t, m, ex);
  t.seccion('Ecuaciones de pendiente-deflexión', 'Hibbeler, sec. 11.3');
  const libres = m.nodos.map((nd, k) => (nudoLibre(nd) ? k : -1)).filter((k) => k >= 0);
  const idx = new Map(libres.map((k, q) => [k, q]));
  t.nota(
    'M_ij = (2EI/L)(2θ_i + θ_j) + MEP_ij; giros de los nudos libres como incógnitas; sin desplazamiento relativo de los extremos (ψ = 0).',
  );
  const A = libres.map(() => libres.map(() => 0));
  const b = libres.map((k) => m.nodos[k].M ?? 0);
  ex.forEach((e) => {
    const q = idx.get(e.nodo);
    if (q === undefined) return;
    b[q] -= e.MEP;
    if (e.K === 0) return;
    const k2 = e.K / 2; // 2EI/L
    A[q][q] += 2 * k2;
    const r = idx.get(e.lejano);
    if (r !== undefined) A[q][r] += k2;
  });
  libres.forEach((k, q) => {
    const terminos = A[q]
      .map((c, r) => (c !== 0 ? `${n(c / 1e6, 1)}\\,\\theta_{${libres[r] + 1}}` : ''))
      .filter(Boolean)
      .join(' + ');
    t.valor(`Nudo ${k + 1}: ΣM = 0`, b[q] / 1e6, 'kN·m', `${terminos} = ${n(b[q] / 1e6, 3)}`, undefined);
  });
  const th = libres.length ? resolver(A, b) : [];
  const giros = m.nodos.map((_, k) => (idx.has(k) ? th[idx.get(k)!] : 0));
  libres.forEach((k) => t.valor(`Giro del nudo ${k + 1}`, giros[k], 'rad', '\\theta', undefined));
  const M = ex.map((e) => (e.K === 0 ? e.MEP : (e.K / 2) * (2 * giros[e.nodo] + giros[e.lejano]) + e.MEP));
  return t.resultado({ ...cerrar(t, m, ex, M), iteraciones: [], ciclos: 0, giros });
}
