import {
  calcularInfluencia,
  type ApoyoViga,
  type TrenCargas,
} from '../../../engine/analisis/influencia/influencia';
import { CAMION_DISENO, CARGA_CARRIL, TANDEM_DISENO } from '../../../engine/norma/ccp14/cargas';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { COLORES, GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

interface FilaTramo {
  L: number;
  EI: number;
  apoyoDer: ApoyoViga;
}
interface FilaEje {
  P: number;
  sep: number;
}

export interface EntradaInfluenciaUI {
  apoyoIzq: ApoyoViga;
  tramos: FilaTramo[];
  tipoEfecto: 'reaccion' | 'cortante' | 'momento';
  apoyo: number;
  x: number;
  tren: 'camion' | 'tandem' | 'propio' | 'ninguno';
  ejes: FilaEje[];
  carril: number;
}

export const defecto: EntradaInfluenciaUI = {
  apoyoIzq: 'articulado',
  tramos: [
    { L: 20000, EI: 2e15, apoyoDer: 'articulado' },
    { L: 25000, EI: 2e15, apoyoDer: 'articulado' },
  ],
  tipoEfecto: 'momento',
  apoyo: 2,
  x: 20000,
  tren: 'camion',
  ejes: [
    { P: 100e3, sep: 3000 },
    { P: 100e3, sep: 0 },
  ],
  carril: CARGA_CARRIL.w,
};

const APOYOS = [
  { valor: 'articulado' as const, texto: 'Articulado' },
  { valor: 'empotrado' as const, texto: 'Empotrado' },
  { valor: 'libre' as const, texto: 'Libre (voladizo)' },
];

function tren(e: EntradaInfluenciaUI): TrenCargas | null {
  if (e.tren === 'camion') return CAMION_DISENO;
  if (e.tren === 'tandem') return TANDEM_DISENO;
  if (e.tren === 'ninguno' || e.ejes.length === 0) return null;
  return {
    nombre: 'Tren definido por el usuario',
    cargas: e.ejes.map((q) => q.P),
    separaciones: e.ejes.slice(0, -1).map((q) => q.sep),
  };
}

export default function Influencia({ entradas: e, setEntradas: set }: PropsModulo<EntradaInfluenciaUI>) {
  const { r, errores } = useCalculo(
    () =>
      calcularInfluencia({
        tramos: e.tramos.map((t) => ({ L: t.L, EI: t.EI })),
        apoyos: [e.apoyoIzq, ...e.tramos.map((t) => t.apoyoDer)],
        efecto:
          e.tipoEfecto === 'reaccion'
            ? { tipo: 'reaccion', apoyo: Math.round(e.apoyo) - 1 }
            : { tipo: e.tipoEfecto, x: e.x },
        tren: tren(e),
        carril: e.carril,
      }),
    [e],
  );
  const f = useFormato();
  const { unidad } = usePreferencias();
  const v = r?.valores;
  const dimEf = v?.unidadEfecto === 'momento' ? 'momento' : 'fuerza';
  const uL = unidad('longitud');
  const X = (x: number) => deInterna(x, 'longitud', uL);
  // Ordenadas: adimensionales para fuerzas; para momento, longitud (efecto de una carga unitaria)
  const Y = (y: number) => (dimEf === 'momento' ? deInterna(y, 'longitud', uL) : y);
  const ejesMax =
    (v?.max?.valor ?? 0) <= 0 ? [] : (v!.max!.ejes.filter((q) => q.x >= 0 && q.x <= v.longitud) ?? []);
  const grafico = v ? (
    <GraficoXY
      series={[
        { nombre: 'Línea de influencia', puntos: v.linea.map((p) => [X(p.x), Y(p.y)]), relleno: true },
        {
          nombre: 'Apoyos',
          puntos: v.xApoyos.map((x) => [X(x), 0]),
          marcadores: true,
          color: COLORES[7],
          grosor: 0,
        },
        ...(ejesMax.length
          ? [
              {
                nombre: 'Ejes en la posición del máximo',
                puntos: ejesMax.map((q) => [X(q.x), Y(q.y)] as [number, number]),
                marcadores: true,
                color: COLORES[1],
                grosor: 0,
              },
            ]
          : []),
      ]}
      ejeX={{ titulo: `x (${uL})` }}
      ejeY={{ titulo: dimEf === 'momento' ? `y (${uL})` : 'y' }}
    />
  ) : null;

  const fe = (x: number) => f(x, dimEf);
  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Viga">
            <CampoSeleccion
              etiqueta="Apoyo izquierdo"
              valor={e.apoyoIzq}
              onCambio={(apoyoIzq) => set({ ...e, apoyoIzq })}
              opciones={APOYOS}
            />
          </Grupo>
          <TablaEditable<FilaTramo>
            titulo="Tramos (de izquierda a derecha)"
            columnas={[
              { clave: 'L', titulo: 'Luz', dim: 'longitud' },
              { clave: 'EI', titulo: 'EI', dim: 'rigidezFlexion' },
              { clave: 'apoyoDer', titulo: 'Apoyo derecho', tipo: APOYOS },
            ]}
            filas={e.tramos}
            onCambio={(tramos) => set({ ...e, tramos })}
            nuevaFila={(fs) => ({ ...(fs.at(-1) ?? defecto.tramos[0]) })}
            minFilas={1}
          />
          <Grupo titulo="Efecto">
            <CampoSeleccion
              etiqueta="Efecto"
              valor={e.tipoEfecto}
              onCambio={(tipoEfecto) => set({ ...e, tipoEfecto })}
              opciones={[
                { valor: 'reaccion', texto: 'Reacción vertical en un apoyo' },
                { valor: 'cortante', texto: 'Cortante en una sección' },
                { valor: 'momento', texto: 'Momento en una sección' },
              ]}
            />
            {e.tipoEfecto === 'reaccion' ? (
              <CampoNumero
                etiqueta="Apoyo (1 = extremo izquierdo)"
                valor={e.apoyo}
                onCambio={(apoyo) => set({ ...e, apoyo: Math.round(apoyo) })}
                min={1}
              />
            ) : (
              <CampoNumero
                etiqueta="Abscisa de la sección desde el extremo izquierdo"
                dim="longitud"
                valor={e.x}
                onCambio={(x) => set({ ...e, x })}
                min={0}
              />
            )}
          </Grupo>
          <Grupo titulo="Cargas móviles">
            <CampoSeleccion
              etiqueta="Tren de cargas"
              valor={e.tren}
              onCambio={(t) => set({ ...e, tren: t })}
              opciones={[
                { valor: 'camion', texto: 'Camión de diseño CCP-14 (40-160-160 kN)' },
                { valor: 'tandem', texto: 'Tándem de diseño CCP-14 (2 × 125 kN)' },
                { valor: 'propio', texto: 'Definido por el usuario' },
                { valor: 'ninguno', texto: 'Ninguno' },
              ]}
            />
            <CampoNumero
              etiqueta="Carga distribuida de carril (CCP-14: 10.3 kN/m)"
              dim="fuerzaPorLongitud"
              valor={e.carril}
              onCambio={(carril) => set({ ...e, carril })}
              min={0}
            />
          </Grupo>
          {e.tren === 'propio' && (
            <TablaEditable<FilaEje>
              titulo="Ejes (en orden de avance; la última separación no se usa)"
              columnas={[
                { clave: 'P', titulo: 'Carga', dim: 'fuerza' },
                { clave: 'sep', titulo: 'Separación al siguiente', dim: 'longitud' },
              ]}
              filas={e.ejes}
              onCambio={(ejes) => set({ ...e, ejes })}
              nuevaFila={() => ({ P: 100e3, sep: 3000 })}
              minFilas={1}
            />
          )}
          <p className="ayuda">
            Las cargas del tren no incluyen la amplificación dinámica (CCP-14 3.6.2) ni la combinación de
            3.6.1.3.1; súmelas según el caso. La separación variable del camión se recorre cada 100 mm.
          </p>
        </>
      }
      grafico={grafico}
      resultado={r}
      errores={errores}
      datosEntrada={[
        ['Apoyos', [e.apoyoIzq, ...e.tramos.map((t) => t.apoyoDer)].join(', ')],
        ['Tramos', e.tramos.map((t) => `${f(t.L, 'longitud')} (EI ${f(t.EI, 'rigidezFlexion')})`).join('; ')],
        [
          'Efecto',
          e.tipoEfecto === 'reaccion'
            ? `Reacción en el apoyo ${e.apoyo}`
            : `${e.tipoEfecto === 'momento' ? 'Momento' : 'Cortante'} en x = ${f(e.x, 'longitud')}`,
        ],
        ['Tren', tren(e)?.nombre ?? 'Ninguno'],
        ['Carga de carril', f(e.carril, 'fuerzaPorLongitud')],
      ]}
      resumen={
        v ? (
          <section>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Carga</th>
                  <th className="n">Máximo positivo</th>
                  <th className="n">Máximo negativo</th>
                </tr>
              </thead>
              <tbody>
                {v.max && v.min && (
                  <tr>
                    <td>{tren(e)?.nombre}</td>
                    <td className="n">{fe(v.max.valor)}</td>
                    <td className="n">{fe(v.min.valor)}</td>
                  </tr>
                )}
                {e.carril > 0 && (
                  <tr>
                    <td>Carril ({f(e.carril, 'fuerzaPorLongitud')})</td>
                    <td className="n">{fe(v.carril.positivo)}</td>
                    <td className="n">{fe(v.carril.negativo)}</td>
                  </tr>
                )}
                {v.max && v.min && e.carril > 0 && (
                  <tr>
                    <td>
                      <strong>Tren + carril</strong>
                    </td>
                    <td className="n">
                      <strong>{fe(v.max.valor + v.carril.positivo)}</strong>
                    </td>
                    <td className="n">
                      <strong>{fe(v.min.valor + v.carril.negativo)}</strong>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {v.max && v.max.valor === 0 && v.min && v.min.valor < 0 && (
              <p className="ayuda">
                La línea de influencia no tiene ordenadas positivas: el tren solo produce efecto negativo.
              </p>
            )}
            {v.max && v.max.valor > 0 && (
              <>
                <h3>Posición del tren para el máximo positivo</h3>
                <p>
                  Avance hacia la {v.max.sentido}
                  {v.max.separacion.length > 0 &&
                    `; separaciones ${v.max.separacion.map((s) => f(s, 'longitud')).join(', ')}`}
                  .
                </p>
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Eje</th>
                      <th className="n">x ({uL})</th>
                      <th className="n">P ({unidad('fuerza')})</th>
                      <th className="n">Ordenada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.max.ejes.map((q, k) => (
                      <tr key={k}>
                        <td>{k + 1}</td>
                        <td className="n">{formatear(X(q.x))}</td>
                        <td className="n">{formatear(deInterna(q.P, 'fuerza', unidad('fuerza')))}</td>
                        <td className="n">{formatear(Y(q.y), 4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>
        ) : null
      }
    />
  );
}
