/**
 * Pruebas del módulo 3.13 (muros de sótano).
 * Fórmulas de vigas con carga triangular (AISC Steel Construction Manual, 14.ª ed., Tabla 3-23, casos 2 y 12;
 * Hibbeler, Análisis estructural, apéndice de fórmulas): simplemente apoyada, Mmax = w0 L²/(9√3), reacciones
 * w0L/6 y w0L/3; apoyada-empotrada con la carga máxima en el empotramiento, R = w0L/10 y M = w0L²/15. Tolerancia
 * relativa 1e-3 (diagrama discretizado). K0 de Jaky (H.6.4-1). Sin ejemplo completo publicado: "sin verificación
 * externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import { pesoUnitario } from '../../materiales/materiales';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { calcularSotano, sotanoPorDefecto, type EntradaSotano } from './sotano';

const base: EntradaSotano = {
  ...sotanoPorDefecto,
  H: 3500,
  t: 250,
  phi: 30,
  rsc: 1,
  gamma: 18e-6,
  zw: 1e6,
  sobrecarga: 0,
  apoyos: [
    { z: 0, tipo: 'articulado' },
    { z: 3500, tipo: 'articulado' },
  ],
};
const L = 3500;
const w0 = 1.6 * 0.5 * 18e-6 * L * 1000; // N/mm por metro de muro, K0 = 0.5

describe('Muro de sótano de una luz, carga triangular', () => {
  it('K0 = 1 − sen φ y presión en la base', () => {
    const v = calcularSotano(base).valores;
    expect(v.K).toBeCloseTo(0.5, 12);
    expect(v.presiones.at(-1)!.suelo).toBeCloseTo(0.5 * 18e-6 * L, 12);
  });

  it('articulado-articulado: Mmax = w0L²/(9√3), reacciones w0L/6 y w0L/3', () => {
    const v = calcularSotano(base).valores;
    expect(v.MuInt / ((w0 * L ** 2) / (9 * Math.sqrt(3)))).toBeCloseTo(1, 3);
    const [arriba, abajo] = [...v.reacciones].sort((a, b) => a.z - b.z);
    expect(arriba.R).toBeCloseTo((w0 * L) / 6, 3);
    expect(abajo.R).toBeCloseTo((w0 * L) / 3, 3);
  });

  it('articulado arriba y empotrado abajo: R = w0L/10, M = w0L²/15', () => {
    const v = calcularSotano({
      ...base,
      apoyos: [
        { z: 0, tipo: 'articulado' },
        { z: 3500, tipo: 'empotrado' },
      ],
    }).valores;
    const arriba = v.reacciones.find((q) => q.z === 0)!;
    expect(arriba.R).toBeCloseTo((w0 * L) / 10, 3);
    expect(v.MuExt / ((w0 * L ** 2) / 15)).toBeCloseTo(1, 3);
  });
});

describe('Nivel freático y sobreconsolidación', () => {
  it('presión con suelo sumergido y agua; K con RSC', () => {
    const gw = pesoUnitario(DENSIDADES['Agua dulce']);
    const v = calcularSotano({ ...base, zw: 1500, gammaSat: 20e-6, sobrecarga: 10e-3, rsc: 4 }).valores;
    const K = 0.5 * 4 ** 0.5;
    expect(v.K).toBeCloseTo(K, 12);
    const p = v.presiones.at(-1)!;
    expect(p.suelo).toBeCloseTo(K * (18e-6 * 1500 + (20e-6 - gw) * 2000 + 10e-3), 12);
    expect(p.agua).toBeCloseTo(gw * 2000, 12);
  });
});

describe('Verificaciones y validación', () => {
  it('el caso por defecto cumple; un muro de 150 mm no cumple el espesor mínimo', () => {
    expect(calcularSotano(sotanoPorDefecto).verificaciones.every((x) => x.cumple)).toBe(true);
    const r = calcularSotano({ ...sotanoPorDefecto, t: 150 });
    expect(r.verificaciones.find((x) => x.descripcion.startsWith('Espesor'))!.cumple).toBe(false);
  });

  it('rechaza un muro con un solo apoyo articulado', () => {
    expect(() => calcularSotano({ ...base, apoyos: [{ z: 0, tipo: 'articulado' }] })).toThrow(ErrorEntrada);
  });
});
