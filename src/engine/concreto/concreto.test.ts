/**
 * Pruebas de sección de concreto reforzado.
 * Los valores esperados se calculan dentro de cada prueba con las fórmulas cerradas del bloque de Whitney
 * (Nilson, "Diseño de estructuras de concreto", 12.ª ed., cap. 3; McCormac y Brown, "Diseño de concreto
 * reforzado", 8.ª ed., caps. 3–5), que son independientes del método numérico (bisección) del motor.
 * Pendiente: contrastar con ejercicios resueltos con página (ver PENDIENTES.md).
 */
import { describe, expect, it } from 'vitest';
import { Traza } from '../traza';
import { disenarCortante } from './cortante';
import { inerciaEfectiva, inerciaFisurada, momentoFisuracion } from './deflexion';
import { longitudDesarrollo, longitudGancho } from './desarrollo';
import { disenarFlexion, revisarFlexion } from './flexion';
import { beta1, ejeNeutroPara, phiFlexion, rectangulo, seccionT } from './seccion';

describe('β1 y φ (C.10.2.7.3, C.9.3.2)', () => {
  it('β1', () => {
    expect(beta1(21)).toBe(0.85);
    expect(beta1(35)).toBeCloseTo(0.8, 12);
    expect(beta1(70)).toBe(0.65);
  });
  it('φ con transición lineal', () => {
    expect(phiFlexion(0.006, 420)).toBe(0.9);
    expect(phiFlexion(0.001, 420)).toBe(0.65);
    expect(phiFlexion(0.0035, 420)).toBeCloseTo(0.65 + 0.25 * (0.0015 / 0.003), 12);
  });
});

describe('flexión — sección rectangular simplemente reforzada', () => {
  // b = 300, d = 450, As = 3 No. 8 = 1530 mm², f'c = 21, fy = 420.
  // a = As fy / (0.85 f'c b) = 120.0 mm; Mn = As fy (d − a/2) = 250.61 kN·m; c = 141.2 mm; εt = 0.00656 → φ = 0.9
  const b = 300;
  const d = 450;
  const As = 1530;
  const a = (As * 420) / (0.85 * 21 * b);
  const Mn = As * 420 * (d - a / 2);
  it('revisión: Mn y φ coinciden con Whitney', () => {
    const r = revisarFlexion(new Traza(), {
      g: { b, h: 500 },
      capas: [{ y: d, As }],
      fc: 21,
      fy: 420,
      positivo: true,
      Mu: 200e6,
      etiqueta: 'S',
    });
    expect(r.a).toBeCloseTo(a, 6);
    expect(r.Mn).toBeCloseTo(Mn, 0);
    expect(r.phi).toBe(0.9);
  });
  it('diseño: As requerido para Mu = φMn devuelve As = 1530 mm²', () => {
    const r = disenarFlexion(new Traza(), {
      Mu: 0.9 * Mn,
      g: { b, h: 500 },
      d,
      dp: 60,
      fc: 21,
      fy: 420,
      positivo: true,
    });
    expect(r.AsReq).toBeCloseTo(As, 1);
    expect(r.doble).toBe(false);
  });
  it("As,min = max(0.25√f'c/fy, 1.4/fy) bw d", () => {
    const r = disenarFlexion(new Traza(), {
      Mu: 1e6,
      g: { b, h: 500 },
      d,
      dp: 60,
      fc: 21,
      fy: 420,
      positivo: true,
    });
    expect(r.AsMin).toBeCloseTo((1.4 / 420) * b * d, 6); // 1.4 > 0.25√21 = 1.146
    expect(r.As).toBeCloseTo(Math.min(r.AsMin, (4 / 3) * r.AsReq), 6); // C.10.5.3
  });
});

describe('flexión — sección T con a > hf', () => {
  it('coincide con la descomposición ala + alma', () => {
    const bf = 750;
    const hf = 100;
    const bw = 300;
    const d = 500;
    const As = 4000;
    const fc = 21;
    const fy = 420;
    const Cf = 0.85 * fc * (bf - bw) * hf;
    const aw = (As * fy - Cf) / (0.85 * fc * bw);
    const Mn = Cf * (d - hf / 2) + (As * fy - Cf) * (d - aw / 2);
    const e = ejeNeutroPara(seccionT(bf, hf, bw, 600), [{ y: d, As }], fc, fy);
    expect(e.a).toBeCloseTo(aw, 4);
    expect(e.M).toBeCloseTo(Mn, -2);
  });
});

describe('flexión — doblemente reforzada', () => {
  it("φMn de diseño iguala Mu con εt = 0.005 y A's fluyendo", () => {
    const t = new Traza();
    const g = { b: 300, h: 500 };
    const Mu = 450e6;
    const r = disenarFlexion(t, { Mu, g, d: 440, dp: 60, fc: 28, fy: 420, positivo: true });
    expect(r.doble).toBe(true);
    // Comprobación independiente con equilibrio de fuerzas: c = 0.375 d
    const c = 0.375 * 440;
    const a = 0.85 * c;
    const Cc = 0.85 * 28 * a * 300;
    const fsP = Math.min(420, (200000 * 0.003 * (c - 60)) / c) - 0.85 * 28;
    const As = (Cc + r.AsComp * fsP) / 420;
    const Mn = Cc * (440 - a / 2) + r.AsComp * fsP * (440 - 60);
    expect(0.9 * Mn).toBeCloseTo(Mu, -3);
    expect(r.AsReq).toBeCloseTo(As, 3);
  });
});

describe('cortante (C.11)', () => {
  it("Vc = 0.17√f'c bw d y separación s = Av fyt d / Vs", () => {
    const Vc = 0.17 * Math.sqrt(21) * 300 * 450;
    const Vu = 200e3; // Vs = 161,5 kN < 0,33√21·300·450 = 204,2 kN
    const Vs = Vu / 0.75 - Vc;
    const Av = 2 * 71;
    const r = disenarCortante(new Traza(), { Vu, bw: 300, d: 450, fc: 21, fyt: 420, Av });
    expect(r.Vc).toBeCloseTo(Vc, 6);
    expect(r.sReq).toBeCloseTo((Av * 420 * 450) / Vs, 6);
    expect(r.sMax).toBe(225); // d/2
    expect(r.s % 25).toBe(0);
    expect(r.s).toBeLessThanOrEqual(r.sReq);
  });
  it("reduce s máx a la mitad cuando Vs > 0.33√f'c bw d", () => {
    const r = disenarCortante(new Traza(), { Vu: 450e3, bw: 300, d: 450, fc: 21, fyt: 420, Av: 2 * 129 });
    expect(r.sMax).toBe(112.5);
  });
});

describe('desarrollo (C.12)', () => {
  it('ℓd general con (cb+Ktr)/db limitado a 2.5', () => {
    const ld = longitudDesarrollo({ numero: 6, fc: 21, fy: 420, superior: false, cb: 60 });
    expect(ld).toBeCloseTo(((420 * 0.8) / (1.1 * Math.sqrt(21) * 2.5)) * 19.1, 6);
    const ldTop = longitudDesarrollo({ numero: 8, fc: 21, fy: 420, superior: true, cb: 30 });
    expect(ldTop).toBeCloseTo(((420 * 1.3) / (1.1 * Math.sqrt(21) * (30 / 25.4))) * 25.4, 6);
  });
  it("ℓdh = 0.24 fy db / √f'c", () => {
    expect(longitudGancho({ numero: 5, fc: 21, fy: 420 })).toBeCloseTo(
      (0.24 * 420 * 15.9) / Math.sqrt(21),
      6,
    );
  });
});

describe('deflexiones (C.9.5.2)', () => {
  it('Icr de sección rectangular coincide con kd = d[√(2ρn + (ρn)²) − ρn]', () => {
    const b = 300;
    const d = 450;
    const As = 1530;
    const nm = 9;
    const rho = As / (b * d);
    const k = Math.sqrt(2 * rho * nm + (rho * nm) ** 2) - rho * nm;
    const c = k * d;
    const Icr = (b * c ** 3) / 3 + nm * As * (d - c) ** 2;
    const r = inerciaFisurada(rectangulo(b, 500), nm, As, d);
    expect(r.c).toBeCloseTo(c, 6);
    expect(r.Icr / Icr).toBeCloseTo(1, 9);
  });
  it("Mcr = 0.62√f'c · Ig / yt y Branson", () => {
    const Ig = (300 * 500 ** 3) / 12;
    const Mcr = (0.62 * Math.sqrt(21) * Ig) / 250;
    expect(momentoFisuracion(rectangulo(300, 500), 21)).toBeCloseTo(Mcr, 3);
    expect(inerciaEfectiva(Mcr, 0.5 * Mcr, Ig, Ig / 3)).toBe(Ig);
    expect(inerciaEfectiva(Mcr, 2 * Mcr, Ig, Ig / 3)).toBeCloseTo(Ig / 8 + (7 / 8) * (Ig / 3), 3);
  });
});
