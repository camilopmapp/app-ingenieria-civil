/**
 * Pruebas del módulo 3.4 (vigas con cartelas).
 *
 * Sin ejemplo publicado con página a mano (ver PENDIENTES.md, "sin verificación externa"). Las referencias se
 * calculan dentro de cada prueba por un camino independiente del motor:
 * - Momentos de empotramiento de un elemento de inercia variable por compatibilidad de giros (método de las
 *   fuerzas / analogía de la columna: Hibbeler, "Structural Analysis", cap. 10 y sec. 12.5 sobre elementos no
 *   prismáticos; McCormac, "Structural Analysis", cap. de elementos no prismáticos), integrando 1/I(x) con
 *   Simpson de 4000 intervalos. El motor, en cambio, ensambla rigideces de segmentos prismáticos.
 * - Equilibrio vertical con el volumen de concreto en forma cerrada.
 * - Diseño de sección rectangular con la ecuación cuadrática de Whitney (Nilson, "Design of Concrete
 *   Structures", 14.ª ed., cap. 3).
 */
import { describe, expect, it } from 'vitest';
import { moduloConcreto, pesoUnitario } from '../../materiales/materiales';
import { barra } from '../../norma/nsr10/barras';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { calcularCartelas, cartelasPorDefecto, type EntradaCartelas } from './cartelas';

const base = (cambios: Partial<EntradaCartelas>): EntradaCartelas => ({
  ...cartelasPorDefecto,
  pesoPropio: false,
  patronVivo: false,
  ...cambios,
});

/** Momentos de empotramiento [MA, MB] (negativos, en valor absoluto) de una viga biempotrada de luz L. */
function empotramiento(L: number, w: number, h: (x: number) => number, b: number) {
  const m = 4000;
  const dx = L / m;
  let f11 = 0;
  let f12 = 0;
  let f22 = 0;
  let tA = 0;
  let tB = 0;
  for (let q = 0; q <= m; q++) {
    const x = q * dx;
    const c = q === 0 || q === m ? 1 : q % 2 ? 4 : 2;
    const g = (c * 12) / (b * h(x) ** 3);
    const M0 = (w * x * (L - x)) / 2;
    const u = 1 - x / L;
    const v = x / L;
    f11 += g * u * u;
    f12 += g * u * v;
    f22 += g * v * v;
    tA += g * M0 * u;
    tB += g * M0 * v;
  }
  const det = f11 * f22 - f12 * f12;
  return { MA: (tA * f22 - tB * f12) / det, MB: (f11 * tB - f12 * tA) / det };
}

const wu = (wD: number, wL: number) => Math.max(1.4 * wD, 1.2 * wD + 1.6 * wL);

describe('Vigas con cartelas: análisis', () => {
  it('sin cartelas reproduce la viga biempotrada prismática (wL²/12 y wL²/24)', () => {
    // Hibbeler, Structural Analysis, tabla de momentos de empotramiento (contraportada): wL²/12.
    const e = base({
      tramos: [{ L: 6000, wD: 20, wL: 10, izq: { a: 0, dh: 0 }, der: { a: 0, dh: 0 } }],
      apoyos: ['empotrado', 'empotrado'],
      anchoApoyos: [0, 0],
    });
    const r = calcularCartelas(e).valores.tramos[0];
    const w = wu(20, 10);
    expect(r.MuNegIzq / 1e6).toBeCloseTo((w * 6000 ** 2) / 12 / 1e6, 3);
    expect(r.MuNegDer / 1e6).toBeCloseTo((w * 6000 ** 2) / 12 / 1e6, 3);
    expect(r.MuPos / 1e6).toBeCloseTo((w * 6000 ** 2) / 24 / 1e6, 2);
  });

  it('cartelas rectas simétricas: momento de empotramiento por compatibilidad de giros (±0.3 %)', () => {
    const L = 8000;
    const a = 2000;
    const dh = 400;
    const h0 = 450;
    const e = base({
      h: h0,
      forma: 'recta',
      tramos: [{ L, wD: 25, wL: 0, izq: { a, dh }, der: { a, dh } }],
      apoyos: ['empotrado', 'empotrado'],
      anchoApoyos: [0, 0],
    });
    const h = (x: number) => h0 + dh * Math.max(0, 1 - x / a, 1 - (L - x) / a);
    const ref = empotramiento(L, 1.4 * 25, h, e.b);
    const r = calcularCartelas(e).valores.tramos[0];
    expect(Math.abs(r.MuNegIzq / ref.MA - 1)).toBeLessThan(0.003);
    expect(Math.abs(r.MuNegDer / ref.MB - 1)).toBeLessThan(0.003);
    // La cartela atrae momento: mayor que wL²/12 de la prismática
    expect(r.MuNegIzq).toBeGreaterThan((1.4 * 25 * L * L) / 12);
    expect(r.MuNegIzqPrismatica / 1e6).toBeCloseTo((1.4 * 25 * L * L) / 12 / 1e6, 3);
  });

  it('cartela parabólica en un solo extremo: momentos asimétricos por compatibilidad (±0.3 %)', () => {
    const L = 7000;
    const a = 2100;
    const dh = 350;
    const h0 = 400;
    const e = base({
      h: h0,
      forma: 'parabolica',
      tramos: [{ L, wD: 30, wL: 0, izq: { a: 0, dh: 0 }, der: { a, dh } }],
      apoyos: ['empotrado', 'empotrado'],
      anchoApoyos: [0, 0],
    });
    const h = (x: number) => {
      const s = L - x;
      return s >= a ? h0 : h0 + dh * (1 - s / a) ** 2;
    };
    const ref = empotramiento(L, 1.4 * 30, h, e.b);
    const r = calcularCartelas(e).valores.tramos[0];
    expect(Math.abs(r.MuNegIzq / ref.MA - 1)).toBeLessThan(0.003);
    expect(Math.abs(r.MuNegDer / ref.MB - 1)).toBeLessThan(0.003);
    expect(r.MuNegDer).toBeGreaterThan(r.MuNegIzq);
  });

  it('equilibrio: la suma de reacciones con 1.4D iguala la carga total con el peso propio variable', () => {
    const e: EntradaCartelas = {
      ...cartelasPorDefecto,
      pesoPropio: true,
      patronVivo: false,
      tramos: cartelasPorDefecto.tramos.map((t) => ({ ...t, wL: 0 })),
    };
    const r = calcularCartelas(e).valores;
    const gamma = pesoUnitario(DENSIDADES['Concreto reforzado']);
    // Área lateral en forma cerrada: h·ΣL + por cada cartela recta Δh·a/2 + Δh·(c/2) dentro del apoyo
    let area = 0;
    e.tramos.forEach((t, k) => {
      area += e.h * t.L;
      if (t.izq.dh > 0) area += t.izq.dh * (t.izq.a / 2 + e.anchoApoyos[k] / 2);
      if (t.der.dh > 0) area += t.der.dh * (t.der.a / 2 + e.anchoApoyos[k + 1] / 2);
    });
    const total = 1.4 * (e.tramos.reduce((s, t) => s + t.wD * t.L, 0) + gamma * e.b * area);
    const suma = r.reaccionesMax.reduce((s, R) => s + R, 0);
    expect(Math.abs(suma / total - 1)).toBeLessThan(1e-4);
  });
});

describe('Vigas con cartelas: diseño', () => {
  it('la sección en la cara usa d con la altura de la cartela y As coincide con Whitney (±0.5 %)', () => {
    const e = base({
      fc: 28,
      fy: 420,
      h: 450,
      tramos: [{ L: 8000, wD: 25, wL: 10, izq: { a: 1600, dh: 300 }, der: { a: 1600, dh: 300 } }],
      apoyos: ['empotrado', 'empotrado'],
      anchoApoyos: [0, 0],
    });
    const v = calcularCartelas(e).valores;
    const s = v.secciones.find((x) => x.nombre === 'cara izquierda')!;
    const d = 450 + 300 - e.recubrimiento - barra(e.estribo).db - barra(e.barraSup).db / 2;
    expect(s.h).toBeCloseTo(750, 6);
    expect(s.d).toBeCloseTo(d, 6);
    // Whitney: Mu/φ = As fy (d − As fy /(1.7 f'c b)) → cuadrática en As
    const Mn = s.Mu / 0.9;
    const A = e.fy ** 2 / (1.7 * e.fc * e.b);
    const As = (e.fy * d - Math.sqrt((e.fy * d) ** 2 - 4 * A * Mn)) / (2 * A);
    const AsMin = Math.max((0.25 * Math.sqrt(e.fc) * e.b * d) / e.fy, (1.4 * e.b * d) / e.fy);
    expect(Math.abs(s.AsReq / Math.max(As, AsMin) - 1)).toBeLessThan(0.005);
    expect(s.barras * barra(e.barraSup).area).toBeGreaterThanOrEqual(s.AsReq);
  });

  it('cantidades: volumen de concreto con las cartelas en forma cerrada', () => {
    const e = base({
      tramos: [{ L: 8000, wD: 20, wL: 10, izq: { a: 1500, dh: 300 }, der: { a: 1500, dh: 300 } }],
      apoyos: ['articulado', 'articulado'],
      anchoApoyos: [400, 400],
    });
    const v = calcularCartelas(e).valores;
    const ln = 8000 - 400;
    const vol = e.b * (e.h * ln + (2 * (300 * 1500)) / 2);
    expect(v.cantidades.concreto).toBeCloseTo(vol / 1e9, 4);
    expect(v.cantidades.aceroTotal).toBeGreaterThan(0);
  });

  it('Ec del análisis es 4700√f′c y el módulo rechaza cartelas más largas que la luz libre', () => {
    expect(calcularCartelas(base({})).valores.Ec).toBeCloseTo(moduloConcreto(28), 6);
    expect(() =>
      calcularCartelas(
        base({
          tramos: [{ L: 4000, wD: 10, wL: 5, izq: { a: 2500, dh: 200 }, der: { a: 2000, dh: 200 } }],
          apoyos: ['articulado', 'articulado'],
          anchoApoyos: [300, 300],
        }),
      ),
    ).toThrow(/más largas que la luz libre/);
  });
});
