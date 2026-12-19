/**
 * Círculo de Mohr y esfuerzos combinados.
 * - Beer, Johnston y DeWolf, "Mecánica de materiales", problema modelo 7.1 (σx = 50, σy = −10, τxy = 40 MPa):
 *   σ1 = 70, σ2 = −30 MPa, θp = 26.6°, τmax = 50 MPa (página por confirmar en PENDIENTES.md).
 * - Hibbeler, "Mecánica de materiales", ejemplo de transformación (σx = −80, σy = 50, τxy = −25 MPa, θ = −30°)
 *   calculado con las ecuaciones de transformación (página por confirmar).
 * - Estado triaxial con valores propios conocidos y combinados con fórmulas de flexión y torsión.
 * Tolerancia: 1e-9 MPa salvo ángulos (1e-6°).
 */
import { describe, expect, it } from 'vitest';
import { calcularMohr, esfuerzosCombinados, valoresPropios3 } from './mohr';

describe('Esfuerzo plano', () => {
  it('Beer y Johnston, problema modelo 7.1', () => {
    const r = calcularMohr({ sx: 50, sy: -10, txy: 40, theta: 0 });
    expect(r.valores.s1).toBeCloseTo(70, 9);
    expect(r.valores.s2).toBeCloseTo(-30, 9);
    expect((r.valores.thetaP * 180) / Math.PI).toBeCloseTo((Math.atan(80 / 60) * 90) / Math.PI, 6);
    expect(r.valores.tauMaxPlano).toBeCloseTo(50, 9);
    // σz = 0 queda entre σ1 y σ2: τabs = (70 − (−30))/2 = 50
    expect(r.valores.tauMaxAbs).toBeCloseTo(50, 9);
  });
  it('transformación a θ: invariantes σx + σy y ecuaciones de transformación', () => {
    const th = (-30 * Math.PI) / 180;
    const r = calcularMohr({ sx: -80, sy: 50, txy: -25, theta: th });
    const tr = r.valores.transformado;
    // Hibbeler: σx' = −25.8, σy' = −4.15, τx'y' = −68.8 MPa
    expect(tr.sx).toBeCloseTo(-15 + -65 * Math.cos(2 * th) + -25 * Math.sin(2 * th), 9);
    expect(tr.sx).toBeCloseTo(-25.85, 2);
    expect(tr.sy).toBeCloseTo(-4.15, 2);
    expect(tr.txy).toBeCloseTo(-68.8, 1);
    expect(tr.sx + tr.sy).toBeCloseTo(-30, 9);
  });
  it('ambos principales positivos: τabs = σ1/2 (círculo con σ3 = 0)', () => {
    const r = calcularMohr({ sx: 100, sy: 40, txy: 0, theta: 0 });
    expect(r.valores.tauMaxPlano).toBeCloseTo(30, 9);
    expect(r.valores.tauMaxAbs).toBeCloseTo(50, 9);
    expect(r.valores.vonMises).toBeCloseTo(Math.sqrt(100 ** 2 - 100 * 40 + 40 ** 2), 9);
  });
  it('cortante puro: von Mises = √3 τ y criterio de falla en rojo', () => {
    const r = calcularMohr({ sx: 0, sy: 0, txy: 150, theta: 0, fy: 250 });
    expect(r.valores.vonMises).toBeCloseTo(150 * Math.sqrt(3), 9);
    expect(r.verificaciones.find((v) => /von Mises/.test(v.descripcion))!.cumple).toBe(false);
    expect(r.verificaciones.find((v) => /Tresca/.test(v.descripcion))!.cumple).toBe(false);
  });
});

describe('Estado triaxial', () => {
  it('valores propios de un tensor con cortante en xy y σz: σz y C ± R', () => {
    const p = valoresPropios3([
      [50, 40, 0],
      [40, -10, 0],
      [0, 0, 20],
    ]);
    expect(p[0]).toBeCloseTo(70, 9);
    expect(p[1]).toBeCloseTo(20, 9);
    expect(p[2]).toBeCloseTo(-30, 9);
  });
  it('tensor completo: traza e invariante cúbico conservados', () => {
    const a = [
      [10, 4, -6],
      [4, -8, 2],
      [-6, 2, 15],
    ];
    const p = valoresPropios3(a);
    expect(p[0] + p[1] + p[2]).toBeCloseTo(17, 9);
    const det =
      a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
      a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
      a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
    expect(p[0] * p[1] * p[2]).toBeCloseTo(det, 6);
  });
});

describe('Esfuerzos combinados', () => {
  it('flexión + axial + cortante + torsión en un punto', () => {
    // Barra circular de 50 mm de diámetro: A = π25², I = π25⁴/4, J = π25⁴/2; punto en el borde superior (y = 25)
    const A = Math.PI * 25 ** 2;
    const I = (Math.PI * 25 ** 4) / 4;
    const J = 2 * I;
    const c = esfuerzosCombinados({
      N: 20e3,
      A,
      M: 500e3,
      y: 25,
      I,
      V: 0,
      Q: 0,
      t: 50,
      T: 400e3,
      rho: 25,
      J,
    });
    expect(c.sx).toBeCloseTo(20e3 / A + (500e3 * 25) / I, 9);
    expect(c.txy).toBeCloseTo((400e3 * 25) / J, 9);
  });
});
