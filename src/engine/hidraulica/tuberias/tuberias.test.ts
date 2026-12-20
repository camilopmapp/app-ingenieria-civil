/**
 * Pruebas del módulo 5.4 (tuberías con bombas).
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import {
  ajusteBomba,
  calcularTuberia,
  colebrook,
  hazenWilliams,
  swameeJain,
  type EntradaTuberia,
} from './tuberias';

const g = 9.80665;
const base: EntradaTuberia = {
  problema: 'carga',
  metodo: 'darcy',
  nu: 1.004e-6,
  tramos: [{ L: 500, D: 0.15, ks: 1.5e-6, C: 150, K: 5 }],
  dz: 30,
  dp: 0,
  Q: 0.02,
  bomba: [
    { Q: 0, H: 60 },
    { Q: 0.02, H: 52 },
    { Q: 0.04, H: 28 },
  ],
  eficiencia: 0.7,
};

describe('Tuberías', () => {
  it('Colebrook contra la aproximación explícita de Swamee y Jain (1976) en 10⁻⁶ ≤ ks/D ≤ 10⁻², 5000 ≤ Re ≤ 10⁸', () => {
    // Swamee y Jain la presentan con errores del orden de 1 % respecto a Colebrook. La diferencia calculada es
    // ≤ 1,6 % en todo el rango salvo la esquina ks/D = 10⁻², Re = 5000 (2,8 %), donde se acepta hasta 3 %.
    for (const ksD of [1e-6, 1e-4, 1e-3, 1e-2])
      for (const Re of [5e3, 1e5, 1e6, 1e8]) {
        const tol = ksD === 1e-2 && Re === 5e3 ? 0.03 : 0.016;
        expect(Math.abs(swameeJain(Re, ksD) / colebrook(Re, ksD) - 1)).toBeLessThan(tol);
      }
  });

  it('Moody: tubo liso, Re = 10⁵ → f ≈ 0,018 (tol. 2 %); laminar f = 64/Re', () => {
    expect(Math.abs(colebrook(1e5, 0) / 0.018 - 1)).toBeLessThan(0.02);
    expect(colebrook(1000, 0.001)).toBeCloseTo(0.064, 12);
  });

  it('Hazen-Williams SI (10,67) equivale a la forma inglesa hf = 4,73 L Q^1,852/(C^1,852 D^4,87) con L, D en ft y Q en ft³/s (tol. 0,5 %)', () => {
    const L = 1000;
    const Q = 0.05;
    const C = 130;
    const D = 0.2;
    const ft = 0.3048;
    const hfIngles = ((4.73 * (L / ft) * (Q / ft ** 3) ** 1.852) / (C ** 1.852 * (D / ft) ** 4.87)) * ft;
    expect(Math.abs(hazenWilliams(L, Q, C, D) / hfIngles - 1)).toBeLessThan(0.005);
  });

  it('punto de operación exacto con pérdidas solo locales y bomba cuadrática', () => {
    // Sistema: H = 20 + K Q²/(2gA²); bomba: H = 50 − 2000 Q² (tres puntos exactos de la parábola).
    const A = (Math.PI * 0.1 ** 2) / 4;
    const K = 10;
    const e: EntradaTuberia = {
      ...base,
      problema: 'bomba',
      tramos: [{ L: 1e-9, D: 0.1, ks: 0, C: 150, K }],
      dz: 20,
      bomba: [0, 0.05, 0.1].map((Q) => ({ Q, H: 50 - 2000 * Q * Q })),
    };
    const [a, b, c] = ajusteBomba(e.bomba);
    expect(a).toBeCloseTo(50, 8);
    expect(b).toBeCloseTo(0, 6);
    expect(c).toBeCloseTo(-2000, 5);
    const k = K / (2 * g * A * A);
    const r = calcularTuberia(e);
    expect(r.valores.Q).toBeCloseTo(Math.sqrt(30 / (k + 2000)), 6);
    expect(r.valores.H).toBeCloseTo(50 - 2000 * r.valores.Q ** 2, 4);
    expect(r.valores.potenciaEje).toBeCloseTo((1000 * g * r.valores.Q * r.valores.H) / 0.7, 3);
  });

  it('gravedad con pérdidas locales: Q = A √(2gH/K); carga con Darcy suma Δz + pérdidas', () => {
    const A = (Math.PI * 0.1 ** 2) / 4;
    const r = calcularTuberia({
      ...base,
      problema: 'gravedad',
      tramos: [{ L: 1e-9, D: 0.1, ks: 0, C: 150, K: 4 }],
      dz: -12,
    });
    expect(r.valores.Q).toBeCloseTo(A * Math.sqrt((2 * g * 12) / 4), 8);
    const c = calcularTuberia(base);
    const V = 0.02 / ((Math.PI * 0.15 ** 2) / 4);
    const f = colebrook((V * 0.15) / 1.004e-6, 1.5e-6 / 0.15);
    expect(c.valores.H).toBeCloseTo(30 + ((f * (500 / 0.15) + 5) * (V * V)) / (2 * g), 8);
  });

  it('valida entradas y detecta bomba que no vence la carga estática', () => {
    expect(() => calcularTuberia({ ...base, problema: 'gravedad' })).toThrow(ErrorEntrada);
    expect(() => calcularTuberia({ ...base, tramos: [] })).toThrow(ErrorEntrada);
    const r = calcularTuberia({ ...base, problema: 'bomba', dz: 80 });
    expect(r.verificaciones.some((v) => !v.cumple)).toBe(true);
    expect(r.valores.Q).toBe(0);
  });
});
