/** Álgebra lineal densa básica (implementación propia cubierta por pruebas). */

export type Matriz = number[][];

export const ceros = (n: number, m = n): Matriz =>
  Array.from({ length: n }, () => new Array<number>(m).fill(0));

export function multiplicar(A: Matriz, B: Matriz): Matriz {
  const n = A.length;
  const m = B[0].length;
  const k = B.length;
  const C = ceros(n, m);
  for (let i = 0; i < n; i++)
    for (let p = 0; p < k; p++) {
      const a = A[i][p];
      if (a === 0) continue;
      for (let j = 0; j < m; j++) C[i][j] += a * B[p][j];
    }
  return C;
}

export const transponer = (A: Matriz): Matriz => A[0].map((_, j) => A.map((f) => f[j]));

export function multVector(A: Matriz, x: number[]): number[] {
  return A.map((f) => f.reduce((s, a, j) => s + a * x[j], 0));
}

export class ErrorSingular extends Error {
  constructor(msg = 'La matriz es singular: la estructura es inestable o le faltan apoyos.') {
    super(msg);
    this.name = 'ErrorSingular';
  }
}

/** Resuelve A x = b por eliminación de Gauss con pivoteo parcial. No modifica A ni b. */
export function resolver(A: Matriz, b: number[]): number[] {
  const n = A.length;
  const M = A.map((f, i) => [...f, b[i]]);
  const escala = Math.max(1e-300, ...A.map((f) => Math.max(...f.map(Math.abs))));
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    if (Math.abs(M[p][c]) < 1e-12 * escala) throw new ErrorSingular();
    if (p !== c) [M[p], M[c]] = [M[c], M[p]];
    for (let i = c + 1; i < n; i++) {
      const f = M[i][c] / M[c][c];
      if (f === 0) continue;
      for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

export function esSimetrica(A: Matriz, tol = 1e-9): boolean {
  const escala = Math.max(1, ...A.map((f) => Math.max(...f.map(Math.abs))));
  for (let i = 0; i < A.length; i++)
    for (let j = i + 1; j < A.length; j++) if (Math.abs(A[i][j] - A[j][i]) > tol * escala) return false;
  return true;
}

/** Cuadratura de Gauss-Legendre de 5 puntos en [a, b] (exacta hasta grado 9). */
const GX = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
const GW = [
  0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908,
];
export function gauss5(f: (x: number) => number, a: number, b: number): number {
  const m = (a + b) / 2;
  const h = (b - a) / 2;
  let s = 0;
  for (let i = 0; i < 5; i++) s += GW[i] * f(m + h * GX[i]);
  return s * h;
}
