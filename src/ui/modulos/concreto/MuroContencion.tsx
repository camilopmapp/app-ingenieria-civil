import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularMuro,
  muroPorDefecto,
  type EntradaMuro,
  type Estabilidad,
  type TipoMuro,
  type ValoresMuro,
} from '../../../engine/concreto/muros/contencion';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaMuro;
export const defecto: E = muroPorDefecto;

function Seccion({ e, v }: { e: E; v: ValoresMuro }) {
  const W = 340;
  const ancho = v.B + 1200;
  const alto = v.Hv + 400;
  const esc = Math.min((W - 30) / ancho, 300 / alto);
  const H = alto * esc + 40;
  const X = (x: number) => 15 + (x + 600) * esc;
  const Y = (y: number) => H - 25 - y * esc;
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ');
  // Diagrama de presión horizontal sobre el respaldo virtual
  const pTop = e.sobrecarga * v.Ka;
  const pBot = v.Ka * (e.gammaRelleno * v.Hv + e.sobrecarga);
  const xr = v.B;
  const anchoP = Math.min(60, 600 * esc - 4);
  const terreno = e.Df;
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sección del muro">
        <polygon points={pts(v.relleno)} fill="#c9a86a" opacity={0.45} />
        <polygon points={pts(v.muro)} className="svg-concreto" />
        <line
          x1={X(-600)}
          y1={Y(terreno)}
          x2={X(v.muro[0][0] + (e.tipo === 'voladizo' ? e.puntera : 0))}
          y2={Y(terreno)}
          className="svg-eje"
        />
        <line x1={X(-600)} y1={Y(0)} x2={X(v.B + 600)} y2={Y(0)} className="svg-eje" />
        <polygon
          points={`${X(xr)},${Y(v.Hv)} ${X(xr) + (anchoP * pTop) / pBot},${Y(v.Hv)} ${X(xr) + anchoP},${Y(0)} ${X(xr)},${Y(0)}`}
          fill="#d1495b"
          opacity={0.25}
          stroke="#d1495b"
        />
        <line x1={X(xr)} y1={Y(0)} x2={X(xr)} y2={Y(v.Hv)} stroke="#d1495b" strokeDasharray="4 3" />
        <text x={W / 2} y={H - 6} textAnchor="middle" className="svg-texto">
          B = {formatear(v.B / 1000, 2)} m · Ka = {formatear(v.Ka, 3)} · rojo: respaldo virtual
        </text>
      </svg>
    </figure>
  );
}

function FilaEstabilidad({ s, f }: { s: Estabilidad; f: ReturnType<typeof useFormato> }) {
  return (
    <tr>
      <td>{s.sismo ? 'Seudoestático' : 'Estático'}</td>
      <td className="n">{formatear(s.FSdes, 2)}</td>
      <td className="n">{formatear(s.FSvol, 2)}</td>
      <td className="n">{formatear(Math.abs(s.e) / 1, 0)}</td>
      <td className="n">{f(s.qmax, 'presion')}</td>
    </tr>
  );
}

export default function MuroContencion({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularMuro(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uA = unidad('area');
  const v = r?.valores;
  const vol = e.tipo === 'voladizo';

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Tipo y geometría">
            <CampoSeleccion<TipoMuro>
              etiqueta="Tipo de muro"
              valor={e.tipo}
              onCambio={(tipo) =>
                set(tipo === 'gravedad' ? { ...e, tipo, H: Math.min(e.H, 3500), base: 2600 } : { ...e, tipo })
              }
              opciones={[
                { valor: 'voladizo', texto: 'En voladizo (concreto reforzado)' },
                { valor: 'gravedad', texto: 'De gravedad (concreto simple)' },
              ]}
            />
            <CampoNumero
              etiqueta="Altura total H"
              dim="longitud"
              valor={e.H}
              onCambio={campo(e, set, 'H')}
              ayuda="Del fondo de la base a la corona"
            />
            {vol ? (
              <>
                <CampoNumero
                  etiqueta="Pantalla: espesor en la corona t1"
                  dim="longitudSeccion"
                  valor={e.t1}
                  onCambio={campo(e, set, 't1')}
                />
                <CampoNumero
                  etiqueta="Pantalla: espesor en la base t2"
                  dim="longitudSeccion"
                  valor={e.t2}
                  onCambio={campo(e, set, 't2')}
                />
                <CampoNumero
                  etiqueta="Puntera"
                  dim="longitud"
                  valor={e.puntera}
                  onCambio={campo(e, set, 'puntera')}
                />
                <CampoNumero
                  etiqueta="Talón"
                  dim="longitud"
                  valor={e.talon}
                  onCambio={campo(e, set, 'talon')}
                />
                <CampoNumero
                  etiqueta="Espesor de la zapata hz"
                  dim="longitudSeccion"
                  valor={e.hz}
                  onCambio={campo(e, set, 'hz')}
                />
              </>
            ) : (
              <>
                <CampoNumero
                  etiqueta="Ancho de la corona"
                  dim="longitud"
                  valor={e.corona}
                  onCambio={campo(e, set, 'corona')}
                />
                <CampoNumero
                  etiqueta="Ancho de la base"
                  dim="longitud"
                  valor={e.base}
                  onCambio={campo(e, set, 'base')}
                />
                <CampoNumero
                  etiqueta="Talud de la cara exterior (proyección horizontal)"
                  dim="longitud"
                  valor={e.taludExterior}
                  onCambio={campo(e, set, 'taludExterior')}
                />
              </>
            )}
            <CampoNumero
              etiqueta="Desplante bajo el terreno exterior Df"
              dim="longitud"
              valor={e.Df}
              onCambio={campo(e, set, 'Df')}
            />
            <CampoNumero
              etiqueta="Longitud del muro (cantidades)"
              dim="longitud"
              valor={e.largo}
              onCambio={campo(e, set, 'largo')}
            />
          </Grupo>
          <Grupo titulo="Relleno">
            <CampoNumero
              etiqueta="Peso unitario γ"
              dim="pesoUnitario"
              valor={e.gammaRelleno}
              onCambio={campo(e, set, 'gammaRelleno')}
            />
            <CampoNumero
              etiqueta="Ángulo de fricción φ (°)"
              dim="adimensional"
              valor={e.phiRelleno}
              onCambio={campo(e, set, 'phiRelleno')}
            />
            <CampoNumero
              etiqueta="Inclinación de la superficie β (°)"
              dim="adimensional"
              valor={e.beta}
              onCambio={campo(e, set, 'beta')}
            />
            <CampoNumero
              etiqueta="Sobrecarga q"
              dim="presion"
              valor={e.sobrecarga}
              onCambio={campo(e, set, 'sobrecarga')}
            />
          </Grupo>
          <Grupo titulo="Suelo de fundación (estudio geotécnico)">
            <CampoNumero
              etiqueta="Ángulo de fricción φf (°)"
              dim="adimensional"
              valor={e.phiFundacion}
              onCambio={campo(e, set, 'phiFundacion')}
            />
            <CampoNumero
              etiqueta="Cohesión cf"
              dim="presion"
              valor={e.cFundacion}
              onCambio={campo(e, set, 'cFundacion')}
            />
            <CampoNumero
              etiqueta="Presión admisible"
              dim="presion"
              valor={e.qadm}
              onCambio={campo(e, set, 'qadm')}
            />
            <CampoNumero
              etiqueta="Coeficiente sísmico K_ST (0 = sin sismo)"
              dim="adimensional"
              valor={e.kh}
              onCambio={campo(e, set, 'kh')}
              ayuda="H.5.2.5: K_ST ≤ amax, con los mínimos de la Tabla H.5.2-1"
            />
            {e.kh > 0 ? (
              <CampoNumero
                etiqueta="Presión admisible en sismo"
                dim="presion"
                valor={e.qadmSismo}
                onCambio={campo(e, set, 'qadmSismo')}
              />
            ) : null}
          </Grupo>
          <Grupo titulo="Materiales y refuerzo">
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero
              etiqueta="Peso unitario del muro"
              dim="pesoUnitario"
              valor={e.gammaMuro}
              onCambio={campo(e, set, 'gammaMuro')}
            />
            {vol ? (
              <>
                <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
                <SelectorBarra
                  etiqueta="Barra vertical de la pantalla"
                  valor={e.barraPantalla}
                  onCambio={campo(e, set, 'barraPantalla')}
                />
                <SelectorBarra
                  etiqueta="Barra horizontal y vertical exterior"
                  valor={e.barraHorizontal}
                  onCambio={campo(e, set, 'barraHorizontal')}
                />
                <SelectorBarra
                  etiqueta="Barra de la zapata"
                  valor={e.barraZapata}
                  onCambio={campo(e, set, 'barraZapata')}
                />
              </>
            ) : null}
          </Grupo>
        </>
      }
      grafico={
        v ? (
          <>
            <Seccion e={e} v={v} />
            {v.pantalla ? (
              <GraficoXY
                ejeX={{ titulo: `As requerido (${uA}/m)`, min: 0 }}
                ejeY={{ titulo: 'Altura sobre la zapata (m)', min: 0 }}
                series={[
                  {
                    nombre: 'As requerido en la pantalla',
                    puntos: v.pantalla.perfil.map(
                      (p) => [deInterna(p.As, 'area', uA), p.y / 1000] as [number, number],
                    ),
                    color: '#2a6fdb',
                  },
                  {
                    nombre: 'As colocado',
                    puntos: [
                      [deInterna((barra(e.barraPantalla).area * 1000) / v.pantalla.s, 'area', uA), 0],
                      [
                        deInterna((barra(e.barraPantalla).area * 1000) / v.pantalla.s, 'area', uA),
                        (e.H - e.hz) / 1000,
                      ],
                    ],
                    color: '#2f9e44',
                  },
                ]}
                alto={220}
              />
            ) : null}
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Tipo', vol ? 'En voladizo' : 'De gravedad'],
        ['Altura total H', f(e.H, 'longitud')],
        ...(vol
          ? ([
              ['Pantalla t1 / t2', `${f(e.t1, 'longitudSeccion')} / ${f(e.t2, 'longitudSeccion')}`],
              [
                'Puntera / talón / hz',
                `${f(e.puntera, 'longitud')} / ${f(e.talon, 'longitud')} / ${f(e.hz, 'longitudSeccion')}`,
              ],
            ] as [string, string][])
          : ([
              [
                'Corona / base / talud exterior',
                `${f(e.corona, 'longitud')} / ${f(e.base, 'longitud')} / ${f(e.taludExterior, 'longitud')}`,
              ],
            ] as [string, string][])),
        ['Desplante Df', f(e.Df, 'longitud')],
        [
          'Relleno',
          `γ = ${f(e.gammaRelleno, 'pesoUnitario')}, φ = ${formatear(e.phiRelleno, 1)}°, β = ${formatear(e.beta, 1)}°, q = ${f(e.sobrecarga, 'presion')}`,
        ],
        [
          'Fundación',
          `φf = ${formatear(e.phiFundacion, 1)}°, cf = ${f(e.cFundacion, 'presion')}, qadm = ${f(e.qadm, 'presion')}`,
        ],
        ['K_ST', formatear(e.kh, 3)],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
      ]}
      resumen={
        v ? (
          <>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Caso</th>
                    <th className="n">FS desl.</th>
                    <th className="n">FS volc.</th>
                    <th className="n">|e| (mm)</th>
                    <th className="n">q máx.</th>
                  </tr>
                </thead>
                <tbody>
                  <FilaEstabilidad s={v.estatico} f={f} />
                  {v.sismico ? <FilaEstabilidad s={v.sismico} f={f} /> : null}
                </tbody>
              </table>
            </div>
            {v.pantalla && v.zapata ? (
              <TablaResultados
                filas={[
                  ['Mu base de pantalla', `${f(v.pantalla.Mu, 'momento')}/m`],
                  ['Pantalla: vertical interior', `${barra(e.barraPantalla).id} c/${v.pantalla.s} mm`],
                  [
                    'Pantalla: horizontal',
                    v.pantalla.sHorInt
                      ? `${barra(e.barraHorizontal).id} c/${v.pantalla.sHorExt} ext. y c/${v.pantalla.sHorInt} int.`
                      : `${barra(e.barraHorizontal).id} c/${v.pantalla.sHorExt} mm`,
                  ],
                  ...(v.pantalla.sVertExt
                    ? ([
                        [
                          'Pantalla: vertical exterior',
                          `${barra(e.barraHorizontal).id} c/${v.pantalla.sVertExt} mm`,
                        ],
                      ] as [string, string][])
                    : []),
                  ['Zapata: inferior (puntera)', `${barra(e.barraZapata).id} c/${v.zapata.sInf} mm`],
                  ['Zapata: superior (talón)', `${barra(e.barraZapata).id} c/${v.zapata.sSup} mm`],
                  ['Zapata: longitudinal', `${barra(e.barraZapata).id} c/${v.zapata.sLong} mm (2 caras)`],
                ]}
              />
            ) : null}
            {v.gravedad ? (
              <TablaResultados
                filas={[
                  [
                    'Tracción máx. en el cuerpo',
                    f(Math.max(...v.gravedad.map((g) => g.traccion)), 'esfuerzo'),
                  ],
                  [
                    'Compresión máx. en el cuerpo',
                    f(Math.max(...v.gravedad.map((g) => g.compresion)), 'esfuerzo'),
                  ],
                ]}
              />
            ) : null}
          </>
        ) : null
      }
    />
  );
}
