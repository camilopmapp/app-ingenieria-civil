/**
 * Catálogo de perfiles. Los valores de referencia son los de la tabla 1-1, 1-12 y 1-7 del AISC Steel Construction
 * Manual, 15.ª ed. (unidades US), convertidos a SI (1 pulg = 25,4 mm). Tolerancia 1 % porque la base SI está
 * redondeada a 3 cifras. Además, controles de consistencia con la geometría nominal (módulo 2.12).
 */
import { describe, expect, it } from 'vitest';
import { calcularSeccion } from '../secciones/poligono';
import { buscarPerfil, calcularPerfil, geometriaNominal, perfiles } from './perfiles';

const in2 = 25.4 ** 2;
const in3 = 25.4 ** 3;
const in4 = 25.4 ** 4;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('Catálogo de perfiles de acero', () => {
  it('W12×26 = W310×38.7 (AISC Manual 15.ª ed., tabla 1-1)', () => {
    const p = buscarPerfil('w310x38.7')!;
    expect(rel(p.A!, 7.65 * in2)).toBeLessThan(0.01);
    expect(rel(p.Ix!, 204 * in4)).toBeLessThan(0.01);
    expect(rel(p.Sx!, 33.4 * in3)).toBeLessThan(0.01);
    expect(rel(p.Zx!, 37.2 * in3)).toBeLessThan(0.01);
    expect(rel(p.Iy!, 17.3 * in4)).toBeLessThan(0.01);
    expect(rel(p.ry!, 1.51 * 25.4)).toBeLessThan(0.01);
    expect(rel(p.J!, 0.3 * in4)).toBeLessThan(0.01);
  });

  it('W14×90 = W360×134: A = 26,5 pulg², Ix = 999 pulg⁴', () => {
    const p = buscarPerfil('W360X134')!;
    expect(rel(p.A!, 26.5 * in2)).toBeLessThan(0.01);
    expect(rel(p.Ix!, 999 * in4)).toBeLessThan(0.01);
  });

  it('HSS6×6×3/8 = HSS152.4×152.4×9.5 (tabla 1-12): A = 7,58 pulg², Ix = 39,5 pulg⁴, J = 64,6 pulg⁴', () => {
    const p = buscarPerfil('HSS152.4X152.4X9.5')!;
    expect(rel(p.A!, 7.58 * in2)).toBeLessThan(0.01);
    expect(rel(p.Ix!, 39.5 * in4)).toBeLessThan(0.01);
    expect(rel(p.J!, 64.6 * in4)).toBeLessThan(0.01);
  });

  it('consistencia: la geometría nominal de todos los W reproduce A e Ix del catálogo con menos de 5 %', () => {
    const ws = perfiles().filter((p) => p.tipo === 'W');
    expect(ws.length).toBeGreaterThan(250);
    for (const p of ws) {
      const s = calcularSeccion(geometriaNominal(p)!).valores;
      expect(Math.abs(p.A! - s.A) / p.A!).toBeLessThan(0.05);
      expect(Math.abs(p.Ix! - s.Ix) / p.Ix!).toBeLessThan(0.05);
    }
  });

  it('consistencia: centroides de los ángulos y canales coinciden con x̄, ȳ tabulados (L: 3 %; en C la aleta inclinada acerca el centroide al alma: x̄ nominal mayor, hasta 15 %)', () => {
    for (const p of perfiles().filter((q) => q.tipo === 'L' || q.tipo === 'C')) {
      const s = calcularSeccion(geometriaNominal(p)!).valores;
      if (p.tipo === 'L') expect(Math.abs(s.xc - p.x!) / p.x!).toBeLessThan(0.03);
      else {
        expect(s.xc).toBeGreaterThan(p.x!);
        expect((s.xc - p.x!) / p.x!).toBeLessThan(0.15);
      }
      if (p.tipo === 'L') expect(Math.abs(s.yc - p.y!) / p.y!).toBeLessThan(0.03);
    }
  });

  it('calcularPerfil informa el control y rechaza nombres inexistentes', () => {
    const r = calcularPerfil('W310X38.7');
    expect(r.valores.control).not.toBeNull();
    expect(Math.abs(r.valores.control!.difA)).toBeLessThan(0.05);
    expect(() => calcularPerfil('IPE300')).toThrow(/No se encontró/);
  });
});
