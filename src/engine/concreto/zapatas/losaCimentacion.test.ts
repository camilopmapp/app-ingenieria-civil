/**
 * Pruebas del módulo 3.9 (losas de cimentación, método rígido convencional). Casos calculados a mano dentro de
 * cada prueba siguiendo el procedimiento de Das, Principles of Foundation Engineering (cap. 6, "conventional rigid
 * method") y ACI 336.2R. Sin ejemplo publicado con página transcrito: "sin verificación externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { pesoUnitario } from '../../materiales/materiales';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import {
  calcularLosaCimentacion,
  losaCimentacionPorDefecto,
  planoPresiones,
  type EntradaLosaCimentacion,
} from './losaCimentacion';

const base = losaCimentacionPorDefecto;

describe('Losa de cimentación — presiones', () => {
  it('plano de presiones: q = P/A (1 ± 6e/L) para una carga excéntrica en x', () => {
    const p = planoPresiones(10000, 8000, [{ x: 6000, y: 4000, P: 1000e3 }]);
    const A = 80e6;
    expect(p.q0).toBeCloseTo(1000e3 / A, 12);
    expect(p.q0 + p.gx * 5000).toBeCloseTo((1000e3 / A) * (1 + (6 * 1000) / 10000), 12);
    expect(p.gy).toBe(0);
  });

  it('grilla simétrica: presión uniforme igual a (ΣP + W)/A', () => {
    const r = calcularLosaCimentacion(base);
    const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
    const Ps = 4 * 600e3 + 4 * 1050e3 + 1800e3;
    const A = 13500 * 13500;
    const W = (gc * 750 + 18e-6 * 750) * A;
    expect(r.valores.qmax).toBeCloseTo((Ps + W) / A, 9);
    expect(r.valores.qmin).toBeCloseTo((Ps + W) / A, 9);
  });
});

describe('Losa de cimentación — franja interior y punzonamiento', () => {
  const r = calcularLosaCimentacion(base);
  const fr = r.valores.franjas.find((f) => f.direccion === 'x' && Math.abs(f.linea - 6750) < 1)!;

  it('franja central en x: F y momento negativo máximo a mano', () => {
    // 1.2D + 1.6L: esquinas 800, bordes 1400, interior 2400 kN → total 11 200 kN
    const q = 11200e3 / (13500 * 13500);
    const R = q * 6000 * 13500;
    const SQ = 1400e3 + 2400e3 + 1400e3;
    const F = (R + SQ) / 2 / SQ;
    expect(fr.ancho).toBe(6000);
    expect(fr.F).toBeCloseTo(F, 9);
    const w = (R + SQ) / 2 / 13500;
    const P1 = F * 1400e3;
    const x = P1 / w; // V = 0 entre la columna 1 y la 2
    const M = (w * x * x) / 2 - P1 * (x - 750);
    expect(Math.abs(fr.MuNeg + M) / -M).toBeLessThan(0.003);
  });

  it('equilibrio de cada franja: V y M nulos en el extremo', () => {
    for (const f of r.valores.franjas) {
      const fin = f.estaciones[f.estaciones.length - 1];
      expect(Math.abs(fin.V)).toBeLessThan(1);
      expect(Math.abs(fin.M)).toBeLessThan(1e-6 * 1e10);
    }
  });

  it('punzonamiento de la columna interior: bo = 4(c + d), Vu = Pu − q (c + d)²', () => {
    const dp = (r.valores.d.infX + r.valores.d.infY) / 2;
    const p = r.valores.punzonamiento[4];
    expect(p.lados).toBe(4);
    expect(p.bo).toBeCloseTo(4 * (500 + dp), 6);
    const q = 11200e3 / (13500 * 13500);
    expect(p.Vu).toBeCloseTo(2400e3 - q * (500 + dp) ** 2, -1);
  });

  it('columna de esquina con voladizo corto: sección de 2 lados', () => {
    const e: EntradaLosaCimentacion = {
      ...base,
      Lx: 13000,
      Ly: 13000,
      columnas: base.columnas.map((c) => ({ ...c, x: c.x - 250, y: c.y - 250 })),
    };
    const rr = calcularLosaCimentacion(e);
    const dp = (rr.valores.d.infX + rr.valores.d.infY) / 2;
    const p = rr.valores.punzonamiento[0];
    expect(p.lados).toBe(2);
    expect(p.bo).toBeCloseTo(2 * (500 + 250 + dp / 2), 6);
  });
});

describe('Losa de cimentación — validación', () => {
  it('columna fuera de la losa o sin columnas', () => {
    expect(() => calcularLosaCimentacion({ ...base, columnas: [] })).toThrow();
    expect(() =>
      calcularLosaCimentacion({ ...base, columnas: [{ x: 100, y: 100, cx: 500, cy: 500, D: 1e5, L: 0 }] }),
    ).toThrow();
  });
});
