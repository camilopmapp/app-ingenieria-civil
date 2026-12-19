import { describe, expect, it } from 'vitest';
import { BARRAS, barra } from './barras';

// Coherencia interna de la Tabla C.3.5.3-2 de la NSR-10: el área nominal debe corresponder a π·db²/4
// (la tabla redondea a mm² enteros) y la masa a ρacero·área (ρ = 7850 kg/m³ usada por las normas de producto).
describe('Barras NSR-10 Tabla C.3.5.3-2', () => {
  it('incluye No. 2 a No. 11', () => {
    expect(BARRAS.map((b) => b.numero)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
  it('área ≈ π·db²/4 (tolerancia 2 %)', () => {
    for (const b of BARRAS) expect(Math.abs(b.area - (Math.PI * b.db ** 2) / 4) / b.area).toBeLessThan(0.02);
  });
  it('masa ≈ 7850 kg/m³ × área (tolerancia 2 %)', () => {
    for (const b of BARRAS) expect(Math.abs(b.masa - (7850 * b.area) / 1e6) / b.masa).toBeLessThan(0.02);
  });
  it('valores puntuales transcritos', () => {
    expect(barra(4)).toMatchObject({ db: 12.7, area: 129, masa: 0.994 });
    expect(barra(8)).toMatchObject({ db: 25.4, area: 510, masa: 3.973 });
    expect(() => barra(12)).toThrow();
  });
});
