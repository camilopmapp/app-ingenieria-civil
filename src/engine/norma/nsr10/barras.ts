/**
 * Barras de refuerzo colombianas (designación en octavos de pulgada).
 * Fuente: NSR-10, Tabla C.3.5.3-2 "Dimensiones nominales de las barras de refuerzo (diámetros basados en
 * octavos de pulgada)". Decretos 092/2011 y 340/2012 revisados: no modifican esta tabla.
 */
export interface Barra {
  /** Designación, p. ej. "No. 4". */
  id: string;
  numero: number;
  pulgadas: string;
  /** Diámetro nominal, mm. */
  db: number;
  /** Área nominal, mm². */
  area: number;
  /** Perímetro, mm. */
  perimetro: number;
  /** Masa, kg/m. */
  masa: number;
}

export const NUMERAL_BARRAS = 'NSR-10 Tabla C.3.5.3-2';

export const BARRAS: readonly Barra[] = [
  { id: 'No. 2', numero: 2, pulgadas: '1/4"', db: 6.4, area: 32, perimetro: 20.0, masa: 0.25 },
  { id: 'No. 3', numero: 3, pulgadas: '3/8"', db: 9.5, area: 71, perimetro: 30.0, masa: 0.56 },
  { id: 'No. 4', numero: 4, pulgadas: '1/2"', db: 12.7, area: 129, perimetro: 40.0, masa: 0.994 },
  { id: 'No. 5', numero: 5, pulgadas: '5/8"', db: 15.9, area: 199, perimetro: 50.0, masa: 1.552 },
  { id: 'No. 6', numero: 6, pulgadas: '3/4"', db: 19.1, area: 284, perimetro: 60.0, masa: 2.235 },
  { id: 'No. 7', numero: 7, pulgadas: '7/8"', db: 22.2, area: 387, perimetro: 70.0, masa: 3.042 },
  { id: 'No. 8', numero: 8, pulgadas: '1"', db: 25.4, area: 510, perimetro: 80.0, masa: 3.973 },
  { id: 'No. 9', numero: 9, pulgadas: '1-1/8"', db: 28.7, area: 645, perimetro: 90.0, masa: 5.06 },
  { id: 'No. 10', numero: 10, pulgadas: '1-1/4"', db: 32.3, area: 819, perimetro: 101.3, masa: 6.404 },
  { id: 'No. 11', numero: 11, pulgadas: '1-3/8"', db: 35.8, area: 1006, perimetro: 112.5, masa: 7.907 },
] as const;

export function barra(numero: number): Barra {
  const b = BARRAS.find((x) => x.numero === numero);
  if (!b) throw new Error(`No existe la barra No. ${numero} (use No. 2 a No. 11).`);
  return b;
}
