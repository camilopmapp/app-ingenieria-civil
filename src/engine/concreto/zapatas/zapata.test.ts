/**
 * Pruebas del módulo de zapatas aisladas. Valores esperados calculados a mano con las expresiones cerradas
 * de los textos (McCormac, "Diseño de concreto reforzado", cap. 12 "Zapatas"; Braja Das, "Principios de
 * ingeniería de cimentaciones", cap. 3, presiones con excentricidad), no con la salida del programa.
 * Página exacta de un ejemplo publicado: pendiente (PENDIENTES.md, "sin verificación externa").
 * Tolerancias: 0.5 % salvo donde se indica.
 */
import { describe, expect, it } from 'vitest';
import { calcularZapata, presionContacto, zapataPorDefecto, type EntradaZapata } from './zapata';

describe('Presiones de contacto', () => {
  it('biaxial dentro del núcleo: q = P/A ± 6My/(L B²) ± 6Mx/(B L²)', () => {
    const p = presionContacto(2000, 3000, { P: 1200e3, Mx: 150e6, My: 80e6 });
    const esperado = 1200e3 / 6e6 + (6 * 80e6) / (3000 * 2000 ** 2) + (6 * 150e6) / (2000 * 3000 ** 2);
    expect(p.qmax).toBeCloseTo(esperado, 6);
    expect(p.areaComprimida).toBe(1);
  });
  it('uniaxial fuera del núcleo (Das, ec. de presión triangular): qmax = 4P/(3L(B − 2e))', () => {
    // B = L = 2 m, P = 1000 kN, e = 500 mm > B/6: qmax = 2P/(3L(B/2 − e)) = 0.6667 MPa; zona comprimida 1.5 m.
    const p = presionContacto(2000, 2000, { P: 1000e3, Mx: 0, My: 500e6 });
    expect(p.qmax).toBeCloseTo(0.6667, 3);
    expect(p.areaComprimida).toBeCloseTo(0.75, 2);
  });
  it('resultante fuera de la zapata: error de volcamiento', () => {
    expect(() => presionContacto(2000, 2000, { P: 100e3, Mx: 0, My: 120e6 })).toThrow(/voltea/);
  });
});

describe('Zapata cuadrada con carga concéntrica', () => {
  // B = L = 2.5 m, h = 600, columna 400×400, D = 800 kN, L = 400 kN, f'c = 21, barras No. 5 (db 15.9).
  const e: EntradaZapata = {
    ...zapataPorDefecto,
    B: 2500,
    L: 2500,
    h: 600,
    cx: 400,
    cy: 400,
    D: { P: 800e3, Mx: 0, My: 0 },
    Lv: { P: 400e3, Mx: 0, My: 0 },
    incluirPesoPropio: false,
    qadm: 0.25,
  };
  const r = calcularZapata(e);
  const qu = (1.2 * 800e3 + 1.6 * 400e3) / 2500 ** 2; // 0.256 MPa
  const dx = 600 - 75 - 15.9 / 2;
  const dy = 600 - 75 - 15.9 - 15.9 / 2;
  it('presión de servicio = 1200 kN / 6.25 m² = 192 kPa', () => {
    expect(r.valores.qmaxServicio * 1e3).toBeCloseTo(192, 3);
  });
  it('momento en la cara: qu·B·(1.05 m)²/2 = 352.8 kN·m', () => {
    expect(r.valores.x.Mu / 1e6).toBeCloseTo((qu * 2500 * 1050 ** 2) / 2 / 1e6, 3);
    expect(r.valores.x.Mu / 1e6).toBeCloseTo(352.8, 1);
  });
  it('cortante en una dirección a d de la cara', () => {
    expect(r.valores.x.Vu).toBeCloseTo(qu * 2500 * (1050 - dx), 0);
  });
  it("punzonamiento: Vu = Pu − qu (c + d)², vc gobernado por 0.33√f'c (C.11-33)", () => {
    const d = (dx + dy) / 2;
    const Vu = 1600e3 - qu * (400 + d) ** 2;
    const bo = 4 * (400 + d);
    expect(r.valores.punzonamiento.Vu).toBeCloseTo(Vu, -1);
    expect(r.valores.punzonamiento.vu).toBeCloseTo(Vu / (bo * d), 4);
    expect(r.valores.punzonamiento.phiVc).toBeCloseTo(0.75 * 0.33 * Math.sqrt(21), 6);
    expect(r.valores.punzonamiento.gobierna).toBe('(C.11-33)');
  });
  it('As por resistencia 1836 mm² < mínimo 0.0018·2500·600 = 2700 mm² → 14 No. 5', () => {
    expect(r.valores.x.As).toBeCloseTo(2700, 0);
    expect(r.valores.x.nBarras).toBe(14);
    expect(r.valores.x.separacion).toBeCloseTo((2500 - 150 - 15.9) / 13, 3);
  });
});

describe('Zapata rectangular: franja central (C.15.4.4.2)', () => {
  // B = 2 m (x), L = 3 m (y): las barras en x son las cortas; β = 1.5, γs = 2/2.5 = 0.8.
  const r = calcularZapata({
    ...zapataPorDefecto,
    B: 2000,
    L: 3000,
    h: 500,
    cx: 400,
    cy: 400,
    D: { P: 700e3, Mx: 0, My: 0 },
    Lv: { P: 300e3, Mx: 0, My: 0 },
    incluirPesoPropio: false,
  });
  it('barras cortas en la franja central = ⌈0.8 n⌉', () => {
    expect(r.valores.x.enFranja).toBeGreaterThanOrEqual(Math.ceil(0.8 * r.valores.x.nBarras));
    // Franja central de 2000 mm a lo largo de L = 3000 mm: dos zonas exteriores de 500 mm, separación ≤ min(3h, 450) = 450 mm
    expect(r.verificaciones.filter((v) => /franja central/.test(v.descripcion)).every((v) => v.cumple)).toBe(
      true,
    );
    expect(r.valores.y.enFranja).toBe(r.valores.y.nBarras);
  });
  it('momento en x: qu·L·(0.8 m)²/2; en y: qu·B·(1.3 m)²/2', () => {
    const qu = (1.2 * 700e3 + 1.6 * 300e3) / 6e6;
    expect(r.valores.x.Mu).toBeCloseTo((qu * 3000 * 800 ** 2) / 2, -3);
    expect(r.valores.y.Mu).toBeCloseTo((qu * 2000 * 1300 ** 2) / 2, -3);
  });
});
