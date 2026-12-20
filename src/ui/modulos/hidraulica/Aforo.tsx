import {
  calcularAforo,
  type EntradaAforo,
  type MetodoAforo,
  type MetodoVertical,
  type TipoVertedero,
  type Vertical,
} from '../../../engine/hidraulica/aforos/aforos';
import { formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato, type FilaEntrada } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { TablaEditable, type ColumnaDef } from '../../componentes/TablaEditable';
import type { PropsModulo } from '../../tipos';

export const defecto: EntradaAforo = {
  metodo: 'seccion-velocidad',
  verticales: [
    { x: 0, d: 0, v02: 0, v06: 0, v08: 0, vs: 0 },
    { x: 0.5, d: 0.22, v02: 0, v06: 0.25, v08: 0, vs: 0.3 },
    { x: 1, d: 0.35, v02: 0, v06: 0.38, v08: 0, vs: 0.45 },
    { x: 1.5, d: 0.42, v02: 0, v06: 0.46, v08: 0, vs: 0.55 },
    { x: 2, d: 0.45, v02: 0, v06: 0.5, v08: 0, vs: 0.6 },
    { x: 2.5, d: 0.43, v02: 0, v06: 0.48, v08: 0, vs: 0.57 },
    { x: 3, d: 0.38, v02: 0, v06: 0.42, v08: 0, vs: 0.5 },
    { x: 3.5, d: 0.3, v02: 0, v06: 0.35, v08: 0, vs: 0.42 },
    { x: 4, d: 0.2, v02: 0, v06: 0.24, v08: 0, vs: 0.3 },
    { x: 4.5, d: 0.1, v02: 0, v06: 0.12, v08: 0, vs: 0.15 },
    { x: 5, d: 0, v02: 0, v06: 0, v08: 0, vs: 0 },
  ],
  metodoVertical: '0.6',
  kSuperficial: 0.85,
  longitudTramo: 10,
  tiempos: [24.5, 25.8, 23.9],
  volumen: 0.02,
  vertedero: { tipo: 'triangular', H: 0.15, L: 0.5, contracciones: 2, theta: Math.PI / 2, Cd: 0.58 },
};

const METODOS: { valor: MetodoAforo; texto: string }[] = [
  { valor: 'seccion-velocidad', texto: 'Sección-velocidad (molinete o correntómetro)' },
  { valor: 'flotador', texto: 'Flotador' },
  { valor: 'volumetrico', texto: 'Volumétrico (balde y cronómetro)' },
  { valor: 'vertedero', texto: 'Vertedero de pared delgada' },
];

const METODOS_V: { valor: MetodoVertical; texto: string }[] = [
  { valor: '0.6', texto: 'Un punto: 0,6 d' },
  { valor: '0.2-0.8', texto: 'Dos puntos: 0,2 d y 0,8 d' },
  { valor: '3-puntos', texto: 'Tres puntos: 0,2 d, 0,6 d y 0,8 d' },
  { valor: 'superficial', texto: 'Velocidad superficial × k' },
];

const VERTEDEROS: { valor: TipoVertedero; texto: string }[] = [
  { valor: 'triangular', texto: 'Triangular' },
  { valor: 'rectangular', texto: 'Rectangular (Francis)' },
  { valor: 'cipolletti', texto: 'Trapezoidal Cipolletti' },
];

function columnasVerticales(m: MetodoVertical, flotador: boolean): ColumnaDef<Vertical>[] {
  const c: ColumnaDef<Vertical>[] = [
    { clave: 'x', titulo: 'Distancia', dim: 'longitudH' },
    { clave: 'd', titulo: 'Prof.', dim: 'longitudH' },
  ];
  if (flotador) return c;
  if (m === '0.2-0.8' || m === '3-puntos') c.push({ clave: 'v02', titulo: 'v 0,2d', dim: 'velocidad' });
  if (m === '0.6' || m === '3-puntos') c.push({ clave: 'v06', titulo: 'v 0,6d', dim: 'velocidad' });
  if (m === '0.2-0.8' || m === '3-puntos') c.push({ clave: 'v08', titulo: 'v 0,8d', dim: 'velocidad' });
  if (m === 'superficial') c.push({ clave: 'vs', titulo: 'v sup.', dim: 'velocidad' });
  return c;
}

function SeccionSVG({ e, q }: { e: EntradaAforo; q?: number[] }) {
  const vs = e.verticales;
  if (vs.length < 2) return null;
  const x0 = vs[0].x;
  const B = vs[vs.length - 1].x - x0 || 1;
  const D = Math.max(...vs.map((v) => v.d), 1e-3);
  const W = 560;
  const H = 220;
  const m = 30;
  const sx = (W - 2 * m) / B;
  const sy = (H - 2 * m) / D;
  const esc = Math.min(sy, sx * 6);
  const X = (x: number) => m + (x - x0) * sx;
  const Y = (d: number) => m + d * esc;
  const fondo = vs.map((v) => `${X(v.x)},${Y(v.d)}`).join(' ');
  const qmax = q ? Math.max(...q, 1e-9) : 1;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="seccion-fig fig-ancha"
      role="img"
      aria-label="Sección transversal del aforo"
    >
      <polygon
        points={`${X(vs[0].x)},${Y(0)} ${fondo} ${X(vs[vs.length - 1].x)},${Y(0)}`}
        fill="#9cc7ef"
        opacity={0.6}
      />
      <polyline points={fondo} fill="none" className="svg-eje" strokeWidth={2} />
      <line x1={X(x0) - 10} x2={X(x0 + B) + 10} y1={Y(0)} y2={Y(0)} stroke="#2a6fdb" strokeWidth={1.5} />
      {e.metodo === 'seccion-velocidad'
        ? vs.map((v, i) => (
            <g key={i}>
              <line x1={X(v.x)} x2={X(v.x)} y1={Y(0)} y2={Y(v.d)} stroke="#555" strokeDasharray="3 3" />
              {q && q[i] > 0 ? (
                <rect
                  x={X(v.x) - 4}
                  y={Y(0) - 4 - (q[i] / qmax) * 22}
                  width={8}
                  height={(q[i] / qmax) * 22}
                  fill={q[i] / qmax > 0 ? '#d1495b' : 'none'}
                />
              ) : null}
            </g>
          ))
        : null}
      <text x={m} y={H - 6} className="svg-texto">
        Ancho {formatear(B)} m · prof. máx. {formatear(D)} m (escala vertical exagerada)
      </text>
    </svg>
  );
}

export default function Aforo({ entradas: e, setEntradas: set }: PropsModulo<EntradaAforo>) {
  const { r, errores } = useCalculo(() => calcularAforo(e), [e]);
  const f = useFormato();
  const v = r?.valores;
  const w = e.vertedero;
  const setW = (p: Partial<EntradaAforo['vertedero']>) => set({ ...e, vertedero: { ...w, ...p } });
  const usaSeccion = e.metodo === 'seccion-velocidad' || e.metodo === 'flotador';
  const usaTiempos = e.metodo === 'flotador' || e.metodo === 'volumetrico';

  const clave: FilaEntrada[] = v
    ? [
        ['Caudal Q', f(v.Q, 'caudal')],
        ...(v.V !== undefined ? ([['Velocidad media', f(v.V, 'velocidad')]] as FilaEntrada[]) : []),
        ...(v.A !== undefined ? ([['Área', f(v.A, 'areaH')]] as FilaEntrada[]) : []),
      ]
    : [];

  const datos: FilaEntrada[] = [
    ['Método', METODOS.find((m) => m.valor === e.metodo)?.texto ?? ''],
    ...(e.metodo === 'seccion-velocidad'
      ? ([
          ['Velocidad en la vertical', METODOS_V.find((m) => m.valor === e.metodoVertical)?.texto ?? ''],
          ['Verticales', String(e.verticales.length)],
        ] as FilaEntrada[])
      : []),
    ...(usaSeccion
      ? e.verticales.map(
          (p, i) =>
            [
              `Vertical ${i + 1}`,
              `x = ${f(p.x, 'longitudH')}, d = ${f(p.d, 'longitudH')}${
                e.metodo === 'seccion-velocidad' ? `, v06 = ${f(p.v06, 'velocidad')}` : ''
              }`,
            ] as FilaEntrada,
        )
      : []),
    ...(e.metodo === 'flotador'
      ? ([
          ['Longitud del tramo', f(e.longitudTramo, 'longitudH')],
          ['Coeficiente k', formatear(e.kSuperficial)],
        ] as FilaEntrada[])
      : []),
    ...(e.metodo === 'volumetrico'
      ? ([['Volumen del recipiente', f(e.volumen, 'volumenH')]] as FilaEntrada[])
      : []),
    ...(usaTiempos ? ([['Tiempos', e.tiempos.map((t) => f(t, 'tiempo')).join('; ')]] as FilaEntrada[]) : []),
    ...(e.metodo === 'vertedero'
      ? ([
          ['Vertedero', VERTEDEROS.find((x) => x.valor === w.tipo)?.texto ?? ''],
          ['Carga H', f(w.H, 'longitudH')],
          ...(w.tipo === 'triangular'
            ? [
                ['Ángulo', f(w.theta, 'angulo')],
                ['Cd', formatear(w.Cd)],
              ]
            : [['Ancho de cresta L', f(w.L, 'longitudH')]]),
          ...(w.tipo === 'rectangular' ? [['Contracciones', String(w.contracciones)]] : []),
        ] as FilaEntrada[])
      : []),
  ];

  return (
    <ModuloLayout
      clave={clave}
      datosEntrada={datos}
      errores={errores}
      resultado={r}
      entradas={
        <>
          <CampoSeleccion
            etiqueta="Método de aforo"
            valor={e.metodo}
            opciones={METODOS}
            onCambio={(metodo) => set({ ...e, metodo })}
          />
          {e.metodo === 'seccion-velocidad' ? (
            <CampoSeleccion
              etiqueta="Velocidad media en cada vertical"
              valor={e.metodoVertical}
              opciones={METODOS_V}
              onCambio={(metodoVertical) => set({ ...e, metodoVertical })}
              ayuda="Profundidades medidas desde la superficie. Primera y última vertical: orillas."
            />
          ) : null}
          {e.metodo === 'flotador' ||
          (e.metodo === 'seccion-velocidad' && e.metodoVertical === 'superficial') ? (
            <CampoNumero
              etiqueta="Coeficiente k = V media / V superficial"
              valor={e.kSuperficial}
              onCambio={(kSuperficial) => set({ ...e, kSuperficial })}
              ayuda="Depende del cauce; ajústelo con aforos con molinete en el mismo sitio."
            />
          ) : null}
          {usaSeccion ? (
            <TablaEditable
              titulo={e.metodo === 'flotador' ? 'Sección transversal' : 'Verticales'}
              columnas={columnasVerticales(e.metodoVertical, e.metodo === 'flotador')}
              filas={e.verticales}
              onCambio={(verticales) => set({ ...e, verticales })}
              minFilas={3}
              nuevaFila={(fs) => {
                const u = fs[fs.length - 1];
                const p = fs[fs.length - 2] ?? u;
                return { ...u, x: u.x + Math.max(u.x - p.x, 0.5) };
              }}
            />
          ) : null}
          {e.metodo === 'flotador' ? (
            <CampoNumero
              etiqueta="Longitud del tramo recorrido"
              dim="longitudH"
              valor={e.longitudTramo}
              onCambio={(longitudTramo) => set({ ...e, longitudTramo })}
            />
          ) : null}
          {e.metodo === 'volumetrico' ? (
            <CampoNumero
              etiqueta="Volumen del recipiente"
              dim="volumenH"
              valor={e.volumen}
              onCambio={(volumen) => set({ ...e, volumen })}
            />
          ) : null}
          {usaTiempos ? (
            <TablaEditable
              titulo={e.metodo === 'flotador' ? 'Tiempos de recorrido' : 'Tiempos de llenado'}
              columnas={[{ clave: 't', titulo: 'Tiempo', dim: 'tiempo' }]}
              filas={e.tiempos.map((t) => ({ t }))}
              onCambio={(fs) => set({ ...e, tiempos: fs.map((x) => x.t) })}
              minFilas={1}
              nuevaFila={(fs) => ({ t: fs[fs.length - 1]?.t ?? 10 })}
            />
          ) : null}
          {e.metodo === 'vertedero' ? (
            <Grupo titulo="Vertedero">
              <CampoSeleccion
                etiqueta="Tipo"
                valor={w.tipo}
                opciones={VERTEDEROS}
                onCambio={(tipo) => setW({ tipo })}
              />
              <CampoNumero
                etiqueta="Carga H sobre la cresta o el vértice"
                dim="longitudH"
                valor={w.H}
                onCambio={(H) => setW({ H })}
                ayuda="Mídala aguas arriba, a unas 4 H de la cresta."
              />
              {w.tipo === 'triangular' ? (
                <>
                  <CampoNumero
                    etiqueta="Ángulo del vértice θ"
                    dim="angulo"
                    valor={w.theta}
                    onCambio={(theta) => setW({ theta })}
                  />
                  <CampoNumero
                    etiqueta="Coeficiente de descarga Cd"
                    valor={w.Cd}
                    onCambio={(Cd) => setW({ Cd })}
                  />
                </>
              ) : (
                <CampoNumero
                  etiqueta="Ancho de cresta L"
                  dim="longitudH"
                  valor={w.L}
                  onCambio={(L) => setW({ L })}
                />
              )}
              {w.tipo === 'rectangular' ? (
                <CampoSeleccion
                  etiqueta="Contracciones laterales"
                  valor={w.contracciones}
                  opciones={[
                    { valor: 0, texto: 'Sin contracciones (cresta de todo el ancho del canal)' },
                    { valor: 1, texto: 'Una contracción' },
                    { valor: 2, texto: 'Dos contracciones' },
                  ]}
                  onCambio={(contracciones) => setW({ contracciones })}
                />
              ) : null}
            </Grupo>
          ) : null}
        </>
      }
      grafico={usaSeccion ? <SeccionSVG e={e} q={v?.segmentos?.map((s) => s.q)} /> : undefined}
      resumen={
        v ? (
          <TablaResultados
            filas={[
              ['Caudal Q', f(v.Q, 'caudal')],
              ...(v.A !== undefined ? ([['Área mojada A', f(v.A, 'areaH')]] as [string, string][]) : []),
              ...(v.V !== undefined
                ? ([['Velocidad media V', f(v.V, 'velocidad')]] as [string, string][])
                : []),
              ...(v.anchoSuperficial !== undefined
                ? ([['Ancho superficial', f(v.anchoSuperficial, 'longitudH')]] as [string, string][])
                : []),
              ...(v.velocidadSuperficial !== undefined
                ? ([['Velocidad superficial', f(v.velocidadSuperficial, 'velocidad')]] as [string, string][])
                : []),
              ...(v.tiempoMedio !== undefined
                ? ([['Tiempo medio', f(v.tiempoMedio, 'tiempo')]] as [string, string][])
                : []),
            ]}
          />
        ) : null
      }
      extra={
        v?.segmentos ? (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Ancho</th>
                  <th>Área</th>
                  <th>V</th>
                  <th>q</th>
                  <th>% de Q</th>
                </tr>
              </thead>
              <tbody>
                {v.segmentos.map((s, i) => (
                  <tr key={i} className={s.fraccion > 0.1 ? 'no-cumple' : ''}>
                    <td>{i + 1}</td>
                    <td>{f(s.ancho, 'longitudH')}</td>
                    <td>{f(s.area, 'areaH')}</td>
                    <td>{f(s.v, 'velocidad')}</td>
                    <td>{f(s.q, 'caudal')}</td>
                    <td>{formatear(s.fraccion * 100, 1)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null
      }
    />
  );
}
