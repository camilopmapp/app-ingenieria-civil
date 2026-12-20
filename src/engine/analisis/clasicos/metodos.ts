/**
 * Módulos 2.1 (Cross), 2.2 (Kani) y 2.3 (pendiente-deflexión) para vigas continuas y pórticos sin
 * desplazamiento lateral. Referencias: Hibbeler, "Análisis estructural", caps. 11 y 12; Kani, "Cálculo de
 * pórticos de varios pisos"; McCormac, "Análisis de estructuras", cap. de distribución de momentos.
 */
import { resolver } from '../../numerico/lineal';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import {
  cargaTotal,
  efectoCargas,
  extremos,
  isostatica,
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

/**
 * Módulo 2.6 — Ecuación de los tres momentos (Clapeyron) para vigas continuas, con asentamientos de apoyos.
 * M_{n−1}L_n/I_n + 2M_n(L_n/I_n + L_{n+1}/I_{n+1}) + M_{n+1}L_{n+1}/I_{n+1}
 *   = −6A_n ā_n/(I_n L_n) − 6A_{n+1} b̄_{n+1}/(I_{n+1}L_{n+1}) + 6E[(δ_n − δ_{n−1})/L_n + (δ_n − δ_{n+1})/L_{n+1}]
 * con momentos de viga (positivos si traccionan la fibra inferior) y δ positivo hacia abajo. Se escribe con EI
 * por tramo (equivalente a E constante). Empotramiento: tramo ficticio de longitud cero (Beer y Johnston;
 * Timoshenko, "Resistencia de materiales").
 */
export function calcularTresMomentos(m: ModeloClasico): Resultado<ValoresClasico> {
  validarClasico(m);
  const v = new Validador();
  const orden = m.barras.every(
    (b, k) =>
      b.i === k &&
      b.j === k + 1 &&
      Math.abs(m.nodos[b.i].y - m.nodos[b.j].y) < 1e-9 &&
      m.nodos[b.j].x > m.nodos[b.i].x,
  );
  v.condicion(
    orden && m.nodos.length === m.barras.length + 1,
    'La ecuación de los tres momentos se aplica a vigas continuas: nudos ordenados de izquierda a derecha y barra k entre los nudos k y k + 1.',
  );
  v.condicion(
    m.nodos.every((nd) => nd.apoyo !== 'nudo'),
    'En la viga, cada nudo debe ser un apoyo (articulado o empotrado) o el extremo libre de un voladizo.',
  );
  v.lanzar();
  const t = new Traza();
  const N = m.nodos.length;
  const L = m.barras.map((b) => longitud(m, b));
  const EI = m.barras.map((b) => b.EI);
  const d = m.nodos.map((nd) => nd.asentamiento ?? 0);
  // Términos de carga 6Aā/L (desde la izquierda) y 6Ab̄/L (desde la derecha) por integración del momento isostático
  // Se integra por tramos entre las abscisas de carga (el momento isostático es a lo sumo cuadrático en cada uno, de modo
  // que Gauss-Legendre de 3 puntos es exacto y no se evalúa sobre la discontinuidad de un par aplicado).
  const GP = [-Math.sqrt(3 / 5), 0, Math.sqrt(3 / 5)];
  const GW = [5 / 9, 8 / 9, 5 / 9];
  const terminos = m.barras.map((b, k) => {
    const l = L[k];
    const cortes = new Set<number>([0, l]);
    for (const c of b.cargas) {
      if (c.tipo === 'uniforme') {
        cortes.add(Math.min(Math.max(c.a ?? 0, 0), l));
        cortes.add(Math.min(Math.max(c.b ?? l, 0), l));
      } else cortes.add(Math.min(Math.max(c.a, 0), l));
    }
    const xs = [...cortes].sort((p, q) => p - q);
    let izq = 0;
    let der = 0;
    for (let s = 0; s + 1 < xs.length; s++) {
      const [x0, x1] = [xs[s], xs[s + 1]];
      const h = (x1 - x0) / 2;
      if (h <= 0) continue;
      GP.forEach((g, q) => {
        const x = x0 + h * (1 + g);
        const M0 = isostatica(l, b.cargas, x).M;
        izq += GW[q] * h * M0 * x;
        der += GW[q] * h * M0 * (l - x);
      });
    }
    return { a: (6 * izq) / l, b: (6 * der) / l };
  });
  t.seccion('Términos de carga', 'Ecuación de Clapeyron');
  terminos.forEach((tc, k) =>
    t.valor(
      `Tramo ${k + 1}: 6Aā/L y 6Ab̄/L`,
      tc.a / 1e9,
      'kN·m²',
      '\\frac{6A\\bar a}{L},\\ \\frac{6A\\bar b}{L}',
      `${n(tc.a / 1e9, 3)},\\ ${n(tc.b / 1e9, 3)}`,
    ),
  );
  // Momentos conocidos: extremos articulados (0) y apoyos de voladizo (isostático)
  const conocido: (number | null)[] = m.nodos.map((nd) =>
    nd.apoyo === 'articulado' ? null : nd.apoyo === 'libre' ? 0 : null,
  );
  const voladizo = (k: number) =>
    m.nodos[m.barras[k].i].apoyo === 'libre' || m.nodos[m.barras[k].j].apoyo === 'libre';
  m.barras.forEach((b, k) => {
    if (!voladizo(k)) return;
    const tipI = m.nodos[b.i].apoyo === 'libre';
    const SL = efectoCargas(L[k], b.cargas, L[k]);
    const W = cargaTotal(L[k], b.cargas, L[k]);
    if (tipI) conocido[b.j] = -SL;
    else conocido[b.i] = SL - W * L[k];
  });
  // Extremos articulados sin voladizo: M = 0
  [0, N - 1].forEach((k) => {
    if (m.nodos[k].apoyo === 'articulado' && conocido[k] === null) conocido[k] = 0;
  });
  const inc = conocido.map((c, k) => (c === null ? k : -1)).filter((k) => k >= 0);
  const idx = new Map(inc.map((k, q) => [k, q]));
  const A = inc.map(() => inc.map(() => 0));
  const rhs = inc.map(() => 0);
  const coef = (nodo: number, q: number, c: number) => {
    const r = idx.get(nodo);
    if (r !== undefined) A[q][r] += c;
    else rhs[q] -= c * (conocido[nodo] ?? 0);
  };
  t.seccion('Ecuaciones de los tres momentos', 'Clapeyron');
  inc.forEach((k, q) => {
    const izq = k - 1; // tramo a la izquierda (índice de barra)
    const der = k; // tramo a la derecha
    const tieneIzq = izq >= 0 && !voladizo(izq);
    const tieneDer = der < m.barras.length && !voladizo(der);
    if (tieneIzq) {
      coef(k - 1, q, L[izq] / EI[izq]);
      coef(k, q, (2 * L[izq]) / EI[izq]);
      rhs[q] += -terminos[izq].a / EI[izq] + (6 * (d[k] - d[k - 1])) / L[izq];
    }
    if (tieneDer) {
      coef(k + 1, q, L[der] / EI[der]);
      coef(k, q, (2 * L[der]) / EI[der]);
      rhs[q] += -terminos[der].b / EI[der] + (6 * (d[k] - d[k + 1])) / L[der];
    }
    // Voladizos adyacentes: su momento ya está en `conocido` del propio nudo, que no es incógnita.
    t.valor(
      `Ecuación en el apoyo ${k + 1}`,
      rhs[q],
      '1/mm',
      `\\sum c_j M_j = ${n(rhs[q], 6)}`,
      A[q]
        .map((c, r) => (c ? `${n(c * 1e6, 4)}\\times10^{-6}\\,M_{${inc[r] + 1}}` : ''))
        .filter(Boolean)
        .join(' + '),
    );
  });
  const sol = inc.length ? resolver(A, rhs) : [];
  const Mv = m.nodos.map((_, k) => (idx.has(k) ? sol[idx.get(k)!] : (conocido[k] ?? 0)));
  Mv.forEach((x, k) => t.valor(`Momento en el apoyo ${k + 1}`, x / 1e6, 'kN·m', 'M_n', undefined));
  // A momentos horarios en extremos: en i, M_ij = M_int(i); en j, M_ji = −M_int(j)
  const ex = extremos(m);
  const M = ex.map((e) => (e.extremo === 'i' ? Mv[e.nodo] : -Mv[e.nodo]));
  return t.resultado({ ...cerrar(t, m, ex, M), iteraciones: [], ciclos: 0 });
}
