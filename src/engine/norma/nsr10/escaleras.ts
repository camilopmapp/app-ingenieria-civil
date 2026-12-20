/**
 * Escaleras — datos de la NSR-10.
 * - Tabla B.4.2.1-1: cargas vivas mínimas de escaleras por ocupación (kN/m² de área en planta). El Decreto 092 de
 *   2011 solo cambia la Tabla B.4.2.1-2 (cubiertas).
 * - K.3.8.3.4 y K.3.8.3.5: huella, contrahuella y descansos, con las modificaciones de los Decretos 092 de 2011 y
 *   340 de 2012 (este último fija 600 mm ≤ 2 contrahuellas + huella ≤ 640 mm).
 */

/** Tabla B.4.2.1-1, filas "Corredores y escaleras" o "Escaleras". Valores en N/mm² (1 kN/m² = 1e-3 N/mm²). */
export const CARGA_VIVA_ESCALERAS = {
  residencial: { valor: 3.0e-3, texto: 'Residencial — escaleras (3.0 kN/m²)' },
  oficinas: { valor: 3.0e-3, texto: 'Oficinas — corredores y escaleras (3.0 kN/m²)' },
  reunion: { valor: 5.0e-3, texto: 'Reunión — corredores y escaleras (5.0 kN/m²)' },
  educativos: { valor: 5.0e-3, texto: 'Educativos — corredores y escaleras (5.0 kN/m²)' },
  institucional: { valor: 5.0e-3, texto: 'Institucional — corredores y escaleras (5.0 kN/m²)' },
  coliseos: { valor: 5.0e-3, texto: 'Coliseos y estadios — escaleras (5.0 kN/m²)' },
} as const;
export type OcupacionEscalera = keyof typeof CARGA_VIVA_ESCALERAS;
export const NUMERAL_CARGA_VIVA = 'NSR-10 Tabla B.4.2.1-1';

/** K.3.8.3.4 (con Decretos 092/2011 y 340/2012) y K.3.8.3.5 (Decreto 092/2011). */
export const GEOMETRIA_ESCALERA = {
  huellaMin: 280, // (a)
  contrahuellaMin: 100, // (b)
  contrahuellaMax: 180, // (b)
  blondelMin: 600, // (c) Decreto 340 de 2012
  blondelMax: 640,
  /** K.3.8.3.5: el descanso mide, en la dirección del movimiento, al menos el ancho de la escalera. */
  descansoIgualAncho: true,
  numeral: 'NSR-10 K.3.8.3.4 (Decretos 092/2011 y 340/2012)',
  numeralDescanso: 'NSR-10 K.3.8.3.5 (Decreto 092/2011)',
};
