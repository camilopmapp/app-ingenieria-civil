import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularConectada,
  conectadaPorDefecto,
  type ColumnaConectada,
  type EntradaConectada,
  type ValoresConectada,
} from '../../../engine/concreto/zapatas/conectada';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaConectada;
export const defecto: E = conectadaPorDefecto;

const COLORES = ['#2a6fdb', '#d1495b'];

function Planta({ e, v }: { e: E; v: ValoresConectada }) {
  const [c1, c2] = e.columnas;
  const W = 360;
  const total = e.separacion + c1.cx / 2 + v.B2 / 2;
  const alto = Math.max(v.B1, v.B2);
  const esc = (W - 30) / Math.max(total, alto);
  const x0 = 15;
  const y0 = 24;
  const ym = y0 + (alto * esc) / 2;
  const X = (x: number) => x0 + (x + c1.cx / 2) * esc; // x desde el eje de la columna 1
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${alto * esc + 64}`} role="img" aria-label="Planta de las zapatas conectadas">
        <line x1={x0} y1={y0 - 10} x2={x0} y2={y0 + alto * esc + 8} stroke="#888" strokeDasharray="6 3" />
        <rect
          x={X(-c1.cx / 2)}
          y={ym - (v.B1 / 2) * esc}
          width={v.L1 * esc}
          height={v.B1 * esc}
          className="svg-concreto"
        />
        <rect
          x={X(e.separacion - v.B2 / 2)}
          y={ym - (v.B2 / 2) * esc}
          width={v.B2 * esc}
          height={v.B2 * esc}
          className="svg-concreto"
        />
        <rect
          x={X(-c1.cx / 2)}
          y={ym - (e.bv / 2) * esc}
          width={(e.separacion + c1.cx / 2) * esc}
          height={e.bv * esc}
          fill="#e9a03b"
          opacity={0.45}
        />
        {[
          { x: 0, c: c1 },
          { x: e.separacion, c: c2 },
        ].map(({ x, c }, k) => (
          <rect
            key={k}
            x={X(x - c.cx / 2)}
            y={ym - (c.cy / 2) * esc}
            width={c.cx * esc}
            height={c.cy * esc}
            fill="#555"
          />
        ))}
        <text x={x0 + 4} y={y0 - 12} className="svg-texto">
          lindero
        </text>
        <text x={W / 2} y={y0 + alto * esc + 20} textAnchor="middle" className="svg-texto">
          Z1: {formatear(v.L1 / 1000, 2)} × {formatear(v.B1 / 1000, 2)} m · Z2: {formatear(v.B2 / 1000, 2)} ×{' '}
          {formatear(v.B2 / 1000, 2)} m
        </text>
        <text x={W / 2} y={y0 + alto * esc + 38} textAnchor="middle" className="svg-texto">
          Naranja: viga de enlace {e.bv} × {e.hv} mm
        </text>
      </svg>
    </figure>
  );
}

function CamposColumna({ e, set, k }: { e: E; set: (e: E) => void; k: 0 | 1 }) {
  const c = e.columnas[k];
  const cambiar = (clave: keyof ColumnaConectada) => (x: number) => {
    const cols = [...e.columnas] as [ColumnaConectada, ColumnaConectada];
    cols[k] = { ...c, [clave]: x };
    set({ ...e, columnas: cols });
  };
  return (
    <Grupo titulo={k === 0 ? 'Columna 1 (de lindero)' : 'Columna 2 (interior)'}>
      <CampoNumero
        etiqueta="cx (en la dirección de la viga)"
        dim="longitudSeccion"
        valor={c.cx}
        onCambio={cambiar('cx')}
      />
      <CampoNumero etiqueta="cy" dim="longitudSeccion" valor={c.cy} onCambio={cambiar('cy')} />
      <CampoNumero etiqueta="Carga muerta D (servicio)" dim="fuerza" valor={c.D} onCambio={cambiar('D')} />
      <CampoNumero etiqueta="Carga viva L (servicio)" dim="fuerza" valor={c.L} onCambio={cambiar('L')} />
    </Grupo>
  );
}

export default function ZapataConectada({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularConectada(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const v = r?.valores;

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Materiales">
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoNumero
              etiqueta="Recubrimiento de las zapatas (contra el suelo)"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <SelectorBarra
              etiqueta="Barra de las zapatas"
              valor={e.barraZapata}
              onCambio={campo(e, set, 'barraZapata')}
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
              etiqueta="h zapata exterior"
              dim="longitudSeccion"
              valor={e.h1}
              onCambio={campo(e, set, 'h1')}
            />
            <CampoNumero
              etiqueta="h zapata interior"
              dim="longitudSeccion"
              valor={e.h2}
              onCambio={campo(e, set, 'h2')}
            />
            <CampoCasilla
              etiqueta="Calcular las dimensiones en planta"
              valor={e.dimensionar}
              onCambio={campo(e, set, 'dimensionar')}
            />
            {e.dimensionar ? null : (
              <>
                <CampoNumero
                  etiqueta="L1 (zapata exterior, en la dirección de la viga)"
                  dim="longitud"
                  valor={e.L1}
                  onCambio={campo(e, set, 'L1')}
                />
                <CampoNumero
                  etiqueta="B1 (zapata exterior, a lo largo del lindero)"
                  dim="longitud"
                  valor={e.B1}
                  onCambio={campo(e, set, 'B1')}
                />
                <CampoNumero
                  etiqueta="B2 (zapata interior cuadrada)"
                  dim="longitud"
                  valor={e.B2}
                  onCambio={campo(e, set, 'B2')}
                />
              </>
            )}
          </Grupo>
          <Grupo titulo="Viga de enlace">
            <CampoNumero
              etiqueta="Ancho bv"
              dim="longitudSeccion"
              valor={e.bv}
              onCambio={campo(e, set, 'bv')}
            />
            <CampoNumero
              etiqueta="Altura hv"
              dim="longitudSeccion"
              valor={e.hv}
              onCambio={campo(e, set, 'hv')}
            />
            <SelectorBarra
              etiqueta="Barra longitudinal"
              valor={e.barraViga}
              onCambio={campo(e, set, 'barraViga')}
            />
            <SelectorBarra
              etiqueta="Estribo"
              valor={e.estribo}
              onCambio={campo(e, set, 'estribo')}
              min={3}
              max={5}
            />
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
              ejeX={{ titulo: 'x desde el eje de la columna 1 (m)' }}
              ejeY={{ titulo: `Mu viga de enlace (${uM})` }}
              series={v.estaciones.map((est, k) => ({
                nombre: v.combinaciones[k],
                puntos: est.map((s) => [s.x / 1000, deInterna(s.M, 'momento', uM)] as [number, number]),
                color: COLORES[k],
              }))}
              alto={230}
            />
            <GraficoXY
              ejeX={{ titulo: 'x desde el eje de la columna 1 (m)' }}
              ejeY={{ titulo: `Vu viga de enlace (${uV})` }}
              series={v.estaciones.map((est, k) => ({
                nombre: v.combinaciones[k],
                puntos: est.map((s) => [s.x / 1000, deInterna(s.V, 'fuerza', uV)] as [number, number]),
                color: COLORES[k],
              }))}
              alto={210}
            />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        ...e.columnas.map(
          (c, k) =>
            [
              `Columna ${k + 1}`,
              `${f(c.cx, 'longitudSeccion')} × ${f(c.cy, 'longitudSeccion')}, D = ${f(c.D, 'fuerza')}, L = ${f(c.L, 'fuerza')}`,
            ] as [string, string],
        ),
        ['Separación entre ejes', f(e.separacion, 'longitud')],
        ['h1 / h2', `${f(e.h1, 'longitudSeccion')} / ${f(e.h2, 'longitudSeccion')}`],
        [
          'Viga de enlace',
          `${f(e.bv, 'longitudSeccion')} × ${f(e.hv, 'longitudSeccion')}, ${barra(e.barraViga).id}`,
        ],
        ['Presión admisible', f(e.qadm, 'presion')],
        ['Desplante / relleno', `${f(e.Df, 'longitud')} / ${f(e.gammaRelleno, 'pesoUnitario')}`],
      ]}
      resumen={
        v ? (
          <TablaResultados
            filas={[
              ['Zapata exterior L1 × B1', `${f(v.L1, 'longitud')} × ${f(v.B1, 'longitud')}`],
              ['Zapata interior B2 × B2', `${f(v.B2, 'longitud')} × ${f(v.B2, 'longitud')}`],
              ['e / R1 (servicio)', `${f(v.e, 'longitudSeccion')} / ${f(v.R1, 'fuerza')}`],
              ['R1u / ΔPu', `${f(v.R1u, 'fuerza')} / ${f(v.deltaPu, 'fuerza')}`],
              ['Mu viga de enlace', f(v.MuViga, 'momento')],
              [
                'Viga: refuerzo',
                `${v.nSupViga} ${barra(e.barraViga).id} sup., ${v.nInfViga} inf., estribos ${barra(e.estribo).id} c/${v.sEstribos} mm`,
              ],
              [
                'Zapata exterior',
                `${v.zapata1.nTrans} ${barra(e.barraZapata).id} transversales, ${v.zapata1.nLong} paralelas a la viga`,
              ],
              [
                'Zapata interior',
                `${v.zapata2.x.nBarras} + ${v.zapata2.y.nBarras} ${barra(e.barraZapata).id}`,
              ],
            ]}
          />
        ) : null
      }
    />
  );
}
