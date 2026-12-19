import type { PropsModulo } from '../../tipos';
import { VistaClasicos, defectoClasicos, type EntradaClasicos } from './Clasicos';

export const defecto = defectoClasicos;

export default function Cross(p: PropsModulo<EntradaClasicos>) {
  return <VistaClasicos {...p} metodo="cross" />;
}
