/**
 * Módulo 3.9 — Losas de cimentación por el método rígido convencional (NSR-10 C.15 y C.11.11; procedimiento de
 * ACI 336.2R y Das, Principles of Foundation Engineering, cap. 6).
 * 1. Presión de contacto plana: q = P/A + My x'/Iy + Mx y'/Ix (sin despegue).
 * 2. La losa se divide en franjas por cada línea de columnas en x y en y, de ancho tributario. En cada franja se
 *    promedian la reacción del suelo y la suma de cargas de columnas; las cargas se multiplican por F para igualar
 *    ese promedio y la presión de la franja se toma lineal en equilibrio de fuerza y momento con ellas. Así cada
 *    franja queda en equilibrio y se analiza como una viga.
 * 3. Punzonamiento en cada columna con la sección crítica recortada por los bordes de la losa.
 * Ejes: origen en la esquina inferior izquierda de la losa. Momento positivo = tracción abajo.
 * Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import {
  ALTURA_ZAPATA,
  PHI,
  PUNZONAMIENTO,
  RECUBRIMIENTO,
  SEPARACION_MAX_LOSA,
  VC_COEF,
  cuantiaRetraccion,
  gammaF,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { disenarFlexion } from '../flexion';
import { presionLineal } from './combinada';

export interface ColumnaLosa {
  x: number; // mm, eje de la columna
  y: number;
  cx: number;
  cy: number;
  D: number; // N, servicio
  L: number;
}

export interface EntradaLosaCimentacion {
  fc: number;
  fy: number;
  Lx: number;
  Ly: number;
  h: number;
  recubrimiento: number;
  barra: number;
  qadm: number; // MPa
  Df: number;
  gammaRelleno: number;
  columnas: ColumnaLosa[];
}

const grilla = (): ColumnaLosa[] => {
  const ejes = [750, 6750, 12750];
  const res: ColumnaLosa[] = [];
  for (const y of ejes)
    for (const x of ejes) {
      const bordes = (x === 6750 ? 0 : 1) + (y === 6750 ? 0 : 1);
      const [D, L] = bordes === 0 ? [1200e3, 600e3] : bordes === 1 ? [700e3, 350e3] : [400e3, 200e3];
      res.push({ x, y, cx: 500, cy: 500, D, L });
    }
  return res;
};

export const losaCimentacionPorDefecto: EntradaLosaCimentacion = {
  fc: 21,
  fy: 420,
  Lx: 13500,
  Ly: 13500,
  h: 750,
  recubrimiento: 75,
  barra: 6,
  qadm: 0.1,
  Df: 1500,
  gammaRelleno: 18e-6,
  columnas: grilla(),
};

export interface Plano {
  q0: number; // en el centro de la losa
  gx: number;
  gy: number;
}

export interface FranjaLosa {
  direccion: 'x' | 'y';
  /** Coordenada de la línea de columnas (y para franjas en x). */
  linea: number;
  ancho: number;
  F: number;
  estaciones: { s: number; V: number; M: number }[];
  MuPos: number;
  MuNeg: number;
  Vu: number;
  phiVc: number;
  AsInfM: number; // mm²/m
  AsSupM: number;
}

export interface PunzonamientoLosa {
  lados: number;
  bo: number;
  Vu: number;
  vu: number;
  phiVc: number;
}

export interface Malla {
  cara: 'inferior' | 'superior';
  direccion: 'x' | 'y';
  AsM: number;
  s: number;
}

export interface ValoresLosaCimentacion {
  plano: Plano; // servicio, presión bruta
  qmax: number;
  qmin: number;
  planoU: Plano; // mayorado, neto (combinación que gobierna)
  franjas: FranjaLosa[];
  punzonamiento: PunzonamientoLosa[];
  mallas: Malla[];
  d: { infX: number; infY: number; supX: number; supY: number };
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
}

export function validarLosaCimentacion(e: EntradaLosaCimentacion): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.Lx, 'Lx', 2000, 200000, 'mm').rango(e.Ly, 'Ly', 2000, 200000, 'mm');
  v.rango(e.h, 'h', 300, 4000, 'mm').rango(e.recubrimiento, 'Recubrimiento', 50, 150, 'mm');
  v.rango(e.qadm, 'Presión admisible', 0.005, 5, 'MPa').rango(
    e.Df,
    'Profundidad de desplante',
    0,
    20000,
    'mm',
  );
  v.condicion(e.Df === 0 || e.Df >= e.h, 'La profundidad de desplante debe ser mayor o igual que h.');
  v.rango(e.gammaRelleno, 'Peso unitario del relleno', 0, 30e-6, 'N/mm³');
  v.condicion(e.columnas.length > 0, 'Ingrese al menos una columna.');
  e.columnas.forEach((c, k) => {
    v.rango(c.cx, `Columna ${k + 1}: cx`, 150, 3000, 'mm').rango(
      c.cy,
      `Columna ${k + 1}: cy`,
      150,
      3000,
      'mm',
    );
    v.rango(c.D, `Columna ${k + 1}: D`, 0, 1e9, 'N').rango(c.L, `Columna ${k + 1}: L`, 0, 1e9, 'N');
    v.condicion(
      c.x - c.cx / 2 >= 0 && c.x + c.cx / 2 <= e.Lx && c.y - c.cy / 2 >= 0 && c.y + c.cy / 2 <= e.Ly,
      `La columna ${k + 1} queda fuera de la losa.`,
    );
  });
  v.condicion(
    e.columnas.reduce((s, c) => s + c.D + c.L, 0) > 0,
    'La carga total de servicio debe ser de compresión.',
  );
  v.lanzar();
}

/** Plano de presiones en equilibrio con cargas puntuales (y una carga uniforme adicional W). */
export function planoPresiones(
  Lx: number,
  Ly: number,
  cargas: { x: number; y: number; P: number }[],
  W = 0,
): Plano {
  const A = Lx * Ly;
  const P = cargas.reduce((s, c) => s + c.P, 0) + W;
  const My = cargas.reduce((s, c) => s + c.P * (c.x - Lx / 2), 0);
  const Mx = cargas.reduce((s, c) => s + c.P * (c.y - Ly / 2), 0);
  return { q0: P / A, gx: My / ((Ly * Lx ** 3) / 12), gy: Mx / ((Lx * Ly ** 3) / 12) };
}

const qEn = (p: Plano, Lx: number, Ly: number) => (x: number, y: number) =>
  p.q0 + p.gx * (x - Lx / 2) + p.gy * (y - Ly / 2);

/** Agrupa coordenadas que difieren menos de tol. */
function lineas(vals: number[], tol = 1): number[] {
  const res: number[] = [];
  for (const v of [...vals].sort((a, b) => a - b))
    if (!res.length || v - res[res.length - 1] > tol) res.push(v);
  return res;
}

export function calcularLosaCimentacion(e: EntradaLosaCimentacion): Resultado<ValoresLosaCimentacion> {
  validarLosaCimentacion(e);
  const t = new Traza();
  const { Lx, Ly, h } = e;
  const A = Lx * Ly;
  const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);

  // Presión de servicio
  t.seccion('Presión de contacto con cargas de servicio', 'NSR-10 C.15.2.2');
  const W = (gc * h + e.gammaRelleno * Math.max(0, e.Df - h)) * A;
  const servicio = e.columnas.map((c) => ({ x: c.x, y: c.y, P: c.D + c.L }));
  const Ps = servicio.reduce((s, c) => s + c.P, 0);
  const plano = planoPresiones(Lx, Ly, servicio, W);
  const q = qEn(plano, Lx, Ly);
  const esquinas = [q(0, 0), q(Lx, 0), q(0, Ly), q(Lx, Ly)];
  const qmax = Math.max(...esquinas);
  const qmin = Math.min(...esquinas);
  const ex = (plano.gx * Ly * Lx ** 3) / 12 / (Ps + W);
  const ey = (plano.gy * Lx * Ly ** 3) / 12 / (Ps + W);
  t.valor(
    'Carga total de servicio (con losa y relleno)',
    (Ps + W) / 1e3,
    'kN',
    'Q = \\sum P_i + W',
    `${n(Ps / 1e3)} + ${n(W / 1e3)}`,
  );
  t.valor(
    'Excentricidades de la resultante respecto al centro',
    Math.max(Math.abs(ex), Math.abs(ey)),
    'mm',
    'e_x = M_y/Q,\\ e_y = M_x/Q',
    `e_x = ${n(ex, 0)},\\ e_y = ${n(ey, 0)}`,
  );
  t.valor(
    'Presión máxima de servicio',
    qmax * 1e3,
    'kPa',
    'q = \\frac{Q}{A} \\pm \\frac{M_y x}{I_y} \\pm \\frac{M_x y}{I_x}',
    `q_{min} = ${n(qmin * 1e3)}\\ \\text{kPa}`,
    'NSR-10 C.15.2.2',
  );
  t.verificar(
    'Presión máxima de servicio ≤ admisible',
    qmax * 1e3,
    '<=',
    e.qadm * 1e3,
    'kPa',
    'NSR-10 C.15.2.2',
  );
  t.verificar('Sin despegue (presión mínima ≥ 0)', qmin * 1e3, '>=', 0, 'kPa', 'NSR-10 C.15.2.2');

  // Alturas efectivas
  t.seccion('Alturas efectivas', 'NSR-10 C.7.7.1');
  const db = barra(e.barra).db;
  const recSup = e.barra >= 6 ? RECUBRIMIENTO.expuestoNo6aNo18 : RECUBRIMIENTO.expuestoNo5yMenores;
  t.verificar(
    'Recubrimiento contra el suelo',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.contraSuelo,
    'mm',
    `${RECUBRIMIENTO.numeral}(a)`,
  );
  const dd = {
    infX: h - e.recubrimiento - db / 2,
    infY: h - e.recubrimiento - 1.5 * db,
    supX: h - recSup - db / 2,
    supY: h - recSup - 1.5 * db,
  };
  t.valor(
    'Altura efectiva inferior x / y',
    dd.infX,
    'mm',
    'd = h - r - d_b/2',
    `d_x = ${n(dd.infX, 0)},\\ d_y = ${n(dd.infY, 0)}`,
  );
  t.valor(
    'Altura efectiva superior x / y (cara en contacto con el relleno)',
    dd.supX,
    'mm',
    'd = h - r_{sup} - d_b/2',
    `d_x = ${n(dd.supX, 0)},\\ d_y = ${n(dd.supY, 0)}`,
    `${RECUBRIMIENTO.numeral}(b)`,
  );
  t.verificar(
    'Altura sobre el refuerzo inferior',
    h - e.recubrimiento - 2 * db,
    '>=',
    ALTURA_ZAPATA.sobreSuelo,
    'mm',
    'NSR-10 C.15.7',
  );

  // Cargas mayoradas
  t.seccion('Presión neta con cargas mayoradas', 'NSR-10 C.9.2.1 y C.15.2.1');
  const combos = [
    { nombre: '1.4D', P: e.columnas.map((c) => 1.4 * c.D) },
    { nombre: '1.2D + 1.6L', P: e.columnas.map((c) => 1.2 * c.D + 1.6 * c.L) },
  ];
  const planosU = combos.map((cb) =>
    planoPresiones(
      Lx,
      Ly,
      e.columnas.map((c, k) => ({ x: c.x, y: c.y, P: cb.P[k] })),
    ),
  );
  planosU.forEach((p, k) => {
    const qu = qEn(p, Lx, Ly);
    const v = [qu(0, 0), qu(Lx, 0), qu(0, Ly), qu(Lx, Ly)];
    t.valor(
      `${combos[k].nombre}: presión neta máxima / mínima`,
      Math.max(...v) * 1e3,
      'kPa',
      'q_u',
      `q_{u,min} = ${n(Math.min(...v) * 1e3)}\\ \\text{kPa}`,
    );
    if (Math.min(...v) < 0)
      t.advertir(
        `${combos[k].nombre}: la presión neta es negativa en una esquina; el método rígido no aplica.`,
      );
  });
  t.nota(
    'El peso propio de la losa y del relleno se equilibra con presión uniforme y no produce cortante ni flexión.',
    'NSR-10 C.15.2.1',
  );

  // Franjas
  const rf = raizFc(e.fc);
  const rhoT = cuantiaRetraccion(e.fy);
  const sMax = Math.min(SEPARACION_MAX_LOSA.factorH * h, SEPARACION_MAX_LOSA.maximo);
  const franjas: FranjaLosa[] = [];
  for (const dir of ['x', 'y'] as const) {
    const largo = dir === 'x' ? Lx : Ly;
    const ancho = dir === 'x' ? Ly : Lx;
    const coordLinea = (c: ColumnaLosa) => (dir === 'x' ? c.y : c.x);
    const coordLargo = (c: ColumnaLosa) => (dir === 'x' ? c.x : c.y);
    const dimLargo = (c: ColumnaLosa) => (dir === 'x' ? c.cx : c.cy);
    const ls = lineas(e.columnas.map(coordLinea));
    const dInf = dir === 'x' ? dd.infX : dd.infY;
    const dSup = dir === 'x' ? dd.supX : dd.supY;
    ls.forEach((lin, j) => {
      const a = j === 0 ? 0 : (ls[j - 1] + lin) / 2;
      const b = j === ls.length - 1 ? ancho : (lin + ls[j + 1]) / 2;
      const Bs = b - a;
      const cols = e.columnas.map((c, k) => ({ c, k })).filter(({ c }) => Math.abs(coordLinea(c) - lin) <= 1);
      t.seccion(
        `Franja en ${dir} sobre la línea ${dir === 'x' ? 'y' : 'x'} = ${n(lin / 1000, 2)} m (ancho ${n(Bs, 0)} mm)`,
        'Método rígido convencional (ACI 336.2R)',
      );
      let MuPos = 0;
      let MuNeg = 0;
      let Vu = 0;
      let F = 1;
      let estaciones: { s: number; V: number; M: number }[] = [];
      combos.forEach((cb, ic) => {
        const qu = qEn(planosU[ic], Lx, Ly);
        // Reacción del suelo en la franja (presión lineal: exacta en el centroide)
        const qc = dir === 'x' ? qu(Lx / 2, (a + b) / 2) : qu((a + b) / 2, Ly / 2);
        const R = qc * Bs * largo;
        const SQ = cols.reduce((s, { k }) => s + cb.P[k], 0);
        const prom = (R + SQ) / 2;
        const Fc = SQ > 0 ? prom / SQ : 1;
        const cargas = cols.map(({ c, k }) => ({ s: coordLargo(c), w: dimLargo(c), P: Fc * cb.P[k] }));
        const Pt = cargas.reduce((s, c) => s + c.P, 0);
        if (Pt <= 0) return;
        const ecc = cargas.reduce((s, c) => s + c.P * c.s, 0) / Pt - largo / 2;
        const w = presionLineal(Pt, ecc, largo);
        const est: { s: number; V: number; M: number }[] = [];
        const ss = new Set<number>();
        for (let i = 0; i <= 120; i++) ss.add((largo * i) / 120);
        for (const c of cargas)
          for (const k of [-1, 0, 1]) for (const dz of [0, dInf]) ss.add(c.s + k * (c.w / 2 + dz));
        const pts = [...ss].filter((s) => s >= 0 && s <= largo).sort((p, q) => p - q);
        // Integración acumulada exacta para w lineal por tramos (trapecios en una malla fina)
        for (const s of pts) {
          const m = 40;
          let V = 0;
          let M = 0;
          for (let i = 0; i < m; i++) {
            const u0 = (s * i) / m;
            const u1 = (s * (i + 1)) / m;
            const w0 = w(u0);
            const w1 = w(u1);
            const F1 = ((w0 + w1) / 2) * (u1 - u0);
            const xc = w0 + w1 > 0 ? u0 + ((u1 - u0) * (w0 + 2 * w1)) / (3 * (w0 + w1)) : (u0 + u1) / 2;
            V += F1;
            M += F1 * (s - xc);
          }
          for (const c of cargas) {
            const p0 = c.s - c.w / 2;
            const p1 = Math.min(s, c.s + c.w / 2);
            if (p1 <= p0) continue;
            const f = (c.P / c.w) * (p1 - p0);
            V -= f;
            M -= f * (s - (p0 + p1) / 2);
          }
          est.push({ s, V, M });
        }
        const fuera = (s: number) => cargas.every((c) => Math.abs(s - c.s) >= c.w / 2 + dInf - 1e-6);
        MuPos = Math.max(MuPos, ...est.map((p) => p.M));
        MuNeg = Math.max(MuNeg, ...est.map((p) => -p.M));
        Vu = Math.max(Vu, ...est.filter((p) => fuera(p.s)).map((p) => Math.abs(p.V)));
        if (ic === 1) {
          estaciones = est;
          F = Fc;
          t.valor(
            `${cb.nombre}: reacción del suelo y cargas de columnas`,
            prom / 1e3,
            'kN',
            '\\bar{Q} = \\frac{R + \\sum Q}{2},\\ F = \\bar{Q}/\\sum Q',
            `R = ${n(R / 1e3)},\\ \\sum Q = ${n(SQ / 1e3)},\\ F = ${n(Fc, 3)}`,
          );
        }
      });
      t.valor('Momento positivo máximo (tracción abajo)', MuPos / 1e6, 'kN·m', 'M_u^+', undefined);
      t.valor('Momento negativo máximo (tracción arriba)', MuNeg / 1e6, 'kN·m', 'M_u^-', undefined);
      const phiVc = PHI.cortante * VC_COEF * rf * Bs * dInf;
      t.verificar(
        `Franja ${dir} ${j + 1}: Vu a d de las caras ≤ φVc`,
        Vu / 1e3,
        '<=',
        phiVc / 1e3,
        'kN',
        'NSR-10 C.11.11.1.1',
      );
      const asMin = {
        valor: rhoT * Bs * h,
        formula: 'A_{s,min} = \\rho_t\\,b\\,h',
        sustitucion: `${n(rhoT, 4)}\\cdot${n(Bs, 0)}\\cdot${n(h)}`,
        numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
      };
      const di = disenarFlexion(t, {
        Mu: Math.max(MuPos, 1),
        g: { b: Bs, h },
        d: dInf,
        dp: recSup,
        fc: e.fc,
        fy: e.fy,
        positivo: true,
        asMin,
      });
      const ds = disenarFlexion(t, {
        Mu: Math.max(MuNeg, 1),
        g: { b: Bs, h },
        d: dSup,
        dp: e.recubrimiento,
        fc: e.fc,
        fy: e.fy,
        positivo: false,
        asMin,
      });
      t.verificar(
        `Franja ${dir} ${j + 1}: sin refuerzo a compresión`,
        di.doble || ds.doble ? 1 : 0,
        '<=',
        0,
        '',
        'NSR-10 C.10.3.4',
      );
      franjas.push({
        direccion: dir,
        linea: lin,
        ancho: Bs,
        F,
        estaciones,
        MuPos,
        MuNeg,
        Vu,
        phiVc,
        AsInfM: (di.As / Bs) * 1000,
        AsSupM: (ds.As / Bs) * 1000,
      });
    });
  }

  // Punzonamiento
  t.seccion('Cortante en dos direcciones (punzonamiento)', PUNZONAMIENTO.numeral);
  const dp = (dd.infX + dd.infY) / 2;
  const punz: PunzonamientoLosa[] = e.columnas.map((c, k) => {
    const x0 = Math.max(0, c.x - c.cx / 2 - dp / 2);
    const x1 = Math.min(Lx, c.x + c.cx / 2 + dp / 2);
    const y0 = Math.max(0, c.y - c.cy / 2 - dp / 2);
    const y1 = Math.min(Ly, c.y + c.cy / 2 + dp / 2);
    // Lados de la sección crítica: [x o y fija, desde, hasta, paralelo a]
    const segs: { fijo: number; a: number; b: number; par: 'x' | 'y' }[] = [];
    if (x0 > 0) segs.push({ fijo: x0, a: y0, b: y1, par: 'y' });
    if (x1 < Lx) segs.push({ fijo: x1, a: y0, b: y1, par: 'y' });
    if (y0 > 0) segs.push({ fijo: y0, a: x0, b: x1, par: 'x' });
    if (y1 < Ly) segs.push({ fijo: y1, a: x0, b: x1, par: 'x' });
    if (!segs.length) throw new Error(`La columna ${k + 1} no tiene sección crítica dentro de la losa.`);
    const lados = segs.length;
    const bo = segs.reduce((s, g) => s + (g.b - g.a), 0);
    // Centroide de la sección crítica
    const xg = segs.reduce((s, g) => s + (g.b - g.a) * (g.par === 'y' ? g.fijo : (g.a + g.b) / 2), 0) / bo;
    const yg = segs.reduce((s, g) => s + (g.b - g.a) * (g.par === 'x' ? g.fijo : (g.a + g.b) / 2), 0) / bo;
    // Jc para momentos que producen variación de esfuerzo en x (alrededor del eje y) y en y
    const J = (eje: 'x' | 'y') => {
      let Jc = 0;
      const g0 = eje === 'x' ? xg : yg;
      for (const g of segs) {
        const len = g.b - g.a;
        if (g.par === eje) {
          const m = (g.a + g.b) / 2;
          Jc += (dp * len ** 3) / 12 + (len * dp ** 3) / 12 + len * dp * (m - g0) ** 2;
        } else Jc += len * dp * (g.fijo - g0) ** 2;
      }
      return Jc;
    };
    const Jx = J('x');
    const Jy = J('y');
    const cMaxX = Math.max(Math.abs(x0 - xg), Math.abs(x1 - xg));
    const cMaxY = Math.max(Math.abs(y0 - yg), Math.abs(y1 - yg));
    const gvX = 1 - gammaF(x1 - x0, y1 - y0);
    const gvY = 1 - gammaF(y1 - y0, x1 - x0);
    const alfa =
      lados >= 4
        ? PUNZONAMIENTO.alfaS.interior
        : lados === 3
          ? PUNZONAMIENTO.alfaS.borde
          : PUNZONAMIENTO.alfaS.esquina;
    const beta = Math.max(c.cx, c.cy) / Math.min(c.cx, c.cy);
    const vc = Math.min(
      PUNZONAMIENTO.coefA * (1 + 2 / beta) * rf,
      PUNZONAMIENTO.coefB * ((alfa * dp) / bo + 2) * rf,
      PUNZONAMIENTO.coefC * rf,
    );
    let peor = { Vu: 0, vu: 0 };
    combos.forEach((cb, ic) => {
      const p = planosU[ic];
      const qu = qEn(p, Lx, Ly);
      const a = x1 - x0;
      const b = y1 - y0;
      const xm = (x0 + x1) / 2;
      const ym = (y0 + y1) / 2;
      const Ar = a * b;
      const R = qu(xm, ym) * Ar;
      // Primeros momentos exactos del plano sobre el rectángulo
      const Rx = Ar * (qu(xm, ym) * xm + (p.gx * a * a) / 12);
      const Ry = Ar * (qu(xm, ym) * ym + (p.gy * b * b) / 12);
      const Pu = cb.P[k];
      const Vu = Pu - R;
      const MunbY = Math.abs(Pu * (c.x - xg) - (Rx - R * xg)); // varía en x
      const MunbX = Math.abs(Pu * (c.y - yg) - (Ry - R * yg)); // varía en y
      const vu = Vu / (bo * dp) + (gvX * MunbY * cMaxX) / Jx + (gvY * MunbX * cMaxY) / Jy;
      if (vu > peor.vu) peor = { Vu, vu };
    });
    t.valor(
      `Columna ${k + 1} (${n(c.x / 1000, 2)}; ${n(c.y / 1000, 2)} m): ${lados} lados, bo`,
      bo,
      'mm',
      'b_o',
      `\\alpha_s = ${alfa},\\ v_u = ${n(peor.vu, 3)}\\ \\text{MPa}`,
      'NSR-10 C.11.11.1.2',
    );
    t.verificar(`Columna ${k + 1}: vu ≤ φvc`, peor.vu, '<=', PHI.cortante * vc, 'MPa', PUNZONAMIENTO.numeral);
    return { lados, bo, ...peor, phiVc: PHI.cortante * vc };
  });
  t.nota(
    'vu incluye el momento no balanceado de la carga de la columna y de la reacción del suelo dentro del perímetro respecto al centroide de la sección crítica, en las dos direcciones (C.11.11.7.2).',
    'NSR-10 C.11.11.7',
  );

  // Mallas uniformes: el máximo de las franjas en cada dirección y cara
  t.seccion('Mallas de refuerzo (máximo de las franjas)', 'NSR-10 C.7.6.5 y C.10.5.4');
  const Ab = barra(e.barra).area;
  const mallas: Malla[] = [];
  for (const cara of ['inferior', 'superior'] as const)
    for (const dir of ['x', 'y'] as const) {
      const AsM = Math.max(
        ...franjas.filter((f) => f.direccion === dir).map((f) => (cara === 'inferior' ? f.AsInfM : f.AsSupM)),
      );
      const s = Math.max(50, Math.min(sMax, Math.floor((Ab * 1000) / AsM / 25) * 25));
      t.valor(
        `Malla ${cara}, barras en ${dir}: ${barra(e.barra).id} c/${s} mm`,
        AsM,
        'mm²/m',
        's = \\min\\left(\\frac{1000 A_b}{A_s},\\ 3h,\\ 450\\right)',
        `\\frac{1000\\cdot${n(Ab)}}{${n(AsM, 0)}}`,
        'NSR-10 C.7.6.5',
      );
      mallas.push({ cara, direccion: dir, AsM, s });
    }
  t.verificar(
    'Separación libre mínima de la malla más densa',
    Math.min(...mallas.map((m) => m.s)) - db,
    '>=',
    Math.max(25, db),
    'mm',
    'NSR-10 C.7.6.1',
  );
  t.nota(
    'Las mallas uniformes usan el máximo de todas las franjas; se puede economizar con refuerzo adicional solo donde se requiere.',
  );

  // Cantidades
  const despiece: ItemAcero[] = mallas.map((m) => {
    const largo = m.direccion === 'x' ? Lx : Ly;
    const ancho = m.direccion === 'x' ? Ly : Lx;
    const rec = m.cara === 'inferior' ? e.recubrimiento : recSup;
    return {
      numero: e.barra,
      cantidad: Math.floor((ancho - 2 * rec) / m.s) + 1,
      longitud: largo - 2 * rec,
      descripcion: `Malla ${m.cara} en ${m.direccion} c/${m.s} mm`,
    };
  });
  const cant = cantidades(despiece, A * h, 2 * (Lx + Ly) * h);
  t.nota('Cantidades sin traslapos de barras largas, pasadores de columnas ni desperdicios.');

  const gob = planosU[1];
  return t.resultado({
    plano,
    qmax,
    qmin,
    planoU: gob,
    franjas,
    punzonamiento: punz,
    mallas,
    d: dd,
    cantidades: cant,
    despiece,
  });
}
