import { useState } from 'react';
import {
  calcularCastigliano,
  calcularTrabajoVirtual,
  type DireccionPunto,
} from '../../../engine/analisis/energia/energia';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';
import { Dibujo, EntradasPortico, aModelo, datosEntradaPortico, type EntradaPortico } from './porticoComun';

export interface EntradaEnergiaUI extends EntradaPortico {
  nodoPunto: number;
  dirPunto: DireccionPunto;
  incluirFlexion: boolean;
  incluirAxial: boolean;
}

/** Pórtico en L empotrado en la base con carga en el voladizo y una armadura de dos barras de ejemplo. */
export const defectoEnergia: EntradaEnergiaUI = {
  nodos: [
    { x: 0, y: 0 },
    { x: 0, y: 4000 },
    { x: 3000, y: 4000 },
  ],
  elementos: [
    { i: 1, j: 2, E: 200000, A: 10000, I: 1e8, tipo: 'portico' },
    { i: 2, j: 3, E: 200000, A: 10000, I: 1e8, tipo: 'portico' },
  ],
  apoyos: [{ nodo: 1, tipo: 'empotrado' }],
  cargasN: [{ nodo: 3, fx: 0, fy: -20000, m: 0 }],
  cargasE: [{ elem: 2, dir: 'globalY', w1: -5, w2: -5 }],
  puntuales: [],
  nodoPunto: 3,
  dirPunto: 'y',
  incluirFlexion: true,
  incluirAxial: true,
};

export function VistaEnergia({
  entradas: e,
  setEntradas: set,
  metodo,
}: PropsModulo<EntradaEnergiaUI> & { metodo: 'virtual' | 'castigliano' }) {
  const calc = metodo === 'virtual' ? calcularTrabajoVirtual : calcularCastigliano;
  const { r, errores } = useCalculo(
    () =>
      calc({
        modelo: aModelo(e),
        punto: { nodo: Math.round(e.nodoPunto) - 1, dir: e.dirPunto },
        incluirFlexion: e.incluirFlexion,
        incluirAxial: e.incluirAxial,
      }),
    [e, metodo],
  );
  const [vista, setVista] = useState<'M' | 'm' | 'N' | 'n' | 'def'>('M');
  const f = useFormato();
  const { unidad } = usePreferencias();
  const v = r?.valores;
  const maxN = v ? Math.max(...v.miembros.map((x) => Math.abs(x.N))) : 1;
  const esGiro = e.dirPunto === 'giro';
  const fd = (x: number) =>
    esGiro
      ? `${formatear(x, 5)} rad`
      : `${formatear(deInterna(x, 'longitudSeccion', unidad('longitudSeccion')))} ${unidad('longitudSeccion')}`;
  // Residuos numéricos del método de rigidez (≈1e-12) se muestran como cero
  const limpio = (x: number, ref: number) => (Math.abs(x) <= 1e-9 * Math.max(1, Math.abs(ref)) ? 0 : x);
  const nombreQ = metodo === 'virtual' ? 'virtual' : '∂/∂Q';

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Desplazamiento buscado">
            <CampoNumero
              etiqueta="Nudo"
              valor={e.nodoPunto}
              onCambio={(x) => set({ ...e, nodoPunto: Math.round(x) })}
              min={1}
            />
            <CampoSeleccion
              etiqueta="Componente"
              valor={e.dirPunto}
              onCambio={(dirPunto) => set({ ...e, dirPunto })}
              opciones={[
                { valor: 'x', texto: 'Desplazamiento horizontal (X)' },
                { valor: 'y', texto: 'Desplazamiento vertical (Y)' },
                { valor: 'giro', texto: 'Giro (antihorario +)' },
              ]}
            />
            <CampoCasilla
              etiqueta="Incluir deformación por flexión"
              valor={e.incluirFlexion}
              onCambio={(incluirFlexion) => set({ ...e, incluirFlexion })}
            />
            <CampoCasilla
              etiqueta="Incluir deformación axial"
              valor={e.incluirAxial}
              onCambio={(incluirAxial) => set({ ...e, incluirAxial })}
            />
          </Grupo>
          <EntradasPortico entradas={e} setEntradas={(p) => set({ ...e, ...p })} />
        </>
      }
      grafico={
        <>
          <CampoSeleccion
            etiqueta="Diagrama"
            valor={vista}
            onCambio={setVista}
            opciones={[
              { valor: 'M', texto: 'M real (cargas aplicadas)' },
              { valor: 'm', texto: `m ${nombreQ} (carga unitaria)` },
              { valor: 'N', texto: 'N real' },
              { valor: 'n', texto: `n ${nombreQ}` },
              { valor: 'def', texto: 'Deformada real (amplificada)' },
            ]}
          />
          <Dibujo
            e={e}
            r={v ? (vista === 'm' || vista === 'n' ? v.virtual : v.real) : null}
            diag={vista === 'm' ? 'M' : vista === 'n' ? 'N' : vista}
            escalaDef={1}
          />
        </>
      }
      resultado={r}
      errores={errores}
      datosEntrada={[
        [
          'Desplazamiento buscado',
          `Nudo ${e.nodoPunto}, ${e.dirPunto === 'giro' ? 'giro' : `dirección ${e.dirPunto.toUpperCase()}`}`,
        ],
        [
          'Deformaciones incluidas',
          [e.incluirFlexion ? 'flexión' : '', e.incluirAxial ? 'axial' : ''].filter(Boolean).join(' y '),
        ],
        ...datosEntradaPortico(e, f),
      ]}
      resumen={
        v ? (
          <section>
            <p className="resultado-principal">
              {esGiro ? 'θ' : 'Δ'} = <strong>{fd(v.delta)}</strong>
              {metodo === 'castigliano' && <> · U = {formatear(v.energiaTotal / 1e3)} N·m</>}
            </p>
            <h3>Aporte de cada elemento</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Elem.</th>
                    <th className="n">L ({unidad('longitud')})</th>
                    <th className="n">N real ({unidad('fuerza')})</th>
                    <th className="n">n {nombreQ}</th>
                    <th className="n">Flexión</th>
                    <th className="n">Axial</th>
                    {metodo === 'castigliano' && <th className="n">U (N·m)</th>}
                  </tr>
                </thead>
                <tbody>
                  {v.miembros.map((x) => (
                    <tr key={x.elem}>
                      <td>
                        E{x.elem + 1}
                        {x.armadura ? ' (armadura)' : ''}
                      </td>
                      <td className="n">{f(x.L, 'longitud')}</td>
                      <td className="n">{f(limpio(x.N, maxN), 'fuerza')}</td>
                      <td className="n">{formatear(limpio(x.nVirtual, 1), 4)}</td>
                      <td className="n">{fd(x.flexion)}</td>
                      <td className="n">{fd(x.axial)}</td>
                      {metodo === 'castigliano' && <td className="n">{formatear(x.energia / 1e3)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {v.apoyos !== 0 && <p>Aporte de resortes y asentamientos: {fd(v.apoyos)}</p>}
            <p className="ayuda">
              Fuerzas internas reales y virtuales obtenidas por el método de rigidez; integrales por
              cuadratura de Gauss entre discontinuidades de carga. N positiva a tracción.
            </p>
          </section>
        ) : null
      }
    />
  );
}
