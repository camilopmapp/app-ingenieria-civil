import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularSotano,
  sotanoPorDefecto,
  type ApoyoSotano,
  type EntradaSotano,
  type ValoresSotano,
} from '../../../engine/concreto/muros/sotano';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaSotano;
export const defecto: E = sotanoPorDefecto;

function Corte({ e, v }: { e: E; v: ValoresSotano }) {
  const W = 300;
  const Hpx = 300;
  const esc = Hpx / e.H;
  const x0 = 110;
  const tpx = Math.max(6, e.t * esc);
  const pmax = Math.max(...v.presiones.map((p) => p.suelo + p.agua));
  const anchoP = 120;
  const Y = (z: number) => 20 + z * esc;
  const P = (p: number) => x0 + tpx + (anchoP * p) / pmax;
  const contorno = (sel: (p: { suelo: number; agua: number }) => number) =>
    [
      `${x0 + tpx},${Y(0)}`,
      ...v.presiones.map((p) => `${P(sel(p))},${Y(p.z)}`),
      `${x0 + tpx},${Y(e.H)}`,
    ].join(' ');
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${Hpx + 50}`} role="img" aria-label="Corte del muro de sótano y presiones">
        <polygon points={contorno((p) => p.suelo + p.agua)} fill="#2a6fdb" opacity={0.25} />
        <polygon points={contorno((p) => p.suelo)} fill="#c9a86a" opacity={0.6} />
        <rect x={x0} y={Y(0)} width={tpx} height={e.H * esc} className="svg-concreto" />
        {e.apoyos.map((a, k) => (
          <g key={k}>
            <rect x={x0 - 60} y={Y(a.z) - 4} width={60} height={8} fill="currentColor" opacity={0.4} />
            {a.tipo === 'empotrado' ? (
              <rect x={x0 - 64} y={Y(a.z) - 10} width={4} height={20} fill="currentColor" />
            ) : null}
          </g>
        ))}
        {e.zw < e.H ? (
          <g>
            <line
              x1={x0 + tpx}
              x2={W - 10}
              y1={Y(e.zw)}
              y2={Y(e.zw)}
              stroke="#2a6fdb"
              strokeDasharray="5 3"
            />
            <text x={W - 12} y={Y(e.zw) - 4} textAnchor="end" className="svg-texto" style={{ fontSize: 10 }}>
              N.F.
            </text>
          </g>
        ) : null}
        <text x={W / 2} y={Hpx + 44} textAnchor="middle" className="svg-texto">
          K = {formatear(v.K, 3)} · café: suelo · azul: agua
        </text>
      </svg>
    </figure>
  );
}

export default function MuroSotano({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularSotano(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const v = r?.valores;

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Muro">
            <CampoNumero
              etiqueta="Altura del muro H"
              dim="longitud"
              valor={e.H}
              onCambio={campo(e, set, 'H')}
            />
            <CampoNumero
              etiqueta="Espesor t"
              dim="longitudSeccion"
              valor={e.t}
              onCambio={campo(e, set, 't')}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoCasilla
              etiqueta="Vaciado contra el terreno (recubrimiento 75 mm)"
              valor={e.contraTerreno}
              onCambio={campo(e, set, 'contraTerreno')}
            />
            <SelectorBarra
              etiqueta="Barra vertical"
              valor={e.barraVertical}
              onCambio={campo(e, set, 'barraVertical')}
            />
            <SelectorBarra
              etiqueta="Barra horizontal"
              valor={e.barraHorizontal}
              onCambio={campo(e, set, 'barraHorizontal')}
            />
            <CampoNumero
              etiqueta="Longitud del muro (cantidades)"
              dim="longitud"
              valor={e.largo}
              onCambio={campo(e, set, 'largo')}
            />
          </Grupo>
          <TablaEditable<ApoyoSotano>
            titulo="Apoyos: losas y cimentación (profundidad desde la corona)"
            columnas={[
              { clave: 'z', titulo: 'Profundidad', dim: 'longitud' },
              {
                clave: 'tipo',
                titulo: 'Tipo',
                tipo: [
                  { valor: 'articulado', texto: 'Articulado' },
                  { valor: 'empotrado', texto: 'Empotrado' },
                ],
              },
            ]}
            filas={e.apoyos}
            onCambio={(apoyos) => set({ ...e, apoyos })}
            nuevaFila={() => ({ z: e.H / 2, tipo: 'articulado' })}
            minFilas={1}
          />
          <Grupo titulo="Suelo y agua">
            <CampoNumero
              etiqueta="Peso unitario γ"
              dim="pesoUnitario"
              valor={e.gamma}
              onCambio={campo(e, set, 'gamma')}
            />
            <CampoNumero
              etiqueta="Peso unitario saturado γsat"
              dim="pesoUnitario"
              valor={e.gammaSat}
              onCambio={campo(e, set, 'gammaSat')}
            />
            <CampoNumero
              etiqueta="Ángulo de fricción φ (°)"
              dim="adimensional"
              valor={e.phi}
              onCambio={campo(e, set, 'phi')}
            />
            <CampoNumero
              etiqueta="Relación de sobreconsolidación RSC"
              dim="adimensional"
              valor={e.rsc}
              onCambio={campo(e, set, 'rsc')}
              ayuda="1 = normalmente consolidado"
            />
            <CampoNumero
              etiqueta="Profundidad del nivel freático"
              dim="longitud"
              valor={e.zw}
              onCambio={campo(e, set, 'zw')}
              ayuda="Mayor que H: sin agua sobre el muro"
            />
            <CampoNumero
              etiqueta="Sobrecarga en la superficie"
              dim="presion"
              valor={e.sobrecarga}
              onCambio={campo(e, set, 'sobrecarga')}
            />
          </Grupo>
        </>
      }
      grafico={
        v ? (
          <>
            <Corte e={e} v={v} />
            <GraficoXY
              ejeX={{ titulo: 'Profundidad (m)', min: 0 }}
              ejeY={{ titulo: `Mu (${uM}/m), + interior` }}
              series={[
                {
                  nombre: 'Mu (1.6H)',
                  puntos: v.diagrama.map(
                    (p) => [p.z / 1000, deInterna(p.M, 'momento', uM)] as [number, number],
                  ),
                  color: '#2a6fdb',
                },
              ]}
              alto={220}
            />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Muro', `H = ${f(e.H, 'longitud')}, t = ${f(e.t, 'longitudSeccion')}`],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        [
          'Suelo',
          `γ = ${f(e.gamma, 'pesoUnitario')}, γsat = ${f(e.gammaSat, 'pesoUnitario')}, φ = ${formatear(e.phi, 1)}°, RSC = ${formatear(e.rsc, 2)}`,
        ],
        ['Nivel freático', e.zw < e.H ? f(e.zw, 'longitud') : 'Bajo el muro'],
        ['Sobrecarga', f(e.sobrecarga, 'presion')],
        ...e.apoyos.map((a, k) => [`Apoyo ${k + 1}`, `${f(a.z, 'longitud')}, ${a.tipo}`] as [string, string]),
      ]}
      resumen={
        v ? (
          <TablaResultados
            filas={[
              [
                'Mu cara interior / cara del terreno',
                `${f(v.MuInt, 'momento')} / ${f(v.MuExt, 'momento')} por m`,
              ],
              ['Vu / φVc', `${f(v.Vu, 'fuerza')} / ${f(v.phiVc, 'fuerza')} por m`],
              ['Vertical interior', `${barra(e.barraVertical).id} c/${v.sInt} mm`],
              ['Vertical cara del terreno', `${barra(e.barraVertical).id} c/${v.sExt} mm`],
              ['Horizontal (cada cara)', `${barra(e.barraHorizontal).id} c/${v.sHor} mm`],
              ...v.reacciones.map(
                (q) => [`Reacción a ${f(q.z, 'longitud')}`, `${f(q.R, 'fuerza')} por m`] as [string, string],
              ),
            ]}
          />
        ) : null
      }
    />
  );
}
