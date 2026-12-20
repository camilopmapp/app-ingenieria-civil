/**
 * Losa en dos direcciones por el método de los coeficientes NSR-10 C.13.9. Los momentos de referencia se
 * calculan a mano en cada prueba con los coeficientes leídos directamente de las tablas C.13.9-1 a C.13.9-4
 * (Decreto 926 de 2010, págs. 112–113), no con la salida del motor. Sin ejemplo resuelto publicado con página:
 * anotado en PENDIENTES.md. Tolerancia 1e-9 relativa salvo indicación.
 */
import { describe, expect, it } from 'vitest';
import { calcularLosa2D, coeficiente, type EntradaLosa2D } from './losa2d';
import { C_NEGATIVO, C_POSITIVO_MUERTA, FRACCION_CARGA } from '../../norma/nsr10/losasDosDirecciones';

const base: EntradaLosa2D = {
  lx: 5000,
  ly: 6250, // m = 0.80
  contX: 2,
  contY: 2,
  negativoBordeDiscontinuo: true,
  h: 150,
  recubrimiento: 20,
  fc: 21,
  fy: 420,
  barra: 3,
  qD: 2e-3, // 2 kN/m²
  qL: 2e-3,
  pesoPropio: false,
  anchoVigas: 300,
};
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('Losa en dos direcciones (NSR-10 C.13.9)', () => {
  it('tablas transcritas: valores de control de la fila m = 1.00 y m = 0.50', () => {
    // Tabla C.13.9-1, m = 1.00: caso 2 Ca,neg = 0.045; caso 9 Cb,neg = 0.033; caso 1 sin negativo
    expect(C_NEGATIVO.a[0][1]).toBe(0.045);
    expect(C_NEGATIVO.b[0][8]).toBe(0.033);
    expect(C_NEGATIVO.a[0][0]).toBeNull();
    // Tabla C.13.9-2, m = 0.50, caso 1: Ca,D = 0.095; Tabla C.13.9-4, m = 0.50, caso 5: qa = 0.99
    expect(C_POSITIVO_MUERTA.a[10][0]).toBe(0.095);
    expect(FRACCION_CARGA.a[10][4]).toBe(0.99);
    // qa + qb = 1 en todas las filas y casos (control de transcripción, tolerancia de redondeo 0.011)
    FRACCION_CARGA.a.forEach((f, k) =>
      f.forEach((qa, c) => expect(Math.abs(qa! + FRACCION_CARGA.b[k][c]! - 1)).toBeLessThan(0.011)),
    );
  });

  it('interpolación lineal entre filas de la tabla', () => {
    // m = 0.775 entre 0.80 (0.065) y 0.75 (0.069), caso 2 Ca,neg → 0.067
    expect(coeficiente(C_NEGATIVO.a, 0.775, 2)).toBeCloseTo(0.067, 12);
  });

  it('panel interior (caso 2), m = 0.80: momentos con los coeficientes de las tablas', () => {
    const r = calcularLosa2D(base);
    const v = r.valores;
    expect(v.caso).toBe(2);
    expect(v.m).toBeCloseTo(0.8, 12);
    const qDu = 1.2 * 2e-3;
    const qLu = 1.6 * 2e-3;
    const qu = qDu + qLu;
    // Tablas, m = 0.80, caso 2: Ca,neg 0.065, Cb,neg 0.027, Ca,D 0.026, Cb,D 0.011, Ca,L 0.041, Cb,L 0.017
    expect(rel(v.a.MuNeg, 0.065 * qu * 5000 ** 2 * 1000)).toBeLessThan(1e-9);
    expect(rel(v.b.MuNeg, 0.027 * qu * 6250 ** 2 * 1000)).toBeLessThan(1e-9);
    expect(rel(v.a.MuPos, (0.026 * qDu + 0.041 * qLu) * 5000 ** 2 * 1000)).toBeLessThan(1e-9);
    expect(rel(v.b.MuPos, (0.011 * qDu + 0.017 * qLu) * 6250 ** 2 * 1000)).toBeLessThan(1e-9);
    // Cortante: qa = 0.71 → Vu = 0.71 qu la/2
    expect(rel(v.a.Vu, (0.71 * qu * 5000) / 2)).toBeLessThan(1e-9);
    // Viga corta: max(qb qu lb/2, qu la/3)
    expect(rel(v.b.cargaViga, Math.max((0.29 * qu * 6250) / 2, (qu * 5000) / 3))).toBeLessThan(1e-9);
    expect(v.esquinas).toBe(0);
  });

  it('panel de esquina (caso 4): negativo de borde discontinuo = M+/3, refuerzo de esquina y h mínimo C.9-13', () => {
    const r = calcularLosa2D({ ...base, lx: 6000, ly: 6000, contX: 1, contY: 1, h: 150 });
    const v = r.valores;
    expect(v.caso).toBe(4);
    expect(rel(v.a.MuNegDiscontinuo, v.a.MuPos / 3)).toBeLessThan(1e-12);
    expect(v.esquinas).toBe(1);
    // h ≥ 6000(0.8 + 420/1400)/(36 + 9·1) = 146.7 mm
    expect(rel(v.hMin, (6000 * (0.8 + 420 / 1400)) / 45)).toBeLessThan(1e-12);
  });

  it('dirección corta en Y: la luz menor se toma como ℓna y las continuidades se intercambian', () => {
    const r1 = calcularLosa2D({ ...base, lx: 5000, ly: 6250, contX: 2, contY: 0 }).valores;
    const r2 = calcularLosa2D({ ...base, lx: 6250, ly: 5000, contX: 0, contY: 2 }).valores;
    expect(r1.caso).toBe(5);
    expect(r2.caso).toBe(5);
    expect(r2.a.nombre).toBe('Y');
    expect(r2.a.MuPos).toBeCloseTo(r1.a.MuPos, 6);
  });

  it('m < 0.5 se rechaza (losa en una dirección) y el espesor insuficiente se marca como no cumple', () => {
    expect(() => calcularLosa2D({ ...base, lx: 3000, ly: 7000 })).toThrow(/una dirección/);
    const r = calcularLosa2D({ ...base, lx: 7000, ly: 7000, h: 120 });
    expect(r.verificaciones.find((x) => x.descripcion.startsWith('Espesor'))!.cumple).toBe(false);
  });
});
