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

// ---------------- Muros estructurales (C.11.9, C.21.9, C.21.4.4) ----------------

/** C.11.9: cortante en el plano de muros (diseño general, DMI). */
export const CORTANTE_MURO = {
  /** C.11.9.3: Vn ≤ 0.83√f'c h d */
  vnMax: 0.83,
  /** C.11.9.4: d = 0.8 ℓw */
  fraccionD: 0.8,
  /** C.11.9.5: Vc ≤ 0.17λ√f'c h d (cálculo simple) */
  vcSimple: 0.17,
  /** C.11-27: Vc = 0.27λ√f'c h d + Nu d/(4ℓw) */
  vc27: 0.27,
  /** C.11-28: Vc = [0.05λ√f'c + ℓw(0.1λ√f'c + 0.2Nu/(ℓw h))/(Mu/Vu − ℓw/2)] h d */
  vc28a: 0.05,
  vc28b: 0.1,
  vc28c: 0.2,
  /** C.11.9.8: refuerzo según C.11.9.9 cuando Vu ≥ 0.5φVc */
  fraccionPhiVc: 0.5,
  /** C.11.9.9.2 y C.11.9.9.4: cuantías mínimas */
  rhoMin: 0.0025,
  /** C.11-30: ρℓ = 0.0025 + 0.5(2.5 − hw/ℓw)(ρt − 0.0025) */
  c30a: 0.5,
  c30b: 2.5,
  /** C.11.9.9.3: s_h ≤ min(ℓw/5, 3h, 450); C.11.9.9.5: s_v ≤ min(ℓw/3, 3h, 450) */
  sHorizontal: { divLw: 5, factorH: 3, maximo: 450 },
  sVertical: { divLw: 3, factorH: 3, maximo: 450 },
  numeral: 'NSR-10 C.11.9',
};

/** C.21.9 (DES) y C.21.4.4 (DMO): muros estructurales especiales e intermedios. */
export const MURO_SISMICO = {
  /** C.21.9.2.1: ρℓ y ρt ≥ 0.0025, salvo Vu ≤ 0.083 Acv λ√f'c (C.14.3); separación ≤ 450 mm */
  rhoMin: 0.0025,
  vuReducido: 0.083,
  separacionMax: 450,
  /** C.21.9.2.3: dos capas si Vu > 0.17 Acv λ√f'c */
  vuDosCapas: 0.17,
  /** C.21.9.4.1 (C.21-10): αc = 0.25 para hw/ℓw ≤ 1.5, 0.17 para hw/ℓw ≥ 2.0, lineal entre ambos */
  alfaC: { bajo: 0.25, alto: 0.17, relBajo: 1.5, relAlto: 2.0 },
  /** C.21.9.4.3: si hw/ℓw ≤ 2.0, ρℓ ≥ ρt */
  relRhoL: 2.0,
  /** C.21.9.4.4 (Decreto 092 de 2011): Vn de un segmento ≤ 0.83 Acw √f'c */
  vnMax: 0.83,
  /** C.21.9.6.2 (C.21-11): c ≥ ℓw/(600 δu/hw); δu/hw ≥ 0.007 (DES) o 0.0035 (DMO, C.21.4.4.1) */
  divisorC: 600,
  derivaMin: { DES: 0.007, DMO: 0.0035 },
  /** C.21.9.6.3 y C.21.4.4.2: límites de esfuerzo para elementos de borde (fracción de f'c) */
  esfuerzoBorde: { DES: 0.2, DMO: 0.3 },
  esfuerzoCorte: { DES: 0.15, DMO: 0.22 },
  /** C.21.9.6.4(a): extensión horizontal ≥ max(c − 0.1ℓw, c/2) */
  extension: { fraccionLw: 0.1, fraccionC: 0.5 },
  /** C.21.9.6.5(a): refuerzo transversal de borde si ρ del borde > 2.8/fy, con s ≤ 200 mm */
  rhoBordeCoef: 2.8,
  sBordeSinElemento: 200,
  numeral: 'NSR-10 C.21.9 y C.21.4.4',
};

/** C.21.6.4.4(b) (C.21-8) y C.21.6.4.3: confinamiento de elementos de borde (C.21.9.6.4(c)). */
export const CONFINAMIENTO_BORDE = {
  /** Ash = 0.09 s bc f'c / fyt (la C.21-7 no se exige en muros) */
  coefAsh: 0.09,
  /** C.21.9.6.4(c): s ≤ 1/3 de la dimensión menor del elemento de borde */
  fraccionDimension: 1 / 3,
  /** C.21.6.4.3(b): s ≤ 6 db longitudinal */
  factorDb: 6,
  /** C.21-5: so = 100 + (350 − hx)/3, entre 100 y 150 mm */
  so: { base: 100, hxRef: 350, div: 3, min: 100, max: 150 },
  numeral: 'NSR-10 C.21.6.4.3, C.21.6.4.4 y C.21.9.6.4(c)',
};
