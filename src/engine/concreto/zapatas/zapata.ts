/**
 * Módulo 1.4 — Zapatas aisladas con carga axial y flexión biaxial (NSR-10 Título C, capítulo C.15).
 * Presiones de contacto sin tracción (plano de presiones resuelto por Newton cuando hay despegue), verificación
 * de la presión admisible con cargas de servicio, cortante en una dirección (C.11.11.1.1), punzonamiento con
 * transferencia de momento (C.11.11.2.1 y C.11.11.7), flexión en la cara de la columna (C.15.4), distribución
 * del refuerzo (C.15.4.4), desarrollo (C.15.6), altura mínima (C.15.7) y aplastamiento (C.15.8, C.10.14).
 * Ejes: x a lo largo de B, y a lo largo de L, origen en el centro de la zapata (columna centrada).
 * My: momento alrededor de y (la presión varía con x). Mx: momento alrededor de x (varía con y).
 * Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import {
  ALTURA_ZAPATA,
  APLASTAMIENTO,
  DOWELS_MIN,
  PHI,
  PUNZONAMIENTO,
  RECUBRIMIENTO,
  GANCHOS,
  SEPARACION_MAX_LOSA,
  VC_COEF,
  cuantiaRetraccion,
  gammaF,
  gammaS,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { pesoUnitario } from '../../materiales/materiales';
import { resolver } from '../../numerico/lineal';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { longitudDesarrollo, longitudGancho } from '../desarrollo';
import { disenarFlexion } from '../flexion';

export interface CargaZapata {
  P: number; // N, compresión positiva
  Mx: number; // N·mm
  My: number; // N·mm
}

export interface CasoAdicional extends CargaZapata {
  nombre: string;
  tipo: 'servicio' | 'mayorada';
}

export interface EntradaZapata {
  fc: number;
  fy: number;
  fcColumna: number;
  B: number; // mm (dirección x)
  L: number; // mm (dirección y)
  h: number;
  cx: number; // dimensión de la columna en x
  cy: number;
  recubrimiento: number; // libre, contra el suelo
  barraX: number; // barras paralelas a x
  barraY: number;
  D: CargaZapata;
  Lv: CargaZapata; // carga viva
  adicionales: CasoAdicional[];
  qadm: number; // MPa (N/mm²), presión admisible del estudio de suelos
  Df: number; // profundidad de desplante, mm (base de la zapata)
  gammaRelleno: number; // N/mm³
  incluirPesoPropio: boolean;
}

export interface PresionContacto {
  q0: number;
  gx: number;
  gy: number;
  qmax: number;
  qmin: number; // puede ser 0 si hay despegue
  areaComprimida: number; // fracción 0..1
}

export interface CasoEvaluado extends CargaZapata {
  nombre: string;
  presion: PresionContacto;
}

export interface DireccionZapata {
  Mu: number;
  Vu: number;
  phiVc: number;
  d: number;
  As: number;
  nBarras: number;
  separacion: number;
  enFranja: number; // barras dentro de la franja central (dirección corta)
  ld: number;
  disponible: number;
  anclaje: 'recto' | 'gancho' | 'insuficiente';
}

export interface ValoresZapata {
  servicio: CasoEvaluado[];
  mayoradas: CasoEvaluado[];
  qmaxServicio: number;
  x: DireccionZapata;
  y: DireccionZapata;
  punzonamiento: { Vu: number; vu: number; phiVc: number; bo: number; d: number; gobierna: string };
  aplastamiento: { Pu: number; phiPnZapata: number; phiPnColumna: number; AsDowels: number };
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
}

export const zapataPorDefecto: EntradaZapata = {
  fc: 21,
  fy: 420,
  fcColumna: 28,
  B: 2200,
  L: 2600,
  h: 500,
  cx: 400,
  cy: 500,
  recubrimiento: 75,
  barraX: 5,
  barraY: 5,
  D: { P: 600e3, Mx: 20e6, My: 10e6 },
  Lv: { P: 250e3, Mx: 10e6, My: 5e6 },
  adicionales: [],
  qadm: 0.2,
  Df: 1500,
  gammaRelleno: 18e-6,
  incluirPesoPropio: true,
};

export function validarZapata(e: EntradaZapata): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa')
    .rango(e.fy, 'fy', 240, 550, 'MPa')
    .rango(e.fcColumna, "f'c columna", 17, 70, 'MPa');
  v.rango(e.B, 'B', 500, 20000, 'mm').rango(e.L, 'L', 500, 20000, 'mm').rango(e.h, 'h', 200, 3000, 'mm');
  v.rango(e.cx, 'Columna cx', 150, 3000, 'mm').rango(e.cy, 'Columna cy', 150, 3000, 'mm');
  v.condicion(e.cx < e.B && e.cy < e.L, 'La columna debe ser menor que la zapata.');
  v.rango(e.recubrimiento, 'Recubrimiento', 50, 150, 'mm');
  v.rango(e.qadm, 'Presión admisible', 0.005, 5, 'MPa');
  v.rango(e.Df, 'Profundidad de desplante', 0, 10000, 'mm');
  v.condicion(e.Df === 0 || e.Df >= e.h, 'La profundidad de desplante debe ser mayor o igual que h.');
  v.rango(e.gammaRelleno, 'Peso unitario del relleno', 0, 30e-6, 'N/mm³');
  v.condicion(e.D.P + e.Lv.P > 0, 'La carga axial de servicio D + L debe ser de compresión.');
  v.lanzar();
}

/** Integra f(x,y) sobre un rectángulo con celdas de 2×2 puntos de Gauss (exacto para cúbicas sin recorte). */
function integrar(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  f: (x: number, y: number) => number,
  nc = 24,
): number {
  if (x1 <= x0 || y1 <= y0) return 0;
  const g = 1 / Math.sqrt(3);
  const hx = (x1 - x0) / nc;
  const hy = (y1 - y0) / nc;
  let s = 0;
  for (let i = 0; i < nc; i++)
    for (let j = 0; j < nc; j++) {
      const xc = x0 + (i + 0.5) * hx;
      const yc = y0 + (j + 0.5) * hy;
      for (const a of [-g, g]) for (const b of [-g, g]) s += f(xc + (a * hx) / 2, yc + (b * hy) / 2);
    }
  return (s * hx * hy) / 4;
}

/**
 * Plano de presiones q = q0 + gx·x + gy·y, recortado a q ≥ 0, en equilibrio con P, Mx, My.
 * Lanza un error si la resultante cae fuera de la zapata (volcamiento).
 */
export function presionContacto(B: number, L: number, c: CargaZapata): PresionContacto {
  const A = B * L;
  if (c.P <= 0) throw new Error('La carga axial debe ser de compresión para calcular presiones de contacto.');
  const ex = c.My / c.P;
  const ey = c.Mx / c.P;
  if (Math.abs(ex) >= B / 2 || Math.abs(ey) >= L / 2)
    throw new Error('La resultante cae fuera de la zapata: la zapata se voltea. Aumente sus dimensiones.');
  let th = [c.P / A, (12 * c.My) / (L * B ** 3), (12 * c.Mx) / (B * L ** 3)];
  const esq = (t: number[]) =>
    [-1, 1].flatMap((sx) => [-1, 1].map((sy) => t[0] + (t[1] * sx * B) / 2 + (t[2] * sy * L) / 2));
  if (Math.min(...esq(th)) < 0) {
    const nc = 60;
    for (let it = 0; it < 100; it++) {
      const q = (x: number, y: number) => th[0] + th[1] * x + th[2] * y;
      const pos = (x: number, y: number) => (q(x, y) > 0 ? 1 : 0);
      const F = [
        integrar(-B / 2, B / 2, -L / 2, L / 2, (x, y) => Math.max(0, q(x, y)), nc) - c.P,
        integrar(-B / 2, B / 2, -L / 2, L / 2, (x, y) => Math.max(0, q(x, y)) * x, nc) - c.My,
        integrar(-B / 2, B / 2, -L / 2, L / 2, (x, y) => Math.max(0, q(x, y)) * y, nc) - c.Mx,
      ];
      const fun = [(_x: number, _y: number) => 1, (x: number) => x, (_x: number, y: number) => y];
      const J = fun.map((fi) =>
        fun.map((fj) =>
          integrar(-B / 2, B / 2, -L / 2, L / 2, (x, y) => pos(x, y) * fi(x, y) * fj(x, y), nc),
        ),
      );
      const dth = resolver(
        J,
        F.map((v) => -v),
      );
      th = th.map((v, k) => v + dth[k]);
      if (Math.abs(F[0]) < 1e-7 * c.P && Math.abs(dth[0]) < 1e-9 * th[0]) break;
    }
  }
  const v = esq(th);
  const qmax = Math.max(...v);
  const qmin = Math.max(0, Math.min(...v));
  const areaComprimida =
    Math.min(...v) >= 0
      ? 1
      : integrar(-B / 2, B / 2, -L / 2, L / 2, (x, y) => (th[0] + th[1] * x + th[2] * y > 0 ? 1 : 0), 60) / A;
  return { q0: th[0], gx: th[1], gy: th[2], qmax, qmin, areaComprimida };
}

const qEn = (p: PresionContacto) => (x: number, y: number) => Math.max(0, p.q0 + p.gx * x + p.gy * y);

export function calcularZapata(e: EntradaZapata): Resultado<ValoresZapata> {
  validarZapata(e);
  const t = new Traza();
  const { B, L, h, cx, cy } = e;
  const A = B * L;
  const dbX = barra(e.barraX).db;
  const dbY = barra(e.barraY).db;
  // La capa inferior lleva las barras de la dirección larga (mayor momento por unidad de ancho).
  const xAbajo = B >= L;
  const dX = xAbajo ? h - e.recubrimiento - dbX / 2 : h - e.recubrimiento - dbY - dbX / 2;
  const dY = xAbajo ? h - e.recubrimiento - dbX - dbY / 2 : h - e.recubrimiento - dbY / 2;
  const dProm = (dX + dY) / 2;

  t.seccion('Geometría y alturas efectivas', 'NSR-10 C.7.7.1');
  t.verificar(
    'Recubrimiento contra el suelo',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.contraSuelo,
    'mm',
    RECUBRIMIENTO.numeral,
  );
  t.valor('Altura efectiva, barras en x', dX, 'mm', 'd_x', undefined);
  t.valor('Altura efectiva, barras en y', dY, 'mm', 'd_y', undefined);
  const sobreRefuerzo = h - e.recubrimiento - dbX - dbY;
  t.verificar(
    'Altura sobre el refuerzo inferior',
    sobreRefuerzo,
    '>=',
    ALTURA_ZAPATA.sobreSuelo,
    'mm',
    'NSR-10 C.15.7',
  );

  // Presiones de servicio
  t.seccion('Presiones de contacto con cargas de servicio', 'NSR-10 C.15.2.2');
  const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const Wpp = e.incluirPesoPropio ? (gc * h + e.gammaRelleno * Math.max(0, e.Df - h)) * A : 0;
  if (e.incluirPesoPropio)
    t.valor(
      'Peso de la zapata y del relleno sobre ella',
      Wpp / 1e3,
      'kN',
      'W = (\\gamma_c h + \\gamma_r (D_f - h)) B L',
      `(${n(gc * 1e6, 2)}\\cdot${n(h / 1000, 2)} + ${n(e.gammaRelleno * 1e6, 1)}\\cdot${n(Math.max(0, e.Df - h) / 1000, 2)})\\cdot${n(B / 1000, 2)}\\cdot${n(L / 1000, 2)}`,
      'NSR-10 Tabla B.3.2-1',
    );
  const suma = (a: CargaZapata, fa: number, b: CargaZapata, fb: number): CargaZapata => ({
    P: fa * a.P + fb * b.P,
    Mx: fa * a.Mx + fb * b.Mx,
    My: fa * a.My + fb * b.My,
  });
  const servicioCasos: { nombre: string; c: CargaZapata }[] = [
    { nombre: 'D + L', c: suma(e.D, 1, e.Lv, 1) },
    ...e.adicionales
      .filter((a) => a.tipo === 'servicio')
      .map((a) => ({ nombre: a.nombre, c: a as CargaZapata })),
  ];
  const servicio: CasoEvaluado[] = servicioCasos.map(({ nombre, c }) => {
    const ct = { ...c, P: c.P + Wpp };
    const p = presionContacto(B, L, ct);
    const ex = ct.My / ct.P;
    const ey = ct.Mx / ct.P;
    t.valor(
      `${nombre}: excentricidades ex, ey`,
      Math.max(Math.abs(ex), Math.abs(ey)),
      'mm',
      'e_x = M_y/P,\\ e_y = M_x/P',
      `e_x = ${n(ex, 0)},\\ e_y = ${n(ey, 0)}`,
    );
    t.valor(
      `${nombre}: presión máxima`,
      p.qmax * 1e3,
      'kPa',
      p.areaComprimida < 1
        ? '\\text{plano sin tracción: } \\int q\\,dA = P,\\ \\int qx\\,dA = M_y,\\ \\int qy\\,dA = M_x'
        : 'q = \\frac{P}{BL} \\pm \\frac{6M_y}{LB^2} \\pm \\frac{6M_x}{BL^2}',
      `P = ${n(ct.P / 1e3)}\\ \\text{kN};\\ \\text{área comprimida } ${n(p.areaComprimida * 100, 0)}\\%`,
      'NSR-10 C.15.2.2',
    );
    if (p.areaComprimida < 1)
      t.advertir(
        `${nombre}: parte de la zapata se despega del suelo (${n((1 - p.areaComprimida) * 100, 0)} % del área).`,
      );
    t.verificar(
      `${nombre}: presión máxima ≤ admisible`,
      p.qmax * 1e3,
      '<=',
      e.qadm * 1e3,
      'kPa',
      'NSR-10 C.15.2.2',
    );
    return { nombre, ...ct, presion: p };
  });

  // Cargas mayoradas (presión neta, sin peso propio ni relleno, que no producen flexión)
  t.seccion('Presiones netas con cargas mayoradas', 'NSR-10 C.9.2.1');
  const mayCasos: { nombre: string; c: CargaZapata }[] = [
    { nombre: '1.4D', c: suma(e.D, 1.4, e.Lv, 0) },
    { nombre: '1.2D + 1.6L', c: suma(e.D, 1.2, e.Lv, 1.6) },
    ...e.adicionales
      .filter((a) => a.tipo === 'mayorada')
      .map((a) => ({ nombre: a.nombre, c: a as CargaZapata })),
  ];
  t.nota(
    'El peso propio de la zapata y del relleno se equilibra con una presión uniforme y no produce cortante ni flexión: el diseño usa la presión neta de las cargas de la columna.',
    'NSR-10 C.15.2.1',
  );
  const mayoradas: CasoEvaluado[] = mayCasos.map(({ nombre, c }) => {
    const p = presionContacto(B, L, c);
    t.valor(
      `${nombre}: presión neta máxima`,
      p.qmax * 1e3,
      'kPa',
      'q_u',
      `P_u = ${n(c.P / 1e3)}\\ \\text{kN}`,
    );
    return { nombre, ...c, presion: p };
  });

  // Cortante en una dirección y flexión por dirección
  const direccion = (enX: boolean): DireccionZapata => {
    const ancho = enX ? L : B; // ancho de la sección
    const largo = enX ? B : L; // dimensión en la dirección de las barras
    const c = enX ? cx : cy;
    const d = enX ? dX : dY;
    const num = enX ? e.barraX : e.barraY;
    const eje = enX ? 'x' : 'y';
    t.seccion(
      `Dirección ${eje}: barras paralelas a ${eje} (sección de ancho ${n(ancho, 0)} mm)`,
      'NSR-10 C.15.4',
    );
    let Mu = 0;
    let Vu = 0;
    for (const caso of mayoradas) {
      const q = qEn(caso.presion);
      const qs = (u: number, w: number) => (enX ? q(u, w) : q(w, u));
      for (const s of [1, -1]) {
        const f0 = c / 2;
        const M = integrar(f0, largo / 2, -ancho / 2, ancho / 2, (u, w) => qs(s * u, w) * (u - f0));
        const V = integrar(f0 + d, largo / 2, -ancho / 2, ancho / 2, (u, w) => qs(s * u, w));
        Mu = Math.max(Mu, M);
        Vu = Math.max(Vu, V);
      }
    }
    t.valor(
      'Momento mayorado en la cara de la columna',
      Mu / 1e6,
      'kN·m',
      'M_u = \\int_{cara}^{borde} q_u\\,(u - c/2)\\,dA',
      `\\text{voladizo } ${n((largo - c) / 2, 0)}\\ \\text{mm}`,
      'NSR-10 C.15.4.2(a)',
    );
    const Vc = VC_COEF * raizFc(e.fc) * ancho * d;
    const phiVc = PHI.cortante * Vc;
    t.valor('Cortante mayorado a d de la cara', Vu / 1e3, 'kN', 'V_u', undefined, 'NSR-10 C.11.11.1.1');
    t.valor(
      'Resistencia del concreto (una dirección)',
      phiVc / 1e3,
      'kN',
      "\\phi V_c = 0.75\\cdot0.17\\lambda\\sqrt{f'_c}\\,b\\,d",
      `0.75\\cdot0.17\\sqrt{${n(e.fc)}}\\cdot${n(ancho)}\\cdot${n(d)}`,
      'NSR-10 C.11.2.1.1',
    );
    t.verificar(
      `Dirección ${eje}: Vu ≤ φVc (una dirección)`,
      Vu / 1e3,
      '<=',
      phiVc / 1e3,
      'kN',
      'NSR-10 C.11.11.1.1',
    );
    const rho = cuantiaRetraccion(e.fy);
    const dz = disenarFlexion(t, {
      Mu: Math.max(Mu, 1),
      g: { b: ancho, h },
      d,
      dp: e.recubrimiento,
      fc: e.fc,
      fy: e.fy,
      positivo: true,
      asMin: {
        valor: rho * ancho * h,
        formula: 'A_{s,min} = \\rho_t\\,b\\,h',
        sustitucion: `${n(rho, 4)}\\cdot${n(ancho)}\\cdot${n(h)}`,
        numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
      },
    });
    t.verificar(
      `Dirección ${eje}: sin refuerzo a compresión`,
      dz.doble ? 1 : 0,
      '<=',
      0,
      '',
      'NSR-10 C.10.3.4',
    );
    const Ab = barra(num).area;
    const sMax = Math.min(SEPARACION_MAX_LOSA.factorH * h, SEPARACION_MAX_LOSA.maximo);
    const util = ancho - 2 * e.recubrimiento - barra(num).db;
    let nb = Math.max(2, Math.ceil(dz.As / Ab - 1e-9));
    nb = Math.max(nb, Math.ceil(util / sMax) + 1);
    const sep = util / (nb - 1);
    t.valor(
      `Refuerzo: ${nb} ${barra(num).id}`,
      nb * Ab,
      'mm²',
      'n = \\max(A_s/A_b,\\ \\text{ancho}/s_{max} + 1)',
      `s = ${n(sep, 0)}\\ \\text{mm}`,
      'NSR-10 C.7.6.5',
    );
    t.verificar(`Dirección ${eje}: separación ≤ 3h y ≤ 450 mm`, sep, '<=', sMax, 'mm', 'NSR-10 C.10.5.4');
    // Distribución en zapatas rectangulares (barras de la dirección corta)
    let enFranja = nb;
    const corta = largo < (enX ? L : B);
    if (corta && Math.abs(B - L) > 1e-6) {
      const beta = Math.max(B, L) / Math.min(B, L);
      const gs = gammaS(beta);
      enFranja = Math.ceil(gs * nb);
      t.valor(
        `Barras en la franja central de ${n(largo, 0)} mm`,
        enFranja,
        'barras',
        '\\gamma_s = \\frac{2}{\\beta+1}',
        `\\gamma_s = \\frac{2}{${n(beta, 3)}+1} = ${n(gs, 3)}`,
        'NSR-10 C.15.4.4.2',
      );
      // Zonas exteriores: el resto de barras, a cada lado, con separación ≤ min(3h, 450 mm)
      const zonaLado = (ancho - largo) / 2;
      let porLado = Math.max(Math.ceil((nb - enFranja) / 2), Math.ceil(zonaLado / sMax));
      if (enFranja + 2 * porLado > nb) {
        // Más barras exteriores: se mantiene en la franja al menos γs del total
        const n0 = nb;
        while (enFranja + 2 * porLado > nb) {
          nb = enFranja + 2 * porLado;
          enFranja = Math.max(enFranja, Math.ceil(gs * nb - 1e-9));
          porLado = Math.max(Math.ceil((nb - enFranja) / 2), Math.ceil(zonaLado / sMax));
        }
        t.nota(
          `Se aumentan las barras de ${n0} a ${nb} (${enFranja} en la franja central) para cumplir la separación máxima fuera de la franja.`,
          'NSR-10 C.15.4.4.2 y C.10.5.4',
        );
      }
      t.verificar(
        `Dirección ${eje}: separación en la franja central`,
        largo / Math.max(1, enFranja),
        '<=',
        sMax,
        'mm',
        'NSR-10 C.10.5.4',
      );
      t.verificar(
        `Dirección ${eje}: separación fuera de la franja central (${porLado} barras a cada lado)`,
        porLado > 0 ? zonaLado / porLado : zonaLado,
        '<=',
        sMax,
        'mm',
        'NSR-10 C.10.5.4',
      );
    } else
      t.nota(
        `Refuerzo en ${eje} distribuido uniformemente en todo el ancho.`,
        'NSR-10 C.15.4.3 y C.15.4.4.1',
      );
    // Desarrollo desde la cara de la columna
    const disponible = (largo - c) / 2 - e.recubrimiento;
    const ld = longitudDesarrollo({
      numero: num,
      fc: e.fc,
      fy: e.fy,
      superior: false,
      cb: Math.min(e.recubrimiento + barra(num).db / 2, sep / 2),
    });
    const ldh = longitudGancho({ numero: num, fc: e.fc, fy: e.fy });
    const anclaje = ld <= disponible ? 'recto' : ldh <= disponible ? 'gancho' : 'insuficiente';
    t.valor('Longitud de desarrollo recta', ld, 'mm', '\\ell_d', undefined, 'NSR-10 C.12.2.3');
    t.verificar(
      `Dirección ${eje}: longitud disponible desde la cara ≥ ${anclaje === 'recto' ? 'ℓd' : 'ℓdh (con gancho a 90°)'}`,
      disponible,
      '>=',
      anclaje === 'recto' ? ld : ldh,
      'mm',
      'NSR-10 C.15.6',
    );
    return { Mu, Vu, phiVc, d, As: dz.As, nBarras: nb, separacion: sep, enFranja, ld, disponible, anclaje };
  };
  const x = direccion(true);
  const y = direccion(false);

  // Punzonamiento
  t.seccion('Cortante en dos direcciones (punzonamiento)', PUNZONAMIENTO.numeral);
  const d = dProm;
  const b1 = cx + d;
  const b2 = cy + d;
  const bo = 2 * (b1 + b2);
  t.valor(
    'Perímetro crítico a d/2 de la cara',
    bo,
    'mm',
    'b_o = 2(c_x + d + c_y + d)',
    `2(${n(cx)} + ${n(d)} + ${n(cy)} + ${n(d)})`,
    'NSR-10 C.11.11.1.2',
  );
  const beta = Math.max(cx, cy) / Math.min(cx, cy);
  const rf = raizFc(e.fc);
  const P = PUNZONAMIENTO;
  const vcs = [
    { nombre: '(C.11-31)', v: P.coefA * (1 + 2 / beta) * rf },
    { nombre: '(C.11-32)', v: P.coefB * ((P.alfaS.interior * d) / bo + 2) * rf },
    { nombre: '(C.11-33)', v: P.coefC * rf },
  ];
  const vc = vcs.reduce((a, b) => (b.v < a.v ? b : a));
  t.valor(
    'Esfuerzo resistente del concreto',
    vc.v,
    'MPa',
    "v_c = \\min\\left[0.17\\left(1+\\frac{2}{\\beta}\\right),\\ 0.083\\left(\\frac{\\alpha_s d}{b_o}+2\\right),\\ 0.33\\right]\\lambda\\sqrt{f'_c}",
    vcs.map((c) => `${c.nombre}: ${n(c.v, 3)}`).join(',\\ '),
    P.numeral,
  );
  const Jc = (a: number, b: number) => (d * a ** 3) / 6 + (a * d ** 3) / 6 + (d * b * a ** 2) / 2;
  let peor = { Vu: 0, vu: 0, nombre: '' };
  const dentro = b1 <= B && b2 <= L;
  for (const caso of mayoradas) {
    const q = qEn(caso.presion);
    const R = dentro ? integrar(-b1 / 2, b1 / 2, -b2 / 2, b2 / 2, q) : caso.P;
    const Vu = caso.P - R;
    const gvy = 1 - gammaF(b1, b2); // momento My, flexión en x
    const gvx = 1 - gammaF(b2, b1);
    const vu =
      Vu / (bo * d) +
      (gvy * Math.abs(caso.My) * (b1 / 2)) / Jc(b1, b2) +
      (gvx * Math.abs(caso.Mx) * (b2 / 2)) / Jc(b2, b1);
    if (vu > peor.vu) peor = { Vu, vu, nombre: caso.nombre };
  }
  if (!dentro)
    t.nota('El perímetro crítico queda fuera de la zapata: no hay punzonamiento.', 'NSR-10 C.11.11.1.2');
  t.valor(
    `Esfuerzo cortante máximo (${peor.nombre})`,
    peor.vu,
    'MPa',
    'v_u = \\frac{V_u}{b_o d} + \\frac{\\gamma_v M_u c}{J_c}',
    `V_u = ${n(peor.Vu / 1e3)}\\ \\text{kN}`,
    'NSR-10 C.11.11.7.2',
  );
  t.nota(
    'Se toma conservadoramente el momento completo de la columna como momento no balanceado, con γv = 1 − γf (C.11-37, C.13-1) y Jc de la sección crítica rectangular.',
    'NSR-10 C.11.11.7.1',
  );
  t.verificar('Punzonamiento: vu ≤ φvc', peor.vu, '<=', PHI.cortante * vc.v, 'MPa', 'NSR-10 C.11.11.2.1');

  // Aplastamiento y pasadores
  t.seccion('Transmisión de la carga de la columna', 'NSR-10 C.15.8');
  const A1 = cx * cy;
  const Pu = Math.max(...mayoradas.map((c) => c.P));
  const factor = Math.min(APLASTAMIENTO.maxFactor, B / cx, L / cy, (cx + 4 * h) / cx, (cy + 4 * h) / cy);
  const phiB = PHI.aplastamiento;
  const phiPnZ = phiB * APLASTAMIENTO.coef * e.fc * A1 * factor;
  const phiPnC = phiB * APLASTAMIENTO.coef * e.fcColumna * A1;
  t.valor(
    'Resistencia al aplastamiento en la zapata',
    phiPnZ / 1e3,
    'kN',
    "\\phi\\,0.85 f'_c A_1 \\sqrt{A_2/A_1},\\ \\sqrt{A_2/A_1} \\le 2",
    `0.65\\cdot0.85\\cdot${n(e.fc)}\\cdot${n(A1)}\\cdot${n(factor, 2)}`,
    'NSR-10 C.10.14.1',
  );
  t.verificar(
    'Pu ≤ φPn de aplastamiento en la zapata',
    Pu / 1e3,
    '<=',
    phiPnZ / 1e3,
    'kN',
    'NSR-10 C.15.8.1.1',
  );
  t.verificar(
    'Pu ≤ φPn de aplastamiento en la columna',
    Pu / 1e3,
    '<=',
    phiPnC / 1e3,
    'kN',
    'NSR-10 C.15.8.1.1',
  );
  const AsDowels = DOWELS_MIN * A1;
  t.valor(
    'Refuerzo mínimo a través de la interfaz',
    AsDowels,
    'mm²',
    'A_s \\ge 0.005 A_g',
    `0.005\\cdot${n(A1)}`,
    'NSR-10 C.15.8.2.1',
  );

  // Cantidades
  const despiece: ItemAcero[] = [];
  const largoBarra = (dim: number, dir: DireccionZapata, db: number) =>
    dim - 2 * e.recubrimiento + (dir.anclaje === 'recto' ? 0 : 2 * GANCHOS.g90.extension * db);
  despiece.push({
    numero: e.barraX,
    cantidad: x.nBarras,
    longitud: largoBarra(B, x, dbX),
    descripcion: 'Barras paralelas a x (B)',
  });
  despiece.push({
    numero: e.barraY,
    cantidad: y.nBarras,
    longitud: largoBarra(L, y, dbY),
    descripcion: 'Barras paralelas a y (L)',
  });
  const cant = cantidades(despiece, A * h, 2 * (B + L) * h);

  return t.resultado({
    servicio,
    mayoradas,
    qmaxServicio: Math.max(...servicio.map((s) => s.presion.qmax)),
    x,
    y,
    punzonamiento: { Vu: peor.Vu, vu: peor.vu, phiVc: PHI.cortante * vc.v, bo, d, gobierna: vc.nombre },
    aplastamiento: { Pu, phiPnZapata: phiPnZ, phiPnColumna: phiPnC, AsDowels },
    cantidades: cant,
    despiece,
  });
}
