/**
 * Pilotes y dados (cabezales) — NSR-10 C.15.5.3, C.15.5.4, C.15.11 (Decreto 926 de 2010, págs. C-143 a C-146).
 * Decreto 092 de 2011 solo agrega C.21.12.1.3, que remite a C.15.11; Decreto 340 de 2012 no cambia estos numerales.
 */

/**
 * C.15.5.3: si la distancia del eje de algún pilote al eje de la columna es mayor que 2 veces la altura del dado
 * sobre la cabeza del pilote, el dado debe cumplir C.11.11 y C.15.5.4; si no, puede diseñarse con el Apéndice C-A.
 */
export const DADO_ESBELTO_FACTOR = 2;

/**
 * C.15.11.3(a): esfuerzos axiales máximos por cargas gravitacionales, ecs. (C.15-2) y (C.15-3):
 * D + L ≤ 0.25 f'c Ag ;  1.2D + 1.6L ≤ 0.35 f'c Ag.
 */
export const ESFUERZO_AXIAL_PILOTE = { servicio: 0.25, mayorado: 0.35, numeral: 'NSR-10 C.15.11.3(a)' };

/** Tabla C.15.11-1: cuantías mínimas en pilotes y cajones vaciados en sitio. */
export const PILOTE_VACIADO = {
  DMI: {
    fcMin: 17.5,
    cuantia: 0.0025,
    barrasMin: 4,
    fraccionLongitud: 1 / 3,
    longitudMin: 4000,
    /** Estribo: No. 2 hasta 500 mm de diámetro, No. 3 para mayores. */
    estribo: { limiteDiametro: 500, menor: 2, mayor: 3 },
    /** Separación máxima: 100 mm en los 600 mm superiores; 16 db longitudinal en la zona armada. */
    separacion: { superior: 100, zonaSuperior: 600, factorDb: 16 },
  },
  DMO_DES: {
    fcMin: 17.5,
    cuantia: 0.005,
    barrasMin: 4,
    fraccionLongitud: 1 / 2,
    longitudMin: 6000,
    estribo: { limiteDiametro: 750, menor: 3, mayor: 4 },
    separacion: { superior: 75, zonaSuperior: 1200, factorDb: 16 },
  },
  numeral: 'NSR-10 Tabla C.15.11-1',
} as const;
