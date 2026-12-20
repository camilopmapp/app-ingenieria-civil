/**
 * Geometría de secciones de canales y conductos. Cada sección se representa por su contorno como polilínea
 * (x, z) en metros, con z = 0 en el punto más bajo. Las secciones abiertas van de la orilla izquierda a la derecha;
 * las cerradas son un anillo. Las propiedades hidráulicas para un tirante y se obtienen recortando el contorno con
 * la superficie del agua, lo que sirve igual para formas regulares, conductos cerrados y cauces naturales.
 * Formas de Chow, "Hidráulica de canales abiertos", tabla 2-1 y cap. 2 (herradura estándar), y ovoide normal 3:2.
 */

export type Punto = [number, number];

export type TipoSeccion =
  | 'rectangular'
  | 'trapezoidal'
  | 'trapezoidal-asimetrica'
  | 'triangular'
  | 'triangular-asimetrica'
  | 'parabolica'
  | 'rectangular-redondeada'
  | 'triangular-redondeada'
  | 'u'
  | 'circular'
  | 'herradura'
  | 'ovoide'
  | 'cajon'
  | 'baul'
  | 'natural';

export interface ParamsSeccion {
  tipo: TipoSeccion;
  /** Ancho de fondo (rectangular, trapezoidal, cajón, baúl, rectangular redondeada) (m). */
  b: number;
  /** Taludes horizontales por unidad vertical (z:1). */
  z1: number;
  z2: number;
  /** Diámetro (circular, herradura), altura del ovoide o ancho de la U (m). */
  D: number;
  /** Radio de redondeo (rectangular y triangular redondeadas) (m). */
  r: number;
  /** Altura total de las paredes o del conducto (m). */
  H: number;
  /** Ancho superficial de la parábola a la altura H (m). */
  T: number;
  /** Cauce natural: puntos (x, cota) levantados en campo, de orilla a orilla. */
  puntos: Punto[];
}

export const SECCIONES: { valor: TipoSeccion; texto: string; cerrada: boolean }[] = [
  { valor: 'rectangular', texto: 'Rectangular', cerrada: false },
  { valor: 'trapezoidal', texto: 'Trapezoidal', cerrada: false },
  { valor: 'trapezoidal-asimetrica', texto: 'Trapezoidal asimétrica', cerrada: false },
  { valor: 'triangular', texto: 'Triangular', cerrada: false },
  { valor: 'triangular-asimetrica', texto: 'Triangular asimétrica', cerrada: false },
  { valor: 'parabolica', texto: 'Parabólica', cerrada: false },
  { valor: 'rectangular-redondeada', texto: 'Rectangular con esquinas redondeadas', cerrada: false },
  { valor: 'triangular-redondeada', texto: 'Triangular de fondo redondeado', cerrada: false },
  { valor: 'u', texto: 'En U (fondo semicircular)', cerrada: false },
  { valor: 'circular', texto: 'Circular (tubería)', cerrada: true },
  { valor: 'herradura', texto: 'Herradura estándar', cerrada: true },
  { valor: 'ovoide', texto: 'Ovoide normal (3:2)', cerrada: true },
  { valor: 'cajon', texto: 'Cajón (box culvert)', cerrada: true },
  { valor: 'baul', texto: 'Baúl (bóveda semicircular)', cerrada: true },
  { valor: 'natural', texto: 'Cauce natural (puntos levantados)', cerrada: false },
];

export const esCerrada = (t: TipoSeccion) => SECCIONES.find((s) => s.valor === t)?.cerrada ?? false;

const N_ARCO = 96;

/** Arco de circunferencia de centro (cx, cz) y radio R entre los ángulos a0 y a1 (rad), extremos incluidos. */
function arco(cx: number, cz: number, R: number, a0: number, a1: number, n = N_ARCO): Punto[] {
  const k = Math.max(2, Math.ceil((n * Math.abs(a1 - a0)) / (2 * Math.PI)));
  const pts: Punto[] = [];
  for (let i = 0; i <= k; i++) {
    const a = a0 + ((a1 - a0) * i) / k;
    pts.push([cx + R * Math.cos(a), cz + R * Math.sin(a)]);
  }
  return pts;
}

/** Une tramos de puntos evitando duplicar los vértices de unión. */
function unir(...tramos: Punto[][]): Punto[] {
  const r: Punto[] = [];
  for (const t of tramos)
    for (const p of t) {
      const u = r[r.length - 1];
      if (!u || Math.hypot(u[0] - p[0], u[1] - p[1]) > 1e-12) r.push(p);
    }
  return r;
}

/**
 * Contorno de la sección. Abiertas: de la orilla izquierda (arriba) a la derecha. Cerradas: anillo cerrado
 * (primer punto = último) recorrido en sentido antihorario desde el fondo.
 */
export function contorno(s: ParamsSeccion): Punto[] {
  const { b, z1, z2, D, r, H, T } = s;
  const PI = Math.PI;
  switch (s.tipo) {
    case 'rectangular':
      return [
        [0, H],
        [0, 0],
        [b, 0],
        [b, H],
      ];
    case 'trapezoidal':
      return [
        [-z1 * H, H],
        [0, 0],
        [b, 0],
        [b + z1 * H, H],
      ];
    case 'trapezoidal-asimetrica':
      return [
        [-z1 * H, H],
        [0, 0],
        [b, 0],
        [b + z2 * H, H],
      ];
    case 'triangular':
      return [
        [-z1 * H, H],
        [0, 0],
        [z1 * H, H],
      ];
    case 'triangular-asimetrica':
      return [
        [-z1 * H, H],
        [0, 0],
        [z2 * H, H],
      ];
    case 'parabolica': {
      // z = H (2x/T)²  →  x = (T/2)√(z/H)
      const pts: Punto[] = [];
      for (let i = -N_ARCO; i <= N_ARCO; i++) {
        const x = (T / 2) * (i / N_ARCO);
        pts.push([x, H * ((2 * x) / T) ** 2]);
      }
      return pts;
    }
    case 'rectangular-redondeada':
      return unir([[0, H]], arco(r, r, r, PI, 1.5 * PI), arco(b - r, r, r, 1.5 * PI, 2 * PI), [[b, H]]);
    case 'triangular-redondeada': {
      // Lados con talud z tangentes a un arco de radio r en el fondo (Chow, tabla 2-1).
      const z = z1;
      const a = Math.atan(1 / z); // ángulo del lado con la horizontal
      const cz = r; // centro del arco sobre el fondo
      // La normal exterior del lado derecho forma −(π/2 − a) con la horizontal: punto de tangencia en 3π/2 + a.
      const izq = 1.5 * PI - a;
      const der = 1.5 * PI + a;
      const arc = arco(0, cz, r, izq, der);
      const [xi, zi] = arc[0];
      const [xd, zd] = arc[arc.length - 1];
      return unir([[xi - z * (H - zi), H]], arc, [[xd + z * (H - zd), H]]);
    }
    case 'u': {
      const R = D / 2;
      return unir([[-R, H]], arco(0, R, R, PI, 2 * PI), [[R, H]]);
    }
    case 'circular': {
      const R = D / 2;
      return arco(0, R, R, -PI / 2, 1.5 * PI, 360);
    }
    case 'herradura': {
      // Herradura estándar de altura y ancho D: bóveda semicircular de radio D/2, paredes de radio D con centro en
      // el arranque opuesto y solera de radio D; las paredes cortan la solera en x = ±(√7 − 1)D/4, z = D/2 − x.
      const xs = ((Math.sqrt(7) - 1) * D) / 4;
      const zs = D / 2 - xs;
      const aSolera = Math.atan2(zs - D, xs); // desde el centro (0, D)
      const aPared = Math.atan2(zs - D / 2, xs + D / 2); // pared derecha, centro (−D/2, D/2)
      return unir(
        arco(0, D, D, -PI / 2, aSolera, 720),
        arco(-D / 2, D / 2, D, aPared, 0, 720),
        arco(0, D / 2, D / 2, 0, PI, 360),
        arco(D / 2, D / 2, D, PI, PI - aPared, 720),
        arco(0, D, D, PI - aSolera, 1.5 * PI, 720),
      );
    }
    case 'ovoide': {
      // Ovoide normal de altura D = 3R: bóveda de radio R (centro a 2R), paredes de radio 3R tangentes a la
      // bóveda en el arranque y a la solera de radio R/2 (centro a R/2) en (±0,4R; 0,2R).
      const R = D / 3;
      const aSol = Math.atan2(0.2 * R - R / 2, 0.4 * R);
      const aPar = Math.atan2(0.2 * R - 2 * R, 0.4 * R + 2 * R);
      return unir(
        arco(0, R / 2, R / 2, -PI / 2, aSol, 360),
        arco(-2 * R, 2 * R, 3 * R, aPar, 0, 1440),
        arco(0, 2 * R, R, 0, PI, 360),
        arco(2 * R, 2 * R, 3 * R, PI, PI - aPar, 1440),
        arco(0, R / 2, R / 2, PI - aSol, 1.5 * PI, 360),
      );
    }
    case 'cajon':
      return [
        [b / 2, 0],
        [b, 0],
        [b, H],
        [0, H],
        [0, 0],
        [b / 2, 0],
      ];
    case 'baul': {
      // Paredes verticales de altura H − b/2 y bóveda semicircular de diámetro b; altura total H.
      const hp = H - b / 2;
      return unir(
        [
          [b / 2, 0],
          [b, 0],
          [b, hp],
        ],
        arco(b / 2, hp, b / 2, 0, PI, 360),
        [
          [0, hp],
          [0, 0],
          [b / 2, 0],
        ],
      );
    }
    case 'natural': {
      const zmin = Math.min(...s.puntos.map((p) => p[1]));
      return s.puntos.map(([x, z]) => [x, z - zmin] as Punto);
    }
  }
}

/** Altura útil de la sección (borde más bajo en abiertas, techo en cerradas) (m). */
export function alturaMaxima(s: ParamsSeccion, c = contorno(s)): number {
  if (esCerrada(s.tipo)) return Math.max(...c.map((p) => p[1]));
  return Math.min(c[0][1], c[c.length - 1][1]);
}

export interface PropiedadesHidraulicas {
  y: number;
  A: number;
  P: number;
  T: number;
  R: number;
  /** Profundidad hidráulica A/T (m). */
  Dh: number;
}

/** Área bajo la cota y del polígono cerrado (Sutherland-Hodgman con un semiplano y fórmula del área). */
function areaBajo(poli: Punto[], y: number): number {
  const out: Punto[] = [];
  const n = poli.length;
  for (let i = 0; i < n; i++) {
    const p = poli[i];
    const q = poli[(i + 1) % n];
    const pin = p[1] <= y;
    const qin = q[1] <= y;
    if (pin) out.push(p);
    if (pin !== qin) {
      const t = (y - p[1]) / (q[1] - p[1]);
      out.push([p[0] + t * (q[0] - p[0]), y]);
    }
  }
  let A = 0;
  for (let i = 0; i < out.length; i++) {
    const p = out[i];
    const q = out[(i + 1) % out.length];
    A += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(A) / 2;
}

/** Longitud del contorno por debajo de la cota y. */
function perimetroBajo(c: Punto[], y: number): number {
  let P = 0;
  for (let i = 0; i + 1 < c.length; i++) {
    const p = c[i];
    const q = c[i + 1];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const lo = Math.min(p[1], q[1]);
    const hi = Math.max(p[1], q[1]);
    if (hi <= y) P += L;
    else if (lo < y) P += (L * (y - lo)) / (hi - lo);
  }
  return P;
}

/** Ancho de la superficie libre: suma de los tramos del nivel y dentro de la sección. */
function anchoSuperficial(poli: Punto[], y: number): number {
  const xs: number[] = [];
  const n = poli.length;
  for (let i = 0; i < n; i++) {
    const p = poli[i];
    const q = poli[(i + 1) % n];
    if ((p[1] < y && q[1] >= y) || (q[1] < y && p[1] >= y)) {
      const t = (y - p[1]) / (q[1] - p[1]);
      xs.push(p[0] + t * (q[0] - p[0]));
    }
  }
  xs.sort((a, b) => a - b);
  let T = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) T += xs[i + 1] - xs[i];
  return T;
}

export function propiedades(c: Punto[], cerrada: boolean, y: number): PropiedadesHidraulicas {
  // Polígono para el área: el anillo de las cerradas; en las abiertas, la polilínea cerrada por la cota de orillas.
  const poli = cerrada ? c.slice(0, -1) : c;
  const A = areaBajo(poli, y);
  const P = perimetroBajo(c, y);
  const T = anchoSuperficial(poli, y);
  return { y, A, P, T, R: P > 0 ? A / P : 0, Dh: T > 0 ? A / T : Infinity };
}
