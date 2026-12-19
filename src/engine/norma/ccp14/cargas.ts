/**
 * Cargas vivas vehiculares de la Norma Colombiana de Diseño de Puentes CCP-14 (Res. 108 de 2015), Sección 3.
 * Valores leídos del PDF docs/normas/CCP-14_SECCION_03_-_CARGAS_Y_FACTORES_DE_CARGA.pdf. Unidades: N, mm, N/mm.
 */

export interface TrenNormativo {
  nombre: string;
  /** Cargas por eje, en orden de avance (N). */
  cargas: number[];
  /** Separaciones entre ejes consecutivos (mm). */
  separaciones: number[];
  /** Separación variable (índice en `separaciones`), con su rango. */
  variable?: { indice: number; min: number; max: number };
  numeral: string;
}

/** 3.6.1.2.2 y Figura 3.6.1.2.2-1: ejes de 40, 160 y 160 kN; 4300 mm y de 4300 a 9000 mm. */
export const CAMION_DISENO: TrenNormativo = {
  nombre: 'Camión de diseño CCP-14',
  cargas: [40e3, 160e3, 160e3],
  separaciones: [4300, 4300],
  variable: { indice: 1, min: 4300, max: 9000 },
  numeral: 'CCP-14 3.6.1.2.2, Figura 3.6.1.2.2-1',
};

/** 3.6.1.2.3: dos ejes de 125 kN separados 1200 mm. */
export const TANDEM_DISENO: TrenNormativo = {
  nombre: 'Tándem de diseño CCP-14',
  cargas: [125e3, 125e3],
  separaciones: [1200],
  numeral: 'CCP-14 3.6.1.2.3',
};

/** 3.6.1.2.4: carga de carril de 10.3 kN/m, sin amplificación dinámica. */
export const CARGA_CARRIL = { w: 10.3, numeral: 'CCP-14 3.6.1.2.4' };
