/**
 * Módulo 3.8 — Zapatas conectadas con viga de enlace (NSR-10 C.15): columna de lindero sobre una zapata
 * excéntrica, unida por una viga de enlace a una columna interior con zapata centrada.
 * Estática del método rígido: la viga de enlace equilibra la excentricidad e de la zapata exterior, de modo que
 *   R1 = P1·s / (s − e)  y  la columna interior recibe hacia abajo ΔP = R1 − P1.
 * La zapata exterior se diseña con presión uniforme R1/(L1·B1) y voladizos transversales a cada lado de la viga.
 * La zapata interior se diseña con el módulo 1.4 (zapata aislada) para la carga completa de la columna 2, sin
 * descontar ΔP (conservador). Ejes: x desde el eje de la columna 1 hacia la columna 2. Momento positivo =
 * tracción abajo. Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import {
  GANCHOS,
  PHI,
  RECUBRIMIENTO,
  SEPARACION_LIBRE_MIN,
  SEPARACION_MAX_LOSA,
  VC_COEF,
  cuantiaRetraccion,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc, disenarCortante } from '../cortante';
import { longitudDesarrollo, longitudGancho } from '../desarrollo';
import { asMinimo, disenarFlexion } from '../flexion';
import { calcularZapata, type ValoresZapata } from './zapata';

export interface ColumnaConectada {
  cx: number; // dimensión en la dirección de la viga de enlace, mm
  cy: number; // dimensión perpendicular, mm
  D: number; // N
  L: number; // N
}

export interface EntradaConectada {
  fc: number;
  fy: number;
  recubrimiento: number;
  columnas: [ColumnaConectada, ColumnaConectada];
  separacion: number; // entre ejes, mm
  qadm: number; // MPa
  Df: number; // mm
  gammaRelleno: number; // N/mm³
  dimensionar: boolean;
  /** Zapata exterior: L1 en la dirección de la viga, B1 perpendicular (a lo largo del lindero). */
  L1: number;
  B1: number;
  h1: number;
  /** Zapata interior cuadrada de lado B2. */
  B2: number;
  h2: number;
  barraZapata: number;
  /** Viga de enlace. */
  bv: number;
  hv: number;
  barraViga: number;
  estribo: number;
}

export const conectadaPorDefecto: EntradaConectada = {
  fc: 21,
  fy: 420,
  recubrimiento: 75,
  columnas: [
    { cx: 400, cy: 400, D: 500e3, L: 300e3 },
    { cx: 450, cy: 450, D: 800e3, L: 500e3 },
  ],
  separacion: 5000,
  qadm: 0.15,
  Df: 1500,
  gammaRelleno: 18e-6,
  dimensionar: true,
  L1: 2000,
  B1: 4000,
  h1: 600,
  B2: 3300,
  h2: 600,
  barraZapata: 5,
  bv: 500,
  hv: 900,
  barraViga: 8,
  estribo: 3,
};

export interface EstacionConectada {
  x: number;
  V: number;
  M: number;
}

export interface ValoresConectada {
  L1: number;
  B1: number;
  B2: number;
  e: number;
  R1: number; // servicio
  q1: number; // presión de servicio en la zapata exterior (bruta)
  combinaciones: string[];
  estaciones: EstacionConectada[][];
  R1u: number;
  deltaPu: number;
  MuViga: number;
  xMuViga: number;
  VuViga: number;
  AsSupViga: number;
  nSupViga: number;
  nInfViga: number;
  sEstribos: number;
  zapata1: { Mu: number; Vu: number; phiVc: number; As: number; nTrans: number; nLong: number; d: number };
  zapata2: ValoresZapata;
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
}

const redondear50 = (x: number) => Math.ceil(x / 50 - 1e-9) * 50;

export function validarConectada(e: EntradaConectada): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.recubrimiento, 'Recubrimiento', 50, 150, 'mm');
  e.columnas.forEach((c, k) => {
    v.rango(c.cx, `Columna ${k + 1}: cx`, 150, 3000, 'mm').rango(
      c.cy,
      `Columna ${k + 1}: cy`,
      150,
      3000,
      'mm',
    );
    v.rango(c.D, `Columna ${k + 1}: D`, 0, 1e9, 'N').rango(c.L, `Columna ${k + 1}: L`, 0, 1e9, 'N');
    v.condicion(c.D + c.L > 0, `La columna ${k + 1} debe tener carga de servicio de compresión.`);
  });
  v.rango(e.separacion, 'Separación entre ejes', 1500, 30000, 'mm');
  v.rango(e.qadm, 'Presión admisible', 0.005, 5, 'MPa').rango(
    e.Df,
    'Profundidad de desplante',
    0,
    10000,
    'mm',
  );
  v.rango(e.gammaRelleno, 'Peso unitario del relleno', 0, 30e-6, 'N/mm³');
  v.rango(e.h1, 'h zapata exterior', 250, 3000, 'mm').rango(e.h2, 'h zapata interior', 250, 3000, 'mm');
  v.condicion(
    e.Df === 0 || e.Df >= Math.max(e.h1, e.h2),
    'La profundidad de desplante debe ser mayor o igual que h.',
  );
  v.rango(e.bv, 'Ancho de la viga de enlace', 200, 2000, 'mm').rango(
    e.hv,
    'Altura de la viga de enlace',
    300,
    3000,
    'mm',
  );
  v.condicion(
    e.bv >= e.columnas[0].cy,
    'La viga de enlace debe ser al menos tan ancha como la columna de lindero.',
  );
  if (!e.dimensionar) {
    v.rango(e.L1, 'L1', 500, 10000, 'mm')
      .rango(e.B1, 'B1', 500, 20000, 'mm')
      .rango(e.B2, 'B2', 500, 20000, 'mm');
    v.condicion(e.L1 > e.columnas[0].cx, 'L1 debe ser mayor que la columna de lindero.');
    v.condicion(e.B1 > e.bv, 'B1 debe ser mayor que el ancho de la viga de enlace.');
  }
  v.lanzar();
}

export function calcularConectada(e: EntradaConectada): Resultado<ValoresConectada> {
  validarConectada(e);
  const t = new Traza();
  const [c1, c2] = e.columnas;
  const s = e.separacion;
  const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const qn = (h: number) => e.qadm - gc * h - e.gammaRelleno * Math.max(0, e.Df - h);
  const P1s = c1.D + c1.L;
  const P2s = c2.D + c2.L;
  const exc = (L1: number) => L1 / 2 - c1.cx / 2;
  const R = (P: number, L1: number) => (P * s) / (s - exc(L1));

  t.seccion('Dimensiones de la zapata exterior (columna de lindero)', 'NSR-10 C.15.2.2');
  const qn1 = qn(e.h1);
  if (qn1 <= 0) throw new Error('El peso de la zapata exterior y del relleno supera la presión admisible.');
  t.valor(
    'Presión admisible neta, zapata exterior',
    qn1 * 1e3,
    'kPa',
    'q_n = q_{adm} - \\gamma_c h_1 - \\gamma_r (D_f - h_1)',
    `${n(e.qadm * 1e3)} - ${n(gc * 1e6, 1)}\\cdot${n(e.h1 / 1e3, 2)} - ${n(e.gammaRelleno * 1e6, 1)}\\cdot${n(Math.max(0, e.Df - e.h1) / 1e3, 2)}`,
    'NSR-10 Tabla B.3.2-1',
  );
  let L1 = e.L1;
  let B1 = e.B1;
  if (e.dimensionar) {
    // Proporción B1 ≈ 2 L1 (práctica usual); punto fijo en L1
    let Lg = Math.max(c1.cx + 100, Math.sqrt(P1s / qn1 / 2));
    for (let k = 0; k < 50; k++) Lg = Math.max(c1.cx + 100, Math.sqrt(R(P1s, Lg) / qn1 / 2));
    L1 = redondear50(Lg);
    if (exc(L1) >= s)
      throw new Error('La separación entre columnas es muy pequeña para una zapata conectada.');
    B1 = redondear50(Math.max(R(P1s, L1) / (qn1 * L1), e.bv + 200));
    t.nota('Se busca B1 ≈ 2 L1 y se redondean ambas dimensiones a 50 mm.');
  }
  const ex = exc(L1);
  if (ex >= s) throw new Error('La excentricidad de la zapata exterior supera la separación entre columnas.');
  t.valor(
    'Excentricidad de la columna de lindero respecto al centro de su zapata',
    ex,
    'mm',
    'e = \\frac{L_1}{2} - \\frac{c_{x1}}{2}',
    `\\frac{${n(L1)}}{2} - \\frac{${n(c1.cx)}}{2}`,
  );
  const R1 = R(P1s, L1);
  t.valor(
    'Reacción de servicio en la zapata exterior',
    R1 / 1e3,
    'kN',
    'R_1 = \\frac{P_1\\,s}{s - e}',
    `\\frac{${n(P1s / 1e3)}\\cdot${n(s)}}{${n(s)} - ${n(ex)}}`,
  );
  t.valor('Dimensiones L1 × B1', (L1 * B1) / 1e6, 'm²', 'L_1 \\times B_1', `${n(L1)} \\times ${n(B1)}`);
  const W1 = (gc * e.h1 + e.gammaRelleno * Math.max(0, e.Df - e.h1)) * L1 * B1;
  const q1 = (R1 + W1) / (L1 * B1);
  t.valor(
    'Presión de servicio en la zapata exterior',
    q1 * 1e3,
    'kPa',
    'q_1 = \\frac{R_1 + W_1}{L_1 B_1}',
    `\\frac{${n(R1 / 1e3)} + ${n(W1 / 1e3)}}{${n(L1 / 1e3, 2)}\\cdot${n(B1 / 1e3, 2)}}`,
    'NSR-10 C.15.2.2',
  );
  t.verificar(
    'Zapata exterior: presión de servicio ≤ admisible',
    q1 * 1e3,
    '<=',
    e.qadm * 1e3,
    'kPa',
    'NSR-10 C.15.2.2',
  );
  let B2 = e.B2;
  if (e.dimensionar) {
    const qn2 = qn(e.h2);
    if (qn2 <= 0) throw new Error('El peso de la zapata interior y del relleno supera la presión admisible.');
    B2 = redondear50(Math.max(Math.sqrt(P2s / qn2), c2.cx + 2 * e.h2));
    t.valor(
      'Lado de la zapata interior (sin descontar ΔP)',
      B2,
      'mm',
      'B_2 = \\sqrt{P_2/q_n}',
      `\\sqrt{${n(P2s / 1e3)}/${n(qn2 * 1e3)}}`,
    );
  }
  t.nota(
    'La zapata interior se dimensiona y diseña para la carga completa de la columna 2, sin restar la fuerza ΔP que le transmite la viga de enlace (conservador).',
  );
  const libre = s - (L1 - c1.cx / 2) - B2 / 2;
  if (libre <= 0)
    throw new Error('Las zapatas se traslapan: aumente la separación o use una zapata combinada.');

  // Viga de enlace con cargas mayoradas
  t.seccion('Viga de enlace: análisis con cargas mayoradas', 'NSR-10 C.9.2.1');
  const combos = [
    { nombre: '1.4D', P1: 1.4 * c1.D },
    { nombre: '1.2D + 1.6L', P1: 1.2 * c1.D + 1.6 * c1.L },
  ];
  const xs: number[] = [];
  const xa = -c1.cx / 2;
  const xb = L1 - c1.cx / 2;
  for (let k = 0; k <= 200; k++) xs.push(xa + ((s - xa) * k) / 200);
  xs.push(c1.cx / 2, xb, c1.cx / 2 + (e.hv - 60));
  xs.sort((a, b) => a - b);
  let R1u = 0;
  let deltaPu = 0;
  const estaciones: EstacionConectada[][] = combos.map((cb) => {
    const Ru = R(cb.P1, L1);
    const w = Ru / L1;
    const q = cb.P1 / c1.cx;
    if (Ru > R1u) {
      R1u = Ru;
      deltaPu = Ru - cb.P1;
    }
    return xs.map((x) => {
      const u = Math.min(x, xb) - xa; // longitud de zapata a la izquierda de x
      let V = w * u;
      let M = w * u * (x - (xa + u / 2));
      const v = Math.min(x, c1.cx / 2) - xa;
      V -= q * v;
      M -= q * v * (x - (xa + v / 2));
      return { x, V, M };
    });
  });
  t.valor(
    'Reacción mayorada de la zapata exterior (combinación que gobierna)',
    R1u / 1e3,
    'kN',
    'R_{1u} = \\frac{P_{1u}\\,s}{s - e}',
    undefined,
  );
  t.valor(
    'Fuerza que la viga transmite a la columna interior',
    deltaPu / 1e3,
    'kN',
    '\\Delta P_u = R_{1u} - P_{1u}',
    undefined,
  );
  const todas = estaciones.flat();
  const peor = todas.reduce((a, b) => (b.M < a.M ? b : a), todas[0]);
  const MuViga = Math.max(0, -peor.M);
  t.valor(
    'Momento negativo máximo (tracción arriba), donde V = 0',
    MuViga / 1e6,
    'kN·m',
    'M_u = \\max\\left(P_{1u}\\,x - \\int q_u\\,(x - \\xi)\\,d\\xi\\right)',
    `x = ${n(peor.x, 0)}\\ \\text{mm desde el eje de la columna 1}`,
  );
  t.nota(
    'Se desprecia el peso propio de la viga de enlace; se supone que no se apoya en el suelo entre zapatas.',
  );

  // Diseño de la viga de enlace
  t.seccion('Viga de enlace: flexión', 'NSR-10 C.10');
  const dbV = barra(e.barraViga).db;
  const dbE = barra(e.estribo).db;
  const recV = RECUBRIMIENTO.expuestoNo6aNo18;
  const dV = e.hv - recV - dbE - dbV / 2;
  const dz = disenarFlexion(t, {
    Mu: Math.max(MuViga, 1),
    g: { b: e.bv, h: e.hv },
    d: dV,
    dp: recV + dbE + dbV / 2,
    fc: e.fc,
    fy: e.fy,
    positivo: false,
  });
  const Ab = barra(e.barraViga).area;
  const nSup = Math.max(2, Math.ceil(dz.As / Ab - 1e-9));
  const AsInfMin = asMinimo(e.fc, e.fy, e.bv, dV);
  const nInf = Math.max(2, Math.ceil(AsInfMin / Ab - 1e-9));
  t.valor(`Refuerzo superior: ${nSup} ${barra(e.barraViga).id}`, nSup * Ab, 'mm²', 'n A_b', undefined);
  t.valor(
    `Refuerzo inferior mínimo: ${nInf} ${barra(e.barraViga).id}`,
    nInf * Ab,
    'mm²',
    "A_{s,min} = \\max\\left(\\frac{0.25\\sqrt{f'_c}}{f_y},\\ \\frac{1.4}{f_y}\\right) b_w d",
    undefined,
    'NSR-10 C.10.5.1',
  );
  const sepLibre = (e.bv - 2 * (recV + dbE) - nSup * dbV) / (nSup - 1);
  t.verificar(
    'Separación libre del refuerzo superior (una capa)',
    sepLibre,
    '>=',
    Math.max(SEPARACION_LIBRE_MIN, dbV),
    'mm',
    'NSR-10 C.7.6.1',
  );
  t.verificar('Sin refuerzo a compresión', dz.doble ? 1 : 0, '<=', 0, '', 'NSR-10 C.10.3.4');

  t.seccion('Viga de enlace: cortante', 'NSR-10 C.11');
  const xCrit = c1.cx / 2 + dV;
  const VuViga = Math.max(...todas.filter((p) => p.x >= xCrit - 1e-6).map((p) => Math.abs(p.V)));
  const Av = 2 * barra(e.estribo).area;
  const dc = disenarCortante(t, { Vu: VuViga, bw: e.bv, d: dV, fc: e.fc, fyt: e.fy, Av, h: e.hv });
  const ldV = longitudDesarrollo({
    numero: e.barraViga,
    fc: e.fc,
    fy: e.fy,
    superior: true,
    cb: Math.min(recV + dbE + dbV / 2, (sepLibre + dbV) / 2),
  });
  // Las barras superiores se extienden hasta la columna interior; hacia el lindero terminan en gancho.
  const ldhV = longitudGancho({ numero: e.barraViga, fc: e.fc, fy: e.fy });
  t.verificar(
    'Barras superiores: longitud desde el momento máximo hacia el lindero ≥ ℓdh (gancho a 90°)',
    peor.x - xa - 50,
    '>=',
    ldhV,
    'mm',
    'NSR-10 C.12.5',
  );
  t.verificar(
    'Barras superiores: longitud desde el momento máximo hasta la columna interior ≥ ℓd',
    s - peor.x,
    '>=',
    ldV,
    'mm',
    'NSR-10 C.12.2',
  );

  // Zapata exterior
  t.seccion('Zapata exterior: voladizos transversales', 'NSR-10 C.15.4');
  const dbZ = barra(e.barraZapata).db;
  const d1 = e.h1 - e.recubrimiento - dbZ / 2;
  const qu1 = R1u / (L1 * B1);
  const vol = (B1 - e.bv) / 2;
  const Mu1 = (qu1 * L1 * vol ** 2) / 2;
  t.valor(
    'Momento en la cara de la viga de enlace',
    Mu1 / 1e6,
    'kN·m',
    'M_u = q_u L_1 \\frac{(B_1 - b_v)^2}{8}',
    `${n(qu1 * 1e3)}\\ \\text{kPa}\\cdot${n(L1 / 1e3, 2)}\\cdot\\frac{(${n(B1 / 1e3, 2)} - ${n(e.bv / 1e3, 2)})^2}{8}`,
    'NSR-10 C.15.4.2',
  );
  const Vu1 = qu1 * L1 * Math.max(0, vol - d1);
  const phiVc1 = PHI.cortante * VC_COEF * raizFc(e.fc) * L1 * d1;
  t.valor(
    'Resistencia a cortante en una dirección',
    phiVc1 / 1e3,
    'kN',
    "\\phi V_c = 0.75\\cdot0.17\\sqrt{f'_c}\\,L_1 d",
    `0.75\\cdot0.17\\sqrt{${n(e.fc)}}\\cdot${n(L1)}\\cdot${n(d1, 0)}`,
    'NSR-10 C.11.2.1.1',
  );
  t.verificar(
    'Zapata exterior: Vu a d de la viga ≤ φVc',
    Vu1 / 1e3,
    '<=',
    phiVc1 / 1e3,
    'kN',
    'NSR-10 C.11.11.1.1',
  );
  const rhoT = cuantiaRetraccion(e.fy);
  const dz1 = disenarFlexion(t, {
    Mu: Math.max(Mu1, 1),
    g: { b: L1, h: e.h1 },
    d: d1,
    dp: e.recubrimiento,
    fc: e.fc,
    fy: e.fy,
    positivo: true,
    asMin: {
      valor: rhoT * L1 * e.h1,
      formula: 'A_{s,min} = \\rho_t\\,L_1\\,h_1',
      sustitucion: `${n(rhoT, 4)}\\cdot${n(L1)}\\cdot${n(e.h1)}`,
      numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
    },
  });
  const sMax1 = Math.min(SEPARACION_MAX_LOSA.factorH * e.h1, SEPARACION_MAX_LOSA.maximo);
  const AbZ = barra(e.barraZapata).area;
  const util1 = L1 - 2 * e.recubrimiento - dbZ;
  const nTrans = Math.max(2, Math.ceil(dz1.As / AbZ - 1e-9), Math.ceil(util1 / sMax1) + 1);
  t.valor(
    `Refuerzo transversal: ${nTrans} ${barra(e.barraZapata).id}`,
    nTrans * AbZ,
    'mm²',
    'n A_b',
    `s = ${n(util1 / (nTrans - 1), 0)}\\ \\text{mm}`,
  );
  const nLong = Math.max(
    2,
    Math.ceil((rhoT * B1 * e.h1) / AbZ - 1e-9),
    Math.ceil((B1 - 2 * e.recubrimiento) / sMax1) + 1,
  );
  t.valor(
    `Refuerzo paralelo a la viga (retracción): ${nLong} ${barra(e.barraZapata).id}`,
    nLong * AbZ,
    'mm²',
    'A_s = \\rho_t B_1 h_1',
    `${n(rhoT, 4)}\\cdot${n(B1)}\\cdot${n(e.h1)}`,
    'NSR-10 C.7.12.2.1',
  );
  const ld1 = longitudDesarrollo({
    numero: e.barraZapata,
    fc: e.fc,
    fy: e.fy,
    superior: false,
    cb: Math.min(e.recubrimiento + dbZ / 2, util1 / (nTrans - 1) / 2),
  });
  const ldh1 = longitudGancho({ numero: e.barraZapata, fc: e.fc, fy: e.fy });
  const disp1 = vol - e.recubrimiento;
  const gancho1 = ld1 > disp1;
  t.verificar(
    `Zapata exterior: anclaje desde la cara de la viga ≥ ${gancho1 ? 'ℓdh (gancho a 90°)' : 'ℓd'}`,
    disp1,
    '>=',
    gancho1 ? ldh1 : ld1,
    'mm',
    'NSR-10 C.15.6',
  );
  t.nota(
    'La columna de lindero se apoya en la viga de enlace, que reparte la carga a lo largo de L1: el punzonamiento de la zapata exterior no gobierna.',
  );

  // Zapata interior con el módulo 1.4
  t.seccion('Zapata interior (diseño como zapata aislada, módulo 1.4)', 'NSR-10 C.15');
  const r2 = calcularZapata({
    fc: e.fc,
    fy: e.fy,
    fcColumna: e.fc,
    B: B2,
    L: B2,
    h: e.h2,
    cx: c2.cx,
    cy: c2.cy,
    recubrimiento: e.recubrimiento,
    barraX: e.barraZapata,
    barraY: e.barraZapata,
    D: { P: c2.D, Mx: 0, My: 0 },
    Lv: { P: c2.L, Mx: 0, My: 0 },
    adicionales: [],
    qadm: e.qadm,
    Df: e.Df,
    gammaRelleno: e.gammaRelleno,
    incluirPesoPropio: true,
  });
  for (const p of r2.pasos)
    t.pasos.push(p.nivel === 0 ? { ...p, descripcion: `Zapata interior — ${p.descripcion}` } : p);
  for (const v of r2.verificaciones)
    t.verificaciones.push({ ...v, descripcion: `Zapata interior: ${v.descripcion}` });
  for (const a of r2.advertencias) t.advertir(`Zapata interior: ${a}`);

  // Cantidades
  const largoViga = s + c1.cx / 2 + B2 / 2 - 2 * recV;
  const perimEst = 2 * (e.bv - 2 * recV) + 2 * (e.hv - 2 * recV) + 2 * GANCHOS.g90.extension * dbE;
  const nEst = Math.ceil(libre / dc.s) + 1;
  const despiece: ItemAcero[] = [
    {
      numero: e.barraViga,
      cantidad: nSup,
      longitud: largoViga + GANCHOS.g90.extension * dbV,
      descripcion: 'Viga de enlace: superior',
    },
    { numero: e.barraViga, cantidad: nInf, longitud: largoViga, descripcion: 'Viga de enlace: inferior' },
    {
      numero: e.estribo,
      cantidad: nEst,
      longitud: perimEst,
      descripcion: `Viga de enlace: estribos c/${dc.s} mm`,
    },
    {
      numero: e.barraZapata,
      cantidad: nTrans,
      longitud: B1 - 2 * e.recubrimiento + (gancho1 ? 2 * GANCHOS.g90.extension * dbZ : 0),
      descripcion: 'Zapata exterior: transversal',
    },
    {
      numero: e.barraZapata,
      cantidad: nLong,
      longitud: L1 - 2 * e.recubrimiento,
      descripcion: 'Zapata exterior: paralela a la viga',
    },
    ...r2.valores.despiece.map((d) => ({ ...d, descripcion: `Zapata interior: ${d.descripcion}` })),
  ];
  const concreto = L1 * B1 * e.h1 + B2 * B2 * e.h2 + e.bv * e.hv * libre;
  const formaleta = 2 * (L1 + B1) * e.h1 + 4 * B2 * e.h2 + 2 * e.hv * libre;
  const cant = cantidades(despiece, concreto, formaleta);
  t.nota(
    'Viga de enlace: concreto y formaleta del tramo libre entre zapatas. No incluye pasadores ni desperdicios.',
  );

  return t.resultado({
    L1,
    B1,
    B2,
    e: ex,
    R1,
    q1,
    combinaciones: combos.map((c) => c.nombre),
    estaciones,
    R1u,
    deltaPu,
    MuViga,
    xMuViga: peor.x,
    VuViga,
    AsSupViga: dz.As,
    nSupViga: nSup,
    nInfViga: nInf,
    sEstribos: dc.s,
    zapata1: { Mu: Mu1, Vu: Vu1, phiVc: phiVc1, As: dz1.As, nTrans, nLong, d: d1 },
    zapata2: r2.valores,
    cantidades: cant,
    despiece,
  });
}
