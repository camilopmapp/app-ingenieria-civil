/**
 * Pruebas de Cross, Kani y pendiente-deflexión.
 * Resultados cerrados publicados (Hibbeler, "Análisis estructural", 8.ª ed., tabla de momentos de empotramiento
 * en la contraportada y coeficientes de vigas continuas; páginas por confirmar en PENDIENTES.md) y comparación
 * con el método de rigidez (src/engine/analisis/portico2d.ts), que es un método independiente.
 * Tolerancia: 1e-6 relativa.
 */
import { describe, expect, it } from 'vitest';
import { analizarPortico, type ModeloPortico } from '../portico2d';
import { calcularCross, calcularKani, calcularPendienteDeflexion, calcularTresMomentos } from './metodos';
import { momentosEmpotramiento, type ModeloClasico } from './modelo';

const EI = 2e13;
const metodos = [
  ['Cross', calcularCross],
  ['Kani', calcularKani],
  ['Pendiente-deflexión', calcularPendienteDeflexion],
  ['Tres momentos', calcularTresMomentos],
] as const;

const viga = (Ls: number[], w: number, apoyos: ModeloClasico['nodos'][number]['apoyo'][]): ModeloClasico => {
  let x = 0;
  const nodos = [
    { x: 0, y: 0, apoyo: apoyos[0] },
    ...Ls.map((L, k) => ({ x: (x += L), y: 0, apoyo: apoyos[k + 1] })),
  ];
  return {
    nodos,
    barras: Ls.map((_, k) => ({ i: k, j: k + 1, EI, cargas: [{ tipo: 'uniforme' as const, w }] })),
  };
};

describe('Momentos de empotramiento perfecto (Hibbeler, tabla de MEP)', () => {
  it('uniforme: ∓wL²/12', () => {
    const [a, b] = momentosEmpotramiento(6000, [{ tipo: 'uniforme', w: 10 }]);
    expect(a).toBeCloseTo((-10 * 6000 ** 2) / 12, 3);
    expect(b).toBeCloseTo((10 * 6000 ** 2) / 12, 3);
  });
  it('puntual: Pab²/L², Pa²b/L²', () => {
    const [a, b] = momentosEmpotramiento(6000, [{ tipo: 'puntual', P: 1000, a: 2000 }]);
    expect(a).toBeCloseTo((-1000 * 2000 * 4000 ** 2) / 6000 ** 2, 3);
    expect(b).toBeCloseTo((1000 * 2000 ** 2 * 4000) / 6000 ** 2, 3);
  });
  it('uniforme en media luz: 11wL²/192 y 5wL²/192', () => {
    const [a, b] = momentosEmpotramiento(8000, [{ tipo: 'uniforme', w: 3, a: 0, b: 4000 }]);
    expect(a).toBeCloseTo((-11 * 3 * 8000 ** 2) / 192, 3);
    expect(b).toBeCloseTo((5 * 3 * 8000 ** 2) / 192, 3);
  });
});

describe.each(metodos)('%s', (_nombre, calcular) => {
  it('dos luces iguales articuladas con carga uniforme: M_B = wL²/8', () => {
    const r = calcular(viga([6000, 6000], 10, ['articulado', 'articulado', 'articulado']));
    expect(r.valores.momentos[0][1]).toBeCloseTo((10 * 6000 ** 2) / 8, 0);
    expect(r.valores.momentos[0][0]).toBeCloseTo(0, 0);
    // Reacciones: 3wL/8, 10wL/8, 3wL/8
    expect(r.valores.reacciones![1]).toBeCloseTo((10 * 10 * 6000) / 8, 3);
    expect(r.valores.reacciones![0]).toBeCloseTo((3 * 10 * 6000) / 8, 3);
  });
  it('tres luces iguales: M_B = M_C = wL²/10', () => {
    const r = calcular(viga([5000, 5000, 5000], 8, ['articulado', 'articulado', 'articulado', 'articulado']));
    expect(r.valores.momentos[0][1]).toBeCloseTo((8 * 5000 ** 2) / 10, 0);
    expect(-r.valores.momentos[2][0]).toBeCloseTo((8 * 5000 ** 2) / 10, 0);
  });
  it('apuntalada con carga puntual al centro: M_A = 3PL/16', () => {
    const m: ModeloClasico = {
      nodos: [
        { x: 0, y: 0, apoyo: 'empotrado' },
        { x: 4000, y: 0, apoyo: 'articulado' },
      ],
      barras: [{ i: 0, j: 1, EI, cargas: [{ tipo: 'puntual', P: 20e3, a: 2000 }] }],
    };
    const r = calcular(m);
    expect(r.valores.momentos[0][0]).toBeCloseTo((-3 * 20e3 * 4000) / 16, 0);
    expect(r.valores.momentos[0][1]).toBeCloseTo(0, 0);
  });
  it('viga con voladizo: el momento en el apoyo del voladizo es wa²/2', () => {
    const m: ModeloClasico = {
      nodos: [
        { x: 0, y: 0, apoyo: 'empotrado' },
        { x: 5000, y: 0, apoyo: 'articulado' },
        { x: 6500, y: 0, apoyo: 'libre' },
      ],
      barras: [
        { i: 0, j: 1, EI, cargas: [{ tipo: 'uniforme', w: 10 }] },
        { i: 1, j: 2, EI, cargas: [{ tipo: 'uniforme', w: 10 }] },
      ],
    };
    const r = calcular(m);
    // Voladizo: M interno en B = −w a²/2 → horario en el extremo i del voladizo = −w a²/2
    expect(r.valores.momentos[1][0]).toBeCloseTo((-10 * 1500 ** 2) / 2, 0);
    expect(r.valores.momentos[0][1]).toBeCloseTo((10 * 1500 ** 2) / 2, 0);
    // Comparación con rigidez: viga empotrada-apoyada con momento en B
    const p: ModeloPortico = {
      nodos: [
        { x: 0, y: 0 },
        { x: 5000, y: 0 },
        { x: 6500, y: 0 },
      ],
      elementos: [
        { i: 0, j: 1, E: 1, A: 1e12, I: EI },
        { i: 1, j: 2, E: 1, A: 1e12, I: EI },
      ],
      apoyos: [
        { nodo: 0, ux: true, uy: true, rz: true },
        { nodo: 1, ux: false, uy: true, rz: false },
      ],
      cargasNodales: [],
      cargasElementos: [0, 1].map((elem) => ({
        tipo: 'distribuida' as const,
        elem,
        dir: 'globalY' as const,
        w1: -10,
        w2: -10,
      })),
    };
    const rp = analizarPortico(p);
    const MA = rp.reacciones.find((x) => x.nodo === 0)!.R[2];
    // La reacción de rigidez es antihoraria positiva; el momento de Cross es horario positivo.
    expect(r.valores.momentos[0][0]).toBeCloseTo(-MA, -2);
  });
  it('asentamiento Δ del apoyo central de dos luces iguales sin carga: M_B = +3EIΔ/L² (tracciona abajo)', () => {
    // Solución cerrada: viga de 2L con carga P al centro que produce Δ = P(2L)³/(48EI) → M = PL/2 = 3EIΔ/L².
    const L = 6000;
    const D = 10;
    const m = viga([L, L], 0, ['articulado', 'articulado', 'articulado']);
    m.barras.forEach((b) => (b.cargas = []));
    m.nodos[1].asentamiento = D;
    const r = calcular(m);
    const MB = (3 * EI * D) / L ** 2;
    expect(r.valores.momentos[0][1]).toBeCloseTo(-MB, 0);
    expect(r.valores.momentos[1][0]).toBeCloseTo(MB, 0);
    // Reacciones: el apoyo central jala hacia abajo 2M_B/L, los extremos empujan M_B/L
    expect(r.valores.reacciones![1]).toBeCloseTo((-2 * MB) / L, 3);
    expect(r.valores.reacciones![0]).toBeCloseTo(MB / L, 3);
  });
  it('empotrada-empotrada con asentamiento Δ de un extremo: M = 6EIΔ/L²', () => {
    const L = 5000;
    const D = 8;
    const m: ModeloClasico = {
      nodos: [
        { x: 0, y: 0, apoyo: 'empotrado' },
        { x: L, y: 0, apoyo: 'empotrado', asentamiento: D },
      ],
      barras: [{ i: 0, j: 1, EI, cargas: [] }],
    };
    const r = calcular(m);
    const M = (6 * EI * D) / L ** 2;
    // Extremo izquierdo: tracciona arriba (−M interno) → horario −M; extremo derecho: interno +M → horario −M
    expect(r.valores.momentos[0][0]).toBeCloseTo(-M, 0);
    expect(r.valores.momentos[0][1]).toBeCloseTo(-M, 0);
  });
});

describe('Pórtico sin desplazamiento lateral contra el método de rigidez', () => {
  // Pórtico simétrico empotrado con carga uniforme en la viga: por simetría no hay desplazamiento lateral.
  const H = 4000;
  const L = 6000;
  const m: ModeloClasico = {
    nodos: [
      { x: 0, y: 0, apoyo: 'empotrado' },
      { x: 0, y: H, apoyo: 'nudo' },
      { x: L, y: H, apoyo: 'nudo' },
      { x: L, y: 0, apoyo: 'empotrado' },
    ],
    barras: [
      { i: 0, j: 1, EI, cargas: [] },
      { i: 1, j: 2, EI: 2 * EI, cargas: [{ tipo: 'uniforme', w: 20 }] },
      { i: 2, j: 3, EI, cargas: [] },
    ],
  };
  const p: ModeloPortico = {
    nodos: m.nodos.map(({ x, y }) => ({ x, y })),
    elementos: m.barras.map((b) => ({ i: b.i, j: b.j, E: 1, A: 1e14, I: b.EI })),
    apoyos: [
      { nodo: 0, ux: true, uy: true, rz: true },
      { nodo: 3, ux: true, uy: true, rz: true },
    ],
    cargasNodales: [],
    cargasElementos: [{ tipo: 'distribuida', elem: 1, dir: 'globalY', w1: -20, w2: -20 }],
  };
  const rp = analizarPortico(p);
  // Momento en el extremo i de la viga según rigidez (convención de vigas) → horario = M_int en i
  const MviRig = rp.elementos[1].extremos[2];
  it.each(metodos.slice(0, 3))('%s coincide con rigidez en la esquina', (_n, calcular) => {
    const r = calcular(m);
    const Mvi = r.valores.momentos[1][0];
    expect(Math.abs(Mvi)).toBeCloseTo(Math.abs(MviRig), -2);
    // y en el empotramiento la mitad del de la esquina de la columna (factor de transporte 1/2)
    expect(r.valores.momentos[0][0]).toBeCloseTo(r.valores.momentos[0][1] / 2, -1);
  });
});

/**
 * Casos añadidos por la revisión adversarial de la fase 2.
 * Par aplicado en viga doblemente empotrada (Hibbeler, tabla de MEP: M_A = M·b(2a − b)/L², M_B = M·a(2b − a)/L²;
 * reacciones 6M·a·b/L³ por estática). Carga en la punta de un voladizo: momento en el apoyo = P·a por estática.
 */
describe.each(metodos)('%s (revisión)', (_nombre, calcular) => {
  it('par horario de 60 kN·m a 2 m en viga empotrada de 6 m: reacciones ±13.33 kN', () => {
    const m: ModeloClasico = {
      nodos: [
        { x: 0, y: 0, apoyo: 'empotrado' },
        { x: 6000, y: 0, apoyo: 'empotrado' },
      ],
      barras: [{ i: 0, j: 1, EI, cargas: [{ tipo: 'momento', M: 60e6, a: 2000 }] }],
    };
    const r = calcular(m);
    // a = 2, b = 4: M_A = 60·4·0/36 = 0, M_B = 60·2·6/36 = 20 kN·m (horario positivo en los extremos)
    expect(r.valores.momentos[0][0]).toBeCloseTo(0, -1);
    expect(r.valores.momentos[0][1]).toBeCloseTo(20e6, -1);
    // Par horario: el extremo izquierdo baja (reacción hacia abajo), el derecho sube
    const R = r.valores.reacciones!;
    expect(R[0]).toBeCloseTo(-(6 * 60e6 * 2000 * 4000) / 6000 ** 3, 3);
    expect(R[1]).toBeCloseTo((6 * 60e6 * 2000 * 4000) / 6000 ** 3, 3);
    expect(R[0] + R[1]).toBeCloseTo(0, 6);
  });
  it('carga puntual en la punta del voladizo: M en el apoyo = P·a = 20 kN·m', () => {
    const m: ModeloClasico = {
      nodos: [
        { x: 0, y: 0, apoyo: 'empotrado' },
        { x: 6000, y: 0, apoyo: 'articulado' },
        { x: 8000, y: 0, apoyo: 'libre' },
      ],
      barras: [
        { i: 0, j: 1, EI, cargas: [] },
        { i: 1, j: 2, EI, cargas: [{ tipo: 'puntual', P: 10e3, a: 2000 }] },
      ],
    };
    const r = calcular(m);
    expect(r.valores.momentos[1][0]).toBeCloseTo(-20e6, -1);
    expect(r.valores.momentos[0][1]).toBeCloseTo(20e6, -1);
    // Empotrada-articulada con momento en el apoyo: M_A = −M/2 (transporte) → el empotramiento recibe 10 kN·m
    expect(r.valores.momentos[0][0]).toBeCloseTo(10e6, -1);
    const R = r.valores.reacciones!;
    expect(R[0] + R[1] + R[2]).toBeCloseTo(10e3, 3);
    expect(R[2]).toBeCloseTo(0, 6);
  });
});
