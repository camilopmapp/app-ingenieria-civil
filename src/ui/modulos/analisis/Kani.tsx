import type { PropsModulo } from '../../tipos';
import { VistaClasicos, defectoClasicos, type EntradaClasicos } from './Clasicos';

export const defecto = defectoClasicos;

export default function Kani(p: PropsModulo<EntradaClasicos>) {
  return <VistaClasicos {...p} metodo="kani" />;
}
