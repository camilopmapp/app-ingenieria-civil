/** Propiedades para deflexiones (NSR-10 C.9.5.2). Unidades: N, mm, MPa. */
import { FR_COEF, LAMBDA_DELTA_COEF } from '../norma/nsr10/concreto';
import { alturaFranjas, areaFranjas, centroideFranjas, type Franja } from './seccion';

/** Inercia bruta respecto al centroide. */
export function inerciaBruta(f: Franja[]): number {
  const yc = centroideFranjas(f);
  return f.reduce((s, x) => {
    const h = x.y1 - x.y0;
    return s + (x.b * h ** 3) / 12 + x.b * h * ((x.y0 + x.y1) / 2 - yc) ** 2;
  }, 0);
}

/**
 * Inercia de la sección fisurada transformada (concreto en compresión + acero transformado).
 * As a profundidad d (tracción) y As' a d' (compresión), n = Es/Ec.
 */
export function inerciaFisurada(
  f: Franja[],
  nMod: number,
  As: number,
  d: number,
  AsP = 0,
  dP = 0,
): { Icr: number; c: number } {
  const primer = (c: number) => {
    let s = 0;
    for (const x of f) {
      const t = Math.min(x.y1, c) - x.y0;
      if (t > 0) s += x.b * t * (c - (x.y0 + t / 2));
    }
    return s + (nMod - 1) * AsP * (c - dP) - nMod * As * (d - c);
  };
  let lo = 0;
  let hi = d;
  for (let k = 0; k < 200; k++) {
    const m = (lo + hi) / 2;
    if (primer(m) > 0) hi = m;
    else lo = m;
  }
  const c = (lo + hi) / 2;
  let I = 0;
  for (const x of f) {
    const t = Math.min(x.y1, c) - x.y0;
    if (t > 0) I += (x.b * t ** 3) / 12 + x.b * t * (c - (x.y0 + t / 2)) ** 2;
  }
  I += (nMod - 1) * AsP * (c - dP) ** 2 + nMod * As * (d - c) ** 2;
  return { Icr: I, c };
}

/** fr = 0.62 λ √f'c (C.9-10). */
export const moduloRotura = (fc: number): number => FR_COEF * Math.sqrt(fc);

/** Mcr = fr Ig / yt (C.9-9). yt medido desde el eje centroidal a la fibra en tracción. */
export function momentoFisuracion(f: Franja[], fc: number, traccionAbajo = true): number {
  const yc = centroideFranjas(f);
  const yt = traccionAbajo ? alturaFranjas(f) - yc : yc;
  return (moduloRotura(fc) * inerciaBruta(f)) / yt;
}

/** Ie de Branson (C.9-8), sin exceder Ig. */
export function inerciaEfectiva(Mcr: number, Ma: number, Ig: number, Icr: number): number {
  const M = Math.abs(Ma);
  if (M <= Mcr) return Ig;
  const r = (Mcr / M) ** 3;
  return Math.min(Ig, r * Ig + (1 - r) * Icr);
}

/** λΔ = ξ/(1 + 50ρ') (C.9-11). */
export const factorLargoPlazo = (xi: number, rhoP: number): number => xi / (1 + LAMBDA_DELTA_COEF * rhoP);

export { areaFranjas };
