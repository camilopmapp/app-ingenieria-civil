/**
 * Módulo 3.3 — Revisión y diseño de estribos de vigas de pórticos resistentes a momento DMO (C.21.3.4) y DES (C.21.5).
 * Entradas: sección, refuerzo longitudinal en las dos caras de los nudos y en el centro, cargas gravitacionales y
 * momentos de diseño del análisis. Se revisan los requisitos geométricos y de cuantía, la relación de resistencias
 * a flexión, la resistencia a flexión (C.10) y se diseñan los estribos por capacidad: Mn (DMO, C.21.3.3.1) o
 * Mpr (DES, C.21.5.4). Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import { GANCHOS, PHI, SEPARACION_LIBRE_MIN, VC_COEF, VS_MAX_COEF } from '../../norma/nsr10/concreto';
import {
  COMBINACION_SISMO,
  PHI_CORTANTE_SISMO_REDUCIDO,
  VIGA_DES,
  VIGA_DMO,
} from '../../norma/nsr10/vigasSismicas';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { disenarCortante, raizFc } from '../cortante';
import { asMinimo, revisarFlexion } from '../flexion';
import { ejeNeutroPara, rectangulo } from '../seccion';

export type Capacidad = 'DMO' | 'DES';

export interface GrupoBarras {
  n: number;
  barra: number;
}

export interface SeccionViga {
  sup: GrupoBarras;
  inf: GrupoBarras;
}

export interface EntradaVigaSismica {
  capacidad: Capacidad;
  b: number;
  h: number;
  /** Recubrimiento libre hasta el estribo (mm). */
  recubrimiento: number;
  fc: number;
  fy: number;
  fyt: number;
  /** Luz libre entre caras de columnas (mm). */
  ln: number;
  /** Columna de apoyo: c1 paralela a la viga y c2 perpendicular (mm). */
  c1: number;
  c2: number;
  /** Fuerza axial mayorada de compresión en la viga (N). */
  Pu: number;
  izquierda: SeccionViga;
  centro: SeccionViga;
  derecha: SeccionViga;
  estribo: number;
  ramas: number;
  /** Cargas gravitacionales de servicio por metro (N/mm). */
  wD: number;
  wL: number;
  /** Usar 0.5L en la combinación con sismo (B.2.4.2.1). */
  reducirL: boolean;
  /** Momentos de diseño del análisis (magnitudes, N·mm): negativo y positivo en cada cara, positivo en el centro. */
  MuIzqNeg: number;
  MuIzqPos: number;
  MuCentro: number;
  MuDerNeg: number;
  MuDerPos: number;
  /** DMO: cortante por sismo E del análisis en el extremo (N); 0 si no se dispone. */
  VE: number;
}

export const vigaSismicaPorDefecto: EntradaVigaSismica = {
  capacidad: 'DES',
  b: 300,
  h: 500,
  recubrimiento: 40,
  fc: 28,
  fy: 420,
  fyt: 420,
  ln: 5500,
  c1: 500,
  c2: 500,
  Pu: 0,
  izquierda: { sup: { n: 4, barra: 6 }, inf: { n: 3, barra: 5 } },
  centro: { sup: { n: 2, barra: 6 }, inf: { n: 3, barra: 5 } },
  derecha: { sup: { n: 4, barra: 6 }, inf: { n: 3, barra: 5 } },
  estribo: 3,
  ramas: 2,
  wD: 20,
  wL: 8,
  reducirL: false,
  MuIzqNeg: 170e6,
  MuIzqPos: 90e6,
  MuCentro: 80e6,
  MuDerNeg: 170e6,
  MuDerPos: 90e6,
  VE: 0,
};

export interface CapacidadSeccion {
  nombre: string;
  /** Resistencias nominales a momento negativo (arriba en tracción) y positivo (N·mm). */
  MnNeg: number;
  MnPos: number;
  /** Resistencias probables con 1.25fy y φ = 1 (N·mm). */
  MprNeg: number;
  MprPos: number;
  rhoSup: number;
  rhoInf: number;
}

export interface ValoresVigaSismica {
  d: number;
  wu: number;
  secciones: CapacidadSeccion[];
  /** Cortante de diseño y su parte sísmica (N). */
  Ve: number;
  Vsismo: number;
  phiCortante: number;
  vc0: boolean;
  zona: number;
  sConf: number;
  sCentro: number;
  nEstribos: number;
  longitudEstribo: number;
  cantidades: CantidadesObra;
}

/** Momento resistente con refuerzo de tracción a profundidad d y de compresión a d' (rectangular). */
function momentoSeccion(
  b: number,
  h: number,
  AsT: number,
  AsC: number,
  d: number,
  dp: number,
  fc: number,
  fy: number,
) {
  const capas =
    AsC > 0
      ? [
          { y: d, As: AsT },
          { y: dp, As: AsC },
        ]
      : [{ y: d, As: AsT }];
  return Math.abs(ejeNeutroPara(rectangulo(b, h), capas, fc, fy).M);
}

export function calcularVigaSismica(e: EntradaVigaSismica): Resultado<ValoresVigaSismica> {
  const v = new Validador();
  v.rango(e.b, 'Ancho b', 150, 1500, 'mm').rango(e.h, 'Altura h', 200, 2000, 'mm');
  v.rango(e.recubrimiento, 'Recubrimiento', 20, 100, 'mm');
  v.rango(e.fc, "f'c", 17, 80, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa').rango(e.fyt, 'fyt', 240, 550, 'MPa');
  v.rango(e.ln, 'Luz libre', 1000, 20000, 'mm');
  v.rango(e.c1, 'Columna c1', 150, 3000, 'mm').rango(e.c2, 'Columna c2', 150, 3000, 'mm');
  v.rango(e.wD, 'Carga muerta', 0, 1000, 'N/mm').rango(e.wL, 'Carga viva', 0, 1000, 'N/mm');
  v.rango(e.Pu, 'Fuerza axial', 0, 1e8, 'N').rango(e.VE, 'Cortante por sismo', 0, 1e8, 'N');
  for (const [nom, s] of [
    ['izquierda', e.izquierda],
    ['centro', e.centro],
    ['derecha', e.derecha],
  ] as const) {
    v.condicion(
      s.sup.n >= 0 && s.inf.n >= 0 && Number.isInteger(s.sup.n) && Number.isInteger(s.inf.n),
      `Número de barras inválido en la sección ${nom}.`,
    );
    v.condicion(s.sup.n > 0 && s.inf.n > 0, `La sección ${nom} debe tener barras arriba y abajo.`);
  }
  v.condicion(e.ramas >= 2 && Number.isInteger(e.ramas), 'El estribo debe tener al menos 2 ramas.');
  v.lanzar();

  const t = new Traza();
  const des = e.capacidad === 'DES';
  const N = des ? VIGA_DES : VIGA_DMO;
  const dbe = barra(e.estribo).db;
  const todas = [e.izquierda, e.centro, e.derecha];
  const dbMax = Math.max(...todas.flatMap((s) => [barra(s.sup.barra).db, barra(s.inf.barra).db]));
  const dbMinLong = Math.min(...todas.flatMap((s) => [barra(s.sup.barra).db, barra(s.inf.barra).db]));
  const d = e.h - e.recubrimiento - dbe - dbMax / 2;
  const dp = e.recubrimiento + dbe + dbMax / 2;
  const Ag = e.b * e.h;

  // Geometría
  t.seccion(`Requisitos geométricos (${e.capacidad})`, N.numeral);
  t.valor(
    'Altura efectiva d (una capa)',
    d,
    'mm',
    'd = h - r - d_{be} - d_b/2',
    `${n(e.h)} - ${n(e.recubrimiento)} - ${n(dbe)} - ${n(dbMax / 2)}`,
  );
  if (des) {
    t.verificar(
      "Pu ≤ Ag f'c/10",
      e.Pu / 1e3,
      '<=',
      (Ag * e.fc) / VIGA_DES.axialMaxDiv / 1e3,
      'kN',
      'NSR-10 C.21.5.1.1',
    );
    t.verificar('Luz libre ℓn ≥ 4d', e.ln, '>=', VIGA_DES.lnMinFactorD * d, 'mm', 'NSR-10 C.21.5.1.2');
    t.verificar(
      'Ancho bw ≥ max(0.3h, 250 mm)',
      e.b,
      '>=',
      Math.max(VIGA_DES.bwMinFactorH * e.h, VIGA_DES.bwMin),
      'mm',
      'NSR-10 C.21.5.1.3 (Decreto 340 de 2012)',
    );
    t.verificar(
      'Ancho bw ≤ c2 + 2·min(c2, 0.75c1)',
      e.b,
      '<=',
      e.c2 + 2 * Math.min(e.c2, VIGA_DES.bwMaxFactorC1 * e.c1),
      'mm',
      'NSR-10 C.21.5.1.4',
    );
  } else {
    t.verificar('Ancho bw ≥ 200 mm', e.b, '>=', VIGA_DMO.bwMin, 'mm', 'NSR-10 C.21.3.4.1');
    t.nota(
      'La excentricidad respecto a la columna no debe superar el 25 % del ancho del apoyo (C.21.3.4.2).',
      'NSR-10 C.21.3.4.2',
    );
  }

  // Refuerzo longitudinal
  t.seccion('Refuerzo longitudinal', des ? 'NSR-10 C.21.5.2' : 'NSR-10 C.21.3.4.3');
  const AsMin = asMinimo(e.fc, e.fy, e.b, d);
  t.valor(
    'Refuerzo mínimo',
    AsMin,
    'mm²',
    "A_{s,min} = \\max\\left(\\frac{0.25\\sqrt{f'_c}}{f_y},\\ \\frac{1.4}{f_y}\\right)b_w d",
    undefined,
    'NSR-10 C.10.5.1, ec. (C.10-3)',
  );
  const nombres = ['Cara izquierda', 'Centro', 'Cara derecha'];
  const ancho = (g: GrupoBarras) => {
    const db = barra(g.barra).db;
    return 2 * (e.recubrimiento + dbe) + g.n * db + (g.n - 1) * Math.max(SEPARACION_LIBRE_MIN, db);
  };
  const secciones: CapacidadSeccion[] = todas.map((s, k) => {
    const AsSup = s.sup.n * barra(s.sup.barra).area;
    const AsInf = s.inf.n * barra(s.inf.barra).area;
    const nom = nombres[k];
    for (const [g, As, lado] of [
      [s.sup, AsSup, 'superior'],
      [s.inf, AsInf, 'inferior'],
    ] as const) {
      t.verificar(`${nom}, ${lado}: As ≥ As,mín`, As, '>=', AsMin, 'mm²', 'NSR-10 C.10.5.1');
      t.verificar(
        `${nom}, ${lado}: ρ ≤ 0.025`,
        As / (e.b * d),
        '<=',
        N.rhoMax,
        '',
        des ? 'NSR-10 C.21.5.2.1' : 'NSR-10 C.21.3.4.3',
      );
      t.verificar(
        `${nom}, ${lado}: las barras caben en una capa`,
        ancho(g),
        '<=',
        e.b,
        'mm',
        'NSR-10 C.7.6.1',
      );
    }
    const MnNeg = momentoSeccion(e.b, e.h, AsSup, AsInf, d, dp, e.fc, e.fy);
    const MnPos = momentoSeccion(e.b, e.h, AsInf, AsSup, d, dp, e.fc, e.fy);
    const fyPr = VIGA_DES.factorFyProbable * e.fy;
    const MprNeg = momentoSeccion(e.b, e.h, AsSup, AsInf, d, dp, e.fc, fyPr);
    const MprPos = momentoSeccion(e.b, e.h, AsInf, AsSup, d, dp, e.fc, fyPr);
    t.valor(
      `${nom}: Mn⁻ / Mn⁺`,
      MnNeg / 1e6,
      'kN·m',
      'M_n^-,\\ M_n^+',
      `${n(MnNeg / 1e6)},\\ ${n(MnPos / 1e6)}`,
      'NSR-10 C.10.2',
    );
    if (des)
      t.valor(
        `${nom}: Mpr⁻ / Mpr⁺ (1.25fy, φ = 1)`,
        MprNeg / 1e6,
        'kN·m',
        'M_{pr}^-,\\ M_{pr}^+',
        `${n(MprNeg / 1e6)},\\ ${n(MprPos / 1e6)}`,
        'NSR-10 C.2 (definición de Mpr)',
      );
    return {
      nombre: nom,
      MnNeg,
      MnPos,
      MprNeg,
      MprPos,
      rhoSup: AsSup / (e.b * d),
      rhoInf: AsInf / (e.b * d),
    };
  });
  t.verificar(
    `Barras continuas arriba (sección central) ≥ ${N.barrasContinuasMin}`,
    e.centro.sup.n,
    '>=',
    N.barrasContinuasMin,
    '',
    des ? 'NSR-10 C.21.5.2.1' : 'NSR-10 C.21.3.4.3',
  );
  t.verificar(
    `Barras continuas abajo (sección central) ≥ ${N.barrasContinuasMin}`,
    e.centro.inf.n,
    '>=',
    N.barrasContinuasMin,
    '',
    des ? 'NSR-10 C.21.5.2.1' : 'NSR-10 C.21.3.4.3',
  );
  if (!des)
    t.verificar(
      'Barras continuas n.º 4 o mayores (número de la barra menor)',
      Math.min(e.centro.sup.barra, e.centro.inf.barra),
      '>=',
      VIGA_DMO.barraContinuaMin,
      '',
      'NSR-10 C.21.3.4.3',
    );

  // Relación de resistencias
  t.seccion('Relación de resistencias a flexión', des ? 'NSR-10 C.21.5.2.2' : 'NSR-10 C.21.3.4.4');
  const relCara = N.relacionPositivoCara;
  for (const k of [0, 2]) {
    const s = secciones[k];
    t.verificar(
      `${s.nombre}: Mn⁺ ≥ ${des ? '1/2' : '1/3'} Mn⁻`,
      s.MnPos / 1e6,
      '>=',
      (relCara * s.MnNeg) / 1e6,
      'kN·m',
      des ? 'NSR-10 C.21.5.2.2 (Decreto 092 de 2011)' : 'NSR-10 C.21.3.4.4',
    );
  }
  const MmaxCara = Math.max(secciones[0].MnNeg, secciones[0].MnPos, secciones[2].MnNeg, secciones[2].MnPos);
  const MminTodas = Math.min(...secciones.flatMap((s) => [s.MnNeg, s.MnPos]));
  t.verificar(
    `Resistencia mínima en cualquier sección ≥ ${des ? '1/4' : '1/5'} de la máxima en las caras`,
    MminTodas / 1e6,
    '>=',
    (N.relacionCualquierSeccion * MmaxCara) / 1e6,
    'kN·m',
    des ? 'NSR-10 C.21.5.2.2 (Decreto 092 de 2011)' : 'NSR-10 C.21.3.4.4',
  );

  // Resistencia a flexión con los momentos del análisis
  t.seccion('Resistencia a flexión', 'NSR-10 C.9.1 y C.10');
  const g = { b: e.b, h: e.h };
  const AsDe = (gr: GrupoBarras) => gr.n * barra(gr.barra).area;
  const revisar = (Mu: number, sec: SeccionViga, positivo: boolean, etiqueta: string) =>
    Mu > 0 &&
    revisarFlexion(t, {
      g,
      capas: [
        { y: d, As: AsDe(positivo ? sec.inf : sec.sup) },
        { y: dp, As: AsDe(positivo ? sec.sup : sec.inf) },
      ],
      fc: e.fc,
      fy: e.fy,
      positivo,
      Mu,
      etiqueta,
    });
  revisar(e.MuIzqNeg, e.izquierda, false, 'Cara izquierda (−)');
  revisar(e.MuIzqPos, e.izquierda, true, 'Cara izquierda (+)');
  revisar(e.MuCentro, e.centro, true, 'Centro (+)');
  revisar(e.MuDerNeg, e.derecha, false, 'Cara derecha (−)');
  revisar(e.MuDerPos, e.derecha, true, 'Cara derecha (+)');

  // Cortante por capacidad
  t.seccion(
    'Cortante de diseño por capacidad',
    des ? 'NSR-10 C.21.5.4' : 'NSR-10 C.21.3.3.1 (Decreto 092 de 2011)',
  );
  const fL = e.reducirL ? COMBINACION_SISMO.Lreducido : COMBINACION_SISMO.L;
  const wu = t.valor(
    'Carga gravitacional mayorada (combinación con sismo)',
    COMBINACION_SISMO.D * e.wD + fL * e.wL,
    'kN/m',
    `w_u = 1.2\\,w_D + ${n(fL, 1)}\\,w_L`,
    `1.2\\cdot${n(e.wD)} + ${n(fL, 1)}\\cdot${n(e.wL)}`,
    COMBINACION_SISMO.numeral,
  );
  const Vg = (wu * e.ln) / 2;
  t.valor('Cortante gravitacional en la cara', Vg / 1e3, 'kN', 'V_g = w_u\\,\\ell_n/2');
  const [iz, , de] = secciones;
  const Mi = des ? [iz.MprNeg, iz.MprPos] : [iz.MnNeg, iz.MnPos];
  const Md = des ? [de.MprNeg, de.MprPos] : [de.MnNeg, de.MnPos];
  // Sentido 1: negativo a la izquierda y positivo a la derecha; sentido 2: al contrario.
  const s1 = (Mi[0] + Md[1]) / e.ln;
  const s2 = (Mi[1] + Md[0]) / e.ln;
  const Vcap =
    t.valor(
      des
        ? 'Cortante por Mpr en los extremos (sentido más desfavorable)'
        : 'Cortante por Mn en los extremos (sentido más desfavorable)',
      Math.max(s1, s2) / 1e3,
      'kN',
      des ? 'V_{pr} = \\dfrac{M_{pr,i} + M_{pr,j}}{\\ell_n}' : 'V_{n} = \\dfrac{M_{n,i} + M_{n,j}}{\\ell_n}',
      `\\max\\left(\\dfrac{${n(Mi[0] / 1e6)} + ${n(Md[1] / 1e6)}}{${n(e.ln / 1000, 3)}},\\ \\dfrac{${n(Mi[1] / 1e6)} + ${n(Md[0] / 1e6)}}{${n(e.ln / 1000, 3)}}\\right)`,
    ) * 1e3;
  let Ve = Vcap + Vg;
  let Vsismo = Vcap;
  let phi = PHI.cortante;
  if (!des && e.VE > 0) {
    const Vb = Vg + VIGA_DMO.factorE * e.VE;
    t.valor(
      'Opción (b): cortante con E duplicado',
      Vb / 1e3,
      'kN',
      'V_u = V_g + 2V_E',
      `${n(Vg / 1e3)} + 2\\cdot${n(e.VE / 1e3)}`,
      'NSR-10 C.21.3.3.1(b)',
    );
    if (Vb < Ve) {
      Ve = Vb;
      Vsismo = VIGA_DMO.factorE * e.VE;
      phi = PHI_CORTANTE_SISMO_REDUCIDO;
      t.nota(
        'Gobierna la opción (b): la resistencia a cortante queda por debajo de la asociada a Mn, por lo que φ = 0.60.',
        'NSR-10 C.9.3.4(a)',
      );
    }
  } else if (!des)
    t.nota('Sin cortante sísmico del análisis se usa la opción (a), asociada a Mn.', 'NSR-10 C.21.3.3.1');
  t.valor(
    'Cortante de diseño en la cara',
    Ve / 1e3,
    'kN',
    'V_e = V_{cap} + V_g',
    undefined,
    des ? 'NSR-10 C.21.5.4.1' : 'NSR-10 C.21.3.3.1',
  );

  // Estribos en la zona confinada
  t.seccion('Estribos de confinamiento', des ? 'NSR-10 C.21.5.3' : 'NSR-10 C.21.3.4.6');
  const rfc = raizFc(e.fc);
  const Av = e.ramas * barra(e.estribo).area;
  const fyt = Math.min(e.fyt, 420);
  const vc0 = des && Vsismo >= VIGA_DES.fraccionSismicaVc0 * Ve && e.Pu < (Ag * e.fc) / VIGA_DES.axialVc0Div;
  const Vc = vc0 ? 0 : VC_COEF * rfc * e.b * d;
  if (des)
    t.valor(
      vc0
        ? "Vc = 0: el cortante sísmico es al menos la mitad del total y Pu < Ag f'c/20"
        : 'Resistencia del concreto Vc',
      Vc / 1e3,
      'kN',
      vc0 ? 'V_c = 0' : "V_c = 0.17\\sqrt{f'_c}\\,b_w d",
      undefined,
      'NSR-10 C.21.5.4.2',
    );
  else
    t.valor(
      'Resistencia del concreto Vc',
      Vc / 1e3,
      'kN',
      "V_c = 0.17\\sqrt{f'_c}\\,b_w d",
      undefined,
      'NSR-10 C.11.2.1.1',
    );
  const Vs = Math.max(0, Ve / phi - Vc);
  t.valor(
    'Cortante a resistir con estribos',
    Vs / 1e3,
    'kN',
    'V_s = V_e/\\phi - V_c',
    `${n(Ve / 1e3)}/${n(phi, 2)} - ${n(Vc / 1e3)}`,
    'NSR-10 C.11.1.1',
  );
  t.verificar(
    "Vs ≤ 0.66√f'c bw d",
    Vs / 1e3,
    '<=',
    (VS_MAX_COEF * rfc * e.b * d) / 1e3,
    'kN',
    'NSR-10 C.11.4.7.9',
  );
  const sReq = Vs > 0 ? (Av * fyt * d) / Vs : Infinity;
  const sc = N.sConf;
  const limites = des
    ? [d / sc.divD, VIGA_DES.sConf.factorDbLong * dbMinLong, sc.max]
    : [d / sc.divD, VIGA_DMO.sConf.factorDbLong * dbMinLong, VIGA_DMO.sConf.factorDbEstribo * dbe, sc.max];
  const sMaxConf = t.valor(
    'Separación máxima en la zona confinada',
    Math.min(...limites),
    'mm',
    des ? 's \\le \\min(d/4,\\ 6d_b,\\ 150)' : 's \\le \\min(d/4,\\ 8d_b,\\ 24d_{be},\\ 300)',
    limites.map((x) => n(x, 0)).join(',\\ '),
    des ? 'NSR-10 C.21.5.3.2 (Decreto 092 de 2011)' : 'NSR-10 C.21.3.4.6',
  );
  if (Number.isFinite(sReq))
    t.valor(
      'Separación requerida por cortante',
      sReq,
      'mm',
      's = \\dfrac{A_v f_{yt} d}{V_s}',
      `\\dfrac{${n(Av)}\\cdot${n(fyt)}\\cdot${n(d)}}{${n(Vs, 0)}}`,
      'NSR-10 C.11.4.7.2',
    );
  const sConf = Math.max(25, Math.floor(Math.min(sReq, sMaxConf) / 25) * 25);
  t.valor('Separación de diseño en la zona confinada', sConf, 'mm', undefined, undefined, undefined);
  t.verificar(
    'φ(Vc + Vs) ≥ Ve en la zona confinada',
    (phi * (Vc + (Av * fyt * d) / sConf)) / 1e3,
    '>=',
    Ve / 1e3,
    'kN',
    'NSR-10 C.11.1.1',
  );
  if (!des)
    t.verificar('Estribo n.º 3 o mayor', e.estribo, '>=', VIGA_DMO.estriboMin, '', 'NSR-10 C.21.3.4.6');
  const zona = t.valor(
    'Longitud de la zona confinada en cada extremo',
    N.zonaFactorH * e.h,
    'mm',
    '\\ell_{conf} = 2h',
    undefined,
    des ? 'NSR-10 C.21.5.3.1' : 'NSR-10 C.21.3.4.6',
  );
  t.nota(
    `Primer estribo a no más de ${N.primerEstribo} mm de la cara de la columna.`,
    des ? 'NSR-10 C.21.5.3.2' : 'NSR-10 C.21.3.4.6',
  );
  if (des)
    t.nota(
      `Barras longitudinales del perímetro con soporte lateral (C.7.10.5.3); separación entre barras soportadas ≤ ${VIGA_DES.soporteLateralMax} mm. Traslapos fuera de 2h desde la cara, con estribos a ≤ min(d/4, 100 mm).`,
      'NSR-10 C.21.5.3.3 y C.21.5.2.3',
    );

  // Fuera de la zona confinada
  t.seccion('Estribos fuera de la zona confinada', des ? 'NSR-10 C.21.5.3.4' : 'NSR-10 C.21.3.4.8');
  const V2h = Math.max(Ve - wu * zona, 0);
  t.valor(
    'Cortante a 2h de la cara',
    V2h / 1e3,
    'kN',
    'V = V_e - w_u\\cdot2h',
    `${n(Ve / 1e3)} - ${n(wu)}\\cdot${n(zona / 1000, 3)}`,
  );
  const dc = disenarCortante(t, { Vu: V2h, bw: e.b, d, fc: e.fc, fyt: e.fyt, Av, phi });
  const sCentro = Math.min(dc.s, Math.floor(d / N.sFueraDivD / 25) * 25);
  t.valor(
    'Separación fuera de la zona confinada (≤ d/2, estribos con ganchos sísmicos)',
    sCentro,
    'mm',
    's \\le d/2',
    undefined,
    des ? 'NSR-10 C.21.5.3.4' : 'NSR-10 C.21.3.4.8',
  );

  // Cantidades
  const nZona = 1 + Math.ceil((zona - N.primerEstribo) / sConf);
  const largoCentro = Math.max(0, e.ln - 2 * zona);
  const nCentro = Math.max(0, Math.ceil(largoCentro / sCentro) - 1);
  const nEstribos = 2 * nZona + nCentro;
  const gancho = Math.max(GANCHOS.sismico.extension * dbe, GANCHOS.sismico.minimo);
  const longitudEstribo =
    2 * (e.b - 2 * e.recubrimiento - dbe) + 2 * (e.h - 2 * e.recubrimiento - dbe) + 2 * gancho;
  const items: ItemAcero[] = [
    { numero: e.estribo, descripcion: 'Estribos', cantidad: nEstribos, longitud: longitudEstribo },
    {
      numero: e.centro.sup.barra,
      descripcion: 'Superiores continuas',
      cantidad: e.centro.sup.n,
      longitud: e.ln + e.c1,
    },
    {
      numero: e.centro.inf.barra,
      descripcion: 'Inferiores continuas',
      cantidad: e.centro.inf.n,
      longitud: e.ln + e.c1,
    },
  ];
  for (const [s, lado] of [
    [e.izquierda, 'izquierda'],
    [e.derecha, 'derecha'],
  ] as const) {
    const extraSup = s.sup.n - (s.sup.barra === e.centro.sup.barra ? e.centro.sup.n : 0);
    if (extraSup > 0)
      items.push({
        numero: s.sup.barra,
        descripcion: `Superiores adicionales ${lado}`,
        cantidad: extraSup,
        longitud: e.ln / 3 + e.c1 / 2,
      });
    const extraInf = s.inf.n - (s.inf.barra === e.centro.inf.barra ? e.centro.inf.n : 0);
    if (extraInf > 0)
      items.push({
        numero: s.inf.barra,
        descripcion: `Inferiores adicionales ${lado}`,
        cantidad: extraInf,
        longitud: e.ln / 4 + e.c1 / 2,
      });
  }
  const cant = cantidades(items, e.b * e.h * e.ln, (e.b + 2 * e.h) * e.ln);
  t.nota(
    'Cantidades estimadas: continuas de eje a eje de columnas; adicionales con ℓn/3 (superiores) y ℓn/4 (inferiores) más media columna. El despiece definitivo sale de C.12 y C.21.7.5.',
  );

  return t.resultado({
    d,
    wu,
    secciones,
    Ve,
    Vsismo,
    phiCortante: phi,
    vc0,
    zona,
    sConf,
    sCentro,
    nEstribos,
    longitudEstribo,
    cantidades: cant,
  });
}
