/**
 * Recipientes a presión.
 * - Hibbeler, "Mecánica de materiales", 8.ª ed., ejemplo 8.1 (página por confirmar): cilindro de diámetro interior
 *   4 pie y espesor 1/2 pulg con σadm = 20 ksi → p = 417 psi (cilindro) y 833 psi (esfera). Convertido a SI
 *   (1 pulg = 25,4 mm; 1 ksi = 6,894757 MPa). Tolerancia 0,1 % por el redondeo de la respuesta del libro.
 * - Lamé (Timoshenko, Resistencia de materiales, t. II): fórmulas cerradas σθ,máx = p(b²+a²)/(b²−a²),
 *   σr = −p en la cara interior; esfera σt = p(b³+2a³)/[2(b³−a³)]. Tolerancia 1e-9 relativa.
 */
import { describe, expect, it } from 'vitest';
import { calcularRecipiente, type EntradaRecipiente } from './recipientes';

const base: EntradaRecipiente = {
  forma: 'cilindro',
  a: 24 * 25.4,
  t: 0.5 * 25.4,
  pi: 1,
  pe: 0,
  tapas: true,
  teoria: 'delgada',
  E: 200000,
  nu: 0.3,
  sAdm: 0,
};
const ksi = 6.894757;
const psi = ksi / 1000;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('Recipientes a presión', () => {
  it('Hibbeler ej. 8.1: presión máxima del cilindro (417 psi) por esfuerzo circunferencial', () => {
    const r = calcularRecipiente({ ...base, pi: 417 * psi });
    expect(rel(r.valores.interior.sT, 20 * ksi)).toBeLessThan(1e-3);
    expect(rel(r.valores.interior.sZ, 10 * ksi)).toBeLessThan(1e-3);
    // Espesor requerido con σadm = 20 ksi: 0,5 pulg
    const r2 = calcularRecipiente({ ...base, pi: 417 * psi, sAdm: 20 * ksi });
    expect(rel(r2.valores.tReq, 0.5 * 25.4)).toBeLessThan(1e-3);
  });

  it('Hibbeler ej. 8.1: presión máxima de la esfera (833 psi)', () => {
    const r = calcularRecipiente({ ...base, forma: 'esfera', pi: 833 * psi });
    expect(rel(r.valores.interior.sT, 20 * ksi)).toBeLessThan(1e-3);
    expect(r.valores.interior.sZ).toBe(r.valores.interior.sT);
  });

  it('Lamé, cilindro con presión interna: σθ,máx = p(b²+a²)/(b²−a²), σr = −p, σz = pa²/(b²−a²)', () => {
    const a = 100;
    const b = 150;
    const p = 50;
    const r = calcularRecipiente({ ...base, a, t: b - a, pi: p, teoria: 'auto' });
    expect(r.valores.teoria).toBe('gruesa');
    expect(rel(r.valores.interior.sT, (p * (b * b + a * a)) / (b * b - a * a))).toBeLessThan(1e-9);
    expect(rel(r.valores.interior.sR, -p)).toBeLessThan(1e-9);
    expect(Math.abs(r.valores.exterior.sR)).toBeLessThan(1e-9);
    expect(rel(r.valores.interior.sZ, (p * a * a) / (b * b - a * a))).toBeLessThan(1e-9);
  });

  it('Lamé, cilindro con presión externa: σθ en la cara interior = −2 pe b²/(b²−a²)', () => {
    const a = 80;
    const b = 120;
    const pe = 30;
    const r = calcularRecipiente({ ...base, a, t: b - a, pi: 0, pe, teoria: 'gruesa' });
    expect(rel(r.valores.interior.sT, (-2 * pe * b * b) / (b * b - a * a))).toBeLessThan(1e-9);
    expect(rel(r.valores.exterior.sR, -pe)).toBeLessThan(1e-9);
  });

  it('Lamé, esfera: σt interior = p(b³+2a³)/[2(b³−a³)]', () => {
    const a = 200;
    const b = 260;
    const p = 40;
    const r = calcularRecipiente({ ...base, forma: 'esfera', a, t: b - a, pi: p, teoria: 'gruesa' });
    expect(rel(r.valores.interior.sT, (p * (b ** 3 + 2 * a ** 3)) / (2 * (b ** 3 - a ** 3)))).toBeLessThan(
      1e-9,
    );
    expect(rel(r.valores.interior.sR, -p)).toBeLessThan(1e-9);
  });

  it('la solución de pared gruesa converge a la de pared delgada para r/t grande (radio medio)', () => {
    const e = { ...base, a: 1000, t: 2, pi: 1 };
    const g = calcularRecipiente({ ...e, teoria: 'gruesa' }).valores.interior.sT;
    // σθ,máx(Lamé) ≈ p(a + t/2)/t + p/2 para t ≪ a
    expect(rel(g, 1000 / 2 + 1)).toBeLessThan(1e-3);
  });

  it('presión admisible por von Mises y verificación en rojo cuando no cumple', () => {
    const r = calcularRecipiente({ ...base, a: 100, t: 50, pi: 50, teoria: 'gruesa', sAdm: 100 });
    // σvm interior por unidad de presión con tapas: √3·b²/(b²−a²)
    const unit = (Math.sqrt(3) * 150 ** 2) / (150 ** 2 - 100 ** 2);
    expect(rel(r.valores.pAdm, 100 / unit)).toBeLessThan(1e-9);
    expect(r.verificaciones.some((x) => !x.cumple)).toBe(true);
  });

  it('con presión externa el intervalo admisible es [pMin, pAdm]: con pi = pe y tapas el estado es hidrostático', () => {
    // a = 100, b = 200, pe = 500 MPa, tapas cerradas: con pi = pe, σθ = σr = σz = −pe y σvm = 0 (Lamé), así que
    // pi = 500 es admisible; con pi = 0, σvm interior = √(4/3)·pe·b²/(b²−a²)·… = 1154.7 MPa > 100 → hay un mínimo.
    const e = { ...base, a: 100, t: 100, pe: 500, pi: 500, teoria: 'gruesa' as const, sAdm: 100 };
    const r = calcularRecipiente(e);
    expect(r.valores.interior.vonMises).toBeLessThan(1e-9);
    const vmCon = (pi: number) => {
      const q = calcularRecipiente({ ...e, pi, sAdm: 0 }).valores;
      return Math.max(q.interior.vonMises, q.exterior.vonMises);
    };
    expect(vmCon(0)).toBeCloseTo(Math.sqrt(4 / 3) * 1000, 6);
    expect(r.valores.pAdmMin).toBeGreaterThan(0);
    expect(r.valores.pAdmMin).toBeLessThan(500);
    expect(r.valores.pAdm).toBeGreaterThan(500);
    expect(vmCon(r.valores.pAdm)).toBeCloseTo(100, 6);
    expect(vmCon(r.valores.pAdmMin)).toBeCloseTo(100, 6);
  });
  it('sin tapas y presión externa alta ninguna presión interna cumple: pAdm no definida (NaN) y advertencia', () => {
    // Sin tapas σz = 0; con pi = pe, σθ = σr = −pe → σvm = pe = 500 > 100 y el mínimo sigue por encima del admisible.
    const r = calcularRecipiente({
      ...base,
      a: 100,
      t: 100,
      pe: 500,
      pi: 0,
      tapas: false,
      teoria: 'gruesa',
      sAdm: 100,
    });
    expect(Number.isNaN(r.valores.pAdm)).toBe(true);
    expect(r.advertencias.join(' ')).toMatch(/no está definida/);
  });
});
