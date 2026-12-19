/** Control de fisuración por distribución del refuerzo de flexión (NSR-10 C.10.6.4). Unidades: N, mm, MPa. */
import { FISURACION } from '../norma/nsr10/concreto';
import { n, type Traza } from '../traza';

/** Separación máxima del refuerzo más cercano a la cara en tracción (C.10-4), con fs = 2/3 fy. */
export function separacionMaxFisuracion(fy: number, cc: number): { sMax: number; fs: number } {
  const fs = FISURACION.fsFraccionFy * fy;
  const r = FISURACION.fsRef / fs;
  return { sMax: Math.min(FISURACION.coef1 * r - FISURACION.factorCc * cc, FISURACION.coef2 * r), fs };
}

/**
 * Verifica C.10.6.4. `s` es la separación centro a centro de las barras más cercanas a la cara en tracción;
 * si hay una sola barra, se usa el ancho de la cara en tracción (lo indica la norma).
 */
export function verificarFisuracion(
  t: Traza,
  p: { etiqueta: string; s: number; cc: number; fy: number },
): boolean {
  const { sMax, fs } = separacionMaxFisuracion(p.fy, p.cc);
  t.valor(
    `${p.etiqueta}: separación máxima por fisuración`,
    sMax,
    'mm',
    's \\le 380\\frac{280}{f_s} - 2.5c_c \\le 300\\frac{280}{f_s},\\ f_s = \\tfrac{2}{3}f_y',
    `380\\frac{280}{${n(fs)}} - 2.5\\cdot${n(p.cc)}`,
    'NSR-10 C.10.6.4 (C.10-4)',
  );
  return t.verificar(
    `${p.etiqueta}: separación del refuerzo en tracción (fisuración)`,
    p.s,
    '<=',
    sMax,
    'mm',
    'NSR-10 C.10.6.4',
  );
}
