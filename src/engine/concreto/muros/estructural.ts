/**
 * Módulo 3.14 — Muros estructurales de concreto reforzado (sección rectangular en el plano).
 * Flexo-compresión con el diagrama de interacción por compatibilidad de deformaciones (C.10.2, C.10.3, C.21.9.5),
 * cortante en el plano (C.11.9 para DMI; C.21.9.4 para DES y DMO, con φ de C.9.3.4(a)), cuantías mínimas
 * (C.14.3, C.11.9.9, C.21.9.2) y elementos de borde (C.21.9.6, con las modificaciones de C.21.4.4 para DMO).
 * Ejes: la longitud ℓw es la dirección de flexión; la fibra 0 es el extremo comprimido. Unidades: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import { PHI, PHI_CORTANTE_SISMICO, PN_MAX, RECUBRIMIENTO } from '../../norma/nsr10/concreto';
import {
  CONFINAMIENTO_BORDE,
  CORTANTE_MURO,
  MURO_SISMICO,
  SEPARACION_MURO,
  cuantiaHorizontalMuro,
  cuantiaVerticalMuro,
} from '../../norma/nsr10/muros';
import { ALFA_BLOQUE } from '../../norma/nsr10/concreto';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { estado, phiFlexion, rectangulo, type Capa } from '../seccion';

export type DisipacionMuro = 'DMI' | 'DMO' | 'DES';
export type MetodoBorde = 'desplazamiento' | 'esfuerzos';

export interface CargaMuro {
  Pu: number;
  Mu: number;
  Vu: number;
}

export interface EntradaMuroEstructural {
  lw: number;
  h: number;
  hw: number;
  fc: number;
  fy: number;
  disipacion: DisipacionMuro;
  /** Barras longitudinales concentradas en cada extremo (número par, dos por fila) en la longitud lb */
  nBorde: number;
  barraBorde: number;
  lb: number;
  estriboBorde: number;
  /** Alma */
  barraVertical: number;
  sVertical: number;
  capas: 1 | 2;
  barraHorizontal: number;
  sHorizontal: number;
  /** Desplazamiento de diseño en la parte superior del muro (C.21.9.6.2), mm */
  deltaU: number;
  metodoBorde: MetodoBorde;
  cargas: CargaMuro[];
}

export const muroEstructuralPorDefecto: EntradaMuroEstructural = {
  lw: 4000,
  h: 250,
  hw: 15000,
  fc: 28,
  fy: 420,
  disipacion: 'DES',
  nBorde: 8,
  barraBorde: 6,
  lb: 500,
  estriboBorde: 3,
  barraVertical: 4,
  sVertical: 300,
  capas: 2,
  barraHorizontal: 4,
  sHorizontal: 250,
  deltaU: 90,
  metodoBorde: 'desplazamiento',
  cargas: [
    { Pu: 3000e3, Mu: 4500e6, Vu: 800e3 },
    { Pu: 1200e3, Mu: 4500e6, Vu: 800e3 },
  ],
};

export interface PuntoMuro {
  c: number;
  Pn: number;
  Mn: number;
  phi: number;
}

export interface VerificacionCargaMuro {
  Pu: number;
  Mu: number;
  Vu: number;
  phiMn: number;
  Mn: number;
  c: number;
  razonFlexion: number;
  phiV: number;
  phiVn: number;
  bordeRequerido: boolean;
  cLimite: number;
  sigma: number;
}

export interface ValoresMuroEstructural {
  capas: Capa[];
  curva: PuntoMuro[];
  Po: number;
  phiPnMax: number;
  rhoL: number;
  rhoT: number;
  rhoBorde: number;
  cargas: VerificacionCargaMuro[];
  bordeRequerido: boolean;
  extensionBorde: number;
  alturaBorde: number;
  sBorde: number;
  cantidades: CantidadesObra;
}

export function validarMuroEstructural(e: EntradaMuroEstructural): void {
  const v = new Validador();
  v.rango(e.lw, 'Longitud del muro ℓw', 600, 30000, 'mm').rango(e.h, 'Espesor', 100, 1000, 'mm');
  v.rango(e.hw, 'Altura total hw', 1000, 250000, 'mm');
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.entero(e.nBorde, 'Barras de borde por extremo', 2, 40);
  v.condicion(e.nBorde % 2 === 0, 'Las barras de borde se colocan en filas de dos: use un número par.');
  v.rango(e.lb, 'Longitud de la zona de borde', 100, e.lw / 2, 'mm');
  v.rango(e.sVertical, 'Separación vertical del alma', 75, 1000, 'mm');
  v.rango(e.sHorizontal, 'Separación horizontal', 75, 1000, 'mm');
  v.rango(e.deltaU, 'Desplazamiento de diseño δu', 0, e.hw / 10, 'mm');
  v.condicion(e.cargas.length > 0, 'Ingrese al menos una combinación de carga.');
  e.cargas.forEach((c, k) => {
    v.rango(c.Pu, `Carga ${k + 1}: Pu`, -1e9, 1e10, 'N');
    v.rango(c.Mu, `Carga ${k + 1}: Mu`, 0, 1e13, 'N·mm');
    v.rango(c.Vu, `Carga ${k + 1}: Vu`, 0, 1e9, 'N');
  });
  v.lanzar();
}

/** Capas de acero: barras de borde en filas de dos en cada extremo y barras del alma repartidas entre las zonas. */
export function capasMuro(e: EntradaMuroEstructural): Capa[] {
  const dbB = barra(e.barraBorde).db;
  const y0 = RECUBRIMIENTO.interiorVigasColumnas + barra(e.estriboBorde).db + dbB / 2;
  const filas = e.nBorde / 2;
  const AbB = barra(e.barraBorde).area;
  const capas: Capa[] = [];
  for (let k = 0; k < filas; k++) {
    const y = filas === 1 ? y0 : y0 + ((e.lb - 2 * y0) * k) / (filas - 1);
    capas.push({ y, As: 2 * AbB });
    capas.push({ y: e.lw - y, As: 2 * AbB });
  }
  const libre = e.lw - 2 * e.lb;
  const nAlma = Math.max(0, Math.round(libre / e.sVertical) - 1);
  const AbV = barra(e.barraVertical).area;
  for (let k = 1; k <= nAlma; k++) capas.push({ y: e.lb + (libre * k) / (nAlma + 1), As: e.capas * AbV });
  return capas.sort((a, b) => a.y - b.y);
}

export function calcularMuroEstructural(e: EntradaMuroEstructural): Resultado<ValoresMuroEstructural> {
  validarMuroEstructural(e);
  const t = new Traza();
  const sism = e.disipacion !== 'DMI';
  const raiz = raizFc(e.fc);
  const Acv = e.h * e.lw;
  const capas = capasMuro(e);
  const Ast = capas.reduce((s, c) => s + c.As, 0);
  const AbV = barra(e.barraVertical).area;
  const AbH = barra(e.barraHorizontal).area;
  const rhoL = (e.capas * AbV) / (e.h * e.sVertical);
  const rhoT = (e.capas * AbH) / (e.h * e.sHorizontal);
  const AsBorde = e.nBorde * barra(e.barraBorde).area;
  const rhoBorde = AsBorde / (e.h * e.lb);
  const relH = e.hw / e.lw;

  t.seccion('Sección y refuerzo', 'NSR-10 C.21.9.5 y C.10.2');
  t.valor('Área bruta del alma', Acv / 1e6, 'm²', 'A_{cv} = h\\,\\ell_w', `${n(e.h)}\\cdot${n(e.lw)}`);
  t.valor(
    'Cuantía vertical del alma',
    rhoL,
    '',
    '\\rho_\\ell = \\frac{n_c A_b}{h\\,s_v}',
    `\\frac{${e.capas}\\cdot${n(AbV, 1)}}{${n(e.h)}\\cdot${n(e.sVertical)}}`,
  );
  t.valor(
    'Cuantía horizontal',
    rhoT,
    '',
    '\\rho_t = \\frac{n_c A_b}{h\\,s_h}',
    `\\frac{${e.capas}\\cdot${n(AbH, 1)}}{${n(e.h)}\\cdot${n(e.sHorizontal)}}`,
  );
  t.valor(
    'Acero longitudinal total',
    Ast,
    'mm²',
    'A_{st}',
    `${e.nBorde}\\times2\\ ${barra(e.barraBorde).id} + \\text{alma}`,
  );

  // Diagrama de interacción
  const f = rectangulo(e.h, e.lw);
  const Po = ALFA_BLOQUE * e.fc * (Acv - Ast) + e.fy * Ast;
  const phiPnMax = PN_MAX.estribos * PHI.compresionOtros * Po;
  const yRef = e.lw / 2;
  const curva: PuntoMuro[] = [];
  const dt = Math.max(...capas.map((c) => c.y));
  for (let k = 0; k <= 160; k++) {
    const c = dt * 0.005 * Math.pow((8 * e.lw) / (dt * 0.005), k / 160);
    const s = estado(f, capas, e.fc, e.fy, c, yRef);
    curva.push({ c, Pn: s.P, Mn: s.M, phi: phiFlexion(s.epsT, e.fy) });
  }
  t.valor(
    'Resistencia axial máxima de diseño',
    phiPnMax / 1e3,
    'kN',
    `\\phi P_{n,max} = ${PN_MAX.estribos}\\phi[0.85f'_c(A_g - A_{st}) + f_yA_{st}]`,
    `${PN_MAX.estribos}\\cdot${PHI.compresionOtros}\\cdot${n(Po / 1e3, 0)}`,
    'NSR-10 C.10.3.6.2',
  );
  /** Estado nominal para Pu (bisección sobre c): Mn, c y φ. */
  const paraP = (Pu: number) => {
    let lo = 1e-3 * dt;
    let hi = 8 * e.lw;
    const P = (c: number) => estado(f, capas, e.fc, e.fy, c, yRef).P;
    if (Pu <= P(lo)) return estado(f, capas, e.fc, e.fy, lo, yRef);
    if (Pu >= P(hi)) return estado(f, capas, e.fc, e.fy, hi, yRef);
    for (let i = 0; i < 80; i++) {
      const m = (lo + hi) / 2;
      if (P(m) < Pu) lo = m;
      else hi = m;
    }
    return estado(f, capas, e.fc, e.fy, (lo + hi) / 2, yRef);
  };
  /** φMn para Pu en la curva de diseño (φ variable): bisección sobre φPn(c) = Pu. */
  const phiMnPara = (Pu: number) => {
    if (Pu > phiPnMax) return 0;
    for (let k = 1; k < curva.length; k++) {
      const a = curva[k - 1];
      const b = curva[k];
      const pa = a.phi * a.Pn;
      const pb = b.phi * b.Pn;
      if ((pa - Pu) * (pb - Pu) <= 0 && pa !== pb) {
        const s = (Pu - pa) / (pb - pa);
        return a.phi * a.Mn + s * (b.phi * b.Mn - a.phi * a.Mn);
      }
    }
    return 0;
  };

  // Cuantías mínimas
  const VuMax = Math.max(...e.cargas.map((c) => c.Vu));
  if (sism) {
    t.seccion('Cuantías y separaciones del alma', 'NSR-10 C.21.9.2');
    const reducido = VuMax <= MURO_SISMICO.vuReducido * Acv * raiz;
    t.valor(
      'Límite para usar las cuantías de C.14.3',
      (MURO_SISMICO.vuReducido * Acv * raiz) / 1e3,
      'kN',
      "0.083A_{cv}\\lambda\\sqrt{f'_c}",
      `0.083\\cdot${n(Acv, 0)}\\sqrt{${n(e.fc)}}`,
      'NSR-10 C.21.9.2.1',
    );
    const minL = reducido ? cuantiaVerticalMuro(e.barraVertical, e.fy) : MURO_SISMICO.rhoMin;
    const minT = reducido ? cuantiaHorizontalMuro(e.barraHorizontal, e.fy) : MURO_SISMICO.rhoMin;
    t.verificar(
      'Cuantía vertical ρℓ ≥ mínima',
      rhoL,
      '>=',
      minL,
      '',
      reducido ? 'NSR-10 C.14.3.2' : 'NSR-10 C.21.9.2.1',
    );
    t.verificar(
      'Cuantía horizontal ρt ≥ mínima',
      rhoT,
      '>=',
      minT,
      '',
      reducido ? 'NSR-10 C.14.3.3' : 'NSR-10 C.21.9.2.1',
    );
    const sMax = Math.min(MURO_SISMICO.separacionMax, SEPARACION_MURO.factorH * e.h);
    t.verificar('Separación vertical', e.sVertical, '<=', sMax, 'mm', 'NSR-10 C.21.9.2.1 y C.14.3.5');
    t.verificar('Separación horizontal', e.sHorizontal, '<=', sMax, 'mm', 'NSR-10 C.21.9.2.1 y C.14.3.5');
    if (VuMax > MURO_SISMICO.vuDosCapas * Acv * raiz)
      t.verificar("Dos capas de refuerzo (Vu > 0.17Acv√f'c)", e.capas, '>=', 2, '', 'NSR-10 C.21.9.2.3');
    if (relH <= MURO_SISMICO.relRhoL)
      t.verificar('ρℓ ≥ ρt (hw/ℓw ≤ 2.0)', rhoL, '>=', rhoT, '', 'NSR-10 C.21.9.4.3');
  } else {
    t.seccion('Cuantías y separaciones del alma', 'NSR-10 C.14.3 y C.11.9.9');
    t.verificar(
      'Separación vertical',
      e.sVertical,
      '<=',
      Math.min(
        e.lw / CORTANTE_MURO.sVertical.divLw,
        CORTANTE_MURO.sVertical.factorH * e.h,
        CORTANTE_MURO.sVertical.maximo,
      ),
      'mm',
      'NSR-10 C.11.9.9.5 y C.14.3.5',
    );
    t.verificar(
      'Separación horizontal',
      e.sHorizontal,
      '<=',
      Math.min(
        e.lw / CORTANTE_MURO.sHorizontal.divLw,
        CORTANTE_MURO.sHorizontal.factorH * e.h,
        CORTANTE_MURO.sHorizontal.maximo,
      ),
      'mm',
      'NSR-10 C.11.9.9.3 y C.14.3.5',
    );
  }

  // Verificaciones por carga
  const verifs: VerificacionCargaMuro[] = [];
  const derivaMin = e.disipacion === 'DMO' ? MURO_SISMICO.derivaMin.DMO : MURO_SISMICO.derivaMin.DES;
  const deriva = Math.max(e.deltaU / e.hw, derivaMin);
  const cLimite = e.lw / (MURO_SISMICO.divisorC * deriva);
  const fBorde = e.disipacion === 'DMO' ? MURO_SISMICO.esfuerzoBorde.DMO : MURO_SISMICO.esfuerzoBorde.DES;
  let bordeRequerido = false;
  let cMax = 0;
  let alturaBorde = 0;
  e.cargas.forEach((q, k) => {
    t.seccion(
      `Combinación ${k + 1}: Pu = ${n(q.Pu / 1e3, 0)} kN, Mu = ${n(q.Mu / 1e6, 0)} kN·m, Vu = ${n(q.Vu / 1e3, 0)} kN`,
      'NSR-10 C.21.9',
    );
    t.verificar('Pu ≤ φPn,max', q.Pu / 1e3, '<=', phiPnMax / 1e3, 'kN', 'NSR-10 C.10.3.6.2');
    const phiMn = phiMnPara(q.Pu);
    t.verificar('Mu ≤ φMn (para Pu)', q.Mu / 1e6, '<=', phiMn / 1e6, 'kN·m', 'NSR-10 C.10.2 y C.21.9.5.1');
    const nom = paraP(q.Pu);
    const Mn = nom.M;
    // Cortante
    let phiV = PHI.cortante;
    let Vn: number;
    if (sism) {
      const ac =
        relH <= MURO_SISMICO.alfaC.relBajo
          ? MURO_SISMICO.alfaC.bajo
          : relH >= MURO_SISMICO.alfaC.relAlto
            ? MURO_SISMICO.alfaC.alto
            : MURO_SISMICO.alfaC.bajo +
              ((MURO_SISMICO.alfaC.alto - MURO_SISMICO.alfaC.bajo) * (relH - MURO_SISMICO.alfaC.relBajo)) /
                (MURO_SISMICO.alfaC.relAlto - MURO_SISMICO.alfaC.relBajo);
      const Vn10 = Acv * (ac * raiz + rhoT * e.fy);
      const VnMax = MURO_SISMICO.vnMax * Acv * raiz;
      Vn = Math.min(Vn10, VnMax);
      t.valor(
        'Resistencia nominal a cortante',
        Vn / 1e3,
        'kN',
        "V_n = A_{cv}(\\alpha_c\\lambda\\sqrt{f'_c} + \\rho_t f_y) \\le 0.83A_{cv}\\sqrt{f'_c}",
        `${n(Acv, 0)}(${n(ac, 3)}\\sqrt{${n(e.fc)}} + ${n(rhoT, 5)}\\cdot${n(e.fy)})`,
        'NSR-10 C.21-10 y C.21.9.4.4',
      );
      const VMn = q.Mu > 0 ? (q.Vu * Mn) / q.Mu : Infinity;
      if (Vn < VMn) phiV = PHI_CORTANTE_SISMICO;
      t.valor(
        'φ para cortante',
        phiV,
        '',
        'V_n < V_u M_n/M_u \\Rightarrow \\phi = 0.60',
        `V_n = ${n(Vn / 1e3, 0)};\\ V_u M_n/M_u = ${n(VMn / 1e3, 0)}\\ \\text{kN}`,
        'NSR-10 C.9.3.4(a)',
      );
    } else {
      const d = CORTANTE_MURO.fraccionD * e.lw;
      const Vc27 = CORTANTE_MURO.vc27 * raiz * e.h * d + (q.Pu * d) / (4 * e.lw);
      const Mc = Math.max(0, q.Mu - q.Vu * Math.min(e.lw / 2, e.hw / 2));
      const den = q.Vu > 0 ? Mc / q.Vu - e.lw / 2 : -1;
      const Vc28 =
        den > 0
          ? (CORTANTE_MURO.vc28a * raiz +
              (e.lw * (CORTANTE_MURO.vc28b * raiz + (CORTANTE_MURO.vc28c * q.Pu) / (e.lw * e.h))) / den) *
            e.h *
            d
          : Infinity;
      const Vc = Math.max(0, Math.min(Vc27, Vc28));
      t.valor(
        'Resistencia del concreto',
        Vc / 1e3,
        'kN',
        "V_c = \\min\\left(0.27\\lambda\\sqrt{f'_c}hd + \\frac{N_ud}{4\\ell_w},\\ \\left[0.05\\lambda\\sqrt{f'_c} + \\frac{\\ell_w(0.1\\lambda\\sqrt{f'_c} + 0.2N_u/(\\ell_wh))}{M_u/V_u - \\ell_w/2}\\right]hd\\right)",
        `d = 0.8\\ell_w = ${n(d)};\\ C.11\\text{-}27 = ${n(Vc27 / 1e3, 0)},\\ C.11\\text{-}28 = ${Number.isFinite(Vc28) ? n(Vc28 / 1e3, 0) : '\\text{no aplica}'}\\ \\text{kN}`,
        'NSR-10 C.11.9.6 y C.11.9.7',
      );
      const Vs = (e.capas * AbH * e.fy * d) / e.sHorizontal;
      Vn = Math.min(Vc + Vs, CORTANTE_MURO.vnMax * raiz * e.h * d);
      t.valor(
        'Resistencia nominal',
        Vn / 1e3,
        'kN',
        "V_n = V_c + \\frac{A_vf_yd}{s} \\le 0.83\\sqrt{f'_c}hd",
        `${n(Vc / 1e3, 0)} + ${n(Vs / 1e3, 0)}`,
        'NSR-10 C.11.9.3 y C.11-29',
      );
      if (q.Vu >= CORTANTE_MURO.fraccionPhiVc * PHI.cortante * Vc) {
        t.verificar('ρt ≥ 0.0025 (Vu ≥ 0.5φVc)', rhoT, '>=', CORTANTE_MURO.rhoMin, '', 'NSR-10 C.11.9.9.2');
        const rl =
          CORTANTE_MURO.rhoMin +
          CORTANTE_MURO.c30a * (CORTANTE_MURO.c30b - relH) * (rhoT - CORTANTE_MURO.rhoMin);
        t.verificar(
          'ρℓ ≥ mínimo de C.11-30',
          rhoL,
          '>=',
          Math.max(CORTANTE_MURO.rhoMin, Math.min(rl, rhoT)),
          '',
          'NSR-10 C.11.9.9.4',
        );
      } else {
        t.verificar(
          'ρℓ ≥ mínimo de muros',
          rhoL,
          '>=',
          cuantiaVerticalMuro(e.barraVertical, e.fy),
          '',
          'NSR-10 C.14.3.2',
        );
        t.verificar(
          'ρt ≥ mínimo de muros',
          rhoT,
          '>=',
          cuantiaHorizontalMuro(e.barraHorizontal, e.fy),
          '',
          'NSR-10 C.14.3.3',
        );
      }
    }
    t.verificar(
      'Vu ≤ φVn',
      q.Vu / 1e3,
      '<=',
      (phiV * Vn) / 1e3,
      'kN',
      sism ? 'NSR-10 C.21.9.4.1' : 'NSR-10 C.11.9.2',
    );
    // Elementos de borde
    const sigma = q.Pu / Acv + (6 * q.Mu) / (e.h * e.lw ** 2);
    let req = false;
    if (sism) {
      if (e.metodoBorde === 'desplazamiento') {
        req = nom.c >= cLimite;
        t.valor(
          'Profundidad del eje neutro para Pu y Mn',
          nom.c,
          'mm',
          'c',
          `\\text{límite } \\frac{\\ell_w}{600(\\delta_u/h_w)} = \\frac{${n(e.lw)}}{600\\cdot${n(deriva, 4)}} = ${n(cLimite, 0)}`,
          e.disipacion === 'DMO' ? 'NSR-10 C.21-11 y C.21.4.4.1' : 'NSR-10 C.21-11',
        );
      } else {
        req = sigma > fBorde * e.fc;
        t.valor(
          'Esfuerzo de compresión en la fibra extrema (sección bruta)',
          sigma,
          'MPa',
          '\\sigma = \\frac{P_u}{A_g} + \\frac{M_u\\,\\ell_w/2}{I_g}',
          `\\text{límite } ${fBorde}f'_c = ${n(fBorde * e.fc, 2)}`,
          e.disipacion === 'DMO' ? 'NSR-10 C.21.4.4.2' : 'NSR-10 C.21.9.6.3',
        );
      }
      if (req) {
        bordeRequerido = true;
        cMax = Math.max(cMax, nom.c);
        alturaBorde = Math.max(alturaBorde, e.lw, q.Vu > 0 ? q.Mu / (4 * q.Vu) : 0);
      }
      t.nota(
        req
          ? 'Se requieren elementos especiales de borde para esta combinación.'
          : 'No se requieren elementos especiales de borde para esta combinación.',
      );
    }
    verifs.push({
      Pu: q.Pu,
      Mu: q.Mu,
      Vu: q.Vu,
      phiMn,
      Mn,
      c: nom.c,
      razonFlexion: phiMn > 0 ? q.Mu / phiMn : Infinity,
      phiV,
      phiVn: phiV * Vn,
      bordeRequerido: req,
      cLimite,
      sigma,
    });
  });

  // Elementos de borde: dimensiones y confinamiento
  let extensionBorde = 0;
  let sBorde = 0;
  const dbB = barra(e.barraBorde).db;
  const filas = e.nBorde / 2;
  const hx =
    filas > 1
      ? (e.lb - 2 * (RECUBRIMIENTO.interiorVigasColumnas + barra(e.estriboBorde).db + dbB / 2)) / (filas - 1)
      : e.h;
  if (sism) {
    t.seccion('Elementos de borde', 'NSR-10 C.21.9.6');
    if (bordeRequerido) {
      extensionBorde = Math.max(
        cMax - MURO_SISMICO.extension.fraccionLw * e.lw,
        MURO_SISMICO.extension.fraccionC * cMax,
      );
      t.verificar(
        'Longitud de la zona de borde ≥ max(c − 0.1ℓw, c/2)',
        e.lb,
        '>=',
        extensionBorde,
        'mm',
        'NSR-10 C.21.9.6.4(a)',
      );
      t.valor(
        'Altura mínima del elemento de borde desde la sección crítica',
        alturaBorde,
        'mm',
        '\\max(\\ell_w,\\ M_u/4V_u)',
        undefined,
        'NSR-10 C.21.9.6.2(b)',
      );
      const rec = RECUBRIMIENTO.interiorVigasColumnas;
      const bc1 = e.h - 2 * rec; // a través del espesor
      const bc2 = e.lb - rec; // a lo largo del muro (extremo libre a cara interior del estribo)
      const Ae = barra(e.estriboBorde).area;
      // Ramas perpendiculares a bc1 (a través del espesor): los 2 lados largos del estribo;
      // ramas perpendiculares a bc2 (a lo largo del muro): una por fila de barras (estribo + ganchos suplementarios).
      const ramas1 = 2;
      const ramas2 = Math.max(2, filas);
      const s1 = (ramas1 * Ae * e.fy) / (CONFINAMIENTO_BORDE.coefAsh * bc1 * e.fc);
      const s2 = (ramas2 * Ae * e.fy) / (CONFINAMIENTO_BORDE.coefAsh * bc2 * e.fc);
      const so = Math.min(
        CONFINAMIENTO_BORDE.so.max,
        Math.max(
          CONFINAMIENTO_BORDE.so.min,
          CONFINAMIENTO_BORDE.so.base + (CONFINAMIENTO_BORDE.so.hxRef - hx) / CONFINAMIENTO_BORDE.so.div,
        ),
      );
      sBorde =
        Math.floor(
          Math.min(
            s1,
            s2,
            CONFINAMIENTO_BORDE.fraccionDimension * Math.min(e.h, e.lb),
            CONFINAMIENTO_BORDE.factorDb * dbB,
            so,
          ) / 5,
        ) * 5;
      t.valor(
        `Estribos de confinamiento ${barra(e.estriboBorde).id}: separación máxima`,
        sBorde,
        'mm',
        "s \\le \\min\\left(\\frac{A_{sh}f_{yt}}{0.09b_cf'_c},\\ \\tfrac13 b_{min},\\ 6d_b,\\ s_o\\right)",
        `\\min(${n(s1, 0)},\\ ${n(s2, 0)},\\ ${n(Math.min(e.h, e.lb) / 3, 0)},\\ ${n(6 * dbB, 0)},\\ ${n(so, 0)})`,
        CONFINAMIENTO_BORDE.numeral,
      );
      t.verificar(
        'Separación de estribos de borde ≥ 75 mm (constructiva)',
        sBorde,
        '>=',
        75,
        'mm',
        'NSR-10 C.21.4.4.3 (Decreto 340 de 2012)',
      );
      t.verificar(
        'Separación entre barras arriostradas hx ≤ 350 mm',
        hx,
        '<=',
        350,
        'mm',
        'NSR-10 C.21.6.4.2',
      );
      t.nota(
        'El refuerzo horizontal del alma debe llegar a 150 mm del borde y anclarse dentro del núcleo confinado (C.21.9.6.4(e), Decreto 092 de 2011).',
      );
    } else {
      const lim = MURO_SISMICO.rhoBordeCoef / e.fy;
      t.valor(
        'Cuantía longitudinal en el borde',
        rhoBorde,
        '',
        '\\rho_b = \\frac{A_{s,borde}}{h\\,\\ell_b}',
        `\\text{límite } 2.8/f_y = ${n(lim, 4)}`,
        'NSR-10 C.21.9.6.5(a)',
      );
      if (rhoBorde > lim) {
        sBorde = MURO_SISMICO.sBordeSinElemento;
        t.advertir(
          `ρ en el borde > 2.8/fy: el borde lleva refuerzo transversal según C.21.6.4.2 con separación ≤ ${MURO_SISMICO.sBordeSinElemento} mm (C.21.9.6.5(a)).`,
        );
      }
    }
  }

  // Cantidades (muro completo de altura hw)
  const nAlmaBarras = capas.length - 2 * filas;
  const items: ItemAcero[] = [
    { numero: e.barraBorde, cantidad: 2 * e.nBorde, longitud: e.hw, descripcion: 'Barras de borde' },
    {
      numero: e.barraVertical,
      cantidad: nAlmaBarras * e.capas,
      longitud: e.hw,
      descripcion: `Vertical del alma c/${e.sVertical}`,
    },
    {
      numero: e.barraHorizontal,
      cantidad: e.capas * (Math.ceil(e.hw / e.sHorizontal) + 1),
      longitud: e.lw - 2 * RECUBRIMIENTO.interiorLosasNo11yMenores,
      descripcion: `Horizontal c/${e.sHorizontal}`,
    },
  ];
  if (sBorde > 0) {
    const alto = bordeRequerido ? Math.min(e.hw, alturaBorde) : e.hw;
    const per = 2 * (e.h - 2 * 40 + e.lb - 40) + 24 * barra(e.estriboBorde).db;
    items.push({
      numero: e.estriboBorde,
      cantidad: 2 * (Math.ceil(alto / sBorde) + 1),
      longitud: per,
      descripcion: `Estribos de borde c/${sBorde}`,
    });
  }
  const cant = cantidades(items, e.lw * e.h * e.hw, 2 * e.lw * e.hw);
  t.nota(
    'Las cantidades suponen barras corridas en toda la altura hw, sin empalmes ni cambios de sección en altura.',
  );

  return t.resultado({
    capas,
    curva,
    Po,
    phiPnMax,
    rhoL,
    rhoT,
    rhoBorde,
    cargas: verifs,
    bordeRequerido,
    extensionBorde,
    alturaBorde,
    sBorde,
    cantidades: cant,
  });
}
