/**
 * Pruebas del método de rigidez 2D.
 * Las soluciones de referencia son fórmulas cerradas publicadas:
 * - Hibbeler, "Mecánica de materiales", 8.ª ed., Apéndice C (pendientes y deflexiones de vigas) — tolerancia 0,1 %.
 * - Hibbeler, "Análisis estructural", 8.ª ed., cara interior de la contraportada (momentos de empotramiento) — 0,1 %.
 * - Kleinlogel / Hibbeler "Análisis estructural" 8.ª ed., cap. 11 (pórtico empotrado con carga lateral, k = 1).
 * Las páginas exactas no se pudieron confirmar en esta sesión (ver PENDIENTES.md).
 */
import { describe, expect, it } from 'vitest';
import { esSimetrica } from '../numerico/lineal';
import { analizarPortico, type ModeloPortico } from './portico2d';

const E = 200_000; // MPa
const I = 1e8; // mm⁴
const A = 1e4; // mm²
const L = 6000; // mm
const w = -10; // N/mm (10 kN/m hacia abajo)

const viga = (apoyos: ModeloPortico['apoyos'], cargas: Partial<ModeloPortico> = {}): ModeloPortico => ({
  nodos: [
    { x: 0, y: 0 },
    { x: L, y: 0 },
  ],
  elementos: [{ i: 0, j: 1, E, A, I }],
  apoyos,
  cargasNodales: [],
  cargasElementos: [],
  ...cargas,
});

const sumaReacciones = (r: ReturnType<typeof analizarPortico>) =>
  r.reacciones.reduce((s, x) => [s[0] + x.R[0], s[1] + x.R[1]], [0, 0]);

describe('pórtico 2D — vigas', () => {
  it('simplemente apoyada con carga uniforme: Mmáx = wL²/8, δ = 5wL⁴/384EI', () => {
    const r = analizarPortico(
      viga(
        [
          { nodo: 0, ux: true, uy: true, rz: false },
          { nodo: 1, ux: false, uy: true, rz: false },
        ],
        { cargasElementos: [{ tipo: 'distribuida', elem: 0, dir: 'globalY', w1: w, w2: w }] },
      ),
    );
    const d = r.elementos[0].diagrama;
    const mMax = Math.max(...d.map((p) => p.M));
    expect(mMax).toBeCloseTo((10 * L * L) / 8, -2);
    const vMin = Math.min(...d.map((p) => p.v));
    expect(vMin / ((-5 * 10 * L ** 4) / (384 * E * I))).toBeCloseTo(1, 3);
    expect(sumaReacciones(r)[1]).toBeCloseTo(10 * L, 6);
    expect(esSimetrica(r.K)).toBe(true);
  });

  it('doblemente empotrada: momentos de empotramiento wL²/12', () => {
    const r = analizarPortico(
      viga(
        [
          { nodo: 0, ux: true, uy: true, rz: true },
          { nodo: 1, ux: true, uy: true, rz: true },
        ],
        { cargasElementos: [{ tipo: 'distribuida', elem: 0, dir: 'globalY', w1: w, w2: w }] },
      ),
    );
    expect(r.reacciones[0].R[2]).toBeCloseTo((10 * L * L) / 12, 0);
    expect(r.reacciones[1].R[2]).toBeCloseTo((-10 * L * L) / 12, 0);
    const d = r.elementos[0].diagrama;
    expect(d[0].M).toBeCloseTo((-10 * L * L) / 12, 0);
    expect(d.find((p) => Math.abs(p.x - L / 2) < 1e-6)!.M).toBeCloseTo((10 * L * L) / 24, 0);
  });

  it('apoyada-empotrada con carga puntual al centro: reacción del apoyo simple 5P/16', () => {
    const P = -50_000;
    const r = analizarPortico(
      viga(
        [
          { nodo: 0, ux: true, uy: true, rz: true },
          { nodo: 1, ux: false, uy: true, rz: false },
        ],
        { cargasElementos: [{ tipo: 'puntual', elem: 0, dir: 'globalY', P, a: L / 2 }] },
      ),
    );
    const R1 = r.reacciones.find((x) => x.nodo === 1)!.R[1];
    expect(R1).toBeCloseTo((-5 * P) / 16, 6);
    expect(r.reacciones[0].R[2]).toBeCloseTo((-3 * P * L) / 16, 2);
  });

  it('asentamiento Δ en viga doblemente empotrada: M = 6EIΔ/L²', () => {
    const D = -10;
    const r = analizarPortico(
      viga([
        { nodo: 0, ux: true, uy: true, rz: true },
        { nodo: 1, ux: true, uy: true, rz: true, dy: D },
      ]),
    );
    expect(Math.abs(r.reacciones[0].R[2])).toBeCloseTo((6 * E * I * 10) / L ** 2, 0);
  });

  it('voladizo con carga puntual en el extremo: δ = PL³/3EI y giro PL²/2EI', () => {
    const P = -20_000;
    const r = analizarPortico(
      viga([{ nodo: 0, ux: true, uy: true, rz: true }], {
        cargasNodales: [{ nodo: 1, fx: 0, fy: P, m: 0 }],
      }),
    );
    expect(r.desplazamientos[1][1]).toBeCloseTo((P * L ** 3) / (3 * E * I), 6);
    expect(r.desplazamientos[1][2]).toBeCloseTo((P * L ** 2) / (2 * E * I), 9);
  });

  it('viga Gerber con articulación interna (isostática): reacciones por estática', () => {
    // Tramo 0–1 empotrado en 0, articulación en 1; tramo 1–2 apoyado en 2. Carga uniforme 10 N/mm en todo.
    // Por estática: tramo 1–2 (L) apoyado en la articulación y en 2 → V = wL/2 en cada extremo.
    // Empotramiento: Ry = wL + wL/2 = 1,5wL ; M = wL²/2 + (wL/2)·L = wL².
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: L, y: 0 },
        { x: 2 * L, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E, A, I, articJ: true },
        { i: 1, j: 2, E, A, I },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: true },
        { nodo: 2, ux: false, uy: true, rz: false },
      ],
      cargasNodales: [],
      cargasElementos: [0, 1].map((elem) => ({
        tipo: 'distribuida' as const,
        elem,
        dir: 'globalY' as const,
        w1: w,
        w2: w,
      })),
    };
    const r = analizarPortico(m);
    expect(r.reacciones[0].R[1]).toBeCloseTo(1.5 * 10 * L, 4);
    expect(r.reacciones[0].R[2]).toBeCloseTo(10 * L * L, 0);
    expect(r.reacciones[1].R[1]).toBeCloseTo(0.5 * 10 * L, 4);
    expect(Math.abs(r.elementos[0].extremos[5])).toBeLessThan(1e-3);
  });
});

describe('pórtico 2D — pórticos y armaduras', () => {
  it('pórtico empotrado con carga lateral (k = 1): Mbase = 2Ph/7, Mnudo = 3Ph/14', () => {
    // Sin deformación axial (A muy grande), columnas y viga con igual EI y h = L.
    const h = 4000;
    const P = 30_000;
    const big = 1e9;
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: 0, y: h },
        { x: h, y: h },
        { x: h, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E, A: big, I },
        { i: 1, j: 2, E, A: big, I },
        { i: 3, j: 2, E, A: big, I },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: true },
        { nodo: 3, ux: true, uy: true, rz: true },
      ],
      cargasNodales: [{ nodo: 1, fx: P, fy: 0, m: 0 }],
      cargasElementos: [],
    };
    const r = analizarPortico(m);
    expect(Math.abs(r.reacciones[0].R[2]) / (P * h)).toBeCloseTo(2 / 7, 4);
    expect(Math.abs(r.elementos[0].extremos[5]) / (P * h)).toBeCloseTo(3 / 14, 4);
    const s = sumaReacciones(r);
    expect(s[0] / P).toBeCloseTo(-1, 8);
    expect(s[1] / P).toBeCloseTo(0, 8);
    expect(esSimetrica(r.K)).toBe(true);
  });

  it('armadura triangular: F = P/(2 sen θ) en diagonales (método de los nudos)', () => {
    // Base 8 m, altura 3 m: sen θ = 3/5. P = 60 kN en el vértice → diagonales: −50 kN; cordón inferior: +40 kN.
    const P = 60_000;
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: 4000, y: 3000 },
        { x: 8000, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E, A: 2000, I: 0, armadura: true },
        { i: 1, j: 2, E, A: 2000, I: 0, armadura: true },
        { i: 0, j: 2, E, A: 2000, I: 0, armadura: true },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: false },
        { nodo: 2, ux: false, uy: true, rz: false },
      ],
      cargasNodales: [{ nodo: 1, fx: 0, fy: -P, m: 0 }],
      cargasElementos: [],
    };
    const r = analizarPortico(m);
    const N = r.elementos.map((e) => e.diagrama[0].N);
    expect(N[0]).toBeCloseTo(-50_000, 4);
    expect(N[1]).toBeCloseTo(-50_000, 4);
    expect(N[2]).toBeCloseTo(40_000, 4);
    expect(r.girosAuto).toHaveLength(3);
    expect(sumaReacciones(r)[1]).toBeCloseTo(P, 6);
  });

  it('detecta mecanismos y entradas inválidas', () => {
    expect(() =>
      analizarPortico(
        viga([{ nodo: 0, ux: false, uy: true, rz: false }], {
          cargasNodales: [{ nodo: 1, fx: 0, fy: -1, m: 0 }],
        }),
      ),
    ).toThrow(/inestable/);
    expect(() => analizarPortico({ ...viga([]), elementos: [{ i: 0, j: 0, E, A, I }] })).toThrow();
  });
});
