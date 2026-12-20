/**
 * Pruebas del módulo 3.10 (dados sobre pilotes). Casos calculados a mano dentro de cada prueba: reparto rígido
 * de cargas (Bowles, Foundation Analysis and Design, cap. 18; McCormac y Brown, cap. 12, "footings on piles"),
 * regla de interpolación de C.15.5.4 y Tabla C.15.11-1. Sin ejemplo publicado con página transcrito: "sin
 * verificación externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { pesoUnitario } from '../../materiales/materiales';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { calcularDado, dadoPorDefecto, fraccionCortante } from './dado';

const base = dadoPorDefecto;
const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);

describe('Dado sobre 4 pilotes — reacciones', () => {
  const r = calcularDado(base);
  const v = r.valores;
  it('reparto rígido: P/n ± My x / Σx²', () => {
    const W = gc * 2000 * 2000 * 900;
    const P = 1500e3 + W;
    const My = 60e6;
    const Sx2 = 4 * 600 ** 2;
    expect(v.reacciones[1].servicio).toBeCloseTo(P / 4 + (My * 600) / Sx2, 3);
    expect(v.reacciones[0].servicio).toBeCloseTo(P / 4 - (My * 600) / Sx2, 3);
    // Mayorada 1.2D + 1.6L (sin el peso del dado)
    expect(v.reacciones[1].mayorada).toBeCloseTo(2000e3 / 4 + (80e6 * 600) / Sx2, 3);
  });

  it('flexión en la cara: Mu = Σ R (u − c/2) con los pilotes del lado más cargado', () => {
    const R = 2000e3 / 4 + (80e6 * 600) / (4 * 600 ** 2);
    expect(v.Mux).toBeCloseTo(2 * R * (600 - 250), 0);
    // En y, el momento My no cambia la suma de cada fila: 2 × P/4
    expect(v.Muy).toBeCloseTo(2 * (2000e3 / 4) * (600 - 250), 0);
  });

  it('punzonamiento de la columna con la interpolación de C.15.5.4', () => {
    const b = 500 + v.d;
    const delta = 600 - b / 2; // pilotes en (±600, ±600): dentro del perímetro si es negativo
    const f = Math.max(0, Math.min(1, delta / 400 + 0.5));
    expect(v.punzColumna.Vu).toBeCloseTo(2000e3 * f, 0);
    expect(v.punzColumna.bo).toBeCloseTo(4 * b, 6);
  });

  it('punzonamiento del pilote de esquina: dos lados de la sección cuadrada equivalente', () => {
    const lado = Math.sqrt((Math.PI * 400 ** 2) / 4);
    const x0 = 600 - lado / 2 - v.d / 2;
    expect(v.punzPilote.lados).toBe(2);
    expect(v.punzPilote.bo).toBeCloseTo(2 * (1000 - x0), 6);
  });

  it('refuerzo mínimo del pilote (Tabla C.15.11-1, DMO/DES): 0.005 Ag, 4 barras, L/2 ≥ 6 m', () => {
    const Ag = (Math.PI * 400 ** 2) / 4;
    expect(v.pilote.nBarras).toBe(Math.max(4, Math.ceil((0.005 * Ag) / 199)));
    expect(v.pilote.longitud).toBe(6000);
    expect(v.pilote.sSup).toBe(75);
    const dmi = calcularDado({ ...base, disipacion: 'DMI', longitudPilote: 15000 });
    expect(dmi.valores.pilote.longitud).toBe(5000);
    expect(dmi.valores.pilote.sSup).toBe(100);
    expect(dmi.valores.pilote.estribo).toBe(2);
  });
});

describe('Dado — regla de C.15.5.4 y validación', () => {
  it('fracción del pilote que produce cortante', () => {
    expect(fraccionCortante(200, 400)).toBe(1); // centro a dp/2 hacia afuera
    expect(fraccionCortante(-200, 400)).toBe(0); // centro a dp/2 hacia adentro
    expect(fraccionCortante(0, 400)).toBe(0.5);
    expect(fraccionCortante(100, 400)).toBe(0.75);
  });

  it('cortante en una dirección con un pilote en posición intermedia', () => {
    // Dos pilotes en x = ±800; sección crítica en c/2 + d
    const r = calcularDado({
      ...base,
      D: { P: 1000e3, Mx: 0, My: 0 },
      L: { P: 0, Mx: 0, My: 0 },
      pilotes: [
        { x: -800, y: 0 },
        { x: 800, y: 0 },
      ],
      Bx: 2400,
      By: 800,
      h: 700,
    });
    const d = r.valores.d;
    const f = Math.max(0, Math.min(1, (800 - (250 + d)) / 400 + 0.5));
    expect(r.valores.Vux).toBeCloseTo(1.4 * 500e3 * f, 0);
  });

  it('pilote fuera del dado y momento sin brazo', () => {
    expect(() => calcularDado({ ...base, pilotes: [{ x: 900, y: 0 }] })).toThrow();
    expect(() =>
      calcularDado({
        ...base,
        pilotes: [
          { x: 0, y: -600 },
          { x: 0, y: 600 },
        ],
      }),
    ).toThrow();
  });
});
