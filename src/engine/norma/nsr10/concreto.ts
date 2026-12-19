/**
 * Datos normativos del Título C de la NSR-10 (concreto estructural), con las modificaciones del
 * Decreto 092 de 2011 (C.9.2 reemplazado en su totalidad). Cada valor indica su numeral.
 * Revisado contra el texto del Diario Oficial 47.663 y el anexo técnico del Decreto 092/2011.
 */

/** C.10.2.3: deformación unitaria máxima utilizable del concreto. */
export const EPS_CU = 0.003;

/** C.10.2.7.1: esfuerzo del bloque rectangular equivalente = 0.85 f'c. */
export const ALFA_BLOQUE = 0.85;

/** C.10.2.7.3: β1 = 0.85 para 17 ≤ f'c ≤ 28 MPa; disminuye 0.05 por cada 7 MPa por encima de 28; mínimo 0.65. */
export const BETA1 = {
  fcLimite: 28,
  valorBase: 0.85,
  decremento: 0.05,
  cada: 7,
  minimo: 0.65,
  numeral: 'NSR-10 C.10.2.7.3',
};

/** C.9.3.2: factores de reducción de resistencia. */
export const PHI = {
  traccion: 0.9, // C.9.3.2.1
  compresionEspiral: 0.75, // C.9.3.2.2(a)
  compresionOtros: 0.65, // C.9.3.2.2(b)
  cortante: 0.75, // C.9.3.2.3
  aplastamiento: 0.65, // C.9.3.2.4
  concretoSimple: 0.6, // C.9.3.5
};
/** C.9.3.4(a): φ para cortante en elementos DMO/DES cuya Vn < cortante asociado a Mn. */
export const PHI_CORTANTE_SISMICO = 0.6;

/** C.10.3.3: límite de deformación controlada por compresión permitido para refuerzo Grado 420. */
export const EPS_COMPRESION_G420 = 0.002;
/** C.10.3.4: límite de deformación para secciones controladas por tracción. */
export const EPS_TRACCION = 0.005;
/** C.10.3.5: εt mínima en elementos a flexión con Pu < 0.10 f'c Ag. */
export const EPS_T_MIN_FLEXION = 0.004;
/** C.9.4: fy y fyt de diseño ≤ 550 MPa. */
export const FY_MAX_DISENO = 550;
/** C.11.4.2: fy y fyt del refuerzo de cortante ≤ 420 MPa. */
export const FYT_MAX_CORTANTE = 420;
/** C.11.1.2 y C.12.1.2: √f'c usado no debe exceder 8.3 MPa. */
export const RAIZ_FC_MAX = 8.3;

/** C.10.5.1, ec. (C.10-3): As,min = 0.25√f'c/fy · bw d, no menor que 1.4 bw d / fy. */
export const AS_MIN = { coef: 0.25, minimo: 1.4, numeral: 'NSR-10 C.10.5.1' };

/** C.11.2.1.1, ec. (C.11-3): Vc = 0.17 λ √f'c bw d. */
export const VC_COEF = 0.17;
/** C.11.2.1.2, ec. (C.11-4): Vc = 0.17 (1 + Nu/(14 Ag)) λ √f'c bw d. */
export const VC_AXIAL_DIV = 14;
/** C.11.4.6.3, ec. (C.11-13): Av,min = 0.062 √f'c bw s / fyt ≥ 0.35 bw s / fyt. */
export const AV_MIN = { coef: 0.062, minimo: 0.35 };
/** C.11.4.6.1: se requiere Av,min donde Vu > 0.5 φ Vc. */
export const VU_SIN_ESTRIBOS = 0.5;
/** C.11.4.5.1: s máx = d/2 ≤ 600 mm; C.11.4.5.3: se reducen a la mitad si Vs > 0.33√f'c bw d. */
export const S_MAX_CORTANTE = { fraccionD: 0.5, maximo: 600, limiteVs: 0.33 };
/** C.11.4.7.9: Vs ≤ 0.66 √f'c bw d. */
export const VS_MAX_COEF = 0.66;

/** C.9.5.2.3, ec. (C.9-10): módulo de ruptura fr = 0.62 λ √f'c. */
export const FR_COEF = 0.62;
/** C.9.5.2.5: factor ξ dependiente del tiempo. */
export const XI_TIEMPO: { meses: number; xi: number; texto: string }[] = [
  { meses: 3, xi: 1.0, texto: '3 meses' },
  { meses: 6, xi: 1.2, texto: '6 meses' },
  { meses: 12, xi: 1.4, texto: '12 meses' },
  { meses: 60, xi: 2.0, texto: '5 años o más' },
];
/** C.9.5.2.5, ec. (C.9-11): λΔ = ξ / (1 + 50 ρ'). */
export const LAMBDA_DELTA_COEF = 50;

export type Apoyo95 = 'simple' | 'unContinuo' | 'ambosContinuos' | 'voladizo';
/** Tabla C.9.5(a): h mínimo = ℓ / divisor (concreto normal, fy = 420 MPa), elementos que NO soportan divisiones frágiles. */
export const TABLA_C95A: Record<'losaMaciza' | 'vigaONervada', Record<Apoyo95, number>> = {
  losaMaciza: { simple: 20, unContinuo: 24, ambosContinuos: 28, voladizo: 10 },
  vigaONervada: { simple: 16, unContinuo: 18.5, ambosContinuos: 21, voladizo: 8 },
};
/** Tabla C.9.5(a) nota (b): para fy ≠ 420 MPa multiplicar por (0.4 + fy/700). */
export const C95A_FY = { base: 0.4, div: 700 };

export type CasoDeflexion =
  'cubiertaSinElementos' | 'entrepisoSinElementos' | 'conElementosFragiles' | 'conElementosNoFragiles';
/** Tabla C.9.5(b): deflexión máxima admisible calculada. */
export const TABLA_C95B: Record<CasoDeflexion, { divisor: number; descripcion: string; deflexion: string }> =
  {
    cubiertaSinElementos: {
      divisor: 180,
      descripcion: 'Cubiertas planas que no soportan elementos no estructurales susceptibles de daño',
      deflexion: 'Inmediata por carga viva L',
    },
    entrepisoSinElementos: {
      divisor: 360,
      descripcion: 'Entrepisos que no soportan elementos no estructurales susceptibles de daño',
      deflexion: 'Inmediata por carga viva L',
    },
    conElementosFragiles: {
      divisor: 480,
      descripcion: 'Entrepiso o cubierta que soporta elementos no estructurales susceptibles de daño',
      deflexion: 'Largo plazo por cargas permanentes + inmediata por carga viva adicional',
    },
    conElementosNoFragiles: {
      divisor: 240,
      descripcion: 'Entrepiso o cubierta que soporta elementos no estructurales no susceptibles de daño',
      deflexion: 'Largo plazo por cargas permanentes + inmediata por carga viva adicional',
    },
  };

/** C.7.7.1: recubrimiento mínimo (mm), concreto construido en sitio no preesforzado. */
export const RECUBRIMIENTO = {
  contraSuelo: 75, // (a)
  expuestoNo6aNo18: 50, // (b)
  expuestoNo5yMenores: 40, // (b)
  interiorLosasNo11yMenores: 20, // (c)
  interiorLosasNo14yNo18: 40, // (c)
  interiorVigasColumnas: 40, // (c) armadura principal, estribos, espirales
  numeral: 'NSR-10 C.7.7.1',
};

/** C.7.6.1: separación libre mínima entre barras de una capa = db ≥ 25 mm. C.7.6.2: entre capas ≥ 25 mm. */
export const SEPARACION_LIBRE_MIN = 25;
/** C.7.6.5: separación máxima del refuerzo principal en losas y muros: 3h ≤ 450 mm. */
export const SEPARACION_MAX_LOSA = { factorH: 3, maximo: 450 };

/** C.7.1: ganchos estándar. */
export const GANCHOS = {
  g180: { extension: 4, minimo: 65 }, // C.7.1.1: 4db ≥ 65 mm
  g90: { extension: 12 }, // C.7.1.2: 12db
  estriboNo5yMenor90: 6, // C.7.1.3(a)
  estriboNo6aNo8_90: 12, // C.7.1.3(b)
  estribo135: 6, // C.7.1.3(c), No. 8 y menores
  sismico: { extension: 6, minimo: 75 }, // C.7.1.4
};
/** Tabla C.7.2: diámetro mínimo de doblado (veces db). C.7.2.2: estribos No. 5 y menores: 4db. */
export const DOBLADO = (num: number): number => (num <= 8 ? 6 : num <= 11 ? 8 : 10);
export const DOBLADO_ESTRIBO = 4;

/** C.12.2.1: ℓd ≥ 300 mm. C.12.2.2: divisores de la expresión simplificada. */
export const LD = {
  minimo: 300,
  // Caso 1 (separación ≥ db, recubrimiento ≥ db y estribos mínimos, o separación ≥ 2db y recubrimiento ≥ db)
  divisorCaso1Pequenas: 2.1, // No. 6 y menores
  divisorCaso1Grandes: 1.7, // No. 7 y mayores
  divisorOtrosPequenas: 1.4,
  divisorOtrosGrandes: 1.1,
  divisorGeneral: 1.1, // C.12.2.3 ec. (C.12-1)
  confinamientoMax: 2.5, // (cb + Ktr)/db ≤ 2.5
  ktrCoef: 40, // ec. (C.12-2)
  psiT_superior: 1.3, // C.12.2.4(a)
  psiS_pequenas: 0.8, // C.12.2.4(c) No. 6 y menores
  psiTE_max: 1.7,
};
/** C.12.5.2: ℓdh = 0.24 ψe fy / (λ√f'c) db, ≥ 8db y ≥ 150 mm. */
export const LDH = { coef: 0.24, minDb: 8, minimo: 150 };
/** C.12.10.3: extensión más allá del punto teórico de corte: el mayor de d y 12db. */
export const EXTENSION_CORTE_DB = 12;
/** C.12.11.1: fracción del refuerzo positivo que debe prolongarse al apoyo: 1/3 (simple) y 1/4 (continuo). */
export const POSITIVO_AL_APOYO = { simple: 1 / 3, continuo: 1 / 4 };
/** C.12.12.3: al menos 1/3 del refuerzo negativo se extiende más allá del punto de inflexión: d, 12db o ℓn/16. */
export const NEGATIVO_PI = { fraccion: 1 / 3, divLuz: 16, factorDb: 12 };

/** C.9.2.1 (Decreto 092 de 2011): combinaciones de carga para diseño por resistencia. */
export interface Combinacion {
  id: string;
  D: number;
  L: number;
  Lr: number;
  W: number;
  E: number;
}
export const COMBINACIONES_C92: Combinacion[] = [
  { id: 'C.9-1: 1.4D', D: 1.4, L: 0, Lr: 0, W: 0, E: 0 },
  { id: 'C.9-2: 1.2D + 1.6L + 0.5Lr', D: 1.2, L: 1.6, Lr: 0.5, W: 0, E: 0 },
  { id: 'C.9-3: 1.2D + 1.6Lr + 1.0L', D: 1.2, L: 1.0, Lr: 1.6, W: 0, E: 0 },
  { id: 'C.9-3: 1.2D + 1.6Lr + 0.5W', D: 1.2, L: 0, Lr: 1.6, W: 0.5, E: 0 },
  { id: 'C.9-4: 1.2D + 1.0W + 1.0L + 0.5Lr', D: 1.2, L: 1.0, Lr: 0.5, W: 1.0, E: 0 },
  { id: 'C.9-5: 1.2D + 1.0E + 1.0L', D: 1.2, L: 1.0, Lr: 0, W: 0, E: 1.0 },
  { id: 'C.9-6: 0.9D + 1.0W', D: 0.9, L: 0, Lr: 0, W: 1.0, E: 0 },
  { id: 'C.9-7: 0.9D + 1.0E', D: 0.9, L: 0, Lr: 0, W: 0, E: 1.0 },
];
export const NUMERAL_COMBINACIONES = 'NSR-10 C.9.2.1 (modificado por Decreto 092 de 2011)';

/** C.8.11.2: disposición de la carga viva en vigas continuas (vanos adyacentes y vanos alternos). */
export const NUMERAL_PATRON_CARGA_VIVA = 'NSR-10 C.8.11.2';

/** C.12.15.1: empalme por traslapo en tracción Clase B = 1.3 ℓd, no menor de 300 mm. */
export const EMPALME_CLASE_B = { factor: 1.3, minimo: 300 };
/** C.8.9.3: en vigas construidas integralmente con sus apoyos se permite diseñar con los momentos en la cara. */
export const NUMERAL_MOMENTO_CARA = 'NSR-10 C.8.9.3';
/** C.11.1.3.1: en elementos no preesforzados se permite diseñar para Vu a la distancia d de la cara del apoyo. */
export const NUMERAL_CORTANTE_D = 'NSR-10 C.11.1.3.1';

/** C.10.3.6.1 (C.10-1) y C.10.3.6.2 (C.10-2): φPn,max = 0.80φPo (espiral) o 0.75φPo (estribos). */
/**
 * C.8.12.2: ancho efectivo del ala de vigas T ≤ 1/4 de la luz; ala sobresaliente a cada lado ≤ 8 hf y ≤ la mitad
 * de la distancia libre a la siguiente alma.
 */
export const ALA_T = { fraccionLuz: 1 / 4, factorHf: 8 };
/**
 * C.10.6.4 (C.10-4): s ≤ 380(280/fs) − 2.5cc ≤ 300(280/fs), con fs = 2/3 fy permitido.
 * C.10.6.7: refuerzo superficial en vigas y viguetas con h > 900 mm.
 */
export const FISURACION = {
  coef1: 380,
  coef2: 300,
  fsRef: 280,
  factorCc: 2.5,
  fsFraccionFy: 2 / 3,
  hPiel: 900,
};
export const PN_MAX = { espiral: 0.8, estribos: 0.75 };
/**
 * Espirales: C.10.9.3 (C.10-5) ρs ≥ 0.45(Ag/Ach − 1) f'c/fyt con fyt ≤ 700 MPa; C.7.10.4.2 diámetro ≥ 10 mm;
 * C.7.10.4.3 espaciamiento libre entre hélices entre 25 y 75 mm.
 */
export const ESPIRAL = { coef: 0.45, fytMax: 700, dbMin: 10, libreMin: 25, libreMax: 75 };
/** C.10.9.1: 0.01 Ag ≤ Ast ≤ 0.04 Ag. */
export const CUANTIA_COLUMNA = { min: 0.01, max: 0.04 };
/** C.10.9.2: número mínimo de barras longitudinales. */
export const BARRAS_MIN_COLUMNA = { rectangular: 4, espiral: 6 };
/** C.7.6.3: separación libre entre barras longitudinales de columnas ≥ 1.5db y ≥ 40 mm. */
export const SEPARACION_COLUMNA = { factorDb: 1.5, minimo: 40 };
/** C.7.10.5.1: estribo No. 3 para barras ≤ No. 10; No. 4 para No. 11 y mayores. */
export const ESTRIBO_COLUMNA_MIN = (numBarra: number): number => (numBarra <= 10 ? 3 : 4);
/** C.7.10.5.2: s ≤ 16 db long., 48 db estribo, menor dimensión. */
export const S_ESTRIBO_COLUMNA = { dbLong: 16, dbEstribo: 48 };
/** C.7.10.5.3 (Decreto 092/2011): ninguna barra a más de 150 mm libres de una barra apoyada lateralmente. */
export const SEPARACION_LIBRE_APOYO_LATERAL = 150;

/** C.7.12.2.1: cuantía de retracción y temperatura sobre el área bruta, nunca menor que 0.0014. */
export const CUANTIA_RETRACCION = {
  grado280o350: 0.002, // (a)
  grado420: 0.0018, // (b)
  mayor420: (fy: number) => (0.0018 * 420) / fy, // (c)
  minimo: 0.0014,
  numeral: 'NSR-10 C.7.12.2.1',
};
export function cuantiaRetraccion(fy: number): number {
  const c = CUANTIA_RETRACCION;
  const r = fy < 420 ? c.grado280o350 : fy === 420 ? c.grado420 : c.mayor420(fy);
  return Math.max(r, c.minimo);
}
/** C.7.12.2.2: separación del refuerzo de retracción y temperatura ≤ 5h y ≤ 450 mm. */
export const SEPARACION_RETRACCION = { factorH: 5, maximo: 450 };

/** C.8.13 (con Decreto 092/2011 y Decreto 340/2012): losas nervadas. */
export const NERVADA = {
  anchoMinSuperior: 100, // C.8.13.2
  anchoMinPromedio: 80, // C.8.13.2
  alturaMaxSobreAncho: 5, // C.8.13.2
  separacionFactorH: 2.5, // C.8.13.3, una dirección
  separacionMax: 1200, // C.8.13.3
  riostraFactorH: 10, // C.8.13.3.1, separación libre
  riostraMax: 4000, // C.8.13.3.1
  losetaMin: 45, // C.8.13.6 (renumerado por Decreto 340/2012)
  losetaMinPermanente: 40, // C.8.13.6, sobre aligeramientos permanentes
  losetaDivisorLibre: 20, // C.8.13.6: ≥ 1/20 de la distancia libre entre nervios
  factorVc: 1.1, // C.8.13.8
};

/** C.11.11.2.1: Vc en dos direcciones = menor de (C.11-31), (C.11-32) y (C.11-33). */
export const PUNZONAMIENTO = {
  coefA: 0.17, // (C.11-31): 0.17 (1 + 2/β) λ √f'c bo d
  coefB: 0.083, // (C.11-32): 0.083 (αs d/bo + 2) λ √f'c bo d
  coefC: 0.33, // (C.11-33): 0.33 λ √f'c bo d
  alfaS: { interior: 40, borde: 30, esquina: 20 },
  numeral: 'NSR-10 C.11.11.2.1',
};
/** C.13.5.3.2, ec. (C.13-1): γf = 1/(1 + (2/3)√(b1/b2)); C.11.11.7.1, ec. (C.11-37): γv = 1 − γf. */
export const gammaF = (b1: number, b2: number): number => 1 / (1 + (2 / 3) * Math.sqrt(b1 / b2));

/** C.15.4.4.2, ec. (C.15-1): fracción del refuerzo corto en la franja central, γs = 2/(β + 1). */
export const gammaS = (beta: number): number => 2 / (beta + 1);
/** C.15.7: altura de la zapata sobre el refuerzo inferior. */
export const ALTURA_ZAPATA = { sobreSuelo: 150, sobrePilotes: 300 };
/** C.10.14.1: aplastamiento φ 0.85 f'c A1, multiplicable por √(A2/A1) ≤ 2. */
export const APLASTAMIENTO = { coef: 0.85, maxFactor: 2 };
/** C.15.8.2.1: refuerzo mínimo a través de la interfaz columna–zapata = 0.005 Ag. */
export const DOWELS_MIN = 0.005;
