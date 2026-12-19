import type { PropsModulo } from '../../tipos';
import { VistaEnergia, defectoEnergia, type EntradaEnergiaUI } from './Energia';

export const defecto = defectoEnergia;

export default function Castigliano(p: PropsModulo<EntradaEnergiaUI>) {
  return <VistaEnergia {...p} metodo="castigliano" />;
}
