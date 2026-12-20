/**
 * Pruebas del módulo 5.20 (aforos). Sin ejemplo resuelto publicado transcrito: los casos se calculan a mano en la
 * prueba con las fórmulas de las referencias (ver PENDIENTES, «sin verificación externa»), salvo la comparación
 * con la fórmula de Thompson Q ≈ 1,4 H^{5/2} (Sotelo, Hidráulica general, cap. 7), publicada en forma cerrada.
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import {
  calcularAforo,
  seccionMedia,
  velocidadMediaVertical,
  type EntradaAforo,
  type Vertical,
} from './aforos';

const vert = (x: number, d: number, v06: number, v02 = 0, v08 = 0, vs = 0): Vertical => ({
  x,
  d,
  v02,
  v06,
  v08,
  vs,
});

const base: EntradaAforo = {
  metodo: 'seccion-velocidad',
  verticales: [vert(0, 0, 0), vert(1, 0.4, 0.3), vert(2, 0.6, 0.5), vert(3, 0.5, 0.4), vert(4, 0, 0)],
  metodoVertical: '0.6',
  kSuperficial: 0.85,
  longitudTramo: 10,
  tiempos: [20, 22, 18],
  volumen: 0.02,
  vertedero: { tipo: 'triangular', H: 0.2, L: 1, contracciones: 0, theta: Math.PI / 2, Cd: 0.58 },
};

describe('Aforos', () => {
  it('sección media: q = V·d·(x_{i+1} − x_{i−1})/2, a mano', () => {
    // Verticales interiores con ancho 1 m: 0,3·0,4 + 0,5·0,6 + 0,4·0,5 = 0,12 + 0,30 + 0,20 = 0,62 m³/s.
    const r = calcularAforo(base);
    expect(r.valores.Q).toBeCloseTo(0.62, 10);
    expect(r.valores.A).toBeCloseTo(0.4 + 0.6 + 0.5, 10);
    expect(r.valores.V).toBeCloseTo(0.62 / 1.5, 10);
    // Verticales no equidistantes: ancho de la vertical en x=1 con vecinas en 0 y 3 → 1,5 m.
    const s = seccionMedia([vert(0, 0, 0), vert(1, 1, 1), vert(3, 0, 0)], '0.6', 1);
    expect(s[1].ancho).toBeCloseTo(1.5, 12);
    expect(s[0].ancho).toBeCloseTo(0.5, 12);
    // Con 3 verticales interiores, cada una pasa del 10 %: se advierte.
    expect(r.advertencias.some((a) => a.includes('10 %'))).toBe(true);
  });

  it('velocidad media en la vertical: 0.6, 0.2-0.8, 3 puntos y superficial', () => {
    const p = vert(0, 1, 0.5, 0.6, 0.3, 0.7);
    expect(velocidadMediaVertical(p, '0.6', 0.85)).toBe(0.5);
    expect(velocidadMediaVertical(p, '0.2-0.8', 0.85)).toBeCloseTo(0.45, 12);
    expect(velocidadMediaVertical(p, '3-puntos', 0.85)).toBeCloseTo((0.6 + 1 + 0.3) / 4, 12);
    expect(velocidadMediaVertical(p, 'superficial', 0.85)).toBeCloseTo(0.595, 12);
  });

  it('vertedero triangular 90°, Cd = 0,58, comparado con Thompson Q ≈ 1,4 H^{5/2} (tolerancia 3 %)', () => {
    const r = calcularAforo({ ...base, metodo: 'vertedero' });
    expect(r.valores.Q).toBeCloseTo((8 / 15) * 0.58 * Math.sqrt(2 * 9.80665) * 0.2 ** 2.5, 12);
    expect(Math.abs(r.valores.Q / (1.4 * 0.2 ** 2.5) - 1)).toBeLessThan(0.03);
  });

  it('vertedero rectangular de Francis con dos contracciones y Cipolletti', () => {
    const w = { ...base.vertedero, tipo: 'rectangular' as const, L: 1, H: 0.3, contracciones: 2 as const };
    expect(calcularAforo({ ...base, metodo: 'vertedero', vertedero: w }).valores.Q).toBeCloseTo(
      1.84 * 0.94 * 0.3 ** 1.5,
      12,
    );
    const c = { ...w, tipo: 'cipolletti' as const };
    expect(calcularAforo({ ...base, metodo: 'vertedero', vertedero: c }).valores.Q).toBeCloseTo(
      1.859 * 0.3 ** 1.5,
      12,
    );
  });

  it('volumétrico y flotador', () => {
    // 20 L en 20, 22 y 18 s → t̄ = 20 s → 1 L/s.
    const v = calcularAforo({ ...base, metodo: 'volumetrico' });
    expect(v.valores.Q).toBeCloseTo(0.001, 12);
    expect(v.valores.cvTiempos).toBeCloseTo(0.1, 12);
    // Flotador: vs = 10/20 = 0,5 m/s; V = 0,425 m/s; A trapecial = 0,2 + 0,5 + 0,55 + 0,25 = 1,5 m².
    const f = calcularAforo({ ...base, metodo: 'flotador' });
    expect(f.valores.A).toBeCloseTo(1.5, 12);
    expect(f.valores.Q).toBeCloseTo(0.425 * 1.5, 12);
  });

  it('valida entradas', () => {
    expect(() =>
      calcularAforo({ ...base, verticales: [vert(0, 0, 0), vert(0, 1, 1), vert(1, 0, 0)] }),
    ).toThrow(ErrorEntrada);
    expect(() => calcularAforo({ ...base, metodo: 'volumetrico', tiempos: [0] })).toThrow(ErrorEntrada);
    const w = { ...base.vertedero, tipo: 'rectangular' as const, L: 0.1, H: 0.6, contracciones: 2 as const };
    expect(() => calcularAforo({ ...base, metodo: 'vertedero', vertedero: w })).toThrow(/ancho efectivo/);
  });
});
