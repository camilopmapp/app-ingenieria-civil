/**
 * Módulo 3.2 — Losa plana (sin vigas interiores, con o sin ábacos) por el método de diseño directo de la NSR-10
 * C.13.6. Se analiza un vano de la franja de diseño en una dirección (ℓ1) con ancho ℓ2:
 * momento estático (C.13-4), distribución longitudinal (C.13.6.3), franjas de columnas y centrales (C.13.6.4 y
 * C.13.6.6), refuerzo por franja (C.10, C.13.3), espesor mínimo (Tabla C.9.5(c)), cortante como viga (C.11.2) y
 * punzonamiento con transferencia de momento (C.11.11.2.1, C.11.11.7, C.13.5.3, C.13.6.3.6 y C.13.6.9.2).
 * Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import { PHI, PUNZONAMIENTO, VC_COEF, cuantiaRetraccion, gammaF } from '../../norma/nsr10/concreto';
import {
  ABACO,
  ANCHO_TRANSFERENCIA_FACTOR_H,
  DISTRIBUCION_MO,
  ESPESOR_MIN_LOSA_PLANA,
  FRANJA_COLUMNAS_LOSA_PLANA,
  LIMITES_DISENO_DIRECTO,
  MOMENTO_COLUMNA_BORDE,
  MOMENTO_COLUMNA_INTERIOR,
  MOMENTO_ESTATICO,
  TABLA_C95C,
  type CondicionBordeExterior,
} from '../../norma/nsr10/losasPlanas';
import {
  FRANJA_COLUMNA_FRACCION,
  SEPARACION_MAX_DOS_DIRECCIONES,
} from '../../norma/nsr10/losasDosDirecciones';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { separacionMaxFisuracion, verificarFisuracion } from '../fisuracion';
import { disenarFlexion, revisarFlexion } from '../flexion';

export interface EntradaLosaPlana {
  /** Luces centro a centro: ℓ1 en la dirección analizada y ℓ2 transversal (ancho de la franja de diseño), mm. */
  l1: number;
  l2: number;
  /** Dimensiones de la columna paralela a ℓ1 (c1) y a ℓ2 (c2), mm. */
  c1: number;
  c2: number;
  vano: 'interior' | 'extremo';
  /** Condición del borde exterior (solo vano extremo). */
  bordeExterior: CondicionBordeExterior;
  /** βt de la viga de borde (C.13-5), solo con viga de borde. */
  betaT: number;
  abaco: boolean;
  /** Dimensiones totales del ábaco en planta (paralela a ℓ1 y a ℓ2) y proyección bajo la losa, mm. */
  abacoA1: number;
  abacoA2: number;
  abacoH: number;
  h: number;
  recubrimiento: number;
  fc: number;
  fy: number;
  barra: number;
  /** La dirección analizada va en la capa exterior del refuerzo. */
  capaExterior: boolean;
  /** Cargas de servicio sobreimpuestas (N/mm²). */
  qD: number;
  qL: number;
  pesoPropio: boolean;
}

export const losaPlanaPorDefecto: EntradaLosaPlana = {
  l1: 6000,
  l2: 5500,
  c1: 400,
  c2: 400,
  vano: 'extremo',
  bordeExterior: 'sinVigaBorde',
  betaT: 0,
  abaco: false,
  abacoA1: 2000,
  abacoA2: 2000,
  abacoH: 60,
  h: 220,
  recubrimiento: 20,
  fc: 28,
  fy: 420,
  barra: 4,
  capaExterior: true,
  qD: 2.0e-3,
  qL: 2.0e-3,
  pesoPropio: true,
};

export type SeccionMomento = 'negativoExterior' | 'positivo' | 'negativoInterior';

export interface FranjaMomento {
  seccion: SeccionMomento;
  /** Momento total de la sección en el ancho ℓ2 (N·mm). */
  M: number;
  fraccionColumna: number;
  /** Momentos por metro (N·mm/m) y separación de barras (mm, 0 si no hay momento). */
  mColumna: number;
  mCentral: number;
  sColumna: number;
  sCentral: number;
}

export interface Punzonamiento {
  descripcion: string;
  ubicacion: 'interior' | 'borde';
  b1: number;
  b2: number;
  b0: number;
  d: number;
  Vu: number;
  Mu: number;
  gammaV: number;
  vu: number;
  phiVc: number;
}

export interface ValoresLosaPlana {
  ln: number;
  qu: number;
  Mo: number;
  coeficientes: { negativoInterior: number; positivo: number; negativoExterior: number };
  anchoColumna: number;
  anchoCentral: number;
  franjas: FranjaMomento[];
  hMin: number;
  dNeg: number;
  dPos: number;
  dPunz: number;
  cortanteViga: { Vu: number; phiVc: number };
  punzonamiento: Punzonamiento[];
  transferencia: {
    descripcion: string;
    Mu: number;
    gammaF: number;
    ancho: number;
    barrasAdicionales: number;
  }[];
  cantidades: CantidadesObra;
}

const NOMBRE_SECCION: Record<SeccionMomento, string> = {
  negativoExterior: 'negativo exterior',
  positivo: 'positivo',
  negativoInterior: 'negativo interior',
};

/** Interpolación lineal en una tabla x → y, limitada a los extremos. */
function interpolar(xs: number[], ys: number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  for (let k = 1; k < xs.length; k++)
    if (x <= xs[k]) return ys[k - 1] + ((ys[k] - ys[k - 1]) * (x - xs[k - 1])) / (xs[k] - xs[k - 1]);
  return ys[ys.length - 1];
}

/** Fracción del negativo exterior para la franja de columnas (C.13.6.4.2, αf1 = 0). */
export function fraccionNegativoExterior(betaT: number): number {
  const F = FRANJA_COLUMNAS_LOSA_PLANA.negativoExterior;
  return interpolar([0, F.betaTLimite], [F.betaT0, F.betaT25], betaT);
}

/** Momento polar Jc de la sección crítica interior (cuatro lados) respecto al eje paralelo a b2. */
export const jcInterior = (b1: number, b2: number, d: number): number =>
  (d * b1 ** 3) / 6 + (b1 * d ** 3) / 6 + (d * b2 * b1 ** 2) / 2;

/**
 * Sección crítica de borde (tres lados, b1 perpendicular al borde): distancia del centroide a la cara interior
 * cAB = b1²/(2b1 + b2) y momento polar Jc respecto al eje centroidal paralelo al borde.
 */
export function seccionBorde(b1: number, b2: number, d: number): { cAB: number; Jc: number } {
  const cAB = b1 ** 2 / (2 * b1 + b2);
  const Jc = 2 * ((b1 * d ** 3) / 12 + (d * b1 ** 3) / 12 + b1 * d * (b1 / 2 - cAB) ** 2) + b2 * d * cAB ** 2;
  return { cAB, Jc };
}

export function calcularLosaPlana(e: EntradaLosaPlana): Resultado<ValoresLosaPlana> {
  const v = new Validador();
  v.rango(e.l1, 'Luz ℓ1', 2000, 15000, 'mm').rango(e.l2, 'Luz ℓ2', 2000, 15000, 'mm');
  v.rango(e.c1, 'Columna c1', 150, 2000, 'mm').rango(e.c2, 'Columna c2', 150, 2000, 'mm');
  v.rango(e.h, 'Espesor h', 100, 600, 'mm').rango(e.recubrimiento, 'Recubrimiento', 15, 75, 'mm');
  v.rango(e.fc, "f'c", 17, 80, 'MPa');
  v.rango(e.fy, 'fy (rango de la Tabla C.9.5(c))', 280, 520, 'MPa');
  v.rango(e.qD, 'Carga muerta sobreimpuesta', 0, 0.05, 'N/mm²').rango(e.qL, 'Carga viva', 0, 0.05, 'N/mm²');
  v.rango(e.betaT, 'βt de la viga de borde', 0, 50, '');
  v.condicion(e.c1 < 0.5 * e.l1 && e.c2 < 0.5 * e.l2, 'Las columnas no pueden ocupar más de media luz.');
  if (e.abaco) {
    v.rango(e.abacoH, 'Proyección del ábaco', 1, 600, 'mm');
    v.condicion(
      e.abacoA1 > e.c1 && e.abacoA2 > e.c2 && e.abacoA1 < e.l1 && e.abacoA2 < e.l2,
      'El ábaco debe ser mayor que la columna y menor que el panel.',
    );
  }
  v.lanzar();

  const t = new Traza();
  const Ab = barra(e.barra).area;
  const db = barra(e.barra).db;
  const extremo = e.vano === 'extremo';
  const borde: CondicionBordeExterior = extremo ? e.bordeExterior : 'restringido';
  const columnaBorde = extremo && (borde === 'sinVigaBorde' || borde === 'conVigaBorde');

  // Limitaciones del método
  t.seccion('Limitaciones del método de diseño directo', 'NSR-10 C.13.6.1');
  const L = LIMITES_DISENO_DIRECTO;
  t.verificar(
    'Relación entre luces del panel (mayor/menor) ≤ 2',
    Math.max(e.l1, e.l2) / Math.min(e.l1, e.l2),
    '<=',
    L.relacionLucesMax,
    '',
    'NSR-10 C.13.6.1.2',
  );
  t.nota(
    `El método exige al menos ${L.vanosMin} vanos continuos en cada dirección, luces contiguas que no difieran en más de 1/3 de la mayor y columnas desalineadas hasta 10 % de la luz (C.13.6.1.1, C.13.6.1.3 y C.13.6.1.4); verifíquelo en la planta.`,
    'NSR-10 C.13.6.1',
  );

  // Cargas
  t.seccion('Cargas', 'NSR-10 C.9.2.1');
  const gamma = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const qPP = e.pesoPropio ? gamma * e.h : 0;
  if (e.pesoPropio)
    t.valor(
      'Peso propio de la losa',
      qPP * 1e3,
      'kN/m²',
      '\\gamma_c h',
      `${n(gamma * 1e6, 1)}\\cdot${n(e.h / 1000, 3)}`,
    );
  const qAb = e.abaco && e.pesoPropio ? (gamma * e.abacoA1 * e.abacoA2 * e.abacoH) / (e.l1 * e.l2) : 0;
  if (qAb > 0)
    t.valor(
      'Peso del ábaco repartido en el panel',
      qAb * 1e3,
      'kN/m²',
      '\\gamma_c\\,a_1 a_2 h_{ab}/(\\ell_1\\ell_2)',
    );
  const D = qPP + qAb + e.qD;
  t.verificar(
    'Carga viva de servicio ≤ 2 × carga muerta de servicio',
    e.qL * 1e3,
    '<=',
    L.relacionLDMax * D * 1e3,
    'kN/m²',
    'NSR-10 C.13.6.1.5',
  );
  const qDu = 1.2 * D;
  const qLu = 1.6 * e.qL;
  const qu =
    t.valor(
      'Carga total mayorada',
      Math.max(qDu + qLu, 1.4 * D) * 1e3,
      'kN/m²',
      'q_u = \\max(1.2D + 1.6L,\\ 1.4D)',
      `\\max(${n((qDu + qLu) * 1e3)},\\ ${n(1.4 * D * 1e3)})`,
      'NSR-10 C.9.2.1',
    ) / 1e3;

  // Espesor mínimo
  t.seccion('Espesor mínimo', TABLA_C95C.numeral);
  const lnLarga = Math.max(e.l1 - e.c1, e.l2 - e.c2);
  const tabla = e.abaco ? TABLA_C95C.conAbacos : TABLA_C95C.sinAbacos;
  const fila = !extremo
    ? tabla.interior
    : borde === 'conVigaBorde'
      ? tabla.exteriorConVigaBorde
      : tabla.exteriorSinVigaBorde;
  const divisor = interpolar(TABLA_C95C.fy, fila, e.fy);
  const hAbs = e.abaco ? ESPESOR_MIN_LOSA_PLANA.conAbacos : ESPESOR_MIN_LOSA_PLANA.sinAbacos;
  const hMin = t.valor(
    `Espesor mínimo (panel ${extremo ? 'exterior' : 'interior'}${e.abaco ? ', con ábacos' : ''})`,
    Math.max(lnLarga / divisor, hAbs),
    'mm',
    `h_{min} = \\max(\\ell_n/${n(divisor, 2)},\\ ${hAbs})`,
    `\\max(${n(lnLarga)}/${n(divisor, 2)},\\ ${hAbs})`,
    'NSR-10 Tabla C.9.5(c) y C.9.5.3.2',
  );
  t.verificar('Espesor h ≥ h mínimo', e.h, '>=', hMin, 'mm', 'NSR-10 C.9.5.3.2');
  if (extremo && borde === 'conVigaBorde')
    t.nota(
      `La columna "con viga de borde" de la Tabla C.9.5(c) exige αf ≥ ${TABLA_C95C.alfaVigaBordeMin} para la viga de borde.`,
      TABLA_C95C.numeral,
    );
  if (e.abaco) {
    t.verificar(
      'Ábaco: proyección bajo la losa ≥ h/4',
      e.abacoH,
      '>=',
      ABACO.proyeccionMinFraccionH * e.h,
      'mm',
      ABACO.numeral,
    );
    t.verificar(
      'Ábaco: extensión desde el eje en la dirección ℓ1 ≥ ℓ1/6',
      e.abacoA1 / 2,
      '>=',
      ABACO.extensionMinFraccionLuz * e.l1,
      'mm',
      ABACO.numeral,
    );
    t.verificar(
      'Ábaco: extensión desde el eje en la dirección ℓ2 ≥ ℓ2/6',
      e.abacoA2 / 2,
      '>=',
      ABACO.extensionMinFraccionLuz * e.l2,
      'mm',
      ABACO.numeral,
    );
  }

  // Momento estático total
  t.seccion('Momento estático total del vano', 'NSR-10 C.13.6.2');
  const ln = t.valor(
    'Luz libre ℓn (cara a cara, no menor que 0.65ℓ1)',
    Math.max(e.l1 - e.c1, MOMENTO_ESTATICO.lnMinFraccionL1 * e.l1),
    'mm',
    '\\ell_n = \\max(\\ell_1 - c_1,\\ 0.65\\ell_1)',
    `\\max(${n(e.l1)} - ${n(e.c1)},\\ 0.65\\cdot${n(e.l1)})`,
    'NSR-10 C.13.6.2.5',
  );
  const Mo =
    t.valor(
      'Momento estático mayorado Mo',
      (qu * e.l2 * ln ** 2) / MOMENTO_ESTATICO.divisor / 1e6,
      'kN·m',
      'M_o = \\dfrac{q_u\\,\\ell_2\\,\\ell_n^2}{8}',
      `\\dfrac{${n(qu * 1e3)}\\cdot${n(e.l2 / 1000, 3)}\\cdot${n(ln / 1000, 3)}^2}{8}`,
      'NSR-10 C.13.6.2.2, ec. (C.13-4)',
    ) * 1e6;

  // Distribución longitudinal
  const coef = extremo ? DISTRIBUCION_MO[borde] : DISTRIBUCION_MO.interior;
  t.seccion(
    extremo ? 'Distribución en el vano final' : 'Distribución en el vano interior',
    extremo ? 'NSR-10 C.13.6.3.3' : 'NSR-10 C.13.6.3.2',
  );
  const secciones: SeccionMomento[] = ['negativoExterior', 'positivo', 'negativoInterior'];
  const M: Record<SeccionMomento, number> = { negativoExterior: 0, positivo: 0, negativoInterior: 0 };
  for (const s of secciones) {
    M[s] =
      t.valor(
        `Momento ${NOMBRE_SECCION[s]}${!extremo && s === 'negativoExterior' ? ' (apoyo izquierdo)' : ''}`,
        (coef[s] * Mo) / 1e6,
        'kN·m',
        `M = ${n(coef[s], 2)}\\,M_o`,
        `${n(coef[s], 2)}\\cdot${n(Mo / 1e6)}`,
        extremo ? 'NSR-10 C.13.6.3.3' : 'NSR-10 C.13.6.3.2',
      ) * 1e6;
  }

  // Franjas
  t.seccion('Franjas de columnas y centrales', 'NSR-10 C.13.2.1 y C.13.6.4');
  const anchoColumna = t.valor(
    'Ancho de la franja de columnas (0.25 de la luz menor a cada lado del eje)',
    Math.min(2 * FRANJA_COLUMNA_FRACCION * Math.min(e.l1, e.l2), e.l2),
    'mm',
    'b_c = 2\\cdot0.25\\,\\min(\\ell_1, \\ell_2)',
    undefined,
    'NSR-10 C.13.2.1',
  );
  const anchoCentral = t.valor(
    'Ancho de la franja central',
    e.l2 - anchoColumna,
    'mm',
    'b_m = \\ell_2 - b_c',
  );
  const F = FRANJA_COLUMNAS_LOSA_PLANA;
  const fraccion: Record<SeccionMomento, number> = {
    positivo: F.positivo,
    negativoInterior: F.negativoInterior,
    negativoExterior: !extremo
      ? F.negativoInterior
      : borde === 'restringido'
        ? anchoColumna / e.l2 // C.13.6.4.3: muro, momento uniforme en ℓ2
        : fraccionNegativoExterior(borde === 'conVigaBorde' ? e.betaT : 0),
  };
  if (extremo && borde === 'restringido')
    t.nota(
      'Borde exterior sobre muro: el negativo exterior se reparte uniformemente en ℓ2 (C.13.6.4.3).',
      'NSR-10 C.13.6.4.3',
    );

  // Alturas efectivas y armado
  const dExt = e.h - e.recubrimiento - db / 2;
  const dAn = e.capaExterior ? dExt : dExt - db;
  const dPunz = e.h - e.recubrimiento - db;
  t.valor(
    `Altura efectiva de la dirección analizada (capa ${e.capaExterior ? 'exterior' : 'interior'})`,
    dAn,
    'mm',
    e.capaExterior ? 'd = h - r - d_b/2' : 'd = h - r - 3d_b/2',
  );
  if (e.abaco)
    t.nota(
      'Para flexión se usa conservadoramente la altura de la losa también sobre el ábaco; el ábaco sí se considera en el punzonamiento.',
    );
  const sMax2h = SEPARACION_MAX_DOS_DIRECCIONES.factorH * e.h;
  const sFis = separacionMaxFisuracion(e.fy, e.recubrimiento).sMax;
  const asMin = cuantiaRetraccion(e.fy) * 1000 * e.h;
  const g = { b: 1000, h: e.h };
  const armar = (Mu: number, etiqueta: string, positivo: boolean) => {
    const dz = disenarFlexion(t, {
      Mu,
      g,
      d: dAn,
      dp: e.recubrimiento + db / 2,
      fc: e.fc,
      fy: e.fy,
      positivo,
      asMin: {
        valor: asMin,
        formula: 'A_{s,min} = \\rho_t\\,b\\,h',
        sustitucion: `${n(cuantiaRetraccion(e.fy), 4)}\\cdot1000\\cdot${n(e.h)}`,
        numeral: 'NSR-10 C.13.3.1, C.10.5.4 y C.7.12.2.1',
      },
    });
    t.verificar(
      `${etiqueta}: no requiere refuerzo a compresión (1 = sí; aumente h)`,
      dz.doble ? 1 : 0,
      '<=',
      0,
      '',
      'NSR-10 C.10.3.5',
    );
    const s = Math.max(50, Math.floor(Math.min((Ab * 1000) / dz.As, sMax2h, sFis) / 10) * 10);
    t.valor(
      `${etiqueta}: separación de ${barra(e.barra).id}`,
      s,
      'mm',
      's = \\min\\left(\\frac{A_b\\cdot1000}{A_s},\\ 2h,\\ s_{fis}\\right)',
      `\\min\\left(\\frac{${n(Ab)}\\cdot1000}{${n(dz.As, 0)}},\\ ${n(sMax2h)},\\ ${n(sFis, 0)}\\right)`,
      'NSR-10 C.13.3.2 y C.10.6.4',
    );
    revisarFlexion(t, {
      g,
      capas: [{ y: dAn, As: (Ab * 1000) / s }],
      fc: e.fc,
      fy: e.fy,
      positivo,
      Mu,
      etiqueta,
    });
    t.verificar(`${etiqueta}: separación ≤ 2h`, s, '<=', sMax2h, 'mm', 'NSR-10 C.13.3.2');
    verificarFisuracion(t, { etiqueta, s, cc: e.recubrimiento, fy: e.fy });
    return s;
  };

  const franjas: FranjaMomento[] = secciones.map((s) => {
    t.seccion(`Momento ${NOMBRE_SECCION[s]}`, 'NSR-10 C.13.6.4 y C.13.6.6');
    const fc = fraccion[s];
    const mColumna =
      t.valor(
        'Franja de columnas, por metro',
        (fc * M[s]) / anchoColumna / 1e3,
        'kN·m/m',
        'm_c = f_c\\,M/b_c',
        `${n(fc, 3)}\\cdot${n(M[s] / 1e6)}/${n(anchoColumna / 1000, 3)}`,
        s === 'positivo'
          ? 'NSR-10 C.13.6.4.4'
          : s === 'negativoInterior'
            ? 'NSR-10 C.13.6.4.1'
            : 'NSR-10 C.13.6.4.2',
      ) * 1e6;
    const mCentral =
      anchoCentral > 0
        ? t.valor(
            'Franja central, por metro',
            ((1 - fc) * M[s]) / anchoCentral / 1e3,
            'kN·m/m',
            'm_m = (1 - f_c)\\,M/b_m',
            `(1 - ${n(fc, 3)})\\cdot${n(M[s] / 1e6)}/${n(anchoCentral / 1000, 3)}`,
            'NSR-10 C.13.6.6.1',
          ) * 1e6
        : 0;
    const pos = s === 'positivo';
    const sColumna = M[s] > 0 ? armar(mColumna, `Franja de columnas (${NOMBRE_SECCION[s]})`, pos) : 0;
    const sCentral =
      M[s] > 0 && anchoCentral > 0 ? armar(mCentral, `Franja central (${NOMBRE_SECCION[s]})`, pos) : 0;
    return { seccion: s, M: M[s], fraccionColumna: fc, mColumna, mCentral, sColumna, sCentral };
  });

  // Cortante como viga
  t.seccion('Cortante en una dirección (acción de viga)', 'NSR-10 C.11.2.1.1');
  const rfc = raizFc(e.fc);
  const VuV =
    t.valor(
      'Cortante a d de la cara de la columna en el ancho ℓ2',
      (qu * e.l2 * (ln / 2 - dPunz)) / 1e3,
      'kN',
      'V_u = q_u\\,\\ell_2\\,(\\ell_n/2 - d)',
    ) * 1e3;
  const phiVcV =
    t.valor(
      'Resistencia φVc',
      (PHI.cortante * VC_COEF * rfc * e.l2 * dPunz) / 1e3,
      'kN',
      "\\phi V_c = 0.75\\cdot0.17\\sqrt{f'_c}\\,\\ell_2\\,d",
      `0.75\\cdot0.17\\cdot${n(rfc, 3)}\\cdot${n(e.l2)}\\cdot${n(dPunz)}`,
      'NSR-10 C.11.2.1.1',
    ) * 1e3;
  t.verificar('Cortante como viga: Vu ≤ φVc', VuV / 1e3, '<=', phiVcV / 1e3, 'kN', 'NSR-10 C.11.2.1.1');
  if (extremo)
    t.nota(
      'En el vano final el cortante en la cara del primer apoyo interior puede ser mayor que qu·ℓn/2; esta verificación usa la mitad del vano.',
    );

  // Punzonamiento
  const P = PUNZONAMIENTO;
  const punzonamiento: Punzonamiento[] = [];
  const vcMax = (b0: number, d: number, lados: [number, number], alfaS: number) => {
    const beta = Math.max(...lados) / Math.min(...lados);
    return Math.min(P.coefA * (1 + 2 / beta), P.coefB * ((alfaS * d) / b0 + 2), P.coefC) * rfc;
  };
  const punzonar = (p: {
    descripcion: string;
    ubicacion: 'interior' | 'borde';
    b1: number;
    b2: number;
    d: number;
    Vu: number;
    Mu: number;
    lados: [number, number];
  }) => {
    t.seccion(`Punzonamiento: ${p.descripcion}`, P.numeral);
    const interior = p.ubicacion === 'interior';
    const b0 = interior ? 2 * (p.b1 + p.b2) : 2 * p.b1 + p.b2;
    t.valor(
      'Perímetro de la sección crítica b0',
      b0,
      'mm',
      interior ? 'b_0 = 2(b_1 + b_2)' : 'b_0 = 2b_1 + b_2',
      interior ? `2(${n(p.b1)} + ${n(p.b2)})` : `2\\cdot${n(p.b1)} + ${n(p.b2)}`,
      'NSR-10 C.11.11.1.2',
    );
    t.valor('Cortante mayorado Vu', p.Vu / 1e3, 'kN');
    const gv = p.Mu > 0 ? 1 - gammaF(p.b1, p.b2) : 0;
    let vM = 0;
    if (p.Mu > 0) {
      t.valor(
        'Fracción transferida por excentricidad de cortante γv',
        gv,
        '',
        '\\gamma_v = 1 - \\dfrac{1}{1 + \\frac23\\sqrt{b_1/b_2}}',
        `1 - \\dfrac{1}{1 + \\frac23\\sqrt{${n(p.b1)}/${n(p.b2)}}}`,
        'NSR-10 C.11.11.7.1 y C.13.5.3.2',
      );
      const { c, Jc } = interior
        ? { c: p.b1 / 2, Jc: jcInterior(p.b1, p.b2, p.d) }
        : (() => {
            const s = seccionBorde(p.b1, p.b2, p.d);
            return { c: s.cAB, Jc: s.Jc };
          })();
      t.valor(
        'Momento polar de la sección crítica Jc',
        Jc,
        'mm⁴',
        interior
          ? 'J_c = \\dfrac{d b_1^3}{6} + \\dfrac{b_1 d^3}{6} + \\dfrac{d b_2 b_1^2}{2}'
          : 'J_c = 2\\left[\\dfrac{b_1 d^3}{12} + \\dfrac{d b_1^3}{12} + b_1 d\\left(\\dfrac{b_1}{2} - c_{AB}\\right)^2\\right] + b_2 d\\,c_{AB}^2',
      );
      vM = (gv * p.Mu * c) / Jc;
    }
    const vu = t.valor(
      'Esfuerzo cortante máximo vu',
      p.Vu / (b0 * p.d) + vM,
      'MPa',
      'v_u = \\dfrac{V_u}{b_0 d} + \\dfrac{\\gamma_v M_u c}{J_c}',
      `\\dfrac{${n(p.Vu, 0)}}{${n(b0)}\\cdot${n(p.d)}} + ${n(vM, 4)}`,
      'NSR-10 C.11.11.7.2',
    );
    const alfaS = interior ? P.alfaS.interior : P.alfaS.borde;
    const vc = vcMax(b0, p.d, p.lados, alfaS);
    const phiVc = t.valor(
      'Resistencia φvc (menor de C.11-31, C.11-32 y C.11-33)',
      PHI.cortante * vc,
      'MPa',
      "\\phi v_c = 0.75\\min\\left[0.17\\left(1 + \\tfrac2\\beta\\right),\\ 0.083\\left(\\tfrac{\\alpha_s d}{b_0} + 2\\right),\\ 0.33\\right]\\sqrt{f'_c}",
      `\\alpha_s = ${alfaS}`,
      P.numeral,
    );
    t.verificar(`Punzonamiento (${p.descripcion}): vu ≤ φvc`, vu, '<=', phiVc, 'MPa', 'NSR-10 C.11.11.7.2');
    punzonamiento.push({ ...p, b0, gammaV: gv, vu, phiVc });
  };

  const dCol = e.abaco ? dPunz + e.abacoH : dPunz;
  const MuInt = MOMENTO_COLUMNA_INTERIOR.coef * MOMENTO_COLUMNA_INTERIOR.fraccionViva * qLu * e.l2 * ln ** 2;
  t.seccion('Momentos no balanceados en las columnas', 'NSR-10 C.13.6.3.6 y C.13.6.9.2');
  t.valor(
    'Columna interior (vanos adyacentes iguales, ec. C.13-7)',
    MuInt / 1e6,
    'kN·m',
    'M_u = 0.07\\,(0.5\\,q_{Lu})\\,\\ell_2\\,\\ell_n^2',
    `0.07\\cdot0.5\\cdot${n(qLu * 1e3)}\\cdot${n(e.l2 / 1000, 3)}\\cdot${n(ln / 1000, 3)}^2`,
    'NSR-10 C.13.6.9.2',
  );
  const MuBorde = columnaBorde ? MOMENTO_COLUMNA_BORDE * Mo : 0;
  if (columnaBorde)
    t.valor(
      'Columna de borde',
      MuBorde / 1e6,
      'kN·m',
      'M_u = 0.3\\,M_o',
      `0.3\\cdot${n(Mo / 1e6)}`,
      'NSR-10 C.13.6.3.6',
    );
  t.nota(
    'Con vanos adyacentes desiguales, la ec. (C.13-7) incluye la diferencia de cargas muertas; aquí se suponen vanos iguales. El momento se usa respecto al centroide de la sección crítica.',
  );

  // Columna interior
  const b1i = e.c1 + dCol;
  const b2i = e.c2 + dCol;
  punzonar({
    descripcion: extremo ? 'primera columna interior' : 'columna interior',
    ubicacion: 'interior',
    b1: b1i,
    b2: b2i,
    d: dCol,
    Vu: qu * (e.l1 * e.l2 - b1i * b2i),
    Mu: MuInt,
    lados: [e.c1, e.c2],
  });
  if (e.abaco) {
    const b1 = e.abacoA1 + dPunz;
    const b2 = e.abacoA2 + dPunz;
    punzonar({
      descripcion: 'borde del ábaco (columna interior)',
      ubicacion: 'interior',
      b1,
      b2,
      d: dPunz,
      Vu: qu * (e.l1 * e.l2 - b1 * b2),
      Mu: 0,
      lados: [e.abacoA1, e.abacoA2],
    });
  }
  if (columnaBorde) {
    const b1 = e.c1 + dCol / 2;
    const b2 = e.c2 + dCol;
    punzonar({
      descripcion: 'columna de borde',
      ubicacion: 'borde',
      b1,
      b2,
      d: dCol,
      Vu: qu * ((e.l1 / 2 + e.c1 / 2) * e.l2 - b1 * b2),
      Mu: MuBorde,
      lados: [e.c1, e.c2],
    });
    if (e.abaco) {
      const b1a = e.c1 / 2 + e.abacoA1 / 2 + dPunz / 2;
      const b2a = e.abacoA2 + dPunz;
      punzonar({
        descripcion: 'borde del ábaco (columna de borde)',
        ubicacion: 'borde',
        b1: b1a,
        b2: b2a,
        d: dPunz,
        Vu: qu * ((e.l1 / 2 + e.c1 / 2) * e.l2 - b1a * b2a),
        Mu: 0,
        lados: [b1a, b2a],
      });
    }
  }
  t.nota(
    'Cortantes por área aferente desde el eje de las columnas (mitad de los vanos adyacentes); la columna de borde se supone con su cara exterior al ras del borde de la losa. En las secciones del borde del ábaco no se considera transferencia de momento.',
  );

  // Transferencia de momento por flexión (C.13.5.3.2)
  t.seccion('Refuerzo para transferir γf·Mu por flexión', 'NSR-10 C.13.5.3.2 y C.13.5.3.4');
  const transferencia: ValoresLosaPlana['transferencia'] = [];
  const franjaNeg = (s: SeccionMomento) => franjas.find((x) => x.seccion === s)!;
  const transferir = (descripcion: string, Mu: number, b1: number, b2: number, sCol: number) => {
    if (Mu <= 0) return;
    const gf = gammaF(b1, b2);
    const ancho = Math.min(e.c2 + 2 * ANCHO_TRANSFERENCIA_FACTOR_H * e.h, e.l2);
    t.valor(
      `${descripcion}: ancho efectivo c2 + 3h`,
      ancho,
      'mm',
      'b_t = c_2 + 2(1.5h)',
      undefined,
      'NSR-10 C.13.5.3.2',
    );
    const dz = disenarFlexion(t, {
      Mu: gf * Mu,
      g: { b: ancho, h: e.h },
      d: dAn,
      dp: e.recubrimiento + db / 2,
      fc: e.fc,
      fy: e.fy,
      positivo: false,
    });
    const disp = sCol > 0 ? (Ab * ancho) / sCol : 0;
    t.valor(
      `${descripcion}: acero de la franja de columnas dentro del ancho efectivo`,
      disp,
      'mm²',
      'A_{s,disp} = A_b\\,b_t/s',
    );
    const adic = Math.max(0, Math.ceil((dz.As - disp) / Ab));
    t.valor(
      `${descripcion}: barras ${barra(e.barra).id} adicionales concentradas sobre la columna`,
      adic,
      '',
      undefined,
      undefined,
      'NSR-10 C.13.5.3.4',
    );
    transferencia.push({ descripcion, Mu: gf * Mu, gammaF: gf, ancho, barrasAdicionales: adic });
  };
  transferir('Columna interior', MuInt, b1i, b2i, franjaNeg('negativoInterior').sColumna);
  if (columnaBorde)
    transferir(
      'Columna de borde',
      MuBorde,
      e.c1 + dCol / 2,
      e.c2 + dCol,
      franjaNeg('negativoExterior').sColumna,
    );

  // Cantidades (dirección analizada, un panel)
  const items: ItemAcero[] = [];
  const piezas = (ancho: number, s: number) => (s > 0 ? Math.ceil(ancho / s) : 0);
  const fPos = franjas.find((x) => x.seccion === 'positivo')!;
  const fInt = franjaNeg('negativoInterior');
  const fExt = franjaNeg('negativoExterior');
  items.push({
    numero: e.barra,
    descripcion: 'Inferior (dirección ℓ1)',
    cantidad: piezas(anchoColumna, fPos.sColumna) + piezas(anchoCentral, fPos.sCentral),
    longitud: e.l1,
  });
  const lSup = (2 * ln) / 3 + e.c1;
  const cantSup = (f: FranjaMomento) => piezas(anchoColumna, f.sColumna) + piezas(anchoCentral, f.sCentral);
  // Cada apoyo continuo comparte su refuerzo superior con el panel vecino: medio juego por apoyo.
  items.push({
    numero: e.barra,
    descripcion: 'Superior sobre apoyos interiores (aporte del panel)',
    cantidad: Math.ceil(0.5 * cantSup(fInt)) + (extremo ? 0 : Math.ceil(0.5 * cantSup(fExt))),
    longitud: lSup,
  });
  if (extremo && fExt.M > 0)
    items.push({
      numero: e.barra,
      descripcion: 'Superior en el borde exterior',
      cantidad: cantSup(fExt),
      longitud: ln / 3 + e.c1 + 12 * db,
    });
  const adicionales = transferencia.reduce((s, x) => s + x.barrasAdicionales, 0);
  if (adicionales > 0)
    items.push({
      numero: e.barra,
      descripcion: 'Adicionales sobre columnas',
      cantidad: adicionales,
      longitud: lSup,
    });
  const vol = e.l1 * e.l2 * e.h + (e.abaco ? e.abacoA1 * e.abacoA2 * e.abacoH : 0);
  const cant = cantidades(items, vol, e.l1 * e.l2);
  t.nota(
    'Cantidades del panel ℓ1 × ℓ2 solo para el refuerzo de la dirección analizada (repita el cálculo en la otra dirección); barras superiores estimadas con ℓn/3 a cada lado del apoyo.',
  );

  return t.resultado({
    ln,
    qu,
    Mo,
    coeficientes: { ...coef },
    anchoColumna,
    anchoCentral,
    franjas,
    hMin,
    dNeg: dAn,
    dPos: dAn,
    dPunz,
    cortanteViga: { Vu: VuV, phiVc: phiVcV },
    punzonamiento,
    transferencia,
    cantidades: cant,
  });
}
