import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularMuroEstructural,
  muroEstructuralPorDefecto,
  type CargaMuro,
  type DisipacionMuro,
  type EntradaMuroEstructural,
  type MetodoBorde,
  type ValoresMuroEstructural,
} from '../../../engine/concreto/muros/estructural';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaMuroEstructural;
export const defecto: E = muroEstructuralPorDefecto;

function Planta({ e, v }: { e: E; v: ValoresMuroEstructural }) {
  const W = 340;
  const esc = (W - 20) / e.lw;
  const hpx = Math.max(14, e.h * esc);
  const y0 = 20;
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${hpx + 56}`} role="img" aria-label="Planta del muro y refuerzo">
        <rect x={10} y={y0} width={e.lw * esc} height={hpx} className="svg-concreto" />
        {[0, 1].map((k) => (
          <rect
            key={k}
            x={k === 0 ? 10 : 10 + (e.lw - e.lb) * esc}
            y={y0}
            width={e.lb * esc}
            height={hpx}
            fill={v.bordeRequerido ? '#d1495b' : '#2a6fdb'}
            opacity={0.18}
          />
        ))}
        {v.capas.map((c, k) => {
          const enBorde = c.y <= e.lb || c.y >= e.lw - e.lb;
          const filas = enBorde || e.capas === 2 ? [0.28, 0.72] : [0.5];
          const r = Math.max(
            1.5,
            ((enBorde ? barra(e.barraBorde).db : barra(e.barraVertical).db) / 2) * esc * 1.6,
          );
          return filas.map((fy, j) => (
            <circle key={`${k}-${j}`} cx={10 + c.y * esc} cy={y0 + hpx * fy} r={r} className="svg-barra" />
          ));
        })}
        <text x={W / 2} y={hpx + 46} textAnchor="middle" className="svg-texto">
          ℓw = {formatear(e.lw / 1000, 2)} m ·{' '}
          {v.bordeRequerido ? 'requiere elementos de borde' : 'sin elementos especiales de borde'}
        </text>
      </svg>
    </figure>
  );
}

export default function MuroEstructural({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularMuroEstructural(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uP = unidad('fuerza');
  const uM = unidad('momento');
  const v = r?.valores;
  const sism = e.disipacion !== 'DMI';

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Geometría y materiales">
            <CampoNumero etiqueta="Longitud ℓw" dim="longitud" valor={e.lw} onCambio={campo(e, set, 'lw')} />
            <CampoNumero
              etiqueta="Espesor h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Altura total hw"
              dim="longitud"
              valor={e.hw}
              onCambio={campo(e, set, 'hw')}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoSeleccion<DisipacionMuro>
              etiqueta="Capacidad de disipación de energía"
              valor={e.disipacion}
              onCambio={campo(e, set, 'disipacion')}
              opciones={[
                { valor: 'DES', texto: 'Especial (DES), C.21.9' },
                { valor: 'DMO', texto: 'Moderada (DMO), C.21.4' },
                { valor: 'DMI', texto: 'Mínima (DMI), C.11.9 y C.14' },
              ]}
            />
          </Grupo>
          <Grupo titulo="Refuerzo de borde (cada extremo)">
            <CampoNumero
              etiqueta="Número de barras (par)"
              dim="adimensional"
              valor={e.nBorde}
              onCambio={campo(e, set, 'nBorde')}
            />
            <SelectorBarra
              etiqueta="Barra de borde"
              valor={e.barraBorde}
              onCambio={campo(e, set, 'barraBorde')}
            />
            <CampoNumero
              etiqueta="Longitud de la zona de borde"
              dim="longitudSeccion"
              valor={e.lb}
              onCambio={campo(e, set, 'lb')}
            />
            <SelectorBarra
              etiqueta="Estribo de borde"
              valor={e.estriboBorde}
              onCambio={campo(e, set, 'estriboBorde')}
              min={3}
              max={5}
            />
          </Grupo>
          <Grupo titulo="Refuerzo del alma">
            <CampoSeleccion
              etiqueta="Capas"
              valor={String(e.capas)}
              onCambio={(x) => set({ ...e, capas: x === '1' ? 1 : 2 })}
              opciones={[
                { valor: '1', texto: 'Una capa' },
                { valor: '2', texto: 'Dos capas' },
              ]}
            />
            <SelectorBarra
              etiqueta="Barra vertical"
              valor={e.barraVertical}
              onCambio={campo(e, set, 'barraVertical')}
            />
            <CampoNumero
              etiqueta="Separación vertical"
              dim="longitudSeccion"
              valor={e.sVertical}
              onCambio={campo(e, set, 'sVertical')}
            />
            <SelectorBarra
              etiqueta="Barra horizontal"
              valor={e.barraHorizontal}
              onCambio={campo(e, set, 'barraHorizontal')}
            />
            <CampoNumero
              etiqueta="Separación horizontal"
              dim="longitudSeccion"
              valor={e.sHorizontal}
              onCambio={campo(e, set, 'sHorizontal')}
            />
          </Grupo>
          {sism ? (
            <Grupo titulo="Elementos de borde">
              <CampoSeleccion<MetodoBorde>
                etiqueta="Método"
                valor={e.metodoBorde}
                onCambio={campo(e, set, 'metodoBorde')}
                opciones={[
                  { valor: 'desplazamiento', texto: 'Desplazamientos (C.21.9.6.2)' },
                  { valor: 'esfuerzos', texto: 'Esfuerzos (C.21.9.6.3)' },
                ]}
              />
              {e.metodoBorde === 'desplazamiento' ? (
                <CampoNumero
                  etiqueta="Desplazamiento de diseño en la cima δu"
                  dim="longitudSeccion"
                  valor={e.deltaU}
                  onCambio={campo(e, set, 'deltaU')}
                  ayuda="Del análisis sísmico (Título A)"
                />
              ) : null}
            </Grupo>
          ) : null}
          <TablaEditable<CargaMuro>
            titulo="Combinaciones de carga en la sección crítica (base)"
            columnas={[
              { clave: 'Pu', titulo: 'Pu', dim: 'fuerza' },
              { clave: 'Mu', titulo: 'Mu', dim: 'momento' },
              { clave: 'Vu', titulo: 'Vu', dim: 'fuerza' },
            ]}
            filas={e.cargas}
            onCambio={(cargas) => set({ ...e, cargas })}
            nuevaFila={() => ({ Pu: 1000e3, Mu: 1000e6, Vu: 200e3 })}
            minFilas={1}
          />
        </>
      }
      grafico={
        v ? (
          <>
            <Planta e={e} v={v} />
            <GraficoXY
              ejeX={{ titulo: `φMn (${uM})`, min: 0 }}
              ejeY={{ titulo: `φPn (${uP})` }}
              series={[
                {
                  nombre: 'Diagrama de diseño',
                  puntos: v.curva.map(
                    (p) =>
                      [
                        deInterna(p.phi * p.Mn, 'momento', uM),
                        deInterna(Math.min(p.phi * p.Pn, v.phiPnMax), 'fuerza', uP),
                      ] as [number, number],
                  ),
                  color: '#2a6fdb',
                },
                {
                  nombre: 'Cargas',
                  puntos: e.cargas.map(
                    (c) =>
                      [deInterna(c.Mu, 'momento', uM), deInterna(c.Pu, 'fuerza', uP)] as [number, number],
                  ),
                  color: '#d1495b',
                  marcadores: true,
                  grosor: 0,
                },
              ]}
              alto={260}
            />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        [
          'Muro',
          `ℓw = ${f(e.lw, 'longitud')}, h = ${f(e.h, 'longitudSeccion')}, hw = ${f(e.hw, 'longitud')}`,
        ],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        ['Disipación', e.disipacion],
        ['Borde', `${e.nBorde} ${barra(e.barraBorde).id} en ${f(e.lb, 'longitudSeccion')} por extremo`],
        [
          'Alma',
          `${e.capas} capa(s): vertical ${barra(e.barraVertical).id} c/${e.sVertical} mm, horizontal ${barra(e.barraHorizontal).id} c/${e.sHorizontal} mm`,
        ],
        ...(sism
          ? ([
              [
                'Elementos de borde',
                e.metodoBorde === 'desplazamiento'
                  ? `δu = ${f(e.deltaU, 'longitudSeccion')}`
                  : 'método de esfuerzos',
              ],
            ] as [string, string][])
          : []),
        ...e.cargas.map(
          (c, k) =>
            [
              `Carga ${k + 1}`,
              `Pu = ${f(c.Pu, 'fuerza')}, Mu = ${f(c.Mu, 'momento')}, Vu = ${f(c.Vu, 'fuerza')}`,
            ] as [string, string],
        ),
      ]}
      resumen={
        v ? (
          <>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>#</th>
                    <th className="n">Mu/φMn</th>
                    <th className="n">Vu/φVn</th>
                    <th className="n">φ cortante</th>
                    {sism ? <th>Borde</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {v.cargas.map((c, k) => (
                    <tr key={k} className={c.razonFlexion > 1 || c.Vu > c.phiVn ? 'error' : ''}>
                      <td>{k + 1}</td>
                      <td className="n">{formatear(c.razonFlexion, 2)}</td>
                      <td className="n">{formatear(c.Vu / c.phiVn, 2)}</td>
                      <td className="n">{formatear(c.phiV, 2)}</td>
                      {sism ? <td>{c.bordeRequerido ? 'Requerido' : 'No'}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              ρℓ = {formatear(v.rhoL, 4)} · ρt = {formatear(v.rhoT, 4)}
              {v.sBorde > 0 ? ` · estribos de borde ${barra(e.estriboBorde).id} c/${v.sBorde} mm` : ''}
            </p>
          </>
        ) : null
      }
    />
  );
}
