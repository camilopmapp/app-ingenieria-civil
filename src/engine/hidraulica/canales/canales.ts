/**
 * Módulo 5.7 — Canales: flujo uniforme con la ecuación de Manning, profundidad crítica, número de Froude y energía
 * específica, para 15 tipos de sección (incluidos conductos cerrados y cauces naturales levantados en campo).
 * Referencias: Chow, "Hidráulica de canales abiertos" (1959; trad. 1994), caps. 2, 3, 4 y 6; French, "Hidráulica
 * de canales abiertos", cap. 4. Unidades SI: m, s, m³/s.
 */
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import {
  alturaMaxima,
  contorno,
  esCerrada,
  propiedades,
  SECCIONES,
  type ParamsSeccion,
  type PropiedadesHidraulicas,
  type Punto,
} from './secciones';

export const G = 9.80665;
/** Peso unitario del agua, ρg con ρ = 1000 kg/m³ (N/m³). */
export const GAMMA_AGUA = 1000 * G;

export type Incognita = 'caudal' | 'tirante';

export interface EntradaCanal {
  seccion: ParamsSeccion;
  incognita: Incognita;
  /** Caudal (m³/s), si la incógnita es el tirante. */
  Q: number;
  /** Tirante (m), si la incógnita es el caudal. */
  y: number;
  /** Coeficiente de rugosidad de Manning. */
  nManning: number;
  /** Pendiente longitudinal del fondo (m/m). */
  S: number;
  /** Límites de velocidad opcionales que fija el diseñador (0 = no verificar) (m/s). */
  Vmin: number;
  Vmax: number;
  /** Borde libre mínimo que fija el diseñador en canales abiertos (0 = no verificar) (m). */
  bordeLibre: number;
}

export interface SalidaCanal {
  contorno: Punto[];
  cerrada: boolean;
  alturaMax: number;
  normal: PropiedadesHidraulicas;
  Q: number;
  V: number;
  Fr: number;
  regimen: 'subcrítico' | 'crítico' | 'supercrítico';
  E: number;
  tau: number;
  critica: PropiedadesHidraulicas | null;
  Vc: number;
  Sc: number;
  /** Conductos cerrados: caudal a tubo lleno y máximo a superficie libre (m³/s). */
  Qlleno?: number;
  Qmax?: number;
  yQmax?: number;
}

/** Caudal de Manning (SI): Q = (1/n) A R^{2/3} S^{1/2}. */
export const manning = (p: PropiedadesHidraulicas, nM: number, S: number) =>
  (p.A * Math.cbrt(p.R) ** 2 * Math.sqrt(S)) / nM;

function biseccion(f: (y: number) => number, a: number, b: number, it = 200): number {
  let fa = f(a);
  for (let i = 0; i < it; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fa * fm <= 0) b = m;
    else {
      a = m;
      fa = fm;
    }
    if (b - a < 1e-12 * Math.max(1, b)) break;
  }
  return (a + b) / 2;
}

/** Máximo de una función unimodal en [a, b] por sección áurea. */
function maximo(f: (y: number) => number, a: number, b: number): number {
  const r = (Math.sqrt(5) - 1) / 2;
  let c = b - r * (b - a);
  let d = a + r * (b - a);
  for (let i = 0; i < 200 && b - a > 1e-10; i++) {
    if (f(c) > f(d)) b = d;
    else a = c;
    c = b - r * (b - a);
    d = a + r * (b - a);
  }
  return (a + b) / 2;
}

function validar(e: EntradaCanal): void {
  const v = new Validador();
  const s = e.seccion;
  const t = s.tipo;
  v.rango(e.nManning, 'Coeficiente de Manning n', 0.008, 0.2);
  v.rango(e.S, 'Pendiente S', 1e-6, 1, 'm/m');
  v.noNegativo(e.Vmin, 'Velocidad mínima');
  v.noNegativo(e.Vmax, 'Velocidad máxima');
  v.noNegativo(e.bordeLibre, 'Borde libre');
  if (e.Vmax > 0) v.condicion(e.Vmax > e.Vmin, 'La velocidad máxima debe ser mayor que la mínima.');
  if (e.incognita === 'caudal') v.positivo(e.y, 'Tirante y');
  else v.positivo(e.Q, 'Caudal Q');
  if (
    [
      'rectangular',
      'trapezoidal',
      'trapezoidal-asimetrica',
      'cajon',
      'baul',
      'rectangular-redondeada',
    ].includes(t)
  )
    v.positivo(s.b, 'Ancho de fondo b');
  if (
    [
      'trapezoidal',
      'trapezoidal-asimetrica',
      'triangular',
      'triangular-asimetrica',
      'triangular-redondeada',
    ].includes(t)
  )
    v.rango(s.z1, 'Talud z₁', t === 'trapezoidal' || t === 'trapezoidal-asimetrica' ? 0 : 0.01, 20);
  if (t === 'trapezoidal-asimetrica' || t === 'triangular-asimetrica') v.rango(s.z2, 'Talud z₂', 0, 20);
  if (['circular', 'herradura', 'ovoide', 'u'].includes(t))
    v.positivo(s.D, t === 'u' ? 'Ancho de la U' : 'Diámetro o altura D');
  if (t === 'rectangular-redondeada' || t === 'triangular-redondeada') v.positivo(s.r, 'Radio de redondeo r');
  if (t === 'rectangular-redondeada')
    v.condicion(2 * s.r <= s.b, 'El radio de redondeo no puede superar b/2.');
  if (t === 'parabolica') v.positivo(s.T, 'Ancho superficial T de la parábola');
  if (!['circular', 'herradura', 'ovoide', 'natural'].includes(t)) v.positivo(s.H, 'Altura H');
  if (t === 'rectangular-redondeada')
    v.condicion(s.H >= s.r, 'La altura debe ser mayor que el radio de redondeo.');
  if (t === 'u') v.condicion(s.H >= s.D / 2, 'La altura de la U debe ser al menos la mitad de su ancho.');
  if (t === 'baul') v.condicion(s.H >= s.b / 2, 'La altura del baúl debe ser al menos la mitad de su ancho.');
  if (t === 'triangular-redondeada') {
    const a = Math.atan(1 / s.z1);
    v.condicion(s.H > s.r * (1 - Math.cos(a)), 'La altura debe superar el arco del fondo redondeado.');
  }
  if (t === 'natural') {
    v.condicion(s.puntos.length >= 3, 'Ingrese al menos 3 puntos del cauce.');
    s.puntos.forEach((p, i) => {
      v.numero(p[0], `Abscisa del punto ${i + 1}`);
      v.numero(p[1], `Cota del punto ${i + 1}`);
      if (i > 0)
        v.condicion(
          p[0] >= s.puntos[i - 1][0],
          `Las abscisas deben crecer de orilla a orilla (punto ${i + 1}).`,
        );
    });
  }
  v.lanzar();
}

export function calcularCanal(e: EntradaCanal): Resultado<SalidaCanal> {
  validar(e);
  const t = new Traza();
  const s = e.seccion;
  const c = contorno(s);
  const cerrada = esCerrada(s.tipo);
  const ymax = alturaMaxima(s, c);
  const v = new Validador();
  v.condicion(ymax > 0, 'La sección no tiene altura útil: revise la geometría.');
  if (s.tipo === 'natural') v.condicion(propiedades(c, false, ymax).A > 0, 'El cauce no encierra área.');
  v.lanzar();
  const props = (y: number) => propiedades(c, cerrada, y);
  const Qde = (y: number) => manning(props(y), e.nManning, e.S);

  const nombre = SECCIONES.find((x) => x.valor === s.tipo)?.texto ?? s.tipo;
  t.seccion(`Flujo uniforme, sección ${nombre.toLowerCase()}`, 'Chow, cap. 6');
  t.nota(
    'Propiedades geométricas obtenidas recortando el contorno de la sección con la superficie libre (área por la fórmula del polígono, perímetro mojado por la longitud sumergida del contorno).',
  );

  let Qlleno: number | undefined;
  let Qmax: number | undefined;
  let yQmax: number | undefined;
  let ytope = ymax;
  if (cerrada) {
    Qlleno = t.valor(
      'Caudal a tubo lleno (Manning)',
      manning(props(ymax), e.nManning, e.S),
      'm³/s',
      'Q_{ll} = \\frac{1}{n}A_{ll}R_{ll}^{2/3}S^{1/2}',
    );
    yQmax = maximo(Qde, 0.5 * ymax, ymax);
    Qmax = t.valor('Caudal máximo a superficie libre', Qde(yQmax), 'm³/s', '\\max_y Q(y)', undefined);
    t.valor('Tirante del caudal máximo', yQmax, 'm', 'y_{Q\\max}');
    ytope = yQmax;
  }

  let y: number;
  if (e.incognita === 'tirante') {
    const lim = cerrada ? (Qmax as number) : Qde(ymax);
    const cabe = t.verificar(
      cerrada
        ? 'Caudal ≤ caudal máximo a superficie libre del conducto'
        : 'Caudal ≤ capacidad del canal lleno hasta el borde',
      e.Q,
      '<=',
      lim,
      'm³/s',
      'Chow, cap. 6',
    );
    if (!cabe) {
      t.advertir(
        cerrada
          ? 'El caudal supera la capacidad a superficie libre: el conducto trabajaría a presión. Aumente la sección o la pendiente.'
          : 'El caudal desborda el canal: aumente la sección o la pendiente.',
      );
      y = ytope;
    } else y = biseccion((x) => Qde(x) - e.Q, 1e-9 * ymax, ytope);
    t.valor(
      'Tirante normal (solución de Manning por bisección)',
      y,
      'm',
      'Q = \\frac{1}{n}A(y_n)R(y_n)^{2/3}S^{1/2}',
      `${n(e.Q)} = \\frac{1}{${n(e.nManning, 4)}}A\\,R^{2/3}\\,${n(e.S, 5)}^{1/2}`,
    );
  } else {
    y = e.y;
    const ok = t.verificar(
      cerrada ? 'Tirante ≤ altura del conducto' : 'Tirante ≤ altura de las paredes',
      y,
      '<=',
      ymax,
      'm',
    );
    if (!ok) y = ymax;
  }

  const p = props(y);
  t.valor('Área mojada', p.A, 'm²', 'A');
  t.valor('Perímetro mojado', p.P, 'm', 'P');
  t.valor('Radio hidráulico', p.R, 'm', 'R = A/P', `${n(p.A)}/${n(p.P)}`);
  t.valor('Ancho superficial', p.T, 'm', 'T');
  const Q = e.incognita === 'tirante' ? e.Q : manning(p, e.nManning, e.S);
  if (e.incognita === 'caudal')
    t.valor(
      'Caudal (Manning)',
      Q,
      'm³/s',
      'Q = \\frac{1}{n}A\\,R^{2/3}S^{1/2}',
      `\\frac{1}{${n(e.nManning, 4)}}\\times ${n(p.A)}\\times ${n(p.R)}^{2/3}\\times ${n(e.S, 5)}^{1/2}`,
      'Chow, ec. 5-6',
    );
  const V = t.valor('Velocidad media', Q / p.A, 'm/s', 'V = Q/A', `${n(Q)}/${n(p.A)}`);
  const Fr =
    p.T > 0
      ? t.valor(
          'Número de Froude',
          V / Math.sqrt((G * p.A) / p.T),
          '',
          'F = \\frac{V}{\\sqrt{g\\,A/T}}',
          undefined,
          'Chow, ec. 1-5',
        )
      : 0;
  const regimen = Math.abs(Fr - 1) < 0.01 ? 'crítico' : Fr < 1 ? 'subcrítico' : 'supercrítico';
  t.nota(`Régimen ${regimen}.`);
  const E = t.valor('Energía específica', y + V ** 2 / (2 * G), 'm', 'E = y + \\frac{V^2}{2g}');
  const tau = t.valor(
    'Esfuerzo cortante medio en el contorno',
    GAMMA_AGUA * p.R * e.S,
    'Pa',
    '\\tau_0 = \\gamma R S',
    `${GAMMA_AGUA}\\times ${n(p.R)}\\times ${n(e.S, 5)}`,
    'Chow, ec. 7-9',
  );

  t.seccion('Profundidad crítica', 'Chow, cap. 4');
  // Q²T/(gA³) = 1; en conductos cerrados se busca por debajo del techo.
  const fc = (x: number) => {
    const q = props(x);
    return q.A > 0 ? (Q * Q * q.T) / (G * q.A ** 3) - 1 : 1;
  };
  const ycTop = cerrada ? ymax * (1 - 1e-6) : ymax;
  let critica: PropiedadesHidraulicas | null = null;
  let Vc = NaN;
  let Sc = NaN;
  if (fc(ycTop) < 0) {
    const yc = biseccion(fc, 1e-9 * ymax, ycTop);
    critica = props(yc);
    t.valor(
      'Tirante crítico',
      yc,
      'm',
      '\\frac{Q^2}{g} = \\frac{A_c^3}{T_c}',
      `\\frac{${n(Q)}^2}{${n(G)}} = \\frac{A_c^3}{T_c}`,
    );
    Vc = t.valor('Velocidad crítica', Q / critica.A, 'm/s', 'V_c = Q/A_c');
    Sc = t.valor(
      'Pendiente crítica',
      (e.nManning * Vc) ** 2 / Math.cbrt(critica.R) ** 4,
      'm/m',
      'S_c = \\frac{n^2V_c^2}{R_c^{4/3}}',
    );
  } else
    t.advertir(
      'No se encontró la profundidad crítica dentro de la sección: el caudal es muy alto para ella.',
    );

  if (!cerrada && e.bordeLibre > 0)
    t.verificar('Borde libre disponible', ymax - y, '>=', e.bordeLibre, 'm', 'Criterio del diseñador');
  if (e.Vmin > 0)
    t.verificar('Velocidad ≥ mínima (sedimentación)', V, '>=', e.Vmin, 'm/s', 'Criterio del diseñador');
  if (e.Vmax > 0)
    t.verificar('Velocidad ≤ máxima (erosión)', V, '<=', e.Vmax, 'm/s', 'Criterio del diseñador');

  return t.resultado({
    contorno: c,
    cerrada,
    alturaMax: ymax,
    normal: p,
    Q,
    V,
    Fr,
    regimen,
    E,
    tau,
    critica,
    Vc,
    Sc,
    Qlleno,
    Qmax,
    yQmax,
  });
}
