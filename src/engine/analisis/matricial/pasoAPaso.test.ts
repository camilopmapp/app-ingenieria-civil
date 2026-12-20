/**
 * Método matricial paso a paso. Casos en forma cerrada (Kassimali, "Matrix Analysis of Structures", 2.ª ed.,
 * caps. 3 y 6; páginas por confirmar) y pruebas obligatorias de simetría de K y de equilibrio
 * (ΣF + ΣR = 0). Tolerancia 1e-9 relativa salvo indicación.
 */
import { describe, expect, it } from 'vitest';
import type { ModeloPortico } from '../portico2d';
import { calcularMatricial } from './pasoAPaso';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const E = 200000;

function equilibrio(m: ModeloPortico, v: ReturnType<typeof calcularMatricial>['valores']) {
  // Suma directa de cargas reales (nodales y resultantes de elementos) más reacciones
  let Fx = 0;
  let Fy = 0;
  m.cargasNodales.forEach((q) => {
    Fx += q.fx;
    Fy += q.fy;
  });
  m.cargasElementos.forEach((q) => {
    if (q.tipo === 'distribuida' && q.dir === 'globalY') {
      const e = m.elementos[q.elem];
      const L = Math.hypot(m.nodos[e.j].x - m.nodos[e.i].x, m.nodos[e.j].y - m.nodos[e.i].y);
      Fy += ((q.w1 + q.w2) / 2) * ((q.b ?? L) - (q.a ?? 0));
    }
  });
  v.R.forEach((r, p) => {
    if (p % 3 === 0) Fx += r;
    if (p % 3 === 1) Fy += r;
  });
  return { Fx, Fy };
}

describe('Matricial paso a paso', () => {
  it('armadura de dos barras simétricas: δ = PL/(2EA sin²θ), N = −P/(2 sen θ)', () => {
    const h = 3000;
    const b = 4000;
    const A = 1000;
    const P = 100e3;
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: b, y: -h },
        { x: 2 * b, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E, A, I: 1, armadura: true },
        { i: 1, j: 2, E, A, I: 1, armadura: true },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: false },
        { nodo: 2, ux: true, uy: true, rz: false },
      ],
      cargasNodales: [{ nodo: 1, fx: 0, fy: -P, m: 0 }],
      cargasElementos: [],
    };
    const r = calcularMatricial(m);
    const v = r.valores;
    const L = Math.hypot(b, h);
    const sen = h / L;
    expect(rel(-v.u[4], (P * L) / (2 * E * A * sen ** 2))).toBeLessThan(1e-9);
    // Barras traccionadas: el nudo cuelga de los apoyos
    expect(rel(v.elementos[0].fLocal[3], P / (2 * sen))).toBeLessThan(1e-9);
    expect(v.libres.length).toBe(2);
    const eq = equilibrio(m, v);
    expect(Math.abs(eq.Fx)).toBeLessThan(1e-6);
    expect(Math.abs(eq.Fy)).toBeLessThan(1e-6);
    expect(r.verificaciones.every((x) => x.cumple)).toBe(true);
  });

  it('viga doblemente empotrada con carga uniforme en dos elementos: M = wL²/12, δ = wL⁴/384EI', () => {
    const L = 8000;
    const I = 1e8;
    const w = 20;
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: L / 2, y: 0 },
        { x: L, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E, A: 1e4, I },
        { i: 1, j: 2, E, A: 1e4, I },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: true },
        { nodo: 2, ux: true, uy: true, rz: true },
      ],
      cargasNodales: [],
      cargasElementos: [
        { tipo: 'distribuida', elem: 0, dir: 'globalY', w1: -w, w2: -w },
        { tipo: 'distribuida', elem: 1, dir: 'globalY', w1: -w, w2: -w },
      ],
    };
    const r = calcularMatricial(m);
    const v = r.valores;
    expect(rel(-v.u[4], (w * L ** 4) / (384 * E * I))).toBeLessThan(1e-9);
    expect(rel(v.R[2], (w * L ** 2) / 12)).toBeLessThan(1e-9);
    expect(rel(v.R[1], (w * L) / 2)).toBeLessThan(1e-9);
    const eq = equilibrio(m, v);
    expect(Math.abs(eq.Fy) / (w * L)).toBeLessThan(1e-12);
    expect(v.asimetria).toBeLessThan(1e-14);
  });

  it('pórtico con columna inclinada, carga lateral, resorte y asentamiento: simetría, equilibrio y motor general', () => {
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: 1000, y: 4000 },
        { x: 7000, y: 4000 },
        { x: 7000, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E: 25000, A: 160000, I: 2.13e9 },
        { i: 1, j: 2, E: 25000, A: 180000, I: 5.4e9 },
        { i: 2, j: 3, E: 25000, A: 160000, I: 2.13e9 },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: true },
        { nodo: 3, ux: true, uy: true, rz: false, kr: 5e10, dy: -10 },
      ],
      cargasNodales: [{ nodo: 1, fx: 50e3, fy: 0, m: 0 }],
      cargasElementos: [{ tipo: 'distribuida', elem: 1, dir: 'globalY', w1: -30, w2: -30 }],
    };
    const r = calcularMatricial(m);
    const v = r.valores;
    for (let p = 0; p < v.ndof; p++)
      for (let q = 0; q < v.ndof; q++) expect(v.K[p][q]).toBeCloseTo(v.K[q][p], 6);
    const eq = equilibrio(m, v);
    expect(Math.abs(eq.Fx) / 50e3).toBeLessThan(1e-9);
    expect(Math.abs(eq.Fy) / (30 * 6000)).toBeLessThan(1e-9);
    expect(v.difRigidez).toBeLessThan(1e-9);
    expect(r.verificaciones.every((x) => x.cumple)).toBe(true);
    // Asentamiento impuesto
    expect(v.u[10]).toBe(-10);
  });

  it('rechaza articulaciones internas en elementos de pórtico y estructuras inestables', () => {
    const base: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: 3000, y: 0 },
      ],
      elementos: [{ i: 0, j: 1, E, A: 1e4, I: 1e8, articJ: true }],
      apoyos: [{ nodo: 0, ux: true, uy: true, rz: true }],
      cargasNodales: [],
      cargasElementos: [],
    };
    expect(() => calcularMatricial(base)).toThrow(/articulaciones/);
    expect(() =>
      calcularMatricial({
        ...base,
        elementos: [{ i: 0, j: 1, E, A: 1e4, I: 1e8 }],
        apoyos: [{ nodo: 0, ux: false, uy: true, rz: false }],
      }),
    ).toThrow(/singular|inestable/);
    // Momento en un nudo al que solo llegan barras de armadura (revisión de la fase 2)
    expect(() =>
      calcularMatricial({
        nodos: [
          { x: 0, y: 0 },
          { x: 3000, y: 0 },
          { x: 1500, y: 2000 },
        ],
        elementos: [
          { i: 0, j: 2, E, A: 1e3, I: 1, armadura: true },
          { i: 1, j: 2, E, A: 1e3, I: 1, armadura: true },
        ],
        apoyos: [
          { nodo: 0, ux: true, uy: true, rz: false },
          { nodo: 1, ux: true, uy: true, rz: false },
        ],
        cargasNodales: [{ nodo: 2, fx: 0, fy: -1e4, m: 1e6 }],
        cargasElementos: [],
      }),
    ).toThrow(/solo llegan barras de armadura/);
  });
});
