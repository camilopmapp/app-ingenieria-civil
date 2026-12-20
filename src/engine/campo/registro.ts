/**
 * Registro de mediciones de campo. Modelo puro (sin DOM): una medición guarda el módulo usado,
 * los datos de entrada y los resultados ya formateados como texto, la posición GPS, la nota y
 * las fotos (como data URL comprimidas). La exportación produce CSV para Excel en español
 * (separador «;», coma decimal y BOM UTF-8) y JSON completo con fotos.
 */
import { nuevoId } from '../proyectos';
import type { Verificacion } from '../traza';
import { Validador } from '../validacion';

export const VERSION_REGISTRO = 1;

export interface Posicion {
  /** Grados decimales WGS84. */
  lat: number;
  lon: number;
  /** Precisión horizontal reportada por el dispositivo, en metros. */
  precision?: number;
  /** Altitud elipsoidal reportada por el dispositivo, en metros (si existe). */
  altitud?: number;
}

export interface VerificacionTexto {
  descripcion: string;
  valor: string;
  cumple: boolean;
  numeral?: string;
}

export interface Medicion {
  id: string;
  /** ISO 8601. */
  fecha: string;
  moduloId: string;
  moduloTitulo: string;
  titulo: string;
  proyectoId?: string;
  proyectoNombre?: string;
  posicion?: Posicion;
  nota: string;
  /** Fotos como data URL (image/jpeg). */
  fotos: string[];
  /** Entradas crudas del módulo (para volver a abrir el cálculo). */
  entradas: unknown;
  datos: [string, string][];
  resultados: [string, string][];
  verificaciones: VerificacionTexto[];
  /** true si todas las verificaciones cumplen; null si el cálculo no tiene verificaciones. */
  cumple: boolean | null;
}

const SIMBOLO = { '<=': '≤', '>=': '≥', '<': '<', '>': '>', '=': '=' } as const;

/** Convierte las verificaciones del motor a texto (con el formateador de la interfaz). */
export function verificacionesATexto(vs: Verificacion[], fmt: (x: number) => string): VerificacionTexto[] {
  return vs.map((v) => ({
    descripcion: v.descripcion,
    valor: `${fmt(v.valor)} ${SIMBOLO[v.comparacion]} ${fmt(v.limite)}${v.unidad ? ` ${v.unidad}` : ''}`,
    cumple: v.cumple,
    numeral: v.numeral,
  }));
}

export interface DatosMedicion {
  moduloId: string;
  moduloTitulo: string;
  titulo?: string;
  proyectoId?: string;
  proyectoNombre?: string;
  posicion?: Posicion;
  nota?: string;
  fotos?: string[];
  entradas: unknown;
  datos: [string, string][];
  resultados?: [string, string][];
  verificaciones?: VerificacionTexto[];
  fecha?: Date;
}

export function validarPosicion(p: Posicion): void {
  const v = new Validador();
  v.rango(p.lat, 'Latitud', -90, 90, '°');
  v.rango(p.lon, 'Longitud', -180, 180, '°');
  if (p.precision !== undefined) v.rango(p.precision, 'Precisión GPS', 0, 100000, 'm');
  v.lanzar();
}

export function crearMedicion(d: DatosMedicion): Medicion {
  if (d.posicion) validarPosicion(d.posicion);
  const vs = d.verificaciones ?? [];
  return {
    id: nuevoId(),
    fecha: (d.fecha ?? new Date()).toISOString(),
    moduloId: d.moduloId,
    moduloTitulo: d.moduloTitulo,
    titulo: d.titulo?.trim() || d.moduloTitulo,
    proyectoId: d.proyectoId,
    proyectoNombre: d.proyectoNombre,
    posicion: d.posicion,
    nota: d.nota ?? '',
    fotos: d.fotos ?? [],
    entradas: d.entradas,
    datos: d.datos,
    resultados: d.resultados ?? [],
    verificaciones: vs,
    cumple: vs.length ? vs.every((x) => x.cumple) : null,
  };
}

/** Enlace a la posición en un mapa (abre la aplicación de mapas del celular). */
export function enlaceMapa(p: Posicion): string {
  return `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
}

/** Número con coma decimal para Excel en configuración regional de Colombia. */
export function numeroCSV(x: number | undefined, decimales: number): string {
  if (x === undefined || !Number.isFinite(x)) return '';
  return x.toFixed(decimales).replace('.', ',');
}

/** Escapa un campo CSV (RFC 4180) con separador «;». */
export function campoCSV(s: string): string {
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const unir = (filas: [string, string][]) => filas.map(([k, v]) => `${k}: ${v}`).join(' | ');

/** Fecha local legible AAAA-MM-DD HH:MM. */
export function fechaLocal(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const COLUMNAS_CSV = [
  'Fecha',
  'Proyecto',
  'Módulo',
  'Título',
  'Latitud',
  'Longitud',
  'Precisión GPS (m)',
  'Altitud (m)',
  'Estado',
  'Resultados',
  'Verificaciones',
  'Datos de entrada',
  'Nota',
  'Fotos',
] as const;

/** CSV para Excel: BOM UTF-8, separador «;», fin de línea CRLF. Una fila por medición. */
export function exportarCSV(ms: Medicion[]): string {
  const filas = ms.map((m) => [
    fechaLocal(m.fecha),
    m.proyectoNombre ?? '',
    m.moduloTitulo,
    m.titulo,
    numeroCSV(m.posicion?.lat, 6),
    numeroCSV(m.posicion?.lon, 6),
    numeroCSV(m.posicion?.precision, 0),
    numeroCSV(m.posicion?.altitud, 1),
    m.cumple === null ? '' : m.cumple ? 'Cumple' : 'No cumple',
    unir(m.resultados),
    m.verificaciones
      .map((v) => `${v.cumple ? '✔' : '✘'} ${v.descripcion}: ${v.valor}${v.numeral ? ` (${v.numeral})` : ''}`)
      .join(' | '),
    unir(m.datos),
    m.nota,
    String(m.fotos.length),
  ]);
  return (
    '\uFEFF' +
    [COLUMNAS_CSV as readonly string[], ...filas].map((f) => f.map(campoCSV).join(';')).join('\r\n') +
    '\r\n'
  );
}

export interface ArchivoRegistro {
  formato: 'registro-campo';
  version: number;
  exportado: string;
  mediciones: Medicion[];
}

export function exportarJSON(ms: Medicion[], ahora = new Date()): string {
  const a: ArchivoRegistro = {
    formato: 'registro-campo',
    version: VERSION_REGISTRO,
    exportado: ahora.toISOString(),
    mediciones: ms,
  };
  return JSON.stringify(a);
}

export function importarJSON(json: string): Medicion[] {
  let a: Partial<ArchivoRegistro>;
  try {
    a = JSON.parse(json) as Partial<ArchivoRegistro>;
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  if (a.formato !== 'registro-campo' || !Array.isArray(a.mediciones))
    throw new Error('El archivo no es un registro de campo de esta aplicación.');
  if ((a.version ?? 0) > VERSION_REGISTRO)
    throw new Error('El registro fue creado con una versión más reciente de la aplicación.');
  return a.mediciones.filter(
    (m): m is Medicion =>
      typeof m?.id === 'string' && typeof m.fecha === 'string' && typeof m.moduloId === 'string',
  );
}

/** Distancia geodésica aproximada (haversine, R = 6 371 km) entre dos posiciones, en metros. */
export function distancia(a: Posicion, b: Posicion): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface FiltroMediciones {
  texto?: string;
  moduloId?: string;
  proyectoId?: string;
  soloNoCumple?: boolean;
}

export function filtrarMediciones(ms: Medicion[], f: FiltroMediciones): Medicion[] {
  const t = f.texto?.trim().toLowerCase();
  return ms
    .filter((m) => !f.moduloId || m.moduloId === f.moduloId)
    .filter((m) => !f.proyectoId || m.proyectoId === f.proyectoId)
    .filter((m) => !f.soloNoCumple || m.cumple === false)
    .filter(
      (m) =>
        !t ||
        [m.titulo, m.nota, m.moduloTitulo, m.proyectoNombre ?? ''].some((s) => s.toLowerCase().includes(t)),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}
