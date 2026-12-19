import { describe, expect, it } from 'vitest';
import { calcularViga, vigaPorDefecto, type EntradaViga } from './viga';

const base: EntradaViga = structuredClone(vigaPorDefecto);

describe('viga — integración', () => {
  it('calcula sin errores el caso por defecto y entrega cantidades', () => {
    const r = calcularViga(base);
    expect(r.valores.tramos).toHaveLength(2);
    expect(r.valores.cantidades.aceroTotal).toBeGreaterThan(0);
    expect(r.pasos.length).toBeGreaterThan(20);
    for (const v of r.verificaciones) expect(Number.isFinite(v.valor)).toBe(true);
  });

  // Viga simplemente apoyada, w = 1.2·(15 + pp) + 1.6·8, L = 5 m: Mu = wu L²/8 (fórmula de Hibbeler, Análisis estructural).
  it('simplemente apoyada: Mu+ = wu L²/8 y Vu en el eje = wu L/2', () => {
    const e: EntradaViga = {
      ...base,
      tramos: [{ L: 5000, wD: 15, wL: 8, puntuales: [] }],
      apoyos: ['articulado', 'articulado'],
      anchoApoyos: [0, 0],
    };
    const r = calcularViga(e);
    const wpp = (2400 * 9.8 * 0.3 * 0.45) / 1000; // kN/m
    const wu = Math.max(1.4 * (15 + wpp), 1.2 * (15 + wpp) + 1.6 * 8);
    expect(r.valores.tramos[0].MuPos / 1e6).toBeCloseTo((wu * 25) / 8, 2);
    const V0 = Math.max(...r.valores.estaciones.filter((s) => s.x === 0).map((s) => s.VuMax));
    expect(V0 / 1e3).toBeCloseTo((wu * 5) / 2, 3);
    expect(r.valores.tramos[0].MuNegIzq).toBe(0);
  });

  // Dos luces iguales con carga uniforme (Hibbeler, tabla de vigas continuas): M en el apoyo central = wL²/8.
  it('dos luces iguales: momento negativo sobre el apoyo central = wu L²/8 (sin patrón de viva)', () => {
    const e: EntradaViga = {
      ...base,
      pesoPropio: false,
      patronVivo: false,
      tramos: [
        { L: 6000, wD: 10, wL: 0, puntuales: [] },
        { L: 6000, wD: 10, wL: 0, puntuales: [] },
      ],
      anchoApoyos: [0, 0, 0],
    };
    const r = calcularViga(e);
    const sCentro = r.valores.estaciones.filter((s) => s.tramo === 0).at(-1)!;
    expect(-sCentro.MuMin / 1e6).toBeCloseTo((1.4 * 10 * 36) / 8, 3);
  });

  it('con patrón de carga viva, el momento positivo crece respecto a carga en todos los vanos', () => {
    const sin = calcularViga({ ...base, patronVivo: false });
    const con = calcularViga({ ...base, patronVivo: true });
    expect(con.valores.tramos[0].MuPos).toBeGreaterThan(sin.valores.tramos[0].MuPos);
  });

  it('voladizo y validación de entradas', () => {
    const e: EntradaViga = {
      ...base,
      tramos: [
        { L: 5000, wD: 15, wL: 8, puntuales: [] },
        { L: 1500, wD: 15, wL: 8, puntuales: [] },
      ],
      apoyos: ['articulado', 'articulado', 'libre'],
    };
    const r = calcularViga(e);
    expect(r.valores.tramos[1].MuNegIzq).toBeGreaterThan(0);
    expect(() => calcularViga({ ...base, apoyos: ['libre', 'libre', 'libre'] })).toThrow();
    expect(() => calcularViga({ ...base, h: 50 })).toThrow(/Altura/);
  });

  it('marca en rojo una sección insuficiente (Vs > 0.66√fc bw d)', () => {
    const r = calcularViga({
      ...base,
      b: 200,
      h: 300,
      tramos: base.tramos.map((t) => ({ ...t, wD: 120, wL: 80 })),
    });
    expect(r.verificaciones.some((v) => !v.cumple)).toBe(true);
  });

  // NSR-10 C.11.1.3 (c): con una carga concentrada entre la cara y d se diseña con el cortante en la cara.
  // Estática: Vu en la cara = 1.4·300·(5000 − 350)/5000 = 390.6 kN (sin peso propio). Hallazgo de la revisión
  // adversarial de la fase 1.
  it('carga concentrada entre la cara y d: Vu en la cara y sección insuficiente en rojo', () => {
    const e: EntradaViga = {
      ...base,
      pesoPropio: false,
      tramos: [{ L: 5000, wD: 0, wL: 0, puntuales: [{ a: 350, PD: 300e3, PL: 0 }] }],
      apoyos: ['articulado', 'articulado'],
      anchoApoyos: [300, 300],
    };
    const r = calcularViga(e);
    expect(r.valores.tramos[0].VuIzq / 1e3).toBeCloseTo((1.4 * 300 * 4650) / 5000, 1);
    expect(r.verificaciones.some((v) => /Vs ≤/.test(v.descripcion) && !v.cumple)).toBe(true);
  });

  // C.12.5.2: ℓdh = 0.24·fy·db/√f'c; No. 5, f'c = 21: 0.24·420·15.9/√21 = 349.7 mm > 300 − 40 = 260 mm.
  it('anclaje con gancho que no cabe en el apoyo exterior se marca en rojo', () => {
    const r = calcularViga({
      ...base,
      fc: 21,
      barraSup: 5,
      montaje: { numero: 5, cantidad: 2 },
      anchoApoyos: base.anchoApoyos.map(() => 300),
    });
    const v = r.verificaciones.find((x) => /Apoyo exterior 1: ℓdh/.test(x.descripcion))!;
    expect(v.valor).toBeCloseTo((0.24 * 420 * 15.9) / Math.sqrt(21), 0);
    expect(v.limite).toBe(300 - base.recubrimiento);
    expect(v.cumple).toBe(false);
  });

  // Voladizo (C.9.5.2.4): Ie con la sección del apoyo (tracción arriba, As superior colocado) y Ma con D + L.
  // Cálculo independiente: Ma = (wD + wpp)L²/2 + wL L²/2; Icr de la sección rectangular fisurada con As superior
  // (ecuación cuadrática del eje neutro, Nilson, Diseño de estructuras de concreto, 12.ª ed., cap. 6); Ie por C.9-8.
  it('voladizo: Ie con la sección del apoyo y Ma con carga viva', () => {
    const e: EntradaViga = {
      ...base,
      tramos: [{ L: 3000, wD: 20, wL: 10, puntuales: [] }],
      apoyos: ['empotrado', 'libre'],
      anchoApoyos: [400, 0],
    };
    const r = calcularViga(e);
    const v = r.valores;
    const wpp = (2400 * 9.8 * 0.3 * 0.45) / 1000;
    const Ma = (((20 + wpp) * 9) / 2 + (10 * 9) / 2) * 1e6;
    const Ec = 4700 * Math.sqrt(21);
    const nM = 200000 / Ec;
    const As = 2 * 129 + v.barrasSupApoyo[0] * 199;
    const d = 450 - 40 - 9.5 - 15.9 / 2;
    // sin acero inferior en el voladizo: b c²/2 = n As (d − c)
    const b = 300;
    const c = (-nM * As + Math.sqrt((nM * As) ** 2 + 2 * b * nM * As * d)) / b;
    const Icr = (b * c ** 3) / 3 + nM * As * (d - c) ** 2;
    const Ig = (300 * 450 ** 3) / 12;
    const Mcr = (0.62 * Math.sqrt(21) * Ig) / 225;
    const Ie = (Mcr / Ma) ** 3 * Ig + (1 - (Mcr / Ma) ** 3) * Icr;
    expect(v.tramos[0].barrasInf).toBe(0);
    expect(v.tramos[0].ie / Ie).toBeCloseTo(1, 4);
  });
});
