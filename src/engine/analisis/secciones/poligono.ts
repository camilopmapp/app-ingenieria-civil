/**
 * Módulo 2.12 — Propiedades geométricas de cualquier sección formada por polígonos (sólidos o huecos) y círculos.
 * Fórmulas de Green (fórmula del lazo) para A, primeros momentos e inercias de un polígono simple; teorema de
 * Steiner; ejes principales; módulos elásticos y plásticos.
 * Referencias: Hibbeler, "Estática", cap. 10; Beer y Johnston, "Estática", cap. 9; Pilkey, "Formulas for Stress,
 * Strain and Structural Matrices", sec. 2 (fórmulas de polígonos). Unidades: mm.
 */
import { Traza, n, type Resultado } from '../../traza';
import { ErrorEntrada, Validador } from '../../validacion';

export type Signo = 'solido' | 'hueco';
export interface Contorno {
  tipo: Signo;
  vertices: [number, number][];
}
export interface Circulo {
  tipo: Signo;
  xc: number;
  yc: number;
  r: number;
}
export interface EntradaSeccion {
  contornos: Contorno[];
  circulos: Circulo[];
}

interface Integrales {
  A: number;
  Qx: number; // ∫y dA
  Qy: number; // ∫x dA
  Ixx: number; // ∫y² dA (respecto al origen)
  Iyy: number; // ∫x² dA
  Ixy: number; // ∫xy dA
}

const cero = (): Integrales => ({ A: 0, Qx: 0, Qy: 0, Ixx: 0, Iyy: 0, Ixy: 0 });
const sumar = (a: Integrales, b: Integrales, s = 1): Integrales => ({
  A: a.A + s * b.A,
  Qx: a.Qx + s * b.Qx,
  Qy: a.Qy + s * b.Qy,
  Ixx: a.Ixx + s * b.Ixx,
  Iyy: a.Iyy + s * b.Iyy,
  Ixy: a.Ixy + s * b.Ixy,
});

/** Integrales de un polígono con signo según la orientación (antihorario positivo). */
export function integralesPoligono(v: [number, number][]): Integrales {
  const r = cero();
  for (let i = 0; i < v.length; i++) {
    const [x0, y0] = v[i];
    const [x1, y1] = v[(i + 1) % v.length];
    const c = x0 * y1 - x1 * y0;
    r.A += c / 2;
    r.Qx += ((y0 + y1) * c) / 6;
    r.Qy += ((x0 + x1) * c) / 6;
    r.Ixx += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12;
    r.Iyy += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12;
    r.Ixy += ((x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c) / 24;
  }
  return r;
}

function integralesCirculo(c: Circulo): Integrales {
  const A = Math.PI * c.r ** 2;
  const I0 = (Math.PI * c.r ** 4) / 4;
  return {
    A,
    Qx: A * c.yc,
    Qy: A * c.xc,
    Ixx: I0 + A * c.yc ** 2,
    Iyy: I0 + A * c.xc ** 2,
    Ixy: A * c.xc * c.yc,
  };
}

/** Polígono que aproxima un círculo (para el recorte en el cálculo plástico). */
function circuloComoPoligono(c: Circulo, nLados = 2048): [number, number][] {
  // Polígono de igual área que el círculo (radio corregido) para reducir el error de la aproximación.
  const rEq = c.r * Math.sqrt((2 * Math.PI) / (nLados * Math.sin((2 * Math.PI) / nLados)));
  return Array.from({ length: nLados }, (_, k) => {
    const t = (2 * Math.PI * k) / nLados;
    return [c.xc + rEq * Math.cos(t), c.yc + rEq * Math.sin(t)] as [number, number];
  });
}

/** Recorta un polígono con el semiplano u·n ≥ d (Sutherland–Hodgman; válido para polígonos cóncavos). */
function recortar(v: [number, number][], nx: number, ny: number, d: number): [number, number][] {
  const out: [number, number][] = [];
  const f = (p: [number, number]) => p[0] * nx + p[1] * ny - d;
  for (let i = 0; i < v.length; i++) {
    const p = v[i];
    const q = v[(i + 1) % v.length];
    const fp = f(p);
    const fq = f(q);
    if (fp >= 0) out.push(p);
    if (fp * fq < 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}

/** Comprueba si dos segmentos no adyacentes se cortan (polígono no simple). */
function seCortan(a: [number, number], b: [number, number], c: [number, number], d: [number, number]) {
  const o = (p: [number, number], q: [number, number], r: [number, number]) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

export interface ValoresSeccion {
  A: number;
  xc: number;
  yc: number;
  /** Inercias centroidales. */
  Ix: number;
  Iy: number;
  Ixy: number;
  /** Respecto al origen de coordenadas. */
  IxO: number;
  IyO: number;
  I1: number;
  I2: number;
  /** Ángulo del eje principal mayor respecto al eje x (rad, antihorario). */
  theta: number;
  J: number;
  rx: number;
  ry: number;
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  SxSup: number;
  SxInf: number;
  SyIzq: number;
  SyDer: number;
  Zx: number;
  Zy: number;
  /** Ubicación de los ejes neutros plásticos. */
  yp: number;
  xp: number;
  /** Polígonos orientados (sólidos antihorarios, huecos horarios) para dibujo y recorte. */
  piezas: { tipo: Signo; v: [number, number][] }[];
}

type P2 = [number, number];

/** Posición de un punto respecto a un polígono simple: 1 dentro, 0 sobre el borde (tolerancia tol), −1 fuera. */
function posicion(p: P2, v: P2[], tol: number): number {
  let dentro = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [xi, yi] = v[i];
    const [xj, yj] = v[j];
    const dx = xj - xi;
    const dy = yj - yi;
    const L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.min(1, Math.max(0, ((p[0] - xi) * dx + (p[1] - yi) * dy) / L2)) : 0;
    if (Math.hypot(p[0] - xi - t * dx, p[1] - yi - t * dy) <= tol) return 0;
    if (yi > p[1] !== yj > p[1] && p[0] < xi + ((p[1] - yi) * dx) / dy) dentro = !dentro;
  }
  return dentro ? 1 : -1;
}

/** Un punto estrictamente interior de un polígono simple (centroide o un punto junto al punto medio de un lado). */
function puntoInterior(v: P2[], tol: number): P2 | null {
  const I = integralesPoligono(v);
  const c: P2 = [I.Qy / I.A, I.Qx / I.A];
  if (posicion(c, v, tol) === 1) return c;
  for (let i = 0; i < v.length; i++) {
    const a = v[i];
    const b = v[(i + 1) % v.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L === 0) continue;
    for (const s of [1, -1]) {
      const q: P2 = [
        (a[0] + b[0]) / 2 - (s * 10 * tol * (b[1] - a[1])) / L,
        (a[1] + b[1]) / 2 + (s * 10 * tol * (b[0] - a[0])) / L,
      ];
      if (posicion(q, v, tol) === 1) return q;
    }
  }
  return null;
}

/** ¿Se superponen dos polígonos simples (con área común, no solo un borde compartido)? */
function seSuperponen(a: P2[], b: P2[], tol: number): boolean {
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++)
      if (seCortan(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
  if (a.some((p) => posicion(p, b, tol) === 1) || b.some((p) => posicion(p, a, tol) === 1)) return true;
  const pa = puntoInterior(a, tol);
  const pb = puntoInterior(b, tol);
  return (pa !== null && posicion(pa, b, tol) === 1) || (pb !== null && posicion(pb, a, tol) === 1);
}

function validar(e: EntradaSeccion) {
  const v = new Validador();
  v.condicion(e.contornos.length + e.circulos.length > 0, 'Defina al menos un contorno o un círculo.');
  e.contornos.forEach((c, k) => {
    v.condicion(c.vertices.length >= 3, `Contorno ${k + 1}: se necesitan al menos 3 vértices.`);
    v.condicion(
      c.vertices.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)),
      `Contorno ${k + 1}: hay coordenadas no numéricas.`,
    );
    if (c.vertices.length >= 3) {
      v.condicion(
        Math.abs(integralesPoligono(c.vertices).A) > 1e-9,
        `Contorno ${k + 1}: el área es nula (vértices alineados o repetidos).`,
      );
      const m = c.vertices.length;
      let cruza = false;
      for (let i = 0; i < m && !cruza; i++)
        for (let j = i + 2; j < m && !cruza; j++) {
          if (i === 0 && j === m - 1) continue;
          cruza = seCortan(c.vertices[i], c.vertices[(i + 1) % m], c.vertices[j], c.vertices[(j + 1) % m]);
        }
      v.condicion(
        !cruza,
        `Contorno ${k + 1}: los lados se cruzan; ordene los vértices alrededor del contorno.`,
      );
    }
  });
  e.circulos.forEach((c, k) => v.rango(c.r, `Radio del círculo ${k + 1}`, 1e-6, 1e7, 'mm'));
  v.lanzar();
  // Relaciones entre figuras: los sólidos no se superponen, los huecos tampoco, y cada hueco queda dentro de los sólidos.
  const figuras = [
    ...e.contornos.map((c, k) => ({
      tipo: c.tipo,
      v: c.vertices as P2[],
      nombre: `contorno ${k + 1}`,
      circ: false,
    })),
    // Círculos: polígono inscrito de 96 lados (vértices sobre la circunferencia, nunca por fuera)
    ...e.circulos.map((c, k) => ({
      tipo: c.tipo,
      v: Array.from({ length: 96 }, (_, q): P2 => [
        c.xc + c.r * Math.cos((Math.PI * q) / 48),
        c.yc + c.r * Math.sin((Math.PI * q) / 48),
      ]),
      nombre: `círculo ${k + 1}`,
      circ: true,
    })),
  ];
  const todos = figuras.flatMap((f) => f.v);
  const diag = Math.hypot(
    Math.max(...todos.map((p) => p[0])) - Math.min(...todos.map((p) => p[0])),
    Math.max(...todos.map((p) => p[1])) - Math.min(...todos.map((p) => p[1])),
  );
  const tol = 1e-7 * diag;
  // El polígono inscrito de 96 lados se queda corto del radio en 0.054 %: con círculos la tolerancia es mayor.
  const tolDe = (f: { circ: boolean }) => (f.circ ? 6e-4 * diag : tol);
  for (let i = 0; i < figuras.length; i++)
    for (let j = i + 1; j < figuras.length; j++) {
      const [a, b] = [figuras[i], figuras[j]];
      if (a.tipo !== b.tipo) continue;
      v.condicion(
        !seSuperponen(a.v, b.v, Math.max(tolDe(a), tolDe(b))),
        `El ${a.nombre} y el ${b.nombre} (${a.tipo === 'solido' ? 'sólidos' : 'huecos'}) se superponen; el área común se contaría dos veces.`,
      );
    }
  const solidos = figuras.filter((f) => f.tipo === 'solido');
  const enSolidos = (p: P2, t: number) => solidos.some((s) => posicion(p, s.v, Math.max(t, tolDe(s))) >= 0);
  figuras
    .filter((f) => f.tipo === 'hueco')
    .forEach((h) => {
      const pts: P2[] = [
        ...h.v,
        ...h.v.map((p, i): P2 => [
          (p[0] + h.v[(i + 1) % h.v.length][0]) / 2,
          (p[1] + h.v[(i + 1) % h.v.length][1]) / 2,
        ]),
      ];
      const pi = puntoInterior(h.v, tol);
      if (pi) pts.push(pi);
      v.condicion(
        pts.every((p) => enSolidos(p, tolDe(h))),
        `El ${h.nombre} (hueco) queda total o parcialmente fuera de los sólidos.`,
      );
    });
  v.lanzar();
}

export function calcularSeccion(e: EntradaSeccion): Resultado<ValoresSeccion> {
  validar(e);
  const t = new Traza();
  let tot = cero();
  const piezas: { tipo: Signo; v: [number, number][] }[] = [];
  t.seccion('Integrales de cada figura respecto al origen', 'Fórmula del lazo (teorema de Green)');
  t.paso({
    descripcion: 'Para un polígono de vértices (xᵢ, yᵢ), con cᵢ = xᵢyᵢ₊₁ − xᵢ₊₁yᵢ:',
    formula:
      'A = \\tfrac12\\sum c_i,\\quad Q_x = \\tfrac16\\sum (y_i+y_{i+1})c_i,\\quad I_{x0} = \\tfrac1{12}\\sum (y_i^2+y_iy_{i+1}+y_{i+1}^2)c_i,\\quad I_{xy0} = \\tfrac1{24}\\sum (x_iy_{i+1}+2x_iy_i+2x_{i+1}y_{i+1}+x_{i+1}y_i)c_i',
  });
  e.contornos.forEach((c, k) => {
    let I = integralesPoligono(c.vertices);
    let v = c.vertices.slice();
    if (I.A < 0) {
      I = sumar(cero(), I, -1);
      v = v.reverse();
    }
    const s = c.tipo === 'solido' ? 1 : -1;
    tot = sumar(tot, I, s);
    piezas.push({ tipo: c.tipo, v: s > 0 ? v : v.slice().reverse() });
    t.paso({
      descripcion: `Contorno ${k + 1} (${c.tipo === 'solido' ? 'sólido' : 'hueco'}, ${c.vertices.length} vértices)`,
      formula: `A = ${n(s * I.A)},\\ Q_x = ${n(s * I.Qx)},\\ Q_y = ${n(s * I.Qy)}`,
    });
  });
  e.circulos.forEach((c, k) => {
    const I = integralesCirculo(c);
    const s = c.tipo === 'solido' ? 1 : -1;
    tot = sumar(tot, I, s);
    const v = circuloComoPoligono(c);
    piezas.push({ tipo: c.tipo, v: s > 0 ? v : v.slice().reverse() });
    t.paso({
      descripcion: `Círculo ${k + 1} (${c.tipo === 'solido' ? 'sólido' : 'hueco'}, r = ${n(c.r)})`,
      formula: `A = \\pi r^2 = ${n(s * I.A)},\\ I_0 = \\pi r^4/4`,
    });
  });
  if (tot.A <= 1e-9)
    throw new ErrorEntrada([
      'El área neta es nula o negativa: revise los huecos (deben quedar dentro de los sólidos).',
    ]);

  const A = tot.A;
  t.seccion('Área y centroide');
  t.valor('Área neta', A, 'mm²', 'A = \\sum A_i');
  const xc = t.valor('Centroide x̄', tot.Qy / A, 'mm', '\\bar x = Q_y/A', `${n(tot.Qy)}/${n(A)}`);
  const yc = t.valor('Centroide ȳ', tot.Qx / A, 'mm', '\\bar y = Q_x/A', `${n(tot.Qx)}/${n(A)}`);

  t.seccion('Momentos de inercia', 'Teorema de los ejes paralelos (Steiner)');
  t.valor('Ix respecto al origen', tot.Ixx, 'mm⁴');
  t.valor('Iy respecto al origen', tot.Iyy, 'mm⁴');
  const Ix = t.valor('Ix centroidal', tot.Ixx - A * yc ** 2, 'mm⁴', 'I_x = I_{x0} - A\\bar y^2');
  const Iy = t.valor('Iy centroidal', tot.Iyy - A * xc ** 2, 'mm⁴', 'I_y = I_{y0} - A\\bar x^2');
  // Residuos de redondeo de la resta de Steiner: se anulan por debajo de 1e-12 (Ix + Iy)
  const IxyBruto = tot.Ixy - A * xc * yc;
  const Ixy = t.valor(
    'Ixy centroidal',
    Math.abs(IxyBruto) < 1e-12 * (Ix + Iy) ? 0 : IxyBruto,
    'mm⁴',
    'I_{xy} = I_{xy0} - A\\bar x\\bar y',
  );

  t.seccion('Ejes principales');
  const prom = (Ix + Iy) / 2;
  const R = Math.hypot((Ix - Iy) / 2, Ixy);
  const I1 = t.valor(
    'Inercia principal mayor',
    prom + R,
    'mm⁴',
    'I_{1,2} = \\frac{I_x+I_y}{2} \\pm \\sqrt{\\left(\\frac{I_x-I_y}{2}\\right)^2 + I_{xy}^2}',
  );
  const I2 = t.valor('Inercia principal menor', prom - R, 'mm⁴');
  // Ángulo del eje mayor: tan 2θ = −2Ixy/(Ix − Iy) (Hibbeler, Estática, ec. 10-11)
  const theta = R < 1e-12 * Math.max(1, prom) ? 0 : Math.atan2(-2 * Ixy, Ix - Iy) / 2 + 0;
  t.valor(
    'Ángulo del eje principal mayor respecto a x',
    (theta * 180) / Math.PI,
    '°',
    '\\tan 2\\theta_p = \\dfrac{-2I_{xy}}{I_x - I_y}',
  );
  const J = t.valor(
    'Momento polar centroidal (no es la constante de torsión)',
    Ix + Iy,
    'mm⁴',
    'J = I_x + I_y',
  );
  const rx = t.valor('Radio de giro rx', Math.sqrt(Ix / A), 'mm', 'r_x = \\sqrt{I_x/A}');
  const ry = t.valor('Radio de giro ry', Math.sqrt(Iy / A), 'mm', 'r_y = \\sqrt{I_y/A}');

  // Fibras extremas (de los sólidos)
  const todos = piezas.filter((p) => p.tipo === 'solido').flatMap((p) => p.v);
  const xmin = Math.min(...todos.map((p) => p[0]));
  const xmax = Math.max(...todos.map((p) => p[0]));
  const ymin = Math.min(...todos.map((p) => p[1]));
  const ymax = Math.max(...todos.map((p) => p[1]));
  t.seccion('Módulos elásticos de sección');
  const SxSup = t.valor('Sx fibra superior', Ix / (ymax - yc), 'mm³', 'S_x = I_x / c');
  const SxInf = t.valor('Sx fibra inferior', Ix / (yc - ymin), 'mm³');
  const SyIzq = t.valor('Sy fibra izquierda', Iy / (xc - xmin), 'mm³');
  const SyDer = t.valor('Sy fibra derecha', Iy / (xmax - xc), 'mm³');

  // Módulos plásticos: eje neutro plástico que divide el área en dos mitades iguales.
  const integralSobre = (nx: number, ny: number, d: number) =>
    piezas.reduce((s, p) => {
      const rec = recortar(p.v, nx, ny, d);
      return rec.length >= 3 ? sumar(s, integralesPoligono(rec)) : s;
    }, cero());
  const plastico = (eje: 'x' | 'y') => {
    const [nx, ny] = eje === 'x' ? [0, 1] : [1, 0];
    let lo = eje === 'x' ? ymin : xmin;
    let hi = eje === 'x' ? ymax : xmax;
    for (let k = 0; k < 100; k++) {
      const m = (lo + hi) / 2;
      if (integralSobre(nx, ny, m).A > A / 2) lo = m;
      else hi = m;
    }
    const d = (lo + hi) / 2;
    const arriba = integralSobre(nx, ny, d);
    // Z = ∫|u − d| dA = (Q_arriba − d·A_arriba) − (Q_abajo − d·A_abajo)
    const Qtot = eje === 'x' ? tot.Qx : tot.Qy;
    const Qa = eje === 'x' ? arriba.Qx : arriba.Qy;
    const Z = Qa - d * arriba.A - (Qtot - Qa - d * (A - arriba.A));
    return { d, Z };
  };
  t.seccion('Módulos plásticos', 'Eje neutro plástico: divide el área en dos partes iguales');
  const px = plastico('x');
  const py = plastico('y');
  t.valor('Eje neutro plástico horizontal y_p', px.d, 'mm');
  const Zx = t.valor('Módulo plástico Zx', px.Z, 'mm³', 'Z = \\int |y - y_p|\\,dA');
  t.valor('Eje neutro plástico vertical x_p', py.d, 'mm');
  const Zy = t.valor('Módulo plástico Zy', py.Z, 'mm³');
  if (e.circulos.length)
    t.nota(
      'Para los módulos plásticos, los círculos se aproximan por polígonos de 2048 lados de igual área.',
    );
  t.valor('Factor de forma Zx/Sx', Zx / Math.min(SxSup, SxInf), '');
  return t.resultado({
    A,
    xc,
    yc,
    Ix,
    Iy,
    Ixy,
    IxO: tot.Ixx,
    IyO: tot.Iyy,
    I1,
    I2,
    theta,
    J,
    rx,
    ry,
    xmin,
    xmax,
    ymin,
    ymax,
    SxSup,
    SxInf,
    SyIzq,
    SyDer,
    Zx,
    Zy,
    yp: px.d,
    xp: py.d,
    piezas,
  });
}
