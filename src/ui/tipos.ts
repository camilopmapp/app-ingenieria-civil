import type { ComponentType } from 'react';

export type GrupoId = 'concreto' | 'analisis' | 'hidraulica' | 'geotecnia' | 'vias' | 'ciencias';

export const GRUPOS: { id: GrupoId; titulo: string; descripcion: string }[] = [
  { id: 'concreto', titulo: 'Concreto y acero', descripcion: 'Diseño de elementos según NSR-10' },
  { id: 'analisis', titulo: 'Análisis', descripcion: 'Análisis estructural, sismo y dinámica' },
  { id: 'hidraulica', titulo: 'Hidráulica', descripcion: 'Fluidos, tuberías, canales, hidrología y RAS' },
  { id: 'geotecnia', titulo: 'Geotecnia', descripcion: 'Ensayos, clasificación, cimentaciones y taludes' },
  { id: 'vias', titulo: 'Topografía y vías', descripcion: 'Topografía, diseño geométrico y pavimentos' },
  { id: 'ciencias', titulo: 'Ciencias', descripcion: 'Métodos numéricos y circuitos' },
];

export interface PropsModulo<T> {
  entradas: T;
  setEntradas: (e: T) => void;
}

export interface ModuloCargado<T = unknown> {
  default: ComponentType<PropsModulo<T>>;
  defecto: T;
}

export interface ModuloDef {
  id: string;
  grupo: GrupoId;
  titulo: string;
  resumen: string;
  /** Palabras adicionales para la búsqueda. */
  claves?: string;
  fase: number;
  /** Normas o libros en que se basa (para la ayuda). */
  referencias: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cargar: () => Promise<ModuloCargado<any>>;
  /** Marcado si depende de una norma faltante. */
  bloqueado?: string;
}
