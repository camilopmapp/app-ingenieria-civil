/**
 * Módulo 3.13 — Muros de sótano: muro apoyado en las losas de entrepiso y en la cimentación, cargado por el empuje
 * en reposo del suelo (H.6.4.3, H.6.4.4: los muros perimetrales de cimentación no se diseñan con el empuje activo),
 * la presión hidrostática bajo el nivel freático con el peso sumergido del suelo (B.5.1.1) y la sobrecarga en la
 * superficie (H.6.6). Análisis como viga continua vertical por el método de rigidez (franja de 1 m), H mayorado por
 * 1.6 (B.2.4.2.6), diseño a flexión de ambas caras, cortante y refuerzo mínimo de muros (C.14.3).
 * Coordenada z: profundidad medida desde la superficie del terreno (corona del muro) hacia abajo. Unidades: N, mm, MPa.
 */
import { analizarPortico, type Apoyo, type CargaElemento } from '../../analisis/portico2d';
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import { PHI, RECUBRIMIENTO, VC_COEF } from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import {
  ESPESOR_MIN_SOTANO,
  FACTOR_EMPUJE,
  K0_REPOSO,
  SEPARACION_MURO,
  cuantiaHorizontalMuro,
  cuantiaVerticalMuro,
} from '../../norma/nsr10/muros';
import { moduloConcreto, pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { disenarFlexion } from '../flexion';

export interface ApoyoSotano {
  /** Profundidad del apoyo bajo la corona, mm */
  z: number;
  tipo: 'articulado' | 'empotrado';
}

export interface EntradaSotano {
  /** Altura del muro (corona a cara superior de la cimentación), mm */
  H: number;
  t: number;
  fc: number;
  fy: number;
  /** Suelo: peso unitario húmedo y saturado (N/mm³), φ (°), relación de sobreconsolidación RSC */
  gamma: number;
  gammaSat: number;
  phi: number;
  rsc: number;
  /** Profundidad del nivel freático bajo la corona (≥ H: sin agua), mm */
  zw: number;
  sobrecarga: number;
  apoyos: ApoyoSotano[];
  contraTerreno: boolean;
  barraVertical: number;
  barraHorizontal: number;
  largo: number;
}

export const sotanoPorDefecto: EntradaSotano = {
  H: 6000,
  t: 250,
  fc: 28,
  fy: 420,
  gamma: 18e-6,
  gammaSat: 20e-6,
  phi: 30,
  rsc: 1,
  zw: 4000,
  sobrecarga: 10e-3,
  apoyos: [
    { z: 0, tipo: 'articulado' },
    { z: 3000, tipo: 'articulado' },
    { z: 6000, tipo: 'articulado' },
  ],
  contraTerreno: false,
  barraVertical: 5,
  barraHorizontal: 4,
  largo: 10000,
};

export interface ValoresSotano {
  K: number;
  /** Presiones de servicio por profundidad: suelo + sobrecarga (efectiva) y agua */
  presiones: { z: number; suelo: number; agua: number }[];
  diagrama: { z: number; M: number; V: number }[];
  reacciones: { z: number; R: number; M: number }[];
  MuInt: number;
  MuExt: number;
  Vu: number;
  phiVc: number;
  AsInt: number;
  AsExt: number;
  sInt: number;
  sExt: number;
  sHor: number;
  cantidades: CantidadesObra;
}

export function validarSotano(e: EntradaSotano): void {
  const v = new Validador();
  v.rango(e.H, 'Altura del muro', 1000, 30000, 'mm').rango(e.t, 'Espesor', 100, 1500, 'mm');
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.gamma, 'Peso unitario del suelo', 12e-6, 24e-6, 'N/mm³');
  v.rango(e.gammaSat, 'Peso unitario saturado', e.gamma, 25e-6, 'N/mm³');
  v.rango(e.phi, 'Ángulo de fricción', 0, 45, '°').rango(e.rsc, 'Relación de sobreconsolidación', 1, 20, '');
  v.rango(e.zw, 'Profundidad del nivel freático', 0, 1e6, 'mm').rango(
    e.sobrecarga,
    'Sobrecarga',
    0,
    0.1,
    'MPa',
  );
  v.rango(e.largo, 'Longitud del muro', 1000, 500000, 'mm');
  v.condicion(e.apoyos.length >= 1, 'Ingrese los apoyos del muro (losas y cimentación).');
  e.apoyos.forEach((a, k) => v.rango(a.z, `Apoyo ${k + 1}: profundidad`, 0, e.H, 'mm'));
  const zs = e.apoyos.map((a) => a.z);
  v.condicion(new Set(zs).size === zs.length, 'Dos apoyos no pueden estar a la misma profundidad.');
  v.condicion(
    e.apoyos.length >= 2 || e.apoyos.some((a) => a.tipo === 'empotrado'),
    'El muro necesita al menos dos apoyos o un empotramiento.',
  );
  v.lanzar();
}

export function calcularSotano(e: EntradaSotano): Resultado<ValoresSotano> {
  validarSotano(e);
  const t = new Traza();
  const gw = pesoUnitario(DENSIDADES['Agua dulce']);
  const r = Math.PI / 180;

  t.seccion('Empuje en reposo', K0_REPOSO.numeral);
  const K0 = 1 - Math.sin(e.phi * r);
  const K = K0 * e.rsc ** Math.sin(e.phi * r);
  t.valor(
    'Coeficiente en reposo',
    K0,
    '',
    'K_0 = 1 - \\sin\\phi',
    `1 - \\sin ${n(e.phi)}°`,
    'NSR-10 H.6.4-1',
  );
  if (e.rsc > 1)
    t.valor(
      'Coeficiente para suelo preconsolidado',
      K,
      '',
      'K_h = (1-\\sin\\phi)\\,RSC^{\\sin\\phi}',
      `${n(K0, 4)}\\cdot${n(e.rsc)}^{${n(Math.sin(e.phi * r), 3)}}`,
      'NSR-10 H.6.4-4',
    );
  t.nota(
    'H.6.4.4: los muros perimetrales de cimentación en contacto con rellenos se diseñan al menos con el empuje en reposo; añada aparte el efecto de la compactación y de estructuras vecinas si aplica.',
  );
  const sv = (z: number) => (z <= e.zw ? e.gamma * z : e.gamma * e.zw + (e.gammaSat - gw) * (z - e.zw));
  const u = (z: number) => Math.max(0, z - e.zw) * gw;
  const suelo = (z: number) => K * (sv(z) + e.sobrecarga);
  const total = (z: number) => suelo(z) + u(z);
  if (e.zw < e.H) {
    t.valor(
      'Presión lateral en la base (suelo sumergido + agua)',
      total(e.H) * 1e3,
      'kPa',
      "\\sigma_h = K(\\gamma z_w + \\gamma'(H - z_w) + q) + \\gamma_w(H - z_w)",
      `${n(K, 4)}(${n(e.gamma * 1e6, 1)}\\cdot${n(e.zw / 1e3, 2)} + ${n((e.gammaSat - gw) * 1e6, 2)}\\cdot${n((e.H - e.zw) / 1e3, 2)} + ${n(e.sobrecarga * 1e3, 1)}) + ${n(gw * 1e6, 2)}\\cdot${n((e.H - e.zw) / 1e3, 2)}`,
      'NSR-10 B.5.1.1',
    );
  } else {
    t.valor(
      'Presión lateral en la base',
      total(e.H) * 1e3,
      'kPa',
      '\\sigma_h = K(\\gamma H + q)',
      `${n(K, 4)}(${n(e.gamma * 1e6, 1)}\\cdot${n(e.H / 1e3, 2)} + ${n(e.sobrecarga * 1e3, 1)})`,
      'NSR-10 H.6.4.2',
    );
  }

  // Modelo: viga horizontal (x = z), carga hacia −y (el suelo queda "arriba", la cara interior "abajo")
  const zs = [
    ...new Set([0, e.H, ...e.apoyos.map((a) => a.z), ...(e.zw > 0 && e.zw < e.H ? [e.zw] : [])]),
  ].sort((a, b) => a - b);
  const Ec = moduloConcreto(e.fc);
  const I = (1000 * e.t ** 3) / 12;
  const elementos = zs.slice(0, -1).map((_, k) => ({ i: k, j: k + 1, E: Ec, A: 1000 * e.t, I }));
  const apoyos: Apoyo[] = [...e.apoyos]
    .sort((a, b) => a.z - b.z)
    .map((a, k) => ({ nodo: zs.indexOf(a.z), ux: k === 0, uy: true, rz: a.tipo === 'empotrado' }));
  const fH = FACTOR_EMPUJE.incrementa;
  const cargas: CargaElemento[] = elementos.map((_, k) => ({
    tipo: 'distribuida',
    elem: k,
    dir: 'globalY',
    w1: -fH * total(zs[k]) * 1000,
    w2: -fH * total(zs[k + 1]) * 1000,
  }));
  const res = analizarPortico(
    { nodos: zs.map((z) => ({ x: z, y: 0 })), elementos, apoyos, cargasNodales: [], cargasElementos: cargas },
    40,
  );
  t.seccion('Análisis como viga continua vertical (franja de 1 m)', FACTOR_EMPUJE.numeral);
  t.nota(
    'Todo el empuje (suelo, agua y sobrecarga) se mayora por 1.6 (H, B.2.4.2.6). Momento positivo = tracción en la cara interior.',
  );
  const diagrama = res.elementos.flatMap((el, k) =>
    el.diagrama.map((p) => ({ z: zs[k] + p.x, M: p.M, V: p.V })),
  );
  const reacciones = res.reacciones.map((q) => ({ z: zs[q.nodo], R: q.R[1], M: q.R[2] }));
  reacciones.forEach((q) =>
    t.valor(
      `Reacción mayorada en el apoyo a ${n(q.z / 1e3, 2)} m de profundidad`,
      q.R / 1e3,
      'kN/m',
      'R_u',
      undefined,
      'Carga que el muro transmite a la losa o a la cimentación',
    ),
  );
  const MuInt = Math.max(0, ...diagrama.map((p) => p.M));
  const MuExt = Math.max(0, ...diagrama.map((p) => -p.M));
  const Vu = Math.max(...diagrama.map((p) => Math.abs(p.V)));
  t.valor('Momento máximo, tracción en la cara interior', MuInt / 1e6, 'kN·m/m', 'M_u^+');
  t.valor('Momento máximo, tracción en la cara del terreno', MuExt / 1e6, 'kN·m/m', 'M_u^-');

  // Diseño
  t.seccion('Diseño del muro', 'NSR-10 C.14 y C.10');
  t.verificar(
    'Espesor de muros exteriores de sótano',
    e.t,
    '>=',
    ESPESOR_MIN_SOTANO.valor,
    'mm',
    ESPESOR_MIN_SOTANO.numeral,
  );
  const db = barra(e.barraVertical).db;
  const recExt = e.contraTerreno
    ? RECUBRIMIENTO.contraSuelo
    : e.barraVertical <= 5
      ? RECUBRIMIENTO.expuestoNo5yMenores
      : RECUBRIMIENTO.expuestoNo6aNo18;
  const recInt = RECUBRIMIENTO.interiorLosasNo11yMenores;
  t.valor(
    'Recubrimientos: cara del terreno / cara interior',
    recExt,
    'mm',
    'r_{ext}\\ /\\ r_{int}',
    `${recExt}\\ /\\ ${recInt}`,
    `${RECUBRIMIENTO.numeral} (${e.contraTerreno ? 'a' : 'b'}) y (c)`,
  );
  const dInt = e.t - recInt - db / 2;
  const dExt = e.t - recExt - db / 2;
  const rhoV = cuantiaVerticalMuro(e.barraVertical, e.fy);
  const asMin = {
    valor: (rhoV * 1000 * e.t) / 2,
    formula: 'A_{s,min} = \\tfrac12\\rho_v\\,b\\,t\\ \\text{(por cara)}',
    sustitucion: `\\tfrac12\\cdot${n(rhoV, 4)}\\cdot1000\\cdot${n(e.t)}`,
    numeral: 'NSR-10 C.14.3.2',
  };
  const fi = disenarFlexion(t, {
    Mu: Math.max(MuInt, 1),
    g: { b: 1000, h: e.t },
    d: dInt,
    dp: recExt,
    fc: e.fc,
    fy: e.fy,
    positivo: true,
    asMin,
  });
  const fe = disenarFlexion(t, {
    Mu: Math.max(MuExt, 1),
    g: { b: 1000, h: e.t },
    d: dExt,
    dp: recInt,
    fc: e.fc,
    fy: e.fy,
    positivo: false,
    asMin,
  });
  t.verificar('Sin refuerzo a compresión', fi.doble || fe.doble ? 1 : 0, '<=', 0, '', 'NSR-10 C.10.3.4');
  const sMax = Math.min(SEPARACION_MURO.factorH * e.t, SEPARACION_MURO.maximo);
  const Ab = barra(e.barraVertical).area;
  const sDe = (As: number, AbX: number) =>
    Math.max(75, Math.min(sMax, Math.floor((AbX * 1000) / As / 10) * 10));
  const sInt = sDe(fi.As, Ab);
  const sExt = sDe(fe.As, Ab);
  t.valor(
    `Vertical cara interior: ${barra(e.barraVertical).id} c/${sInt} mm`,
    fi.As,
    'mm²/m',
    's \\le \\min(3t,\\ 450)',
    undefined,
    SEPARACION_MURO.numeral,
  );
  t.valor(
    `Vertical cara del terreno: ${barra(e.barraVertical).id} c/${sExt} mm`,
    fe.As,
    'mm²/m',
    's \\le \\min(3t,\\ 450)',
    undefined,
    SEPARACION_MURO.numeral,
  );
  const rhoH = cuantiaHorizontalMuro(e.barraHorizontal, e.fy);
  const AsH = rhoH * 1000 * e.t;
  const sHor = sDe(AsH / 2, barra(e.barraHorizontal).area);
  t.valor(
    `Horizontal en cada cara: ${barra(e.barraHorizontal).id} c/${sHor} mm`,
    AsH,
    'mm²/m',
    'A_{sh} = \\rho_t\\,b\\,t\\ \\text{(mitad por cara)}',
    `${n(rhoH, 4)}\\cdot1000\\cdot${n(e.t)}`,
    'NSR-10 C.14.3.3',
  );
  t.nota(
    'C.14.3.4 no exige dos capas en muros de sótano; se colocan porque ambas caras trabajan a tracción.',
  );
  const phiVc = PHI.cortante * VC_COEF * raizFc(e.fc) * 1000 * Math.min(dInt, dExt);
  t.verificar(
    'Cortante máximo Vu ≤ φVc (sin estribos)',
    Vu / 1e3,
    '<=',
    phiVc / 1e3,
    'kN/m',
    'NSR-10 C.11.2.1.1',
  );
  t.nota(
    'Se toma el cortante en el eje del apoyo (conservador). La carga axial de la estructura, si existe, no se considera: es favorable mientras el muro esté controlado por tracción. Para carga axial importante use el módulo de muros estructurales.',
  );

  // Cantidades
  const L = e.largo;
  const items: ItemAcero[] = [
    {
      numero: e.barraVertical,
      cantidad: Math.ceil(L / sInt) + 1,
      longitud: e.H,
      descripcion: `Vertical interior c/${sInt}`,
    },
    {
      numero: e.barraVertical,
      cantidad: Math.ceil(L / sExt) + 1,
      longitud: e.H,
      descripcion: `Vertical cara del terreno c/${sExt}`,
    },
    {
      numero: e.barraHorizontal,
      cantidad: 2 * (Math.ceil(e.H / sHor) + 1),
      longitud: L,
      descripcion: `Horizontal c/${sHor} (2 caras)`,
    },
  ];
  const cant = cantidades(items, e.H * e.t * L, (e.contraTerreno ? 1 : 2) * e.H * L);

  const presiones = Array.from({ length: 41 }, (_, i) => {
    const z = (e.H * i) / 40;
    return { z, suelo: suelo(z), agua: u(z) };
  });
  if (e.zw < e.H && !presiones.some((p) => p.z === e.zw))
    presiones.push({ z: e.zw, suelo: suelo(e.zw), agua: 0 });
  presiones.sort((a, b) => a.z - b.z);

  return t.resultado({
    K,
    presiones,
    diagrama,
    reacciones,
    MuInt,
    MuExt,
    Vu,
    phiVc,
    AsInt: fi.As,
    AsExt: fe.As,
    sInt,
    sExt,
    sHor,
    cantidades: cant,
  });
}
