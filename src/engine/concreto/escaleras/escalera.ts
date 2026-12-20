/**
 * Módulo 3.11 — Escaleras de concreto reforzado como losas en una dirección (NSR-10 Títulos B, C y K).
 * La escalera se modela en su desarrollo (tramos inclinados y descansos sucesivos en un plano vertical) como un
 * pórtico plano con el motor de rigidez del módulo 1.5. Esto cubre escaleras rectas, en L y en U (cada recorrido
 * entre apoyos) y la escalera autoportante con descanso sin apoyo (modelo plano simplificado).
 * Cargas por m² de proyección horizontal: peso de la losa h/cos α, de los peldaños (contrahuella/2), acabados y carga
 * viva de la Tabla B.4.2.1-1, con patrones de carga viva por luces (B.4.3).
 * Ejes: x horizontal en el sentido del recorrido, y vertical. Momento positivo = tracción en la cara inferior.
 * Unidades internas: N, mm, MPa.
 */
import { analizarPortico, type Apoyo, type CargaElemento } from '../../analisis/portico2d';
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import {
  C95A_FY,
  PHI,
  RECUBRIMIENTO,
  SEPARACION_MAX_LOSA,
  TABLA_C95A,
  VC_COEF,
  cuantiaRetraccion,
} from '../../norma/nsr10/concreto';
import {
  CARGA_VIVA_ESCALERAS,
  GEOMETRIA_ESCALERA,
  NUMERAL_CARGA_VIVA,
  type OcupacionEscalera,
} from '../../norma/nsr10/escaleras';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { moduloConcreto, pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { disenarFlexion } from '../flexion';

export type TipoEscalera = 'recta' | 'L' | 'U' | 'autoportante';
export type ApoyoEscalera = 'ninguno' | 'articulado' | 'empotrado';

export interface SegmentoEscalera {
  tipo: 'tramo' | 'descanso';
  /** Número de pasos (tramo) o longitud horizontal en mm (descanso). */
  valor: number;
  /** Apoyo al final del segmento. */
  apoyoFinal: ApoyoEscalera;
}

export interface EntradaEscalera {
  tipo: TipoEscalera;
  fc: number;
  fy: number;
  h: number; // espesor de la losa (garganta), perpendicular a ella
  ancho: number;
  huella: number;
  contrahuella: number;
  recubrimiento: number;
  barra: number;
  barraReparticion: number;
  ocupacion: OcupacionEscalera;
  acabados: number; // N/mm² en proyección horizontal
  apoyoInicial: ApoyoEscalera;
  segmentos: SegmentoEscalera[];
}

export const plantillasEscalera: Record<TipoEscalera, Pick<EntradaEscalera, 'apoyoInicial' | 'segmentos'>> = {
  recta: {
    apoyoInicial: 'articulado',
    segmentos: [{ tipo: 'tramo', valor: 10, apoyoFinal: 'articulado' }],
  },
  L: {
    apoyoInicial: 'articulado',
    segmentos: [
      { tipo: 'tramo', valor: 8, apoyoFinal: 'ninguno' },
      { tipo: 'descanso', valor: 1200, apoyoFinal: 'articulado' },
    ],
  },
  U: {
    apoyoInicial: 'articulado',
    segmentos: [
      { tipo: 'tramo', valor: 8, apoyoFinal: 'ninguno' },
      { tipo: 'descanso', valor: 1200, apoyoFinal: 'articulado' },
    ],
  },
  autoportante: {
    apoyoInicial: 'empotrado',
    segmentos: [
      { tipo: 'tramo', valor: 8, apoyoFinal: 'ninguno' },
      { tipo: 'descanso', valor: 1200, apoyoFinal: 'ninguno' },
      { tipo: 'tramo', valor: 8, apoyoFinal: 'empotrado' },
    ],
  },
};

export const escaleraPorDefecto: EntradaEscalera = {
  tipo: 'recta',
  fc: 21,
  fy: 420,
  h: 170,
  ancho: 1200,
  huella: 280,
  contrahuella: 175,
  recubrimiento: 25,
  barra: 4,
  barraReparticion: 3,
  ocupacion: 'residencial',
  acabados: 1.0e-3,
  ...plantillasEscalera.recta,
};

export interface NudoEscalera {
  x: number;
  y: number;
  apoyo: ApoyoEscalera;
}

export interface EnvolventeElemento {
  /** Posición a lo largo del elemento (mm) y envolventes. */
  puntos: { s: number; x: number; y: number; Mmax: number; Mmin: number; Vmax: number }[];
}

export interface ValoresEscalera {
  nudos: NudoEscalera[];
  alfa: number; // rad
  cargas: { tramoD: number; descansoD: number; L: number }; // N/mm² en proyección horizontal
  envolvente: EnvolventeElemento[];
  reacciones: { nudo: number; Rx: number; Ry: number; Mz: number }[];
  MuPos: number;
  MuNeg: number;
  Vu: number;
  phiVc: number;
  d: number;
  AsInf: number;
  AsSup: number;
  sInf: number;
  sSup: number;
  sRep: number;
  hMin: number;
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
}

export function validarEscalera(e: EntradaEscalera): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.h, 'Espesor de la losa', 80, 600, 'mm').rango(e.ancho, 'Ancho', 500, 6000, 'mm');
  v.rango(e.huella, 'Huella', 150, 500, 'mm').rango(e.contrahuella, 'Contrahuella', 80, 250, 'mm');
  v.rango(e.recubrimiento, 'Recubrimiento', 15, 75, 'mm');
  v.rango(e.acabados, 'Acabados', 0, 10e-3, 'N/mm²');
  v.condicion(e.segmentos.length > 0, 'Ingrese al menos un tramo o descanso.');
  e.segmentos.forEach((s, k) => {
    if (s.tipo === 'tramo') v.entero(s.valor, `Segmento ${k + 1}: número de pasos`, 1, 40);
    else v.rango(s.valor, `Segmento ${k + 1}: longitud del descanso`, 100, 10000, 'mm');
  });
  const apoyos = [e.apoyoInicial, ...e.segmentos.map((s) => s.apoyoFinal)].filter((a) => a !== 'ninguno');
  v.condicion(
    apoyos.length >= 2 || apoyos.includes('empotrado'),
    'La escalera necesita al menos dos apoyos o un empotramiento.',
  );
  v.lanzar();
}

export function calcularEscalera(e: EntradaEscalera): Resultado<ValoresEscalera> {
  validarEscalera(e);
  const t = new Traza();
  const p = e.huella;
  const cp = e.contrahuella;
  const alfa = Math.atan2(cp, p);
  const cosA = Math.cos(alfa);

  // Geometría (Título K)
  t.seccion('Geometría de los peldaños', GEOMETRIA_ESCALERA.numeral);
  t.valor(
    'Inclinación de los tramos',
    (alfa * 180) / Math.PI,
    '°',
    '\\alpha = \\arctan(c_p/p)',
    `\\arctan(${n(cp)}/${n(p)})`,
  );
  t.verificar('Huella', p, '>=', GEOMETRIA_ESCALERA.huellaMin, 'mm', `${GEOMETRIA_ESCALERA.numeral}(a)`);
  t.verificar(
    'Contrahuella mínima',
    cp,
    '>=',
    GEOMETRIA_ESCALERA.contrahuellaMin,
    'mm',
    `${GEOMETRIA_ESCALERA.numeral}(b)`,
  );
  t.verificar(
    'Contrahuella máxima',
    cp,
    '<=',
    GEOMETRIA_ESCALERA.contrahuellaMax,
    'mm',
    `${GEOMETRIA_ESCALERA.numeral}(b)`,
  );
  const blondel = 2 * cp + p;
  t.verificar(
    '2 contrahuellas + huella ≥ 600 mm',
    blondel,
    '>=',
    GEOMETRIA_ESCALERA.blondelMin,
    'mm',
    `${GEOMETRIA_ESCALERA.numeral}(c)`,
  );
  t.verificar(
    '2 contrahuellas + huella ≤ 640 mm',
    blondel,
    '<=',
    GEOMETRIA_ESCALERA.blondelMax,
    'mm',
    `${GEOMETRIA_ESCALERA.numeral}(c)`,
  );
  e.segmentos.forEach((s, k) => {
    if (s.tipo === 'descanso')
      t.verificar(
        `Descanso ${k + 1}: longitud ≥ ancho de la escalera`,
        s.valor,
        '>=',
        e.ancho,
        'mm',
        GEOMETRIA_ESCALERA.numeralDescanso,
      );
  });
  t.nota(
    'El Título K admite excepciones (p. ej. escaleras de vivienda de dos pisos con baja ocupación, K.3.8.3); verifique el caso particular.',
  );

  // Nudos
  const nudos: NudoEscalera[] = [{ x: 0, y: 0, apoyo: e.apoyoInicial }];
  for (const s of e.segmentos) {
    const u = nudos[nudos.length - 1];
    nudos.push(
      s.tipo === 'tramo'
        ? { x: u.x + s.valor * p, y: u.y + s.valor * cp, apoyo: s.apoyoFinal }
        : { x: u.x + s.valor, y: u.y, apoyo: s.apoyoFinal },
    );
  }

  // Cargas
  t.seccion('Cargas por unidad de área en proyección horizontal', 'NSR-10 B.3 y B.4');
  const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const tramoD = gc * (e.h / cosA + cp / 2) + e.acabados;
  const descansoD = gc * e.h + e.acabados;
  const L = CARGA_VIVA_ESCALERAS[e.ocupacion].valor;
  t.valor(
    'Carga muerta en los tramos',
    tramoD * 1e3,
    'kN/m²',
    'D = \\gamma_c\\left(\\frac{h}{\\cos\\alpha} + \\frac{c_p}{2}\\right) + \\text{acabados}',
    `${n(gc * 1e6, 1)}\\left(\\frac{${n(e.h / 1e3, 3)}}{${n(cosA, 3)}} + \\frac{${n(cp / 1e3, 3)}}{2}\\right) + ${n(e.acabados * 1e3, 2)}`,
    'NSR-10 Tabla B.3.2-1',
  );
  t.valor(
    'Carga muerta en los descansos',
    descansoD * 1e3,
    'kN/m²',
    'D = \\gamma_c h + \\text{acabados}',
    `${n(gc * 1e6, 1)}\\cdot${n(e.h / 1e3, 3)} + ${n(e.acabados * 1e3, 2)}`,
  );
  t.valor('Carga viva', L * 1e3, 'kN/m²', 'L', CARGA_VIVA_ESCALERAS[e.ocupacion].texto, NUMERAL_CARGA_VIVA);

  // Modelo
  const Ec = moduloConcreto(e.fc);
  const A = e.ancho * e.h;
  const I = (e.ancho * e.h ** 3) / 12;
  const elementos = e.segmentos.map((_, k) => ({ i: k, j: k + 1, E: Ec, A, I }));
  let primero = true;
  const apoyos: Apoyo[] = [];
  nudos.forEach((u, k) => {
    if (u.apoyo === 'ninguno') return;
    apoyos.push({ nodo: k, ux: primero, uy: true, rz: u.apoyo === 'empotrado' });
    primero = false;
  });
  t.nota(
    'Solo el primer apoyo restringe el desplazamiento horizontal: los demás se toman deslizantes para no introducir un empuje de arco que el apoyo real no garantiza.',
  );
  // Luces entre apoyos (para patrones de carga viva y espesor mínimo)
  const idxApoyos = nudos.map((u, k) => (u.apoyo !== 'ninguno' ? k : -1)).filter((k) => k >= 0);
  const luzDe = (seg: number) => {
    let q = 0;
    while (q < idxApoyos.length && idxApoyos[q] <= seg) q++;
    return q; // luz 0 = voladizo inicial si el primer nudo no tiene apoyo
  };
  const nLuces = idxApoyos.length + 1;
  const cargasD: CargaElemento[] = e.segmentos.map((s, k) => ({
    tipo: 'distribuida',
    elem: k,
    dir: 'globalY',
    w1: -(s.tipo === 'tramo' ? tramoD * cosA : descansoD) * e.ancho,
    w2: -(s.tipo === 'tramo' ? tramoD * cosA : descansoD) * e.ancho,
  }));
  const cargasL = (luces: Set<number>): CargaElemento[] =>
    e.segmentos
      .map((s, k) => ({ s, k }))
      .filter(({ k }) => luces.has(luzDe(k)))
      .map(({ s, k }) => ({
        tipo: 'distribuida',
        elem: k,
        dir: 'globalY',
        w1: -(s.tipo === 'tramo' ? L * cosA : L) * e.ancho,
        w2: -(s.tipo === 'tramo' ? L * cosA : L) * e.ancho,
      }));
  const escalar = (c: CargaElemento[], f: number): CargaElemento[] =>
    c.map((x) => (x.tipo === 'distribuida' ? { ...x, w1: x.w1 * f, w2: x.w2 * f } : x));
  // Patrones de carga viva: todas las combinaciones de luces cargadas (hasta 6 luces)
  const lucesUsadas = [...new Set(e.segmentos.map((_, k) => luzDe(k)))];
  const patrones: Set<number>[] = [];
  const m = lucesUsadas.length;
  if (m <= 6)
    for (let b = 1; b < 1 << m; b++) patrones.push(new Set(lucesUsadas.filter((_, i) => b & (1 << i))));
  else patrones.push(new Set(lucesUsadas));
  const casos: CargaElemento[][] = [
    escalar(cargasD, 1.4),
    ...patrones.map((pt) => [...escalar(cargasD, 1.2), ...escalar(cargasL(pt), 1.6)]),
  ];
  t.seccion('Análisis como pórtico plano en el desarrollo de la escalera', 'NSR-10 B.2.4 y B.4.3');
  t.valor(
    'Casos analizados',
    casos.length,
    '',
    '1.4D;\\ 1.2D + 1.6L\\ \\text{con patrones de carga viva por luces}',
    `${nLuces - 1}\\ \\text{luces entre apoyos}`,
    'NSR-10 B.2.4.2 y B.4.3',
  );
  const envolvente: EnvolventeElemento[] = e.segmentos.map(() => ({ puntos: [] }));
  const reacc = new Map<number, { Rx: number; Ry: number; Mz: number }>();
  for (const cargasElementos of casos) {
    const r = analizarPortico(
      {
        nodos: nudos.map((u) => ({ x: u.x, y: u.y })),
        elementos,
        apoyos,
        cargasNodales: [],
        cargasElementos,
      },
      40,
    );
    r.elementos.forEach((el, k) => {
      const ni = nudos[k];
      el.diagrama.forEach((pt, j) => {
        const prev = envolvente[k].puntos[j];
        if (!prev)
          envolvente[k].puntos.push({
            s: pt.x,
            x: ni.x + pt.x * el.c,
            y: ni.y + pt.x * el.s,
            Mmax: pt.M,
            Mmin: pt.M,
            Vmax: Math.abs(pt.V),
          });
        else {
          prev.Mmax = Math.max(prev.Mmax, pt.M);
          prev.Mmin = Math.min(prev.Mmin, pt.M);
          prev.Vmax = Math.max(prev.Vmax, Math.abs(pt.V));
        }
      });
    });
    for (const rr of r.reacciones) {
      const prev = reacc.get(rr.nodo);
      if (!prev || Math.abs(rr.R[1]) > Math.abs(prev.Ry))
        reacc.set(rr.nodo, { Rx: rr.R[0], Ry: rr.R[1], Mz: rr.R[2] });
    }
  }
  const todos = envolvente.flatMap((el) => el.puntos);
  const MuPos = Math.max(0, ...todos.map((q) => q.Mmax));
  const MuNeg = Math.max(0, ...todos.map((q) => -q.Mmin));
  t.valor(
    'Momento positivo máximo (tracción abajo)',
    MuPos / 1e6,
    'kN·m',
    'M_u^+',
    `\\text{ancho } ${n(e.ancho)}\\ \\text{mm}`,
  );
  t.valor('Momento negativo máximo (tracción arriba)', MuNeg / 1e6, 'kN·m', 'M_u^-', undefined);

  // Diseño
  t.seccion('Diseño a flexión (losa en una dirección)', 'NSR-10 C.10 y C.7.12');
  t.verificar(
    'Recubrimiento (losas interiores)',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.interiorLosasNo11yMenores,
    'mm',
    `${RECUBRIMIENTO.numeral}(c)`,
  );
  const db = barra(e.barra).db;
  const d = e.h - e.recubrimiento - db / 2;
  const rhoT = cuantiaRetraccion(e.fy);
  const asMin = {
    valor: rhoT * e.ancho * e.h,
    formula: 'A_{s,min} = \\rho_t\\,b\\,h',
    sustitucion: `${n(rhoT, 4)}\\cdot${n(e.ancho)}\\cdot${n(e.h)}`,
    numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
  };
  const di = disenarFlexion(t, {
    Mu: Math.max(MuPos, 1),
    g: { b: e.ancho, h: e.h },
    d,
    dp: e.recubrimiento,
    fc: e.fc,
    fy: e.fy,
    positivo: true,
    asMin,
  });
  const ds = disenarFlexion(t, {
    Mu: Math.max(MuNeg, 1),
    g: { b: e.ancho, h: e.h },
    d,
    dp: e.recubrimiento,
    fc: e.fc,
    fy: e.fy,
    positivo: false,
    asMin,
  });
  t.verificar('Sin refuerzo a compresión', di.doble || ds.doble ? 1 : 0, '<=', 0, '', 'NSR-10 C.10.3.4');
  const sMax = Math.min(SEPARACION_MAX_LOSA.factorH * e.h, SEPARACION_MAX_LOSA.maximo);
  const Ab = barra(e.barra).area;
  const sDe = (As: number) => Math.max(50, Math.min(sMax, Math.floor((Ab * e.ancho) / As / 10) * 10));
  const sInf = sDe(di.As);
  const sSup = sDe(ds.As);
  t.valor(
    `Refuerzo inferior longitudinal: ${barra(e.barra).id} c/${sInf} mm`,
    di.As,
    'mm²',
    's = \\min(A_b b/A_s,\\ 3h,\\ 450)',
    undefined,
    'NSR-10 C.7.6.5',
  );
  t.valor(
    `Refuerzo superior longitudinal: ${barra(e.barra).id} c/${sSup} mm`,
    ds.As,
    'mm²',
    's = \\min(A_b b/A_s,\\ 3h,\\ 450)',
    undefined,
    'NSR-10 C.7.6.5',
  );
  const AbR = barra(e.barraReparticion).area;
  const sRep = Math.max(50, Math.min(sMax, Math.floor((AbR * 1000) / (rhoT * 1000 * e.h) / 10) * 10));
  t.valor(
    `Refuerzo transversal de repartición: ${barra(e.barraReparticion).id} c/${sRep} mm`,
    rhoT * 1000 * e.h,
    'mm²/m',
    'A_s = \\rho_t\\,1000\\,h',
    `${n(rhoT, 4)}\\cdot1000\\cdot${n(e.h)}`,
    'NSR-10 C.7.12.2.1',
  );

  // Cortante
  t.seccion('Cortante (losa en una dirección)', 'NSR-10 C.11.2.1.1');
  const Vu = Math.max(...todos.map((q) => q.Vmax));
  const phiVc = PHI.cortante * VC_COEF * raizFc(e.fc) * e.ancho * d;
  t.verificar('Vu ≤ φVc (sin estribos)', Vu / 1e3, '<=', phiVc / 1e3, 'kN', 'NSR-10 C.11.2.1.1');
  t.nota(
    'Se toma el cortante máximo en cualquier punto, sin la reducción a d de la cara del apoyo (conservador).',
  );

  // Espesor mínimo
  t.seccion('Espesor mínimo para no calcular deflexiones', 'NSR-10 Tabla C.9.5(a)');
  let hMin = 0;
  const longs = e.segmentos.map((s) => (s.tipo === 'tramo' ? (s.valor * p) / cosA : s.valor));
  // Luces: longitud desarrollada entre apoyos consecutivos; voladizos en los extremos sin apoyo
  const cortes = [0, ...idxApoyos, nudos.length - 1];
  for (let q = 0; q + 1 < cortes.length; q++) {
    const a = cortes[q];
    const b = cortes[q + 1];
    if (b <= a) continue;
    const luz = longs.slice(a, b).reduce((s, x) => s + x, 0);
    const voladizo = nudos[a].apoyo === 'ninguno' || nudos[b].apoyo === 'ninguno';
    const contA = nudos[a].apoyo === 'empotrado' || (idxApoyos.includes(a) && a > 0 && a < nudos.length - 1);
    const contB = nudos[b].apoyo === 'empotrado' || (idxApoyos.includes(b) && b > 0 && b < nudos.length - 1);
    const caso = voladizo
      ? 'voladizo'
      : contA && contB
        ? 'ambosContinuos'
        : contA || contB
          ? 'unContinuo'
          : 'simple';
    const factor = e.fy === 420 ? 1 : C95A_FY.base + e.fy / C95A_FY.div;
    const hm = (luz / TABLA_C95A.losaMaciza[caso]) * factor;
    t.valor(
      `Luz ${q + 1} (${caso === 'simple' ? 'simplemente apoyada' : caso === 'voladizo' ? 'voladizo' : caso === 'unContinuo' ? 'un extremo continuo' : 'ambos extremos continuos'})`,
      hm,
      'mm',
      `h_{min} = \\ell/${TABLA_C95A.losaMaciza[caso]}`,
      `${n(luz, 0)}/${TABLA_C95A.losaMaciza[caso]}`,
      'NSR-10 Tabla C.9.5(a)',
    );
    hMin = Math.max(hMin, hm);
  }
  t.verificar(
    'Espesor ≥ mínimo de la Tabla C.9.5(a) (luz desarrollada)',
    e.h,
    '>=',
    hMin,
    'mm',
    'NSR-10 Tabla C.9.5(a)',
  );
  if (e.tipo === 'autoportante')
    t.advertir(
      'Escalera autoportante: el modelo plano no incluye la torsión ni la flexión lateral del descanso libre. Revise con un análisis tridimensional.',
    );
  t.nota(
    'En los quiebres con ángulo entrante (cambio de tramo a descanso) las barras inferiores no deben seguir el quiebre: se cruzan y anclan en la losa opuesta.',
  );

  // Cantidades
  const largo = longs.reduce((s, x) => s + x, 0);
  const nInf = Math.floor((e.ancho - 2 * e.recubrimiento) / sInf) + 1;
  const nSup = Math.floor((e.ancho - 2 * e.recubrimiento) / sSup) + 1;
  const nRep = Math.floor(largo / sRep) + 1;
  const pasos = e.segmentos.filter((s) => s.tipo === 'tramo').reduce((s, x) => s + x.valor, 0);
  const despiece: ItemAcero[] = [
    { numero: e.barra, cantidad: nInf, longitud: largo, descripcion: `Inferior longitudinal c/${sInf} mm` },
    { numero: e.barra, cantidad: nSup, longitud: largo, descripcion: `Superior longitudinal c/${sSup} mm` },
    {
      numero: e.barraReparticion,
      cantidad: 2 * nRep,
      longitud: e.ancho - 2 * e.recubrimiento,
      descripcion: `Repartición c/${sRep} mm (2 capas)`,
    },
  ];
  const volumen = largo * e.h * e.ancho + (pasos * p * cp * e.ancho) / 2;
  const formaleta = largo * e.ancho + 2 * (largo * e.h + (pasos * p * cp) / 2) + pasos * cp * e.ancho;
  const cant = cantidades(despiece, volumen, formaleta);
  t.nota(
    'Las barras superiores se cuantifican en toda la longitud (conservador); pueden cortarse según el diagrama de momentos.',
  );

  return t.resultado({
    nudos,
    alfa,
    cargas: { tramoD, descansoD, L },
    envolvente,
    reacciones: [...reacc.entries()].map(([nudo, r]) => ({ nudo, ...r })),
    MuPos,
    MuNeg,
    Vu,
    phiVc,
    d,
    AsInf: di.As,
    AsSup: ds.As,
    sInf,
    sSup,
    sRep,
    hMin,
    cantidades: cant,
    despiece,
  });
}
