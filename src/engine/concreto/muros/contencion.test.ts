/**
 * Pruebas del módulo 3.12 (muros de contención).
 * - Coeficiente de Rankine con relleno inclinado: Braja M. Das, Principles of Foundation Engineering, 7.ª ed.,
 *   tabla de Ka de Rankine para relleno inclinado (α = 10°, φ = 30° → 0.3495), tolerancia 1e-4.
 * - Mononobe-Okabe: expresión de Das (misma obra, cap. 14) evaluada a mano para φ = 30°, δ = β = 0, kh = 0.2.
 * - Estabilidad de un muro rectangular y momento en la base de la pantalla: estática calculada a mano en la prueba.
 * Sin ejemplo completo publicado con página transcrito: "sin verificación externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import { calcularMuro, kaRankine, kaeMononobeOkabe, muroPorDefecto, type EntradaMuro } from './contencion';

describe('Coeficientes de empuje', () => {
  it('Rankine: relleno horizontal Ka = tan²(45 − φ/2) y relleno inclinado (Das, tabla, 0.3495)', () => {
    expect(kaRankine(30, 0)).toBeCloseTo(1 / 3, 10);
    expect(kaRankine(30, 10)).toBeCloseTo(0.3495, 4);
  });

  it('Mononobe-Okabe: con kh = 0 y δ = β coincide con Rankine; valor a mano para kh = 0.2', () => {
    expect(kaeMononobeOkabe(32, 12, 12, 0)).toBeCloseTo(kaRankine(32, 12), 10);
    const th = Math.atan(0.2);
    const f = Math.PI / 6;
    const raiz = Math.sqrt((Math.sin(f) * Math.sin(f - th)) / Math.cos(th));
    const kae = Math.cos(f - th) ** 2 / (Math.cos(th) ** 2 * (1 + raiz) ** 2);
    expect(kae).toBeCloseTo(0.4731, 3);
    expect(kaeMononobeOkabe(30, 0, 0, 0.2)).toBeCloseTo(kae, 10);
  });
});

describe('Muro de gravedad rectangular — estabilidad', () => {
  const e: EntradaMuro = {
    ...muroPorDefecto,
    tipo: 'gravedad',
    H: 3000,
    base: 1800,
    corona: 1800,
    taludExterior: 0,
    gammaMuro: 23e-6,
    gammaRelleno: 18e-6,
    phiRelleno: 30,
    beta: 0,
    sobrecarga: 0,
    phiFundacion: 30,
    cFundacion: 0,
  };
  const v = calcularMuro(e).valores;
  it('FS al volcamiento, al deslizamiento y excentricidad', () => {
    const W = 23e-6 * 1800 * 3000; // N/mm
    const Pa = 0.5 * (1 / 3) * 18e-6 * 3000 ** 2;
    expect(v.estatico.V).toBeCloseTo(W, 6);
    expect(v.estatico.FSvol).toBeCloseTo((W * 900) / (Pa * 1000), 8);
    expect(v.estatico.FSdes).toBeCloseTo((W * Math.tan((20 * Math.PI) / 180)) / Pa, 8);
    expect(v.estatico.e).toBeCloseTo(900 - (W * 900 - Pa * 1000) / W, 6);
    expect(v.estatico.qmax).toBeCloseTo((W / 1800) * (1 + (6 * v.estatico.e) / 1800), 8);
  });
});

describe('Muro en voladizo — pantalla', () => {
  it('Mu en la base = 1.6 Ka (γ hp³/6 + q hp²/2) por metro', () => {
    const v = calcularMuro(muroPorDefecto).valores;
    const hp = muroPorDefecto.H - muroPorDefecto.hz;
    const Ka = Math.tan(Math.PI / 4 - (32 * Math.PI) / 360) ** 2;
    const Mu = 1.6 * Ka * ((18e-6 * hp ** 3) / 6 + (10e-3 * hp ** 2) / 2) * 1000;
    expect(v.pantalla!.Mu).toBeCloseTo(Mu, -2);
    expect(v.B).toBe(1000 + 400 + 2300);
  });

  it('el caso por defecto cumple todas las verificaciones; con sismo fuerte no cumple', () => {
    const r = calcularMuro(muroPorDefecto);
    expect(r.verificaciones.filter((x) => !x.cumple)).toEqual([]);
    const s = calcularMuro({ ...muroPorDefecto, kh: 0.35 });
    expect(s.verificaciones.some((x) => !x.cumple && x.descripcion.includes('seudoestático'))).toBe(true);
  });
});

describe('Validación', () => {
  it('rechaza relleno más inclinado que su ángulo de fricción', () => {
    expect(() => calcularMuro({ ...muroPorDefecto, beta: 33, phiRelleno: 32 })).toThrow(ErrorEntrada);
  });
});
