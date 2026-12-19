/**
 * Propiedades de materiales según NSR-10.
 */

/** C.8.5.1: Ec = 4700 √f'c (MPa) para concreto de densidad normal. */
export const EC_COEF_NORMAL = 4700;
/** C.8.5.1: Ec = wc^1.5 · 0.043 √f'c para wc entre 1440 y 2560 kg/m³. */
export const EC_COEF_DENSIDAD = 0.043;
export const EC_WC_MIN = 1440;
export const EC_WC_MAX = 2560;
/** C.8.5.2: Es = 200 000 MPa para refuerzo no preesforzado. */
export const ES_REFUERZO = 200_000;
export const NUMERAL_EC = 'NSR-10 C.8.5.1';
export const NUMERAL_ES = 'NSR-10 C.8.5.2';

/** Densidades de masa, kg/m³. NSR-10 Tabla B.3.2-1 (selección). */
export const DENSIDADES: Record<string, number> = {
  'Concreto simple': 2300,
  'Concreto reforzado': 2400,
  Acero: 7800,
  'Agua dulce': 1000,
  'Agua marina': 1030,
  'Mampostería de concreto': 2150,
  'Mampostería de ladrillo macizo': 1850,
  'Mampostería de piedra': 2200,
  'Mortero de pega para mampostería': 2100,
  'Mortero de inyección para mampostería': 2250,
  'Arena limpia y seca': 1440,
  'Arena seca de río': 1700,
  'Grava seca': 1660,
  'Arcilla húmeda': 1750,
  'Arcilla seca': 1100,
  'Arena y grava húmeda': 1900,
  'Madera laminada': 600,
  Aluminio: 2700,
  'Asfalto y alquitrán': 1300,
  Vidrio: 2600,
};
export const NUMERAL_DENSIDADES = 'NSR-10 Tabla B.3.2-1';
