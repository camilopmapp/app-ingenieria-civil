import { describe, expect, it } from 'vitest';
import { moduloConcreto, pesoUnitario } from './materiales';

describe('materiales', () => {
  // NSR-10 C.8.5.1: Ec = 4700√f'c. Para f'c = 21 MPa → 21 538 MPa (cálculo directo de la fórmula de la norma).
  it("Ec = 4700√f'c", () => {
    expect(moduloConcreto(21)).toBeCloseTo(21538.1, 1);
  });
  // ACI 318-08 R8.5.1 (equivalente a C.8.5.1): con wc = 2320 kg/m³ la fórmula con densidad da ≈ 4700√f'c.
  it('fórmula con densidad coincide aprox. con la de peso normal para wc ≈ 2320 kg/m³', () => {
    const r = moduloConcreto(28, 2320) / moduloConcreto(28);
    expect(r).toBeGreaterThan(0.98);
    expect(r).toBeLessThan(1.03);
    expect(() => moduloConcreto(28, 3000)).toThrow();
  });
  it('peso unitario del concreto reforzado 2400 kg/m³ → 23,52 kN/m³', () => {
    expect(pesoUnitario(2400) * 1e6).toBeCloseTo(23.52, 10);
  });
});
