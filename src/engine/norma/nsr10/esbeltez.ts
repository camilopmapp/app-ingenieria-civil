/**
 * NSR-10 C.10.10 — Efectos de esbeltez en elementos a compresión (Decreto 926 de 2010, págs. C-79 a C-83).
 * Revisado contra los Decretos 092 de 2011 (solo corrige la redacción de un párrafo de C.10.10) y 340 de 2012
 * (no modifica C.10.10). Valores leídos de la imagen de la página 99–100 del Diario Oficial 47.663.
 */
export const ESBELTEZ = {
  /** C.10.10.1(a), ec. (C.10-6): kℓu/r ≤ 22 en elementos no arriostrados. */
  limiteNoArriostrado: 22,
  /** C.10.10.1(b), ec. (C.10-7): kℓu/r ≤ 34 − 12(M1/M2) ≤ 40 en elementos arriostrados. */
  arriostrado: { base: 34, coef: 12, maximo: 40 },
  /** C.10.10.1: arriostrado si los elementos de arriostramiento tienen al menos 12 veces la rigidez de las columnas. */
  rigidezArriostramiento: 12,
  /** C.10.10.1.2: r = 0.3h (rectangular) o 0.25D (circular). */
  radioGiro: { rectangular: 0.3, circular: 0.25 },
  /** C.10.10.4.1(b): inercias para el análisis: columnas 0.70Ig, vigas 0.35Ig. */
  inercia: { columna: 0.7, viga: 0.35 },
  /** C.10.10.5.2, ec. (C.10-10): piso arriostrado si Q ≤ 0.05. */
  qArriostrado: 0.05,
  /** C.10.10.6.1, ecs. (C.10-14) y (C.10-15): EI = (0.2EcIg + EsIse)/(1+βdns) o 0.4EcIg/(1+βdns). */
  EI: { conRefuerzo: 0.2, sinRefuerzo: 0.4 },
  /** C.10.10.6, ec. (C.10-12): δ = Cm/(1 − Pu/(0.75Pc)) ≥ 1.0. */
  factorPc: 0.75,
  /** C.10.10.6.4, ec. (C.10-16): Cm = 0.6 + 0.4 M1/M2; 1.0 con cargas transversales entre apoyos. */
  Cm: { base: 0.6, coef: 0.4, conCargaTransversal: 1.0 },
  /** C.10.10.6.5, ec. (C.10-17): M2,min = Pu(15 + 0.03h), con h en mm. */
  M2min: { base: 15, coefH: 0.03 },
  /** C.10.10.6.3: en elementos arriostrados se permite k = 1.0. C.10.10.7.2: en no arriostrados k ≥ 1.0. */
  kArriostrado: 1.0,
  kMinNoArriostrado: 1.0,
  /** C.10.10.7.3: si δs = 1/(1−Q) excede 1.5, se usa análisis elástico de segundo orden o C.10.10.7.4. */
  deltaSMax: 1.5,
  /** C.10.10.2.1: momentos totales ≤ 1.4 veces los de primer orden. */
  limiteSegundoOrden: 1.4,
  numeral: 'NSR-10 C.10.10',
} as const;
