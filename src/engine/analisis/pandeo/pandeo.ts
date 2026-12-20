/**
 * Módulo 2.9 — Pandeo elástico de columnas (Euler) con longitud efectiva teórica y, para columnas intermedias, la
 * parábola de J. B. Johnson. Es un módulo de mecánica de materiales, no de diseño normativo: para diseñar columnas
 * de acero se usa el Título F de la NSR-10 (fase 3).
 * Referencias: Hibbeler, "Mecánica de materiales", cap. 13; Beer y Johnston, "Mecánica de materiales", cap. 10;
 * Timoshenko y Gere, "Theory of Elastic Stability". Unidades: N, mm, MPa.
 */
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

/** Factores de longitud efectiva teóricos (soluciones exactas de la ecuación diferencial de la elástica). */
export const K_TEORICO = {
  'articulada-articulada': 1,
  'empotrada-libre': 2,
  'empotrada-articulada': 0.6992,
  'empotrada-empotrada': 0.5,
} as const;
export type Extremos = keyof typeof K_TEORICO | 'personalizado';

export interface EjePandeo {
  I: number;
  L: number;
  extremos: Extremos;
  K: number;
}

export interface EntradaPandeo {
  E: number;
  A: number;
  fy: number;
  ejes: { nombre: string; eje: EjePandeo }[];
  /** Factor de seguridad para la carga admisible (0 = no calcular). */
  FS: number;
  /** Carga de servicio a verificar (N, compresión positiva; 0 = no verificar). */
  P: number;
}

export interface ResultadoEje {
  nombre: string;
  K: number;
  r: number;
  esbeltez: number;
  Pcr: number;
  sigmaCr: number;
  modo: 'Euler' | 'Johnson';
  Pcrit: number;
}

export interface ValoresPandeo {
  Cc: number;
  ejes: ResultadoEje[];
  gobierna: ResultadoEje;
  Padm: number;
}

export function factorK(e: EjePandeo): number {
  return e.extremos === 'personalizado' ? e.K : K_TEORICO[e.extremos];
}

/** Esfuerzo crítico: Euler si KL/r ≥ Cc; parábola de Johnson si KL/r < Cc, con Cc = √(2π²E/fy). */
export function esfuerzoCritico(
  E: number,
  fy: number,
  esbeltez: number,
): { sigma: number; modo: 'Euler' | 'Johnson' } {
  const Cc = Math.sqrt((2 * Math.PI ** 2 * E) / fy);
  if (esbeltez >= Cc) return { sigma: (Math.PI ** 2 * E) / esbeltez ** 2, modo: 'Euler' };
  return { sigma: fy * (1 - esbeltez ** 2 / (2 * Cc ** 2)), modo: 'Johnson' };
}

export function calcularPandeo(e: EntradaPandeo): Resultado<ValoresPandeo> {
  const v = new Validador();
  v.rango(e.E, 'Módulo de elasticidad E', 1, 1e6, 'MPa').rango(e.A, 'Área A', 1e-3, 1e9, 'mm²');
  v.rango(e.fy, 'Esfuerzo de fluencia fy', 1, 5000, 'MPa');
  v.condicion(e.ejes.length > 0, 'Defina al menos un eje de pandeo.');
  e.ejes.forEach(({ nombre, eje }) => {
    v.rango(eje.I, `I (${nombre})`, 1e-6, 1e15, 'mm⁴').rango(eje.L, `L (${nombre})`, 1, 1e6, 'mm');
    if (eje.extremos === 'personalizado') v.rango(eje.K, `K (${nombre})`, 0.1, 10, '');
  });
  v.condicion(
    e.FS === 0 || e.FS >= 1,
    'El factor de seguridad debe ser mayor o igual que 1 (o 0 para no calcular la carga admisible).',
  );
  v.lanzar();
  const t = new Traza();
  const Cc = Math.sqrt((2 * Math.PI ** 2 * e.E) / e.fy);
  t.seccion('Límite de aplicación de Euler', 'Hibbeler, Mecánica de materiales, cap. 13');
  t.valor(
    'Esbeltez de transición (σcr = fy/2)',
    Cc,
    '',
    'C_c = \\sqrt{\\frac{2\\pi^2 E}{f_y}}',
    `\\sqrt{\\frac{2\\pi^2\\cdot${n(e.E)}}{${n(e.fy)}}}`,
  );
  const ejes: ResultadoEje[] = e.ejes.map(({ nombre, eje }) => {
    t.seccion(`Pandeo alrededor del eje ${nombre}`, 'Euler (1744)');
    const K = t.valor(
      `Factor de longitud efectiva (${eje.extremos === 'personalizado' ? 'definido por el usuario' : eje.extremos})`,
      factorK(eje),
      '',
      'K',
    );
    const r = t.valor(
      'Radio de giro',
      Math.sqrt(eje.I / e.A),
      'mm',
      'r = \\sqrt{I/A}',
      `\\sqrt{${n(eje.I)}/${n(e.A)}}`,
    );
    const esb = t.valor(
      'Esbeltez',
      (K * eje.L) / r,
      '',
      '\\lambda = KL/r',
      `${n(K, 4)}\\cdot${n(eje.L)}/${n(r)}`,
    );
    const Pcr =
      t.valor(
        'Carga crítica de Euler',
        (Math.PI ** 2 * e.E * eje.I) / (K * eje.L) ** 2 / 1e3,
        'kN',
        'P_{cr} = \\frac{\\pi^2 EI}{(KL)^2}',
        `\\frac{\\pi^2\\cdot${n(e.E)}\\cdot${n(eje.I)}}{(${n(K, 4)}\\cdot${n(eje.L)})^2}`,
      ) * 1e3;
    const sc = esfuerzoCritico(e.E, e.fy, esb);
    t.valor(
      sc.modo === 'Euler'
        ? 'Esfuerzo crítico (Euler, λ ≥ Cc)'
        : 'Esfuerzo crítico (columna intermedia, parábola de Johnson, λ < Cc)',
      sc.sigma,
      'MPa',
      sc.modo === 'Euler'
        ? '\\sigma_{cr} = \\frac{\\pi^2 E}{\\lambda^2}'
        : '\\sigma_{cr} = f_y\\left(1 - \\frac{\\lambda^2}{2C_c^2}\\right)',
    );
    if (sc.modo === 'Johnson')
      t.nota(
        'La carga de Euler supera el rango elástico: se usa la parábola de Johnson para la carga crítica.',
      );
    return { nombre, K, r, esbeltez: esb, Pcr, sigmaCr: sc.sigma, modo: sc.modo, Pcrit: sc.sigma * e.A };
  });
  const gobierna = ejes.reduce((b, x) => (x.Pcrit < b.Pcrit ? x : b), ejes[0]);
  t.seccion('Resultado');
  t.valor(
    `Carga crítica que gobierna (eje ${gobierna.nombre})`,
    gobierna.Pcrit / 1e3,
    'kN',
    'P_{crit} = \\sigma_{cr}A',
  );
  let Padm = 0;
  if (e.FS > 0) {
    Padm =
      t.valor(
        'Carga admisible',
        gobierna.Pcrit / e.FS / 1e3,
        'kN',
        'P_{adm} = P_{crit}/FS',
        `${n(gobierna.Pcrit / 1e3)}/${n(e.FS)}`,
      ) * 1e3;
    if (e.P > 0) t.verificar('Carga aplicada ≤ carga admisible', e.P / 1e3, '<=', Padm / 1e3, 'kN');
  } else if (e.P > 0)
    t.verificar('Carga aplicada ≤ carga crítica', e.P / 1e3, '<=', gobierna.Pcrit / 1e3, 'kN');
  return t.resultado({ Cc, ejes, gobierna, Padm });
}
