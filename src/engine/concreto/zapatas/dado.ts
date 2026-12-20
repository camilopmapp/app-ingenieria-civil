/**
 * Módulo 3.10 — Dados (cabezales) sobre pilotes y refuerzo mínimo de pilotes vaciados en sitio (NSR-10 C.15).
 * - Reacciones de los pilotes con dado rígido: Ri = P/n + My·xi/Σx² + Mx·yi/Σy² (respecto al centroide del grupo).
 * - Capacidad geotécnica admisible por pilote (dato del estudio de suelos, C.15.2.2) y esfuerzos axiales máximos
 *   del pilote (C.15.11.3).
 * - Dado: flexión en las caras de la columna con las reacciones concentradas en el centro de cada pilote
 *   (C.15.2.3), cortante en una dirección y punzonamiento con la regla de interpolación de C.15.5.4, punzonamiento
 *   de cada pilote, altura mínima (C.15.7) y anclaje del refuerzo del pilote (C.15.11.2).
 * Ejes: origen en el eje de la columna. Mx: momento alrededor de x (varía con y); My: alrededor de y (varía con x).
 * Unidades internas: N, mm, MPa.
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra, BARRAS } from '../../norma/nsr10/barras';
import {
  ALTURA_ZAPATA,
  GANCHOS,
  PHI,
  PUNZONAMIENTO,
  RECUBRIMIENTO,
  SEPARACION_MAX_LOSA,
  VC_COEF,
  cuantiaRetraccion,
  gammaF,
  gammaS,
} from '../../norma/nsr10/concreto';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { DADO_ESBELTO_FACTOR, ESFUERZO_AXIAL_PILOTE, PILOTE_VACIADO } from '../../norma/nsr10/pilotes';
import { pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { longitudDesarrollo, longitudGancho } from '../desarrollo';
import { disenarFlexion } from '../flexion';

export interface Pilote {
  x: number;
  y: number;
}

export interface CargaDado {
  P: number;
  Mx: number;
  My: number;
}

export interface EntradaDado {
  fc: number;
  fy: number;
  /** Dado */
  Bx: number;
  By: number;
  h: number;
  /** Distancia del fondo del dado al fondo del refuerzo inferior (por encima de las cabezas de los pilotes). */
  rInf: number;
  /** Longitud de los pilotes embebida en el dado. */
  empotramiento: number;
  barraDado: number;
  cx: number;
  cy: number;
  D: CargaDado;
  L: CargaDado;
  /** Pilotes */
  pilotes: Pilote[];
  diametro: number;
  longitudPilote: number;
  fcPilote: number;
  qadmPilote: number; // N, capacidad geotécnica admisible por pilote
  disipacion: 'DMI' | 'DMO_DES';
  barraPilote: number;
}

export const dadoPorDefecto: EntradaDado = {
  fc: 21,
  fy: 420,
  Bx: 2000,
  By: 2000,
  h: 900,
  rInf: 150,
  empotramiento: 100,
  barraDado: 6,
  cx: 500,
  cy: 500,
  D: { P: 1000e3, Mx: 0, My: 40e6 },
  L: { P: 500e3, Mx: 0, My: 20e6 },
  pilotes: [
    { x: -600, y: -600 },
    { x: 600, y: -600 },
    { x: -600, y: 600 },
    { x: 600, y: 600 },
  ],
  diametro: 400,
  longitudPilote: 12000,
  fcPilote: 21,
  qadmPilote: 450e3,
  disipacion: 'DMO_DES',
  barraPilote: 5,
};

export interface ReaccionPilote {
  servicio: number;
  D: number;
  L: number;
  mayorada: number; // máxima de las combinaciones
  minima: number; // mínima mayorada (tracción si < 0)
}

export interface ValoresDado {
  reacciones: ReaccionPilote[];
  d: number;
  dadoEsbelto: boolean;
  Mux: number;
  Muy: number;
  Vux: number;
  Vuy: number;
  phiVcX: number;
  phiVcY: number;
  punzColumna: { Vu: number; vu: number; phiVc: number; bo: number };
  punzPilote: { Vu: number; vu: number; phiVc: number; bo: number; lados: number };
  nX: number;
  nY: number;
  pilote: { As: number; nBarras: number; longitud: number; estribo: number; sSup: number; sResto: number };
  cantidades: CantidadesObra;
  despiece: ItemAcero[];
}

/** C.15.5.4: fracción de la reacción que produce cortante, con δ = distancia del centro del pilote hacia afuera. */
export function fraccionCortante(delta: number, dPilote: number): number {
  return Math.max(0, Math.min(1, delta / dPilote + 0.5));
}

/** Distancia con signo del punto al borde de un rectángulo centrado en el origen (positiva fuera). */
function distanciaFuera(x: number, y: number, ax: number, ay: number): number {
  const dx = Math.abs(x) - ax / 2;
  const dy = Math.abs(y) - ay / 2;
  if (dx <= 0 && dy <= 0) return Math.max(dx, dy);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}

export function validarDado(e: EntradaDado): void {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 70, 'MPa')
    .rango(e.fy, 'fy', 240, 550, 'MPa')
    .rango(e.fcPilote, "f'c pilote", 10, 70, 'MPa');
  v.rango(e.Bx, 'Bx', 500, 20000, 'mm').rango(e.By, 'By', 500, 20000, 'mm').rango(e.h, 'h', 300, 4000, 'mm');
  v.rango(e.rInf, 'Distancia al refuerzo inferior', 50, 500, 'mm');
  v.rango(e.empotramiento, 'Empotramiento del pilote', 0, 1000, 'mm');
  v.condicion(
    e.empotramiento < e.rInf,
    'El refuerzo inferior del dado debe quedar por encima de las cabezas de los pilotes.',
  );
  v.rango(e.cx, 'Columna cx', 150, 3000, 'mm').rango(e.cy, 'Columna cy', 150, 3000, 'mm');
  v.condicion(e.cx < e.Bx && e.cy < e.By, 'La columna debe ser menor que el dado.');
  v.rango(e.diametro, 'Diámetro del pilote', 200, 3000, 'mm');
  v.rango(e.longitudPilote, 'Longitud del pilote', 1000, 80000, 'mm');
  v.rango(e.qadmPilote, 'Capacidad admisible del pilote', 1e3, 1e8, 'N');
  v.condicion(e.pilotes.length >= 1, 'Ingrese al menos un pilote.');
  e.pilotes.forEach((p, k) =>
    v.condicion(
      Math.abs(p.x) + e.diametro / 2 <= e.Bx / 2 && Math.abs(p.y) + e.diametro / 2 <= e.By / 2,
      `El pilote ${k + 1} queda fuera del dado.`,
    ),
  );
  v.condicion(e.D.P + e.L.P > 0, 'La carga axial de servicio D + L debe ser de compresión.');
  v.lanzar();
}

export function calcularDado(e: EntradaDado): Resultado<ValoresDado> {
  validarDado(e);
  const t = new Traza();
  const np = e.pilotes.length;
  const Dp = e.diametro;
  const Ap = (Math.PI * Dp ** 2) / 4;

  // Reacciones
  t.seccion('Reacciones de los pilotes (dado rígido)', 'NSR-10 C.15.2.2 y C.15.2.3');
  const xg = e.pilotes.reduce((s, p) => s + p.x, 0) / np;
  const yg = e.pilotes.reduce((s, p) => s + p.y, 0) / np;
  const Sx2 = e.pilotes.reduce((s, p) => s + (p.x - xg) ** 2, 0);
  const Sy2 = e.pilotes.reduce((s, p) => s + (p.y - yg) ** 2, 0);
  if ((Math.abs(e.D.My + e.L.My) > 0 || Math.abs(xg) > 1) && Sx2 === 0 && np > 1)
    throw new Error('Los pilotes están alineados en x: el grupo no resiste momento My.');
  const reparto = (c: CargaDado) => {
    const My = c.My - c.P * xg; // respecto al centroide del grupo
    const Mx = c.Mx - c.P * yg;
    return e.pilotes.map(
      (p) => c.P / np + (Sx2 > 0 ? (My * (p.x - xg)) / Sx2 : 0) + (Sy2 > 0 ? (Mx * (p.y - yg)) / Sy2 : 0),
    );
  };
  const gc = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const W = gc * e.Bx * e.By * e.h;
  const RD = reparto({ ...e.D, P: e.D.P + W });
  const RL = reparto(e.L);
  t.valor(
    'Peso del dado (se suma a D)',
    W / 1e3,
    'kN',
    'W = \\gamma_c B_x B_y h',
    `${n(gc * 1e6, 1)}\\cdot${n(e.Bx / 1e3, 2)}\\cdot${n(e.By / 1e3, 2)}\\cdot${n(e.h / 1e3, 2)}`,
  );
  t.valor(
    'Momentos de inercia del grupo',
    Sx2 / 1e6,
    'm²',
    '\\Sigma x^2,\\ \\Sigma y^2',
    `\\Sigma x^2 = ${n(Sx2 / 1e6, 3)},\\ \\Sigma y^2 = ${n(Sy2 / 1e6, 3)}\\ \\text{m}^2`,
  );
  // Reacciones mayoradas para diseño del dado: solo cargas de la columna (el peso del dado no produce flexión neta)
  const Ru14 = reparto({ P: 1.4 * e.D.P, Mx: 1.4 * e.D.Mx, My: 1.4 * e.D.My });
  const Ru12 = reparto({
    P: 1.2 * e.D.P + 1.6 * e.L.P,
    Mx: 1.2 * e.D.Mx + 1.6 * e.L.Mx,
    My: 1.2 * e.D.My + 1.6 * e.L.My,
  });
  const reacciones: ReaccionPilote[] = e.pilotes.map((_, k) => ({
    servicio: RD[k] + RL[k],
    D: RD[k],
    L: RL[k],
    mayorada: Math.max(Ru14[k], Ru12[k]),
    minima: Math.min(Ru14[k], Ru12[k]),
  }));
  const Rmax = Math.max(...reacciones.map((r) => r.servicio));
  const Rmin = Math.min(...reacciones.map((r) => r.servicio));
  t.valor(
    'Reacción de servicio máxima / mínima',
    Rmax / 1e3,
    'kN',
    'R_i = \\frac{P}{n} + \\frac{M_y x_i}{\\Sigma x^2} + \\frac{M_x y_i}{\\Sigma y^2}',
    `R_{min} = ${n(Rmin / 1e3)}\\ \\text{kN}`,
    'NSR-10 C.15.2.2',
  );
  t.verificar(
    'Reacción de servicio ≤ capacidad admisible del pilote (estudio geotécnico)',
    Rmax / 1e3,
    '<=',
    e.qadmPilote / 1e3,
    'kN',
    'NSR-10 C.15.2.2',
  );
  if (Rmin < 0)
    t.advertir('Hay pilotes en tracción con cargas de servicio: verifique su capacidad a extracción.');

  // Pilote: esfuerzos axiales máximos
  t.seccion('Pilote: esfuerzos axiales máximos', ESFUERZO_AXIAL_PILOTE.numeral);
  const kmax = reacciones.reduce((a, r, k) => (r.servicio > reacciones[a].servicio ? k : a), 0);
  const Rs = reacciones[kmax];
  t.verificar(
    'D + L ≤ 0.25 f′c Ag (C.15-2)',
    Rs.servicio / 1e3,
    '<=',
    (ESFUERZO_AXIAL_PILOTE.servicio * e.fcPilote * Ap) / 1e3,
    'kN',
    'NSR-10 C.15.11.3 (C.15-2)',
  );
  const Rm = Math.max(...reacciones.map((r) => 1.2 * r.D + 1.6 * r.L));
  t.verificar(
    '1.2D + 1.6L ≤ 0.35 f′c Ag (C.15-3)',
    Rm / 1e3,
    '<=',
    (ESFUERZO_AXIAL_PILOTE.mayorado * e.fcPilote * Ap) / 1e3,
    'kN',
    'NSR-10 C.15.11.3 (C.15-3)',
  );
  t.nota(
    'Los esfuerzos con efectos sísmicos (C.15-4 a C.15-6) y la flexión del pilote (C.15.11.4) dependen del estudio geotécnico y no se evalúan aquí.',
    'NSR-10 C.15.11.3(b), (c) y C.15.11.4',
  );

  // Pilote: refuerzo mínimo
  const tab = PILOTE_VACIADO[e.disipacion];
  t.seccion(
    `Pilote vaciado en sitio: refuerzo mínimo (${e.disipacion === 'DMI' ? 'DMI' : 'DMO y DES'})`,
    PILOTE_VACIADO.numeral,
  );
  t.verificar("f'c del pilote", e.fcPilote, '>=', tab.fcMin, 'MPa', PILOTE_VACIADO.numeral);
  const AsP = tab.cuantia * Ap;
  const AbP = barra(e.barraPilote).area;
  const nBP = Math.max(tab.barrasMin, Math.ceil(AsP / AbP - 1e-9));
  t.valor(
    `Refuerzo longitudinal: ${nBP} ${barra(e.barraPilote).id}`,
    nBP * AbP,
    'mm²',
    'A_s \\ge \\rho_{min} A_g,\\ n \\ge 4',
    `${n(tab.cuantia, 4)}\\cdot${n(Ap, 0)} = ${n(AsP, 0)}\\ \\text{mm}^2`,
    PILOTE_VACIADO.numeral,
  );
  const largoArm = Math.min(
    e.longitudPilote,
    Math.max(tab.fraccionLongitud * e.longitudPilote, tab.longitudMin),
  );
  t.valor(
    'Longitud armada desde la cabeza del pilote',
    largoArm,
    'mm',
    e.disipacion === 'DMI' ? '\\max(L/3,\\ 4\\ \\text{m})' : '\\max(L/2,\\ 6\\ \\text{m})',
    undefined,
    PILOTE_VACIADO.numeral,
  );
  const numEst = Dp <= tab.estribo.limiteDiametro ? tab.estribo.menor : tab.estribo.mayor;
  const sResto = Math.floor((tab.separacion.factorDb * barra(e.barraPilote).db) / 25) * 25;
  t.valor(
    `Estribos ${barra(numEst).id}: c/${tab.separacion.superior} mm en los ${tab.separacion.zonaSuperior} mm superiores, c/${sResto} mm en el resto`,
    tab.separacion.superior,
    'mm',
    's \\le 16 d_b',
    `16\\cdot${n(barra(e.barraPilote).db, 1)}`,
    PILOTE_VACIADO.numeral,
  );

  // Dado: geometría
  t.seccion('Dado: alturas', 'NSR-10 C.15.7 y C.7.7.1');
  const db = barra(e.barraDado).db;
  t.verificar(
    'Recubrimiento del refuerzo inferior',
    e.rInf,
    '>=',
    RECUBRIMIENTO.contraSuelo,
    'mm',
    `${RECUBRIMIENTO.numeral}(a)`,
  );
  const d = e.h - e.rInf - db; // promedio de las dos capas
  t.valor(
    'Altura efectiva promedio',
    d,
    'mm',
    'd = h - r_{inf} - d_b',
    `${n(e.h)} - ${n(e.rInf)} - ${n(db, 1)}`,
  );
  t.verificar(
    'Altura sobre el refuerzo inferior',
    e.h - e.rInf - 2 * db,
    '>=',
    ALTURA_ZAPATA.sobrePilotes,
    'mm',
    'NSR-10 C.15.7',
  );
  const sobreCabeza = e.h - e.empotramiento;
  const distMax = Math.max(...e.pilotes.map((p) => Math.hypot(p.x, p.y)));
  const dadoEsbelto = distMax > DADO_ESBELTO_FACTOR * sobreCabeza;
  t.valor(
    'Distancia máxima pilote–columna frente a 2 veces la altura sobre la cabeza del pilote',
    distMax,
    'mm',
    'a_{max}\\ \\text{vs}\\ 2(h - e_p)',
    `2(${n(e.h)} - ${n(e.empotramiento)}) = ${n(2 * sobreCabeza)}`,
    'NSR-10 C.15.5.3',
  );
  t.nota(
    dadoEsbelto
      ? 'Dado esbelto: debe cumplir C.11.11 y C.15.5.4 (método seccional, el usado aquí).'
      : 'Dado de poca esbeltez: se permite diseñarlo con el Apéndice C-A (puntal-tensor) o con C.11.11 y C.15.5.4; aquí se usa el método seccional.',
    'NSR-10 C.15.5.3',
  );

  // Flexión y cortante por dirección
  const rf = raizFc(e.fc);
  const rhoT = cuantiaRetraccion(e.fy);
  const sMax = Math.min(SEPARACION_MAX_LOSA.factorH * e.h, SEPARACION_MAX_LOSA.maximo);
  const Rus = e.pilotes.map((_, k) => Math.max(Ru14[k], Ru12[k]));
  const combosR = [Ru14, Ru12];
  const direccion = (enX: boolean) => {
    const eje = enX ? 'x' : 'y';
    const ancho = enX ? e.By : e.Bx;
    const largo = enX ? e.Bx : e.By;
    const c = enX ? e.cx : e.cy;
    t.seccion(`Dado: dirección ${eje} (barras paralelas a ${eje})`, 'NSR-10 C.15.4 y C.15.5.4');
    let Mu = 0;
    let Vu = 0;
    for (const R of combosR)
      for (const s of [1, -1]) {
        let M = 0;
        let V = 0;
        e.pilotes.forEach((p, k) => {
          const u = s * (enX ? p.x : p.y);
          if (u > c / 2) M += R[k] * (u - c / 2);
          V += R[k] * fraccionCortante(u - (c / 2 + d), Dp);
        });
        Mu = Math.max(Mu, M);
        Vu = Math.max(Vu, V);
      }
    t.valor(
      'Momento en la cara de la columna',
      Mu / 1e6,
      'kN·m',
      'M_u = \\sum R_i\\,(u_i - c/2)',
      undefined,
      'NSR-10 C.15.4.1 y C.15.2.3',
    );
    const phiVc = PHI.cortante * VC_COEF * rf * ancho * d;
    t.valor(
      'Cortante a d de la cara (interpolación de C.15.5.4)',
      Vu / 1e3,
      'kN',
      'V_u = \\sum R_i\\,\\min\\left(1,\\ \\max\\left(0,\\ \\frac{\\delta_i}{d_p} + \\frac12\\right)\\right)',
      `\\phi V_c = 0.75\\cdot0.17\\sqrt{${n(e.fc)}}\\cdot${n(ancho)}\\cdot${n(d, 0)} = ${n(phiVc / 1e3)}\\ \\text{kN}`,
      'NSR-10 C.15.5.4',
    );
    t.verificar(`Dirección ${eje}: Vu ≤ φVc`, Vu / 1e3, '<=', phiVc / 1e3, 'kN', 'NSR-10 C.11.11.1.1');
    const dz = disenarFlexion(t, {
      Mu: Math.max(Mu, 1),
      g: { b: ancho, h: e.h },
      d,
      dp: 75,
      fc: e.fc,
      fy: e.fy,
      positivo: true,
      asMin: {
        valor: rhoT * ancho * e.h,
        formula: 'A_{s,min} = \\rho_t\\,b\\,h',
        sustitucion: `${n(rhoT, 4)}\\cdot${n(ancho)}\\cdot${n(e.h)}`,
        numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
      },
    });
    const Ab = barra(e.barraDado).area;
    const util = ancho - 2 * 75 - db;
    const nb = Math.max(2, Math.ceil(dz.As / Ab - 1e-9), Math.ceil(util / sMax) + 1);
    t.valor(
      `Refuerzo: ${nb} ${barra(e.barraDado).id}`,
      nb * Ab,
      'mm²',
      'n A_b',
      `s = ${n(util / (nb - 1), 0)}\\ \\text{mm}`,
    );
    t.verificar(
      `Dirección ${eje}: separación ≤ 3h y ≤ 450 mm`,
      util / (nb - 1),
      '<=',
      sMax,
      'mm',
      'NSR-10 C.10.5.4',
    );
    if (largo < (enX ? e.By : e.Bx) && Math.abs(e.Bx - e.By) > 1e-6) {
      const beta = Math.max(e.Bx, e.By) / Math.min(e.Bx, e.By);
      t.valor(
        `Barras en la franja central de ${n(largo, 0)} mm`,
        Math.ceil(gammaS(beta) * nb),
        'barras',
        '\\gamma_s = \\frac{2}{\\beta+1}',
        `\\beta = ${n(beta, 3)}`,
        'NSR-10 C.15.4.4.2',
      );
    }
    // Desarrollo desde la cara: con gancho al final (práctica usual en dados)
    const disp = (largo - c) / 2 - 75;
    const ld = longitudDesarrollo({
      numero: e.barraDado,
      fc: e.fc,
      fy: e.fy,
      superior: false,
      cb: 75 + db / 2,
    });
    const ldh = longitudGancho({ numero: e.barraDado, fc: e.fc, fy: e.fy });
    t.verificar(
      `Dirección ${eje}: longitud disponible desde la cara ≥ ${ld <= disp ? 'ℓd' : 'ℓdh (gancho a 90°)'}`,
      disp,
      '>=',
      ld <= disp ? ld : ldh,
      'mm',
      'NSR-10 C.15.6',
    );
    return { Mu, Vu, phiVc, nb, gancho: ld > disp };
  };
  const X = direccion(true);
  const Y = direccion(false);

  // Punzonamiento de la columna con C.15.5.4
  t.seccion('Dado: punzonamiento alrededor de la columna', 'NSR-10 C.11.11.2.1 y C.15.5.4');
  const b1 = e.cx + d;
  const b2 = e.cy + d;
  const bo = 2 * (b1 + b2);
  const beta = Math.max(e.cx, e.cy) / Math.min(e.cx, e.cy);
  const vcCol = Math.min(
    PUNZONAMIENTO.coefA * (1 + 2 / beta) * rf,
    PUNZONAMIENTO.coefB * ((PUNZONAMIENTO.alfaS.interior * d) / bo + 2) * rf,
    PUNZONAMIENTO.coefC * rf,
  );
  const Jc = (a: number, b: number) => (d * a ** 3) / 6 + (a * d ** 3) / 6 + (d * b * a ** 2) / 2;
  let peorCol = { Vu: 0, vu: 0 };
  const cargasU = [
    { P: 1.4 * e.D.P, Mx: 1.4 * e.D.Mx, My: 1.4 * e.D.My },
    { P: 1.2 * e.D.P + 1.6 * e.L.P, Mx: 1.2 * e.D.Mx + 1.6 * e.L.Mx, My: 1.2 * e.D.My + 1.6 * e.L.My },
  ];
  combosR.forEach((R, ic) => {
    const Vu = e.pilotes.reduce(
      (s, p, k) => s + R[k] * fraccionCortante(distanciaFuera(p.x, p.y, b1, b2), Dp),
      0,
    );
    const c = cargasU[ic];
    const vu =
      Vu / (bo * d) +
      ((1 - gammaF(b1, b2)) * Math.abs(c.My) * (b1 / 2)) / Jc(b1, b2) +
      ((1 - gammaF(b2, b1)) * Math.abs(c.Mx) * (b2 / 2)) / Jc(b2, b1);
    if (vu > peorCol.vu) peorCol = { Vu, vu };
  });
  t.valor(
    'Cortante de los pilotes fuera del perímetro crítico (interpolado)',
    peorCol.Vu / 1e3,
    'kN',
    'V_u = \\sum R_i\\,f_i',
    `b_o = ${n(bo)}\\ \\text{mm},\\ v_u = ${n(peorCol.vu, 3)}\\ \\text{MPa}`,
    'NSR-10 C.15.5.4',
  );
  t.verificar('Columna: vu ≤ φvc', peorCol.vu, '<=', PHI.cortante * vcCol, 'MPa', PUNZONAMIENTO.numeral);

  // Punzonamiento de cada pilote (sección cuadrada equivalente de igual área, recortada por los bordes)
  t.seccion('Dado: punzonamiento de los pilotes', 'NSR-10 C.11.11.2.1 y C.15.3');
  const lado = Math.sqrt(Ap);
  let peorP = { Vu: 0, vu: 0, phiVc: 0, bo: 0, lados: 4 };
  e.pilotes.forEach((p, k) => {
    const x0 = Math.max(-e.Bx / 2, p.x - lado / 2 - d / 2);
    const x1 = Math.min(e.Bx / 2, p.x + lado / 2 + d / 2);
    const y0 = Math.max(-e.By / 2, p.y - lado / 2 - d / 2);
    const y1 = Math.min(e.By / 2, p.y + lado / 2 + d / 2);
    const lsY = [x0 > -e.Bx / 2, x1 < e.Bx / 2].filter(Boolean).length;
    const lsX = [y0 > -e.By / 2, y1 < e.By / 2].filter(Boolean).length;
    const lados = lsY + lsX;
    const bop = lsY * (y1 - y0) + lsX * (x1 - x0);
    if (lados === 0) return;
    const alfa =
      lados >= 4
        ? PUNZONAMIENTO.alfaS.interior
        : lados === 3
          ? PUNZONAMIENTO.alfaS.borde
          : PUNZONAMIENTO.alfaS.esquina;
    const vc = Math.min(
      PUNZONAMIENTO.coefA * 3 * rf,
      PUNZONAMIENTO.coefB * ((alfa * d) / bop + 2) * rf,
      PUNZONAMIENTO.coefC * rf,
    );
    const vu = Rus[k] / (bop * d);
    if (vu / (PHI.cortante * vc) > peorP.vu / Math.max(peorP.phiVc, 1e-9))
      peorP = { Vu: Rus[k], vu, phiVc: PHI.cortante * vc, bo: bop, lados };
  });
  t.valor(
    'Pilote más exigido: perímetro crítico',
    peorP.bo,
    'mm',
    'b_o\\ (\\text{cuadrado de igual área, recortado en los bordes})',
    `${peorP.lados}\\ \\text{lados},\\ V_u = ${n(peorP.Vu / 1e3)}\\ \\text{kN}`,
    'NSR-10 C.15.3 y C.11.11.1.2',
  );
  t.verificar('Pilote: vu ≤ φvc', peorP.vu, '<=', peorP.phiVc, 'MPa', PUNZONAMIENTO.numeral);

  // Anclaje del refuerzo del pilote en el dado
  t.seccion('Anclaje del refuerzo del pilote en el dado', 'NSR-10 C.15.11.2');
  const ldP = longitudDesarrollo({ numero: e.barraPilote, fc: e.fc, fy: e.fy, superior: false, cb: 75 });
  const ldhP = longitudGancho({ numero: e.barraPilote, fc: e.fc, fy: e.fy });
  const dispP = e.h - 75 - 2 * db;
  t.verificar(
    `Barras del pilote: longitud dentro del dado ≥ ${ldP <= dispP ? 'ℓd' : 'ℓdh (gancho a 90°)'}`,
    dispP,
    '>=',
    ldP <= dispP ? ldP : ldhP,
    'mm',
    'NSR-10 C.15.11.2',
  );

  // Cantidades
  const largoX = e.Bx - 150 + (X.gancho ? 2 * GANCHOS.g90.extension * db : 0);
  const largoY = e.By - 150 + (Y.gancho ? 2 * GANCHOS.g90.extension * db : 0);
  const dbP = barra(e.barraPilote).db;
  const perimEst = Math.PI * (Dp - 2 * 75) + 2 * GANCHOS.g90.extension * barra(numEst).db;
  const nEst =
    Math.ceil(tab.separacion.zonaSuperior / tab.separacion.superior) +
    Math.ceil((largoArm - tab.separacion.zonaSuperior) / sResto) +
    1;
  const despiece: ItemAcero[] = [
    { numero: e.barraDado, cantidad: X.nb, longitud: largoX, descripcion: 'Dado: barras paralelas a x' },
    { numero: e.barraDado, cantidad: Y.nb, longitud: largoY, descripcion: 'Dado: barras paralelas a y' },
    {
      numero: e.barraPilote,
      cantidad: nBP * np,
      longitud: largoArm + dispP + (ldP > dispP ? GANCHOS.g90.extension * dbP : 0),
      descripcion: 'Pilotes: longitudinal',
    },
  ];
  if (BARRAS.some((b) => b.numero === numEst))
    despiece.push({
      numero: numEst,
      cantidad: nEst * np,
      longitud: perimEst,
      descripcion: 'Pilotes: estribos',
    });
  const cant = cantidades(despiece, e.Bx * e.By * e.h + np * Ap * e.longitudPilote, 2 * (e.Bx + e.By) * e.h);
  t.nota(
    'Concreto del dado y de los pilotes; formaleta solo del dado. Sin pasadores de la columna ni desperdicios.',
  );

  return t.resultado({
    reacciones,
    d,
    dadoEsbelto,
    Mux: X.Mu,
    Muy: Y.Mu,
    Vux: X.Vu,
    Vuy: Y.Vu,
    phiVcX: X.phiVc,
    phiVcY: Y.phiVc,
    punzColumna: { ...peorCol, phiVc: PHI.cortante * vcCol, bo },
    punzPilote: peorP,
    nX: X.nb,
    nY: Y.nb,
    pilote: {
      As: nBP * AbP,
      nBarras: nBP,
      longitud: largoArm,
      estribo: numEst,
      sSup: tab.separacion.superior,
      sResto,
    },
    cantidades: cant,
    despiece,
  });
}
