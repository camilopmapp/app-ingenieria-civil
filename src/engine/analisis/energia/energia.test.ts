/**
 * Pruebas de trabajo virtual y Castigliano contra soluciones cerradas de la tabla de deflexiones de vigas
 * (Hibbeler, "Análisis estructural", 8.ª ed., contraportada interior; Gere y Goodno, "Mecánica de materiales",
 * apéndice G) y de armaduras simples resueltas por equilibrio de nudos. Las páginas exactas quedan anotadas en
 * PENDIENTES.md (sin verificación externa de página). También se compara con el método de rigidez, que es un
 * procedimiento independiente. Tolerancia: 1e-9 relativa salvo que se indique.
 */
import { describe, expect, it } from 'vitest';
import type { ModeloPortico } from '../portico2d';
import { calcularCastigliano, calcularTrabajoVirtual, type EntradaEnergia } from './energia';

const E = 200000;
const I = 1e8;
const A = 1e4;
const EI = E * I;

const voladizo = (L: number, P: number): ModeloPortico => ({
  nodos: [
    { x: 0, y: 0 },
    { x: L, y: 0 },
  ],
  elementos: [{ i: 0, j: 1, E, A, I }],
  apoyos: [{ nodo: 0, ux: true, uy: true, rz: true }],
  cargasNodales: [{ nodo: 1, fx: 0, fy: P, m: 0 }],
  cargasElementos: [],
});

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe.each([
  ['Trabajo virtual', calcularTrabajoVirtual],
  ['Castigliano', calcularCastigliano],
] as const)('%s', (_n, calcular) => {
  it('voladizo con carga en el extremo: Δ = PL³/3EI y θ = PL²/2EI', () => {
    const P = -10e3;
    const L = 3000;
    const base: EntradaEnergia = {
      modelo: voladizo(L, P),
      punto: { nodo: 1, dir: 'y' },
      incluirFlexion: true,
      incluirAxial: true,
    };
    const r = calcular(base);
    expect(rel(r.valores.delta, (P * L ** 3) / (3 * EI))).toBeLessThan(1e-9);
    const g = calcular({ ...base, punto: { nodo: 1, dir: 'giro' } });
    expect(rel(g.valores.delta, (P * L ** 2) / (2 * EI))).toBeLessThan(1e-9);
    // Castigliano: U = P²L³/6EI
    expect(rel(r.valores.energiaTotal, (P ** 2 * L ** 3) / (6 * EI))).toBeLessThan(1e-9);
    expect(r.verificaciones.every((v) => v.cumple)).toBe(true);
  });

  it('viga simplemente apoyada con carga uniforme: Δ centro = 5wL⁴/384EI', () => {
    const L = 8000;
    const w = -12; // N/mm hacia abajo
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: L / 2, y: 0 },
        { x: L, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E, A, I },
        { i: 1, j: 2, E, A, I },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: false },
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
    const r = calcular({ modelo: m, punto: { nodo: 1, dir: 'y' }, incluirFlexion: true, incluirAxial: true });
    expect(rel(r.valores.delta, (5 * w * L ** 4) / (384 * EI))).toBeLessThan(1e-9);
  });

  it('armadura de dos barras simétricas: Δ = PL/(2EA sen²θ)', () => {
    // Apoyos articulados en (0,0) y (6000,0); nudo superior en (3000,4000): L = 5000, senθ = 0.8.
    const P = -50e3;
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: 6000, y: 0 },
        { x: 3000, y: 4000 },
      ],
      elementos: [
        { i: 0, j: 2, E, A, I: 0, armadura: true },
        { i: 1, j: 2, E, A, I: 0, armadura: true },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: false },
        { nodo: 1, ux: true, uy: true, rz: false },
      ],
      cargasNodales: [{ nodo: 2, fx: 0, fy: P, m: 0 }],
      cargasElementos: [],
    };
    const r = calcular({ modelo: m, punto: { nodo: 2, dir: 'y' }, incluirFlexion: true, incluirAxial: true });
    expect(rel(r.valores.delta, (P * 5000) / (2 * E * A * 0.64))).toBeLessThan(1e-9);
    // Fuerza en cada barra: N = P/(2 senθ) (compresión)
    expect(r.valores.miembros[0].N).toBeCloseTo(P / (2 * 0.8), 6);
  });

  it('pórtico en L: δv = Pa³/3EI + Pa²h/EI (solo flexión) y con axial coincide con rigidez', () => {
    const a = 3000;
    const h = 4000;
    const P = -20e3;
    const m: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: 0, y: h },
        { x: a, y: h },
      ],
      elementos: [
        { i: 0, j: 1, E, A, I },
        { i: 1, j: 2, E, A, I },
      ],
      apoyos: [{ nodo: 0, ux: true, uy: true, rz: true }],
      cargasNodales: [{ nodo: 2, fx: 0, fy: P, m: 0 }],
      cargasElementos: [],
    };
    const solo = calcular({
      modelo: m,
      punto: { nodo: 2, dir: 'y' },
      incluirFlexion: true,
      incluirAxial: false,
    });
    expect(rel(solo.valores.delta, (P * a ** 3) / (3 * EI) + (P * a ** 2 * h) / EI)).toBeLessThan(1e-9);
    const todo = calcular({
      modelo: m,
      punto: { nodo: 2, dir: 'y' },
      incluirFlexion: true,
      incluirAxial: true,
    });
    // Con axial se suma el acortamiento de la columna P h / EA
    expect(rel(todo.valores.delta, solo.valores.delta + (P * h) / (E * A))).toBeLessThan(1e-9);
    expect(rel(todo.valores.delta, todo.valores.deltaRigidez)).toBeLessThan(1e-6);
  });

  it('resorte y asentamiento de apoyo: términos de apoyo', () => {
    // Viga simple con P al centro, apoyo derecho elástico ky: Δc = PL³/48EI + (P/2)/(2k)
    const L = 6000;
    const P = -30e3;
    const k = 5e3; // N/mm
    const base: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: L / 2, y: 0 },
        { x: L, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E, A, I },
        { i: 1, j: 2, E, A, I },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: false },
        { nodo: 2, ux: false, uy: false, rz: false, ky: k },
      ],
      cargasNodales: [{ nodo: 1, fx: 0, fy: P, m: 0 }],
      cargasElementos: [],
    };
    const r = calcular({
      modelo: base,
      punto: { nodo: 1, dir: 'y' },
      incluirFlexion: true,
      incluirAxial: true,
    });
    expect(rel(r.valores.delta, (P * L ** 3) / (48 * EI) + P / 2 / (2 * k))).toBeLessThan(1e-9);
    // Sin cargas, el apoyo derecho desciende 10 mm: el centro desciende 5 mm (movimiento de cuerpo rígido)
    const s: ModeloPortico = {
      ...base,
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: false },
        { nodo: 2, ux: false, uy: true, rz: false, dy: -10 },
      ],
      cargasNodales: [],
    };
    const r2 = calcular({
      modelo: s,
      punto: { nodo: 1, dir: 'y' },
      incluirFlexion: true,
      incluirAxial: true,
    });
    expect(r2.valores.delta).toBeCloseTo(-5, 9);
  });
});
