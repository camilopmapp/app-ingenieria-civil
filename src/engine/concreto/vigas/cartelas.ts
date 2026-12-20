/**
 * Módulo 3.4 — Vigas continuas de concreto reforzado con cartelas (NSR-10 Título C).
 *
 * C.8.7.2 exige considerar el efecto de las cartelas al determinar los momentos y al diseñar. Aquí:
 * - Análisis elástico por rigidez con la inercia bruta variable a lo largo de la viga (C.8.7.1): cada tramo se
 *   divide en segmentos prismáticos cuya inercia equivalente iguala la flexibilidad ∫dx/I del segmento
 *   (integración de Simpson). El peso propio sigue la altura variable.
 * - Envolventes con 1.4D y 1.2D + 1.6L (C.9.2.1, Decreto 092 de 2011) y los patrones de carga viva de C.8.11.2.
 * - Diseño a flexión con la altura útil de cada sección (C.10) y a cortante con d(x) (C.11). No se toma el
 *   beneficio permitido (no obligatorio) de la compresión inclinada de C.11.1.1.2: es conservador.
 * Unidades internas: N, mm, MPa.
 */
import { analizarPortico, fuerzasInternas, type ModeloPortico } from '../../analisis/portico2d';
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { moduloConcreto, pesoUnitario } from '../../materiales/materiales';
import { barra } from '../../norma/nsr10/barras';
import {
  C95A_FY,
  GANCHOS,
  NEGATIVO_PI,
  NUMERAL_COMBINACIONES,
  NUMERAL_CORTANTE_D,
  NUMERAL_MOMENTO_CARA,
  NUMERAL_PATRON_CARGA_VIVA,
  RECUBRIMIENTO,
  SEPARACION_LIBRE_MIN,
  TABLA_C95A,
  type Apoyo95,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { n, Traza, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { COMBINACIONES_DL, patronesVivos } from '../continua';
import { disenarCortante } from '../cortante';
import { disenarFlexion } from '../flexion';

export type FormaCartela = 'recta' | 'parabolica';
export type ApoyoCartela = 'articulado' | 'empotrado';

export interface Cartela {
  /** Longitud de la cartela medida desde la cara del apoyo, mm (0 = sin cartela). */
  a: number;
  /** Altura adicional en la cara del apoyo, mm. */
  dh: number;
}

export interface TramoCartela {
  L: number; // entre ejes, mm
  wD: number; // carga muerta sobreimpuesta, N/mm (sin peso propio)
  wL: number; // N/mm
  izq: Cartela;
  der: Cartela;
}

export interface EntradaCartelas {
  fc: number;
  fy: number;
  fyt: number;
  b: number;
  /** Altura de la viga fuera de las cartelas, mm. */
  h: number;
  forma: FormaCartela;
  recubrimiento: number;
  estribo: number;
  ramas: number;
  barraInf: number;
  barraSup: number;
  tramos: TramoCartela[];
  apoyos: ApoyoCartela[];
  anchoApoyos: number[];
  pesoPropio: boolean;
  patronVivo: boolean;
}

export const cartelasPorDefecto: EntradaCartelas = {
  fc: 28,
  fy: 420,
  fyt: 420,
  b: 350,
  h: 500,
  forma: 'recta',
  recubrimiento: 40,
  estribo: 3,
  ramas: 2,
  barraInf: 6,
  barraSup: 7,
  tramos: [
    { L: 8000, wD: 18, wL: 10, izq: { a: 0, dh: 0 }, der: { a: 1600, dh: 250 } },
    { L: 8000, wD: 18, wL: 10, izq: { a: 1600, dh: 250 }, der: { a: 0, dh: 0 } },
  ],
  apoyos: ['articulado', 'articulado', 'articulado'],
  anchoApoyos: [400, 500, 400],
  pesoPropio: true,
  patronVivo: true,
};

export interface EstacionCartela {
  tramo: number;
  x: number;
  xg: number;
  h: number;
  MuMax: number;
  MuMin: number;
  VuMax: number;
  VuMin: number;
  /** Momentos mayorados extremos del mismo tramo calculados como viga prismática de altura h. */
  MuMaxPrismatica: number;
  MuMinPrismatica: number;
}

export interface SeccionCritica {
  tramo: number;
  nombre: string;
  x: number;
  h: number;
  d: number;
  Mu: number;
  /** true: momento negativo (refuerzo superior). */
  negativo: boolean;
  AsReq: number;
  barras: number;
  AsDisp: number;
}

export interface ResultadoTramoCartela {
  MuNegIzq: number;
  MuNegDer: number;
  MuPos: number;
  MuNegIzqPrismatica: number;
  MuNegDerPrismatica: number;
  MuPosPrismatica: number;
  barrasInf: number;
  sCartela: number;
  sCentro: number;
  zonaIzq: number;
  zonaDer: number;
}

export interface ValoresCartelas {
  estaciones: EstacionCartela[];
  secciones: SeccionCritica[];
  tramos: ResultadoTramoCartela[];
  barrasSupApoyo: number[];
  reaccionesMax: number[];
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
  Ec: number;
}

/** Altura total en la abscisa x del tramo k (las cartelas van por debajo; dentro del apoyo h es la de la cara). */
export function alturaEn(e: EntradaCartelas, k: number, x: number): number {
  const tr = e.tramos[k];
  const cI = e.anchoApoyos[k] / 2;
  const cD = e.anchoApoyos[k + 1] / 2;
  const perfil = (s: number, c: Cartela) => {
    if (c.a <= 0 || c.dh <= 0) return 0;
    if (s <= 0) return c.dh;
    if (s >= c.a) return 0;
    const r = 1 - s / c.a;
    return c.dh * (e.forma === 'parabolica' ? r * r : r);
  };
  return e.h + Math.max(perfil(x - cI, tr.izq), perfil(tr.L - cD - x, tr.der));
}

export function validarCartelas(e: EntradaCartelas): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 80, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa').rango(e.fyt, 'fyt', 240, 550, 'MPa');
  v.rango(e.b, 'Ancho b', 150, 1500, 'mm').rango(e.h, 'Altura h', 200, 2000, 'mm');
  v.rango(e.recubrimiento, 'Recubrimiento', 20, 100, 'mm');
  v.entero(e.ramas, 'Ramas del estribo', 2, 8);
  v.condicion(e.tramos.length >= 1 && e.tramos.length <= 8, 'La viga debe tener entre 1 y 8 tramos.');
  v.condicion(e.apoyos.length === e.tramos.length + 1, 'Debe haber un apoyo más que tramos.');
  v.condicion(e.anchoApoyos.length === e.tramos.length + 1, 'Falta el ancho de algún apoyo.');
  e.anchoApoyos.forEach((c, k) => v.rango(c, `Ancho del apoyo ${k + 1}`, 0, 3000, 'mm'));
  e.tramos.forEach((t, k) => {
    const s = `Tramo ${k + 1}`;
    v.rango(t.L, `${s}: luz`, 1000, 30000, 'mm');
    v.rango(t.wD, `${s}: carga muerta`, 0, 1000, 'kN/m').rango(t.wL, `${s}: carga viva`, 0, 1000, 'kN/m');
    for (const [lado, c] of [
      ['izquierda', t.izq],
      ['derecha', t.der],
    ] as const) {
      v.rango(c.a, `${s}: longitud de la cartela ${lado}`, 0, 15000, 'mm');
      v.rango(c.dh, `${s}: altura adicional de la cartela ${lado}`, 0, 2000, 'mm');
    }
    const ln = t.L - e.anchoApoyos[k] / 2 - e.anchoApoyos[k + 1] / 2;
    v.condicion(ln > 0, `${s}: los apoyos son más anchos que la luz.`);
    v.condicion(
      t.izq.a + t.der.a <= ln + 1e-6,
      `${s}: las cartelas (${t.izq.a + t.der.a} mm) son más largas que la luz libre (${ln} mm).`,
    );
  });
  v.lanzar();
}

const SEG_CARTELA = 16;
const SEG_CENTRO = 8;

/** Abscisas de los nudos internos de un tramo: caras, cartelas subdivididas y zona central. */
function nudosTramo(e: EntradaCartelas, k: number): number[] {
  const tr = e.tramos[k];
  const cI = e.anchoApoyos[k] / 2;
  const cD = e.anchoApoyos[k + 1] / 2;
  const xs = new Set<number>([0, tr.L]);
  if (cI > 0) xs.add(cI);
  if (cD > 0) xs.add(tr.L - cD);
  const x0 = cI + (tr.izq.dh > 0 ? tr.izq.a : 0);
  const x1 = tr.L - cD - (tr.der.dh > 0 ? tr.der.a : 0);
  if (x0 > cI) for (let q = 1; q <= SEG_CARTELA; q++) xs.add(cI + ((x0 - cI) * q) / SEG_CARTELA);
  if (x1 < tr.L - cD) for (let q = 0; q < SEG_CARTELA; q++) xs.add(x1 + ((tr.L - cD - x1) * q) / SEG_CARTELA);
  for (let q = 1; q < SEG_CENTRO; q++) xs.add(x0 + ((x1 - x0) * q) / SEG_CENTRO);
  return [...xs].sort((a, b) => a - b);
}

/** Inercia equivalente de un segmento [x0, x1]: L/∫dx/I con Simpson de 8 subintervalos. */
function inerciaEquivalente(e: EntradaCartelas, k: number, x0: number, x1: number, hFija?: number): number {
  const m = 8;
  const hx = (x1 - x0) / m;
  let s = 0;
  for (let q = 0; q <= m; q++) {
    const h = hFija ?? alturaEn(e, k, x0 + q * hx);
    const f = 12 / (e.b * h ** 3);
    s += (q === 0 || q === m ? 1 : q % 2 ? 4 : 2) * f;
  }
  return (x1 - x0) / ((s * hx) / 3);
}

interface Malla {
  modelo: (carga: (k: number, x: number) => number) => ModeloPortico;
  /** Elemento y abscisa local para (tramo, x). */
  ubicar: (k: number, x: number) => { el: number; xl: number };
}

function malla(e: EntradaCartelas, Ec: number, prismatica: boolean): Malla {
  const nodos: { x: number; y: number }[] = [];
  const elems: { i: number; j: number; k: number; x0: number; x1: number; I: number }[] = [];
  const nodoApoyo: number[] = [];
  let xg = 0;
  e.tramos.forEach((tr, k) => {
    const xs = nudosTramo(e, k);
    if (k === 0) {
      nodos.push({ x: 0, y: 0 });
      nodoApoyo.push(0);
    }
    for (let q = 1; q < xs.length; q++) {
      nodos.push({ x: xg + xs[q], y: 0 });
      elems.push({
        i: nodos.length - 2,
        j: nodos.length - 1,
        k,
        x0: xs[q - 1],
        x1: xs[q],
        I: inerciaEquivalente(e, k, xs[q - 1], xs[q], prismatica ? e.h : undefined),
      });
    }
    nodoApoyo.push(nodos.length - 1);
    xg += tr.L;
  });
  const A = e.b * e.h;
  return {
    modelo: (carga) => ({
      nodos,
      elementos: elems.map((s) => ({ i: s.i, j: s.j, E: Ec, A, I: s.I })),
      apoyos: e.apoyos.map((a, q) => ({ nodo: nodoApoyo[q], ux: q === 0, uy: true, rz: a === 'empotrado' })),
      cargasNodales: [],
      cargasElementos: elems
        .map((s, idx) => ({ s, idx, w1: carga(s.k, s.x0), w2: carga(s.k, s.x1) }))
        .filter((c) => c.w1 !== 0 || c.w2 !== 0)
        .map((c) => ({
          tipo: 'distribuida' as const,
          elem: c.idx,
          dir: 'globalY' as const,
          w1: -c.w1,
          w2: -c.w2,
        })),
    }),
    ubicar: (k, x) => {
      const lista = elems.map((s, idx) => ({ s, idx })).filter((o) => o.s.k === k);
      const o = lista.find((o) => x <= o.s.x1 + 1e-9) ?? lista[lista.length - 1];
      return { el: o.idx, xl: Math.min(Math.max(x - o.s.x0, 0), o.s.x1 - o.s.x0) };
    },
  };
}

interface Envolvente {
  en: (k: number, x: number) => { MuMax: number; MuMin: number; VuMax: number; VuMin: number };
  reacciones: number[];
}

function envolvente(
  e: EntradaCartelas,
  Ec: number,
  prismatica: boolean,
  wpp: (k: number, x: number) => number,
): Envolvente {
  const mm = malla(e, Ec, prismatica);
  const nt = e.tramos.length;
  const mD = mm.modelo((k, x) => e.tramos[k].wD + wpp(k, x));
  const rD = analizarPortico(mD);
  const mL = e.tramos.map((_, j) => mm.modelo((k) => (k === j ? e.tramos[k].wL : 0)));
  const rL = mL.map((m) => analizarPortico(m));
  const pats = patronesVivos(nt, e.patronVivo);
  const apoyoNodo = (q: number) => {
    let c = 0;
    for (let k = 0; k < q; k++) c += nudosTramo(e, k).length - 1;
    return c;
  };
  return {
    en: (k, x) => {
      const { el, xl } = mm.ubicar(k, x);
      const lado = x < e.tramos[k].L;
      const fD = fuerzasInternas(mD, rD, el, xl, lado);
      const fL = rL.map((r, j) => fuerzasInternas(mL[j], r, el, xl, lado));
      let MuMax = -Infinity;
      let MuMin = Infinity;
      let VuMax = -Infinity;
      let VuMin = Infinity;
      for (const c of COMBINACIONES_DL)
        for (const p of pats) {
          const M = c.d * fD.M + c.l * p.reduce((s, j) => s + fL[j].M, 0);
          const V = c.d * fD.V + c.l * p.reduce((s, j) => s + fL[j].V, 0);
          MuMax = Math.max(MuMax, M);
          MuMin = Math.min(MuMin, M);
          VuMax = Math.max(VuMax, V);
          VuMin = Math.min(VuMin, V);
        }
      return { MuMax, MuMin, VuMax, VuMin };
    },
    reacciones: e.apoyos.map((_, q) => {
      const nodo = apoyoNodo(q);
      const RD = rD.reacciones.find((r) => r.nodo === nodo)?.R[1] ?? 0;
      const RLs = rL.map((r) => r.reacciones.find((x) => x.nodo === nodo)?.R[1] ?? 0);
      return Math.max(
        ...COMBINACIONES_DL.flatMap((c) =>
          pats.map((p) => c.d * RD + c.l * p.reduce((s, j) => s + RLs[j], 0)),
        ),
      );
    }),
  };
}

export function calcularCartelas(e: EntradaCartelas): Resultado<ValoresCartelas> {
  validarCartelas(e);
  const t = new Traza();
  const silencio = () => new Traza();
  const nt = e.tramos.length;
  const Ec = moduloConcreto(e.fc);
  const dbE = barra(e.estribo).db;
  const dbS = barra(e.barraSup).db;
  const dbI = barra(e.barraInf).db;
  const recSup = e.recubrimiento + dbE + dbS / 2;
  const recInf = e.recubrimiento + dbE + dbI / 2;
  const dPos = e.h - recInf;
  const Av = e.ramas * barra(e.estribo).area;
  const gamma = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const wpp = (k: number, x: number) => (e.pesoPropio ? gamma * e.b * alturaEn(e, k, x) : 0);

  t.verificar(
    'Recubrimiento libre al estribo (concreto no expuesto a la intemperie)',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.interiorVigasColumnas,
    'mm',
    `${RECUBRIMIENTO.numeral}(c)`,
  );

  t.seccion('Geometría y propiedades', 'NSR-10 C.8.7');
  t.valor(
    'Módulo de elasticidad del concreto',
    Ec,
    'MPa',
    "E_c = 4700\\sqrt{f'_c}",
    `4700\\sqrt{${n(e.fc)}}`,
    'NSR-10 C.8.5.1',
  );
  t.paso({
    descripcion: `Altura de la cartela (${e.forma === 'recta' ? 'recta' : 'parabólica'}), con s medida desde la cara del apoyo`,
    formula:
      e.forma === 'recta'
        ? 'h(s) = h + \\Delta h\\left(1 - \\frac{s}{a}\\right),\\quad 0 \\le s \\le a'
        : 'h(s) = h + \\Delta h\\left(1 - \\frac{s}{a}\\right)^2,\\quad 0 \\le s \\le a',
  });
  t.paso({
    descripcion:
      'Rigidez con la inercia bruta variable I(x) = b h(x)³/12. Cada tramo se divide en segmentos con inercia equivalente de igual flexibilidad. Dentro del apoyo se toma la altura de la cara.',
    formula: 'I_{eq} = \\dfrac{\\ell_s}{\\int_{\\ell_s} dx / I(x)}',
    numeral: 'NSR-10 C.8.7.1 y C.8.7.2',
  });
  if (e.pesoPropio)
    t.valor(
      'Peso propio fuera de las cartelas (en las cartelas crece con h)',
      gamma * e.b * e.h,
      'kN/m',
      '\\gamma_c\\,b\\,h(x)',
      `${n(gamma * 1e6, 2)}\\cdot${n(e.b / 1000, 3)}\\cdot${n(e.h / 1000, 3)}`,
      'NSR-10 Tabla B.3.2-1',
    );

  // Altura mínima (la viga con cartelas es más rígida que la prismática de altura h: verificación conservadora)
  t.seccion('Altura mínima sin cálculo de deflexiones', 'NSR-10 Tabla C.9.5(a)');
  const factorFy = Math.abs(e.fy - 420) < 1e-9 ? 1 : C95A_FY.base + e.fy / C95A_FY.div;
  e.tramos.forEach((tr, k) => {
    const contI = k > 0 || e.apoyos[k] === 'empotrado';
    const contD = k < nt - 1 || e.apoyos[k + 1] === 'empotrado';
    const caso: Apoyo95 = contI && contD ? 'ambosContinuos' : contI || contD ? 'unContinuo' : 'simple';
    const div = TABLA_C95A.vigaONervada[caso];
    const hMin = (tr.L / div) * factorFy;
    t.verificar(
      `Tramo ${k + 1}: h fuera de las cartelas ≥ ℓ/${div}${factorFy !== 1 ? '·(0.4 + fy/700)' : ''}`,
      e.h,
      '>=',
      hMin,
      'mm',
      'NSR-10 Tabla C.9.5(a)',
    );
  });
  t.nota(
    'Se toma la altura h fuera de las cartelas: las cartelas solo aumentan la rigidez. Si no cumple, las deflexiones deben calcularse (C.9.5.2.2), lo que este módulo no hace.',
    'NSR-10 C.9.5.2.1',
  );

  // Análisis
  t.seccion('Análisis estructural y combinaciones', NUMERAL_COMBINACIONES);
  const env = envolvente(e, Ec, false, wpp);
  const envP = envolvente(e, Ec, true, wpp);
  t.nota(
    `Se evalúan 1.4D y 1.2D + 1.6L con ${patronesVivos(nt, e.patronVivo).length} disposiciones de carga viva. Para comparar, se repite el análisis con la viga prismática de altura h y las mismas cargas.`,
    NUMERAL_PATRON_CARGA_VIVA,
  );

  const estaciones: EstacionCartela[] = [];
  const secciones: SeccionCritica[] = [];
  const tramos: ResultadoTramoCartela[] = [];
  const despiece: ItemAcero[] = [];
  const Ab = (num: number) => barra(num).area;
  const nBarras = (As: number, num: number) => Math.max(2, Math.ceil(As / Ab(num) - 1e-9));
  const maxCapa = (num: number) =>
    Math.floor(
      (e.b - 2 * (e.recubrimiento + dbE) + Math.max(barra(num).db, SEPARACION_LIBRE_MIN)) /
        (barra(num).db + Math.max(barra(num).db, SEPARACION_LIBRE_MIN)),
    );
  const disenoSilencioso = (Mu: number, d: number, h: number, positivo: boolean) =>
    Mu > 1e3
      ? disenarFlexion(silencio(), {
          Mu,
          g: { b: e.b, h },
          d,
          dp: positivo ? recSup : recInf,
          fc: e.fc,
          fy: e.fy,
          positivo,
        }).As
      : 0;
  const AsNegApoyo = new Array<number>(nt + 1).fill(0);
  const piLados: number[][] = Array.from({ length: nt + 1 }, () => []);
  let xg0 = 0;
  let volumen = 0;
  let formaleta = 0;

  for (let k = 0; k < nt; k++) {
    const tr = e.tramos[k];
    const L = tr.L;
    const cI = e.anchoApoyos[k] / 2;
    const cD = e.anchoApoyos[k + 1] / 2;
    const ln = L - cI - cD;
    const xs = new Set<number>();
    for (let q = 0; q <= 60; q++) xs.add(cI + (ln * q) / 60);
    nudosTramo(e, k).forEach((x) => x >= cI && x <= L - cD && xs.add(x));
    const dCara = (x: number) => alturaEn(e, k, x) - recSup;
    const xCrI = cI + dCara(cI);
    const xCrD = L - cD - dCara(L - cD);
    [xCrI, xCrD].forEach((x) => x > cI && x < L - cD && xs.add(x));
    const lista = [...xs].sort((a, b) => a - b);
    const est = lista.map((x) => {
      const r = env.en(k, x);
      const p = envP.en(k, x);
      const s: EstacionCartela = {
        tramo: k,
        x,
        xg: xg0 + x,
        h: alturaEn(e, k, x),
        ...r,
        MuMaxPrismatica: p.MuMax,
        MuMinPrismatica: p.MuMin,
      };
      return s;
    });
    estaciones.push(...est);

    const limpiar = (M: number) => (M > 1e3 ? M : 0);
    const MuNegIzq = limpiar(-est[0].MuMin);
    const MuNegDer = limpiar(-est[est.length - 1].MuMin);
    const MuPos = limpiar(Math.max(0, ...est.map((s) => s.MuMax)));
    const MuNegIzqP = limpiar(-est[0].MuMinPrismatica);
    const MuNegDerP = limpiar(-est[est.length - 1].MuMinPrismatica);
    const MuPosP = limpiar(Math.max(0, ...est.map((s) => s.MuMaxPrismatica)));

    t.seccion(`Tramo ${k + 1}: momentos de diseño en las caras`, NUMERAL_MOMENTO_CARA);
    t.valor(
      'Momento negativo en la cara izquierda',
      MuNegIzq / 1e6,
      'kN·m',
      'M_u^-',
      `\\text{prismática: } ${n(MuNegIzqP / 1e6)}`,
    );
    t.valor(
      'Momento positivo máximo',
      MuPos / 1e6,
      'kN·m',
      'M_u^+',
      `\\text{prismática: } ${n(MuPosP / 1e6)}`,
    );
    t.valor(
      'Momento negativo en la cara derecha',
      MuNegDer / 1e6,
      'kN·m',
      'M_u^-',
      `\\text{prismática: } ${n(MuNegDerP / 1e6)}`,
    );

    // Refuerzo requerido estación por estación
    // Positivo: d es constante, así que As crece con Mu y basta la estación de momento máximo.
    const sPos = est.reduce((m, s) => (s.MuMax > m.MuMax ? s : m), est[0]);
    const xAsPos = sPos.x;
    const AsPosMax = sPos.MuMax > 1e3 ? disenoSilencioso(sPos.MuMax, dPos, sPos.h, true) : 0;
    // Negativo: d(x) varía; se diseñan las tres estaciones de cada lado con mayor Mu/d (As ≈ Mu/(φ fy jd)).
    const relacion = (s: EstacionCartela) => -s.MuMin / (s.h - recSup);
    const negativoMax = (lista: EstacionCartela[]) =>
      lista
        .filter((s) => s.MuMin < -1e3)
        .sort((a, b) => relacion(b) - relacion(a))
        .slice(0, 3)
        .reduce((m, s) => Math.max(m, disenoSilencioso(-s.MuMin, s.h - recSup, s.h, false)), 0);
    const AsNegIzq = negativoMax(est.filter((s) => s.x <= cI + ln / 2));
    const AsNegDer = negativoMax(est.filter((s) => s.x > cI + ln / 2));
    // Puntos de inflexión de la envolvente negativa medidos desde cada cara
    const negIzq = est.filter((s) => s.MuMin < -1e3 && s.x <= cI + ln / 2);
    const negDer = est.filter((s) => s.MuMin < -1e3 && s.x > cI + ln / 2);
    piLados[k].push(negIzq.length ? negIzq[negIzq.length - 1].x - cI : 0);
    piLados[k + 1].push(negDer.length ? L - cD - negDer[0].x : 0);

    // Diseño trazado en las secciones críticas
    const critica = (nombre: string, x: number, Mu: number, negativo: boolean) => {
      const h = alturaEn(e, k, x);
      const d = negativo ? h - recSup : dPos;
      t.seccion(`Tramo ${k + 1}: ${nombre} (x = ${n(x / 1000, 2)} m)`, 'NSR-10 C.10');
      t.valor('Altura total en la sección', h, 'mm', 'h(x)');
      t.valor(
        'Altura útil',
        d,
        'mm',
        negativo ? 'd = h(x) - r - d_{be} - d_b/2' : 'd = h - r - d_{be} - d_b/2',
        `${n(negativo ? h : e.h)} - ${n(e.recubrimiento)} - ${n(dbE)} - ${n((negativo ? dbS : dbI) / 2)}`,
      );
      t.valor('Momento mayorado', Mu / 1e6, 'kN·m', negativo ? 'M_u^-' : 'M_u^+');
      const dz = disenarFlexion(t, {
        Mu,
        g: { b: e.b, h },
        d,
        dp: negativo ? recInf : recSup,
        fc: e.fc,
        fy: e.fy,
        positivo: !negativo,
      });
      const num = negativo ? e.barraSup : e.barraInf;
      const nb = nBarras(dz.As, num);
      secciones.push({
        tramo: k,
        nombre,
        x,
        h,
        d,
        Mu,
        negativo,
        AsReq: dz.As,
        barras: nb,
        AsDisp: nb * Ab(num),
      });
      return dz.As;
    };
    if (MuNegIzq > 0) critica('cara izquierda', cI, MuNegIzq, true);
    if (tr.izq.a > 0 && tr.izq.dh > 0) {
      const x = cI + tr.izq.a;
      const M = -env.en(k, x).MuMin;
      if (M > 1e3) critica('fin de la cartela izquierda', x, M, true);
    }
    if (MuPos > 0) critica('momento positivo máximo', xAsPos, env.en(k, xAsPos).MuMax, false);
    if (tr.der.a > 0 && tr.der.dh > 0) {
      const x = L - cD - tr.der.a;
      const M = -env.en(k, x).MuMin;
      if (M > 1e3) critica('fin de la cartela derecha', x, M, true);
    }
    if (MuNegDer > 0) critica('cara derecha', L - cD, MuNegDer, true);
    if (est.length > 2)
      t.nota(
        `Refuerzo requerido en todas las estaciones del tramo (no solo en las secciones críticas): inferior ${n(AsPosMax, 0)} mm², superior izquierdo ${n(AsNegIzq, 0)} mm², superior derecho ${n(AsNegDer, 0)} mm².`,
        'NSR-10 C.10.5',
      );
    AsNegApoyo[k] = Math.max(AsNegApoyo[k], AsNegIzq);
    AsNegApoyo[k + 1] = Math.max(AsNegApoyo[k + 1], AsNegDer);
    const barrasInf = AsPosMax > 0 ? nBarras(AsPosMax, e.barraInf) : 2;
    t.verificar(
      `Tramo ${k + 1}: ${barrasInf} barras ${barra(e.barraInf).id} inferiores caben en una capa`,
      barrasInf,
      '<=',
      maxCapa(e.barraInf),
      'barras',
      'NSR-10 C.7.6.1',
    );

    // Cortante con d(x)
    t.seccion(`Tramo ${k + 1}: cortante`, NUMERAL_CORTANTE_D);
    let sCartela = Infinity;
    let sCentro = Infinity;
    const zonaIzq = Math.max(tr.izq.dh > 0 ? tr.izq.a : 0, xCrI - cI);
    const zonaDer = Math.max(tr.der.dh > 0 ? tr.der.a : 0, L - cD - xCrD);
    for (const s of est) {
      const x = Math.min(Math.max(s.x, xCrI), xCrD);
      const r = x === s.x ? s : { ...env.en(k, x), h: alturaEn(e, k, x) };
      const Vu = Math.max(Math.abs(r.VuMax), Math.abs(r.VuMin));
      const dz = disenarCortante(silencio(), { Vu, bw: e.b, d: r.h - recSup, fc: e.fc, fyt: e.fyt, Av });
      const enCartela = s.x - cI <= zonaIzq || L - cD - s.x <= zonaDer;
      if (enCartela) sCartela = Math.min(sCartela, dz.s);
      else sCentro = Math.min(sCentro, dz.s);
    }
    if (!Number.isFinite(sCentro)) sCentro = sCartela;
    if (!Number.isFinite(sCartela)) sCartela = sCentro;
    for (const [lado, x] of [
      ['izquierda', xCrI],
      ['derecha', xCrD],
    ] as const) {
      if (!(x > cI && x < L - cD)) continue;
      const r = env.en(k, x);
      const h = alturaEn(e, k, x);
      const Vu = Math.max(Math.abs(r.VuMax), Math.abs(r.VuMin));
      t.valor(
        `Sección crítica ${lado}, a d de la cara (d = ${n(h - recSup, 0)} mm)`,
        Vu / 1e3,
        'kN',
        'V_u',
        undefined,
        NUMERAL_CORTANTE_D,
      );
      disenarCortante(t, { Vu, bw: e.b, d: h - recSup, fc: e.fc, fyt: e.fyt, Av });
    }
    t.valor(
      'Separación de estribos en la zona de cartelas (la menor requerida en esa zona)',
      sCartela,
      'mm',
      's',
      `\\text{zonas: } ${n(zonaIzq, 0)}\\text{ y }${n(zonaDer, 0)}\\ \\text{mm desde las caras}`,
      'NSR-10 C.11.4.5 y C.11.4.7',
    );
    t.valor(
      'Separación de estribos en la zona central',
      sCentro,
      'mm',
      's',
      undefined,
      'NSR-10 C.11.4.5 y C.11.4.7',
    );

    // Cantidades del tramo
    const m = 200;
    let area = 0;
    let fondo = 0;
    for (let q = 0; q < m; q++) {
      const xa = cI + (ln * q) / m;
      const xb = cI + (ln * (q + 1)) / m;
      const ha = alturaEn(e, k, xa);
      const hb = alturaEn(e, k, xb);
      area += ((ha + hb) / 2) * (xb - xa);
      fondo += Math.hypot(xb - xa, hb - ha);
    }
    volumen += e.b * area;
    formaleta += e.b * fondo + 2 * area;
    despiece.push({
      numero: e.barraInf,
      descripcion: `Tramo ${k + 1}: inferior continuo (${barrasInf} barras)`,
      cantidad: barrasInf,
      longitud: L,
    });
    const perim = (h: number) => 2 * (e.b - 2 * e.recubrimiento) + 2 * (h - 2 * e.recubrimiento);
    const gancho = Math.max(GANCHOS.estribo135 * dbE, GANCHOS.sismico.minimo);
    const colocar = (x0: number, x1: number, s: number) => {
      const nEst = Math.max(1, Math.ceil((x1 - x0) / s));
      let largo = 0;
      for (let q = 0; q < nEst; q++)
        largo += perim(alturaEn(e, k, x0 + (q + 0.5) * ((x1 - x0) / nEst))) + 2 * gancho;
      return { nEst, largo };
    };
    const zA = colocar(cI, cI + Math.min(zonaIzq, ln / 2), sCartela);
    const zB = colocar(L - cD - Math.min(zonaDer, ln / 2), L - cD, sCartela);
    const zC = colocar(cI + Math.min(zonaIzq, ln / 2), L - cD - Math.min(zonaDer, ln / 2), sCentro);
    const nEst = zA.nEst + zB.nEst + zC.nEst;
    despiece.push({
      numero: e.estribo,
      descripcion: `Tramo ${k + 1}: estribos ${barra(e.estribo).id} c/${n(sCartela, 0)} mm en cartelas y c/${n(sCentro, 0)} mm en el centro (longitud promedio)`,
      cantidad: nEst,
      longitud: (zA.largo + zB.largo + zC.largo) / nEst,
    });

    tramos.push({
      MuNegIzq,
      MuNegDer,
      MuPos,
      MuNegIzqPrismatica: MuNegIzqP,
      MuNegDerPrismatica: MuNegDerP,
      MuPosPrismatica: MuPosP,
      barrasInf,
      sCartela,
      sCentro,
      zonaIzq,
      zonaDer,
    });
    xg0 += L;
  }

  // Refuerzo superior por apoyo
  t.seccion('Refuerzo superior en los apoyos', 'NSR-10 C.12.12.3');
  const barrasSupApoyo = AsNegApoyo.map((As, q) => {
    if (As <= 0) return 0;
    const nb = nBarras(As, e.barraSup);
    t.verificar(
      `Apoyo ${q + 1}: ${nb} barras ${barra(e.barraSup).id} superiores caben en una capa`,
      nb,
      '<=',
      maxCapa(e.barraSup),
      'barras',
      'NSR-10 C.7.6.1',
    );
    // Extensión más allá del punto de inflexión: max(d, 12db, ln/16)
    // piLados[q]: [lado del tramo q − 1, lado del tramo q] (el primero falta en el apoyo 1)
    const ladoIzq = q > 0 ? piLados[q][0] : undefined;
    const ladoDer = q < nt ? piLados[q][q > 0 ? 1 : 0] : undefined;
    let largo = 0;
    for (const [k, distPI] of [
      [q - 1, ladoIzq],
      [q, ladoDer],
    ] as const) {
      if (distPI === undefined) {
        // Extremo exterior: hasta el borde del apoyo menos el recubrimiento, con gancho de 90°
        largo += e.anchoApoyos[q] / 2 - e.recubrimiento + GANCHOS.g90.extension * dbS;
        continue;
      }
      const ln = e.tramos[k].L - e.anchoApoyos[k] / 2 - e.anchoApoyos[k + 1] / 2;
      const ext = Math.max(e.h - recSup, NEGATIVO_PI.factorDb * dbS, ln / NEGATIVO_PI.divLuz);
      largo += e.anchoApoyos[q] / 2 + Math.min(distPI + ext, ln);
    }
    despiece.push({
      numero: e.barraSup,
      descripcion: `Apoyo ${q + 1}: superior (${nb} barras)`,
      cantidad: nb,
      longitud: largo,
    });
    t.valor(
      `Apoyo ${q + 1}: longitud de las barras superiores`,
      largo,
      'mm',
      '\\ell = c + \\sum(x_{PI} + \\max(d,\\ 12d_b,\\ \\ell_n/16))',
      undefined,
      'NSR-10 C.12.12.3',
    );
    return nb;
  });
  t.nota(
    'El despiece es estimativo: no incluye traslapos, desperdicios ni el refuerzo de montaje. El refuerzo inferior va recto con d constante; las barras superiores siguen la cara superior, que es horizontal.',
  );

  const reaccionesMax = env.reacciones;
  t.seccion('Reacciones mayoradas máximas', NUMERAL_COMBINACIONES);
  reaccionesMax.forEach((R, q) => t.valor(`Apoyo ${q + 1}`, R / 1e3, 'kN', 'R_u'));

  const cant = cantidades(despiece, volumen, formaleta);
  return t.resultado({
    estaciones,
    secciones,
    tramos,
    barrasSupApoyo,
    reaccionesMax,
    cantidades: cant,
    despiece,
    Ec,
  });
}
