/**
 * Módulo 1.3 — Losas en una dirección, macizas y aligeradas (nervadas), NSR-10 Título C.
 * Se analiza una franja: 1 m de ancho (maciza) o un nervio con su ancho aferente (aligerada).
 * Flexión C.10 (mínimo C.10.5.4 / C.7.12 en macizas, C.10.5.1 en nervios), cortante sin estribos (C.11.4.6.1),
 * Vc + 10 % en nervadas (C.8.13.8), geometría de C.8.13 (Decretos 092/2011 y 340/2012), espesor mínimo
 * (Tabla C.9.5(a)), deflexiones (C.9.5.2) y refuerzo de retracción y temperatura (C.7.12).
 * Unidades internas: N, mm, MPa. Cargas superficiales en N/mm² (MPa).
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import {
  C95A_FY,
  NERVADA,
  NUMERAL_COMBINACIONES,
  NUMERAL_CORTANTE_D,
  NUMERAL_MOMENTO_CARA,
  NUMERAL_PATRON_CARGA_VIVA,
  NEGATIVO_PI,
  PHI,
  SEPARACION_LIBRE_MIN,
  SEPARACION_MAX_LOSA,
  SEPARACION_RETRACCION,
  TABLA_C95A,
  TABLA_C95B,
  VC_COEF,
  XI_TIEMPO,
  cuantiaRetraccion,
  type Apoyo95,
  type CasoDeflexion,
  RECUBRIMIENTO,
  ALA_T,
  GANCHOS,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { moduloConcreto, pesoUnitario } from '../../materiales/materiales';
import { separacionMaxFisuracion, verificarFisuracion } from '../fisuracion';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import {
  deflexionEn,
  deflexionMaxima,
  envolvente,
  servicio,
  type EstacionContinua,
  type ModeloContinuo,
  type TipoApoyoContinuo,
} from '../continua';
import { raizFc } from '../cortante';
import {
  factorLargoPlazo,
  inerciaBruta,
  inerciaEfectiva,
  inerciaFisurada,
  momentoFisuracion,
} from '../deflexion';
import { longitudDesarrollo } from '../desarrollo';
import { disenarFlexion, franjasViga, revisarFlexion, type GeometriaViga } from '../flexion';

export type TipoLosa = 'maciza' | 'aligerada';
export type TipoAligeramiento = 'permanente' | 'removible';

export interface TramoLosa {
  L: number; // mm, entre ejes de apoyos
  qD: number; // N/mm², carga muerta sobreimpuesta (acabados, muros divisorios…)
  qL: number; // N/mm², carga viva
}

export interface EntradaLosa {
  tipo: TipoLosa;
  fc: number;
  fy: number;
  h: number;
  recubrimiento: number; // libre, mm
  barraInf: number;
  barraSup: number;
  barraTemp: number;
  // Aligerada
  bw: number; // ancho del nervio
  sNervios: number; // separación centro a centro
  hf: number; // espesor de la loseta superior
  aligeramiento: TipoAligeramiento;
  pesoAligeramiento: number; // N/mm² de losa (bloques, casetones perdidos), 0 si es removible
  tramos: TramoLosa[];
  apoyos: TipoApoyoContinuo[];
  anchoApoyos: number[];
  /** Dimensión de la losa perpendicular a la luz, para cantidades de obra. */
  anchoLosa: number;
  pesoPropio: boolean;
  patronVivo: boolean;
  casoDeflexion: CasoDeflexion;
  xiMeses: number;
  fraccionLSostenida: number;
}

export interface Refuerzo {
  As: number; // requerido por franja
  n: number; // barras por nervio (aligerada) o 0
  s: number; // separación (maciza) o 0
  texto: string;
}

export interface ResultadoTramoLosa {
  MuPos: number;
  MuNegIzq: number;
  MuNegDer: number;
  Vu: number;
  phiVc: number;
  inf: Refuerzo;
  hMin: number;
  deflexion: number;
  deflexionLimite: number;
  riostras: number;
}

export interface ValoresLosa {
  franja: number; // ancho de la franja analizada
  pesoPropio: number; // N/mm²
  d: number;
  estaciones: (EstacionContinua & { dServicio: number })[];
  tramos: ResultadoTramoLosa[];
  apoyos: (Refuerzo & { Mu: number; longitudIzq: number; longitudDer: number })[];
  temperatura: { As: number; s: number; texto: string };
  reaccionesMax: number[]; // N/mm de ancho de losa
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
}

export const losaPorDefecto: EntradaLosa = {
  tipo: 'aligerada',
  fc: 21,
  fy: 420,
  h: 400,
  recubrimiento: 20,
  barraInf: 4,
  barraSup: 4,
  barraTemp: 2,
  bw: 120,
  sNervios: 800,
  hf: 50,
  aligeramiento: 'removible',
  pesoAligeramiento: 0,
  tramos: [
    { L: 5000, qD: 3.0e-3, qL: 1.8e-3 },
    { L: 5500, qD: 3.0e-3, qL: 1.8e-3 },
  ],
  apoyos: ['articulado', 'articulado', 'articulado'],
  anchoApoyos: [300, 300, 300],
  anchoLosa: 6000,
  pesoPropio: true,
  patronVivo: true,
  casoDeflexion: 'conElementosNoFragiles',
  xiMeses: 60,
  fraccionLSostenida: 0.25,
};

export function validarLosa(e: EntradaLosa): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.h, 'Espesor h', 80, 1500, 'mm').rango(e.recubrimiento, 'Recubrimiento', 15, 100, 'mm');
  v.condicion(e.tramos.length >= 1 && e.tramos.length <= 12, 'Defina entre 1 y 12 tramos.');
  v.condicion(e.apoyos.length === e.tramos.length + 1, 'Debe haber un apoyo más que tramos.');
  v.condicion(e.anchoApoyos.length === e.apoyos.length, 'Falta el ancho de algún apoyo.');
  e.tramos.forEach((t, i) => {
    v.rango(t.L, `Luz del tramo ${i + 1}`, 500, 20000, 'mm');
    v.rango(t.qD, `Carga muerta del tramo ${i + 1}`, 0, 0.1, 'N/mm²');
    v.rango(t.qL, `Carga viva del tramo ${i + 1}`, 0, 0.1, 'N/mm²');
  });
  e.apoyos.forEach((a, i) => {
    if (a === 'libre' && i > 0 && i < e.apoyos.length - 1)
      v.condicion(false, `Apoyo ${i + 1}: solo los extremos pueden ser libres (voladizos).`);
  });
  if (e.apoyos[0] === 'libre' && e.apoyos[e.apoyos.length - 1] === 'libre' && e.tramos.length < 3)
    v.condicion(false, 'Con dos extremos libres se necesitan al menos tres tramos.');
  v.condicion(
    e.apoyos.filter((a) => a !== 'libre').length >= 2 || e.apoyos.some((a) => a === 'empotrado'),
    'La losa es inestable: necesita dos apoyos o un empotramiento.',
  );
  e.anchoApoyos.forEach((c, i) => v.rango(c, `Ancho del apoyo ${i + 1}`, 0, 2000, 'mm'));
  v.rango(e.anchoLosa, 'Ancho de la losa', 300, 100000, 'mm');
  if (e.tipo === 'aligerada') {
    v.rango(e.bw, 'Ancho del nervio', 50, 600, 'mm');
    v.condicion(e.sNervios > e.bw, 'La separación entre nervios debe ser mayor que su ancho.');
    v.condicion(e.hf > 0 && e.hf < e.h, 'El espesor de la loseta debe estar entre 0 y h.');
    v.rango(e.pesoAligeramiento, 'Peso del aligeramiento', 0, 0.01, 'N/mm²');
  }
  v.rango(e.fraccionLSostenida, 'Fracción sostenida de la carga viva', 0, 1);
  v.lanzar();
}

export function calcularLosa(e: EntradaLosa): Resultado<ValoresLosa> {
  validarLosa(e);
  const t = new Traza();
  t.verificar(
    'Recubrimiento libre (losas y viguetas no expuestas, barras No. 11 y menores)',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.interiorLosasNo11yMenores,
    'mm',
    `${RECUBRIMIENTO.numeral}(c)`,
  );
  if (e.tipo === 'aligerada') {
    const Lmin = Math.min(...e.tramos.map((x) => x.L));
    t.verificar(
      'Ancho efectivo del ala del nervio (separación) ≤ 1/4 de la luz menor',
      e.sNervios,
      '<=',
      ALA_T.fraccionLuz * Lmin,
      'mm',
      'NSR-10 C.8.12.2',
    );
    t.verificar(
      'Ala sobresaliente del nervio (s − bw)/2 ≤ 8 hf',
      (e.sNervios - e.bw) / 2,
      '<=',
      ALA_T.factorHf * e.hf,
      'mm',
      'NSR-10 C.8.12.2(a)',
    );
  }
  const nt = e.tramos.length;
  const ali = e.tipo === 'aligerada';
  const B = ali ? e.sNervios : 1000;
  const bw = ali ? e.bw : 1000;
  const g: GeometriaViga = ali ? { b: e.bw, h: e.h, bf: e.sNervios, hf: e.hf } : { b: 1000, h: e.h };
  const Ec = moduloConcreto(e.fc);
  const Ab = (k: number) => barra(k).area;
  const db = (k: number) => barra(k).db;
  const dInf = e.h - e.recubrimiento - db(e.barraInf) / 2;
  const dSup = e.h - e.recubrimiento - db(e.barraSup) / 2;
  const dp = e.recubrimiento + db(e.barraSup) / 2;

  t.seccion('Datos y franja de análisis', 'NSR-10 C.8.5');
  t.nota(
    ali
      ? `Se analiza un nervio con su ancho aferente de ${n(B, 0)} mm (separación centro a centro), como viga T.`
      : 'Se analiza una franja de 1 m de ancho como viga rectangular.',
  );
  t.valor(
    'Módulo de elasticidad del concreto',
    Ec,
    'MPa',
    "E_c = 4700\\sqrt{f'_c}",
    `4700\\sqrt{${n(e.fc)}}`,
    'NSR-10 C.8.5.1',
  );
  t.valor(
    'Altura efectiva del refuerzo inferior',
    dInf,
    'mm',
    'd = h - r - d_b/2',
    `${n(e.h)} - ${n(e.recubrimiento)} - ${n(db(e.barraInf) / 2)}`,
  );
  const gamma = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const areaConcreto = ali ? e.sNervios * e.hf + e.bw * (e.h - e.hf) : 1000 * e.h; // por franja
  const qPP = e.pesoPropio ? (gamma * areaConcreto) / B + (ali ? e.pesoAligeramiento : 0) : 0;
  if (e.pesoPropio)
    t.valor(
      'Peso propio por unidad de área',
      qPP * 1e3,
      'kN/m²',
      ali ? '\\gamma_c\\,\\frac{s\\,h_f + b_w (h-h_f)}{s} + q_{alig}' : '\\gamma_c h',
      ali
        ? `${n(gamma * 1e6, 1)}\\cdot\\frac{${n(e.sNervios)}\\cdot${n(e.hf)} + ${n(e.bw)}\\cdot${n(e.h - e.hf)}}{${n(e.sNervios)}} + ${n(e.pesoAligeramiento * 1e3, 2)}`
        : `${n(gamma * 1e6, 1)}\\cdot${n(e.h / 1000, 3)}`,
      'NSR-10 Tabla B.3.2-1',
    );

  // Requisitos geométricos de losas nervadas
  if (ali) {
    t.seccion('Requisitos geométricos de la losa nervada', 'NSR-10 C.8.13');
    t.verificar(
      'Ancho del nervio (parte superior)',
      e.bw,
      '>=',
      NERVADA.anchoMinSuperior,
      'mm',
      'NSR-10 C.8.13.2',
    );
    t.verificar('Ancho promedio del nervio', e.bw, '>=', NERVADA.anchoMinPromedio, 'mm', 'NSR-10 C.8.13.2');
    t.verificar(
      'Altura del nervio ≤ 5 veces su ancho',
      e.h,
      '<=',
      NERVADA.alturaMaxSobreAncho * e.bw,
      'mm',
      'NSR-10 C.8.13.2',
    );
    t.verificar(
      'Separación entre nervios ≤ 2.5h y ≤ 1.20 m',
      e.sNervios,
      '<=',
      Math.min(NERVADA.separacionFactorH * e.h, NERVADA.separacionMax),
      'mm',
      'NSR-10 C.8.13.3',
    );
    const libre = e.sNervios - e.bw;
    const hfMin = Math.max(
      e.aligeramiento === 'permanente' ? NERVADA.losetaMinPermanente : NERVADA.losetaMin,
      libre / NERVADA.losetaDivisorLibre,
    );
    t.verificar(
      `Espesor de la loseta ≥ ${e.aligeramiento === 'permanente' ? 40 : 45} mm y ≥ 1/20 de la luz libre entre nervios`,
      e.hf,
      '>=',
      hfMin,
      'mm',
      'NSR-10 C.8.13.6 (Decreto 340/2012)',
    );
  }

  // Espesor mínimo
  t.seccion('Espesor mínimo sin cálculo de deflexiones', 'NSR-10 Tabla C.9.5(a)');
  const factorFy = Math.abs(e.fy - 420) < 1e-9 ? 1 : C95A_FY.base + e.fy / C95A_FY.div;
  const condicion = (k: number): Apoyo95 => {
    if (e.apoyos[k] === 'libre' || e.apoyos[k + 1] === 'libre') return 'voladizo';
    const ci = k > 0 || e.apoyos[k] === 'empotrado';
    const cd = k < nt - 1 || e.apoyos[k + 1] === 'empotrado';
    return ci && cd ? 'ambosContinuos' : ci || cd ? 'unContinuo' : 'simple';
  };
  const fila = ali ? TABLA_C95A.vigaONervada : TABLA_C95A.losaMaciza;
  const hMins = e.tramos.map((tr, k) => {
    const div = fila[condicion(k)];
    const hm = (tr.L / div) * factorFy;
    t.valor(
      `Tramo ${k + 1}`,
      hm,
      'mm',
      `h_{min} = \\ell/${div}`,
      `${n(tr.L)}/${div}`,
      'NSR-10 Tabla C.9.5(a)',
    );
    return hm;
  });
  const cumpleTabla = e.h >= Math.max(...hMins) - 1e-9;
  t.nota(
    cumpleTabla
      ? 'El espesor cumple la tabla; las deflexiones se calculan de todos modos como información y se verifican.'
      : 'El espesor es menor que el de la tabla: las deflexiones se calculan y se verifican explícitamente.',
    'NSR-10 C.9.5.2.1',
  );

  // Análisis
  t.seccion('Análisis estructural y combinaciones', NUMERAL_COMBINACIONES);
  const Ig = inerciaBruta(franjasViga(g, true));
  const mod: ModeloContinuo = {
    tramos: e.tramos.map((tr) => ({ L: tr.L, wD: (tr.qD + qPP) * B, wL: tr.qL * B })),
    apoyos: e.apoyos,
    anchoApoyos: e.anchoApoyos,
    E: Ec,
    I: e.tramos.map(() => Ig),
    A: areaConcreto * 100,
    patronVivo: e.patronVivo,
  };
  const cara = (k: number) => ({
    cI: e.apoyos[k] === 'libre' ? 0 : e.anchoApoyos[k] / 2,
    cD: e.apoyos[k + 1] === 'libre' ? 0 : e.anchoApoyos[k + 1] / 2,
  });
  const env = envolvente(mod, (k) => {
    const { cI, cD } = cara(k);
    const L = e.tramos[k].L;
    return [cI, L - cD, cI + dInf, L - cD - dInf];
  });
  t.nota(
    `Se evalúan 1.4D y 1.2D + 1.6L con ${env.patrones.length} disposiciones de carga viva. Cargas por franja: w = q·${n(B, 0)} mm.`,
    NUMERAL_PATRON_CARGA_VIVA,
  );

  const asMinFranja = cuantiaRetraccion(e.fy) * 1000 * e.h; // por metro, maciza
  const sMaxPrincipal = Math.min(SEPARACION_MAX_LOSA.factorH * e.h, SEPARACION_MAX_LOSA.maximo);
  const armar = (
    As: number,
    num: number,
    etiqueta: string,
    positivo: boolean,
    d: number,
    Mu: number,
  ): Refuerzo => {
    if (ali) {
      const nb = Math.max(1, Math.ceil(As / Ab(num) - 1e-9));
      const caben = Math.max(
        1,
        Math.floor(
          (e.bw - 2 * e.recubrimiento + SEPARACION_LIBRE_MIN) /
            (db(num) + Math.max(db(num), SEPARACION_LIBRE_MIN)),
        ),
      );
      const capas = [{ y: d, As: nb * Ab(num) }];
      if (positivo)
        t.verificar(
          `${etiqueta}: ${nb} ${barra(num).id} caben en el nervio en una capa`,
          nb,
          '<=',
          caben,
          'barras',
          'NSR-10 C.7.6.1',
        );
      else
        t.verificar(
          `${etiqueta}: ${nb} ${barra(num).id} caben en el ancho del ala en una capa`,
          nb,
          '<=',
          Math.max(
            1,
            Math.floor(
              (e.sNervios - 2 * e.recubrimiento + SEPARACION_LIBRE_MIN) /
                (db(num) + Math.max(db(num), SEPARACION_LIBRE_MIN)),
            ),
          ),
          'barras',
          'NSR-10 C.7.6.1',
        );
      revisarFlexion(t, { g, capas, fc: e.fc, fy: e.fy, positivo, Mu, etiqueta });
      if (positivo)
        verificarFisuracion(t, {
          etiqueta,
          s: nb > 1 ? (e.bw - 2 * e.recubrimiento - db(num)) / (nb - 1) : e.bw,
          cc: e.recubrimiento,
          fy: e.fy,
        });
      return { As, n: nb, s: 0, texto: `${nb} ${barra(num).id} por nervio` };
    }
    const sCalc = (Ab(num) * 1000) / As;
    // Separación limitada también por fisuración (C.10.6.4), con cc = recubrimiento libre
    const sFis = separacionMaxFisuracion(e.fy, e.recubrimiento).sMax;
    const s = Math.max(50, Math.floor(Math.min(sCalc, sMaxPrincipal, sFis) / 10) * 10);
    t.valor(
      `${etiqueta}: separación de ${barra(num).id}`,
      s,
      'mm',
      's = \\min\\left(\\frac{A_b\\cdot 1000}{A_s},\\ 3h,\\ 450,\\ s_{fis}\\right)',
      `\\min\\left(\\frac{${n(Ab(num))}\\cdot1000}{${n(As, 0)}},\\ ${n(3 * e.h)},\\ 450,\\ ${n(sFis, 0)}\\right)`,
      'NSR-10 C.7.6.5, C.10.5.4 y C.10.6.4',
    );
    revisarFlexion(t, {
      g,
      capas: [{ y: d, As: (Ab(num) * 1000) / s }],
      fc: e.fc,
      fy: e.fy,
      positivo,
      Mu,
      etiqueta,
    });
    t.verificar(`${etiqueta}: separación ≤ 3h y ≤ 450 mm`, s, '<=', sMaxPrincipal, 'mm', 'NSR-10 C.7.6.5');
    verificarFisuracion(t, { etiqueta, s, cc: e.recubrimiento, fy: e.fy });
    return { As, n: 0, s, texto: `${barra(num).id} c/ ${s} mm` };
  };
  const disenar = (Mu: number, positivo: boolean) => {
    const d = positivo ? dInf : dSup;
    const dz = disenarFlexion(t, {
      Mu,
      g,
      d,
      dp: positivo ? dp : e.recubrimiento + db(e.barraInf) / 2,
      fc: e.fc,
      fy: e.fy,
      positivo,
      asMin: ali
        ? undefined
        : {
            valor: asMinFranja,
            formula: 'A_{s,min} = \\rho_{t}\\,b\\,h',
            sustitucion: `${n(cuantiaRetraccion(e.fy), 4)}\\cdot1000\\cdot${n(e.h)}`,
            numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
          },
    });
    t.verificar(
      'Requiere refuerzo a compresión (1 = sí; en losas no se admite, aumente h)',
      dz.doble ? 1 : 0,
      '<=',
      0,
      '',
      'NSR-10 C.10.3.4',
    );
    return dz.As;
  };

  const umbral = 1e3;
  const limpiar = (M: number) => (M > umbral ? M : 0);
  const tramos: ResultadoTramoLosa[] = [];
  const MuApoyo = new Array<number>(nt + 1).fill(0);
  for (let k = 0; k < nt; k++) {
    const L = e.tramos[k].L;
    const est = env.estaciones.filter((s) => s.tramo === k);
    const { cI, cD } = cara(k);
    const cerca = (x: number) =>
      est.reduce((b, s) => (Math.abs(s.x - x) < Math.abs(b.x - x) ? s : b), est[0]);
    const MuPos = limpiar(Math.max(0, ...est.map((s) => s.MuMax)));
    const MuNegIzq = limpiar(-Math.min(0, cerca(cI).MuMin));
    const MuNegDer = limpiar(-Math.min(0, cerca(L - cD).MuMin));
    MuApoyo[k] = Math.max(MuApoyo[k], MuNegIzq);
    MuApoyo[k + 1] = Math.max(MuApoyo[k + 1], MuNegDer);
    t.seccion(`Tramo ${k + 1}: momento positivo`, 'NSR-10 C.10');
    t.valor('Momento positivo máximo mayorado por franja', MuPos / 1e6, 'kN·m', 'M_u^+');
    let inf: Refuerzo = { As: 0, n: 0, s: 0, texto: '—' };
    if (MuPos > 0) inf = armar(disenar(MuPos, true), e.barraInf, `Tramo ${k + 1} (+)`, true, dInf, MuPos);
    else if (!ali) inf = armar(asMinFranja, e.barraInf, `Tramo ${k + 1} (mínimo)`, true, dInf, 0);

    // Cortante sin estribos
    t.seccion(`Tramo ${k + 1}: cortante`, NUMERAL_CORTANTE_D);
    const xVi = e.apoyos[k] === 'libre' ? 0 : cI + dInf;
    const xVd = e.apoyos[k + 1] === 'libre' ? L : L - cD - dInf;
    const Vu = Math.max(
      ...[cerca(xVi), cerca(xVd)].map((s) => Math.max(Math.abs(s.VuMax), Math.abs(s.VuMin))),
    );
    const fVc = ali ? NERVADA.factorVc : 1;
    const Vc = fVc * VC_COEF * raizFc(e.fc) * bw * dInf;
    const phiVc = PHI.cortante * Vc;
    t.valor(
      'Cortante mayorado a d de la cara del apoyo',
      Vu / 1e3,
      'kN',
      'V_u',
      undefined,
      NUMERAL_CORTANTE_D,
    );
    t.valor(
      'Resistencia del concreto',
      Vc / 1e3,
      'kN',
      ali ? "V_c = 1.1\\cdot0.17\\lambda\\sqrt{f'_c}\\,b_w d" : "V_c = 0.17\\lambda\\sqrt{f'_c}\\,b\\,d",
      `${ali ? '1.1\\cdot' : ''}0.17\\sqrt{${n(e.fc)}}\\cdot${n(bw)}\\cdot${n(dInf)}`,
      ali ? 'NSR-10 C.8.13.8 y C.11.2.1.1' : 'NSR-10 C.11.2.1.1',
    );
    t.verificar(
      `Tramo ${k + 1}: Vu ≤ φVc (losa sin refuerzo de cortante)`,
      Vu / 1e3,
      '<=',
      phiVc / 1e3,
      'kN',
      'NSR-10 C.11.4.6.1',
    );
    // Riostras (viguetas transversales de repartición)
    let riostras = 0;
    if (ali) {
      const sR = Math.min(NERVADA.riostraFactorH * e.h, NERVADA.riostraMax);
      const ln = L - cI - cD;
      riostras = Math.max(0, Math.ceil(ln / sR) - 1);
      t.valor(
        `Tramo ${k + 1}: viguetas transversales de repartición`,
        riostras,
        '',
        'n = \\lceil \\ell_n / \\min(10h,\\ 4\\,\\text{m}) \\rceil - 1',
        `\\lceil ${n(ln)} / ${n(sR)} \\rceil - 1`,
        'NSR-10 C.8.13.3.1',
      );
    }
    tramos.push({
      MuPos,
      MuNegIzq,
      MuNegDer,
      Vu,
      phiVc,
      inf,
      hMin: hMins[k],
      deflexion: 0,
      deflexionLimite: 0,
      riostras,
    });
  }

  // Apoyos (refuerzo superior)
  t.seccion('Refuerzo superior en los apoyos', NUMERAL_MOMENTO_CARA);
  const apoyos = MuApoyo.map((Mu, j) => {
    if (Mu <= 0) return { As: 0, n: 0, s: 0, texto: '—', Mu: 0, longitudIzq: 0, longitudDer: 0 };
    t.valor(
      `Apoyo ${j + 1}: momento negativo en la cara`,
      Mu / 1e6,
      'kN·m',
      'M_u^-',
      undefined,
      NUMERAL_MOMENTO_CARA,
    );
    const r = armar(disenar(Mu, false), e.barraSup, `Apoyo ${j + 1} (−)`, false, dSup, Mu);
    // Longitud de las barras superiores desde el eje del apoyo (C.12.12.3)
    const ext = (k: number, haciaDerecha: boolean) => {
      if (k < 0 || k >= nt) return 0;
      const est = env.estaciones.filter((s) => s.tramo === k);
      const L = e.tramos[k].L;
      const { cI, cD } = cara(k);
      const ln = L - cI - cD;
      const orden = haciaDerecha ? est : [...est].reverse();
      const pi = orden.find((s) => s.MuMin >= -umbral);
      const xPI = pi ? (haciaDerecha ? pi.x : L - pi.x) : L;
      const extra = Math.max(dSup, NEGATIVO_PI.factorDb * db(e.barraSup), ln / NEGATIVO_PI.divLuz);
      const ld = longitudDesarrollo({
        numero: e.barraSup,
        fc: e.fc,
        fy: e.fy,
        superior: true,
        cb: e.recubrimiento + db(e.barraSup) / 2,
      });
      const c = haciaDerecha ? cI : cD;
      return Math.min(L, Math.max(xPI + extra, c + ld));
    };
    const longitudIzq = ext(j - 1, false);
    const longitudDer = ext(j, true);
    t.valor(
      `Apoyo ${j + 1}: longitud de las barras superiores a cada lado del eje`,
      Math.max(longitudIzq, longitudDer),
      'mm',
      'x_{PI} + \\max(d,\\ 12d_b,\\ \\ell_n/16) \\ge c + \\ell_d',
      undefined,
      'NSR-10 C.12.12.3',
    );
    return { ...r, Mu, longitudIzq, longitudDer };
  });

  // Retracción y temperatura
  t.seccion('Refuerzo de retracción y temperatura', 'NSR-10 C.7.12');
  const espesorT = ali ? e.hf : e.h;
  const rhoT = cuantiaRetraccion(e.fy);
  const AsT = rhoT * 1000 * espesorT;
  t.valor(
    ali ? 'Refuerzo en la loseta, perpendicular a los nervios' : 'Refuerzo perpendicular a la luz',
    AsT,
    'mm²/m',
    'A_{s,t} = \\rho_t\\,1000\\,h',
    `${n(rhoT, 4)}\\cdot1000\\cdot${n(espesorT)}`,
    'NSR-10 C.7.12.2.1',
  );
  const sMaxT = Math.min(SEPARACION_RETRACCION.factorH * espesorT, SEPARACION_RETRACCION.maximo);
  const sT = Math.max(50, Math.floor(Math.min((Ab(e.barraTemp) * 1000) / AsT, sMaxT) / 10) * 10);
  t.valor(
    `Separación de ${barra(e.barraTemp).id}`,
    sT,
    'mm',
    's \\le \\min(A_b 1000/A_{s,t},\\ 5h,\\ 450)',
    undefined,
    'NSR-10 C.7.12.2.2',
  );
  t.verificar(
    'Separación del refuerzo de temperatura ≤ 5h y ≤ 450 mm',
    sT,
    '<=',
    sMaxT,
    'mm',
    'NSR-10 C.7.12.2.2',
  );
  t.verificar(
    'Refuerzo de temperatura colocado ≥ requerido',
    (Ab(e.barraTemp) * 1000) / sT,
    '>=',
    AsT,
    'mm²/m',
    'NSR-10 C.7.12.2.1',
  );
  const temperatura = { As: AsT, s: sT, texto: `${barra(e.barraTemp).id} c/ ${sT} mm` };

  // Deflexiones
  t.seccion('Deflexiones en servicio', 'NSR-10 C.9.5.2');
  const nMod = 200000 / Ec;
  const fPos = franjasViga(g, true);
  const Mcr = momentoFisuracion(fPos, e.fc, true);
  t.valor(
    'Momento de fisuración por franja',
    Mcr / 1e6,
    'kN·m',
    "M_{cr} = f_r I_g / y_t,\\quad f_r = 0.62\\sqrt{f'_c}",
    undefined,
    'NSR-10 C.9.5.2.3',
  );
  const AsColocado = (k: number) => {
    const r = tramos[k].inf;
    if (ali) return Math.max(1, r.n) * Ab(e.barraInf);
    return r.s > 0 ? (Ab(e.barraInf) * 1000) / r.s : asMinFranja;
  };
  // Voladizos: Ie en el apoyo con tracción arriba y la viva negativa (C.9.5.2.4)
  const fNeg = [...fPos].map((x) => ({ y0: e.h - x.y1, y1: e.h - x.y0, b: x.b })).sort((a, b) => a.y0 - b.y0);
  const McrNeg = momentoFisuracion(fPos, e.fc, false);
  const AsSupColocado = (j: number) => {
    const r = apoyos[j];
    if (ali) return Math.max(1, r.n) * Ab(e.barraSup);
    return r.s > 0 ? (Ab(e.barraSup) * 1000) / r.s : asMinFranja;
  };
  const Ma = (k: number, fL: number) => {
    const est = env.estaciones.filter((s) => s.tramo === k);
    if (condicion(k) === 'voladizo') {
      const s = est.reduce((b, x) => (Math.abs(x.MD) > Math.abs(b.MD) ? x : b), est[0]);
      return Math.abs(s.MD + fL * s.MLneg);
    }
    const s = est.reduce((b, x) => (x.MD + x.ML > b.MD + b.ML ? x : b), est[0]);
    return Math.abs(s.MD + fL * s.ML);
  };
  const IeDe = (fL: number) =>
    e.tramos.map((_, k) => {
      if (condicion(k) === 'voladizo') {
        const j = e.apoyos[k] === 'libre' ? k + 1 : k;
        const { Icr } = inerciaFisurada(fNeg, nMod, AsSupColocado(j), dSup);
        return inerciaEfectiva(McrNeg, Ma(k, fL), Ig, Icr);
      }
      const { Icr } = inerciaFisurada(fPos, nMod, AsColocado(k), dInf);
      return inerciaEfectiva(Mcr, Ma(k, fL), Ig, Icr);
    });
  const IeD = IeDe(0);
  const IeDL = IeDe(1);
  const IeS = IeDe(e.fraccionLSostenida);
  e.tramos.forEach((_, k) =>
    t.valor(
      `Tramo ${k + 1}: inercia efectiva con D + L`,
      IeDL[k],
      'mm⁴',
      'I_e = (M_{cr}/M_a)^3 I_g + [1-(M_{cr}/M_a)^3]I_{cr} \\le I_g',
      undefined,
      'NSR-10 C.9.5.2.3',
    ),
  );
  const r_D = servicio(mod, IeD, 1, 0);
  const r_DL = servicio(mod, IeDL, 1, 1);
  const r_S = servicio(mod, IeS, 1, e.fraccionLSostenida);
  const xi = XI_TIEMPO.find((x) => x.meses === e.xiMeses)?.xi ?? 2.0;
  const lam = factorLargoPlazo(xi, 0);
  t.valor(
    'Factor de largo plazo (sin refuerzo a compresión)',
    lam,
    '',
    "\\lambda_\\Delta = \\frac{\\xi}{1+50\\rho'}",
    `\\frac{${n(xi, 1)}}{1}`,
    'NSR-10 C.9.5.2.5',
  );
  const caso = TABLA_C95B[e.casoDeflexion];
  const soloL = e.casoDeflexion === 'cubiertaSinElementos' || e.casoDeflexion === 'entrepisoSinElementos';
  for (let k = 0; k < nt; k++) {
    const dD = deflexionMaxima(r_D, k);
    // ΔL con la viva en vanos alternos que maximizan la flecha del tramo k (C.8.11.2, si se usa el patrón)
    const rDLk = e.patronVivo && nt > 1 ? servicio(mod, IeDL, 1, 1, (j) => (j - k) % 2 === 0) : r_DL;
    const dL = Math.max(0, deflexionMaxima(rDLk, k) - dD);
    const dS = deflexionMaxima(r_S, k);
    const calc = soloL ? dL : lam * dS + dL * (1 - e.fraccionLSostenida);
    t.valor(
      `Tramo ${k + 1}: deflexión inmediata por carga viva`,
      dL,
      'mm',
      '\\Delta_L = \\Delta_{D+L} - \\Delta_D',
      undefined,
      'NSR-10 C.9.5.2.2',
    );
    const lim = e.tramos[k].L / caso.divisor;
    t.verificar(
      `Tramo ${k + 1}: deflexión ${soloL ? 'inmediata por L' : 'λΔ·Δsost + ΔL adicional'} ≤ ℓ/${caso.divisor}`,
      calc,
      '<=',
      lim,
      'mm',
      'NSR-10 Tabla C.9.5(b)',
    );
    tramos[k].deflexion = calc;
    tramos[k].deflexionLimite = lim;
  }
  const estaciones = env.estaciones.map((s) => ({
    ...s,
    dServicio:
      lam * deflexionEn(r_S, s.tramo, s.x) +
      (deflexionEn(r_DL, s.tramo, s.x) - deflexionEn(r_D, s.tramo, s.x)) * (1 - e.fraccionLSostenida),
  }));

  // Cantidades de obra
  const Ltot = e.tramos.reduce((s, tr) => s + tr.L, 0);
  const W = e.anchoLosa;
  const nFranjas = ali ? Math.max(1, Math.round(W / e.sNervios)) : 0;
  const despiece: ItemAcero[] = [];
  e.tramos.forEach((tr, k) => {
    const r = tramos[k].inf;
    const cuenta = ali ? nFranjas * r.n : r.s > 0 ? Math.floor(W / r.s) + 1 : 0;
    if (cuenta > 0)
      despiece.push({
        numero: e.barraInf,
        cantidad: cuenta,
        longitud: tr.L + 150,
        descripcion: `Inferior tramo ${k + 1} (penetra 75 mm a cada lado del eje)`,
      });
  });
  apoyos.forEach((a, j) => {
    const cuenta = ali ? nFranjas * a.n : a.s > 0 ? Math.floor(W / a.s) + 1 : 0;
    const L =
      a.longitudIzq + a.longitudDer + (j === 0 || j === nt ? GANCHOS.g90.extension * db(e.barraSup) : 0);
    if (cuenta > 0 && L > 0)
      despiece.push({
        numero: e.barraSup,
        cantidad: cuenta,
        longitud: L,
        descripcion: `Superior apoyo ${j + 1}`,
      });
  });
  despiece.push({
    numero: e.barraTemp,
    cantidad: Math.floor(Ltot / sT) + 1,
    longitud: W,
    descripcion: 'Retracción y temperatura (perpendicular a la luz)',
  });
  const riostrasTot = tramos.reduce((s, r) => s + r.riostras, 0);
  const volumen = ali
    ? (e.hf * W + nFranjas * e.bw * (e.h - e.hf)) * Ltot + riostrasTot * e.bw * (e.h - e.hf) * W
    : e.h * W * Ltot;
  const formaleta = ali
    ? e.aligeramiento === 'removible'
      ? W * Ltot + nFranjas * 2 * (e.h - e.hf) * Ltot
      : nFranjas * e.bw * Ltot
    : W * Ltot;
  const cant = cantidades(despiece, volumen, formaleta);

  return t.resultado({
    franja: B,
    pesoPropio: qPP,
    d: dInf,
    estaciones,
    tramos,
    apoyos,
    temperatura,
    reaccionesMax: env.reaccionesMax.map((R) => R / B),
    cantidades: cant,
    despiece,
  });
}
