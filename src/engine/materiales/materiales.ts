import { G_NSR } from '../units';
import {
  DENSIDADES,
  EC_COEF_DENSIDAD,
  EC_COEF_NORMAL,
  EC_WC_MAX,
  EC_WC_MIN,
  ES_REFUERZO,
} from '../norma/nsr10/materiales';
import { ErrorEntrada } from '../validacion';

/** Módulo de elasticidad del concreto, MPa (NSR-10 C.8.5.1). Si se da wc (kg/m³) usa la fórmula con densidad. */
export function moduloConcreto(fc: number, wc?: number): number {
  if (!(fc > 0)) throw new ErrorEntrada(["f'c debe ser mayor que cero."]);
  if (wc === undefined) return EC_COEF_NORMAL * Math.sqrt(fc);
  if (wc < EC_WC_MIN || wc > EC_WC_MAX)
    throw new ErrorEntrada([`La densidad wc debe estar entre ${EC_WC_MIN} y ${EC_WC_MAX} kg/m³ (C.8.5.1).`]);
  return Math.pow(wc, 1.5) * EC_COEF_DENSIDAD * Math.sqrt(fc);
}

export const moduloAcero = (): number => ES_REFUERZO;

/** Peso unitario en N/mm³ a partir de la densidad en kg/m³ (γ = ρ·g). */
export const pesoUnitario = (densidad: number): number => (densidad * G_NSR) / 1e9;

export interface MaterialConcreto {
  nombre: string;
  fc: number; // MPa
  densidad: number; // kg/m³
}
export interface MaterialAcero {
  nombre: string;
  fy: number; // MPa
  Es: number; // MPa
}

/** Base de materiales por defecto (editable por el usuario en la interfaz). */
export const CONCRETOS: MaterialConcreto[] = [17.5, 21, 24.5, 28, 35, 42].map((fc) => ({
  nombre: `f'c = ${fc} MPa`,
  fc,
  densidad: DENSIDADES['Concreto reforzado'],
}));

export const ACEROS: MaterialAcero[] = [
  { nombre: 'Grado 60 (fy = 420 MPa)', fy: 420, Es: ES_REFUERZO },
  { nombre: 'Grado 40 (fy = 280 MPa)', fy: 280, Es: ES_REFUERZO },
];
