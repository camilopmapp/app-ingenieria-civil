/**
 * Módulo 3.5 — Columnas esbeltas rectangulares por magnificación de momentos (NSR-10 C.10.10).
 * Flexión uniaxial: el diagrama de interacción es el del módulo 1.2. Unidades internas: N, mm, MPa.
 *
 * El factor k puede ingresarse o calcularse con los nomogramas de alineamiento (ecuaciones exactas de
 * Julian y Lawrence, reproducidas en el comentario del Apéndice 7 de AISC 360 y en MacGregor, "Reinforced
 * Concrete", cap. 12). Las ecuaciones son de estabilidad elástica, no valores normativos.
 */
import { moduloConcreto } from '../../materiales/materiales';
import { barra } from '../../norma/nsr10/barras';
import { ESBELTEZ } from '../../norma/nsr10/esbeltez';
import { ES_REFUERZO } from '../../norma/nsr10/materiales';
import { n, Traza, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import {
  capasColumna,
  diagramaInteraccion,
  momentoResistente,
  type EntradaColumna,
  type PuntoInteraccion,
} from './columna';

export type Desplazamiento = 'arriostrado' | 'noArriostrado';
export type MetodoEI = 'conRefuerzo' | 'sinRefuerzo';
export type ModoK = 'manual' | 'psi';
export type MetodoDeltaS = 'Q' | 'sumas';

export interface EntradaEsbelta {
  b: number;
  h: number;
  fc: number;
  fy: number;
  recubrimiento: number;
  barra: number;
  nCara: number;
  nLateral: number;
  estribo: number;
  /** Longitud no apoyada lateralmente ℓu, mm (C.10.10.1.1). */
  lu: number;
  desplazamiento: Desplazamiento;
  modoK: ModoK;
  k: number;
  psiA: number;
  psiB: number;
  metodoEI: MetodoEI;
  /** βdns: carga axial sostenida mayorada / carga axial mayorada (C.10.10.6.2). */
  betaDns: number;
  Pu: number; // N
  /** Momentos de primer orden en los extremos (valor absoluto), N·mm. El extremo 2 es el de mayor momento total. */
  M1ns: number;
  M2ns: number;
  /** Solo en no arriostradas: momentos por desplazamiento lateral. */
  M1s: number;
  M2s: number;
  curvaturaSimple: boolean;
  cargaTransversal: boolean;
  metodoDeltaS: MetodoDeltaS;
  Q: number;
  sumaPu: number; // N
  sumaPc: number; // N
}

export const esbeltaPorDefecto: EntradaEsbelta = {
  b: 400,
  h: 400,
  fc: 28,
  fy: 420,
  recubrimiento: 40,
  barra: 6,
  nCara: 3,
  nLateral: 1,
  estribo: 3,
  lu: 5000,
  desplazamiento: 'arriostrado',
  modoK: 'manual',
  k: 1,
  psiA: 1,
  psiB: 1,
  metodoEI: 'sinRefuerzo',
  betaDns: 0.6,
  Pu: 1200e3,
  M1ns: 40e6,
  M2ns: 80e6,
  M1s: 0,
  M2s: 0,
  curvaturaSimple: true,
  cargaTransversal: false,
  metodoDeltaS: 'Q',
  Q: 0.08,
  sumaPu: 20000e3,
  sumaPc: 300000e3,
};

export interface ValoresEsbelta {
  k: number;
  r: number;
  esbeltez: number;
  limite: number;
  ignorable: boolean;
  Ig: number;
  Ise: number;
  EI: number;
  Pc: number;
  Cm: number;
  delta: number;
  deltaS: number;
  M1: number;
  M2: number;
  M2min: number;
  Mc: number;
  phiMn: number;
  phiPnMax: number;
  curva: PuntoInteraccion[];
  estable: boolean;
}

/** k de los nomogramas de alineamiento por bisección de la ecuación exacta. ψ = ∞ se representa con 1e6. */
export function kNomograma(psiA: number, psiB: number, desplazamiento: Desplazamiento): number {
  const a = Math.max(psiA, 1e-9);
  const b = Math.max(psiB, 1e-9);
  if (desplazamiento === 'arriostrado') {
    // (ψAψB/4)(π/k)² + ((ψA+ψB)/2)(1 − (π/k)/tan(π/k)) + 2 tan(π/2k)/(π/k) − 1 = 0, 0.5 ≤ k ≤ 1
    const f = (k: number) => {
      const x = Math.PI / k;
      return (a * b * x * x) / 4 + ((a + b) / 2) * (1 - x / Math.tan(x)) + (2 * Math.tan(x / 2)) / x - 1;
    };
    // f → +∞ cuando k → 0.5⁺ y f → −∞ cuando k → 1⁻: la raíz es única en (0.5, 1)
    let lo = 0.5 + 1e-12;
    let hi = 1 - 1e-12;
    for (let i = 0; i < 200; i++) {
      const m = (lo + hi) / 2;
      if (f(m) > 0) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }
  // (ψAψB(π/k)² − 36)/(6(ψA+ψB)) − (π/k)/tan(π/k) = 0, k ≥ 1
  const f = (k: number) => {
    const x = Math.PI / k;
    return (a * b * x * x - 36) / (6 * (a + b)) - x / Math.tan(x);
  };
  // f → +∞ cuando k → 1⁺ y f < 0 para k grande: se expande hi hasta cambiar de signo
  let lo = 1 + 1e-12;
  let hi = 2;
  while (f(hi) > 0 && hi < 1e4) {
    lo = hi;
    hi *= 2;
  }
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

export function calcularEsbelta(e: EntradaEsbelta): Resultado<ValoresEsbelta> {
  const v = new Validador();
  v.rango(e.b, 'Dimensión b', 150, 3000, 'mm').rango(e.h, 'Dimensión h', 150, 3000, 'mm');
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.recubrimiento, 'Recubrimiento', 20, 100, 'mm');
  v.entero(e.nCara, 'Barras por cara', 2, 20).entero(e.nLateral, 'Barras laterales intermedias', 0, 20);
  v.rango(e.lu, 'Longitud no apoyada ℓu', 500, 30000, 'mm');
  if (e.modoK === 'manual') v.rango(e.k, 'Factor k', 0.5, 10);
  else v.rango(e.psiA, 'ψA', 0, 1e6).rango(e.psiB, 'ψB', 0, 1e6);
  v.rango(e.betaDns, 'βdns', 0, 1);
  v.rango(e.Pu, 'Pu', 1, 1e9, 'N');
  v.rango(e.M1ns, 'M1ns', 0, 1e13, 'N·mm').rango(e.M2ns, 'M2ns', 0, 1e13, 'N·mm');
  if (e.desplazamiento === 'noArriostrado') {
    v.rango(e.M1s, 'M1s', 0, 1e13, 'N·mm').rango(e.M2s, 'M2s', 0, 1e13, 'N·mm');
    if (e.metodoDeltaS === 'Q') v.rango(e.Q, 'Índice de estabilidad Q', 0, 0.99);
    else v.rango(e.sumaPu, 'ΣPu', 1, 1e11, 'N').rango(e.sumaPc, 'ΣPc', 1, 1e13, 'N');
  }
  v.lanzar();

  const t = new Traza();
  const noArr = e.desplazamiento === 'noArriostrado';
  const col: EntradaColumna = {
    b: e.b,
    h: e.h,
    fc: e.fc,
    fy: e.fy,
    recubrimiento: e.recubrimiento,
    barra: e.barra,
    nCara: e.nCara,
    nLateral: e.nLateral,
    estribo: e.estribo,
    sEstribo: 200,
    espiral: false,
    altura: e.lu,
    cargas: [],
  };
  const Ec = moduloConcreto(e.fc);
  const Ig = (e.b * e.h ** 3) / 12;
  const capas = capasColumna(col);
  const Ise = capas.reduce((s, c) => s + c.As * (c.y - e.h / 2) ** 2, 0);

  // Factor de longitud efectiva
  t.seccion('Factor de longitud efectiva y esbeltez', ESBELTEZ.numeral);
  let k = e.k;
  if (e.modoK === 'psi') {
    k = kNomograma(e.psiA, e.psiB, e.desplazamiento);
    t.paso({
      descripcion: `k con los nomogramas de alineamiento (${noArr ? 'pórtico no arriostrado' : 'pórtico arriostrado'}), ψ = Σ(EI/ℓ)columnas / Σ(EI/ℓ)vigas con 0.70Ig en columnas y 0.35Ig en vigas`,
      formula: noArr
        ? '\\frac{\\psi_A\\psi_B(\\pi/k)^2-36}{6(\\psi_A+\\psi_B)}=\\frac{\\pi/k}{\\tan(\\pi/k)}'
        : '\\frac{\\psi_A\\psi_B}{4}\\left(\\frac{\\pi}{k}\\right)^2+\\frac{\\psi_A+\\psi_B}{2}\\left(1-\\frac{\\pi/k}{\\tan(\\pi/k)}\\right)+\\frac{2\\tan(\\pi/2k)}{\\pi/k}=1',
      sustitucion: `\\psi_A = ${n(e.psiA)},\\ \\psi_B = ${n(e.psiB)}`,
      resultado: k,
      numeral: 'NSR-10 C.10.10.4.1(b) y C.10.10.7.2',
    });
  } else t.valor('Factor de longitud efectiva (ingresado)', k, '', 'k');
  if (noArr)
    t.verificar(
      'k ≥ 1.0 en elementos no arriostrados',
      k,
      '>=',
      ESBELTEZ.kMinNoArriostrado,
      '',
      'NSR-10 C.10.10.7.2',
    );
  const r = ESBELTEZ.radioGiro.rectangular * e.h;
  t.valor('Radio de giro', r, 'mm', 'r = 0.3h', `0.3\\cdot${n(e.h)}`, 'NSR-10 C.10.10.1.2');
  const esbeltez = (k * e.lu) / r;
  t.valor('Esbeltez', esbeltez, '', 'k\\ell_u/r', `${n(k)}\\cdot${n(e.lu)}/${n(r)}`, 'NSR-10 C.10.10.1');
  const signo = e.curvaturaSimple ? 1 : -1;
  const razonNs = e.M2ns > 0 ? (signo * e.M1ns) / e.M2ns : 0;
  const A = ESBELTEZ.arriostrado;
  const limite = noArr ? ESBELTEZ.limiteNoArriostrado : Math.min(A.base - A.coef * razonNs, A.maximo);
  if (noArr)
    t.valor(
      'Límite para ignorar la esbeltez (no arriostrado)',
      limite,
      '',
      '22',
      undefined,
      'NSR-10 C.10.10.1(a) (C.10-6)',
    );
  else
    t.valor(
      'Límite para ignorar la esbeltez (arriostrado)',
      limite,
      '',
      '34 - 12\\,(M_1/M_2) \\le 40',
      `34 - 12\\cdot(${n(razonNs)})`,
      'NSR-10 C.10.10.1(b) (C.10-7)',
    );
  const ignorable = esbeltez <= limite;
  t.nota(
    ignorable
      ? 'kℓu/r no excede el límite: se permite ignorar la esbeltez. Igual se muestra la magnificación como referencia.'
      : 'kℓu/r excede el límite: deben considerarse los efectos de esbeltez.',
    'NSR-10 C.10.10.1',
  );

  // Rigidez y carga crítica (para la verificación a lo largo del elemento, k de C.10.10.6.3)
  t.seccion('Rigidez y carga crítica', 'NSR-10 C.10.10.6.1');
  t.valor(
    'Módulo de elasticidad del concreto',
    Ec,
    'MPa',
    "E_c = 4700\\sqrt{f'_c}",
    `4700\\sqrt{${n(e.fc)}}`,
    'NSR-10 C.8.5.1',
  );
  t.valor('Inercia bruta', Ig, 'mm⁴', 'I_g = bh^3/12', `${n(e.b)}\\cdot${n(e.h)}^3/12`);
  let EI: number;
  if (e.metodoEI === 'conRefuerzo') {
    t.valor('Inercia del refuerzo respecto al centroide', Ise, 'mm⁴', 'I_{se} = \\sum A_s (y - h/2)^2');
    EI = (ESBELTEZ.EI.conRefuerzo * Ec * Ig + ES_REFUERZO * Ise) / (1 + e.betaDns);
    t.valor(
      'Rigidez a flexión',
      EI / 1e9,
      'kN·m²',
      'EI = \\frac{0.2E_cI_g + E_sI_{se}}{1+\\beta_{dns}}',
      `\\frac{0.2\\cdot${n(Ec)}\\cdot${n(Ig)} + ${n(ES_REFUERZO)}\\cdot${n(Ise)}}{1+${n(e.betaDns)}}`,
      'NSR-10 C.10.10.6.1 (C.10-14)',
    );
  } else {
    EI = (ESBELTEZ.EI.sinRefuerzo * Ec * Ig) / (1 + e.betaDns);
    t.valor(
      'Rigidez a flexión',
      EI / 1e9,
      'kN·m²',
      'EI = \\frac{0.4E_cI_g}{1+\\beta_{dns}}',
      `\\frac{0.4\\cdot${n(Ec)}\\cdot${n(Ig)}}{1+${n(e.betaDns)}}`,
      'NSR-10 C.10.10.6.1 (C.10-15)',
    );
  }
  const kNs = noArr ? ESBELTEZ.kArriostrado : k;
  if (noArr)
    t.nota(
      'Para los efectos a lo largo del elemento (C.10.10.2.2) se usa el procedimiento de C.10.10.6 con k = 1.0.',
      'NSR-10 C.10.10.6.3',
    );
  const Pc = (Math.PI ** 2 * EI) / (kNs * e.lu) ** 2;
  t.valor(
    'Carga crítica de pandeo',
    Pc / 1e3,
    'kN',
    'P_c = \\frac{\\pi^2 EI}{(k\\ell_u)^2}',
    `\\frac{\\pi^2\\cdot${n(EI)}}{(${n(kNs)}\\cdot${n(e.lu)})^2}`,
    'NSR-10 C.10.10.6 (C.10-13)',
  );

  // Momentos de extremo (con δs en no arriostradas)
  let deltaS = 1;
  let M1 = e.M1ns;
  let M2 = e.M2ns;
  if (noArr) {
    t.seccion('Magnificación por desplazamiento lateral', 'NSR-10 C.10.10.7');
    if (e.metodoDeltaS === 'Q') {
      deltaS = 1 / (1 - e.Q);
      t.valor(
        'Magnificador δs',
        deltaS,
        '',
        '\\delta_s = \\frac{1}{1-Q} \\ge 1',
        `\\frac{1}{1-${n(e.Q)}}`,
        'NSR-10 C.10.10.7.3 (C.10-20)',
      );
      t.verificar(
        'δs por 1/(1−Q) ≤ 1.5 (si no, análisis de segundo orden o C.10.10.7.4)',
        deltaS,
        '<=',
        ESBELTEZ.deltaSMax,
        '',
        'NSR-10 C.10.10.7.3',
      );
    } else {
      const den = 1 - e.sumaPu / (ESBELTEZ.factorPc * e.sumaPc);
      deltaS = den > 0 ? 1 / den : Infinity;
      t.valor(
        'Magnificador δs',
        deltaS,
        '',
        '\\delta_s = \\frac{1}{1-\\frac{\\sum P_u}{0.75\\sum P_c}} \\ge 1',
        `\\frac{1}{1-\\frac{${n(e.sumaPu / 1e3)}}{0.75\\cdot${n(e.sumaPc / 1e3)}}}`,
        'NSR-10 C.10.10.7.4 (C.10-21)',
      );
      t.verificar(
        'ΣPu < 0.75ΣPc (piso estable)',
        e.sumaPu / 1e3,
        '<',
        (ESBELTEZ.factorPc * e.sumaPc) / 1e3,
        'kN',
        'NSR-10 C.10.10.7.4',
      );
    }
    deltaS = Math.max(1, deltaS);
    M1 = e.M1ns + deltaS * e.M1s;
    M2 = e.M2ns + deltaS * e.M2s;
    t.valor(
      'Momento en el extremo 1',
      M1 / 1e6,
      'kN·m',
      'M_1 = M_{1ns} + \\delta_s M_{1s}',
      `${n(e.M1ns / 1e6)} + ${n(deltaS)}\\cdot${n(e.M1s / 1e6)}`,
      'NSR-10 C.10.10.7 (C.10-18)',
    );
    t.valor(
      'Momento en el extremo 2',
      M2 / 1e6,
      'kN·m',
      'M_2 = M_{2ns} + \\delta_s M_{2s}',
      `${n(e.M2ns / 1e6)} + ${n(deltaS)}\\cdot${n(e.M2s / 1e6)}`,
      'NSR-10 C.10.10.7 (C.10-19)',
    );
    if (M1 > M2) {
      [M1, M2] = [M2, M1];
      t.nota('El extremo 1 resultó con el mayor momento: se intercambian M1 y M2.');
    }
  }

  // Magnificación a lo largo del elemento
  t.seccion('Magnificación a lo largo del elemento', 'NSR-10 C.10.10.6');
  const M2min = e.Pu * (ESBELTEZ.M2min.base + ESBELTEZ.M2min.coefH * e.h);
  t.valor(
    'Momento mínimo',
    M2min / 1e6,
    'kN·m',
    'M_{2,min} = P_u(15 + 0.03h)',
    `${n(e.Pu / 1e3)}\\ \\text{kN}\\cdot(15 + 0.03\\cdot${n(e.h)})\\ \\text{mm}`,
    'NSR-10 C.10.10.6.5 (C.10-17)',
  );
  let Cm: number;
  if (e.cargaTransversal) {
    Cm = ESBELTEZ.Cm.conCargaTransversal;
    t.valor(
      'Factor Cm (cargas transversales entre apoyos)',
      Cm,
      '',
      'C_m = 1.0',
      undefined,
      'NSR-10 C.10.10.6.4',
    );
  } else if (M2min > M2) {
    Cm = 1;
    t.valor('Factor Cm (M2,min gobierna)', Cm, '', 'C_m = 1.0', undefined, 'NSR-10 C.10.10.6.5');
  } else {
    const razon = M2 > 0 ? (signo * M1) / M2 : 0;
    Cm = ESBELTEZ.Cm.base + ESBELTEZ.Cm.coef * razon;
    t.valor(
      'Factor Cm',
      Cm,
      '',
      'C_m = 0.6 + 0.4\\,M_1/M_2',
      `0.6 + 0.4\\cdot(${n(razon)})`,
      'NSR-10 C.10.10.6.4 (C.10-16)',
    );
  }
  const estable = e.Pu < ESBELTEZ.factorPc * Pc;
  t.verificar(
    'Pu < 0.75Pc (estabilidad del elemento)',
    e.Pu / 1e3,
    '<',
    (ESBELTEZ.factorPc * Pc) / 1e3,
    'kN',
    'NSR-10 C.10.10.6 (C.10-12)',
  );
  const delta = estable ? Math.max(1, Cm / (1 - e.Pu / (ESBELTEZ.factorPc * Pc))) : Infinity;
  t.valor(
    'Magnificador de momento',
    delta,
    '',
    '\\delta = \\frac{C_m}{1-\\frac{P_u}{0.75P_c}} \\ge 1.0',
    `\\frac{${n(Cm)}}{1-\\frac{${n(e.Pu / 1e3)}}{0.75\\cdot${n(Pc / 1e3)}}}`,
    'NSR-10 C.10.10.6 (C.10-12)',
  );
  const M2d = Math.max(M2, M2min);
  const Mc = delta * M2d;
  t.valor(
    'Momento de diseño magnificado',
    Mc / 1e6,
    'kN·m',
    'M_c = \\delta\\,M_2',
    `${n(delta)}\\cdot${n(M2d / 1e6)}`,
    'NSR-10 C.10.10.6 (C.10-11)',
  );
  const M1orden = noArr ? e.M2ns + e.M2s : e.M2ns;
  if (M1orden > 0)
    t.verificar(
      'Momento total ≤ 1.4 veces el de primer orden',
      Mc / 1e6,
      '<=',
      (ESBELTEZ.limiteSegundoOrden * Math.max(M1orden, M2min)) / 1e6,
      'kN·m',
      'NSR-10 C.10.10.2.1',
    );

  // Resistencia de la sección
  t.seccion('Resistencia de la sección (diagrama de interacción)', 'NSR-10 C.10.2, C.10.3');
  const { curva, phiPnMax, Ast } = diagramaInteraccion(col);
  t.valor(`Refuerzo: ${2 * e.nCara + 2 * e.nLateral} ${barra(e.barra).id}`, Ast, 'mm²', 'A_{st}');
  t.verificar('Pu ≤ φPn,max', e.Pu / 1e3, '<=', phiPnMax / 1e3, 'kN', 'NSR-10 C.10.3.6.2 (C.10-2)');
  const phiMn = momentoResistente(curva, e.Pu, phiPnMax);
  t.valor('Momento resistente para Pu', phiMn / 1e6, 'kN·m', '\\phi M_n(P_u)');
  t.verificar(
    'Mc ≤ φMn (punto dentro del diagrama)',
    Mc / 1e6,
    '<=',
    phiMn / 1e6,
    'kN·m',
    'NSR-10 C.10.10.6 y C.10.3',
  );

  return t.resultado({
    k,
    r,
    esbeltez,
    limite,
    ignorable,
    Ig,
    Ise,
    EI,
    Pc,
    Cm,
    delta,
    deltaS,
    M1,
    M2,
    M2min,
    Mc,
    phiMn,
    phiPnMax,
    curva,
    estable,
  });
}
