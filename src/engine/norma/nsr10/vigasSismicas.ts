/**
 * NSR-10 — Vigas de pórticos resistentes a momento con capacidad moderada (DMO, C.21.3.4) y especial (DES, C.21.5)
 * de disipación de energía.
 * Fuentes: Decreto 926 de 2010 (páginas 120–123 del PDF, texto e imagen) con las modificaciones que prevalecen:
 * - Decreto 092 de 2011: C.21.3.3 (cortante DMO, φVn), C.21.5.2.2 (se corrige el "no"), C.21.5.3.2 (separación DES:
 *   d/4, 6 db y 150 mm) y C.21.5.3.3 (soporte lateral, 350 mm), B.2.4.2 (combinaciones).
 * - Decreto 340 de 2012: C.21.5.1.3 (ancho mínimo DES: el mayor de 0.3h y 250 mm).
 */

export const VIGA_DMO = {
  /** C.21.3.4.1 */
  bwMin: 200,
  /** C.21.3.4.2: excentricidad respecto a la columna ≤ 25 % del ancho del apoyo. */
  excentricidadMax: 0.25,
  /** C.21.3.4.3: ρ ≤ 0.025; al menos dos barras continuas n.º 4 o mayores arriba y abajo. */
  rhoMax: 0.025,
  barrasContinuasMin: 2,
  barraContinuaMin: 4,
  /** C.21.3.4.4: M+ en la cara ≥ 1/3 de M−; cualquier sección ≥ 1/5 del máximo en las caras. */
  relacionPositivoCara: 1 / 3,
  relacionCualquierSeccion: 1 / 5,
  /** C.21.3.4.6: estribos de confinamiento n.º 3 mínimo en 2h desde la cara; primero a ≤ 50 mm. */
  estriboMin: 3,
  zonaFactorH: 2,
  primerEstribo: 50,
  /** C.21.3.4.6 (a)–(d): s ≤ min(d/4, 8 db longitudinal menor, 24 db estribo, 300 mm). */
  sConf: { divD: 4, factorDbLong: 8, factorDbEstribo: 24, max: 300 },
  /** C.21.3.4.8: fuera de la zona confinada, estribos con ganchos sísmicos a ≤ d/2. */
  sFueraDivD: 2,
  /** C.21.3.3.1 (Decreto 092 de 2011), opción (b): E duplicado. */
  factorE: 2,
  numeral: 'NSR-10 C.21.3.4',
};

export const VIGA_DES = {
  /** C.21.5.1.1: Pu ≤ Ag f'c/10. */
  axialMaxDiv: 10,
  /** C.21.5.1.2: ℓn ≥ 4d. */
  lnMinFactorD: 4,
  /** C.21.5.1.3 (Decreto 340 de 2012): bw ≥ max(0.3h, 250 mm). */
  bwMinFactorH: 0.3,
  bwMin: 250,
  /** C.21.5.1.4: bw ≤ c2 + 2·min(c2, 0.75 c1). */
  bwMaxFactorC1: 0.75,
  /** C.21.5.2.1 */
  rhoMax: 0.025,
  barrasContinuasMin: 2,
  /** C.21.5.2.2 (Decreto 092 de 2011): M+ en la cara ≥ 1/2 de M−; cualquier sección ≥ 1/4 del máximo. */
  relacionPositivoCara: 1 / 2,
  relacionCualquierSeccion: 1 / 4,
  /** C.21.5.3.1 y C.21.5.3.2 (Decreto 092 de 2011): zona 2h, primero a ≤ 50 mm, s ≤ min(d/4, 6 db, 150 mm). */
  zonaFactorH: 2,
  primerEstribo: 50,
  sConf: { divD: 4, factorDbLong: 6, max: 150 },
  /** C.21.5.3.4: fuera de la zona confinada, estribos con ganchos sísmicos a ≤ d/2. */
  sFueraDivD: 2,
  /** C.21.5.3.3 (Decreto 092 de 2011): separación máxima entre barras longitudinales con soporte lateral. */
  soporteLateralMax: 350,
  /** C.21.5.2.3: separación del refuerzo transversal en traslapos ≤ min(d/4, 100 mm); no en 2h desde la cara. */
  sTraslapo: { divD: 4, max: 100 },
  /** Definición de Mpr (C.2): esfuerzo en el refuerzo de tracción 1.25 fy y φ = 1.0. */
  factorFyProbable: 1.25,
  /** C.21.5.4.2: Vc = 0 si el cortante sísmico ≥ 1/2 del total y Pu < Ag f'c/20. */
  fraccionSismicaVc0: 0.5,
  axialVc0Div: 20,
  numeral: 'NSR-10 C.21.5',
};

/** C.9.3.4(a): φ = 0.60 para cortante si Vn es menor que el cortante asociado a la resistencia nominal a flexión. */
export const PHI_CORTANTE_SISMO_REDUCIDO = 0.6;

/** B.2.4-5 (Decreto 092 de 2011): 1.2D + 1.0E + 1.0L; B.2.4.2.1 permite 0.5L salvo excepciones. */
export const COMBINACION_SISMO = { D: 1.2, L: 1.0, Lreducido: 0.5, numeral: 'NSR-10 B.2.4-5' };
