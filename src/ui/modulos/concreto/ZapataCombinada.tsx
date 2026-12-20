import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularCombinada,
  combinadaPorDefecto,
  type ColumnaCombinada,
  type EntradaCombinada,
  type ValoresCombinada,
} from '../../../engine/concreto/zapatas/combinada';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaCombinada;
export const defecto: E = combinadaPorDefecto;

const COLORES = ['#2a6fdb', '#d1495b'];

function Planta({ e, v }: { e: E; v: ValoresCombinada }) {
  const W = 360;
  const esc = (W - 40) / Math.max(v.Lz, v.B);
  const w = v.Lz * esc;
  const hh = v.B * esc;
  const x0 = (W - w) / 2;
  const y0 = 24;
  const cy = y0 + hh / 2;
  const dp = (v.d + v.dT) / 2;
  const cols = [
    { x: v.x1, c: e.columnas[0] },
    { x: v.x2, c: e.columnas[1] },
  ];
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${hh + 64}`} role="img" aria-label="Planta de la zapata combinada">
        <rect x={x0} y={y0} width={w} height={hh} className="svg-concreto" />
        {v.franjas.map((f, k) => (
          <rect
            key={`f${k}`}
            x={x0 + f.x0 * esc}
            y={y0}
            width={(f.x1 - f.x0) * esc}
            height={hh}
            fill="#e9a03b"
            opacity={0.25}
          />
        ))}
        {cols.map(({ x, c }, k) => {
          const xa = Math.max(0, x - c.cx / 2 - dp / 2);
          const xb = Math.min(v.Lz, x + c.cx / 2 + dp / 2);
          const b2 = Math.min(v.B, c.cy + dp);
          return (
            <g key={k}>
              <rect
                x={x0 + xa * esc}
                y={cy - (b2 / 2) * esc}
                width={(xb - xa) * esc}
                height={b2 * esc}
                fill="none"
                stroke="#d1495b"
                strokeDasharray="4 3"
              />
              <rect
                x={x0 + (x - c.cx / 2) * esc}
                y={cy - (c.cy / 2) * esc}
                width={c.cx * esc}
                height={c.cy * esc}
                fill="#555"
              />
              <text x={x0 + x * esc} y={y0 - 6} textAnchor="middle" className="svg-texto">
                C{k + 1}
              </text>
            </g>
          );
        })}
        <text x={W / 2} y={y0 + hh + 18} textAnchor="middle" className="svg-texto">
          L = {formatear(v.Lz / 1000, 2)} m × B = {formatear(v.B / 1000, 2)} m
        </text>
        <text x={W / 2} y={y0 + hh + 36} textAnchor="middle" className="svg-texto">
          Naranja: franjas transversales · rojo: punzonamiento
        </text>
      </svg>
    </figure>
  );
}

function CamposColumna({ e, set, k }: { e: E; set: (e: E) => void; k: 0 | 1 }) {
  const c = e.columnas[k];
  const cambiar = (campoC: keyof ColumnaCombinada) => (x: number) => {
    const cols = [...e.columnas] as [ColumnaCombinada, ColumnaCombinada];
    cols[k] = { ...c, [campoC]: x };
    set({ ...e, columnas: cols });
  };
  return (
    <Grupo titulo={`Columna ${k + 1}${k === 0 ? ' (izquierda)' : ''}`}>
      <CampoNumero
        etiqueta="cx (a lo largo de la zapata)"
        dim="longitudSeccion"
        valor={c.cx}
        onCambio={cambiar('cx')}
      />
      <CampoNumero etiqueta="cy (en el ancho)" dim="longitudSeccion" valor={c.cy} onCambio={cambiar('cy')} />
      <CampoNumero etiqueta="Carga muerta D (servicio)" dim="fuerza" valor={c.D} onCambio={cambiar('D')} />
      <CampoNumero etiqueta="Carga viva L (servicio)" dim="fuerza" valor={c.L} onCambio={cambiar('L')} />
    </Grupo>
  );
}

export default function ZapataCombinada({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularCombinada(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const v = r?.valores;

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Materiales y espesor">
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoNumero
              etiqueta="Espesor h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Recubrimiento inferior (contra el suelo)"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <SelectorBarra
              etiqueta="Barra longitudinal"
              valor={e.barraLong}
              onCambio={campo(e, set, 'barraLong')}
            />
            <SelectorBarra
              etiqueta="Barra transversal"
              valor={e.barraTrans}
              onCambio={campo(e, set, 'barraTrans')}
            />
          </Grupo>
          <CamposColumna e={e} set={set} k={0} />
          <CamposColumna e={e} set={set} k={1} />
          <Grupo titulo="Geometría">
            <CampoNumero
              etiqueta="Separación entre ejes de columnas"
              dim="longitud"
              valor={e.separacion}
              onCambio={campo(e, set, 'separacion')}
            />
            <CampoNumero
              etiqueta="Borde izquierdo al eje de la columna 1"
              dim="longitud"
              valor={e.voladizoIzq}
              onCambio={campo(e, set, 'voladizoIzq')}
              ayuda="Columna en el lindero: cx/2"
            />
            <CampoCasilla
              etiqueta="Calcular L y B para presión uniforme"
              valor={e.dimensionar}
              onCambio={campo(e, set, 'dimensionar')}
            />
            {e.dimensionar ? null : (
              <>
                <CampoNumero
                  etiqueta="Longitud L"
                  dim="longitud"
                  valor={e.Lz}
                  onCambio={campo(e, set, 'Lz')}
                />
                <CampoNumero etiqueta="Ancho B" dim="longitud" valor={e.B} onCambio={campo(e, set, 'B')} />
              </>
            )}
          </Grupo>
          <Grupo titulo="Suelo">
            <CampoNumero
              etiqueta="Presión admisible"
              dim="presion"
              valor={e.qadm}
              onCambio={campo(e, set, 'qadm')}
              ayuda="Del estudio de suelos"
            />
            <CampoNumero
              etiqueta="Profundidad de desplante Df"
              dim="longitud"
              valor={e.Df}
              onCambio={campo(e, set, 'Df')}
            />
            <CampoNumero
              etiqueta="Peso unitario del relleno"
              dim="pesoUnitario"
              valor={e.gammaRelleno}
              onCambio={campo(e, set, 'gammaRelleno')}
            />
          </Grupo>
        </>
      }
      grafico={
        v ? (
          <>
            <Planta e={e} v={v} />
            <GraficoXY
              ejeX={{ titulo: 'x (m)', min: 0 }}
              ejeY={{ titulo: `Mu (${uM}) · positivo = tracción abajo` }}
              series={v.estaciones.map((est, k) => ({
                nombre: v.combinaciones[k],
                puntos: est.map((s) => [s.x / 1000, deInterna(s.M, 'momento', uM)] as [number, number]),
                color: COLORES[k],
              }))}
              alto={240}
            />
            <GraficoXY
              ejeX={{ titulo: 'x (m)', min: 0 }}
              ejeY={{ titulo: `Vu (${uV})` }}
              series={v.estaciones.map((est, k) => ({
                nombre: v.combinaciones[k],
                puntos: est.map((s) => [s.x / 1000, deInterna(s.V, 'fuerza', uV)] as [number, number]),
                color: COLORES[k],
              }))}
              alto={220}
            />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        [
          'Espesor / recubrimiento',
          `${f(e.h, 'longitudSeccion')} / ${f(e.recubrimiento, 'longitudSeccion')}`,
        ],
        ...e.columnas.map(
          (c, k) =>
            [
              `Columna ${k + 1}`,
              `${f(c.cx, 'longitudSeccion')} × ${f(c.cy, 'longitudSeccion')}, D = ${f(c.D, 'fuerza')}, L = ${f(c.L, 'fuerza')}`,
            ] as [string, string],
        ),
        ['Separación / borde a C1', `${f(e.separacion, 'longitud')} / ${f(e.voladizoIzq, 'longitud')}`],
        ['Dimensiones', e.dimensionar ? 'Calculadas' : `${f(e.Lz, 'longitud')} × ${f(e.B, 'longitud')}`],
        ['Presión admisible', f(e.qadm, 'presion')],
        ['Desplante / relleno', `${f(e.Df, 'longitud')} / ${f(e.gammaRelleno, 'pesoUnitario')}`],
        ['Barras', `longitudinal ${barra(e.barraLong).id}, transversal ${barra(e.barraTrans).id}`],
      ]}
      resumen={
        v ? (
          <>
            <TablaResultados
              filas={[
                ['L × B', `${f(v.Lz, 'longitud')} × ${f(v.B, 'longitud')}`],
                ['q servicio máx / mín', `${f(v.qmaxServicio, 'presion')} / ${f(v.qminServicio, 'presion')}`],
                ['Mu+ / Mu−', `${f(v.MuPos, 'momento')} / ${f(v.MuNeg, 'momento')}`],
                ['Vu / φVc', `${f(v.VuMax, 'fuerza')} / ${f(v.phiVc, 'fuerza')}`],
                ['Inferior longitudinal', `${v.nInf} ${barra(e.barraLong).id}`],
                ['Superior longitudinal', `${v.nSup} ${barra(e.barraLong).id}`],
              ]}
            />
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Columna</th>
                    <th className="n">Punzonamiento vu / φvc</th>
                    <th className="n">Franja transversal</th>
                    <th className="n">Mu franja</th>
                  </tr>
                </thead>
                <tbody>
                  {v.punzonamiento.map((p, k) => (
                    <tr key={k} className={p.vu > p.phiVc ? 'error' : ''}>
                      <td>
                        {k + 1} ({p.lados} lados)
                      </td>
                      <td className="n">
                        {formatear(p.vu, 3)} / {formatear(p.phiVc, 3)} MPa
                      </td>
                      <td className="n">
                        {v.franjas[k].nBarras} {barra(e.barraTrans).id} en{' '}
                        {f(v.franjas[k].x1 - v.franjas[k].x0, 'longitudSeccion')}
                      </td>
                      <td className="n">{f(v.franjas[k].Mu, 'momento')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="nota">
              Fuera de las franjas: {v.nReparticion} {barra(e.barraTrans).id} transversales de repartición.
            </p>
          </>
        ) : null
      }
    />
  );
}
