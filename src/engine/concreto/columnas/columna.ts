/**
 * Módulo 1.2 — Columnas rectangulares: diagrama de interacción P–M uniaxial (C.10.2, C.10.3), verificación de
 * cargas, cuantías (C.10.9) y refuerzo transversal (C.7.10.5). Unidades: N, mm, MPa.
 */
import { barra } from '../../norma/nsr10/barras';
import {
  ALFA_BLOQUE,
  BARRAS_MIN_COLUMNA,
  CUANTIA_COLUMNA,
  ESPIRAL,
  ESTRIBO_COLUMNA_MIN,
  PHI,
  PN_MAX,
  S_ESTRIBO_COLUMNA,
  SEPARACION_COLUMNA,
  SEPARACION_LIBRE_APOYO_LATERAL,
  RECUBRIMIENTO,
} from '../../norma/nsr10/concreto';
import { ES_REFUERZO } from '../../norma/nsr10/materiales';
import { cantidades, type CantidadesObra } from '../../cantidades';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { estado, phiFlexion, rectangulo, type Capa } from '../seccion';

export interface CargaColumna {
  Pu: number; // N, compresión positiva
  Mu: number; // N·mm
}

export interface EntradaColumna {
  b: number; // dimensión paralela al eje de flexión
  h: number; // dimensión en la dirección de la flexión
  fc: number;
  fy: number;
  recubrimiento: number; // libre al estribo
  barra: number;
  /** Barras en cada cara perpendicular a la flexión (superior e inferior). */
  nCara: number;
  /** Barras intermedias en cada cara lateral. */
  nLateral: number;
  estribo: number;
  sEstribo: number; // mm
  espiral: boolean;
  altura: number; // mm, altura libre para cantidades
  cargas: CargaColumna[];
}

export const columnaPorDefecto: EntradaColumna = {
  b: 400,
  h: 500,
  fc: 28,
  fy: 420,
  recubrimiento: 40,
  barra: 6,
  nCara: 4,
  nLateral: 2,
  estribo: 3,
  sEstribo: 250,
  espiral: false,
  altura: 3000,
  cargas: [
    { Pu: 2000e3, Mu: 150e6 },
    { Pu: 800e3, Mu: 250e6 },
    { Pu: 300e3, Mu: 180e6 },
  ],
};

export interface PuntoInteraccion {
  c: number;
  Pn: number;
  Mn: number;
  phi: number;
  phiPn: number;
  phiMn: number;
  epsT: number;
}

export interface ValoresColumna {
  curva: PuntoInteraccion[];
  Po: number;
  phiPnMax: number;
  balanceado: PuntoInteraccion;
  Ast: number;
  rho: number;
  capas: Capa[];
  utilizacion: { Pu: number; Mu: number; phiMn: number; razon: number }[];
  sMax: number;
  cantidades: CantidadesObra;
}

export function capasColumna(e: EntradaColumna): Capa[] {
  const db = barra(e.barra).db;
  const y0 = e.recubrimiento + barra(e.estribo).db + db / 2;
  const y1 = e.h - y0;
  const Ab = barra(e.barra).area;
  const capas: Capa[] = [{ y: y0, As: e.nCara * Ab }];
  for (let k = 1; k <= e.nLateral; k++)
    capas.push({ y: y0 + ((y1 - y0) * k) / (e.nLateral + 1), As: 2 * Ab });
  capas.push({ y: y1, As: e.nCara * Ab });
  return capas;
}

export function diagramaInteraccion(
  e: EntradaColumna,
  nPuntos = 120,
): { curva: PuntoInteraccion[]; Po: number; phiPnMax: number; Ast: number } {
  const f = rectangulo(e.b, e.h);
  const capas = capasColumna(e);
  const Ast = capas.reduce((s, c) => s + c.As, 0);
  const Ag = e.b * e.h;
  const Po = ALFA_BLOQUE * e.fc * (Ag - Ast) + e.fy * Ast;
  const phiC = e.espiral ? PHI.compresionEspiral : PHI.compresionOtros;
  const phiPnMax = (e.espiral ? PN_MAX.espiral : PN_MAX.estribos) * phiC * Po;
  const yRef = e.h / 2;
  const curva: PuntoInteraccion[] = [];
  // Tracción pura
  curva.push({
    c: 0,
    Pn: -e.fy * Ast,
    Mn: 0,
    phi: PHI.traccion,
    phiPn: -PHI.traccion * e.fy * Ast,
    phiMn: 0,
    epsT: Infinity,
  });
  const dt = Math.max(...capas.map((c) => c.y));
  // Barrido de c en escala geométrica desde muy pequeño hasta muy grande
  const cMin = dt * 0.01;
  const cMax = e.h * 8;
  for (let k = 0; k <= nPuntos; k++) {
    const c = cMin * Math.pow(cMax / cMin, k / nPuntos);
    const s = estado(f, capas, e.fc, e.fy, c, yRef);
    const phi = phiFlexion(s.epsT, e.fy, e.espiral);
    curva.push({
      c,
      Pn: s.P,
      Mn: s.M,
      phi,
      phiPn: Math.min(phi * s.P, phiPnMax),
      phiMn: phi * s.M,
      epsT: s.epsT,
    });
  }
  curva.push({ c: Infinity, Pn: Po, Mn: 0, phi: phiC, phiPn: phiPnMax, phiMn: 0, epsT: -0.003 });
  return { curva, Po, phiPnMax, Ast };
}

/** φMn disponible para un Pu dado (interpolación sobre la curva de diseño, P creciente con c). */
export function momentoResistente(curva: PuntoInteraccion[], Pu: number, phiPnMax: number): number {
  if (Pu > phiPnMax + 1e-6) return 0;
  // Busca en la rama de diseño sin el tope (usa phi·Pn real) y recorta en φPn,max
  for (let k = 1; k < curva.length; k++) {
    const a = curva[k - 1];
    const b = curva[k];
    const pa = a.phi * a.Pn;
    const pb = b.phi * b.Pn;
    if ((pa - Pu) * (pb - Pu) <= 0 && pb !== pa) {
      const t = (Pu - pa) / (pb - pa);
      return a.phiMn + t * (b.phiMn - a.phiMn);
    }
  }
  return 0;
}

export function calcularColumna(e: EntradaColumna): Resultado<ValoresColumna> {
  const v = new Validador();
  v.rango(e.b, 'Dimensión b', 150, 3000, 'mm').rango(e.h, 'Dimensión h', 150, 3000, 'mm');
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.recubrimiento, 'Recubrimiento', 20, 100, 'mm');
  v.entero(e.nCara, 'Barras por cara', 2, 20).entero(e.nLateral, 'Barras laterales intermedias', 0, 20);
  v.rango(e.sEstribo, e.espiral ? 'Paso de la espiral' : 'Separación de estribos', 25, 600, 'mm').rango(
    e.altura,
    'Altura',
    500,
    20000,
    'mm',
  );
  v.condicion(e.cargas.length > 0, 'Ingrese al menos una combinación de carga (Pu, Mu).');
  e.cargas.forEach((c, k) => v.numero(c.Pu, `Pu ${k + 1}`) && v.numero(c.Mu, `Mu ${k + 1}`));
  v.lanzar();
  const t = new Traza();
  t.verificar(
    'Recubrimiento libre al refuerzo transversal (concreto no expuesto a la intemperie)',
    e.recubrimiento,
    '>=',
    RECUBRIMIENTO.interiorVigasColumnas,
    'mm',
    `${RECUBRIMIENTO.numeral}(c)`,
  );
  const db = barra(e.barra).db;
  const Ab = barra(e.barra).area;
  const nTot = 2 * e.nCara + 2 * e.nLateral;
  const Ag = e.b * e.h;
  // Espiral: φ = 0.75 y 0.80φPo solo si la espiral cumple C.10.9.3 y C.7.10.4 (C.9.3.2.2(a)).
  let espiralValida = false;
  if (e.espiral) {
    t.seccion('Refuerzo en espiral', 'NSR-10 C.10.9.3, C.7.10.4');
    const dbS = barra(e.estribo).db;
    const Dch = Math.min(e.b, e.h) - 2 * e.recubrimiento;
    const Ach = (Math.PI * Dch ** 2) / 4;
    const fyt = Math.min(e.fy, ESPIRAL.fytMax);
    const rhoS = (4 * barra(e.estribo).area) / (Dch * e.sEstribo);
    const rhoMin = ESPIRAL.coef * (Ag / Ach - 1) * (e.fc / fyt);
    t.valor(
      'Diámetro del núcleo (al exterior de la espiral)',
      Dch,
      'mm',
      'D_{ch} = \\min(b,h) - 2r',
      `\\min(${n(e.b)},${n(e.h)}) - 2\\cdot${n(e.recubrimiento)}`,
    );
    t.valor(
      'Cuantía volumétrica de la espiral',
      rhoS,
      '',
      '\\rho_s = \\frac{4A_{sp}}{D_{ch}\\,s}',
      `\\frac{4\\cdot${n(barra(e.estribo).area)}}{${n(Dch)}\\cdot${n(e.sEstribo)}}`,
    );
    const c1 = t.verificar(
      "Cuantía de la espiral ρs ≥ 0.45(Ag/Ach − 1) f'c/fyt",
      rhoS,
      '>=',
      rhoMin,
      '',
      'NSR-10 C.10.9.3 (C.10-5)',
    );
    const c2 = t.verificar(
      'Diámetro de la espiral ≥ 10 mm',
      dbS,
      '>=',
      ESPIRAL.dbMin,
      'mm',
      'NSR-10 C.7.10.4.2',
    );
    const libre = e.sEstribo - dbS;
    const c3 = t.verificar(
      'Espaciamiento libre entre hélices ≤ 75 mm',
      libre,
      '<=',
      ESPIRAL.libreMax,
      'mm',
      'NSR-10 C.7.10.4.3',
    );
    const c4 = t.verificar(
      'Espaciamiento libre entre hélices ≥ 25 mm',
      libre,
      '>=',
      ESPIRAL.libreMin,
      'mm',
      'NSR-10 C.7.10.4.3',
    );
    espiralValida = c1 && c2 && c3 && c4;
    if (!espiralValida)
      t.nota(
        'La espiral no cumple C.10.9.3 y C.7.10.4: se diseña como columna con estribos (φ = 0.65 y 0.75φPo).',
      );
  }
  const ef: EntradaColumna = { ...e, espiral: espiralValida };
  t.seccion('Refuerzo longitudinal', 'NSR-10 C.10.9');
  const { curva, Po, phiPnMax, Ast } = diagramaInteraccion(ef);
  t.valor(`Barras: ${nTot} ${barra(e.barra).id}`, Ast, 'mm²', 'A_{st} = n A_b', `${nTot}\\cdot${Ab}`);
  const rho = Ast / Ag;
  t.valor('Cuantía', rho, '', '\\rho = A_{st}/A_g', `${n(Ast)}/${n(Ag)}`);
  t.verificar('Cuantía mínima ρ ≥ 0.01', rho, '>=', CUANTIA_COLUMNA.min, '', 'NSR-10 C.10.9.1');
  t.verificar('Cuantía máxima ρ ≤ 0.04', rho, '<=', CUANTIA_COLUMNA.max, '', 'NSR-10 C.10.9.1');
  t.verificar(
    'Número de barras',
    nTot,
    '>=',
    e.espiral ? BARRAS_MIN_COLUMNA.espiral : BARRAS_MIN_COLUMNA.rectangular,
    '',
    'NSR-10 C.10.9.2',
  );
  const dbE = barra(e.estribo).db;
  const libreCara = (e.b - 2 * (e.recubrimiento + dbE) - e.nCara * db) / (e.nCara - 1);
  const libreLat = (e.h - 2 * (e.recubrimiento + dbE) - (e.nLateral + 2) * db) / (e.nLateral + 1);
  const sepMin = Math.max(SEPARACION_COLUMNA.factorDb * db, SEPARACION_COLUMNA.minimo);
  t.verificar('Separación libre entre barras (cara b)', libreCara, '>=', sepMin, 'mm', 'NSR-10 C.7.6.3');
  if (e.nLateral > 0)
    t.verificar('Separación libre entre barras (cara h)', libreLat, '>=', sepMin, 'mm', 'NSR-10 C.7.6.3');

  t.seccion('Diagrama de interacción', 'NSR-10 C.10.2, C.10.3');
  t.valor(
    'Resistencia axial nominal a compresión pura',
    Po / 1e3,
    'kN',
    "P_o = 0.85f'_c(A_g - A_{st}) + f_y A_{st}",
    `0.85\\cdot${n(e.fc)}(${n(Ag)} - ${n(Ast)}) + ${n(e.fy)}\\cdot${n(Ast)}`,
  );
  t.valor(
    'Resistencia axial de diseño máxima',
    phiPnMax / 1e3,
    'kN',
    ef.espiral ? '\\phi P_{n,max} = 0.80\\phi P_o' : '\\phi P_{n,max} = 0.75\\phi P_o',
    `${ef.espiral ? `${PN_MAX.espiral}\\cdot${PHI.compresionEspiral}` : `${PN_MAX.estribos}\\cdot${PHI.compresionOtros}`}\\cdot${n(Po / 1e3)}`,
    ef.espiral ? 'NSR-10 C.10.3.6.1 (C.10-1)' : 'NSR-10 C.10.3.6.2 (C.10-2)',
  );
  const capas = capasColumna(e);
  const dt = Math.max(...capas.map((c) => c.y));
  const cb = (0.003 * dt) / (0.003 + e.fy / ES_REFUERZO);
  const sb = estado(rectangulo(e.b, e.h), capas, e.fc, e.fy, cb, e.h / 2);
  const phiB = phiFlexion(sb.epsT, e.fy, ef.espiral);
  const balanceado: PuntoInteraccion = {
    c: cb,
    Pn: sb.P,
    Mn: sb.M,
    phi: phiB,
    phiPn: phiB * sb.P,
    phiMn: phiB * sb.M,
    epsT: sb.epsT,
  };
  t.valor(
    'Eje neutro balanceado',
    cb,
    'mm',
    'c_b = \\frac{0.003\\,d_t}{0.003 + f_y/E_s}',
    `\\frac{0.003\\cdot${n(dt)}}{0.003+${n(e.fy)}/200000}`,
    'NSR-10 C.10.3.2',
  );
  t.valor('Carga axial balanceada', sb.P / 1e3, 'kN', 'P_b');
  t.valor('Momento balanceado', sb.M / 1e6, 'kN·m', 'M_b');
  const flex = curva.reduce((b, p) => (Math.abs(p.phi * p.Pn) < Math.abs(b.phi * b.Pn) ? p : b), curva[1]);
  t.valor('Flexión pura (Pn ≈ 0): φMn', flex.phiMn / 1e6, 'kN·m', '\\phi M_n', undefined, 'NSR-10 C.9.3.2');

  t.seccion('Verificación de las cargas mayoradas', 'NSR-10 C.10.3.6, C.10.3.7');
  const utilizacion = e.cargas.map((c, k) => {
    const Mu = Math.abs(c.Mu);
    const phiMn = momentoResistente(curva, c.Pu, phiPnMax);
    t.verificar(
      `Combinación ${k + 1}: Pu ≤ φPn,max`,
      c.Pu / 1e3,
      '<=',
      phiPnMax / 1e3,
      'kN',
      'NSR-10 C.10.3.6',
    );
    if (c.Pu < 0)
      t.verificar(
        `Combinación ${k + 1}: tracción Pu ≥ −φ fy Ast`,
        c.Pu / 1e3,
        '>=',
        (-PHI.traccion * e.fy * Ast) / 1e3,
        'kN',
        'NSR-10 C.9.3.2.1',
      );
    t.verificar(
      `Combinación ${k + 1}: Mu ≤ φMn para Pu = ${n(c.Pu / 1e3, 1)} kN`,
      Mu / 1e6,
      '<=',
      phiMn / 1e6,
      'kN·m',
      'NSR-10 C.10.3.7',
    );
    return { Pu: c.Pu, Mu, phiMn, razon: phiMn > 0 ? Mu / phiMn : Infinity };
  });

  let gb = 0;
  let gh = 0;
  // Con espiral, el paso máximo es el espaciamiento libre máximo más el diámetro (C.7.10.4.3)
  const sMax = e.espiral
    ? ESPIRAL.libreMax + dbE
    : Math.min(S_ESTRIBO_COLUMNA.dbLong * db, S_ESTRIBO_COLUMNA.dbEstribo * dbE, Math.min(e.b, e.h));
  if (!e.espiral) {
    t.seccion('Refuerzo transversal', 'NSR-10 C.7.10.5');
    const estMin = ESTRIBO_COLUMNA_MIN(e.barra);
    t.verificar(
      `Diámetro del estribo (No. ${e.estribo}) ≥ No. ${estMin}`,
      e.estribo,
      '>=',
      estMin,
      '',
      'NSR-10 C.7.10.5.1',
    );
    t.valor(
      'Separación máxima de estribos',
      sMax,
      'mm',
      's \\le \\min(16d_b,\\ 48d_{be},\\ b_{min})',
      `\\min(16\\cdot${n(db)},\\ 48\\cdot${n(dbE)},\\ ${n(Math.min(e.b, e.h))})`,
      'NSR-10 C.7.10.5.2',
    );
    t.verificar('Separación de estribos', e.sEstribo, '<=', sMax, 'mm', 'NSR-10 C.7.10.5.2');
    // Ganchos suplementarios: barras a más de 150 mm libres de una barra apoyada
    // Esquinas y barras alternas con apoyo lateral; si la separación libre supera 150 mm, todas las intermedias.
    const ganchos = (nBar: number, libre: number) => {
      const m = Math.max(0, nBar - 2);
      return libre > SEPARACION_LIBRE_APOYO_LATERAL ? m : Math.floor(m / 2);
    };
    gb = ganchos(e.nCara, libreCara);
    gh = ganchos(e.nLateral + 2, libreLat);
    t.valor(
      'Ganchos suplementarios por juego de estribos (barras de las caras de ancho b)',
      gb,
      '',
      undefined,
      undefined,
      'NSR-10 C.7.10.5.3',
    );
    t.valor(
      'Ganchos suplementarios por juego de estribos (barras de las caras de ancho h)',
      gh,
      '',
      undefined,
      undefined,
      'NSR-10 C.7.10.5.3',
    );
  }

  // Cantidades
  const nEst = Math.ceil(e.altura / e.sEstribo) + 1;
  const r = e.recubrimiento;
  const perim = 2 * (e.b - 2 * r) + 2 * (e.h - 2 * r) + 2 * Math.max(6 * dbE, 75);
  const largoGancho = (lado: number) => lado - 2 * r + 2 * Math.max(6 * dbE, 75);
  const cant = cantidades(
    [
      { numero: e.barra, descripcion: 'Longitudinal', cantidad: nTot, longitud: e.altura },
      e.espiral
        ? {
            numero: e.estribo,
            descripcion: 'Espiral (con 1.5 vueltas de anclaje en cada extremo, C.7.10.4.4)',
            cantidad: 1,
            longitud: (e.altura / e.sEstribo + 3) * Math.PI * (Math.min(e.b, e.h) - 2 * r - dbE),
          }
        : { numero: e.estribo, descripcion: 'Estribos cerrados', cantidad: nEst, longitud: perim },
      ...(gb
        ? [
            {
              numero: e.estribo,
              descripcion: 'Ganchos suplementarios (dir. h)',
              cantidad: nEst * gb,
              longitud: largoGancho(e.h),
            },
          ]
        : []),
      ...(gh
        ? [
            {
              numero: e.estribo,
              descripcion: 'Ganchos suplementarios (dir. b)',
              cantidad: nEst * gh,
              longitud: largoGancho(e.b),
            },
          ]
        : []),
    ],
    Ag * e.altura,
    2 * (e.b + e.h) * e.altura,
  );
  t.nota('La longitud del refuerzo longitudinal no incluye traslapos ni anclajes en los nudos.');
  return t.resultado({
    curva,
    Po,
    phiPnMax,
    balanceado,
    Ast,
    rho,
    capas,
    utilizacion,
    sMax,
    cantidades: cant,
  });
}
