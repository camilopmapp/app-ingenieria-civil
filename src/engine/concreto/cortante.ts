/** Cortante en vigas (NSR-10 C.11). Unidades: N, mm, MPa. Concreto de peso normal (λ = 1). */
import {
  AV_MIN,
  FYT_MAX_CORTANTE,
  PHI,
  RAIZ_FC_MAX,
  S_MAX_CORTANTE,
  VC_COEF,
  VS_MAX_COEF,
  VU_SIN_ESTRIBOS,
} from '../norma/nsr10/concreto';
import { n, type Traza } from '../traza';

export const raizFc = (fc: number): number => Math.min(Math.sqrt(fc), RAIZ_FC_MAX);

export interface DisenoCortante {
  Vc: number;
  phiVc: number;
  Vs: number;
  /** Separación requerida por resistencia (mm); Infinity si no se requiere. */
  sReq: number;
  sMax: number;
  sAvMin: number;
  /** Separación de diseño redondeada (múltiplo de 25 mm). */
  s: number;
  requiereEstribos: boolean;
  VsMax: number;
  phiVnMin: number;
}

/**
 * Diseño de estribos verticales para Vu (en la sección crítica). Av = área de todas las ramas.
 * phi: 0.75 (C.9.3.2.3) o 0.60 en elementos sísmicos (C.9.3.4).
 */
export function disenarCortante(
  t: Traza,
  p: {
    Vu: number;
    bw: number;
    d: number;
    fc: number;
    fyt: number;
    Av: number;
    phi?: number;
    h?: number;
    sRedondeo?: number;
  },
): DisenoCortante {
  const phi = p.phi ?? PHI.cortante;
  const fyt = Math.min(p.fyt, FYT_MAX_CORTANTE);
  if (p.fyt > FYT_MAX_CORTANTE) t.nota(`Se limita fyt a ${FYT_MAX_CORTANTE} MPa.`, 'NSR-10 C.11.4.2');
  const rfc = raizFc(p.fc);
  const Vu = Math.abs(p.Vu);
  const Vc = VC_COEF * rfc * p.bw * p.d;
  t.valor(
    'Resistencia del concreto',
    Vc / 1e3,
    'kN',
    "V_c = 0.17\\lambda\\sqrt{f'_c}\\,b_w d",
    `0.17\\cdot\\sqrt{${n(p.fc)}}\\cdot${n(p.bw)}\\cdot${n(p.d)}`,
    'NSR-10 C.11.2.1.1',
  );
  const phiVc = phi * Vc;
  const VsMax = VS_MAX_COEF * rfc * p.bw * p.d;
  const Vs = Math.max(0, Vu / phi - Vc);
  t.valor(
    'Cortante a resistir con estribos',
    Vs / 1e3,
    'kN',
    'V_s = V_u/\\phi - V_c',
    `${n(Vu / 1e3)}/${n(phi, 2)} - ${n(Vc / 1e3)}`,
    'NSR-10 C.11.1.1',
  );
  t.verificar(
    "Vs ≤ 0.66√f'c bw d (dimensiones de la sección)",
    Vs / 1e3,
    '<=',
    VsMax / 1e3,
    'kN',
    'NSR-10 C.11.4.7.9',
  );
  const sReq = Vs > 0 ? (p.Av * fyt * p.d) / Vs : Infinity;
  if (Vs > 0)
    t.valor(
      'Separación requerida por resistencia',
      sReq,
      'mm',
      's = \\frac{A_v f_{yt} d}{V_s}',
      `\\frac{${n(p.Av)}\\cdot${n(fyt)}\\cdot${n(p.d)}}{${n(Vs)}}`,
      'NSR-10 C.11.4.7.2',
    );
  const reducido = Vs > S_MAX_CORTANTE.limiteVs * rfc * p.bw * p.d;
  const sMax = Math.min(p.d * S_MAX_CORTANTE.fraccionD, S_MAX_CORTANTE.maximo) * (reducido ? 0.5 : 1);
  t.valor(
    'Separación máxima',
    sMax,
    'mm',
    reducido ? 's_{max} = \\min(d/4, 300)' : 's_{max} = \\min(d/2, 600)',
    undefined,
    reducido ? 'NSR-10 C.11.4.5.3' : 'NSR-10 C.11.4.5.1',
  );
  const sAvMin = (p.Av * fyt) / Math.max(AV_MIN.coef * Math.sqrt(p.fc) * p.bw, AV_MIN.minimo * p.bw);
  t.valor(
    'Separación que da Av,mín',
    sAvMin,
    'mm',
    "s = \\frac{A_v f_{yt}}{\\max(0.062\\sqrt{f'_c}b_w,\\ 0.35 b_w)}",
    undefined,
    'NSR-10 C.11.4.6.3',
  );
  const requiereEstribos = Vu > VU_SIN_ESTRIBOS * phiVc;
  if (!requiereEstribos)
    t.nota(
      'Vu ≤ 0.5φVc: no se requiere refuerzo mínimo por cálculo (se colocan estribos de montaje a s máx).',
      'NSR-10 C.11.4.6.1',
    );
  const red = p.sRedondeo ?? 25;
  const sTeo = Math.min(sReq, sMax, sAvMin);
  const s = Math.max(red, Math.floor(sTeo / red) * red);
  t.valor('Separación de diseño', s, 'mm', 's = \\min(s_{req}, s_{max}, s_{A_{v,min}})', undefined);
  const VsProv = (p.Av * fyt * p.d) / s;
  t.verificar(
    'φ(Vc + Vs) ≥ Vu',
    (phi * (Vc + Math.min(VsProv, VsMax))) / 1e3,
    '>=',
    Vu / 1e3,
    'kN',
    'NSR-10 C.11.1.1',
  );
  const phiVnMin =
    phi * (Vc + Math.min((p.Av * fyt * p.d) / Math.floor(Math.min(sMax, sAvMin) / red) / red, VsMax));
  return { Vc, phiVc, Vs, sReq, sMax, sAvMin, s, requiereEstribos, VsMax, phiVnMin };
}
