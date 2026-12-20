/**
 * Módulo 5.20 — Aforos de caudal en campo. Métodos clásicos de hidrometría, sin valores normativos:
 *  - Sección-velocidad (molinete o correntómetro) por el método de la sección media.
 *  - Flotador: velocidad superficial por un coeficiente de corrección que ingresa el usuario.
 *  - Volumétrico: recipiente de volumen conocido y tiempos de llenado.
 *  - Vertederos de pared delgada: triangular, rectangular (Francis) y trapezoidal Cipolletti.
 * Referencias: ISO 748 (medición de caudal con molinete); Rantz et al. (1982), USGS Water-Supply Paper 2175, cap. 5;
 * Sotelo Ávila, "Hidráulica general", cap. 7 (vertederos); Chow, Maidment y Mays, "Hidrología aplicada", cap. 6.
 * Unidades SI de base: m, s, m/s, m³/s.
 */
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

export const G = 9.80665;

export interface Vertical {
  /** Distancia desde el punto inicial en la orilla (m). */
  x: number;
  /** Profundidad (m). */
  d: number;
  /** Velocidades puntuales a 0.2, 0.6 y 0.8 de la profundidad medida desde la superficie (m/s). */
  v02: number;
  v06: number;
  v08: number;
  /** Velocidad superficial (m/s). */
  vs: number;
}

export type MetodoVertical = '0.6' | '0.2-0.8' | '3-puntos' | 'superficial';
export type MetodoAforo = 'seccion-velocidad' | 'flotador' | 'volumetrico' | 'vertedero';
export type TipoVertedero = 'triangular' | 'rectangular' | 'cipolletti';

export interface EntradaAforo {
  metodo: MetodoAforo;
  verticales: Vertical[];
  metodoVertical: MetodoVertical;
  /** Coeficiente velocidad media / superficial (flotador y método superficial). */
  kSuperficial: number;
  /** Flotador: longitud del tramo (m) y tiempos de recorrido (s). */
  longitudTramo: number;
  tiempos: number[];
  /** Volumétrico: volumen del recipiente (m³) y tiempos de llenado (s), en `tiempos`. */
  volumen: number;
  vertedero: {
    tipo: TipoVertedero;
    /** Carga sobre la cresta o el vértice (m). */
    H: number;
    /** Ancho de cresta (m), rectangular y Cipolletti. */
    L: number;
    /** Contracciones laterales (0, 1 o 2), rectangular. */
    contracciones: 0 | 1 | 2;
    /** Ángulo del vértice (rad), triangular. */
    theta: number;
    /** Coeficiente de descarga, triangular. */
    Cd: number;
  };
}

export interface Segmento {
  x: number;
  d: number;
  ancho: number;
  v: number;
  area: number;
  q: number;
  fraccion: number;
}

export interface SalidaAforo {
  Q: number;
  A?: number;
  V?: number;
  anchoSuperficial?: number;
  segmentos?: Segmento[];
  velocidadSuperficial?: number;
  tiempoMedio?: number;
  /** Coeficiente de variación de los tiempos (adimensional). */
  cvTiempos?: number;
}

/** Velocidad media en la vertical según el número de puntos medidos (Rantz 1982, cap. 5; ISO 748). */
export function velocidadMediaVertical(v: Vertical, metodo: MetodoVertical, k: number): number {
  switch (metodo) {
    case '0.6':
      return v.v06;
    case '0.2-0.8':
      return (v.v02 + v.v08) / 2;
    case '3-puntos':
      return (v.v02 + 2 * v.v06 + v.v08) / 4;
    default:
      return k * v.vs;
  }
}

/** Área de la sección por la regla trapecial entre verticales (m²) y ancho superficial (m). */
export function areaSeccion(vs: Vertical[]): { A: number; B: number } {
  let A = 0;
  for (let i = 1; i < vs.length; i++) A += ((vs[i].d + vs[i - 1].d) / 2) * (vs[i].x - vs[i - 1].x);
  return { A, B: vs.length ? vs[vs.length - 1].x - vs[0].x : 0 };
}

/**
 * Método de la sección media: q_i = v_i·d_i·(x_{i+1} − x_{i−1})/2; en las verticales extremas el ancho es la mitad
 * de la distancia a la vertical vecina (ISO 748; Rantz 1982, fig. 42).
 */
export function seccionMedia(vs: Vertical[], metodo: MetodoVertical, k: number): Segmento[] {
  const nV = vs.length;
  const seg = vs.map((p, i) => {
    const xa = vs[Math.max(0, i - 1)].x;
    const xb = vs[Math.min(nV - 1, i + 1)].x;
    const ancho = (xb - xa) / 2;
    const v = velocidadMediaVertical(p, metodo, k);
    const area = p.d * ancho;
    return { x: p.x, d: p.d, ancho, v, area, q: v * area, fraccion: 0 };
  });
  const Q = seg.reduce((s, x) => s + x.q, 0);
  for (const s of seg) s.fraccion = Q > 0 ? s.q / Q : 0;
  return seg;
}

/** Caudal de vertederos de pared delgada (m³/s). */
export function caudalVertedero(v: EntradaAforo['vertedero']): number {
  switch (v.tipo) {
    case 'triangular':
      return (8 / 15) * v.Cd * Math.sqrt(2 * G) * Math.tan(v.theta / 2) * v.H ** 2.5;
    case 'rectangular':
      return 1.84 * (v.L - 0.1 * v.contracciones * v.H) * v.H ** 1.5;
    default:
      return 1.859 * v.L * v.H ** 1.5;
  }
}

const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const cv = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = media(xs);
  const s = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
  return s / m;
};

/** Fracción máxima del caudal por segmento recomendada en aforos con molinete (Rantz 1982, cap. 5). */
export const FRACCION_MAX_SEGMENTO = 0.1;

function validar(e: EntradaAforo): void {
  const v = new Validador();
  if (e.metodo === 'seccion-velocidad' || e.metodo === 'flotador') {
    v.condicion(e.verticales.length >= 3, 'Ingrese al menos 3 verticales (incluidas las orillas).');
    e.verticales.forEach((p, i) => {
      v.noNegativo(p.d, `Profundidad de la vertical ${i + 1}`);
      if (i > 0)
        v.condicion(
          p.x > e.verticales[i - 1].x,
          `Las distancias deben crecer: revise la vertical ${i + 1} (${p.x} m).`,
        );
      if (e.metodo === 'seccion-velocidad') {
        const vm = velocidadMediaVertical(p, e.metodoVertical, e.kSuperficial);
        v.condicion(
          Number.isFinite(vm) && vm >= 0 && vm < 10,
          `Velocidad de la vertical ${i + 1} fuera de rango (0 a 10 m/s).`,
        );
      }
    });
  }
  if (e.metodo === 'flotador' || (e.metodo === 'seccion-velocidad' && e.metodoVertical === 'superficial'))
    v.rango(e.kSuperficial, 'Coeficiente de velocidad superficial', 0.5, 1);
  if (e.metodo === 'flotador') v.positivo(e.longitudTramo, 'Longitud del tramo');
  if (e.metodo === 'flotador' || e.metodo === 'volumetrico') {
    v.condicion(e.tiempos.length >= 1, 'Ingrese al menos un tiempo medido.');
    e.tiempos.forEach((t, i) => v.positivo(t, `Tiempo ${i + 1}`));
  }
  if (e.metodo === 'volumetrico') v.positivo(e.volumen, 'Volumen del recipiente');
  if (e.metodo === 'vertedero') {
    const w = e.vertedero;
    v.positivo(w.H, 'Carga H');
    if (w.tipo === 'triangular') {
      v.rango(w.theta, 'Ángulo del vértice', (10 * Math.PI) / 180, (120 * Math.PI) / 180, 'rad');
      v.rango(w.Cd, 'Coeficiente de descarga Cd', 0.5, 0.7);
    } else {
      v.positivo(w.L, 'Ancho de cresta L');
      if (w.tipo === 'rectangular')
        v.condicion(
          w.L - 0.1 * w.contracciones * w.H > 0,
          'El ancho efectivo L − 0,1·n·H debe ser positivo: la carga es demasiado grande para la cresta.',
        );
    }
  }
  v.lanzar();
}

export function calcularAforo(e: EntradaAforo): Resultado<SalidaAforo> {
  validar(e);
  const t = new Traza();

  if (e.metodo === 'seccion-velocidad') {
    t.seccion('Aforo por sección-velocidad, método de la sección media', 'ISO 748; Rantz (1982)');
    const formulaV = {
      '0.6': 'V = v_{0.6}',
      '0.2-0.8': 'V = \\tfrac{1}{2}(v_{0.2} + v_{0.8})',
      '3-puntos': 'V = \\tfrac{1}{4}(v_{0.2} + 2v_{0.6} + v_{0.8})',
      superficial: 'V = k\\,v_s',
    }[e.metodoVertical];
    t.nota(`Velocidad media en cada vertical: ${formulaV.replace(/\\tfrac\{1\}\{(\d)\}/, '1/$1·')}`);
    const seg = seccionMedia(e.verticales, e.metodoVertical, e.kSuperficial);
    seg.forEach((s, i) =>
      t.valor(
        `Vertical ${i + 1} (x = ${n(s.x, 2)} m): caudal parcial`,
        s.q,
        'm³/s',
        'q_i = V_i\\,d_i\\,\\frac{x_{i+1}-x_{i-1}}{2}',
        `${n(s.v)}\\times ${n(s.d)}\\times ${n(s.ancho)}`,
      ),
    );
    const Q = seg.reduce((a, s) => a + s.q, 0);
    const A = seg.reduce((a, s) => a + s.area, 0);
    const B = e.verticales[e.verticales.length - 1].x - e.verticales[0].x;
    t.valor('Área mojada', A, 'm²', 'A = \\sum d_i\\,b_i');
    t.valor('Caudal total', Q, 'm³/s', 'Q = \\sum q_i');
    const V = A > 0 ? Q / A : 0;
    t.valor('Velocidad media de la sección', V, 'm/s', 'V = Q/A', `${n(Q)}/${n(A)}`);
    const fmax = Math.max(...seg.map((s) => s.fraccion));
    if (fmax > FRACCION_MAX_SEGMENTO + 1e-12)
      t.advertir(
        `Un segmento aporta el ${(fmax * 100).toFixed(1).replace('.', ',')} % del caudal. Se recomienda que ninguno supere el 10 %: agregue verticales en esa zona (Rantz 1982, cap. 5).`,
      );
    if (Q <= 0) t.advertir('El caudal calculado es cero: revise velocidades y profundidades.');
    return t.resultado({ Q, A, V, anchoSuperficial: B, segmentos: seg });
  }

  if (e.metodo === 'flotador') {
    t.seccion('Aforo con flotador', 'Chow, Maidment y Mays, cap. 6');
    const tm = media(e.tiempos);
    t.valor('Tiempo medio de recorrido', tm, 's', '\\bar t = \\frac{1}{n}\\sum t_i');
    const vs = t.valor(
      'Velocidad superficial',
      e.longitudTramo / tm,
      'm/s',
      'v_s = L/\\bar t',
      `${n(e.longitudTramo)}/${n(tm)}`,
    );
    const V = t.valor(
      'Velocidad media',
      e.kSuperficial * vs,
      'm/s',
      'V = k\\,v_s',
      `${n(e.kSuperficial)}\\times ${n(vs)}`,
    );
    const { A, B } = areaSeccion(e.verticales);
    t.valor(
      'Área de la sección (regla trapecial)',
      A,
      'm²',
      'A = \\sum \\tfrac{d_i+d_{i-1}}{2}(x_i-x_{i-1})',
    );
    const Q = t.valor('Caudal', V * A, 'm³/s', 'Q = V\\,A', `${n(V)}\\times ${n(A)}`);
    const c = cv(e.tiempos);
    if (c > 0.1)
      t.advertir(
        `Los tiempos varían ${(c * 100).toFixed(0)} % entre sí: repita lanzamientos o revise el tramo.`,
      );
    t.advertir(
      'El coeficiente k depende de la rugosidad y la profundidad del cauce. El resultado del flotador es una estimación.',
    );
    return t.resultado({
      Q,
      A,
      V,
      anchoSuperficial: B,
      velocidadSuperficial: vs,
      tiempoMedio: tm,
      cvTiempos: c,
    });
  }

  if (e.metodo === 'volumetrico') {
    t.seccion('Aforo volumétrico', 'Chow, Maidment y Mays, cap. 6');
    const tm = t.valor('Tiempo medio de llenado', media(e.tiempos), 's', '\\bar t = \\frac{1}{n}\\sum t_i');
    const Q = t.valor('Caudal', e.volumen / tm, 'm³/s', 'Q = V_r/\\bar t', `${n(e.volumen, 4)}/${n(tm)}`);
    const c = cv(e.tiempos);
    t.valor('Coeficiente de variación de los tiempos', c, '', 'CV = s_t/\\bar t');
    if (c > 0.1) t.advertir(`Los tiempos varían ${(c * 100).toFixed(0)} % entre sí: repita las mediciones.`);
    if (tm < 3)
      t.advertir('Tiempos de llenado muy cortos aumentan el error de cronometraje: use un recipiente mayor.');
    return t.resultado({ Q, tiempoMedio: tm, cvTiempos: c });
  }

  const w = e.vertedero;
  t.seccion('Vertedero de pared delgada', 'Sotelo, Hidráulica general, cap. 7');
  let Q: number;
  if (w.tipo === 'triangular')
    Q = t.valor(
      'Caudal, vertedero triangular',
      caudalVertedero(w),
      'm³/s',
      'Q = \\tfrac{8}{15}\\,C_d\\sqrt{2g}\\,\\tan\\tfrac{\\theta}{2}\\,H^{5/2}',
      `\\tfrac{8}{15}\\times ${n(w.Cd)}\\sqrt{2\\times ${n(G)}}\\tan ${n((w.theta * 90) / Math.PI, 1)}^\\circ\\times ${n(w.H)}^{5/2}`,
    );
  else if (w.tipo === 'rectangular')
    Q = t.valor(
      'Caudal, vertedero rectangular (Francis)',
      caudalVertedero(w),
      'm³/s',
      'Q = 1{,}84\\,(L - 0{,}1\\,n\\,H)\\,H^{3/2}',
      `1{,}84\\,(${n(w.L)} - 0{,}1\\times ${w.contracciones}\\times ${n(w.H)})\\,${n(w.H)}^{3/2}`,
    );
  else
    Q = t.valor(
      'Caudal, vertedero trapezoidal Cipolletti (taludes 1H:4V)',
      caudalVertedero(w),
      'm³/s',
      'Q = 1{,}859\\,L\\,H^{3/2}',
      `1{,}859\\times ${n(w.L)}\\times ${n(w.H)}^{3/2}`,
    );
  t.advertir(
    'Las fórmulas suponen vertedero de pared delgada, lámina aireada, aproximación tranquila y carga medida aguas arriba, lejos de la cresta.',
  );
  return t.resultado({ Q });
}
