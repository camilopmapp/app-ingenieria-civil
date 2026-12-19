/**
 * Módulos 2.4 (trabajo virtual, método de la carga unitaria) y 2.5 (segundo teorema de Castigliano) para pórticos,
 * vigas y armaduras 2D. Las fuerzas internas reales y virtuales salen del método de rigidez (portico2d), y las
 * integrales ∫Mm/EI dx y ∫Nn/EA dx se evalúan por tramos con cuadratura de Gauss-Legendre de 5 puntos entre las
 * discontinuidades de carga (exacta para polinomios de grado ≤ 9, es decir, para cargas trapezoidales).
 * Referencias: Hibbeler, "Análisis estructural", caps. 9 y 10 (trabajo virtual y Castigliano); Kassimali,
 * "Análisis estructural", cap. 7. Unidades: N, mm.
 */
import {
  analizarPortico,
  cargasLocales,
  fuerzasInternas,
  type ModeloPortico,
  type ResultadoPortico,
} from '../portico2d';
import { Traza, n, type Resultado } from '../../traza';
import { ErrorEntrada } from '../../validacion';

export type DireccionPunto = 'x' | 'y' | 'giro';

export interface EntradaEnergia {
  modelo: ModeloPortico;
  /** Nudo (índice 0) y componente del desplazamiento buscado. */
  punto: { nodo: number; dir: DireccionPunto };
  incluirFlexion: boolean;
  incluirAxial: boolean;
}

export interface AporteMiembro {
  elem: number;
  L: number;
  armadura: boolean;
  /** ∫ M m / EI dx (mm o rad) */
  flexion: number;
  /** ∫ N n / EA dx */
  axial: number;
  /** Fuerza axial real y virtual (constantes en armaduras sin carga en el elemento). */
  N: number;
  nVirtual: number;
  /** Castigliano: energía de deformación del miembro con las cargas reales (N·mm). */
  energia: number;
}

export interface ValoresEnergia {
  delta: number;
  deltaRigidez: number;
  miembros: AporteMiembro[];
  apoyos: number;
  energiaTotal: number;
  real: ResultadoPortico;
  virtual: ResultadoPortico;
}

const GL = [
  { x: 0, w: 128 / 225 },
  { x: Math.sqrt(5 - 2 * Math.sqrt(10 / 7)) / 3, w: (322 + 13 * Math.sqrt(70)) / 900 },
  { x: -Math.sqrt(5 - 2 * Math.sqrt(10 / 7)) / 3, w: (322 + 13 * Math.sqrt(70)) / 900 },
  { x: Math.sqrt(5 + 2 * Math.sqrt(10 / 7)) / 3, w: (322 - 13 * Math.sqrt(70)) / 900 },
  { x: -Math.sqrt(5 + 2 * Math.sqrt(10 / 7)) / 3, w: (322 - 13 * Math.sqrt(70)) / 900 },
];

/** ∫_0^L f(x) dx por tramos entre los puntos de quiebre, con Gauss-Legendre de 5 puntos. */
function integrar(L: number, quiebres: number[], f: (x: number) => number): number {
  const xs = [...new Set([0, L, ...quiebres.filter((x) => x > 0 && x < L)])].sort((a, b) => a - b);
  let s = 0;
  for (let k = 1; k < xs.length; k++) {
    const a = xs[k - 1];
    const b = xs[k];
    const h = (b - a) / 2;
    const c = (a + b) / 2;
    for (const g of GL) s += g.w * h * f(c + h * g.x);
  }
  return s;
}

const INDICE = { x: 0, y: 1, giro: 2 } as const;

/** Modelo virtual: misma estructura, sin cargas ni desplazamientos impuestos, con una carga unitaria en el punto. */
export function modeloVirtual(m: ModeloPortico, punto: EntradaEnergia['punto']): ModeloPortico {
  return {
    ...m,
    apoyos: m.apoyos.map((a) => ({ ...a, dx: 0, dy: 0, dr: 0 })),
    cargasElementos: [],
    cargasNodales: [
      {
        nodo: punto.nodo,
        fx: punto.dir === 'x' ? 1 : 0,
        fy: punto.dir === 'y' ? 1 : 0,
        m: punto.dir === 'giro' ? 1 : 0,
      },
    ],
  };
}

function nucleo(e: EntradaEnergia) {
  const m = e.modelo;
  if (!(e.punto.nodo >= 0 && e.punto.nodo < m.nodos.length))
    throw new ErrorEntrada([`El nudo del desplazamiento buscado no existe (use 1 a ${m.nodos.length}).`]);
  if (!e.incluirFlexion && !e.incluirAxial)
    throw new ErrorEntrada(['Incluya al menos la flexión o la deformación axial.']);
  const real = analizarPortico(m);
  const mv = modeloVirtual(m, e.punto);
  const virtual = analizarPortico(mv);
  const miembros: AporteMiembro[] = m.elementos.map((el, k) => {
    const rr = real.elementos[k];
    const cl = cargasLocales(m, k, rr.L, rr.c, rr.s);
    const quiebres = [
      ...cl.puntuales.map((p) => p.a),
      ...cl.momentos.map((p) => p.a),
      ...cl.trapecios.flatMap((t) => [t.a, t.b]),
    ];
    const EI = el.E * el.I;
    const EA = el.E * el.A;
    const fR = (x: number) => fuerzasInternas(m, real, k, x);
    const fV = (x: number) => fuerzasInternas(mv, virtual, k, x);
    const flexion =
      e.incluirFlexion && !el.armadura ? integrar(rr.L, quiebres, (x) => (fR(x).M * fV(x).M) / EI) : 0;
    const axial = e.incluirAxial ? integrar(rr.L, quiebres, (x) => (fR(x).N * fV(x).N) / EA) : 0;
    const energia =
      (e.incluirFlexion && !el.armadura ? integrar(rr.L, quiebres, (x) => fR(x).M ** 2 / (2 * EI)) : 0) +
      (e.incluirAxial ? integrar(rr.L, quiebres, (x) => fR(x).N ** 2 / (2 * EA)) : 0);
    return {
      elem: k,
      L: rr.L,
      armadura: !!el.armadura,
      flexion,
      axial,
      N: fR(rr.L / 2).N,
      nVirtual: fV(rr.L / 2).N,
      energia,
    };
  });
  // Apoyos: resortes (Σ R r / k) y desplazamientos impuestos (−Σ r δ)
  let apoyos = 0;
  m.apoyos.forEach((a) => {
    const R = real.reacciones.find((x) => x.nodo === a.nodo)?.R ?? [0, 0, 0];
    const r = virtual.reacciones.find((x) => x.nodo === a.nodo)?.R ?? [0, 0, 0];
    const ks = [a.kx, a.ky, a.kr];
    const ds = [a.dx, a.dy, a.dr];
    const restr = [a.ux, a.uy, a.rz];
    for (let q = 0; q < 3; q++) {
      if (!restr[q] && ks[q]) apoyos += (R[q] * r[q]) / ks[q]!;
      if (restr[q] && ds[q]) apoyos -= r[q] * ds[q]!;
    }
  });
  const delta = miembros.reduce((s, x) => s + x.flexion + x.axial, 0) + apoyos;
  const deltaRigidez = real.desplazamientos[e.punto.nodo][INDICE[e.punto.dir]];
  const energiaTotal = miembros.reduce((s, x) => s + x.energia, 0);
  return { delta, deltaRigidez, miembros, apoyos, energiaTotal, real, virtual };
}

const nombreDir = (d: DireccionPunto) =>
  d === 'x' ? 'desplazamiento horizontal' : d === 'y' ? 'desplazamiento vertical' : 'giro';
const unidadDir = (d: DireccionPunto) => (d === 'giro' ? 'rad' : 'mm');

function verificarRigidez(t: Traza, v: ReturnType<typeof nucleo>, e: EntradaEnergia) {
  if (e.incluirFlexion && e.incluirAxial) {
    const esc = Math.max(Math.abs(v.deltaRigidez), 1e-12);
    t.verificar(
      'Coincide con el método de rigidez (diferencia relativa)',
      Math.abs(v.delta - v.deltaRigidez) / esc,
      '<=',
      1e-6,
      '',
    );
  } else
    t.nota(
      `El método de rigidez, que incluye flexión y deformación axial, da ${n(v.deltaRigidez, 6)} ${unidadDir(e.punto.dir)}; la diferencia se debe a las deformaciones omitidas.`,
    );
}

export function calcularTrabajoVirtual(e: EntradaEnergia): Resultado<ValoresEnergia> {
  const v = nucleo(e);
  const t = new Traza();
  const u = unidadDir(e.punto.dir);
  t.seccion('Principio del trabajo virtual (carga unitaria)', 'Hibbeler, Análisis estructural, cap. 9');
  t.paso({
    descripcion: `Carga virtual unitaria en el nudo ${e.punto.nodo + 1} en la dirección del ${nombreDir(e.punto.dir)} buscado`,
    formula:
      '1\\cdot\\Delta = \\sum\\int_0^L \\frac{M\\,m}{EI}\\,dx + \\sum\\int_0^L \\frac{N\\,n}{EA}\\,dx - \\sum r\\,\\delta_{apoyo}',
  });
  v.miembros.forEach((x) => {
    if (x.armadura)
      t.valor(
        `Elemento ${x.elem + 1} (armadura): N n L / EA`,
        x.axial,
        u,
        '\\frac{N\\,n\\,L}{EA}',
        `N = ${n(x.N / 1e3, 3)}\\ \\text{kN},\\ n = ${n(x.nVirtual, 4)},\\ L = ${n(x.L, 0)}`,
      );
    else {
      if (e.incluirFlexion)
        t.valor(`Elemento ${x.elem + 1}: ∫ M m / EI dx`, x.flexion, u, '\\int_0^L \\frac{M\\,m}{EI}\\,dx');
      if (e.incluirAxial)
        t.valor(`Elemento ${x.elem + 1}: ∫ N n / EA dx`, x.axial, u, '\\int_0^L \\frac{N\\,n}{EA}\\,dx');
    }
  });
  if (v.apoyos) t.valor('Aporte de resortes y asentamientos de apoyo', v.apoyos, u);
  t.valor(`${nombreDir(e.punto.dir)} en el nudo ${e.punto.nodo + 1}`, v.delta, u, '\\Delta');
  verificarRigidez(t, v, e);
  return t.resultado(v);
}

export function calcularCastigliano(e: EntradaEnergia): Resultado<ValoresEnergia> {
  const v = nucleo(e);
  const t = new Traza();
  const u = unidadDir(e.punto.dir);
  t.seccion('Energía de deformación con las cargas reales', 'Hibbeler, Análisis estructural, cap. 9');
  v.miembros.forEach((x) =>
    t.valor(
      `Elemento ${x.elem + 1}: U`,
      x.energia / 1e3,
      'N·m',
      x.armadura
        ? 'U = \\frac{N^2 L}{2EA}'
        : 'U = \\int_0^L \\frac{M^2}{2EI}\\,dx' +
            (e.incluirAxial ? ' + \\int_0^L \\frac{N^2}{2EA}\\,dx' : ''),
    ),
  );
  t.valor('Energía total de deformación', v.energiaTotal / 1e3, 'N·m', 'U = \\sum U_i');
  t.seccion('Segundo teorema de Castigliano', 'Hibbeler, Análisis estructural, cap. 9');
  t.paso({
    descripcion: `Se agrega una carga ficticia Q en el nudo ${e.punto.nodo + 1} (${nombreDir(e.punto.dir)}); por linealidad M = M₀ + Q·∂M/∂Q, y ∂M/∂Q es el momento que produce Q = 1. Después se hace Q = 0 (o su valor real, ya incluido en M₀).`,
    formula:
      '\\Delta = \\frac{\\partial U}{\\partial Q} = \\sum\\int_0^L M\\frac{\\partial M}{\\partial Q}\\frac{dx}{EI} + \\sum\\int_0^L N\\frac{\\partial N}{\\partial Q}\\frac{dx}{EA}',
  });
  v.miembros.forEach((x) => {
    if (x.armadura)
      t.valor(
        `Elemento ${x.elem + 1}: N (∂N/∂Q) L / EA`,
        x.axial,
        u,
        'N\\frac{\\partial N}{\\partial Q}\\frac{L}{EA}',
        `${n(x.N / 1e3, 3)}\\ \\text{kN}\\cdot${n(x.nVirtual, 4)}\\cdot\\frac{${n(x.L, 0)}}{EA}`,
      );
    else
      t.valor(
        `Elemento ${x.elem + 1}: ∫ M (∂M/∂Q) dx / EI${e.incluirAxial ? ' + ∫ N (∂N/∂Q) dx / EA' : ''}`,
        x.flexion + x.axial,
        u,
      );
  });
  if (v.apoyos) t.valor('Aporte de resortes y asentamientos de apoyo', v.apoyos, u);
  t.valor(
    `${nombreDir(e.punto.dir)} en el nudo ${e.punto.nodo + 1}`,
    v.delta,
    u,
    '\\Delta = \\partial U/\\partial Q',
  );
  verificarRigidez(t, v, e);
  return t.resultado(v);
}
