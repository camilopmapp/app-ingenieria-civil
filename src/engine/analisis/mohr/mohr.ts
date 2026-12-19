/**
 * Módulo 2.8 — Esfuerzos combinados y círculo de Mohr (estado plano y triaxial).
 * Referencias: Beer, Johnston y DeWolf, "Mecánica de materiales", cap. 7; Hibbeler, "Mecánica de materiales",
 * caps. 8 y 9. Convención: tracción positiva; τxy positivo sobre la cara x positiva en dirección +y; ángulos
 * antihorarios positivos medidos desde el eje x. Unidades: MPa, N, mm.
 */
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

export interface EntradaMohr {
  sx: number;
  sy: number;
  txy: number;
  /** Componentes fuera del plano (estado triaxial); 0 para esfuerzo plano. */
  sz?: number;
  tyz?: number;
  tzx?: number;
  /** Ángulo de rotación del elemento para la transformación (rad). */
  theta: number;
  /** Esfuerzo de fluencia opcional para los criterios de falla (MPa). */
  fy?: number;
}

/** Contribuciones de esfuerzos combinados en un punto de una sección (opcional). */
export interface EntradaCombinados {
  N: number; // N, tracción positiva
  A: number; // mm²
  M: number; // N·mm, momento flector
  y: number; // mm, distancia del eje neutro al punto (positiva en el sentido de tracción para M positivo)
  I: number; // mm⁴
  V: number; // N
  Q: number; // mm³, primer momento del área sobre el punto
  t: number; // mm, ancho en el punto
  T: number; // N·mm, torsor
  rho: number; // mm, distancia radial al punto
  J: number; // mm⁴, momento polar
}

export interface ValoresMohr {
  centro: number;
  radio: number;
  s1: number;
  s2: number;
  /** Principales ordenados σ1 ≥ σ2 ≥ σ3 (incluye σz en esfuerzo plano). */
  principales: [number, number, number];
  thetaP: number;
  thetaS: number;
  tauMaxPlano: number;
  tauMaxAbs: number;
  transformado: { sx: number; sy: number; txy: number };
  vonMises: number;
  tresca: number;
  triaxial: boolean;
}

/** Valores propios de una matriz simétrica 3×3 (Jacobi). */
export function valoresPropios3(a: number[][]): [number, number, number] {
  const m = a.map((f) => [...f]);
  for (let it = 0; it < 100; it++) {
    let p = 0;
    let q = 1;
    for (const [i, j] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ])
      if (Math.abs(m[i][j]) > Math.abs(m[p][q])) [p, q] = [i, j];
    if (Math.abs(m[p][q]) < 1e-14 * (Math.abs(m[0][0]) + Math.abs(m[1][1]) + Math.abs(m[2][2]) + 1e-300))
      break;
    const phi = 0.5 * Math.atan2(2 * m[p][q], m[q][q] - m[p][p]);
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    for (let k = 0; k < 3; k++) {
      const mkp = m[k][p];
      const mkq = m[k][q];
      m[k][p] = c * mkp - s * mkq;
      m[k][q] = s * mkp + c * mkq;
    }
    for (let k = 0; k < 3; k++) {
      const mpk = m[p][k];
      const mqk = m[q][k];
      m[p][k] = c * mpk - s * mqk;
      m[q][k] = s * mpk + c * mqk;
    }
  }
  const d = [m[0][0], m[1][1], m[2][2]].sort((x, y) => y - x);
  return [d[0], d[1], d[2]];
}

export function esfuerzosCombinados(c: EntradaCombinados, t?: Traza): { sx: number; txy: number } {
  const sN = c.A > 0 ? c.N / c.A : 0;
  const sM = c.I > 0 ? (c.M * c.y) / c.I : 0;
  const tV = c.I > 0 && c.t > 0 ? (c.V * c.Q) / (c.I * c.t) : 0;
  const tT = c.J > 0 ? (c.T * c.rho) / c.J : 0;
  if (t) {
    t.seccion('Esfuerzos combinados en el punto', 'Hibbeler, Mecánica de materiales, cap. 8');
    t.valor('Esfuerzo axial', sN, 'MPa', '\\sigma_N = N/A', `${n(c.N)}/${n(c.A)}`);
    t.valor('Esfuerzo por flexión', sM, 'MPa', '\\sigma_M = M y / I', `${n(c.M)}\\cdot${n(c.y)}/${n(c.I)}`);
    t.valor(
      'Cortante por fuerza cortante',
      tV,
      'MPa',
      '\\tau_V = VQ/(It)',
      `${n(c.V)}\\cdot${n(c.Q)}/(${n(c.I)}\\cdot${n(c.t)})`,
    );
    t.valor('Cortante por torsión', tT, 'MPa', '\\tau_T = T\\rho/J', `${n(c.T)}\\cdot${n(c.rho)}/${n(c.J)}`);
  }
  return { sx: sN + sM, txy: tV + tT };
}

export function calcularMohr(e: EntradaMohr): Resultado<ValoresMohr> {
  const v = new Validador();
  for (const [k, x] of Object.entries({ sx: e.sx, sy: e.sy, txy: e.txy, theta: e.theta }))
    v.numero(x, k === 'theta' ? 'Ángulo θ' : k);
  v.lanzar();
  const t = new Traza();
  const sz = e.sz ?? 0;
  const tyz = e.tyz ?? 0;
  const tzx = e.tzx ?? 0;
  const triaxial = sz !== 0 || tyz !== 0 || tzx !== 0;
  t.seccion('Esfuerzos principales en el plano xy', 'Beer y Johnston, Mecánica de materiales, cap. 7');
  const C = t.valor(
    'Centro del círculo',
    (e.sx + e.sy) / 2,
    'MPa',
    'C = \\frac{\\sigma_x+\\sigma_y}{2}',
    `\\frac{${n(e.sx)}+${n(e.sy)}}{2}`,
  );
  const R = t.valor(
    'Radio del círculo',
    Math.hypot((e.sx - e.sy) / 2, e.txy),
    'MPa',
    'R = \\sqrt{\\left(\\frac{\\sigma_x-\\sigma_y}{2}\\right)^2+\\tau_{xy}^2}',
    `\\sqrt{${n((e.sx - e.sy) / 2)}^2+${n(e.txy)}^2}`,
  );
  const s1 = t.valor('Esfuerzo principal máximo en el plano', C + R, 'MPa', '\\sigma_1 = C + R');
  const s2 = t.valor('Esfuerzo principal mínimo en el plano', C - R, 'MPa', '\\sigma_2 = C - R');
  const thetaP = 0.5 * Math.atan2(2 * e.txy, e.sx - e.sy);
  t.valor(
    'Ángulo del plano principal de σ1 (antihorario desde x)',
    (thetaP * 180) / Math.PI,
    '°',
    '\\theta_p = \\tfrac{1}{2}\\arctan\\frac{2\\tau_{xy}}{\\sigma_x-\\sigma_y}',
  );
  const thetaS = thetaP - Math.PI / 4;
  t.valor(
    'Ángulo del plano de cortante máximo',
    (thetaS * 180) / Math.PI,
    '°',
    '\\theta_s = \\theta_p - 45^\\circ',
  );
  t.valor('Cortante máximo en el plano', R, 'MPa', '\\tau_{max} = R');
  // Transformación a θ
  const c2 = Math.cos(2 * e.theta);
  const s2t = Math.sin(2 * e.theta);
  const tr = {
    sx: C + ((e.sx - e.sy) / 2) * c2 + e.txy * s2t,
    sy: C - ((e.sx - e.sy) / 2) * c2 - e.txy * s2t,
    txy: -((e.sx - e.sy) / 2) * s2t + e.txy * c2,
  };
  t.seccion(`Transformación a θ = ${n((e.theta * 180) / Math.PI, 2)}°`);
  t.valor(
    "σx'",
    tr.sx,
    'MPa',
    "\\sigma_{x'} = C + \\frac{\\sigma_x-\\sigma_y}{2}\\cos2\\theta + \\tau_{xy}\\sin2\\theta",
  );
  t.valor(
    "σy'",
    tr.sy,
    'MPa',
    "\\sigma_{y'} = C - \\frac{\\sigma_x-\\sigma_y}{2}\\cos2\\theta - \\tau_{xy}\\sin2\\theta",
  );
  t.valor(
    "τx'y'",
    tr.txy,
    'MPa',
    "\\tau_{x'y'} = -\\frac{\\sigma_x-\\sigma_y}{2}\\sin2\\theta + \\tau_{xy}\\cos2\\theta",
  );
  // Principales en 3D
  const principales = triaxial
    ? valoresPropios3([
        [e.sx, e.txy, tzx],
        [e.txy, e.sy, tyz],
        [tzx, tyz, sz],
      ])
    : ([C + R, C - R, 0].sort((a, b) => b - a) as [number, number, number]);
  t.seccion(triaxial ? 'Estado triaxial' : 'Esfuerzo plano: tercer esfuerzo principal σz = 0');
  t.valor(
    'Esfuerzos principales σ1 ≥ σ2 ≥ σ3',
    principales[0],
    'MPa',
    triaxial ? '\\det(\\boldsymbol{\\sigma} - \\sigma\\mathbf{I}) = 0' : undefined,
    `${n(principales[0])},\\ ${n(principales[1])},\\ ${n(principales[2])}`,
  );
  const tauMaxAbs = t.valor(
    'Cortante máximo absoluto',
    (principales[0] - principales[2]) / 2,
    'MPa',
    '\\tau_{abs} = \\frac{\\sigma_{1}-\\sigma_{3}}{2}',
  );
  const [p1, p2, p3] = principales;
  const vonMises = t.valor(
    'Esfuerzo equivalente de von Mises',
    Math.sqrt(((p1 - p2) ** 2 + (p2 - p3) ** 2 + (p3 - p1) ** 2) / 2),
    'MPa',
    '\\sigma_{VM} = \\sqrt{\\tfrac{1}{2}\\left[(\\sigma_1-\\sigma_2)^2+(\\sigma_2-\\sigma_3)^2+(\\sigma_3-\\sigma_1)^2\\right]}',
  );
  const tresca = t.valor(
    'Esfuerzo equivalente de Tresca',
    p1 - p3,
    'MPa',
    '\\sigma_{T} = \\sigma_1 - \\sigma_3',
  );
  if (e.fy && e.fy > 0) {
    t.verificar('Criterio de von Mises: σVM ≤ fy', vonMises, '<=', e.fy, 'MPa');
    t.verificar('Criterio de Tresca: σ1 − σ3 ≤ fy', tresca, '<=', e.fy, 'MPa');
  }
  return t.resultado({
    centro: C,
    radio: R,
    s1,
    s2,
    principales,
    thetaP,
    thetaS,
    tauMaxPlano: R,
    tauMaxAbs,
    transformado: tr,
    vonMises,
    tresca,
    triaxial,
  });
}
