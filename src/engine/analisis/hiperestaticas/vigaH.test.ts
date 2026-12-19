/**
 * Vigas hiperestáticas por el método de las fuerzas. Soluciones cerradas de la tabla de vigas de Hibbeler,
 * "Análisis estructural", 8.ª ed. (contraportada) y de Gere y Goodno, apéndice H (vigas estáticamente
 * indeterminadas); páginas por confirmar en PENDIENTES.md. Además, cada caso se comprueba internamente contra el
 * método de rigidez. Tolerancia: 1e-6 relativa salvo que se indique.
 */
import { describe, expect, it } from 'vitest';
import { calcularVigaH, type EntradaVigaH } from './vigaH';

const EI = 2e13;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('Vigas hiperestáticas (método de las fuerzas)', () => {
  it('apuntalada con carga uniforme: R_B = 3wL/8, M_A = wL²/8, δmax = wL⁴/(185EI) a 0.4215L del apoyo articulado', () => {
    const L = 6000;
    const w = 20;
    const r = calcularVigaH({
      tramos: [{ L, EI }],
      apoyos: [{ tipo: 'empotrado' }, { tipo: 'articulado' }],
      cargas: [{ tipo: 'distribuida', x1: 0, x2: L, w1: w, w2: w }],
    });
    const v = r.valores;
    expect(v.grado).toBe(1);
    expect(rel(v.redundantes[0].valor, (3 * w * L) / 8)).toBeLessThan(1e-9);
    expect(rel(v.reacciones.find((x) => x.nodo === 0)!.M, (w * L ** 2) / 8)).toBeLessThan(1e-9);
    // δmax = wL⁴/(185EI) (coeficiente 0.005416 redondeado a 1/185 en las tablas): tolerancia 1e-3
    expect(rel(-v.vMax.v, (w * L ** 4) / (184.6 * EI))).toBeLessThan(1e-3);
    // Diagrama muestreado cada L/96: tolerancia 0.015L en la posición
    expect(Math.abs(1 - v.vMax.x / L - 0.4215)).toBeLessThan(0.015);
    expect(r.verificaciones.every((x) => x.cumple)).toBe(true);
  });

  it('doblemente empotrada con carga uniforme: M = wL²/12 en apoyos, wL²/24 al centro, δ = wL⁴/384EI', () => {
    const L = 8000;
    const w = 15;
    const r = calcularVigaH({
      tramos: [{ L, EI }],
      apoyos: [{ tipo: 'empotrado' }, { tipo: 'empotrado' }],
      cargas: [{ tipo: 'distribuida', x1: 0, x2: L, w1: w, w2: w }],
    });
    const v = r.valores;
    expect(v.grado).toBe(2);
    expect(rel(v.Mmin.M, (-w * L ** 2) / 12)).toBeLessThan(1e-6);
    expect(rel(v.Mmax.M, (w * L ** 2) / 24)).toBeLessThan(1e-6);
    // La elástica se integra numéricamente (regla trapezoidal sobre M/EI): tolerancia 1e-4
    expect(rel(-v.vMax.v, (w * L ** 4) / (384 * EI))).toBeLessThan(1e-4);
  });

  it('tres luces iguales con carga uniforme: M en apoyos interiores = wL²/10', () => {
    const L = 5000;
    const w = 10;
    const r = calcularVigaH({
      tramos: [
        { L, EI },
        { L, EI },
        { L, EI },
      ],
      apoyos: [
        { tipo: 'articulado' },
        { tipo: 'articulado' },
        { tipo: 'articulado' },
        { tipo: 'articulado' },
      ],
      cargas: [{ tipo: 'distribuida', x1: 0, x2: 3 * L, w1: w, w2: w }],
    });
    expect(rel(r.valores.Mmin.M, (-w * L ** 2) / 10)).toBeLessThan(1e-6);
    // Reacciones 0.4wL, 1.1wL, 1.1wL, 0.4wL
    const R = r.valores.reacciones.map((x) => x.R / (w * L));
    expect(R[0]).toBeCloseTo(0.4, 9);
    expect(R[1]).toBeCloseTo(1.1, 9);
  });

  it('asentamiento Δ del apoyo central de dos luces sin carga: M_B = 3EIΔ/L²', () => {
    const L = 6000;
    const r = calcularVigaH({
      tramos: [
        { L, EI },
        { L, EI },
      ],
      apoyos: [{ tipo: 'articulado' }, { tipo: 'articulado', asentamiento: 10 }, { tipo: 'articulado' }],
      cargas: [],
    });
    expect(rel(r.valores.Mmax.M, (3 * EI * 10) / L ** 2)).toBeLessThan(1e-6);
  });

  it('viga simple con resorte central: R_k = (5wL⁴/384EI)/(L³/48EI + 1/k)', () => {
    const L = 10000;
    const w = 10;
    const k = 2000;
    const e: EntradaVigaH = {
      tramos: [
        { L: L / 2, EI },
        { L: L / 2, EI },
      ],
      apoyos: [{ tipo: 'articulado' }, { tipo: 'resorte', k }, { tipo: 'articulado' }],
      cargas: [{ tipo: 'distribuida', x1: 0, x2: L, w1: w, w2: w }],
    };
    const r = calcularVigaH(e);
    const Rk = (5 * w * L ** 4) / (384 * EI) / (L ** 3 / (48 * EI) + 1 / k);
    expect(rel(r.valores.redundantes[0].valor, Rk)).toBeLessThan(1e-9);
    expect(r.verificaciones.every((x) => x.cumple)).toBe(true);
  });

  it('carga puntual y momento concentrado en voladizo isostático (grado 0)', () => {
    const r = calcularVigaH({
      tramos: [{ L: 3000, EI }],
      apoyos: [{ tipo: 'empotrado' }, { tipo: 'libre' }],
      cargas: [
        { tipo: 'puntual', x: 3000, P: 10e3 },
        { tipo: 'momento', x: 1500, M: 5e6 },
      ],
    });
    expect(r.valores.grado).toBe(0);
    // M en el empotramiento (tracción arriba): −P·L − M_horario = −30e6 − 5e6
    expect(r.valores.Mmin.M).toBeCloseTo(-35e6, 3);
    expect(r.valores.reacciones[0].R).toBeCloseTo(10e3, 6);
  });

  it('valida apoyos insuficientes', () => {
    expect(() =>
      calcularVigaH({
        tramos: [{ L: 3000, EI }],
        apoyos: [{ tipo: 'articulado' }, { tipo: 'libre' }],
        cargas: [],
      }),
    ).toThrow(/inestable/);
  });
});
