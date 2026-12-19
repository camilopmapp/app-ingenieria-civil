/**
 * NSR-10 Título A: efectos locales, importancia, espectro y fuerza horizontal equivalente.
 * Valores transcritos de las imágenes del Diario Oficial 47.663 (págs. A-23 a A-27 y A-64 a A-65) y revisados
 * contra el Decreto 092 de 2011 (A.2.4.5.6: Fv se interpola con Av; A.4.2.1, A.4.2.2 y Tabla A.4.2-1: solo
 * redacción) y el Decreto 340 de 2012 (sin cambios en estos numerales).
 */

export type PerfilSuelo = 'A' | 'B' | 'C' | 'D' | 'E';
export type GrupoUso = 'I' | 'II' | 'III' | 'IV';

/** Abscisas de las tablas A.2.4-3 (Aa) y A.2.4-4 (Av): ≤ 0.1, 0.2, 0.3, 0.4, ≥ 0.5. */
export const ABSCISAS_FA_FV = [0.1, 0.2, 0.3, 0.4, 0.5];

/** Tabla A.2.4-3: coeficiente Fa (períodos cortos). */
export const TABLA_FA: Record<PerfilSuelo, number[]> = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8],
  B: [1.0, 1.0, 1.0, 1.0, 1.0],
  C: [1.2, 1.2, 1.1, 1.0, 1.0],
  D: [1.6, 1.4, 1.2, 1.1, 1.0],
  E: [2.5, 1.7, 1.2, 0.9, 0.9],
};

/** Tabla A.2.4-4: coeficiente Fv (períodos intermedios). */
export const TABLA_FV: Record<PerfilSuelo, number[]> = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8],
  B: [1.0, 1.0, 1.0, 1.0, 1.0],
  C: [1.7, 1.6, 1.5, 1.4, 1.3],
  D: [2.4, 2.0, 1.8, 1.6, 1.5],
  E: [3.5, 3.2, 2.8, 2.4, 2.4],
};

/** Tabla A.2.4-1 (resumen) para la interfaz. */
export const DESCRIPCION_PERFIL: Record<PerfilSuelo | 'F', string> = {
  A: 'A — Roca competente (vs ≥ 1500 m/s)',
  B: 'B — Roca de rigidez media (760 ≤ vs < 1500 m/s)',
  C: 'C — Suelos muy densos o roca blanda (360 ≤ vs < 760 m/s; N ≥ 50; su ≥ 100 kPa)',
  D: 'D — Suelos rígidos (180 ≤ vs < 360 m/s; 15 ≤ N < 50; 50 ≤ su < 100 kPa)',
  E: 'E — vs < 180 m/s, o más de 3 m de arcilla blanda (IP > 20, w ≥ 40 %, su < 50 kPa)',
  F: 'F — Requiere estudio de amplificación en el sitio (A.2.10)',
};

/** Tabla A.2.5-1: coeficiente de importancia. */
export const IMPORTANCIA: Record<GrupoUso, number> = { IV: 1.5, III: 1.25, II: 1.1, I: 1.0 };
export const DESCRIPCION_GRUPO: Record<GrupoUso, string> = {
  I: 'I — Ocupación normal',
  II: 'II — Ocupación especial',
  III: 'III — Atención a la comunidad',
  IV: 'IV — Edificaciones indispensables',
};

/** A.2.6: constantes del espectro elástico de aceleraciones (5 % de amortiguamiento). */
export const ESPECTRO = {
  meseta: 2.5, // (A.2.6-3) Sa = 2.5 Aa Fa I
  descendente: 1.2, // (A.2.6-1) Sa = 1.2 Av Fv I / T
  tc: 0.48, // (A.2.6-2) TC = 0.48 Av Fv / (Aa Fa)
  tl: 2.4, // (A.2.6-4) TL = 2.4 Fv
  t0: 0.1, // (A.2.6-6) T0 = 0.1 Av Fv / (Aa Fa)
  rampaBase: 0.4, // (A.2.6-7) Sa = 2.5 Aa Fa I (0.4 + 0.6 T/T0)
  rampaPend: 0.6,
};

/** A.4.2.2, Tabla A.4.2-1: Ta = Ct h^α (h en m). */
export type SistemaTa = 'porticoConcreto' | 'porticoAcero' | 'arriostradoExcentrico' | 'otros';
export const TABLA_CT: Record<SistemaTa, { Ct: number; alfa: number; texto: string }> = {
  porticoConcreto: { Ct: 0.047, alfa: 0.9, texto: 'Pórticos resistentes a momentos de concreto reforzado' },
  porticoAcero: { Ct: 0.072, alfa: 0.8, texto: 'Pórticos resistentes a momentos de acero estructural' },
  arriostradoExcentrico: { Ct: 0.073, alfa: 0.75, texto: 'Pórticos de acero arriostrados excéntricamente' },
  otros: { Ct: 0.049, alfa: 0.75, texto: 'Todos los otros sistemas estructurales' },
};
/** (A.4.2-5): Ta = 0.1 N para pórticos de 12 pisos o menos con hp ≤ 3 m. */
export const TA_PISOS = { coef: 0.1, maxPisos: 12, maxAlturaPiso: 3000 };
/** (A.4.2-2): Cu = 1.75 − 1.2 Av Fv ≥ 1.2. */
export const CU = { a: 1.75, b: 1.2, minimo: 1.2 };
/** A.4.3.2: exponente k. */
export const exponenteK = (T: number): number => (T <= 0.5 ? 1 : T <= 2.5 ? 0.75 + 0.5 * T : 2);
