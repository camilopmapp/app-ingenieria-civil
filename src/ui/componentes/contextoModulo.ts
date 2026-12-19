import { createContext } from 'react';
import type { ModuloDef } from '../tipos';

export interface CtxModulo {
  def: ModuloDef;
  guardar: (titulo: string) => Promise<void>;
  tituloCalculo: string;
}
export const ContextoModulo = createContext<CtxModulo | null>(null);
