/**
 * Módulo 5.4 — Tuberías con bombas: conducción simple (tramos en serie) entre dos puntos, con pérdidas por fricción
 * (Darcy-Weisbach con Colebrook-White, o Hazen-Williams) y pérdidas menores ΣK·V²/2g. Tres problemas:
 *  - carga: dado Q, altura dinámica total y potencia de la bomba;
 *  - gravedad: dada la carga disponible, caudal que pasa sin bomba;
 *  - bomba: curva de la bomba (puntos del catálogo) contra la curva del sistema → punto de operación.
 * Referencias: Saldarriaga, "Hidráulica de tuberías", caps. 1–3; White, "Mecánica de fluidos", cap. 6;
 * Swamee y Jain (1976), J. Hydraul. Div. ASCE 102(5). Unidades SI: m, s, m³/s.
 */
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

export const G = 9.80665;
export const GAMMA_AGUA = 1000 * G;

export interface Tramo {
  /** Longitud (m). */
  L: number;
  /** Diámetro interno (m). */
  D: number;
  /** Rugosidad absoluta ks (m), Darcy-Weisbach. */
  ks: number;
  /** Coeficiente de Hazen-Williams. */
  C: number;
  /** Suma de coeficientes de pérdidas menores del tramo. */
  K: number;
}

export interface PuntoBomba {
  Q: number;
  H: number;
}

export type MetodoFriccion = 'darcy' | 'hazen';
export type Problema = 'carga' | 'gravedad' | 'bomba';

export interface EntradaTuberia {
  problema: Problema;
  metodo: MetodoFriccion;
  /** Viscosidad cinemática (m²/s). */
  nu: number;
  tramos: Tramo[];
  /** Cota del punto final menos cota del inicial (m); negativa si el agua baja. */
  dz: number;
  /** Presión requerida al final menos la presión al inicio (m.c.a.). */
  dp: number;
  /** Caudal (problema «carga») (m³/s). */
  Q: number;
  bomba: PuntoBomba[];
  /** Eficiencia de la bomba (0–1). */
  eficiencia: number;
}

/** Factor de fricción de Colebrook-White por punto fijo en 1/√f; laminar 64/Re (Re < 2000). */
export function colebrook(Re: number, ksD: number): number {
  if (Re < 2000) return 64 / Re;
  let x = 1 / Math.sqrt(swameeJain(Re, ksD));
  for (let i = 0; i < 100; i++) {
    const nx = -2 * Math.log10(ksD / 3.7 + (2.51 * x) / Re);
    if (Math.abs(nx - x) < 1e-12) {
      x = nx;
      break;
    }
    x = nx;
  }
  return 1 / (x * x);
}

/** Aproximación explícita de Swamee y Jain (1976) al factor de Colebrook. */
export function swameeJain(Re: number, ksD: number): number {
  return 0.25 / Math.log10(ksD / 3.7 + 5.74 / Re ** 0.9) ** 2;
}

/** Pérdida por fricción de Hazen-Williams en unidades SI (m): hf = 10,67 L Q^1,852 / (C^1,852 D^4,87). */
export function hazenWilliams(L: number, Q: number, C: number, D: number): number {
  return (10.67 * L * Q ** 1.852) / (C ** 1.852 * D ** 4.87);
}

export interface DetalleTramo {
  V: number;
  Re: number;
  f: number;
  hf: number;
  hm: number;
}

function detalle(t: Tramo, Q: number, e: EntradaTuberia): DetalleTramo {
  const A = (Math.PI * t.D ** 2) / 4;
  const V = Q / A;
  const Re = (V * t.D) / e.nu;
  const cv = V ** 2 / (2 * G);
  if (e.metodo === 'hazen') return { V, Re, f: NaN, hf: hazenWilliams(t.L, Q, t.C, t.D), hm: t.K * cv };
  const f = Q > 0 ? colebrook(Re, t.ks / t.D) : 0;
  return { V, Re, f, hf: (f * t.L * cv) / t.D, hm: t.K * cv };
}

/** Pérdidas totales (m) para el caudal Q. */
export function perdidas(e: EntradaTuberia, Q: number): number {
  return e.tramos.reduce((s, t) => {
    const d = detalle(t, Q, e);
    return s + d.hf + d.hm;
  }, 0);
}

/** Curva del sistema: carga que debe dar la bomba para mover Q (m). */
export const cargaSistema = (e: EntradaTuberia, Q: number) => e.dz + e.dp + perdidas(e, Q);

/** Ajuste por mínimos cuadrados H = a + bQ + cQ² de la curva de la bomba. */
export function ajusteBomba(pts: PuntoBomba[]): [number, number, number] {
  // Ecuaciones normales 3×3.
  const S = [0, 0, 0, 0, 0];
  const T = [0, 0, 0];
  for (const { Q, H } of pts) {
    for (let k = 0; k < 5; k++) S[k] += Q ** k;
    for (let k = 0; k < 3; k++) T[k] += H * Q ** k;
  }
  const M = [
    [S[0], S[1], S[2], T[0]],
    [S[1], S[2], S[3], T[1]],
    [S[2], S[3], S[4], T[2]],
  ];
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < 3; r++)
      if (r !== i) {
        const k = M[r][i] / M[i][i];
        for (let c = i; c < 4; c++) M[r][c] -= k * M[i][c];
      }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}

export const cargaBomba = (c: [number, number, number], Q: number) => c[0] + c[1] * Q + c[2] * Q * Q;

function biseccion(f: (x: number) => number, a: number, b: number): number {
  let fa = f(a);
  for (let i = 0; i < 200 && b - a > 1e-14 * Math.max(1, b); i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fa * fm <= 0) b = m;
    else {
      a = m;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

export interface SalidaTuberia {
  Q: number;
  H: number;
  tramos: DetalleTramo[];
  hf: number;
  hm: number;
  potenciaHidraulica: number;
  potenciaEje: number;
  ajuste?: [number, number, number];
  Qmax: number;
}

function validar(e: EntradaTuberia): void {
  const v = new Validador();
  v.condicion(e.tramos.length >= 1, 'Ingrese al menos un tramo.');
  e.tramos.forEach((t, i) => {
    v.positivo(t.L, `Longitud del tramo ${i + 1}`);
    v.rango(t.D, `Diámetro del tramo ${i + 1}`, 0.005, 5, 'm');
    v.noNegativo(t.K, `ΣK del tramo ${i + 1}`);
    if (e.metodo === 'darcy') v.rango(t.ks, `Rugosidad del tramo ${i + 1}`, 0, 0.05, 'm');
    else v.rango(t.C, `C de Hazen-Williams del tramo ${i + 1}`, 40, 160);
  });
  if (e.metodo === 'darcy') v.rango(e.nu, 'Viscosidad cinemática', 1e-7, 1e-4, 'm²/s');
  v.numero(e.dz, 'Diferencia de cotas');
  v.numero(e.dp, 'Diferencia de presiones');
  if (e.problema === 'carga') v.positivo(e.Q, 'Caudal');
  if (e.problema === 'gravedad')
    v.condicion(
      e.dz + e.dp < 0,
      'Para flujo por gravedad la llegada debe estar más baja que la salida: Δz + Δp debe ser negativo.',
    );
  if (e.problema !== 'gravedad') v.rango(e.eficiencia, 'Eficiencia de la bomba', 0.05, 1);
  if (e.problema === 'bomba') {
    v.condicion(e.bomba.length >= 3, 'Ingrese al menos 3 puntos de la curva de la bomba.');
    e.bomba.forEach((p, i) => {
      v.noNegativo(p.Q, `Caudal del punto ${i + 1} de la bomba`);
      v.positivo(p.H, `Altura del punto ${i + 1} de la bomba`);
    });
  }
  v.lanzar();
}

export function calcularTuberia(e: EntradaTuberia): Resultado<SalidaTuberia> {
  validar(e);
  const t = new Traza();
  let Q = e.Q;
  let ajuste: [number, number, number] | undefined;
  let Qmax = 0;

  if (e.problema === 'gravedad') {
    t.seccion('Caudal por gravedad', 'Saldarriaga, cap. 2');
    const Hd = -(e.dz + e.dp);
    t.valor('Carga disponible', Hd, 'm', 'H_d = -(\\Delta z + \\Delta p/\\gamma)');
    let hi = 0.01;
    while (perdidas(e, hi) < Hd && hi < 1e3) hi *= 2;
    Q = biseccion((q) => perdidas(e, q) - Hd, 0, hi);
    t.valor('Caudal que equilibra pérdidas y carga disponible', Q, 'm³/s', '\\sum h_f + \\sum h_m = H_d');
    Qmax = 1.5 * Q;
  } else if (e.problema === 'bomba') {
    t.seccion('Punto de operación de la bomba', 'Saldarriaga, cap. 3');
    ajuste = ajusteBomba(e.bomba);
    const [a, b, c] = ajuste;
    t.valor(
      'Curva de la bomba ajustada por mínimos cuadrados',
      a,
      'm',
      'H_b = a + bQ + cQ^2',
      `a = ${n(a)},\\; b = ${n(b)},\\; c = ${n(c)}`,
    );
    Qmax = Math.max(...e.bomba.map((p) => p.Q));
    const fop = (q: number) => cargaBomba(ajuste!, q) - cargaSistema(e, q);
    if (fop(0) <= 0) {
      t.verificar('La bomba vence la carga estática (H bomba a Q = 0 > Δz + Δp)', a, '>', e.dz + e.dp, 'm');
      t.advertir('La bomba no alcanza a vencer la carga estática: no hay punto de operación.');
      Q = 0;
    } else {
      let hi = Qmax;
      while (fop(hi) > 0 && hi < 100 * Qmax) hi *= 1.5;
      Q = biseccion(fop, 0, hi);
      t.valor('Caudal de operación', Q, 'm³/s', 'H_b(Q) = H_s(Q)');
      t.verificar('Punto de operación dentro de la curva del catálogo', Q, '<=', Qmax, 'm³/s');
    }
  } else t.seccion('Altura dinámica total para el caudal dado', 'Saldarriaga, cap. 3');

  t.seccion(
    'Pérdidas por tramo',
    e.metodo === 'darcy' ? 'Darcy-Weisbach y Colebrook-White' : 'Hazen-Williams',
  );
  const det = e.tramos.map((tr, i) => {
    const d = detalle(tr, Q, e);
    t.valor(
      `Tramo ${i + 1}: velocidad`,
      d.V,
      'm/s',
      'V = \\frac{4Q}{\\pi D^2}',
      `\\frac{4\\times ${n(Q, 5)}}{\\pi\\times ${n(tr.D, 4)}^2}`,
    );
    if (e.metodo === 'darcy') {
      t.valor(`Tramo ${i + 1}: número de Reynolds`, d.Re, '', 'Re = VD/\\nu');
      t.valor(
        `Tramo ${i + 1}: factor de fricción`,
        d.f,
        '',
        d.Re < 2000
          ? 'f = 64/Re'
          : '\\frac{1}{\\sqrt f} = -2\\log_{10}\\left(\\frac{k_s}{3{,}7D}+\\frac{2{,}51}{Re\\sqrt f}\\right)',
        undefined,
        d.Re < 2000 ? 'Flujo laminar' : 'Colebrook-White',
      );
      t.valor(`Tramo ${i + 1}: pérdida por fricción`, d.hf, 'm', 'h_f = f\\frac{L}{D}\\frac{V^2}{2g}');
      if (d.Re >= 2000 && d.Re < 4000)
        t.advertir(
          `Tramo ${i + 1}: flujo en transición (2000 < Re < 4000); el factor de fricción es incierto.`,
        );
    } else
      t.valor(
        `Tramo ${i + 1}: pérdida por fricción`,
        d.hf,
        'm',
        'h_f = \\frac{10{,}67\\,L\\,Q^{1{,}852}}{C^{1{,}852}D^{4{,}87}}',
        `\\frac{10{,}67\\times ${n(tr.L)}\\times ${n(Q, 5)}^{1{,}852}}{${n(tr.C)}^{1{,}852}\\times ${n(tr.D, 4)}^{4{,}87}}`,
      );
    t.valor(
      `Tramo ${i + 1}: pérdidas menores`,
      d.hm,
      'm',
      'h_m = \\sum K\\frac{V^2}{2g}',
      `${n(tr.K)}\\times\\frac{${n(d.V)}^2}{2g}`,
    );
    return d;
  });
  if (e.metodo === 'hazen')
    t.advertir(
      'Hazen-Williams vale para agua a temperatura normal en flujo turbulento; para otros fluidos use Darcy-Weisbach.',
    );
  const hf = det.reduce((s, d) => s + d.hf, 0);
  const hm = det.reduce((s, d) => s + d.hm, 0);
  t.valor('Pérdidas totales', hf + hm, 'm', '\\sum h_f + \\sum h_m');

  let H = 0;
  let Ph = 0;
  let Pe = 0;
  if (e.problema !== 'gravedad') {
    t.seccion('Bomba');
    H = t.valor(
      'Altura dinámica total',
      e.dz + e.dp + hf + hm,
      'm',
      'H = \\Delta z + \\frac{\\Delta p}{\\gamma} + \\sum h_f + \\sum h_m',
      `${n(e.dz)} + ${n(e.dp)} + ${n(hf)} + ${n(hm)}`,
    );
    Ph = t.valor(
      'Potencia hidráulica',
      GAMMA_AGUA * Q * H,
      'W',
      'P_h = \\gamma Q H',
      `${n(GAMMA_AGUA, 0)}\\times ${n(Q, 5)}\\times ${n(H)}`,
    );
    Pe = t.valor(
      'Potencia en el eje',
      Ph / e.eficiencia,
      'W',
      'P = P_h/\\eta',
      `${n(Ph)}/${n(e.eficiencia)}`,
    );
  }
  if (!Qmax) Qmax = 1.5 * Q;
  return t.resultado({ Q, H, tramos: det, hf, hm, potenciaHidraulica: Ph, potenciaEje: Pe, ajuste, Qmax });
}
