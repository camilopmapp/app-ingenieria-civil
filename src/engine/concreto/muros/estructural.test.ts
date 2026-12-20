/**
 * Pruebas del módulo 3.14 (muros estructurales). Casos calculados a mano dentro de cada prueba con las ecuaciones
 * de la NSR-10 (C.21-10, C.21-11, C.11-27, C.21-8) y el equilibrio de una sección con refuerzo concentrado en los
 * extremos (método de Wight y MacGregor, Reinforced Concrete, 6.ª ed., cap. 11, resuelto aquí por bisección
 * independiente). Sin ejemplo publicado con página transcrito: "sin verificación externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import { barra } from '../../norma/nsr10/barras';
import {
  calcularMuroEstructural,
  capasMuro,
  muroEstructuralPorDefecto as d,
  type EntradaMuroEstructural,
} from './estructural';

describe('Flexión pura con refuerzo solo en los extremos', () => {
  const e: EntradaMuroEstructural = {
    ...d,
    lw: 3000,
    h: 200,
    hw: 9000,
    fc: 28,
    fy: 420,
    disipacion: 'DMI',
    nBorde: 2,
    barraBorde: 6,
    lb: 1400, // zona de borde que ocupa casi todo el muro: sin barras de alma
    sVertical: 1000,
    cargas: [{ Pu: 0, Mu: 100e6, Vu: 50e3 }],
  };
  it('Mn por equilibrio (bloque de Whitney, acero a compresión elástico)', () => {
    const capas = capasMuro(e);
    expect(capas.length).toBe(2); // sin barras de alma
    const As = 2 * barra(6).area;
    const y0 = capas[0].y;
    const dd = 3000 - y0;
    const b1 = 0.85;
    const res = (c: number) => {
      const fs1 = Math.max(-420, Math.min(420, (600 * (c - y0)) / c));
      const a = b1 * c;
      return 0.85 * 28 * a * 200 - (y0 < a ? 0.85 * 28 * As : 0) + As * fs1 - As * 420;
    };
    let lo = 1;
    let hi = 1500;
    for (let i = 0; i < 100; i++) {
      const m = (lo + hi) / 2;
      if (res(m) > 0) hi = m;
      else lo = m;
    }
    const c = (lo + hi) / 2;
    const fs1 = Math.max(-420, Math.min(420, (600 * (c - y0)) / c));
    const a = b1 * c;
    const Cc = 0.85 * 28 * a * 200;
    const Cs = As * (fs1 - (y0 < a ? 0.85 * 28 : 0)); // concreto desplazado solo dentro del bloque
    const Mn = Cc * (1500 - a / 2) + Cs * (1500 - y0) + As * 420 * (dd - 1500);
    const v = calcularMuroEstructural(e).valores;
    expect(v.cargas[0].Mn / Mn).toBeCloseTo(1, 4);
    expect(v.cargas[0].phiMn / (0.9 * Mn)).toBeCloseTo(1, 3); // εt > 0.005
  });
});

describe('Cortante en el plano', () => {
  it("DES: Vn = Acv(αc√f'c + ρt fy) con αc = 0.17 (hw/ℓw ≥ 2)", () => {
    const v = calcularMuroEstructural(d).valores;
    const Acv = 250 * 4000;
    const rhoT = (2 * barra(4).area) / (250 * 250);
    const Vn = Acv * (0.17 * Math.sqrt(28) + rhoT * 420);
    expect(v.cargas[0].phiVn).toBeCloseTo(v.cargas[0].phiV * Vn, 3);
  });

  it('DES: αc interpolado (hw/ℓw = 1.75 → 0.21)', () => {
    const v = calcularMuroEstructural({ ...d, hw: 7000 }).valores;
    const Acv = 250 * 4000;
    const rhoT = (2 * barra(4).area) / (250 * 250);
    const Vn = Math.min(Acv * (0.21 * Math.sqrt(28) + rhoT * 420), 0.83 * Acv * Math.sqrt(28));
    expect(v.cargas[0].phiVn).toBeCloseTo(v.cargas[0].phiV * Vn, 3);
  });

  it('DMI: Vc por C.11-27 cuando gobierna, con d = 0.8ℓw', () => {
    const e: EntradaMuroEstructural = {
      ...d,
      disipacion: 'DMI',
      hw: 3000,
      cargas: [{ Pu: 1000e3, Mu: 800e6, Vu: 600e3 }],
    };
    const v = calcularMuroEstructural(e).valores;
    const dd = 3200;
    const Vc27 = 0.27 * Math.sqrt(28) * 250 * dd + (1000e3 * dd) / (4 * 4000);
    // C.11-28: Mu en ℓw/2 = 800e6 − 600e3·1500 < 0 → Mc = 0 → Mc/Vu − ℓw/2 < 0: no aplica
    const Vs = (2 * barra(4).area * 420 * dd) / 250;
    expect(v.cargas[0].phiVn).toBeCloseTo(0.75 * Math.min(Vc27 + Vs, 0.83 * Math.sqrt(28) * 250 * dd), 2);
  });
});

describe('Elementos de borde', () => {
  it('método de desplazamientos: c límite = ℓw/(600·max(δu/hw, 0.007)) y 0.0035 en DMO', () => {
    expect(calcularMuroEstructural(d).valores.cargas[0].cLimite).toBeCloseTo(4000 / (600 * 0.007), 8);
    const dmo = calcularMuroEstructural({ ...d, disipacion: 'DMO', deltaU: 30 }).valores;
    expect(dmo.cargas[0].cLimite).toBeCloseTo(4000 / (600 * 0.0035), 8);
  });

  it("método de esfuerzos: σ = Pu/Ag + 6Mu/(h ℓw²) contra 0.2f'c", () => {
    const r = calcularMuroEstructural({ ...d, metodoBorde: 'esfuerzos' });
    const s = 3000e3 / (250 * 4000) + (6 * 4500e6) / (250 * 4000 ** 2);
    expect(r.valores.cargas[0].sigma).toBeCloseTo(s, 10);
    expect(r.valores.bordeRequerido).toBe(s > 0.2 * 28);
    // Separación por C.21-8 con 4 ramas (una por fila) en la dirección del muro
    const s2 = (4 * barra(3).area * 420) / (0.09 * (500 - 40) * 28);
    expect(r.valores.sBorde).toBeLessThanOrEqual(Math.min(s2, 250 / 3) + 1e-9);
  });
});

describe('Validación', () => {
  it('número impar de barras de borde', () => {
    expect(() => calcularMuroEstructural({ ...d, nBorde: 5 })).toThrow(ErrorEntrada);
  });
});
