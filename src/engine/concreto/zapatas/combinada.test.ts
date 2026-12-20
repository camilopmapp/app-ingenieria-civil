/**
 * Pruebas del módulo 3.7 (zapatas combinadas). Casos calculados a mano dentro de cada prueba con la estática del
 * método rígido (McCormac y Brown, Design of Reinforced Concrete, cap. 12, sección "Combined footings"; Nilson,
 * Design of Concrete Structures, cap. 15). No se transcribe un ejemplo con página porque los libros usan ACI 318
 * en unidades inglesas, así que el módulo queda "sin verificación externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { pesoUnitario } from '../../materiales/materiales';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { calcularCombinada, combinadaPorDefecto, presionLineal, type EntradaCombinada } from './combinada';

// Columna 1 de 400 × 400 en el lindero (eje a 200 mm del borde), columna 2 de 500 × 500 a 5 m.
const base: EntradaCombinada = {
  ...combinadaPorDefecto,
  columnas: [
    { cx: 400, cy: 400, D: 600e3, L: 400e3 },
    { cx: 500, cy: 500, D: 900e3, L: 600e3 },
  ],
  separacion: 5000,
  voladizoIzq: 200,
};
const manual: EntradaCombinada = { ...base, dimensionar: false, Lz: 6400, B: 3400 };

describe('Zapata combinada — dimensionamiento', () => {
  it('L para presión uniforme y B con la presión admisible neta', () => {
    const r = calcularCombinada(base);
    // Resultante de servicio: 1500·5000/2500 = 3000 mm desde la columna 1 → L = 2(200 + 3000) = 6400 mm
    expect(r.valores.Lz).toBe(6400);
    const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
    const qn = 0.15 - gc * 800 - 18e-6 * 700;
    const B = Math.ceil(2500e3 / (qn * 6400) / 50) * 50;
    expect(r.valores.B).toBe(B);
    // Presión de servicio uniforme (resultante en el centro) e igual a P/A con peso propio
    const P = 2500e3 + (gc * 800 + 18e-6 * 700) * 6400 * B;
    expect(r.valores.qmaxServicio).toBeCloseTo(P / (6400 * B), 6);
    expect(r.valores.qminServicio).toBeCloseTo(P / (6400 * B), 6);
  });
});

describe('Zapata combinada — análisis longitudinal con presión uniforme', () => {
  // 1.2D + 1.6L: P1 = 1360 kN, P2 = 2040 kN; resultante en x = 200 + 2040·5000/3400 = 3200 = L/2
  const w = 3400e3 / 6400; // N/mm
  const P1 = 1360e3;
  const r = calcularCombinada(manual);

  it('momento negativo máximo donde V = 0: M = w x²/2 − P1 (x − x1)', () => {
    const x = P1 / w; // 2560 mm
    const M = (w * x * x) / 2 - P1 * (x - 200);
    expect(r.valores.xMuNeg).toBeCloseTo(x, 0);
    expect(r.valores.MuNeg / -M).toBeCloseTo(1, 6);
  });

  it('momento positivo máximo bajo la columna 2 (carga repartida en su ancho)', () => {
    const q2 = 2040e3 / 500;
    const x = (P1 - q2 * 4950) / (w - q2); // V = 0 dentro de la columna 2
    const M = (w * x * x) / 2 - P1 * (x - 200) - (q2 * (x - 4950) ** 2) / 2;
    expect(Math.abs(r.valores.MuPos - M) / M).toBeLessThan(0.005);
  });

  it('equilibrio: V y M se anulan en el extremo derecho', () => {
    for (const est of r.valores.estaciones) {
      const fin = est[est.length - 1];
      expect(Math.abs(fin.V)).toBeLessThan(1e-6 * 3400e3);
      expect(Math.abs(fin.M)).toBeLessThan(1e-6 * 3400e3 * 6400);
    }
  });

  it('punzonamiento: columna de borde con 3 lados y columna interior con 4', () => {
    const { d, dT } = r.valores;
    const dp = (d + dT) / 2;
    const [p1, p2] = r.valores.punzonamiento;
    expect(p1.lados).toBe(3);
    expect(p1.bo).toBeCloseTo(400 + dp + 2 * (400 + dp / 2), 6);
    expect(p2.lados).toBe(4);
    expect(p2.bo).toBeCloseTo(4 * (500 + dp), 6);
    // Columna 2 interior: Vu = Pu − q·(c + d)²
    const q = 3400e3 / (6400 * 3400);
    expect(p2.Vu).toBeCloseTo(2040e3 - q * (500 + dp) ** 2, -1);
  });

  it('franja transversal: Mu = (Pu/B)(B − cy)²/8', () => {
    const [f1, f2] = r.valores.franjas;
    expect(f1.Mu).toBeCloseTo(((1360e3 / 3400) * (3400 - 400) ** 2) / 8, -2);
    expect(f2.Mu).toBeCloseTo(((2040e3 / 3400) * (3400 - 500) ** 2) / 8, -2);
    // Franja de la columna de borde recortada en el borde: 400 + dt/2
    expect(f1.x1 - f1.x0).toBeCloseTo(400 + r.valores.dT / 2, 6);
  });
});

describe('Zapata combinada — presión no uniforme y validación', () => {
  it('presión triangular (e > L/6): resultante y momento en equilibrio', () => {
    const P = 1000;
    const L = 6000;
    const e = 1500;
    const w = presionLineal(P, e, L);
    let F = 0;
    let M = 0;
    const m = 60000;
    for (let i = 0; i < m; i++) {
      const x = ((i + 0.5) * L) / m;
      F += (w(x) * L) / m;
      M += (w(x) * (x - L / 2) * L) / m;
    }
    expect(F).toBeCloseTo(P, 3);
    expect(M / P).toBeCloseTo(e, 1);
    // q máx = 2P / (3(L/2 − e)) por unidad de longitud
    expect(w(L)).toBeCloseTo((2 * P) / (3 * (L / 2 - e)), 9);
    expect(w(0)).toBe(0);
  });

  it('zapata excéntrica: equilibrio en el extremo y presión trapezoidal', () => {
    const r = calcularCombinada({ ...manual, Lz: 7200 });
    for (const est of r.valores.estaciones) {
      const fin = est[est.length - 1];
      expect(Math.abs(fin.V)).toBeLessThan(1e-6 * 3400e3);
      expect(Math.abs(fin.M)).toBeLessThan(1e-6 * 3400e3 * 7200);
    }
    expect(r.valores.qmaxServicio).toBeGreaterThan(r.valores.qminServicio);
  });

  it('entradas inválidas', () => {
    expect(() => calcularCombinada({ ...base, voladizoIzq: 100 })).toThrow();
    expect(() => calcularCombinada({ ...base, separacion: 300 })).toThrow();
    expect(() => calcularCombinada({ ...manual, Lz: 4000 })).toThrow();
  });
});
