import { calcularVigaH, type CargaH, type TipoApoyoH } from '../../../engine/analisis/hiperestaticas/vigaH';
import { deInterna } from '../../../engine/units';
import { COLORES, GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

interface FilaNudo {
  tipo: TipoApoyoH;
  k: number;
  asentamiento: number;
}
interface FilaTramo {
  L: number;
  EI: number;
}
interface FilaDistribuida {
  x1: number;
  x2: number;
  w1: number;
  w2: number;
}
interface FilaPuntual {
  x: number;
  P: number;
}
interface FilaMomento {
  x: number;
  M: number;
}

export interface EntradaVigaHUI {
  tramos: FilaTramo[];
  nudos: FilaNudo[];
  distribuidas: FilaDistribuida[];
  puntuales: FilaPuntual[];
  momentos: FilaMomento[];
}

export const defecto: EntradaVigaHUI = {
  tramos: [
    { L: 6000, EI: 4e13 },
    { L: 5000, EI: 4e13 },
  ],
  nudos: [
    { tipo: 'empotrado', k: 0, asentamiento: 0 },
    { tipo: 'articulado', k: 0, asentamiento: 0 },
    { tipo: 'resorte', k: 5000, asentamiento: 0 },
  ],
  distribuidas: [{ x1: 0, x2: 11000, w1: 20, w2: 20 }],
  puntuales: [{ x: 8500, P: 50e3 }],
  momentos: [],
};

const TIPOS_APOYO = [
  { valor: 'articulado', texto: 'Articulado' },
  { valor: 'empotrado', texto: 'Empotrado' },
  { valor: 'resorte', texto: 'Resorte vertical' },
  { valor: 'libre', texto: 'Libre' },
];
function aCargas(e: EntradaVigaHUI): CargaH[] {
  return [
    ...e.distribuidas.map((c) => ({ tipo: 'distribuida' as const, ...c })),
    ...e.puntuales.map((c) => ({ tipo: 'puntual' as const, ...c })),
    ...e.momentos.map((c) => ({ tipo: 'momento' as const, ...c })),
  ];
}

/** Ajusta el número de nudos al número de tramos + 1. */
function nudosAjustados(e: EntradaVigaHUI): FilaNudo[] {
  const n = e.tramos.length + 1;
  const ns = e.nudos.slice(0, n);
  while (ns.length < n) ns.push({ tipo: 'articulado', k: 0, asentamiento: 0 });
  return ns;
}

export default function VigasHiperestaticas({ entradas: e, setEntradas: set }: PropsModulo<EntradaVigaHUI>) {
  const nudos = nudosAjustados(e);
  const { r, errores } = useCalculo(
    () =>
      calcularVigaH({
        tramos: e.tramos,
        apoyos: nudos.map((a) => ({ tipo: a.tipo, k: a.k, asentamiento: a.asentamiento })),
        cargas: aCargas(e),
      }),
    [e],
  );
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uL = unidad('longitud');
  const uM = unidad('momento');
  const uF = unidad('fuerza');
  const uD = unidad('longitudSeccion');
  const X = (x: number) => deInterna(x, 'longitud', uL);
  const v = r?.valores;
  const apoyosSerie = v
    ? {
        nombre: 'Apoyos',
        puntos: v.xs.filter((_, k) => nudos[k].tipo !== 'libre').map((x) => [X(x), 0] as [number, number]),
        marcadores: true,
        grosor: 0,
        color: COLORES[7],
      }
    : null;
  const grafico = v ? (
    <>
      <GraficoXY
        series={[
          {
            nombre: 'Momento flector',
            puntos: v.diagrama.map((p) => [X(p.x), deInterna(p.M, 'momento', uM)]),
            relleno: true,
          },
          apoyosSerie!,
        ]}
        ejeX={{ titulo: `x (${uL})` }}
        ejeY={{ titulo: `M (${uM}), positivo tracción abajo`, invertido: true }}
      />
      <GraficoXY
        series={[
          {
            nombre: 'Cortante',
            puntos: v.diagrama.map((p) => [X(p.x), deInterna(p.V, 'fuerza', uF)]),
            relleno: true,
            color: COLORES[2],
          },
          apoyosSerie!,
        ]}
        ejeX={{ titulo: `x (${uL})` }}
        ejeY={{ titulo: `V (${uF})` }}
      />
      <GraficoXY
        series={[
          {
            nombre: 'Elástica',
            puntos: v.diagrama.map((p) => [X(p.x), deInterna(p.v, 'longitudSeccion', uD)]),
            color: COLORES[4],
          },
          apoyosSerie!,
        ]}
        ejeX={{ titulo: `x (${uL})` }}
        ejeY={{ titulo: `Deflexión (${uD}), positiva hacia arriba` }}
      />
    </>
  ) : null;

  return (
    <ModuloLayout
      entradas={
        <>
          <TablaEditable<FilaTramo>
            titulo="Tramos (de izquierda a derecha)"
            columnas={[
              { clave: 'L', titulo: 'Luz', dim: 'longitud' },
              { clave: 'EI', titulo: 'EI', dim: 'rigidezFlexion' },
            ]}
            filas={e.tramos}
            onCambio={(tramos) => set({ ...e, tramos, nudos: nudosAjustados({ ...e, tramos }) })}
            nuevaFila={(fs) => ({ ...(fs.at(-1) ?? defecto.tramos[0]) })}
            minFilas={1}
          />
          <TablaEditable<FilaNudo>
            titulo="Apoyos en los nudos (nudo 1 = extremo izquierdo)"
            columnas={[
              { clave: 'tipo', titulo: 'Tipo', tipo: TIPOS_APOYO },
              { clave: 'k', titulo: 'k resorte', dim: 'rigidezResorte' },
              { clave: 'asentamiento', titulo: 'Asentamiento ↓', dim: 'longitudSeccion' },
            ]}
            filas={nudos}
            onCambio={(ns) => set({ ...e, nudos: ns })}
            minFilas={nudos.length}
          />
          <TablaEditable<FilaDistribuida>
            titulo="Cargas distribuidas (hacia abajo positivas; abscisas desde el extremo izquierdo)"
            columnas={[
              { clave: 'x1', titulo: 'x1', dim: 'longitud' },
              { clave: 'x2', titulo: 'x2', dim: 'longitud' },
              { clave: 'w1', titulo: 'w en x1', dim: 'fuerzaPorLongitud' },
              { clave: 'w2', titulo: 'w en x2', dim: 'fuerzaPorLongitud' },
            ]}
            filas={e.distribuidas}
            onCambio={(distribuidas) => set({ ...e, distribuidas })}
            nuevaFila={() => ({ x1: 0, x2: 1000, w1: 10, w2: 10 })}
          />
          <TablaEditable<FilaPuntual>
            titulo="Cargas puntuales (hacia abajo positivas)"
            columnas={[
              { clave: 'x', titulo: 'x', dim: 'longitud' },
              { clave: 'P', titulo: 'P', dim: 'fuerza' },
            ]}
            filas={e.puntuales}
            onCambio={(puntuales) => set({ ...e, puntuales })}
            nuevaFila={() => ({ x: 0, P: 10e3 })}
          />
          <TablaEditable<FilaMomento>
            titulo="Momentos concentrados (horarios positivos)"
            columnas={[
              { clave: 'x', titulo: 'x', dim: 'longitud' },
              { clave: 'M', titulo: 'M', dim: 'momento' },
            ]}
            filas={e.momentos}
            onCambio={(momentos) => set({ ...e, momentos })}
            nuevaFila={() => ({ x: 0, M: 10e6 })}
          />
          <p className="ayuda">
            El asentamiento (hacia abajo) solo aplica a apoyos articulados o empotrados; el resorte vertical
            usa la rigidez k. Se resuelve por el método de las fuerzas y se comprueba con el método de
            rigidez.
          </p>
        </>
      }
      grafico={grafico}
      resultado={r}
      errores={errores}
      datosEntrada={[
        ['Tramos', e.tramos.map((t) => `${f(t.L, 'longitud')} (EI ${f(t.EI, 'rigidezFlexion')})`).join('; ')],
        [
          'Apoyos',
          nudos
            .map(
              (a, k) =>
                `${k + 1}: ${a.tipo}${a.tipo === 'resorte' ? ` k = ${f(a.k, 'rigidezResorte')}` : ''}${a.asentamiento && a.tipo !== 'resorte' && a.tipo !== 'libre' ? `, Δ = ${f(a.asentamiento, 'longitudSeccion')}` : ''}`,
            )
            .join('; '),
        ],
        [
          'Cargas',
          [
            ...e.distribuidas.map(
              (c) =>
                `w ${f(c.w1, 'fuerzaPorLongitud')}–${f(c.w2, 'fuerzaPorLongitud')} de ${f(c.x1, 'longitud')} a ${f(c.x2, 'longitud')}`,
            ),
            ...e.puntuales.map((c) => `P ${f(c.P, 'fuerza')} en ${f(c.x, 'longitud')}`),
            ...e.momentos.map((c) => `M ${f(c.M, 'momento')} en ${f(c.x, 'longitud')}`),
          ].join('; ') || 'Ninguna',
        ],
      ]}
      resumen={
        v ? (
          <section>
            <p className="resultado-principal">Grado de indeterminación: {v.grado}</p>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nudo</th>
                  <th className="n">Reacción vertical ↑</th>
                  <th className="n">Momento de reacción ↺</th>
                </tr>
              </thead>
              <tbody>
                {v.reacciones.map((x) => (
                  <tr key={x.nodo}>
                    <td>{x.nodo + 1}</td>
                    <td className="n">{f(x.R, 'fuerza')}</td>
                    <td className="n">{nudos[x.nodo].tipo === 'empotrado' ? f(x.M, 'momento') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="tabla">
              <tbody>
                <tr>
                  <td>Momento positivo máximo</td>
                  <td className="n">
                    {f(v.Mmax.M, 'momento')} en x = {f(v.Mmax.x, 'longitud')}
                  </td>
                </tr>
                <tr>
                  <td>Momento negativo máximo</td>
                  <td className="n">
                    {f(v.Mmin.M, 'momento')} en x = {f(v.Mmin.x, 'longitud')}
                  </td>
                </tr>
                <tr>
                  <td>Deflexión máxima</td>
                  <td className="n">
                    {f(v.vMax.v, 'longitudSeccion')} en x = {f(v.vMax.x, 'longitud')}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        ) : null
      }
    />
  );
}
