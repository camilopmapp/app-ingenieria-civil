import { describe, expect, it } from 'vitest';
import { cantidades } from './cantidades';

describe('cantidades de obra', () => {
  it('agrupa por diámetro con la masa por metro de la Tabla C.3.5.3-2', () => {
    const c = cantidades(
      [
        { numero: 5, descripcion: 'inferior', cantidad: 3, longitud: 6000 },
        { numero: 5, descripcion: 'superior', cantidad: 2, longitud: 6000 },
        { numero: 3, descripcion: 'estribos', cantidad: 30, longitud: 1500 },
      ],
      300 * 500 * 6000,
      (300 + 2 * 500) * 6000,
    );
    expect(c.acero[0]).toMatchObject({ barra: 'No. 3', longitudTotal: 45 });
    expect(c.acero[0].masa).toBeCloseTo(45 * 0.56, 9);
    expect(c.acero[1].masa).toBeCloseTo(30 * 1.552, 9);
    expect(c.concreto).toBeCloseTo(0.9, 12);
    expect(c.formaleta).toBeCloseTo(7.8, 12);
  });
});
