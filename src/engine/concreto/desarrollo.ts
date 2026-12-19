/** Longitudes de desarrollo (NSR-10 C.12). Concreto de peso normal (λ = 1), barras sin recubrimiento epóxico. */
import { LD, LDH } from '../norma/nsr10/concreto';
import { barra } from '../norma/nsr10/barras';
import { n, type Traza } from '../traza';
import { raizFc } from './cortante';

/**
 * ℓd por la expresión general C.12.2.3 (ec. C.12-1), con (cb + Ktr)/db ≤ 2.5.
 * cb: menor entre recubrimiento al centro de la barra y la mitad de la separación centro a centro.
 */
export function longitudDesarrollo(
  p: { numero: number; fc: number; fy: number; superior: boolean; cb: number; Ktr?: number },
  t?: Traza,
): number {
  const b = barra(p.numero);
  const psiT = p.superior ? LD.psiT_superior : 1;
  const psiE = 1;
  const psiS = p.numero <= 6 ? LD.psiS_pequenas : 1;
  const conf = Math.min(LD.confinamientoMax, (p.cb + (p.Ktr ?? 0)) / b.db);
  const ld = Math.max(
    LD.minimo,
    ((p.fy * psiT * psiE * psiS) / (LD.divisorGeneral * raizFc(p.fc) * conf)) * b.db,
  );
  t?.valor(
    `Longitud de desarrollo ${b.id} ${p.superior ? '(barra superior)' : ''}`,
    ld,
    'mm',
    "\\ell_d = \\frac{f_y\\psi_t\\psi_e\\psi_s}{1.1\\lambda\\sqrt{f'_c}\\left(\\frac{c_b+K_{tr}}{d_b}\\right)}d_b \\ge 300",
    `\\frac{${n(p.fy)}\\cdot${n(psiT)}\\cdot1\\cdot${n(psiS)}}{1.1\\sqrt{${n(p.fc)}}\\cdot${n(conf)}}\\cdot${n(b.db)}`,
    'NSR-10 C.12.2.3',
  );
  return ld;
}

/** ℓdh de gancho estándar (C.12.5.2), sin factores de reducción de C.12.5.3. */
export function longitudGancho(p: { numero: number; fc: number; fy: number }, t?: Traza): number {
  const b = barra(p.numero);
  const ldh = Math.max(LDH.minDb * b.db, LDH.minimo, ((LDH.coef * p.fy) / raizFc(p.fc)) * b.db);
  t?.valor(
    `Longitud de desarrollo con gancho ${b.id}`,
    ldh,
    'mm',
    "\\ell_{dh} = \\frac{0.24\\psi_e f_y}{\\lambda\\sqrt{f'_c}}d_b \\ge \\max(8d_b, 150)",
    `\\frac{0.24\\cdot${n(p.fy)}}{\\sqrt{${n(p.fc)}}}\\cdot${n(b.db)}`,
    'NSR-10 C.12.5.2',
  );
  return ldh;
}
