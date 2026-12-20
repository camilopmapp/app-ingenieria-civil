/**
 * Pruebas del módulo 3.8 (zapatas conectadas). Estática de la viga de enlace calculada a mano en cada prueba
 * (McCormac y Brown, Design of Reinforced Concrete, cap. 12, "strap footings"; Bowles, Foundation Analysis and
 * Design, cap. 10). Sin ejemplo publicado con página transcrito: "sin verificación externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { pesoUnitario } from '../../materiales/materiales';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { calcularConectada, conectadaPorDefecto, type EntradaConectada } from './conectada';
import { calcularZapata } from './zapata';

const base = conectadaPorDefecto;
const manual: EntradaConectada = { ...base, dimensionar: false, L1: 2000, B1: 4000, B2: 3300 };

describe('Zapata conectada — estática de la viga de enlace', () => {
  const r = calcularConectada(manual);
  const v = r.valores;
  it('R1 = P1 s / (s − e) con e = L1/2 − c1/2', () => {
    const e = 1000 - 200;
    expect(v.e).toBe(e);
    expect(v.R1).toBeCloseTo((800e3 * 5000) / (5000 - e), 3);
    const P1u = 1.2 * 500e3 + 1.6 * 300e3;
    expect(v.R1u).toBeCloseTo((P1u * 5000) / (5000 - e), 3);
    expect(v.deltaPu).toBeCloseTo(v.R1u - P1u, 3);
  });

  it('momento máximo donde V = 0, con la carga de la columna repartida en su ancho', () => {
    const P1u = 1080e3;
    const w = v.R1u / 2000; // N/mm sobre la zapata, desde x = −200
    const q = P1u / 400; // carga de la columna en [−200, 200]
    // Para x > 200: V = w (x + 200) − P1u = 0
    const x = P1u / w - 200;
    const M = (w * (x + 200) ** 2) / 2 - P1u * x; // la columna completa tiene su resultante en x = 0
    expect(q).toBeGreaterThan(0);
    expect(Math.abs(v.MuViga + M) / -M).toBeLessThan(0.002);
    expect(Math.abs(v.xMuViga - x)).toBeLessThan(30);
  });

  it('equilibrio: el momento se anula en la columna interior y el cortante es ΔPu fuera de la zapata', () => {
    for (const est of v.estaciones) {
      const fin = est[est.length - 1];
      expect(fin.x).toBeCloseTo(5000, 6);
      expect(Math.abs(fin.M)).toBeLessThan(1e-6 * 1e9);
    }
    const est = v.estaciones[1];
    const fuera = est.filter((p) => p.x > 1800 + 1);
    for (const p of fuera) expect(p.V).toBeCloseTo(v.deltaPu, 3);
  });

  it('zapata exterior: Mu = qu L1 (B1 − bv)²/8 en la cara de la viga', () => {
    const qu = v.R1u / (2000 * 4000);
    expect(v.zapata1.Mu).toBeCloseTo((qu * 2000 * (4000 - 500) ** 2) / 8, 0);
  });

  it('zapata interior: igual al módulo 1.4 con la carga completa de la columna 2', () => {
    const z = calcularZapata({
      fc: 21,
      fy: 420,
      fcColumna: 21,
      B: 3300,
      L: 3300,
      h: 600,
      cx: 450,
      cy: 450,
      recubrimiento: 75,
      barraX: 5,
      barraY: 5,
      D: { P: 800e3, Mx: 0, My: 0 },
      Lv: { P: 500e3, Mx: 0, My: 0 },
      adicionales: [],
      qadm: 0.15,
      Df: 1500,
      gammaRelleno: 18e-6,
      incluirPesoPropio: true,
    });
    expect(v.zapata2.x.Mu).toBeCloseTo(z.valores.x.Mu, 3);
    expect(r.verificaciones.filter((x) => x.descripcion.startsWith('Zapata interior:')).length).toBe(
      z.verificaciones.length,
    );
  });
});

describe('Zapata conectada — dimensionamiento y validación', () => {
  it('dimensiones automáticas: presión de servicio ≤ qadm y B1 con la presión neta', () => {
    const r = calcularConectada(base);
    const v = r.valores;
    const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
    const qn = 0.15 - gc * 600 - 18e-6 * 900;
    const R1 = (800e3 * 5000) / (5000 - (v.L1 / 2 - 200));
    expect(v.B1).toBe(Math.ceil(R1 / (qn * v.L1) / 50 - 1e-9) * 50);
    expect(v.q1).toBeLessThanOrEqual(0.15 + 1e-12);
    expect(v.B2).toBe(Math.ceil(Math.sqrt(1300e3 / qn) / 50) * 50);
  });

  it('entradas inválidas', () => {
    expect(() => calcularConectada({ ...base, bv: 300 })).toThrow();
    expect(() => calcularConectada({ ...manual, separacion: 2000 })).toThrow();
  });
});
