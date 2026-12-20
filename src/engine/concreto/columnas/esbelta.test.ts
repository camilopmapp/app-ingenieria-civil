/**
 * Pruebas del módulo 3.5 (columnas esbeltas, NSR-10 C.10.10).
 *
 * - Nomogramas de alineamiento: los extremos teóricos son exactos (k = 0.5 biempotrada y k = 1.0 articulada sin
 *   desplazamiento; k = 1.0 empotrada con desplazamiento). Para ψA = ψB = 1 se comparan con las lecturas de los
 *   nomogramas de Jackson y Moreland (MacGregor y Wight, "Reinforced Concrete: Mechanics and Design", 6.ª ed.,
 *   fig. 12-16; la página no se pudo confirmar sin el libro): 0.77 arriostrado y 1.32 no arriostrado, ±0.01.
 * - Magnificación: cálculo a mano con las ecuaciones C.10-11 a C.10-21 escritas en la propia prueba con los
 *   valores de la tabla de la norma (no con la salida del motor). Ver PENDIENTES.md: falta un ejemplo resuelto
 *   publicado con página.
 */
import { describe, expect, it } from 'vitest';
import { moduloConcreto } from '../../materiales/materiales';
import { calcularEsbelta, esbeltaPorDefecto, kNomograma, type EntradaEsbelta } from './esbelta';

describe('Nomogramas de alineamiento', () => {
  it('extremos teóricos', () => {
    expect(kNomograma(0, 0, 'arriostrado')).toBeCloseTo(0.5, 2);
    expect(kNomograma(1e6, 1e6, 'arriostrado')).toBeCloseTo(1.0, 2);
    expect(kNomograma(0, 0, 'noArriostrado')).toBeCloseTo(1.0, 2);
    // Un extremo empotrado y el otro articulado con desplazamiento lateral: k → 2
    expect(kNomograma(0, 1e6, 'noArriostrado')).toBeCloseTo(2.0, 1);
  });

  it('ψA = ψB = 1 coincide con la lectura de los nomogramas (±0.01)', () => {
    expect(Math.abs(kNomograma(1, 1, 'arriostrado') - 0.77)).toBeLessThan(0.01);
    expect(Math.abs(kNomograma(1, 1, 'noArriostrado') - 1.32)).toBeLessThan(0.01);
  });
});

describe('Magnificación de momentos', () => {
  it('arriostrada en curvatura simple: δ y Mc a mano con C.10-12, C.10-13, C.10-15 y C.10-16', () => {
    const e: EntradaEsbelta = { ...esbeltaPorDefecto };
    const v = calcularEsbelta(e).valores;
    const Ec = moduloConcreto(e.fc); // 4700√f'c (C.8.5.1)
    const Ig = (400 * 400 ** 3) / 12;
    const EI = (0.4 * Ec * Ig) / (1 + 0.6);
    const Pc = (Math.PI ** 2 * EI) / (1 * 5000) ** 2;
    const Cm = 0.6 + 0.4 * (40 / 80);
    const delta = Math.max(1, Cm / (1 - 1200e3 / (0.75 * Pc)));
    const M2min = 1200e3 * (15 + 0.03 * 400);
    expect(v.r).toBeCloseTo(120, 9);
    expect(v.esbeltez).toBeCloseTo(5000 / 120, 9);
    expect(v.limite).toBeCloseTo(34 - 12 * 0.5, 9);
    expect(v.ignorable).toBe(false);
    expect(v.Pc / Pc).toBeCloseTo(1, 9);
    expect(v.Cm).toBeCloseTo(Cm, 9);
    expect(v.delta).toBeCloseTo(delta, 9);
    expect(v.Mc / 1e6).toBeCloseTo((delta * Math.max(80e6, M2min)) / 1e6, 6);
  });

  it('curvatura doble y M2,min: Cm = 1.0 cuando el momento mínimo gobierna', () => {
    const e: EntradaEsbelta = { ...esbeltaPorDefecto, M1ns: 5e6, M2ns: 10e6, curvaturaSimple: false };
    const v = calcularEsbelta(e).valores;
    const M2min = e.Pu * (15 + 0.03 * e.h);
    expect(v.M2min).toBeCloseTo(M2min, 6);
    expect(v.Cm).toBe(1);
    // Límite de esbeltez con M1/M2 negativo: 34 + 12·0.5 = 40 (tope)
    expect(v.limite).toBeCloseTo(40, 9);
  });

  it('no arriostrada con Q: δs = 1/(1−Q), M2 = M2ns + δs M2s y EI con el refuerzo (C.10-14)', () => {
    const e: EntradaEsbelta = {
      ...esbeltaPorDefecto,
      desplazamiento: 'noArriostrado',
      modoK: 'manual',
      k: 1.4,
      metodoEI: 'conRefuerzo',
      betaDns: 0,
      M1ns: 20e6,
      M2ns: 30e6,
      M1s: 50e6,
      M2s: 70e6,
      curvaturaSimple: false,
      Q: 0.1,
      Pu: 900e3,
    };
    const v = calcularEsbelta(e).valores;
    const dS = 1 / (1 - 0.1);
    expect(v.deltaS).toBeCloseTo(dS, 9);
    expect(v.M2).toBeCloseTo(30e6 + dS * 70e6, 3);
    expect(v.M1).toBeCloseTo(20e6 + dS * 50e6, 3);
    expect(v.limite).toBe(22);
    expect(v.esbeltez).toBeCloseTo((1.4 * 5000) / 120, 9);
    // Ise de 3 barras No. 6 por cara y 1 lateral en el eje: solo las caras aportan
    const Ab = 284;
    const y = 400 / 2 - (40 + 9.5 + 19.1 / 2);
    const Ise = 2 * 3 * Ab * y * y;
    const EI = 0.2 * moduloConcreto(28) * ((400 * 400 ** 3) / 12) + 200000 * Ise;
    expect(v.EI / EI).toBeCloseTo(1, 3);
  });

  it('no arriostrada con ΣPu/ΣPc (C.10-21) y k < 1 incumple C.10.10.7.2', () => {
    const e: EntradaEsbelta = {
      ...esbeltaPorDefecto,
      desplazamiento: 'noArriostrado',
      k: 0.9,
      metodoDeltaS: 'sumas',
      sumaPu: 20000e3,
      sumaPc: 300000e3,
      M2s: 40e6,
    };
    const r = calcularEsbelta(e);
    expect(r.valores.deltaS).toBeCloseTo(1 / (1 - 20000 / (0.75 * 300000)), 9);
    const vk = r.verificaciones.find((x) => x.numeral === 'NSR-10 C.10.10.7.2');
    expect(vk?.cumple).toBe(false);
  });

  it('columna corta: kℓu/r bajo el límite permite ignorar la esbeltez', () => {
    const v = calcularEsbelta({ ...esbeltaPorDefecto, lu: 2500 }).valores;
    expect(v.esbeltez).toBeCloseTo(2500 / 120, 9);
    expect(v.ignorable).toBe(true);
  });
});
