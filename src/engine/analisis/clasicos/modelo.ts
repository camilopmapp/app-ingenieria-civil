/**
 * Modelo común de los métodos clásicos (Cross, Kani, pendiente-deflexión) para vigas continuas y pórticos
 * sin desplazamiento lateral de los nudos. Convención de momentos en extremos de barra: horario positivo
 * (convención de Cross, Hibbeler cap. 11 y 12). Cargas transversales a la barra, positivas hacia −y local
 * (hacia abajo en una barra horizontal que va de izquierda a derecha). Unidades internas: N, mm.
 */
import { Validador } from '../../validacion';

export type ApoyoClasico = 'empotrado' | 'articulado' | 'libre' | 'nudo';

export interface NodoClasico {
  x: number;
  y: number;
  apoyo: ApoyoClasico;
  /** Momento externo aplicado en el nudo, horario positivo (N·mm). */
  M?: number;
  /** Asentamiento del apoyo, perpendicular a las barras, positivo hacia abajo (mm). */
  asentamiento?: number;
}

export type CargaClasica =
  | { tipo: 'uniforme'; w: number; a?: number; b?: number } // N/mm entre a y b (por defecto toda la barra)
  | { tipo: 'puntual'; P: number; a: number }
  | { tipo: 'momento'; M: number; a: number }; // horario positivo

export interface BarraClasica {
  i: number;
  j: number;
  EI: number; // N·mm²
  cargas: CargaClasica[];
}

export interface ModeloClasico {
  nodos: NodoClasico[];
  barras: BarraClasica[];
}

export const longitud = (m: ModeloClasico, b: BarraClasica): number =>
  Math.hypot(m.nodos[b.j].x - m.nodos[b.i].x, m.nodos[b.j].y - m.nodos[b.i].y);

/** Momentos de empotramiento perfecto (horario positivo) [M_ij, M_ji] de una barra biempotrada. */
export function momentosEmpotramiento(L: number, cargas: CargaClasica[]): [number, number] {
  let Mi = 0;
  let Mj = 0;
  for (const c of cargas) {
    if (c.tipo === 'puntual') {
      const a = c.a;
      const b = L - a;
      Mi -= (c.P * a * b * b) / (L * L);
      Mj += (c.P * a * a * b) / (L * L);
    } else if (c.tipo === 'momento') {
      const a = c.a;
      const b = L - a;
      // Momento horario M en a: M_ij = M b (2a − b)/L², M_ji = M a (2b − a)/L² (Hibbeler, tabla de FEM)
      Mi += (c.M * b * (2 * a - b)) / (L * L);
      Mj += (c.M * a * (2 * b - a)) / (L * L);
    } else {
      // Integración exacta de una carga uniforme parcial: dM_i = −w x (L−x)²/L² dx, dM_j = w x² (L−x)/L² dx
      const a = c.a ?? 0;
      const b = c.b ?? L;
      const Fi = (x: number) => (L * L * x * x) / 2 - (2 * L * x ** 3) / 3 + x ** 4 / 4;
      const Fj = (x: number) => (L * x ** 3) / 3 - x ** 4 / 4;
      Mi -= (c.w * (Fi(b) - Fi(a))) / (L * L);
      Mj += (c.w * (Fj(b) - Fj(a))) / (L * L);
    }
  }
  return [Mi, Mj];
}

/**
 * Carga concentrada a la izquierda de x. En el extremo x = L se incluyen las cargas aplicadas en a = L (p. ej. la
 * punta de un voladizo), para que el equilibrio de la barra completa las tenga en cuenta.
 */
const aLaIzquierda = (a: number, x: number, L: number) => a < x || (x >= L - 1e-9 && a <= x + 1e-9);

/**
 * S(x): efecto acumulado de las cargas a la izquierda de x sobre el momento interno (convención de vigas):
 * M_int(x) = M0 + V0·x − S(x). Un par horario aplicado aumenta el momento interno a su derecha.
 */
export function efectoCargas(L: number, cargas: CargaClasica[], x: number): number {
  let S = 0;
  for (const c of cargas) {
    if (c.tipo === 'puntual' && aLaIzquierda(c.a, x, L)) S += c.P * (x - c.a);
    else if (c.tipo === 'momento' && aLaIzquierda(c.a, x, L)) S -= c.M;
    else if (c.tipo === 'uniforme') {
      const a = c.a ?? 0;
      const b = c.b ?? L;
      if (x > a) {
        const l = Math.min(x, b) - a;
        S += c.w * l * (x - a - l / 2);
      }
    }
  }
  return S;
}
/** Carga transversal total a la izquierda de x. */
export function cargaTotal(L: number, cargas: CargaClasica[], x: number): number {
  let W = 0;
  for (const c of cargas) {
    if (c.tipo === 'puntual' && aLaIzquierda(c.a, x, L)) W += c.P;
    else if (c.tipo === 'uniforme') {
      const a = c.a ?? 0;
      const b = c.b ?? L;
      if (x > a) W += c.w * (Math.min(x, b) - a);
    }
  }
  return W;
}

/** Momento (convención de vigas, positivo si tracciona la fibra inferior) y cortante de la barra simplemente apoyada. */
export function isostatica(
  L: number,
  cargas: CargaClasica[],
  x: number,
): { M: number; V: number; Ri: number } {
  // Reacción izquierda
  let Ri = 0;
  for (const c of cargas) {
    if (c.tipo === 'puntual') Ri += (c.P * (L - c.a)) / L;
    // Par horario M: ΣM respecto a j → Ri = −M/L
    else if (c.tipo === 'momento') Ri -= c.M / L;
    else {
      const a = c.a ?? 0;
      const b = c.b ?? L;
      Ri += (c.w * (b - a) * (L - (a + b) / 2)) / L;
    }
  }
  let M = Ri * x;
  let V = Ri;
  for (const c of cargas) {
    if (c.tipo === 'puntual' && aLaIzquierda(c.a, x, L)) {
      M -= c.P * (x - c.a);
      V -= c.P;
    } else if (c.tipo === 'momento' && aLaIzquierda(c.a, x, L)) M += c.M;
    else if (c.tipo === 'uniforme') {
      const a = c.a ?? 0;
      const b = c.b ?? L;
      if (x > a) {
        const l = Math.min(x, b) - a;
        M -= c.w * l * (x - a - l / 2);
        V -= c.w * l;
      }
    }
  }
  return { M, V, Ri };
}

export interface Extremo {
  barra: number;
  nodo: number;
  lejano: number;
  extremo: 'i' | 'j';
  K: number; // rigidez a flexión 4EI/L (0 en voladizos)
  FD: number; // factor de distribución
  FT: number; // factor de transporte hacia el extremo lejano
  MEP: number; // momento de empotramiento perfecto
}

/** Nudos cuyo giro es incógnita. */
export const nudoLibre = (n: NodoClasico): boolean => n.apoyo === 'articulado' || n.apoyo === 'nudo';

export function validarClasico(m: ModeloClasico): void {
  const v = new Validador();
  v.condicion(m.nodos.length >= 2, 'Defina al menos dos nudos.');
  v.condicion(m.barras.length >= 1, 'Defina al menos una barra.');
  m.barras.forEach((b, k) => {
    v.condicion(
      b.i >= 0 && b.i < m.nodos.length && b.j >= 0 && b.j < m.nodos.length && b.i !== b.j,
      `Barra ${k + 1}: nudos inválidos.`,
    );
    if (b.i >= 0 && b.i < m.nodos.length && b.j >= 0 && b.j < m.nodos.length && b.i !== b.j) {
      const L = longitud(m, b);
      v.condicion(L > 0, `Barra ${k + 1}: longitud nula.`);
      v.positivo(b.EI, `EI de la barra ${k + 1}`);
      b.cargas.forEach((c, q) => {
        const pos = c.tipo === 'uniforme' ? [c.a ?? 0, c.b ?? L] : [c.a];
        v.condicion(
          pos.every((p) => p >= -1e-9 && p <= L + 1e-9) && (c.tipo !== 'uniforme' || pos[0] <= pos[1]),
          `Barra ${k + 1}, carga ${q + 1}: posición fuera de la barra.`,
        );
      });
    }
  });
  // En una viga (todos los nudos a la misma altura) un nudo sin apoyo no tiene restricción vertical y estos métodos,
  // que desprecian el desplazamiento de los nudos, lo tratarían como apoyado: se rechaza.
  const colineal = m.nodos.every((n) => Math.abs(n.y - m.nodos[0].y) < 1e-9);
  if (colineal)
    m.nodos.forEach((n, k) =>
      v.condicion(
        n.apoyo !== 'nudo',
        `Nudo ${k + 1}: en una viga cada nudo debe ser un apoyo (articulado o empotrado) o un extremo libre; un nudo sin apoyo no se puede analizar con estos métodos.`,
      ),
    );
  m.nodos.forEach((n, k) => {
    const nb = m.barras.filter((b) => b.i === k || b.j === k).length;
    v.condicion(nb > 0, `El nudo ${k + 1} no tiene barras.`);
    if (n.apoyo === 'libre')
      v.condicion(nb === 1, `El nudo libre ${k + 1} (extremo de voladizo) debe tener una sola barra.`);
  });
  m.barras.forEach((b, k) => {
    if (m.nodos[b.i]?.apoyo === 'libre' && m.nodos[b.j]?.apoyo === 'libre')
      v.condicion(false, `Barra ${k + 1}: los dos extremos no pueden ser libres.`);
  });
  v.lanzar();
}

/** Extremos de barra con rigideces, factores de distribución y transporte, y momentos de empotramiento. */
export function extremos(m: ModeloClasico): Extremo[] {
  const ex: Extremo[] = [];
  m.barras.forEach((b, k) => {
    const L = longitud(m, b);
    const [Mi, Mj] = momentosEmpotramiento(L, b.cargas);
    const voladizo = m.nodos[b.i].apoyo === 'libre' || m.nodos[b.j].apoyo === 'libre';
    const K = voladizo ? 0 : (4 * b.EI) / L;
    // En un voladizo el momento en el apoyo es isostático: se reemplazan los MEP por los del voladizo.
    let Mvi = Mi;
    let Mvj = Mj;
    if (voladizo) {
      // Momento interno (convención de vigas) en el apoyo, por estática: M(x) = M0 + V0·x − S(x).
      const tipI = m.nodos[b.i].apoyo === 'libre';
      const SL = efectoCargas(L, b.cargas, L);
      const W = cargaTotal(L, b.cargas, L);
      if (tipI) {
        Mvi = 0;
        Mvj = SL; // M_int(L) = −S(L); en j, horario positivo = −M_int
      } else {
        Mvi = SL - W * L; // M_int(0) = S(L) − W·L; en i, horario positivo = M_int
        Mvj = 0;
      }
    }
    // Asentamiento relativo: rotación de la cuerda ψ = (δj − δi)/L (horaria si j baja respecto de i, barra de
    // izquierda a derecha); MEP adicional = −6EIψ/L en ambos extremos (Hibbeler, ec. 11-8).
    if (!voladizo) {
      const psi = ((m.nodos[b.j].asentamiento ?? 0) - (m.nodos[b.i].asentamiento ?? 0)) / L;
      Mvi -= (6 * b.EI * psi) / L;
      Mvj -= (6 * b.EI * psi) / L;
    }
    ex.push({ barra: k, nodo: b.i, lejano: b.j, extremo: 'i', K, FD: 0, FT: voladizo ? 0 : 0.5, MEP: Mvi });
    ex.push({ barra: k, nodo: b.j, lejano: b.i, extremo: 'j', K, FD: 0, FT: voladizo ? 0 : 0.5, MEP: Mvj });
  });
  m.nodos.forEach((n, k) => {
    const del = ex.filter((e) => e.nodo === k);
    const suma = del.reduce((s, e) => s + e.K, 0);
    for (const e of del) e.FD = nudoLibre(n) && suma > 0 ? e.K / suma : 0;
  });
  return ex;
}

export interface ResultadoBarraClasica {
  Mi: number; // horario positivo
  Mj: number;
  Vi: number; // cortante (convención de vigas) en i
  Vj: number;
  diagrama: { x: number; M: number; V: number }[]; // M en convención de vigas (+ tracción abajo)
}

/** Fuerzas internas de cada barra a partir de los momentos finales en los extremos. */
export function posproceso(m: ModeloClasico, Mfin: [number, number][], puntos = 60): ResultadoBarraClasica[] {
  return m.barras.map((b, k) => {
    const L = longitud(m, b);
    const [Mi, Mj] = Mfin[k];
    const mi = Mi; // a convención de vigas: en i M_int = M_ij; en j M_int = −M_ji
    const mj = -Mj;
    const xs = new Set<number>();
    for (let q = 0; q <= puntos; q++) xs.add((L * q) / puntos);
    for (const c of b.cargas)
      if (c.tipo !== 'uniforme') [c.a - 1e-6, c.a + 1e-6].forEach((x) => x > 0 && x < L && xs.add(x));
    const diagrama = [...xs]
      .sort((a, c) => a - c)
      .map((x) => {
        const s = isostatica(L, b.cargas, x);
        return { x, M: s.M + mi + ((mj - mi) * x) / L, V: s.V + (mj - mi) / L };
      });
    return { Mi, Mj, Vi: diagrama[0].V, Vj: diagrama[diagrama.length - 1].V, diagrama };
  });
}

/** Reacciones verticales para vigas continuas (todas las barras horizontales y colineales). */
export function reaccionesViga(m: ModeloClasico, r: ResultadoBarraClasica[]): number[] | null {
  if (!m.barras.every((b) => Math.abs(m.nodos[b.i].y - m.nodos[b.j].y) < 1e-9)) return null;
  const R = m.nodos.map(() => 0);
  m.barras.forEach((b, k) => {
    const izq = m.nodos[b.i].x < m.nodos[b.j].x;
    const [nI, nD] = izq ? [b.i, b.j] : [b.j, b.i];
    R[nI] += izq ? r[k].Vi : -r[k].Vj;
    R[nD] -= izq ? r[k].Vj : -r[k].Vi;
  });
  return R;
}
