/**
 * NSR-10 C.10.6.4 (C.10-4). Casos calculados a mano con la ecuación de la norma (ejemplo de la propia norma no
 * disponible; ver PENDIENTES.md, sin verificación externa). Tolerancia 1e-9.
 */
import { describe, expect, it } from 'vitest';
import { separacionMaxFisuracion } from './fisuracion';

describe('fisuración C.10.6.4', () => {
  it('fy = 420, cc = 50 mm: s ≤ 380 − 125 = 255 mm', () => {
    expect(separacionMaxFisuracion(420, 50).sMax).toBeCloseTo(255, 9);
  });
  it('fy = 420, cc = 20 mm: gobierna 300(280/fs) = 300 mm', () => {
    expect(separacionMaxFisuracion(420, 20).sMax).toBeCloseTo(300, 9);
  });
  it('fy = 280 (fs = 186.7): 380·1.5 − 2.5·40 = 470 ≤ 450 → 450 mm', () => {
    expect(separacionMaxFisuracion(280, 40).sMax).toBeCloseTo(450, 9);
  });
});
