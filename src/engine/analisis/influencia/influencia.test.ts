/**
 * Líneas de influencia y trenes de carga. Casos cerrados de Hibbeler, "Análisis estructural", 8.ª ed., cap. 6
 * (líneas de vigas simples y efecto de cargas concentradas) y cap. 10 (Müller-Breslau, viga continua); las páginas
 * quedan pendientes de confirmar (PENDIENTES.md). Camión CCP-14 3.6.1.2.2 calculado a mano. Tolerancia 1e-6.
 */
import { describe, expect, it } from 'vitest';
import { CAMION_DISENO, CARGA_CARRIL } from '../../norma/ccp14/cargas';
import { calcularInfluencia, type EntradaInfluencia } from './influencia';

const EI = 1e14;
const simple = (L: number, efecto: EntradaInfluencia['efecto']): EntradaInfluencia => ({
  tramos: [{ L, EI }],
  apoyos: ['articulado', 'articulado'],
  efecto,
  tren: null,
  carril: 0,
});
const y = (r: ReturnType<typeof calcularInfluencia>, x: number) =>
  r.valores.linea.find((p) => Math.abs(p.x - x) < 1e-6)!.y;

describe('Viga simplemente apoyada', () => {
  it('reacción izquierda: y = 1 − x/L', () => {
    const r = calcularInfluencia(simple(10000, { tipo: 'reaccion', apoyo: 0 }));
    for (const x of [0, 2500, 5000, 10000]) expect(y(r, x)).toBeCloseTo(1 - x / 10000, 9);
  });
  it('cortante en a = 3 m: −x/L a la izquierda y 1 − x/L a la derecha (salto unitario)', () => {
    const r = calcularInfluencia(simple(10000, { tipo: 'cortante', x: 3000 }));
    const sec = r.valores.linea.filter((p) => Math.abs(p.x - 3000) < 1e-9).map((p) => p.y);
    expect(Math.min(...sec)).toBeCloseTo(-0.3, 6);
    expect(Math.max(...sec)).toBeCloseTo(0.7, 6);
    expect(y(r, 8000)).toBeCloseTo(0.2, 9);
  });
  it('momento en el centro de 20 m: pico L/4 y camión CCP-14 = 1370 kN·m; carril wL²/8', () => {
    // Eje central de 160 kN en el centro: 160·5 + 160·(5 − 2.15) + 40·(5 − 2.15) = 1370 kN·m.
    const r = calcularInfluencia({
      ...simple(20000, { tipo: 'momento', x: 10000 }),
      tren: CAMION_DISENO,
      carril: CARGA_CARRIL.w,
    });
    expect(y(r, 10000)).toBeCloseTo(5000, 3);
    expect(r.valores.max!.valor / 1e6).toBeCloseTo(1370, 6);
    expect(r.valores.max!.separacion[1]).toBe(4300);
    expect(r.valores.carril.positivo / 1e6).toBeCloseTo((10.3 * 20 ** 2) / 8, 6);
    expect(r.valores.min!.valor).toBeCloseTo(0, 6);
  });
});

describe('Viga continua de dos luces iguales (Müller-Breslau)', () => {
  const L = 8000;
  const r = calcularInfluencia({
    tramos: [
      { L, EI },
      { L, EI },
    ],
    apoyos: ['articulado', 'articulado', 'articulado'],
    efecto: { tipo: 'reaccion', apoyo: 1 },
    tren: { nombre: 'P', cargas: [100e3], separaciones: [] },
    carril: 10,
  });
  it('reacción central: y = x(3L² − x²)/(2L³) en el primer tramo', () => {
    for (const x of [2000, 4000, 6000])
      expect(y(r, x)).toBeCloseTo((x * (3 * L ** 2 - x ** 2)) / (2 * L ** 3), 6);
    expect(y(r, L)).toBeCloseTo(1, 9);
  });
  // Área por trapecios sobre la línea muestreada (cúbica entre muestras): tolerancia relativa 1e-4.
  it('carga uniforme en las dos luces: R = 10wL/8', () => {
    expect(Math.abs(r.valores.carril.positivo / ((10 * 10 * L) / 8) - 1)).toBeLessThan(1e-4);
  });
  it('una carga concentrada: máximo cuando está sobre el apoyo', () => {
    expect(r.valores.max!.valor).toBeCloseTo(100e3, 3);
  });
});

describe('Voladizo', () => {
  it('momento en el empotramiento: y = −x', () => {
    const r = calcularInfluencia({
      tramos: [{ L: 4000, EI }],
      apoyos: ['empotrado', 'libre'],
      efecto: { tipo: 'momento', x: 0 },
      tren: null,
      carril: 0,
    });
    expect(y(r, 4000)).toBeCloseTo(-4000, 6);
    expect(y(r, 1000)).toBeCloseTo(-1000, 6);
  });
  it('valida el apoyo de la reacción', () => {
    expect(() =>
      calcularInfluencia({
        tramos: [{ L: 4000, EI }],
        apoyos: ['empotrado', 'libre'],
        efecto: { tipo: 'reaccion', apoyo: 1 },
        tren: null,
        carril: 0,
      }),
    ).toThrow(/apoyo/);
  });
});

describe('Sección en el extremo derecho (revisión de la fase 2)', () => {
  it('momento en el empotramiento derecho de una viga de dos luces: igual al de la sección justo a su izquierda', () => {
    const base = (x: number): EntradaInfluencia => ({
      tramos: [
        { L: 10000, EI },
        { L: 10000, EI },
      ],
      apoyos: ['articulado', 'articulado', 'empotrado'],
      efecto: { tipo: 'momento', x },
      tren: null,
      carril: 0,
    });
    const extremo = calcularInfluencia(base(20000));
    const cerca = calcularInfluencia(base(20000 - 1e-3));
    // Carga unitaria en el centro del segundo tramo: el empotramiento toma momento negativo apreciable
    expect(y(extremo, 15000)).toBeLessThan(-1000);
    for (const x of [5000, 12500, 15000, 17500]) expect(y(extremo, x)).toBeCloseTo(y(cerca, x), 0);
  });
});
