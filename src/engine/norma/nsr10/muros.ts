/**
 * Valores normativos para muros de contención y muros de concreto (NSR-10 Títulos B, C y H).
 * Transcritos del Decreto 926 de 2010 (Diario Oficial 47.663) con las modificaciones del Decreto 092 de 2011.
 */

/** Tabla H.6.9-1 — Factores de seguridad indirectos mínimos (muros de contención). */
export const FS_MUROS = {
  estatico: { deslizamiento: 1.6, volcamiento: 3.0, excentricidad: 1 / 6 },
  seudoestatico: { deslizamiento: 1.05, volcamiento: 2.0, excentricidad: 1 / 4 },
  numeral: 'NSR-10 Tabla H.6.9-1',
};

/** H.6.7 (a): profundidad mínima de desplante de la base bajo el terreno frente al muro, mm. */
export const DESPLANTE_MIN_MURO = { valor: 1000, numeral: 'NSR-10 H.6.7(a)' };

/** H.6.7 (b): la estabilidad al deslizamiento se garantiza sin el empuje pasivo frente al pie del muro. */
export const NUMERAL_SIN_PASIVO = 'NSR-10 H.6.7(b)';

/** B.2.4.2.6 (Decreto 092 de 2011): factores de carga del empuje lateral del suelo H. */
export const FACTOR_EMPUJE = {
  incrementa: 1.6,
  contrarresta: 0.9,
  numeral: 'NSR-10 B.2.4.2.6 (Decreto 092 de 2011)',
};

/** H.5.2.5 y Tabla H.5.2-1: coeficiente sísmico seudoestático K_ST ≤ amax (mínimos según material y análisis). */
export const NUMERAL_SISMO_MUROS = 'NSR-10 H.6.8 y H.5.2.5 (Tabla H.5.2-1)';

/** C.14.3.2: cuantía mínima de refuerzo vertical en muros. */
export const CUANTIA_VERTICAL_MURO = {
  /** barras ≤ No. 5 con fy ≥ 420 MPa */
  barrasPequenas: 0.0012,
  otras: 0.0015,
  barraMax: 5,
  fyMin: 420,
  numeral: 'NSR-10 C.14.3.2',
};

/** C.14.3.3: cuantía mínima de refuerzo horizontal en muros. */
export const CUANTIA_HORIZONTAL_MURO = {
  barrasPequenas: 0.002,
  otras: 0.0025,
  barraMax: 5,
  fyMin: 420,
  numeral: 'NSR-10 C.14.3.3',
};

/** C.14.3.4: muros de espesor mayor que este valor llevan dos capas (excepto muros de sótano), mm. */
export const ESPESOR_DOS_CAPAS = {
  valor: 250,
  exterior: { min: 1 / 2, max: 2 / 3 },
  numeral: 'NSR-10 C.14.3.4',
};

/** C.14.3.5: separación máxima del refuerzo vertical y horizontal. */
export const SEPARACION_MURO = { factorH: 3, maximo: 450, numeral: 'NSR-10 C.14.3.5' };

/** Capítulo C.22, concreto simple estructural. */
export const CONCRETO_SIMPLE = {
  /** C.22-2 y C.22-7: esfuerzo de tracción por flexión, coeficiente de √f'c */
  traccion: 0.42,
  /** C.22-3: compresión por flexión, coeficiente de f'c */
  compresion: 0.85,
  /** C.22-9: cortante como viga, coeficiente de √f'c */
  cortante: 0.11,
  /** C.9.3.5 */
  phi: 0.6,
  /** C.22.4.7: reducción de h en concreto construido contra el suelo, mm */
  reduccionContraSuelo: 50,
  numeral: 'NSR-10 C.22.5 y C.9.3.5',
};

export const cuantiaVerticalMuro = (numBarra: number, fy: number): number =>
  numBarra <= CUANTIA_VERTICAL_MURO.barraMax && fy >= CUANTIA_VERTICAL_MURO.fyMin
    ? CUANTIA_VERTICAL_MURO.barrasPequenas
    : CUANTIA_VERTICAL_MURO.otras;

export const cuantiaHorizontalMuro = (numBarra: number, fy: number): number =>
  numBarra <= CUANTIA_HORIZONTAL_MURO.barraMax && fy >= CUANTIA_HORIZONTAL_MURO.fyMin
    ? CUANTIA_HORIZONTAL_MURO.barrasPequenas
    : CUANTIA_HORIZONTAL_MURO.otras;

/** H.6.4.3: coeficiente de presión de tierras en reposo K0 = 1 − sen φ (H.6.4-1); preconsolidado (H.6.4-4). */
export const K0_REPOSO = { numeral: 'NSR-10 H.6.4.3 y H.6.4.4' };

/** C.14.5.3.2 y C.22.6.6.3: espesor mínimo de muros exteriores de sótano y de cimentación, mm. */
export const ESPESOR_MIN_SOTANO = { valor: 190, numeral: 'NSR-10 C.14.5.3.2' };
