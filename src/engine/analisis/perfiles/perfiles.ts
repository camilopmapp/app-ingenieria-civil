/**
 * Módulo 2.13 — Catálogo de perfiles de acero laminados y tubulares (W, HP, S, M, C, MC, L, WT, HSS, tubería).
 * Datos: AISC Shapes Database v15.0, versión SI (archivo versionado en src/engine/datos/perfiles). No son valores
 * normativos de la NSR-10: son dimensiones y propiedades de producto. Los perfiles europeos (IPE, HEA, HEB) y los
 * tubulares de fabricación nacional no están incluidos (ver PENDIENTES.md).
 * Como control de consistencia, cada perfil se reconstruye con su geometría nominal sin filetes y se calculan
 * A e Ix con el motor de secciones poligonales (módulo 2.12); la diferencia se informa.
 * Unidades internas: mm, mm², mm³, mm⁴, mm⁶; peso en kg/m.
 */
import datos from '../../datos/perfiles/aisc-v15-si.json';
import { Traza, n, type Resultado } from '../../traza';
import { ErrorEntrada } from '../../validacion';
import { calcularSeccion, type EntradaSeccion } from '../secciones/poligono';

export type TipoPerfil = 'W' | 'HP' | 'S' | 'M' | 'C' | 'MC' | 'L' | 'WT' | 'HSS' | 'PIPE';

export interface Perfil {
  nombre: string;
  tipo: TipoPerfil;
  W?: number;
  A?: number;
  d?: number;
  bf?: number;
  tw?: number;
  tf?: number;
  kdes?: number;
  Ht?: number;
  B?: number;
  OD?: number;
  tdes?: number;
  t?: number;
  b?: number;
  x?: number;
  y?: number;
  Ix?: number;
  Zx?: number;
  Sx?: number;
  rx?: number;
  Iy?: number;
  Zy?: number;
  Sy?: number;
  ry?: number;
  Iz?: number;
  rz?: number;
  J?: number;
  Cw?: number;
  tanA?: number;
}

export const FUENTE_PERFILES: string = datos.fuente;

export const TIPOS_PERFIL: { tipo: TipoPerfil; texto: string }[] = [
  { tipo: 'W', texto: 'W (aletas anchas)' },
  { tipo: 'HP', texto: 'HP (pilotes)' },
  { tipo: 'S', texto: 'S (I estándar)' },
  { tipo: 'M', texto: 'M (misceláneos)' },
  { tipo: 'C', texto: 'C (canal)' },
  { tipo: 'MC', texto: 'MC (canal misceláneo)' },
  { tipo: 'L', texto: 'L (ángulo)' },
  { tipo: 'WT', texto: 'WT (T cortada de W)' },
  { tipo: 'HSS', texto: 'HSS (tubular rectangular, cuadrado o circular)' },
  { tipo: 'PIPE', texto: 'Tubería (Pipe)' },
];

let cache: Perfil[] | null = null;
/** Lista completa de perfiles del catálogo. */
export function perfiles(): Perfil[] {
  if (cache) return cache;
  const cols = datos.columnas;
  cache = (datos.filas as (string | number | null)[][]).map((f) => {
    const p: Record<string, unknown> = {};
    cols.forEach((c, k) => {
      if (f[k] !== null) p[c] = f[k];
    });
    return p as unknown as Perfil;
  });
  return cache;
}

export function buscarPerfil(nombre: string): Perfil | undefined {
  const k = nombre.trim().toUpperCase();
  return perfiles().find((p) => p.nombre.toUpperCase() === k);
}

/** HSS circular (tiene OD) o rectangular. */
export const esCircular = (p: Perfil): boolean =>
  p.tipo === 'PIPE' || (p.tipo === 'HSS' && p.OD !== undefined);

/** Geometría nominal sin filetes ni esquinas redondeadas (para dibujo y control de consistencia). */
export function geometriaNominal(p: Perfil): EntradaSeccion | null {
  const r = (x0: number, y0: number, b: number, h: number): [number, number][] => [
    [x0, y0],
    [x0 + b, y0],
    [x0 + b, y0 + h],
    [x0, y0 + h],
  ];
  const { d, bf, tw, tf } = p;
  switch (p.tipo) {
    case 'W':
    case 'HP':
    case 'S':
    case 'M': {
      if (!d || !bf || !tw || !tf) return null;
      const xw = (bf - tw) / 2;
      return {
        contornos: [
          {
            tipo: 'solido',
            vertices: [
              [0, 0],
              [bf, 0],
              [bf, tf],
              [xw + tw, tf],
              [xw + tw, d - tf],
              [bf, d - tf],
              [bf, d],
              [0, d],
              [0, d - tf],
              [xw, d - tf],
              [xw, tf],
              [0, tf],
            ],
          },
        ],
        circulos: [],
      };
    }
    case 'C':
    case 'MC': {
      if (!d || !bf || !tw || !tf) return null;
      return {
        contornos: [
          {
            tipo: 'solido',
            vertices: [
              [0, 0],
              [bf, 0],
              [bf, tf],
              [tw, tf],
              [tw, d - tf],
              [bf, d - tf],
              [bf, d],
              [0, d],
            ],
          },
        ],
        circulos: [],
      };
    }
    case 'WT': {
      if (!d || !bf || !tw || !tf) return null;
      const xw = (bf - tw) / 2;
      return {
        contornos: [
          {
            tipo: 'solido',
            vertices: [
              [xw, 0],
              [xw + tw, 0],
              [xw + tw, d - tf],
              [bf, d - tf],
              [bf, d],
              [0, d],
              [0, d - tf],
              [xw, d - tf],
            ],
          },
        ],
        circulos: [],
      };
    }
    case 'L': {
      const t = p.t;
      if (!d || !p.b || !t) return null;
      // En la base de datos, el ala vertical (eje x horizontal, centroide ȳ) mide b y la horizontal mide d
      return {
        contornos: [
          {
            tipo: 'solido',
            vertices: [
              [0, 0],
              [d, 0],
              [d, t],
              [t, t],
              [t, p.b],
              [0, p.b],
            ],
          },
        ],
        circulos: [],
      };
    }
    case 'HSS':
    case 'PIPE': {
      const t = p.tdes;
      if (!t) return null;
      if (esCircular(p)) {
        if (!p.OD) return null;
        return {
          contornos: [],
          circulos: [
            { tipo: 'solido', xc: 0, yc: 0, r: p.OD / 2 },
            { tipo: 'hueco', xc: 0, yc: 0, r: p.OD / 2 - t },
          ],
        };
      }
      if (!p.Ht || !p.B) return null;
      return {
        contornos: [
          { tipo: 'solido', vertices: r(0, 0, p.B, p.Ht) },
          { tipo: 'hueco', vertices: r(t, t, p.B - 2 * t, p.Ht - 2 * t) },
        ],
        circulos: [],
      };
    }
  }
}

export interface ValoresPerfil {
  perfil: Perfil;
  /** A e Ix de la geometría nominal sin filetes y su diferencia relativa con el catálogo. */
  control: { A: number; Ix: number; difA: number; difIx: number } | null;
}

const ETIQUETAS: [keyof Perfil, string, string][] = [
  ['W', 'Masa por metro', 'kg/m'],
  ['A', 'Área', 'mm²'],
  ['d', 'Altura d', 'mm'],
  ['Ht', 'Altura total H', 'mm'],
  ['B', 'Ancho total B', 'mm'],
  ['OD', 'Diámetro exterior', 'mm'],
  ['bf', 'Ancho de aleta bf', 'mm'],
  ['b', 'Ancho del ala b', 'mm'],
  ['tw', 'Espesor del alma tw', 'mm'],
  ['tf', 'Espesor de aleta tf', 'mm'],
  ['t', 'Espesor t', 'mm'],
  ['tdes', 'Espesor de diseño tdes', 'mm'],
  ['kdes', 'Distancia k de diseño', 'mm'],
  ['x', 'Centroide x̄', 'mm'],
  ['y', 'Centroide ȳ', 'mm'],
  ['Ix', 'Ix', 'mm⁴'],
  ['Sx', 'Sx', 'mm³'],
  ['Zx', 'Zx', 'mm³'],
  ['rx', 'rx', 'mm'],
  ['Iy', 'Iy', 'mm⁴'],
  ['Sy', 'Sy', 'mm³'],
  ['Zy', 'Zy', 'mm³'],
  ['ry', 'ry', 'mm'],
  ['Iz', 'Iz (eje principal menor)', 'mm⁴'],
  ['rz', 'rz', 'mm'],
  ['tanA', 'tan α (ejes principales del ángulo)', ''],
  ['J', 'Constante de torsión J', 'mm⁴'],
  ['Cw', 'Constante de alabeo Cw', 'mm⁶'],
];

export function calcularPerfil(nombre: string): Resultado<ValoresPerfil> {
  const p = buscarPerfil(nombre);
  if (!p) throw new ErrorEntrada([`No se encontró el perfil «${nombre}» en el catálogo.`]);
  const t = new Traza();
  t.seccion(`Perfil ${p.nombre}`, 'AISC Shapes Database v15.0 (SI)');
  for (const [k, texto, u] of ETIQUETAS) {
    const v = p[k];
    if (typeof v === 'number') t.valor(texto, v, u);
  }
  let control: ValoresPerfil['control'] = null;
  const g = geometriaNominal(p);
  if (g && p.A && p.Ix) {
    const s = calcularSeccion(g).valores;
    control = { A: s.A, Ix: s.Ix, difA: (p.A - s.A) / p.A, difIx: (p.Ix - s.Ix) / p.Ix };
    t.seccion('Control con la geometría nominal sin filetes (módulo de secciones)');
    t.valor('A de la geometría nominal', s.A, 'mm²');
    t.valor('Ix de la geometría nominal', s.Ix, 'mm⁴');
    t.nota(
      `Diferencias con el catálogo: A ${n(control.difA * 100, 2)} %, Ix ${n(control.difIx * 100, 2)} %. ` +
        'Se deben a los filetes, a las esquinas redondeadas de los tubulares y a la pendiente de las aletas de S y C.',
    );
  }
  return t.resultado({ perfil: p, control });
}
