/**
 * Módulo 3.6 — Flexión biaxial de columnas rectangulares por compatibilidad de deformaciones (NSR-10 C.10.2,
 * C.10.3 y C.9.3.2), con el eje neutro inclinado.
 *
 * Para cada orientación θ del eje neutro y cada profundidad c se integra el bloque rectangular equivalente
 * (0.85f'c en la zona a profundidad ≤ β1c, recortada del rectángulo como polígono) y las barras con
 * fs = Es·εs limitado a ±fy. Así se obtiene la superficie de interacción (φPn, φMnx, φMny). La verificación de
 * cada carga se hace sobre el contorno de la superficie al nivel Pu: la razón de demanda es la longitud del
 * vector (Mux, Muy) dividida por la del contorno en la misma dirección.
 * Unidades internas: N, mm, MPa.
 */
import { barra } from '../../norma/nsr10/barras';
import {
  ALFA_BLOQUE,
  BARRAS_MIN_COLUMNA,
  CUANTIA_COLUMNA,
  EPS_CU,
  PHI,
  PN_MAX,
  RECUBRIMIENTO,
  SEPARACION_COLUMNA,
} from '../../norma/nsr10/concreto';
import { ES_REFUERZO } from '../../norma/nsr10/materiales';
import { cantidades, type CantidadesObra } from '../../cantidades';
import { n, Traza, type Resultado } from '../../traza';
import { Validador } from '../../validacion';
import { beta1, phiFlexion } from '../seccion';

export interface CargaBiaxial {
  Pu: number; // N, compresión positiva
  Mux: number; // N·mm, momento alrededor del eje x (flexión en la dirección h)
  Muy: number; // N·mm, momento alrededor del eje y (flexión en la dirección b)
}

export interface EntradaBiaxial {
  /** Dimensión paralela al eje x, mm. */
  b: number;
  /** Dimensión paralela al eje y, mm. */
  h: number;
  fc: number;
  fy: number;
  recubrimiento: number;
  barra: number;
  /** Barras en cada cara paralela a b (superior e inferior), incluidas las esquinas. */
  nx: number;
  /** Barras intermedias en cada cara paralela a h. */
  ny: number;
  estribo: number;
  sEstribo: number;
  altura: number;
  cargas: CargaBiaxial[];
}

export const biaxialPorDefecto: EntradaBiaxial = {
  b: 400,
  h: 500,
  fc: 28,
  fy: 420,
  recubrimiento: 40,
  barra: 6,
  nx: 3,
  ny: 2,
  estribo: 3,
  sEstribo: 250,
  altura: 3000,
  cargas: [
    { Pu: 1500e3, Mux: 120e6, Muy: 60e6 },
    { Pu: 600e3, Mux: 90e6, Muy: 110e6 },
  ],
};

export interface BarraXY {
  x: number;
  y: number;
  As: number;
}

export interface PuntoSuperficie {
  theta: number;
  c: number;
  Pn: number;
  Mnx: number;
  Mny: number;
  phi: number;
  phiPn: number;
  phiMnx: number;
  phiMny: number;
}

export interface VerificacionCarga {
  Pu: number;
  Mux: number;
  Muy: number;
  /** Capacidad en la dirección de la carga a nivel Pu. */
  phiMnx: number;
  phiMny: number;
  razon: number;
}

export interface ValoresBiaxial {
  barras: BarraXY[];
  Ast: number;
  rho: number;
  Po: number;
  phiPnMax: number;
  /** Meridianos de la superficie: uno por cada θ. */
  meridianos: PuntoSuperficie[][];
  /** Contorno de carga al nivel Pu de cada combinación. */
  contornos: { Mx: number; My: number }[][];
  verificaciones: VerificacionCarga[];
  cantidades: CantidadesObra;
}

/** Barras perimetrales con origen en el centroide de la sección. */
export function barrasBiaxial(e: EntradaBiaxial): BarraXY[] {
  const db = barra(e.barra).db;
  const Ab = barra(e.barra).area;
  const g = e.recubrimiento + barra(e.estribo).db + db / 2;
  const x0 = -e.b / 2 + g;
  const x1 = e.b / 2 - g;
  const y0 = -e.h / 2 + g;
  const y1 = e.h / 2 - g;
  const res: BarraXY[] = [];
  for (let q = 0; q < e.nx; q++) {
    const x = e.nx === 1 ? 0 : x0 + ((x1 - x0) * q) / (e.nx - 1);
    res.push({ x, y: y1, As: Ab }, { x, y: y0, As: Ab });
  }
  for (let q = 1; q <= e.ny; q++) {
    const y = y0 + ((y1 - y0) * q) / (e.ny + 1);
    res.push({ x: x0, y, As: Ab }, { x: x1, y, As: Ab });
  }
  return res;
}

type P2 = [number, number];

/** Recorta un polígono convexo con el semiplano u·p ≥ s (Sutherland–Hodgman). */
function recortar(poli: P2[], u: P2, s: number): P2[] {
  const res: P2[] = [];
  const dentro = (p: P2) => u[0] * p[0] + u[1] * p[1] >= s;
  for (let i = 0; i < poli.length; i++) {
    const a = poli[i];
    const b = poli[(i + 1) % poli.length];
    const da = dentro(a);
    const dbn = dentro(b);
    if (da) res.push(a);
    if (da !== dbn) {
      const fa = u[0] * a[0] + u[1] * a[1] - s;
      const fb = u[0] * b[0] + u[1] * b[1] - s;
      const t = fa / (fa - fb);
      res.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return res;
}

function areaCentroide(poli: P2[]): { A: number; x: number; y: number } {
  let A = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poli.length; i++) {
    const [x0, y0] = poli[i];
    const [x1, y1] = poli[(i + 1) % poli.length];
    const cr = x0 * y1 - x1 * y0;
    A += cr;
    cx += (x0 + x1) * cr;
    cy += (y0 + y1) * cr;
  }
  A /= 2;
  if (Math.abs(A) < 1e-12) return { A: 0, x: 0, y: 0 };
  return { A: Math.abs(A), x: cx / (6 * A), y: cy / (6 * A) };
}

/**
 * Estado de la sección para el eje neutro de orientación θ (u = (cos θ, sin θ) apunta a la zona comprimida) y
 * profundidad c medida desde la esquina más comprimida.
 */
export function estadoBiaxial(
  e: Pick<EntradaBiaxial, 'b' | 'h' | 'fc' | 'fy'>,
  barras: BarraXY[],
  theta: number,
  c: number,
): { Pn: number; Mnx: number; Mny: number; epsT: number } {
  const u: P2 = [Math.cos(theta), Math.sin(theta)];
  const esquinas: P2[] = [
    [-e.b / 2, -e.h / 2],
    [e.b / 2, -e.h / 2],
    [e.b / 2, e.h / 2],
    [-e.b / 2, e.h / 2],
  ];
  const dMax = Math.max(...esquinas.map((p) => u[0] * p[0] + u[1] * p[1]));
  const a = Math.min(beta1(e.fc) * c, 1e12);
  const zona = recortar(esquinas, u, dMax - a);
  const blq = areaCentroide(zona);
  const Cc = ALFA_BLOQUE * e.fc * blq.A;
  let Pn = Cc;
  let Mnx = Cc * blq.y;
  let Mny = Cc * blq.x;
  let epsT = -Infinity;
  for (const s of barras) {
    const prof = dMax - (u[0] * s.x + u[1] * s.y);
    const eps = (EPS_CU * (c - prof)) / c; // compresión positiva
    const fs = Math.max(-e.fy, Math.min(e.fy, ES_REFUERZO * eps));
    // Concreto desplazado por la barra dentro del bloque comprimido
    const fNeta = fs - (prof <= a && fs > 0 ? ALFA_BLOQUE * e.fc : 0);
    const F = fNeta * s.As;
    Pn += F;
    Mnx += F * s.y;
    Mny += F * s.x;
    epsT = Math.max(epsT, -eps);
  }
  return { Pn, Mnx, Mny, epsT };
}

const N_THETA = 72;

export function calcularBiaxial(e: EntradaBiaxial): Resultado<ValoresBiaxial> {
  const v = new Validador();
  v.rango(e.b, 'Dimensión b', 150, 3000, 'mm').rango(e.h, 'Dimensión h', 150, 3000, 'mm');
  v.rango(e.fc, "f'c", 17, 70, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.recubrimiento, 'Recubrimiento', 20, 100, 'mm');
  v.entero(e.nx, 'Barras por cara b', 2, 20).entero(e.ny, 'Barras intermedias por cara h', 0, 20);
  v.rango(e.sEstribo, 'Separación de estribos', 25, 600, 'mm').rango(e.altura, 'Altura', 500, 20000, 'mm');
  v.condicion(e.cargas.length > 0, 'Ingrese al menos una combinación (Pu, Mux, Muy).');
  e.cargas.forEach((c, k) => {
    v.numero(c.Pu, `Pu ${k + 1}`);
    v.numero(c.Mux, `Mux ${k + 1}`);
    v.numero(c.Muy, `Muy ${k + 1}`);
  });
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
  const barras = barrasBiaxial(e);
  const Ast = barras.reduce((s, x) => s + x.As, 0);
  const Ag = e.b * e.h;
  const rho = Ast / Ag;
  const db = barra(e.barra).db;
  const dbE = barra(e.estribo).db;

  t.seccion('Refuerzo longitudinal', 'NSR-10 C.10.9');
  t.valor(
    `Barras: ${barras.length} ${barra(e.barra).id}`,
    Ast,
    'mm²',
    'A_{st} = n A_b',
    `${barras.length}\\cdot${barra(e.barra).area}`,
  );
  t.valor('Cuantía', rho, '', '\\rho = A_{st}/A_g', `${n(Ast)}/${n(Ag)}`);
  t.verificar('Cuantía mínima ρ ≥ 0.01', rho, '>=', CUANTIA_COLUMNA.min, '', 'NSR-10 C.10.9.1');
  t.verificar('Cuantía máxima ρ ≤ 0.04', rho, '<=', CUANTIA_COLUMNA.max, '', 'NSR-10 C.10.9.1');
  t.verificar('Número de barras', barras.length, '>=', BARRAS_MIN_COLUMNA.rectangular, '', 'NSR-10 C.10.9.2');
  const sepMin = Math.max(SEPARACION_COLUMNA.factorDb * db, SEPARACION_COLUMNA.minimo);
  const libreB = (e.b - 2 * (e.recubrimiento + dbE) - e.nx * db) / (e.nx - 1);
  const libreH = (e.h - 2 * (e.recubrimiento + dbE) - (e.ny + 2) * db) / (e.ny + 1);
  t.verificar('Separación libre entre barras (cara b)', libreB, '>=', sepMin, 'mm', 'NSR-10 C.7.6.3');
  t.verificar('Separación libre entre barras (cara h)', libreH, '>=', sepMin, 'mm', 'NSR-10 C.7.6.3');

  t.seccion('Superficie de interacción', 'NSR-10 C.10.2, C.10.3');
  const Po = ALFA_BLOQUE * e.fc * (Ag - Ast) + e.fy * Ast;
  const phiPnMax = PN_MAX.estribos * PHI.compresionOtros * Po;
  t.valor(
    'Resistencia axial nominal a compresión pura',
    Po / 1e3,
    'kN',
    "P_o = 0.85f'_c(A_g - A_{st}) + f_y A_{st}",
    `0.85\\cdot${n(e.fc)}(${n(Ag)} - ${n(Ast)}) + ${n(e.fy)}\\cdot${n(Ast)}`,
    'NSR-10 C.10.3.6',
  );
  t.valor(
    'Resistencia axial de diseño máxima',
    phiPnMax / 1e3,
    'kN',
    '\\phi P_{n,max} = 0.75\\phi P_o',
    `0.75\\cdot0.65\\cdot${n(Po / 1e3)}`,
    'NSR-10 C.10.3.6.2 (C.10-2)',
  );
  t.paso({
    descripcion: `Eje neutro inclinado: ${N_THETA} orientaciones θ y profundidades c desde 0.01h hasta 8h. Bloque 0.85f'c hasta β₁c desde la esquina más comprimida; barras con fs = Es εs ≤ fy; φ según εt de la barra más traccionada.`,
    formula:
      "\\varepsilon_s = 0.003\\,\\frac{c - d_s}{c},\\quad P_n = 0.85f'_c A_{bloque} + \\sum A_s f_s,\\quad M_{nx} = \\sum F\\,y,\\quad M_{ny} = \\sum F\\,x",
    numeral: 'NSR-10 C.10.2.2 a C.10.2.7 y C.9.3.2',
  });

  const punto = (theta: number, c: number): PuntoSuperficie => {
    const s = estadoBiaxial(e, barras, theta, c);
    const phi = phiFlexion(s.epsT, e.fy, false);
    return {
      theta,
      c,
      ...s,
      phi,
      phiPn: Math.min(phi * s.Pn, phiPnMax),
      phiMnx: phi * s.Mnx,
      phiMny: phi * s.Mny,
    };
  };
  const dimMax = Math.hypot(e.b, e.h);
  const meridianos: PuntoSuperficie[][] = [];
  for (let q = 0; q < N_THETA; q++) {
    const theta = (2 * Math.PI * q) / N_THETA;
    const lista: PuntoSuperficie[] = [];
    for (let k = 0; k <= 60; k++) lista.push(punto(theta, dimMax * 0.01 * Math.pow(800, k / 60)));
    meridianos.push(lista);
  }

  /** Punto de la superficie con φPn = Pu sobre el meridiano θ (φPn sin tope crece con c). */
  const aNivel = (theta: number, Pu: number): PuntoSuperficie | null => {
    const f = (c: number) => {
      const p = punto(theta, c);
      return p.phi * p.Pn - Pu;
    };
    let lo = dimMax * 1e-3;
    let hi = dimMax * 50;
    if (f(lo) > 0 || f(hi) < 0) return null;
    for (let i = 0; i < 80; i++) {
      const m = Math.sqrt(lo * hi);
      if (f(m) < 0) lo = m;
      else hi = m;
    }
    return punto(theta, hi);
  };

  t.seccion('Verificación de las cargas mayoradas', 'NSR-10 C.10.3');
  const contornos: { Mx: number; My: number }[][] = [];
  const verificaciones: VerificacionCarga[] = e.cargas.map((cg, k) => {
    const Mux = Math.abs(cg.Mux);
    const Muy = Math.abs(cg.Muy);
    t.verificar(
      `Combinación ${k + 1}: Pu ≤ φPn,max`,
      cg.Pu / 1e3,
      '<=',
      phiPnMax / 1e3,
      'kN',
      'NSR-10 C.10.3.6.2',
    );
    const cont: { Mx: number; My: number }[] = [];
    if (cg.Pu <= phiPnMax)
      for (let q = 0; q < N_THETA * 2; q++) {
        const p = aNivel((Math.PI * q) / N_THETA, cg.Pu);
        if (p) cont.push({ Mx: p.phiMnx, My: p.phiMny });
      }
    contornos.push(cont);
    // Capacidad en la dirección de la carga: intersección del rayo (Mux, Muy) con el contorno
    const ang = Math.atan2(Muy, Mux);
    let cap = 0;
    for (let q = 0; q < cont.length; q++) {
      const a = cont[q];
      const b = cont[(q + 1) % cont.length];
      // Intersección del rayo r(t) = t(cos, sin) con el segmento a–b
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const ex = b.Mx - a.Mx;
      const ey = b.My - a.My;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const tr = (a.Mx * ey - a.My * ex) / den;
      const s = (a.Mx * dy - a.My * dx) / den;
      if (tr > 0 && s >= -1e-9 && s <= 1 + 1e-9) cap = Math.max(cap, tr);
    }
    const Mu = Math.hypot(Mux, Muy);
    const razon = cg.Pu > phiPnMax ? Infinity : cap > 0 ? Mu / cap : Mu > 0 ? Infinity : 0;
    t.valor(
      `Combinación ${k + 1}: capacidad a nivel Pu = ${n(cg.Pu / 1e3)} kN en la dirección de (Mux, Muy)`,
      cap / 1e6,
      'kN·m',
      '\\phi M_n(\\alpha),\\ \\alpha = \\arctan(M_{uy}/M_{ux})',
      `\\alpha = ${n((ang * 180) / Math.PI, 1)}^\\circ`,
    );
    t.verificar(
      `Combinación ${k + 1}: √(Mux² + Muy²) ≤ φMn en esa dirección`,
      Mu / 1e6,
      '<=',
      cap / 1e6,
      'kN·m',
      'NSR-10 C.10.3',
    );
    return { Pu: cg.Pu, Mux, Muy, phiMnx: cap * Math.cos(ang), phiMny: cap * Math.sin(ang), razon };
  });

  // Cantidades (concreto, longitudinal y estribos en la altura dada)
  const gancho = 6 * dbE;
  const perim = 2 * (e.b - 2 * e.recubrimiento) + 2 * (e.h - 2 * e.recubrimiento) + 2 * Math.max(gancho, 75);
  const nEst = Math.ceil(e.altura / e.sEstribo) + 1;
  const cant = cantidades(
    [
      {
        numero: e.barra,
        descripcion: `Longitudinal (${barras.length} barras)`,
        cantidad: barras.length,
        longitud: e.altura,
      },
      { numero: e.estribo, descripcion: `Estribos c/${e.sEstribo} mm`, cantidad: nEst, longitud: perim },
    ],
    Ag * e.altura,
    2 * (e.b + e.h) * e.altura,
  );
  t.nota(
    'Las cantidades cubren la altura indicada, sin traslapos ni anclajes. Los estribos se verifican en el módulo de columnas (C.7.10.5).',
  );

  return t.resultado({
    barras,
    Ast,
    rho,
    Po,
    phiPnMax,
    meridianos,
    contornos,
    verificaciones,
    cantidades: cant,
  });
}
