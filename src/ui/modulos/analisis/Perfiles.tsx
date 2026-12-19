import { useMemo } from 'react';
import {
  FUENTE_PERFILES,
  TIPOS_PERFIL,
  calcularPerfil,
  geometriaNominal,
  perfiles,
  type Perfil,
  type TipoPerfil,
} from '../../../engine/analisis/perfiles/perfiles';
import { calcularSeccion } from '../../../engine/analisis/secciones/poligono';
import type { Dimension } from '../../../engine/units';
import { CampoSeleccion, CampoTexto, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import type { PropsModulo } from '../../tipos';
import { DibujoSeccion } from './SeccionPoligonal';

export interface EntradaPerfilesUI {
  tipo: TipoPerfil;
  filtro: string;
  nombre: string;
}

export const defecto: EntradaPerfilesUI = { tipo: 'W', filtro: 'W310', nombre: 'W310X38.7' };

const PROPIEDADES: [keyof Perfil, string, Dimension | 'kg/m' | 'mm⁶' | ''][] = [
  ['W', 'Masa por metro', 'kg/m'],
  ['A', 'Área A', 'area'],
  ['d', 'Altura d', 'longitudSeccion'],
  ['Ht', 'Altura total H', 'longitudSeccion'],
  ['B', 'Ancho total B', 'longitudSeccion'],
  ['OD', 'Diámetro exterior', 'longitudSeccion'],
  ['bf', 'Ancho de aleta bf', 'longitudSeccion'],
  ['b', 'Ala b', 'longitudSeccion'],
  ['tw', 'Espesor del alma tw', 'longitudSeccion'],
  ['tf', 'Espesor de aleta tf', 'longitudSeccion'],
  ['t', 'Espesor t', 'longitudSeccion'],
  ['tdes', 'Espesor de diseño', 'longitudSeccion'],
  ['kdes', 'k de diseño', 'longitudSeccion'],
  ['x', 'Centroide x̄', 'longitudSeccion'],
  ['y', 'Centroide ȳ', 'longitudSeccion'],
  ['Ix', 'Ix', 'inercia'],
  ['Sx', 'Sx', 'moduloSeccion'],
  ['Zx', 'Zx', 'moduloSeccion'],
  ['rx', 'rx', 'longitudSeccion'],
  ['Iy', 'Iy', 'inercia'],
  ['Sy', 'Sy', 'moduloSeccion'],
  ['Zy', 'Zy', 'moduloSeccion'],
  ['ry', 'ry', 'longitudSeccion'],
  ['Iz', 'Iz (principal menor)', 'inercia'],
  ['rz', 'rz', 'longitudSeccion'],
  ['tanA', 'tan α', ''],
  ['J', 'Constante de torsión J', 'inercia'],
  ['Cw', 'Constante de alabeo Cw', 'mm⁶'],
];

export default function Perfiles({ entradas: e, setEntradas: set }: PropsModulo<EntradaPerfilesUI>) {
  const lista = useMemo(() => {
    const q = e.filtro.trim().toUpperCase().replace(/×/g, 'X');
    return perfiles()
      .filter((p) => p.tipo === e.tipo && (!q || p.nombre.toUpperCase().includes(q)))
      .slice(0, 400);
  }, [e.tipo, e.filtro]);
  const nombre = lista.some((p) => p.nombre === e.nombre) ? e.nombre : (lista[0]?.nombre ?? e.nombre);
  const { r, errores } = useCalculo(() => calcularPerfil(nombre), [nombre]);
  const f = useFormato();
  const v = r?.valores;
  const geo = useMemo(() => {
    const g = v ? geometriaNominal(v.perfil) : null;
    return g ? calcularSeccion(g).valores : null;
  }, [v]);
  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Selección">
            <CampoSeleccion
              etiqueta="Tipo de perfil"
              valor={e.tipo}
              onCambio={(tipo) => set({ ...e, tipo, filtro: '' })}
              opciones={TIPOS_PERFIL.map((t) => ({ valor: t.tipo, texto: t.texto }))}
            />
            <CampoTexto
              etiqueta="Filtrar por nombre (p. ej. W310, HSS152, L102)"
              valor={e.filtro}
              onCambio={(filtro) => set({ ...e, filtro })}
            />
            <CampoSeleccion
              etiqueta={`Perfil (${lista.length} coincidencias)`}
              valor={nombre}
              onCambio={(n) => set({ ...e, nombre: n })}
              opciones={lista.map((p) => ({
                valor: p.nombre,
                texto: `${p.nombre}${p.W ? ` — ${p.W} kg/m` : ''}`,
              }))}
            />
          </Grupo>
          <p className="ayuda">
            Fuente: {FUENTE_PERFILES}. Designación nominal en mm × kg/m. Los perfiles europeos (IPE, HEA, HEB)
            y los tubulares de producción nacional aún no están en el catálogo.
          </p>
        </>
      }
      grafico={
        geo ? (
          <>
            <DibujoSeccion v={geo} />
            <p className="ayuda">Geometría nominal sin filetes ni esquinas redondeadas (solo ilustrativa).</p>
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      datosEntrada={[['Perfil', nombre]]}
      resumen={
        v ? (
          <section>
            <p className="resultado-principal">{v.perfil.nombre}</p>
            <table className="tabla">
              <tbody>
                {PROPIEDADES.filter(([k]) => typeof v.perfil[k] === 'number').map(([k, texto, dim]) => {
                  const x = v.perfil[k] as number;
                  const valor =
                    dim === 'kg/m' || dim === 'mm⁶' || dim === ''
                      ? `${x.toLocaleString('es-CO', { maximumSignificantDigits: 4 })}${dim ? ` ${dim}` : ''}`
                      : f(x, dim);
                  return (
                    <tr key={k}>
                      <td>{texto}</td>
                      <td className="n">{valor}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {v.control && (
              <p className="ayuda">
                Control con la geometría nominal: A {(v.control.difA * 100).toFixed(1)} %, Ix{' '}
                {(v.control.difIx * 100).toFixed(1)} % (filetes, esquinas redondeadas y aletas inclinadas).
              </p>
            )}
          </section>
        ) : null
      }
    />
  );
}
