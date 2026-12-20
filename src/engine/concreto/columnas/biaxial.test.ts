/**
 * Pruebas del módulo 3.6 (flexión biaxial). Sin ejemplo publicado que use compatibilidad exacta con eje neutro
 * inclinado: los libros (McCormac 9.ª ed. cap. 11; Nilson 13.ª ed. sec. 8.11) resuelven la flexión biaxial con el
 * método aproximado de Bresler, que no coincide con la superficie exacta. Por eso se verifica contra:
 *  - el diagrama uniaxial del módulo 1.2 (otra implementación, con franjas) cuando el eje neutro es paralelo a
 *    un lado, tolerancia 1e-6 relativa;
 *  - un cálculo a mano del eje neutro a 45° con bloque triangular, tolerancia 1e-6;
 *  - Po en forma cerrada (C.10.3.6) y simetría de la sección cuadrada.
 * Registrado en PENDIENTES.md como "sin verificación externa".
 */
import { describe, expect, it } from 'vitest';
import { barra } from '../../norma/nsr10/barras';
import { beta1 } from '../seccion';
import {
  barrasBiaxial,
  biaxialPorDefecto,
  calcularBiaxial,
  estadoBiaxial,
  type EntradaBiaxial,
} from './biaxial';
import { capasColumna, columnaPorDefecto, diagramaInteraccion, momentoResistente } from './columna';
import { estado, rectangulo } from '../seccion';

const base: EntradaBiaxial = { ...biaxialPorDefecto };

describe('Flexión biaxial — eje neutro paralelo a un lado = diagrama uniaxial (módulo 1.2)', () => {
  it('θ = 90°: Pn y Mnx iguales al cálculo por franjas con flexión según h', () => {
    const col = { ...columnaPorDefecto, b: base.b, h: base.h, nCara: base.nx, nLateral: base.ny };
    const capas = capasColumna(col);
    const barras = barrasBiaxial(base);
    for (const c of [60, 150, 250, 400, 700]) {
      const u = estado(rectangulo(col.b, col.h), capas, col.fc, col.fy, c, col.h / 2);
      const bi = estadoBiaxial(base, barras, Math.PI / 2, c);
      expect(bi.Pn).toBeCloseTo(u.P, -1);
      expect(Math.abs(bi.Mnx - u.M) / Math.abs(u.M)).toBeLessThan(1e-6);
      expect(Math.abs(bi.Mny)).toBeLessThan(1e-3 * Math.abs(u.M));
      expect(bi.epsT).toBeCloseTo(u.epsT, 9);
    }
  });

  it('θ = 0°: Mny igual al uniaxial con b y h intercambiados', () => {
    const col = { ...columnaPorDefecto, b: base.h, h: base.b, nCara: base.ny + 2, nLateral: base.nx - 2 };
    const capas = capasColumna(col);
    const barras = barrasBiaxial(base);
    for (const c of [80, 200, 350]) {
      const u = estado(rectangulo(col.b, col.h), capas, col.fc, col.fy, c, col.h / 2);
      const bi = estadoBiaxial(base, barras, 0, c);
      expect(Math.abs(bi.Pn - u.P)).toBeLessThan(1e-6 * Math.abs(u.P) + 1);
      expect(Math.abs(bi.Mny - u.M) / Math.abs(u.M)).toBeLessThan(1e-6);
    }
  });
});

describe('Flexión biaxial — cálculo a mano a 45°', () => {
  it('sección cuadrada con 4 barras de esquina y bloque triangular', () => {
    const e: EntradaBiaxial = { ...base, b: 400, h: 400, nx: 2, ny: 0, barra: 8, fc: 28, fy: 420 };
    const barras = barrasBiaxial(e);
    const c = 200;
    const r = estadoBiaxial(e, barras, Math.PI / 4, c);
    // A mano: profundidad medida desde la esquina (200, 200) en la dirección (1, 1)/√2.
    const a = beta1(28) * c; // 0.85·200 = 170 mm
    const L = a * Math.SQRT2; // catetos del triángulo comprimido
    const Ablq = (L * L) / 2; // = a²
    const xc = 200 - L / 3;
    let P = 0.85 * 28 * Ablq;
    let Mx = P * xc;
    const g = 40 + barra(3).db + barra(8).db / 2; // al centro de la barra desde la cara
    const Ab = barra(8).area;
    const xb = 200 - g;
    for (const [x, y] of [
      [xb, xb],
      [-xb, xb],
      [xb, -xb],
      [-xb, -xb],
    ]) {
      const prof = (400 - x - y) / Math.SQRT2; // esquina comprimida en u·p = 400/√2
      const eps = (0.003 * (c - prof)) / c;
      let fs = Math.max(-420, Math.min(420, 200000 * eps));
      if (prof <= a && fs > 0) fs -= 0.85 * 28;
      P += fs * Ab;
      Mx += fs * Ab * y;
    }
    expect(Math.abs(r.Pn - P) / Math.abs(P)).toBeLessThan(1e-6);
    expect(Math.abs(r.Mnx - Mx) / Math.abs(Mx)).toBeLessThan(1e-6);
    // Simetría: Mnx = Mny a 45° en sección cuadrada con refuerzo simétrico
    expect(Math.abs(r.Mnx - r.Mny) / r.Mnx).toBeLessThan(1e-9);
  });
});

describe('Flexión biaxial — resultados del módulo', () => {
  it('Po en forma cerrada (C.10.3.6) y la superficie llega a Po con c grande', () => {
    const r = calcularBiaxial(base);
    const Ag = base.b * base.h;
    const Ast = (2 * base.nx + 2 * base.ny) * barra(base.barra).area;
    expect(r.valores.Ast).toBeCloseTo(Ast, 6);
    expect(r.valores.Po).toBeCloseTo(0.85 * 28 * (Ag - Ast) + 420 * Ast, 3);
    expect(r.valores.phiPnMax).toBeCloseTo(0.75 * 0.65 * r.valores.Po, 3);
    const s = estadoBiaxial(base, barrasBiaxial(base), 0.7, 1e6);
    expect(s.Pn / r.valores.Po).toBeCloseTo(1, 4);
  });

  it('carga sobre un eje: razón igual a Mu/φMn del diagrama uniaxial', () => {
    const Pu = 900e3;
    const Mux = 150e6;
    const r = calcularBiaxial({ ...base, cargas: [{ Pu, Mux, Muy: 0 }] });
    const col = { ...columnaPorDefecto, b: base.b, h: base.h, nCara: base.nx, nLateral: base.ny };
    const d = diagramaInteraccion(col, 400);
    const phiMn = momentoResistente(d.curva, Pu, d.phiPnMax);
    expect(r.valores.verificaciones[0].razon).toBeCloseTo(Mux / phiMn, 2);
  });

  it('sección cuadrada: el contorno es simétrico y a 45° la capacidad es menor que sobre el eje', () => {
    const e: EntradaBiaxial = {
      ...base,
      b: 450,
      h: 450,
      nx: 3,
      ny: 1,
      cargas: [
        { Pu: 800e3, Mux: 100e6, Muy: 100e6 },
        { Pu: 800e3, Mux: 100e6 * Math.SQRT2, Muy: 0 },
        { Pu: 800e3, Mux: 0, Muy: 100e6 * Math.SQRT2 },
      ],
    };
    const r = calcularBiaxial(e);
    const [d45, dx, dy] = r.valores.verificaciones;
    expect(dx.razon).toBeCloseTo(dy.razon, 6);
    expect(d45.phiMnx).toBeCloseTo(d45.phiMny, -3);
    // Misma magnitud de momento: la dirección diagonal es más exigida
    expect(d45.razon).toBeGreaterThan(dx.razon);
    for (const p of r.valores.contornos[0]) expect(Number.isFinite(p.Mx) && Number.isFinite(p.My)).toBe(true);
  });

  it('Pu mayor que φPn,max no cumple y entradas inválidas lanzan error', () => {
    const r = calcularBiaxial({ ...base, cargas: [{ Pu: 1e10, Mux: 0, Muy: 0 }] });
    expect(r.verificaciones.some((v) => !v.cumple)).toBe(true);
    expect(() => calcularBiaxial({ ...base, b: 50 })).toThrow();
    expect(() => calcularBiaxial({ ...base, cargas: [] })).toThrow();
  });
});
