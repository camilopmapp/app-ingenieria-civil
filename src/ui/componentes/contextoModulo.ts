import { createContext } from 'react';
import type { ModuloDef } from '../tipos';

export interface CtxModulo {
  def: ModuloDef;
  guardar: (titulo: string) => Promise<void>;
  tituloCalculo: string;
  /** Entradas actuales del módulo (para el registro de campo). */
  entradas: unknown;
}
export const ContextoModulo = createContext<CtxModulo | null>(null);
