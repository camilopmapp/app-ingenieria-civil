import { describe, expect, it } from 'vitest';
import { aInterna, convertir, deInterna, formatear, unidadPorDefecto } from './units';

describe('units', () => {
  it('convierte fuerzas y momentos con g = 9,8 m/s² (NSR-10)', () => {
    expect(aInterna(1, 'fuerza', 'tf')).toBeCloseTo(9800, 9);
    expect(aInterna(1, 'momento', 'kN·m')).toBe(1e6);
    expect(convertir(1, 'momento', 'tf·m', 'kN·m')).toBeCloseTo(9.8, 12);
  });
  it('convierte esfuerzos: 210 kgf/cm² ≈ 20,58 MPa', () => {
    expect(aInterna(210, 'esfuerzo', 'kgf/cm²')).toBeCloseTo(20.58, 10);
    expect(deInterna(1, 'esfuerzo', 'psi')).toBeCloseTo(145.0377, 3);
  });
  it('kN/m equivale a N/mm', () => {
    expect(aInterna(25, 'fuerzaPorLongitud', 'kN/m')).toBe(25);
    expect(aInterna(1, 'fuerzaPorLongitud', 'tf/m')).toBeCloseTo(9.8, 12);
  });
  it('ida y vuelta conserva el valor en todas las unidades de longitud', () => {
    for (const u of ['mm', 'cm', 'm', 'in', 'ft'])
      expect(convertir(convertir(3.7, 'longitud', u, 'mm'), 'longitud', 'mm', u)).toBeCloseTo(3.7, 12);
  });
  it('temperatura con desplazamiento', () => {
    expect(aInterna(293.15, 'temperatura', 'K')).toBeCloseTo(20, 10);
    expect(deInterna(20, 'temperatura', 'K')).toBeCloseTo(293.15, 10);
  });
  it('caudal L/s a m³/s y unidades por defecto', () => {
    expect(aInterna(150, 'caudal', 'L/s')).toBeCloseTo(0.15, 12);
    expect(unidadPorDefecto('fuerza', 'tecnico')).toBe('tf');
    expect(unidadPorDefecto('fuerza', 'si')).toBe('kN');
  });
  it('rechaza unidades inexistentes', () => {
    expect(() => aInterna(1, 'fuerza', 'lbf')).toThrow(/no definida/);
  });
  it('formatea con coma decimal y nunca muestra NaN', () => {
    expect(formatear(NaN)).toBe('—');
    expect(formatear(1234.5)).toMatch(/1\.23[45]/);
    expect(formatear(0.5)).toBe('0,5');
  });
});
