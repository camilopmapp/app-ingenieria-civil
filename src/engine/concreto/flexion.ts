/**
 * Flexión en vigas de concreto reforzado (NSR-10 C.9, C.10). Unidades: N, mm, MPa.
 */
import { AS_MIN, EPS_CU, EPS_T_MIN_FLEXION, EPS_TRACCION, PHI, ALFA_BLOQUE } from '../norma/nsr10/concreto';
import { ES_REFUERZO } from '../norma/nsr10/materiales';
import { n, type Traza } from '../traza';
import { beta1, ejeNeutroPara, phiFlexion, rectangulo, seccionT, type Capa, type Franja } from './seccion';

export interface GeometriaViga {
  b: number; // ancho del alma bw
  h: number;
  /** Ala efectiva a compresión (solo para momento positivo en vigas T). */
  bf?: number;
  hf?: number;
}

export function franjasViga(g: GeometriaViga, momentoPositivo: boolean): Franja[] {
  if (momentoPositivo && g.bf && g.hf && g.bf > g.b) return seccionT(g.bf, g.hf, g.b, g.h);
  return rectangulo(g.b, g.h);
}

/** As,min (C.10.5.1). */
export function asMinimo(fc: number, fy: number, bw: number, d: number): number {
  return Math.max((AS_MIN.coef * Math.sqrt(fc) * bw * d) / fy, (AS_MIN.minimo * bw * d) / fy);
}

export interface DisenoFlexion {
  As: number;
  AsComp: number;
  AsMin: number;
  AsReq: number;
  a: number;
  c: number;
  epsT: number;
  phi: number;
  doble: boolean;
}

/**
 * Diseño a flexión de una sección con Mu ≥ 0 (valor absoluto). Busca As de una sola capa a profundidad d
 * para φMn = Mu con sección controlada por tracción (εt ≥ 0.005, φ = 0.90). Si no basta, agrega refuerzo
 * a compresión (C.10.3.5.1) manteniendo εt = 0.005. Ver DECISIONES.md (diseño controlado por tracción).
 */
export function disenarFlexion(
  t: Traza,
  p: {
    Mu: number;
    g: GeometriaViga;
    d: number;
    dp: number;
    fc: number;
    fy: number;
    positivo: boolean;
    Es?: number;
    /** Mínimo alternativo (p. ej. losas, C.10.5.4): reemplaza C.10.5.1 y no admite la regla de 4/3. */
    asMin?: { valor: number; formula: string; sustitucion: string; numeral: string };
  },
): DisenoFlexion {
  const { Mu, g, d, dp, fc, fy } = p;
  const Es = p.Es ?? ES_REFUERZO;
  const f = franjasViga(g, p.positivo);
  const b1 = beta1(fc);
  t.valor('Factor β₁', b1, '', '\\beta_1', undefined, 'NSR-10 C.10.2.7.3');
  const AsMin = p.asMin ? p.asMin.valor : asMinimo(fc, fy, g.b, d);
  if (p.asMin)
    t.valor('Refuerzo mínimo', AsMin, 'mm²', p.asMin.formula, p.asMin.sustitucion, p.asMin.numeral);
  else
    t.valor(
      'Refuerzo mínimo',
      AsMin,
      'mm²',
      "A_{s,min} = \\max\\left(\\frac{0.25\\sqrt{f'_c}}{f_y}b_w d,\\ \\frac{1.4}{f_y}b_w d\\right)",
      `\\max\\left(\\frac{0.25\\sqrt{${n(fc)}}}{${n(fy)}}\\cdot${n(g.b)}\\cdot${n(d)},\\ \\frac{1.4}{${n(fy)}}\\cdot${n(g.b)}\\cdot${n(d)}\\right)`,
      AS_MIN.numeral,
    );
  const phi = PHI.traccion;
  const Mn = Mu / phi;
  t.valor(
    'Momento nominal requerido',
    Mn / 1e6,
    'kN·m',
    'M_n = M_u/\\phi',
    `${n(Mu / 1e6)}/${n(phi, 2)}`,
    'NSR-10 C.9.3.2.1',
  );
  const capa = (As: number): Capa[] => [{ y: d, As }];
  const momento = (As: number) => ejeNeutroPara(f, capa(As), fc, fy, 0, Es);
  // As máximo controlado por tracción: c = 0.003 d / (0.003 + 0.005)
  const cLim = (EPS_CU * d) / (EPS_CU + EPS_TRACCION);
  let lo = 0;
  let hi: number;
  // Busca As_t (εt = 0.005) por bisección en As
  {
    let a0 = 0;
    let a1 = g.b * g.h;
    for (let k = 0; k < 100; k++) {
      const m = (a0 + a1) / 2;
      if (momento(m).c < cLim) a0 = m;
      else a1 = m;
    }
    hi = a0;
  }
  const MnMax = momento(hi).M;
  t.valor(
    'Momento nominal máximo con refuerzo simple controlado por tracción (εt = 0.005)',
    MnMax / 1e6,
    'kN·m',
    'c_t = \\frac{0.003}{0.003+0.005}d',
    `c_t = ${n(cLim)}\\ \\text{mm}`,
    'NSR-10 C.10.3.4',
  );
  if (Mn <= MnMax) {
    for (let k = 0; k < 100; k++) {
      const m = (lo + hi) / 2;
      if (momento(m).M < Mn) lo = m;
      else hi = m;
    }
    const AsReq = hi;
    const e = momento(AsReq);
    if (f.length > 1 && e.a > (g.hf ?? 0))
      t.nota(
        'El bloque de compresión supera el espesor del ala: se calcula como sección T.',
        'NSR-10 C.8.12',
      );
    t.valor(
      'Refuerzo requerido por resistencia (equilibrio y compatibilidad)',
      AsReq,
      'mm²',
      f.length === 1
        ? "M_n = A_s f_y\\left(d - \\frac{A_s f_y}{1.7 f'_c b}\\right)"
        : "M_n = 0.85f'_c A_c (d - \\bar y_c)",
      undefined,
      'NSR-10 C.10.2',
    );
    t.valor(
      'Profundidad del bloque',
      e.a,
      'mm',
      'a = \\beta_1 c',
      `${n(b1)}\\cdot${n(e.c)}`,
      'NSR-10 C.10.2.7.1',
    );
    t.valor(
      'Deformación del acero',
      e.epsT,
      '',
      '\\varepsilon_t = 0.003\\frac{d-c}{c}',
      `0.003\\frac{${n(d)}-${n(e.c)}}{${n(e.c)}}`,
      'NSR-10 C.10.3.4',
    );
    let As = AsReq;
    if (AsReq < AsMin && p.asMin) As = AsMin;
    else if (AsReq < AsMin) {
      const alt = (4 / 3) * AsReq;
      As = Math.min(AsMin, alt);
      if (alt < AsMin)
        t.nota(`As,min no se exige si se colocan 4/3 del requerido: ${n(alt, 0)} mm².`, 'NSR-10 C.10.5.3');
    }
    t.valor('Refuerzo de diseño a tracción', As, 'mm²');
    return { As, AsComp: 0, AsMin, AsReq, a: e.a, c: e.c, epsT: e.epsT, phi, doble: false };
  }
  // Doblemente reforzada
  t.nota(
    'El refuerzo simple no alcanza con εt ≥ 0.005: se agrega refuerzo a compresión.',
    'NSR-10 C.10.3.5.1',
  );
  const As1 = hi;
  const e1 = momento(As1);
  const epsP = (EPS_CU * (cLim - dp)) / cLim;
  const fsP = Math.min(fy, Es * epsP);
  t.valor(
    'Deformación del acero a compresión',
    epsP,
    '',
    "\\varepsilon'_s = 0.003\\frac{c-d'}{c}",
    `0.003\\frac{${n(cLim)}-${n(dp)}}{${n(cLim)}}`,
    'NSR-10 C.10.2.4',
  );
  if (fsP <= ALFA_BLOQUE * fc)
    throw new Error(
      "El refuerzo a compresión no es efectivo (d' demasiado grande). Aumente la altura de la sección.",
    );
  const fsNeto = fsP - ALFA_BLOQUE * fc;
  t.valor(
    'Esfuerzo efectivo del acero a compresión',
    fsNeto,
    'MPa',
    "f'_s - 0.85f'_c",
    `${n(fsP)} - 0.85\\cdot${n(fc)}`,
    'NSR-10 C.10.2.4',
  );
  const M2 = Mn - e1.M;
  const AsComp = M2 / (fsNeto * (d - dp));
  t.valor(
    'Refuerzo a compresión',
    AsComp,
    'mm²',
    "A'_s = \\frac{M_n - M_{n1}}{(f'_s-0.85f'_c)(d-d')}",
    `\\frac{${n((Mn - e1.M) / 1e6)}\\times10^6}{${n(fsNeto)}\\cdot(${n(d)}-${n(dp)})}`,
  );
  const As = As1 + (AsComp * fsNeto) / fy;
  t.valor(
    'Refuerzo a tracción',
    As,
    'mm²',
    "A_s = A_{s1} + A'_s\\frac{f'_s-0.85f'_c}{f_y}",
    `${n(As1)} + ${n(AsComp)}\\cdot\\frac{${n(fsNeto)}}{${n(fy)}}`,
  );
  return {
    As: Math.max(As, AsMin),
    AsComp,
    AsMin,
    AsReq: As,
    a: e1.a,
    c: cLim,
    epsT: EPS_TRACCION,
    phi,
    doble: true,
  };
}

export interface RevisionFlexion {
  Mn: number;
  phi: number;
  phiMn: number;
  c: number;
  a: number;
  epsT: number;
}

/** Revisión de una sección con refuerzo conocido (capas de tracción y compresión). */
export function revisarFlexion(
  t: Traza,
  p: {
    g: GeometriaViga;
    capas: Capa[];
    fc: number;
    fy: number;
    positivo: boolean;
    Mu: number;
    etiqueta: string;
    Es?: number;
  },
): RevisionFlexion {
  const f = franjasViga(p.g, p.positivo);
  const e = ejeNeutroPara(f, p.capas, p.fc, p.fy, 0, p.Es);
  const phi = phiFlexion(e.epsT, p.fy);
  const Mn = Math.abs(e.M);
  t.valor(`${p.etiqueta}: profundidad del eje neutro`, e.c, 'mm', '\\sum F = 0', undefined, 'NSR-10 C.10.2');
  t.valor(
    `${p.etiqueta}: deformación εt`,
    e.epsT,
    '',
    '\\varepsilon_t = 0.003\\frac{d_t-c}{c}',
    `0.003\\frac{${n(e.dt)}-${n(e.c)}}{${n(e.c)}}`,
    'NSR-10 C.10.3.4',
  );
  t.valor(`${p.etiqueta}: factor φ`, phi, '', '\\phi(\\varepsilon_t)', undefined, 'NSR-10 C.9.3.2');
  t.valor(
    `${p.etiqueta}: resistencia de diseño`,
    (phi * Mn) / 1e6,
    'kN·m',
    '\\phi M_n',
    `${n(phi)}\\cdot${n(Mn / 1e6)}`,
  );
  t.verificar(
    `${p.etiqueta}: φMn ≥ Mu`,
    (phi * Mn) / 1e6,
    '>=',
    Math.abs(p.Mu) / 1e6,
    'kN·m',
    'NSR-10 C.9.1',
  );
  t.verificar(
    `${p.etiqueta}: εt ≥ 0.004 (elemento a flexión)`,
    e.epsT,
    '>=',
    EPS_T_MIN_FLEXION,
    '',
    'NSR-10 C.10.3.5',
  );
  return { Mn, phi, phiMn: phi * Mn, c: e.c, a: e.a, epsT: e.epsT };
}
