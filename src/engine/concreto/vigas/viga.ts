/**
 * Módulo 1.1 — Vigas de concreto reforzado simplemente apoyadas, continuas y con voladizos (NSR-10 Título C).
 * Análisis elástico por rigidez, envolventes con patrones de carga viva (C.8.11.2), combinaciones C.9.2.1
 * (Decreto 092/2011), diseño a flexión (C.10), cortante (C.11), deflexiones (C.9.5) y despiece (C.7, C.12).
 * Unidades internas: N, mm, MPa.
 */
import {
  analizarPortico,
  fuerzasInternas,
  type ModeloPortico,
  type ResultadoPortico,
} from '../../analisis/portico2d';
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import {
  C95A_FY,
  EMPALME_CLASE_B,
  EXTENSION_CORTE_DB,
  GANCHOS,
  NEGATIVO_PI,
  NUMERAL_COMBINACIONES,
  NUMERAL_CORTANTE_D,
  NUMERAL_MOMENTO_CARA,
  NUMERAL_PATRON_CARGA_VIVA,
  SEPARACION_LIBRE_MIN,
  TABLA_C95A,
  TABLA_C95B,
  XI_TIEMPO,
  type Apoyo95,
  type CasoDeflexion,
  RECUBRIMIENTO,
  ALA_T,
  FISURACION,
  FYT_MAX_CORTANTE,
  PHI,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { moduloConcreto, pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { disenarCortante } from '../cortante';
import {
  factorLargoPlazo,
  inerciaBruta,
  inerciaEfectiva,
  inerciaFisurada,
  momentoFisuracion,
} from '../deflexion';
import { longitudDesarrollo, longitudGancho } from '../desarrollo';
import { verificarFisuracion } from '../fisuracion';
import { disenarFlexion, franjasViga, revisarFlexion, type GeometriaViga } from '../flexion';
import { rectangulo, type Capa } from '../seccion';

export type TipoApoyo = 'articulado' | 'empotrado' | 'libre';

export interface CargaPuntualViga {
  /** Posición desde el apoyo izquierdo del tramo, mm. */
  a: number;
  PD: number; // N (hacia abajo positivo)
  PL: number;
}

export interface TramoViga {
  L: number; // mm (entre ejes de apoyos)
  wD: number; // N/mm, carga muerta sobreimpuesta (hacia abajo positiva), sin peso propio
  wL: number; // N/mm
  puntuales: CargaPuntualViga[];
}

export interface EntradaViga {
  fc: number;
  fy: number;
  fyt: number;
  b: number;
  h: number;
  /** Ala efectiva para momento positivo (0 = sección rectangular). */
  bf: number;
  hf: number;
  recubrimiento: number; // libre hasta el estribo, mm
  estribo: number; // No. de barra del estribo
  ramas: number; // ramas del estribo
  barraInf: number;
  barraSup: number;
  montaje: { numero: number; cantidad: number };
  tramos: TramoViga[];
  apoyos: TipoApoyo[]; // tramos.length + 1
  anchoApoyos: number[]; // mm, ancho de la columna o muro de apoyo
  pesoPropio: boolean;
  patronVivo: boolean;
  casoDeflexion: CasoDeflexion;
  xiMeses: number;
  /** Fracción de la carga viva que se considera permanente (0 a 1). */
  fraccionLSostenida: number;
  /** Longitud comercial de las barras (mm) para calcular traslapos. */
  longitudComercial: number;
}

export interface Estacion {
  tramo: number;
  x: number; // desde el apoyo izquierdo del tramo
  xg: number; // global
  MuMax: number;
  MuMin: number;
  VuMax: number;
  VuMin: number;
  MD: number;
  ML: number;
  /** Momento vivo negativo de servicio con el patrón más desfavorable (N·mm, ≤ 0). */
  MLneg: number;
  dServicio: number; // deflexión total a largo plazo
}

export interface ResultadoTramo {
  MuPos: number;
  MuNegIzq: number;
  MuNegDer: number;
  VuIzq: number;
  VuDer: number;
  AsPos: number;
  AsNegIzq: number;
  AsNegDer: number;
  barrasInf: number;
  sEstribo: number;
  sEstriboCentro: number;
  zonaConfinada: number;
  deflexionLargoPlazo: number;
  deflexionLimite: number;
  ie: number;
  hMin: number;
}

export interface ValoresViga {
  estaciones: Estacion[];
  tramos: ResultadoTramo[];
  barrasSupApoyo: number[];
  reaccionesMax: number[];
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
  d: number;
  Ec: number;
  combinaciones: string[];
}

export const vigaPorDefecto: EntradaViga = {
  fc: 21,
  fy: 420,
  fyt: 420,
  b: 300,
  h: 450,
  bf: 0,
  hf: 0,
  recubrimiento: 40,
  estribo: 3,
  ramas: 2,
  barraInf: 5,
  barraSup: 5,
  montaje: { numero: 4, cantidad: 2 },
  tramos: [
    { L: 5000, wD: 15, wL: 8, puntuales: [] },
    { L: 6000, wD: 15, wL: 8, puntuales: [] },
  ],
  apoyos: ['articulado', 'articulado', 'articulado'],
  anchoApoyos: [300, 300, 300],
  pesoPropio: true,
  patronVivo: true,
  casoDeflexion: 'conElementosNoFragiles',
  xiMeses: 60,
  fraccionLSostenida: 0.25,
  longitudComercial: 12000,
};

export function validarViga(e: EntradaViga): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa').rango(e.fyt, 'fyt', 240, 550, 'MPa');
  v.rango(e.b, 'Ancho b', 150, 2000, 'mm').rango(e.h, 'Altura h', 200, 3000, 'mm');
  v.rango(e.recubrimiento, 'Recubrimiento', 20, 100, 'mm');
  v.condicion(e.tramos.length >= 1 && e.tramos.length <= 12, 'Defina entre 1 y 12 tramos.');
  v.condicion(e.apoyos.length === e.tramos.length + 1, 'Debe haber un apoyo más que tramos.');
  v.condicion(e.anchoApoyos.length === e.apoyos.length, 'Falta el ancho de algún apoyo.');
  e.tramos.forEach((t, i) => {
    v.rango(t.L, `Luz del tramo ${i + 1}`, 500, 30000, 'mm');
    v.rango(t.wD, `Carga muerta del tramo ${i + 1}`, -1000, 1000, 'N/mm');
    v.rango(t.wL, `Carga viva del tramo ${i + 1}`, 0, 1000, 'N/mm');
    t.puntuales.forEach((p, k) =>
      v.condicion(
        p.a >= 0 && p.a <= t.L,
        `Tramo ${i + 1}, carga puntual ${k + 1}: la posición debe estar dentro del tramo.`,
      ),
    );
  });
  e.apoyos.forEach((a, i) => {
    if (a === 'libre' && i > 0 && i < e.apoyos.length - 1)
      v.condicion(false, `Apoyo ${i + 1}: solo los extremos pueden ser libres (voladizos).`);
  });
  if (e.apoyos[0] === 'libre' && e.apoyos[e.apoyos.length - 1] === 'libre' && e.tramos.length < 3)
    v.condicion(false, 'Con dos extremos libres se necesitan al menos tres tramos.');
  v.condicion(
    e.apoyos.filter((a) => a !== 'libre').length >= 2 || e.apoyos.some((a) => a === 'empotrado'),
    'La viga es inestable: necesita dos apoyos o un empotramiento.',
  );
  e.anchoApoyos.forEach((c, i) => v.rango(c, `Ancho del apoyo ${i + 1}`, 0, 2000, 'mm'));
  v.condicion(
    e.bf === 0 || (e.bf >= e.b && e.hf > 0 && e.hf < e.h),
    'Ala de la viga T: bf ≥ b y 0 < hf < h (o bf = 0 para sección rectangular).',
  );
  v.entero(e.montaje.cantidad, 'Cantidad de barras de montaje', 2, 6);
  v.rango(e.fraccionLSostenida, 'Fracción sostenida de la carga viva', 0, 1);
  v.lanzar();
}

/** Construye el modelo de análisis con un caso de carga dado por factores por tramo. */
function modelo(
  e: EntradaViga,
  EI: { E: number; I: number[] },
  cargas: (t: number) => { w: number; P: { a: number; P: number }[] },
): ModeloPortico {
  const xs = [0];
  e.tramos.forEach((t) => xs.push(xs[xs.length - 1] + t.L));
  const m: ModeloPortico = {
    nodos: xs.map((x) => ({ x, y: 0 })),
    elementos: e.tramos.map((_, k) => ({ i: k, j: k + 1, E: EI.E, A: e.b * e.h * 100, I: EI.I[k] })),
    apoyos: e.apoyos
      .map((a, k) => ({ a, k }))
      .filter(({ a }) => a !== 'libre')
      .map(({ a, k }) => ({ nodo: k, ux: true, uy: true, rz: a === 'empotrado' })),
    cargasNodales: [],
    cargasElementos: [],
  };
  e.tramos.forEach((_, k) => {
    const c = cargas(k);
    if (c.w !== 0)
      m.cargasElementos.push({ tipo: 'distribuida', elem: k, dir: 'globalY', w1: -c.w, w2: -c.w });
    for (const p of c.P)
      if (p.P !== 0) m.cargasElementos.push({ tipo: 'puntual', elem: k, dir: 'globalY', P: -p.P, a: p.a });
  });
  return m;
}

/** Patrones de carga viva de C.8.11.2: todos, vanos adyacentes y vanos alternos. */
function patrones(nt: number, activos: boolean): number[][] {
  const res: number[][] = [[...Array(nt).keys()]];
  if (!activos || nt === 1) return res;
  for (let k = 0; k + 1 < nt; k++) res.push([k, k + 1]);
  res.push([...Array(nt).keys()].filter((k) => k % 2 === 0));
  res.push([...Array(nt).keys()].filter((k) => k % 2 === 1));
  for (let k = 0; k < nt; k++) res.push([k]);
  return res;
}

export function calcularViga(e: EntradaViga): Resultado<ValoresViga> {
  validarViga(e);
  const t = new Traza();
  t.verificar(
    'Recubrimiento libre al estribo (concreto no expuesto a la intemperie)',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.interiorVigasColumnas,
    'mm',
    `${RECUBRIMIENTO.numeral}(c)`,
  );
  if (e.bf && e.bf > e.b) {
    const Lmin = Math.min(...e.tramos.map((x) => x.L));
    t.verificar(
      'Ancho efectivo del ala bf ≤ 1/4 de la luz (luz menor)',
      e.bf,
      '<=',
      ALA_T.fraccionLuz * Lmin,
      'mm',
      'NSR-10 C.8.12.2',
    );
    t.verificar(
      'Ala sobresaliente a cada lado (bf − bw)/2 ≤ 8 hf',
      (e.bf - e.b) / 2,
      '<=',
      ALA_T.factorHf * e.hf,
      'mm',
      'NSR-10 C.8.12.2(a)',
    );
    t.nota(
      'Verifique además que (bf − bw)/2 no exceda la mitad de la distancia libre a la siguiente alma.',
      'NSR-10 C.8.12.2(b)',
    );
  }
  if (e.h > FISURACION.hPiel)
    t.nota(
      `h = ${n(e.h, 0)} mm > ${FISURACION.hPiel} mm: coloque refuerzo superficial longitudinal en ambas caras laterales dentro de h/2 cercana a la cara en tracción, con la separación de C.10.6.4 (cc medido a la cara lateral). Este refuerzo no se incluye en la resistencia.`,
      'NSR-10 C.10.6.7',
    );
  const nt = e.tramos.length;
  const Ec = moduloConcreto(e.fc);
  const g: GeometriaViga = { b: e.b, h: e.h, bf: e.bf || undefined, hf: e.hf || undefined };
  const dbE = barra(e.estribo).db;
  const dInf = e.h - e.recubrimiento - dbE - barra(e.barraInf).db / 2;
  const dSup = e.h - e.recubrimiento - dbE - barra(e.barraSup).db / 2;
  const dp = e.recubrimiento + dbE + barra(e.barraSup).db / 2;

  t.seccion('Datos y propiedades', 'NSR-10 C.8.5');
  t.valor(
    'Módulo de elasticidad del concreto',
    Ec,
    'MPa',
    "E_c = 4700\\sqrt{f'_c}",
    `4700\\sqrt{${n(e.fc)}}`,
    'NSR-10 C.8.5.1',
  );
  t.valor(
    'Altura efectiva (refuerzo inferior)',
    dInf,
    'mm',
    'd = h - r - d_{be} - d_b/2',
    `${n(e.h)} - ${n(e.recubrimiento)} - ${n(dbE)} - ${n(barra(e.barraInf).db / 2)}`,
  );
  const gamma = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const wpp = e.pesoPropio ? gamma * (e.b * e.h + (e.bf > e.b ? (e.bf - e.b) * e.hf : 0)) : 0;
  if (e.pesoPropio)
    t.valor(
      'Peso propio',
      wpp,
      'kN/m',
      '\\gamma_c A',
      `${n(gamma * 1e6, 2)}\\ \\text{kN/m}^3 \\cdot A`,
      'NSR-10 Tabla B.3.2-1',
    );
  const Ig = inerciaBruta(rectangulo(e.b, e.h));
  t.valor('Inercia bruta para el análisis', Ig, 'mm⁴', 'I_g = bh^3/12', `${n(e.b)}\\cdot${n(e.h)}^3/12`);

  // Altura mínima, Tabla C.9.5(a)
  t.seccion('Altura mínima sin cálculo de deflexiones', 'NSR-10 Tabla C.9.5(a)');
  const factorFy = Math.abs(e.fy - 420) < 1e-9 ? 1 : C95A_FY.base + e.fy / C95A_FY.div;
  const condicion = (k: number): Apoyo95 => {
    const izqLibre = e.apoyos[k] === 'libre';
    const derLibre = e.apoyos[k + 1] === 'libre';
    if (izqLibre || derLibre) return 'voladizo';
    const continuoIzq = k > 0 || e.apoyos[k] === 'empotrado';
    const continuoDer = k < nt - 1 || e.apoyos[k + 1] === 'empotrado';
    return continuoIzq && continuoDer
      ? 'ambosContinuos'
      : continuoIzq || continuoDer
        ? 'unContinuo'
        : 'simple';
  };
  const hMins = e.tramos.map((tr, k) => {
    const c = condicion(k);
    const div = TABLA_C95A.vigaONervada[c];
    const hm = (tr.L / div) * factorFy;
    t.valor(
      `Tramo ${k + 1} (${c === 'voladizo' ? 'voladizo' : c === 'simple' ? 'simplemente apoyado' : c === 'unContinuo' ? 'un extremo continuo' : 'ambos extremos continuos'})`,
      hm,
      'mm',
      `h_{min} = \\ell/${div}${factorFy !== 1 ? '\\cdot(0.4+f_y/700)' : ''}`,
      `${n(tr.L)}/${div}`,
      'NSR-10 Tabla C.9.5(a)',
    );
    return hm;
  });
  const hMinMax = Math.max(...hMins);
  if (e.h < hMinMax)
    t.nota(
      `h = ${e.h} mm es menor que el mínimo de la tabla: las deflexiones se calculan y se verifican explícitamente.`,
      'NSR-10 C.9.5.2.1',
    );

  // Análisis
  t.seccion('Análisis estructural y combinaciones', NUMERAL_COMBINACIONES);
  const EIa = { E: Ec, I: e.tramos.map(() => Ig) };
  const casoD = modelo(e, EIa, (k) => ({
    w: e.tramos[k].wD + wpp,
    P: e.tramos[k].puntuales.map((p) => ({ a: p.a, P: p.PD })),
  }));
  const rD = analizarPortico(casoD);
  const casosL = e.tramos.map((_, j) =>
    modelo(e, EIa, (k) =>
      k === j
        ? { w: e.tramos[k].wL, P: e.tramos[k].puntuales.map((p) => ({ a: p.a, P: p.PL })) }
        : { w: 0, P: [] },
    ),
  );
  const rL = casosL.map((m) => analizarPortico(m));
  const pats = patrones(nt, e.patronVivo);
  const combinaciones = ['C.9-1: U = 1.4D', 'C.9-2: U = 1.2D + 1.6L'];
  t.nota(
    `Se evalúan 1.4D y 1.2D + 1.6L con ${pats.length} disposiciones de carga viva (todos los vanos, vanos adyacentes, alternos y aislados). Las demás combinaciones de C.9.2.1 no aplican a una viga solo con D y L.`,
    NUMERAL_PATRON_CARGA_VIVA,
  );

  // Estaciones de evaluación
  const estaciones: Estacion[] = [];
  const nSub = 40;
  let xg0 = 0;
  for (let k = 0; k < nt; k++) {
    const L = e.tramos[k].L;
    const xs = new Set<number>();
    for (let q = 0; q <= nSub; q++) xs.add((L * q) / nSub);
    const cI = e.apoyos[k] === 'libre' ? 0 : e.anchoApoyos[k] / 2;
    const cD = e.apoyos[k + 1] === 'libre' ? 0 : e.anchoApoyos[k + 1] / 2;
    [cI, L - cD, cI + dInf, L - cD - dInf].forEach((x) => x > 0 && x < L && xs.add(x));
    e.tramos[k].puntuales.forEach((p) => xs.add(p.a));
    for (const x of [...xs].sort((a, b) => a - b)) {
      const lado = x >= L ? false : true;
      const fD = fuerzasInternas(casoD, rD, k, x, lado);
      const fL = rL.map((r, j) => fuerzasInternas(casosL[j], r, k, x, lado));
      let MuMax = -Infinity;
      let MuMin = Infinity;
      let VuMax = -Infinity;
      let VuMin = Infinity;
      // Momento vivo de servicio con el patrón más desfavorable (superposición de vanos cargados)
      const MLmax = e.patronVivo
        ? fL.reduce((a, f) => a + Math.max(0, f.M), 0)
        : Math.max(
            0,
            fL.reduce((a, f) => a + f.M, 0),
          );
      const MLneg = e.patronVivo
        ? fL.reduce((a, f) => a + Math.min(0, f.M), 0)
        : Math.min(
            0,
            fL.reduce((a, f) => a + f.M, 0),
          );
      for (const comb of [
        { d: 1.4, l: 0 },
        { d: 1.2, l: 1.6 },
      ]) {
        for (const p of pats) {
          const M = comb.d * fD.M + comb.l * p.reduce((s, j) => s + fL[j].M, 0);
          const V = comb.d * fD.V + comb.l * p.reduce((s, j) => s + fL[j].V, 0);
          MuMax = Math.max(MuMax, M);
          MuMin = Math.min(MuMin, M);
          VuMax = Math.max(VuMax, V);
          VuMin = Math.min(VuMin, V);
        }
      }
      estaciones.push({
        tramo: k,
        x,
        xg: xg0 + x,
        MuMax,
        MuMin,
        VuMax,
        VuMin,
        MD: fD.M,
        ML: MLmax,
        MLneg,
        dServicio: 0,
      });
    }
    xg0 += L;
  }

  // Reacciones máximas mayoradas por apoyo
  const reaccionesMax = e.apoyos.map((_, nodo) => {
    const RD = rD.reacciones.find((r) => r.nodo === nodo)?.R[1] ?? 0;
    const RLs = rL.map((r) => r.reacciones.find((x) => x.nodo === nodo)?.R[1] ?? 0);
    return Math.max(1.4 * RD, ...pats.map((p) => 1.2 * RD + 1.6 * p.reduce((s, j) => s + RLs[j], 0)));
  });

  // Diseño por tramo
  const tramos: ResultadoTramo[] = [];
  const Ab = (num: number) => barra(num).area;
  const AbMont = Ab(e.montaje.numero) * e.montaje.cantidad;
  const AsNegApoyo = new Array<number>(nt + 1).fill(0);
  const MuNegApoyo = new Array<number>(nt + 1).fill(0);
  const ancho = (nb: number, num: number) =>
    2 * (e.recubrimiento + dbE) +
    nb * barra(num).db +
    (nb - 1) * Math.max(barra(num).db, SEPARACION_LIBRE_MIN);
  const nBarras = (As: number, num: number) => Math.max(2, Math.ceil(As / Ab(num) - 1e-9));
  for (let k = 0; k < nt; k++) {
    const L = e.tramos[k].L;
    const est = estaciones.filter((s) => s.tramo === k);
    const cI = e.apoyos[k] === 'libre' ? 0 : e.anchoApoyos[k] / 2;
    const cD = e.apoyos[k + 1] === 'libre' ? 0 : e.anchoApoyos[k + 1] / 2;
    const enCara = (x: number, izq: boolean) =>
      est.reduce((b, s) => (Math.abs(s.x - x) < Math.abs(b.x - x) ? s : b), est[izq ? 0 : est.length - 1]);
    const umbral = 1e3; // 0.001 kN·m: valores menores son ruido numérico
    const limpiar = (M: number) => (M > umbral ? M : 0);
    const MuPos = limpiar(Math.max(0, ...est.map((s) => s.MuMax)));
    const MuNegIzq = limpiar(-Math.min(0, enCara(cI, true).MuMin));
    const MuNegDer = limpiar(-Math.min(0, enCara(L - cD, false).MuMin));
    t.seccion(`Tramo ${k + 1}: flexión`, NUMERAL_MOMENTO_CARA);
    t.valor('Momento positivo máximo mayorado', MuPos / 1e6, 'kN·m', 'M_u^+');
    t.valor(
      'Momento negativo en la cara izquierda',
      MuNegIzq / 1e6,
      'kN·m',
      'M_u^-',
      undefined,
      NUMERAL_MOMENTO_CARA,
    );
    t.valor(
      'Momento negativo en la cara derecha',
      MuNegDer / 1e6,
      'kN·m',
      'M_u^-',
      undefined,
      NUMERAL_MOMENTO_CARA,
    );
    let AsPos = 0;
    let barrasInf = 0;
    if (MuPos > 0) {
      t.seccion(`Tramo ${k + 1}: diseño a momento positivo`, 'NSR-10 C.10');
      const dz = disenarFlexion(t, { Mu: MuPos, g, d: dInf, dp, fc: e.fc, fy: e.fy, positivo: true });
      AsPos = dz.As;
      barrasInf = nBarras(AsPos, e.barraInf);
      let capas: Capa[] = [{ y: dInf, As: barrasInf * Ab(e.barraInf) }];
      const maxCapa = Math.max(
        2,
        Math.floor(
          (e.b - 2 * (e.recubrimiento + dbE) + Math.max(barra(e.barraInf).db, SEPARACION_LIBRE_MIN)) /
            (barra(e.barraInf).db + Math.max(barra(e.barraInf).db, SEPARACION_LIBRE_MIN)),
        ),
      );
      if (barrasInf > maxCapa) {
        const d2 = dInf - barra(e.barraInf).db - SEPARACION_LIBRE_MIN;
        capas = [
          { y: dInf, As: maxCapa * Ab(e.barraInf) },
          { y: d2, As: (barrasInf - maxCapa) * Ab(e.barraInf) },
        ];
        t.nota(
          `Las ${barrasInf} barras no caben en una capa (máximo ${maxCapa}): se disponen en dos capas separadas 25 mm.`,
          'NSR-10 C.7.6.2',
        );
      }
      t.valor(
        `Refuerzo inferior colocado: ${barrasInf} ${barra(e.barraInf).id}`,
        barrasInf * Ab(e.barraInf),
        'mm²',
      );
      if (dz.AsComp > 0) {
        const nc = Math.ceil(dz.AsComp / Ab(e.montaje.numero));
        t.nota(
          `Se requieren ${n(dz.AsComp, 0)} mm² a compresión: coloque al menos ${nc} ${barra(e.montaje.numero).id} superiores corridas en este tramo.`,
        );
        capas.push({ y: dp, As: Math.max(dz.AsComp, AbMont) });
      }
      revisarFlexion(t, {
        g,
        capas,
        fc: e.fc,
        fy: e.fy,
        positivo: true,
        Mu: MuPos,
        etiqueta: `Tramo ${k + 1} (+)`,
      });
      t.verificar(
        `Tramo ${k + 1}: ancho necesario para ${Math.min(barrasInf, maxCapa)} barras por capa`,
        ancho(Math.min(barrasInf, maxCapa), e.barraInf),
        '<=',
        e.b,
        'mm',
        'NSR-10 C.7.6.1',
      );
      {
        const nc = Math.min(barrasInf, maxCapa);
        verificarFisuracion(t, {
          etiqueta: `Tramo ${k + 1} (+)`,
          s: nc > 1 ? (e.b - 2 * (e.recubrimiento + dbE) - barra(e.barraInf).db) / (nc - 1) : e.b,
          cc: e.recubrimiento + dbE,
          fy: e.fy,
        });
      }
    }
    const AsN = [MuNegIzq, MuNegDer].map((Mu, lado) => {
      if (Mu <= 0) return 0;
      t.seccion(
        `Tramo ${k + 1}: diseño a momento negativo, cara ${lado ? 'derecha' : 'izquierda'}`,
        'NSR-10 C.10',
      );
      const dz = disenarFlexion(t, {
        Mu,
        g,
        d: dSup,
        dp: e.recubrimiento + dbE + barra(e.barraInf).db / 2,
        fc: e.fc,
        fy: e.fy,
        positivo: false,
      });
      return dz.As;
    });
    AsNegApoyo[k] = Math.max(AsNegApoyo[k], AsN[0]);
    AsNegApoyo[k + 1] = Math.max(AsNegApoyo[k + 1], AsN[1]);
    MuNegApoyo[k] = Math.max(MuNegApoyo[k], MuNegIzq);
    MuNegApoyo[k + 1] = Math.max(MuNegApoyo[k + 1], MuNegDer);

    // Cortante
    t.seccion(`Tramo ${k + 1}: cortante`, NUMERAL_CORTANTE_D);
    // NSR-10 C.11.1.3 (c): Vu a d de la cara solo si no hay cargas concentradas entre la cara y la sección
    // crítica; si las hay, se diseña con el cortante en la cara.
    const cargaEntre = (x1: number, x2: number) =>
      e.tramos[k].puntuales.some((p) => (p.PD !== 0 || p.PL !== 0) && p.a > x1 + 1e-9 && p.a <= x2 + 1e-9);
    const puntualIzq = e.apoyos[k] !== 'libre' && cargaEntre(cI, cI + dInf);
    const puntualDer = e.apoyos[k + 1] !== 'libre' && cargaEntre(L - cD - dInf - 1e-9, L - cD - 2e-9);
    const xVi = e.apoyos[k] === 'libre' ? 0 : puntualIzq ? cI : cI + dInf;
    const xVd = e.apoyos[k + 1] === 'libre' ? L : puntualDer ? L - cD : L - cD - dInf;
    const sVi = est.reduce((b, s) => (Math.abs(s.x - xVi) < Math.abs(b.x - xVi) ? s : b), est[0]);
    const sVd = est.reduce(
      (b, s) => (Math.abs(s.x - xVd) < Math.abs(b.x - xVd) ? s : b),
      est[est.length - 1],
    );
    const Vi = Math.max(Math.abs(sVi.VuMax), Math.abs(sVi.VuMin));
    const Vd = Math.max(Math.abs(sVd.VuMax), Math.abs(sVd.VuMin));
    t.valor(
      puntualIzq
        ? 'Cortante mayorado en la cara izquierda (carga concentrada entre la cara y d)'
        : 'Cortante mayorado a d de la cara izquierda',
      Vi / 1e3,
      'kN',
      'V_u',
      undefined,
      NUMERAL_CORTANTE_D,
    );
    t.valor(
      puntualDer
        ? 'Cortante mayorado en la cara derecha (carga concentrada entre la cara y d)'
        : 'Cortante mayorado a d de la cara derecha',
      Vd / 1e3,
      'kN',
      'V_u',
      undefined,
      NUMERAL_CORTANTE_D,
    );
    const Av = e.ramas * Ab(e.estribo);
    const dc = disenarCortante(t, { Vu: Math.max(Vi, Vd), bw: e.b, d: dInf, fc: e.fc, fyt: e.fyt, Av });
    // zona central: separación máxima donde Vu ≤ φ(Vc + Vs con s máx)
    const sCentro = Math.max(25, Math.floor(Math.min(dc.sMax, dc.sAvMin) / 25) * 25);
    const VsCentro = Math.min((Av * Math.min(e.fyt, FYT_MAX_CORTANTE) * dInf) / sCentro, dc.VsMax);
    const phiVnCentro = PHI.cortante * (dc.Vc + VsCentro);
    const zonasFuera = est.filter((s) => Math.max(Math.abs(s.VuMax), Math.abs(s.VuMin)) > phiVnCentro);
    const zonaExt = zonasFuera.length
      ? Math.max(...zonasFuera.map((s) => (s.x < L / 2 ? s.x - cI : L - cD - s.x)))
      : 0;
    t.valor(
      'Separación en la zona central',
      sCentro,
      'mm',
      's = \\min(s_{max}, s_{A_{v,min}})',
      undefined,
      'NSR-10 C.11.4.5.1',
    );
    t.valor(
      'Longitud desde la cara donde se requiere la separación menor',
      Math.max(0, zonaExt),
      'mm',
      'V_u > \\phi(V_c + V_{s,centro})',
      `\\phi V_n = ${n(phiVnCentro / 1e3)}\\ \\text{kN}`,
    );

    tramos.push({
      MuPos,
      MuNegIzq,
      MuNegDer,
      VuIzq: Vi,
      VuDer: Vd,
      AsPos,
      AsNegIzq: AsN[0],
      AsNegDer: AsN[1],
      barrasInf,
      sEstribo: Math.min(dc.s, sCentro),
      sEstriboCentro: sCentro,
      zonaConfinada: Math.max(0, zonaExt),
      deflexionLargoPlazo: 0,
      deflexionLimite: 0,
      ie: Ig,
      hMin: hMins[k],
    });
  }

  // Refuerzo superior en apoyos
  t.seccion('Refuerzo superior en los apoyos', 'NSR-10 C.10');
  const barrasSupApoyo = AsNegApoyo.map((As, k) => {
    if (As <= 0) return 0;
    const extra = Math.max(0, As - AbMont);
    const nx = extra > 0 ? Math.ceil(extra / Ab(e.barraSup) - 1e-9) : 0;
    t.valor(
      `Apoyo ${k + 1}: As requerido ${n(As, 0)} mm² → ${e.montaje.cantidad} ${barra(e.montaje.numero).id} corridas + ${nx} ${barra(e.barraSup).id}`,
      AbMont + nx * Ab(e.barraSup),
      'mm²',
    );
    const ntot = e.montaje.cantidad + nx;
    const sep = Math.max(barra(e.barraSup).db, SEPARACION_LIBRE_MIN);
    const maxCapa = Math.max(
      2,
      Math.floor((e.b - 2 * (e.recubrimiento + dbE) + sep) / (barra(e.barraSup).db + sep)),
    );
    let capas: Capa[] = [{ y: dSup, As: AbMont + nx * Ab(e.barraSup) }];
    if (ntot > maxCapa) {
      const As1 = AbMont + (maxCapa - e.montaje.cantidad) * Ab(e.barraSup);
      capas = [
        { y: dSup, As: As1 },
        { y: dSup - barra(e.barraSup).db - SEPARACION_LIBRE_MIN, As: AbMont + nx * Ab(e.barraSup) - As1 },
      ];
      t.nota(
        `Las ${ntot} barras superiores no caben en una capa (máximo ${maxCapa}): se disponen en dos capas.`,
        'NSR-10 C.7.6.2',
      );
    }
    revisarFlexion(t, {
      g,
      capas,
      fc: e.fc,
      fy: e.fy,
      positivo: false,
      Mu: MuNegApoyo[k],
      etiqueta: `Apoyo ${k + 1} (−)`,
    });
    t.verificar(
      `Apoyo ${k + 1}: ancho necesario para las barras superiores de una capa`,
      ancho(Math.min(ntot, maxCapa), e.barraSup),
      '<=',
      e.b,
      'mm',
      'NSR-10 C.7.6.1',
    );
    {
      const nc = Math.min(ntot, maxCapa);
      verificarFisuracion(t, {
        etiqueta: `Apoyo ${k + 1} (−)`,
        s: nc > 1 ? (e.b - 2 * (e.recubrimiento + dbE) - barra(e.barraSup).db) / (nc - 1) : e.b,
        cc: e.recubrimiento + dbE,
        fy: e.fy,
      });
    }
    return nx;
  });

  // Deflexiones
  t.seccion('Deflexiones en servicio', 'NSR-10 C.9.5.2');
  const nMod = 200000 / Ec;
  const fPos = franjasViga(g, true);
  const Mcr = momentoFisuracion(fPos, e.fc, true);
  t.valor(
    'Momento de fisuración',
    Mcr / 1e6,
    'kN·m',
    "M_{cr} = f_r I_g / y_t,\\quad f_r = 0.62\\sqrt{f'_c}",
    undefined,
    'NSR-10 C.9.5.2.3',
  );
  const IgPos = inerciaBruta(fPos);
  // Voladizos: Ie y ρ' en el apoyo (C.9.5.2.4, C.9.5.2.5): sección con tracción arriba, As superior colocado y
  // refuerzo inferior a compresión. Las franjas se miden desde la cara comprimida (inferior).
  const fNeg = [...fPos].map((x) => ({ y0: e.h - x.y1, y1: e.h - x.y0, b: x.b })).sort((a, b) => a.y0 - b.y0);
  const McrNeg = momentoFisuracion(fPos, e.fc, false);
  if (e.tramos.some((_, k) => condicion(k) === 'voladizo'))
    t.valor(
      'Momento de fisuración con tracción arriba (voladizos)',
      McrNeg / 1e6,
      'kN·m',
      'M_{cr} = f_r I_g / y_t',
      undefined,
      'NSR-10 C.9.5.2.3',
    );
  const apoyoVoladizo = (k: number) => (e.apoyos[k] === 'libre' ? k + 1 : k);
  const AsSupApoyo = (j: number) => AbMont + (barrasSupApoyo[j] ?? 0) * Ab(e.barraSup);
  const Ie = (Ma: number, k: number, conCarga: string) => {
    const vol = condicion(k) === 'voladizo';
    const AsInf = tramos[k].barrasInf * Ab(e.barraInf);
    const { Icr } = vol
      ? inerciaFisurada(fNeg, nMod, AsSupApoyo(apoyoVoladizo(k)), dSup, AsInf, e.h - dInf)
      : inerciaFisurada(fPos, nMod, AsInf || AbMont, dInf, AbMont, dp);
    const ie = inerciaEfectiva(vol ? McrNeg : Mcr, Ma, IgPos, Icr);
    t.valor(
      `Tramo ${k + 1}: Ie con ${conCarga}${vol ? ' (voladizo: sección en el apoyo, tracción arriba)' : ''} (Ma = ${n(Ma / 1e6)} kN·m, Icr = ${n(Icr, 0)} mm⁴)`,
      ie,
      'mm⁴',
      'I_e = (M_{cr}/M_a)^3 I_g + [1-(M_{cr}/M_a)^3]I_{cr} \\le I_g',
      undefined,
      vol ? 'NSR-10 C.9.5.2.3 y C.9.5.2.4' : 'NSR-10 C.9.5.2.3',
    );
    return ie;
  };
  // Momentos de servicio en el centro de cada tramo (o en el apoyo para voladizos, con la viva negativa)
  const xi = XI_TIEMPO.find((x) => x.meses === e.xiMeses)?.xi ?? 2.0;
  const Ma = (k: number, fL: number) => {
    const est = estaciones.filter((s) => s.tramo === k);
    if (condicion(k) === 'voladizo') {
      const s = est.reduce((b, x) => (Math.abs(x.MD) > Math.abs(b.MD) ? x : b), est[0]);
      return Math.abs(s.MD + fL * s.MLneg);
    }
    const s = est.reduce((b, x) => (x.MD + x.ML > b.MD + b.ML ? x : b), est[0]);
    return Math.abs(s.MD + fL * s.ML);
  };
  const IeD = e.tramos.map((_, k) => Ie(Ma(k, 0), k, 'D'));
  const IeDL = e.tramos.map((_, k) => Ie(Ma(k, 1), k, 'D + L'));
  const IeS = e.tramos.map((_, k) => Ie(Ma(k, e.fraccionLSostenida), k, 'cargas sostenidas'));
  const flecha = (I: number[], fD: number, fL: number, cargado: (j: number) => boolean = () => true) => {
    const m = modelo(e, { E: Ec, I }, (k) => {
      const l = cargado(k) ? fL : 0;
      return {
        w: fD * (e.tramos[k].wD + wpp) + l * e.tramos[k].wL,
        P: e.tramos[k].puntuales.map((p) => ({ a: p.a, P: fD * p.PD + l * p.PL })),
      };
    });
    return analizarPortico(m);
  };
  const r_D = flecha(IeD, 1, 0);
  const r_DL = flecha(IeDL, 1, 1);
  const r_S = flecha(IeS, 1, e.fraccionLSostenida);
  const dmax = (r: ResultadoPortico, k: number) =>
    Math.max(...r.elementos[k].diagrama.map((p) => Math.abs(p.v)));
  const caso = TABLA_C95B[e.casoDeflexion];
  for (let k = 0; k < nt; k++) {
    const dD = dmax(r_D, k);
    // ΔL con la viva en los vanos alternos que maximizan la flecha del tramo k (si se usa el patrón de viva)
    const dDL =
      e.patronVivo && nt > 1
        ? dmax(
            flecha(IeDL, 1, 1, (j) => (j - k) % 2 === 0),
            k,
          )
        : dmax(r_DL, k);
    const dS = dmax(r_S, k);
    const dL = Math.max(0, dDL - dD);
    const vol = condicion(k) === 'voladizo';
    // ρ' en el centro de la luz (simple o continuo) o en el apoyo (voladizo), C.9.5.2.5
    const rhoP = vol ? (tramos[k].barrasInf * Ab(e.barraInf)) / (e.b * dSup) : AbMont / (e.b * dInf);
    const lam = factorLargoPlazo(xi, rhoP);
    t.valor(
      `Tramo ${k + 1}: deflexión inmediata por carga viva`,
      dL,
      'mm',
      e.patronVivo && nt > 1
        ? '\\Delta_L = \\Delta_{D+L,\\text{patrón}} - \\Delta_D'
        : '\\Delta_L = \\Delta_{D+L} - \\Delta_D',
      `${n(dDL)} - ${n(dD)}`,
      'NSR-10 C.9.5.2.2',
    );
    t.valor(
      `Tramo ${k + 1}: factor de largo plazo`,
      lam,
      '',
      "\\lambda_\\Delta = \\frac{\\xi}{1+50\\rho'}",
      `\\frac{${n(xi, 1)}}{1+50\\cdot${n(rhoP, 5)}}`,
      'NSR-10 C.9.5.2.5',
    );
    const Lc = e.tramos[k].L;
    let calc: number;
    let desc: string;
    if (e.casoDeflexion === 'cubiertaSinElementos' || e.casoDeflexion === 'entrepisoSinElementos') {
      calc = dL;
      desc = 'inmediata por L';
    } else {
      calc = lam * dS + dL * (1 - e.fraccionLSostenida);
      desc = 'λΔ·Δsost + ΔL adicional';
      t.valor(
        `Tramo ${k + 1}: deflexión después de instalar los elementos no estructurales`,
        calc,
        'mm',
        '\\lambda_\\Delta\\Delta_{sost} + \\Delta_{L,adic}',
        `${n(lam)}\\cdot${n(dS)} + ${n(dL * (1 - e.fraccionLSostenida))}`,
        'NSR-10 Tabla C.9.5(b)',
      );
    }
    const lim = Lc / caso.divisor;
    t.verificar(
      `Tramo ${k + 1}: deflexión ${desc} ≤ ℓ/${caso.divisor}`,
      calc,
      '<=',
      lim,
      'mm',
      'NSR-10 Tabla C.9.5(b)',
    );
    tramos[k].deflexionLargoPlazo = calc;
    tramos[k].deflexionLimite = lim;
    tramos[k].ie = IeDL[k];
  }
  // Curva de deflexión total (para el gráfico)
  const vEn = (r: ResultadoPortico, k: number, x: number) => {
    const d = r.elementos[k].diagrama;
    for (let q = 1; q < d.length; q++)
      if (d[q].x >= x) {
        const h = d[q].x - d[q - 1].x;
        return h > 0 ? d[q - 1].v + ((d[q].v - d[q - 1].v) * (x - d[q - 1].x)) / h : d[q].v;
      }
    return d[d.length - 1].v;
  };
  const lamG = factorLargoPlazo(xi, AbMont / (e.b * dInf));
  for (const s of estaciones)
    s.dServicio =
      lamG * vEn(r_S, s.tramo, s.x) +
      (vEn(r_DL, s.tramo, s.x) - vEn(r_D, s.tramo, s.x)) * (1 - e.fraccionLSostenida);

  // Despiece
  t.seccion('Despiece y longitudes de desarrollo', 'NSR-10 C.12');
  const despiece: ItemAcero[] = [];
  const cbInf = e.recubrimiento + dbE + barra(e.barraInf).db / 2;
  const ldInf = longitudDesarrollo({ numero: e.barraInf, fc: e.fc, fy: e.fy, superior: false, cb: cbInf }, t);
  const ldSup = longitudDesarrollo(
    {
      numero: e.barraSup,
      fc: e.fc,
      fy: e.fy,
      superior: true,
      cb: e.recubrimiento + dbE + barra(e.barraSup).db / 2,
    },
    t,
  );
  const ldMont = longitudDesarrollo(
    {
      numero: e.montaje.numero,
      fc: e.fc,
      fy: e.fy,
      superior: true,
      cb: e.recubrimiento + dbE + barra(e.montaje.numero).db / 2,
    },
    t,
  );
  const ldhSup = longitudGancho({ numero: e.barraSup, fc: e.fc, fy: e.fy }, t);
  const ldhMont = longitudGancho({ numero: e.montaje.numero, fc: e.fc, fy: e.fy });
  // Anclaje de las barras superiores con gancho en los apoyos exteriores (C.12.12.1, C.12.5): ℓdh debe caber
  // dentro del apoyo descontando el recubrimiento.
  [0, nt].forEach((k) => {
    if (e.apoyos[k] === 'libre') return;
    const disponible = e.anchoApoyos[k] - e.recubrimiento;
    if (e.anchoApoyos[k] <= 0) {
      t.nota(`Apoyo ${k + 1}: sin ancho de apoyo; no se verifica el anclaje con gancho.`, 'NSR-10 C.12.12.1');
      return;
    }
    t.verificar(
      `Apoyo exterior ${k + 1}: ℓdh de las barras superiores cabe en el apoyo (ancho − recubrimiento)`,
      Math.max(ldhSup, ldhMont),
      '<=',
      disponible,
      'mm',
      'NSR-10 C.12.12.1, C.12.5.2',
    );
  });
  const ganchoLong = (num: number) => GANCHOS.g90.extension * barra(num).db;
  const Ltot = e.tramos.reduce((s, x) => s + x.L, 0);
  const extIzq = e.apoyos[0] === 'libre' ? 0 : e.anchoApoyos[0] / 2;
  const extDer = e.apoyos[nt] === 'libre' ? 0 : e.anchoApoyos[nt] / 2;
  const largoViga = Ltot + extIzq + extDer;
  const traslapo = (ld: number) => Math.max(EMPALME_CLASE_B.minimo, EMPALME_CLASE_B.factor * ld);
  const conTraslapos = (L: number, ld: number) => {
    const piezas = Math.max(1, Math.ceil(L / e.longitudComercial));
    return L + (piezas - 1) * traslapo(ld);
  };
  // Montaje superior corrido
  {
    const L0 =
      largoViga -
      2 * e.recubrimiento +
      (e.apoyos[0] === 'libre' ? 0 : ganchoLong(e.montaje.numero)) +
      (e.apoyos[nt] === 'libre' ? 0 : ganchoLong(e.montaje.numero));
    despiece.push({
      numero: e.montaje.numero,
      descripcion: `Superior corrida (${e.montaje.cantidad} barras), con gancho de 90° en extremos apoyados`,
      cantidad: e.montaje.cantidad,
      longitud: conTraslapos(L0, ldMont),
    });
  }
  // Inferior por tramo
  for (let k = 0; k < nt; k++) {
    const L = e.tramos[k].L;
    const nb = Math.max(tramos[k].barrasInf, 2);
    const extremo = (izq: boolean) => {
      const idx = izq ? k : k + 1;
      if (e.apoyos[idx] === 'libre') return -e.recubrimiento;
      const exterior = idx === 0 || idx === nt;
      if (exterior) return e.anchoApoyos[idx] / 2 - e.recubrimiento + ganchoLong(e.barraInf);
      return traslapo(ldInf) / 2;
    };
    const longitud = L + extremo(true) + extremo(false);
    despiece.push({
      numero: e.barraInf,
      descripcion: `Tramo ${k + 1}: inferior (${nb} barras)`,
      cantidad: nb,
      longitud,
    });
  }
  // Superior adicional en apoyos: se extiende hasta el punto de inflexión + max(d, 12db, ℓn/16) y al menos ℓd desde la cara
  for (let a = 0; a <= nt; a++) {
    const nx = barrasSupApoyo[a];
    if (!nx) continue;
    const ext = [a - 1, a]
      .filter((k) => k >= 0 && k < nt)
      .map((k) => {
        const L = e.tramos[k].L;
        const est = estaciones.filter((s) => s.tramo === k);
        const izq = k === a; // el apoyo está a la izquierda del tramo k
        const cara = e.anchoApoyos[a] / 2;
        // distancia al punto donde la envolvente negativa se anula
        let xPI: number;
        if (izq) {
          const p = est.find((s) => s.x > cara && s.MuMin >= -1e-6);
          xPI = p ? p.x : L;
        } else {
          const p = [...est].reverse().find((s) => s.x < L - cara && s.MuMin >= -1e-6);
          xPI = p ? L - p.x : L;
        }
        const ln = L - (e.anchoApoyos[k] + e.anchoApoyos[k + 1]) / 2;
        const extension = Math.max(dSup, EXTENSION_CORTE_DB * barra(e.barraSup).db, ln / NEGATIVO_PI.divLuz);
        const largo = Math.min(L, Math.max(xPI + extension, cara + ldSup));
        t.valor(
          `Apoyo ${a + 1}, hacia el tramo ${k + 1}: longitud desde el eje del apoyo`,
          largo,
          'mm',
          '\\max(x_{PI} + \\max(d, 12d_b, \\ell_n/16),\\ c/2 + \\ell_d)',
          `\\max(${n(xPI, 0)} + ${n(extension, 0)},\\ ${n(cara, 0)} + ${n(ldSup, 0)})`,
          'NSR-10 C.12.12.3',
        );
        return largo;
      });
    const exterior = a === 0 || a === nt;
    const largo =
      ext.reduce((s, x) => s + x, 0) +
      (exterior ? e.anchoApoyos[a] / 2 - e.recubrimiento + ganchoLong(e.barraSup) : 0);
    despiece.push({
      numero: e.barraSup,
      descripcion: `Apoyo ${a + 1}: superior adicional (${nx} barras)`,
      cantidad: nx,
      longitud: largo,
    });
  }
  // Estribos
  const perim = 2 * (e.b - 2 * e.recubrimiento) + 2 * (e.h - 2 * e.recubrimiento);
  const gancho = Math.max(GANCHOS.estribo135 * dbE, GANCHOS.sismico.minimo);
  const largoEstribo = perim + 2 * gancho;
  for (let k = 0; k < nt; k++) {
    const L = e.tramos[k].L;
    const ln =
      L -
      (e.apoyos[k] === 'libre' ? 0 : e.anchoApoyos[k] / 2) -
      (e.apoyos[k + 1] === 'libre' ? 0 : e.anchoApoyos[k + 1] / 2);
    const tr = tramos[k];
    const z = Math.min(ln / 2, tr.zonaConfinada);
    const nz = z > 0 ? 2 * Math.ceil(z / tr.sEstribo) : 0;
    const nc = Math.max(1, Math.ceil((ln - 2 * z) / tr.sEstriboCentro)) + 1;
    const cant = nz + nc;
    despiece.push({
      numero: e.estribo,
      descripcion: `Tramo ${k + 1}: estribos ${barra(e.estribo).id}${z > 0 ? ` ${nz / 2} c/${tr.sEstribo} mm en cada extremo y` : ''} resto c/${tr.sEstriboCentro} mm (gancho 135°)`,
      cantidad: cant,
      longitud: largoEstribo,
    });
  }
  t.valor(
    'Longitud de cada estribo',
    largoEstribo,
    'mm',
    '2(b-2r)+2(h-2r)+2\\max(6d_b, 75)',
    undefined,
    'NSR-10 C.7.1.3, C.7.1.4',
  );
  const conc = cantidades(
    despiece,
    (e.b * e.h + (e.bf > e.b ? (e.bf - e.b) * e.hf : 0)) * largoViga,
    (e.b + 2 * e.h) * largoViga,
  );
  t.nota(
    `Barras de longitud comercial ${n(e.longitudComercial / 1000, 1)} m: los traslapos Clase B (1.3ℓd) se incluyen en las longitudes.`,
    'NSR-10 C.12.15.1',
  );

  return t.resultado({
    estaciones,
    tramos,
    barrasSupApoyo,
    reaccionesMax,
    cantidades: conc,
    despiece,
    d: dInf,
    Ec,
    combinaciones,
  });
}
