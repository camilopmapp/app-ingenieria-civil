/**
 * Pruebas del módulo 3.11 (escaleras). Casos calculados a mano dentro de cada prueba con la estática de vigas
 * inclinadas cargadas por unidad de proyección horizontal (Nilson, Design of Concrete Structures, 13.ª ed., cap. 13
 * "stairs"; Harmsen, Diseño de estructuras de concreto armado, 4.ª ed., cap. 12): la losa inclinada simplemente
 * apoyada se comporta como una viga horizontal de luz igual a la proyección, M = w ℓh²/8.
 * Sin ejemplo publicado con página transcrito: "sin verificación externa" en PENDIENTES.md.
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import { pesoUnitario } from '../../materiales/materiales';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { calcularEscalera, escaleraPorDefecto, type EntradaEscalera } from './escalera';

const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
const base: EntradaEscalera = {
  ...escaleraPorDefecto,
  tipo: 'recta',
  h: 170,
  huella: 280,
  contrahuella: 175,
  ancho: 1200,
  acabados: 1e-3,
  ocupacion: 'residencial',
  apoyoInicial: 'articulado',
  segmentos: [{ tipo: 'tramo', valor: 10, apoyoFinal: 'articulado' }],
};

describe('Escalera recta simplemente apoyada', () => {
  const r = calcularEscalera(base);
  const v = r.valores;
  const cosA = 280 / Math.hypot(280, 175);
  const D = gc * (170 / cosA + 175 / 2) + 1e-3;
  const w = (1.2 * D + 1.6 * 3e-3) * 1200; // N/mm en proyección horizontal
  const Lh = 10 * 280;

  it('carga muerta del tramo: γc (h/cos α + cp/2) + acabados', () => {
    expect(v.cargas.tramoD).toBeCloseTo(D, 10);
    expect(v.cargas.L).toBe(3e-3);
  });

  it('M = w ℓh²/8 y R = w ℓh/2 (luz en proyección horizontal)', () => {
    expect(v.MuPos).toBeCloseTo((w * Lh ** 2) / 8, -2);
    expect(v.MuNeg).toBeLessThan(1);
    for (const re of v.reacciones) expect(re.Ry).toBeCloseTo((w * Lh) / 2, 0);
    expect(v.Vu).toBeCloseTo((w * Lh * cosA) / 2, 0); // cortante perpendicular a la losa
  });

  it('espesor mínimo ℓ/20 con la luz desarrollada', () => {
    expect(v.hMin).toBeCloseTo(Lh / cosA / 20, 6);
    expect(r.verificaciones.every((x) => x.cumple)).toBe(true);
  });
});

describe('Tramo con descanso, apoyado en los extremos', () => {
  it('estática de una viga con dos cargas repartidas distintas', () => {
    const e: EntradaEscalera = {
      ...base,
      segmentos: [
        { tipo: 'tramo', valor: 10, apoyoFinal: 'ninguno' },
        { tipo: 'descanso', valor: 1200, apoyoFinal: 'articulado' },
      ],
    };
    const v = calcularEscalera(e).valores;
    const cosA = 280 / Math.hypot(280, 175);
    const w1 = (1.2 * (gc * (170 / cosA + 87.5) + 1e-3) + 1.6 * 3e-3) * 1200;
    const w2 = (1.2 * (gc * 170 + 1e-3) + 1.6 * 3e-3) * 1200;
    const a = 2800;
    const Lt = 4000;
    const RA = (w1 * a * (Lt - a / 2) + w2 * (Lt - a) * ((Lt - a) / 2)) / Lt;
    const x0 = RA / w1; // cortante nulo dentro del tramo
    expect(x0).toBeLessThan(a);
    const Mmax = RA * x0 - (w1 * x0 ** 2) / 2;
    expect(v.reacciones.find((q) => q.nudo === 0)!.Ry).toBeCloseTo(RA, 0);
    expect(v.MuPos).toBeCloseTo(Mmax, -3);
  });
});

describe('Escalera empotrada en ambos extremos (autoportante plana)', () => {
  it('tramo recto empotrado: M− = wℓ²/12 y M+ = wℓ²/24', () => {
    const e: EntradaEscalera = {
      ...base,
      tipo: 'autoportante',
      apoyoInicial: 'empotrado',
      segmentos: [{ tipo: 'tramo', valor: 10, apoyoFinal: 'empotrado' }],
    };
    const v = calcularEscalera(e).valores;
    const cosA = 280 / Math.hypot(280, 175);
    const w = (1.2 * (gc * (170 / cosA + 87.5) + 1e-3) + 1.6 * 3e-3) * 1200;
    // Con el extremo final deslizante horizontalmente, la fuerza axial no altera la flexión en proyección.
    expect(v.MuNeg).toBeCloseTo((w * 2800 ** 2) / 12, -3);
    expect(v.MuPos).toBeCloseTo((w * 2800 ** 2) / 24, -3);
  });
});

describe('Verificaciones geométricas del Título K y validación', () => {
  it('huella corta y regla 2cp + p fuera de rango no cumplen', () => {
    const r = calcularEscalera({ ...base, huella: 270, contrahuella: 190 });
    const fallas = r.verificaciones.filter((x) => !x.cumple).map((x) => x.descripcion);
    expect(fallas).toContain('Huella');
    expect(fallas).toContain('Contrahuella máxima');
    expect(fallas).toContain('2 contrahuellas + huella ≤ 640 mm');
  });

  it('descanso más corto que el ancho no cumple', () => {
    const r = calcularEscalera({
      ...base,
      segmentos: [
        { tipo: 'tramo', valor: 10, apoyoFinal: 'ninguno' },
        { tipo: 'descanso', valor: 900, apoyoFinal: 'articulado' },
      ],
    });
    expect(r.verificaciones.find((x) => x.descripcion.startsWith('Descanso'))!.cumple).toBe(false);
  });

  it('rechaza una escalera sin apoyos suficientes', () => {
    expect(() =>
      calcularEscalera({ ...base, segmentos: [{ tipo: 'tramo', valor: 10, apoyoFinal: 'ninguno' }] }),
    ).toThrow(ErrorEntrada);
  });
});
