/**
 * Pandeo de Euler. Fórmulas cerradas de Hibbeler, "Mecánica de materiales", cap. 13 (Pcr = π²EI/(KL)², tabla de K
 * teóricos) y Timoshenko y Gere (K = 0.6992 para empotrada-articulada, raíz de tan(kL) = kL).
 * Páginas por confirmar en PENDIENTES.md. Tolerancia 1e-9 relativa.
 */
import { describe, expect, it } from 'vitest';
import { calcularPandeo, esfuerzoCritico, K_TEORICO } from './pandeo';

describe('Pandeo de Euler', () => {
  it('columna articulada de acero: Pcr = π²EI/L²', () => {
    // Tubo: A = 2000 mm², I = 4e6 mm⁴, L = 7 m, E = 200 GPa: r = 44.72, KL/r = 156.5 > Cc = 125.7;
    // Pcr = π²·200000·4e6/7000² = 161.1 kN
    const r = calcularPandeo({
      E: 200000,
      A: 2000,
      fy: 250,
      ejes: [{ nombre: 'x', eje: { I: 4e6, L: 7000, extremos: 'articulada-articulada', K: 1 } }],
      FS: 2,
      P: 50e3,
    });
    const Pcr = (Math.PI ** 2 * 200000 * 4e6) / 7000 ** 2;
    expect(r.valores.gobierna.Pcrit).toBeCloseTo(Pcr, 6);
    expect(r.valores.gobierna.modo).toBe('Euler');
    expect(r.valores.Padm).toBeCloseTo(Pcr / 2, 6);
    expect(r.verificaciones[0].cumple).toBe(true);
  });
  it('gobierna el eje débil y cada eje usa su K', () => {
    const r = calcularPandeo({
      E: 200000,
      A: 5000,
      fy: 350,
      ejes: [
        { nombre: 'x', eje: { I: 50e6, L: 6000, extremos: 'empotrada-empotrada', K: 1 } },
        { nombre: 'y', eje: { I: 8e6, L: 3000, extremos: 'empotrada-libre', K: 1 } },
      ],
      FS: 0,
      P: 0,
    });
    // x: π²E·50e6/(3000)² = 10966 kN (Johnson por esbeltez baja); y: π²E·8e6/(6000)² = 438.6 kN (Euler)
    expect(r.valores.gobierna.nombre).toBe('y');
    expect(r.valores.gobierna.Pcrit).toBeCloseTo((Math.PI ** 2 * 200000 * 8e6) / 6000 ** 2, 6);
    expect(r.valores.ejes[0].modo).toBe('Johnson');
  });
  it('Johnson es continua con Euler en Cc (σ = fy/2) y vale fy en λ = 0', () => {
    const E = 200000;
    const fy = 250;
    const Cc = Math.sqrt((2 * Math.PI ** 2 * E) / fy);
    expect(esfuerzoCritico(E, fy, Cc).sigma).toBeCloseTo(fy / 2, 9);
    expect(esfuerzoCritico(E, fy, Cc - 1e-9).sigma).toBeCloseTo(fy / 2, 6);
    expect(esfuerzoCritico(E, fy, 0).sigma).toBe(fy);
  });
  it('K empotrada-articulada: tan(kL) = kL → K = π/4.4934 = 0.6992', () => {
    expect(K_TEORICO['empotrada-articulada']).toBeCloseTo(Math.PI / 4.493409, 4);
  });
  it('carga mayor que la admisible se marca en rojo', () => {
    const r = calcularPandeo({
      E: 200000,
      A: 2000,
      fy: 250,
      ejes: [{ nombre: 'x', eje: { I: 4e6, L: 7000, extremos: 'articulada-articulada', K: 1 } }],
      FS: 2,
      P: 100e3,
    });
    expect(r.verificaciones[0].cumple).toBe(false);
  });

  it('rechaza factores de seguridad entre 0 y 1 (revisión de la fase 2)', () => {
    const e = {
      E: 200000,
      A: 2000,
      fy: 250,
      ejes: [{ nombre: 'x', eje: { I: 4e6, L: 7000, extremos: 'articulada-articulada' as const, K: 1 } }],
      FS: 0.5,
      P: 0,
    };
    expect(() => calcularPandeo(e)).toThrow(/mayor o igual que 1/);
    expect(() => calcularPandeo({ ...e, FS: 1 })).not.toThrow();
  });
});
