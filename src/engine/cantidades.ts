import { barra, NUMERAL_BARRAS } from './norma/nsr10/barras';

/** Cantidades de obra de un elemento de concreto reforzado. */
export interface ItemAcero {
  /** Número de la barra (2 a 11). */
  numero: number;
  descripcion: string;
  cantidad: number;
  /** Longitud de cada pieza, mm. */
  longitud: number;
}

export interface FilaAcero {
  barra: string;
  longitudTotal: number; // m
  masa: number; // kg
}

export interface CantidadesObra {
  acero: FilaAcero[];
  aceroTotal: number; // kg
  concreto: number; // m³
  formaleta?: number; // m²
  detalle: ItemAcero[];
  fuente: string;
}

/** Agrupa piezas de acero por diámetro y calcula longitud total (m) y masa (kg) con la masa por metro de la NSR-10. */
export function cantidades(items: ItemAcero[], concretoMm3: number, formaletaMm2?: number): CantidadesObra {
  const mapa = new Map<number, number>();
  for (const it of items) {
    if (it.cantidad <= 0 || it.longitud <= 0) continue;
    mapa.set(it.numero, (mapa.get(it.numero) ?? 0) + (it.cantidad * it.longitud) / 1000);
  }
  const acero = [...mapa.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([num, L]) => ({ barra: barra(num).id, longitudTotal: L, masa: L * barra(num).masa }));
  return {
    acero,
    aceroTotal: acero.reduce((s, f) => s + f.masa, 0),
    concreto: concretoMm3 / 1e9,
    formaleta: formaletaMm2 === undefined ? undefined : formaletaMm2 / 1e6,
    detalle: items,
    fuente: NUMERAL_BARRAS,
  };
}
