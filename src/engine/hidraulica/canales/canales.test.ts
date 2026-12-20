/**
 * Pruebas del módulo 5.7 (canales).
 * Unidades: los ejemplos de Chow están en pies; se convierten a SI (1 ft = 0,3048 m). Chow usa 1,49 en la
 * ecuación de Manning inglesa; el factor exacto es 1,486, lo que cambia el tirante en menos de 0,2 %.
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import { calcularCanal, type EntradaCanal } from './canales';
import { contorno, propiedades, type ParamsSeccion } from './secciones';

const FT = 0.3048;
const sec: ParamsSeccion = {
  tipo: 'trapezoidal',
  b: 20 * FT,
  z1: 2,
  z2: 2,
  D: 1,
  r: 0.2,
  H: 3,
  T: 2,
  puntos: [],
};
const base: EntradaCanal = {
  seccion: sec,
  incognita: 'tirante',
  Q: 400 * FT ** 3,
  y: 1,
  nManning: 0.025,
  S: 0.0016,
  Vmin: 0,
  Vmax: 0,
  bordeLibre: 0,
};

describe('Canales: Manning y profundidad crítica', () => {
  it('Chow (1959), Open-Channel Hydraulics, ej. 6.2: trapecio b = 20 ft, z = 2, n = 0,025, S = 0,0016, Q = 400 ft³/s → yn = 3,36 ft (tol. 1 %)', () => {
    const r = calcularCanal(base);
    expect(r.valores.normal.y / FT).toBeCloseTo(3.36, 1);
    expect(Math.abs(r.valores.normal.y / FT / 3.36 - 1)).toBeLessThan(0.01);
    expect(r.valores.regimen).toBe('subcrítico');
  });

  it('Chow (1959), ej. 4.2: mismo canal, profundidad crítica yc = 2,15 ft (tol. 1 %)', () => {
    const r = calcularCanal(base);
    expect(Math.abs((r.valores.critica?.y ?? 0) / FT / 2.15 - 1)).toBeLessThan(0.01);
  });

  it('Chow (1959), cap. 6, curvas de elementos hidráulicos de la sección circular (figura por confirmar): Qmax/Qlleno ≈ 1,076 en y/D ≈ 0,938', () => {
    const r = calcularCanal({
      ...base,
      seccion: { ...sec, tipo: 'circular', D: 1 },
      incognita: 'caudal',
      y: 0.5,
      nManning: 0.013,
      S: 0.001,
    });
    expect(r.valores.Qmax! / r.valores.Qlleno!).toBeCloseTo(1.076, 2);
    expect(r.valores.yQmax!).toBeCloseTo(0.938, 2);
    // A media sección el caudal es exactamente la mitad del de tubo lleno (mismo R = D/4).
    expect(r.valores.Q / r.valores.Qlleno!).toBeCloseTo(0.5, 4);
  });

  it('propiedades a sección llena: herradura estándar A = 0,8293 D², P = 3,2670 D (Chow, cap. 2, tabla de elementos de la herradura; página por confirmar); ovoide 3:2 A = 4,594 R²', () => {
    const h = propiedades(contorno({ ...sec, tipo: 'herradura', D: 1 }), true, 1);
    expect(h.A).toBeCloseTo(0.8293, 3);
    expect(h.P).toBeCloseTo(3.267, 2);
    const o = propiedades(contorno({ ...sec, tipo: 'ovoide', D: 3 }), true, 3);
    expect(o.A).toBeCloseTo(4.594, 2);
    const c = propiedades(contorno({ ...sec, tipo: 'circular', D: 2 }), true, 2);
    expect(c.A).toBeCloseTo(Math.PI, 3);
  });

  it('rectangular: yc = (q²/g)^{1/3} y Manning a mano', () => {
    const s = { ...sec, tipo: 'rectangular' as const, b: 2, H: 2 };
    const r = calcularCanal({ ...base, seccion: s, Q: 3, nManning: 0.015, S: 0.001 });
    expect(r.valores.critica!.y).toBeCloseTo(Math.cbrt(1.5 ** 2 / 9.80665), 6);
    const y = r.valores.normal.y;
    const A = 2 * y;
    const R = A / (2 + 2 * y);
    expect((A * R ** (2 / 3) * Math.sqrt(0.001)) / 0.015).toBeCloseTo(3, 6);
  });

  it('cauce natural igual a un trapecio da el mismo resultado; desborde y validaciones', () => {
    const t = { ...sec, tipo: 'trapezoidal' as const, b: 4, z1: 1.5, H: 2 };
    const nat = {
      ...sec,
      tipo: 'natural' as const,
      puntos: [
        [0, 102],
        [3, 100],
        [7, 100],
        [10, 102],
      ] as [number, number][],
    };
    const a = calcularCanal({ ...base, seccion: t, Q: 5 });
    const b = calcularCanal({ ...base, seccion: nat, Q: 5 });
    expect(b.valores.normal.y).toBeCloseTo(a.valores.normal.y, 6);
    const d = calcularCanal({ ...base, seccion: t, Q: 500 });
    expect(d.verificaciones.some((v) => !v.cumple)).toBe(true);
    expect(() => calcularCanal({ ...base, nManning: 0 })).toThrow(ErrorEntrada);
    expect(() =>
      calcularCanal({
        ...base,
        seccion: {
          ...nat,
          puntos: [
            [0, 1],
            [-1, 0],
            [2, 1],
          ],
        },
      }),
    ).toThrow(ErrorEntrada);
  });
});
