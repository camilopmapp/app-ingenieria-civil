/**
 * NSR-10 (Decreto 926 de 2010) — Losas en dos direcciones sin vigas interiores (losas planas): método de diseño
 * directo C.13.6, espesores mínimos de la Tabla C.9.5(c) y ábacos C.13.2.5.
 * Transcrito de las páginas 94 y 107–108 del PDF (texto e imagen). El Decreto 092 de 2011 solo corrige la
 * alineación de los mínimos de C.9.5.3.2 (125 y 100 mm, sin cambio de valores) y la referencia de C.13.6.1.7.
 * El Decreto 340 de 2012 no modifica estos numerales.
 */

/** Tabla C.9.5(c): divisores de ℓn (luz libre larga). Se interpola linealmente en fy. */
export const TABLA_C95C = {
  numeral: 'NSR-10 Tabla C.9.5(c)',
  fy: [280, 420, 520],
  sinAbacos: {
    exteriorSinVigaBorde: [33, 30, 28],
    exteriorConVigaBorde: [36, 33, 31],
    interior: [36, 33, 31],
  },
  conAbacos: {
    exteriorSinVigaBorde: [36, 33, 31],
    exteriorConVigaBorde: [40, 36, 34],
    interior: [40, 36, 34],
  },
  /** Nota § de la tabla: αf de la viga de borde no menor que 0.8. */
  alfaVigaBordeMin: 0.8,
};

/** C.9.5.3.2 (con la corrección de alineación del Decreto 092 de 2011): espesores mínimos absolutos (mm). */
export const ESPESOR_MIN_LOSA_PLANA = { sinAbacos: 125, conAbacos: 100, numeral: 'NSR-10 C.9.5.3.2' };

/** C.13.2.5: el ábaco se proyecta al menos h/4 bajo la losa y se extiende ℓ/6 desde el eje del apoyo. */
export const ABACO = {
  proyeccionMinFraccionH: 1 / 4,
  extensionMinFraccionLuz: 1 / 6,
  numeral: 'NSR-10 C.13.2.5',
};

/** C.13.6.1: limitaciones del método de diseño directo. */
export const LIMITES_DISENO_DIRECTO = {
  vanosMin: 3, // C.13.6.1.1
  relacionLucesMax: 2, // C.13.6.1.2
  diferenciaLucesMax: 1 / 3, // C.13.6.1.3
  desalineamientoMax: 0.1, // C.13.6.1.4
  relacionLDMax: 2, // C.13.6.1.5
};

/** C.13.6.2.2, ec. (C.13-4): Mo = qu ℓ2 ℓn²/8; C.13.6.2.5: ℓn ≥ 0.65 ℓ1. */
export const MOMENTO_ESTATICO = { divisor: 8, lnMinFraccionL1: 0.65 };

export type CondicionBordeExterior = 'noRestringido' | 'sinVigaBorde' | 'conVigaBorde' | 'restringido';

/**
 * C.13.6.3.2 (vano interior) y C.13.6.3.3 (vano final) como fracciones de Mo. Se excluye la columna (2) de la
 * tabla de C.13.6.3.3 (losa con vigas entre todos los apoyos), que no corresponde a losas planas.
 */
export const DISTRIBUCION_MO = {
  interior: { negativoInterior: 0.65, positivo: 0.35, negativoExterior: 0.65 },
  /** (1) Borde exterior no restringido. */
  noRestringido: { negativoInterior: 0.75, positivo: 0.63, negativoExterior: 0 },
  /** (3) Losa sin vigas entre apoyos interiores, sin viga de borde. */
  sinVigaBorde: { negativoInterior: 0.7, positivo: 0.52, negativoExterior: 0.26 },
  /** (4) Losa sin vigas entre apoyos interiores, con viga de borde. */
  conVigaBorde: { negativoInterior: 0.7, positivo: 0.5, negativoExterior: 0.3 },
  /** (5) Borde exterior totalmente restringido. */
  restringido: { negativoInterior: 0.65, positivo: 0.35, negativoExterior: 0.65 },
};

/**
 * C.13.6.4: porcentaje del momento asignado a la franja de columnas, fila αf1ℓ2/ℓ1 = 0 (sin vigas), que no depende
 * de ℓ2/ℓ1. El negativo exterior se interpola entre βt = 0 (100 %) y βt ≥ 2.5 (75 %).
 */
export const FRANJA_COLUMNAS_LOSA_PLANA = {
  negativoInterior: 0.75, // C.13.6.4.1
  positivo: 0.6, // C.13.6.4.4
  negativoExterior: { betaT0: 1.0, betaT25: 0.75, betaTLimite: 2.5 }, // C.13.6.4.2
};

/** C.13.6.3.6: momento transmitido a una columna de borde = 0.3 Mo. */
export const MOMENTO_COLUMNA_BORDE = 0.3;
/** C.13.6.9.2, ec. (C.13-7): M = 0.07[(qDu + 0.5 qLu) ℓ2 ℓn² − q'Du ℓ'2 ℓ'n²]. */
export const MOMENTO_COLUMNA_INTERIOR = { coef: 0.07, fraccionViva: 0.5 };
/** C.13.5.3.2: ancho efectivo para transferir γf·Mu por flexión = c2 + 2·(1.5h). */
export const ANCHO_TRANSFERENCIA_FACTOR_H = 1.5;
