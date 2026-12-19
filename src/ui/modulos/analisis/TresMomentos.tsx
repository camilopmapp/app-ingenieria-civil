import type { PropsModulo } from '../../tipos';
import { VistaClasicos, type EntradaClasicos } from './Clasicos';

export const defecto: EntradaClasicos = {
  nodos: [
    { x: 0, y: 0, apoyo: 'empotrado', M: 0, asentamiento: 0 },
    { x: 6000, y: 0, apoyo: 'articulado', M: 0, asentamiento: 10 },
    { x: 11000, y: 0, apoyo: 'articulado', M: 0, asentamiento: 0 },
    { x: 13000, y: 0, apoyo: 'libre', M: 0, asentamiento: 0 },
  ],
  barras: [
    { i: 1, j: 2, EI: 50e12 },
    { i: 2, j: 3, EI: 50e12 },
    { i: 3, j: 4, EI: 50e12 },
  ],
  cargas: [
    { barra: 1, tipo: 'uniforme', w: 20, P: 0, M: 0, a: 0, b: 6000 },
    { barra: 2, tipo: 'puntual', w: 0, P: 60e3, M: 0, a: 2500, b: 0 },
    { barra: 3, tipo: 'uniforme', w: 20, P: 0, M: 0, a: 0, b: 2000 },
  ],
};

export default function TresMomentos(p: PropsModulo<EntradaClasicos>) {
  return <VistaClasicos {...p} metodo="tres" />;
}
