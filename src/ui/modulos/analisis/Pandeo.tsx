import {
  calcularPandeo,
  esfuerzoCritico,
  type EjePandeo,
  type Extremos,
} from '../../../engine/analisis/pandeo/pandeo';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { COLORES, GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import type { PropsModulo } from '../../tipos';

export interface EntradaPandeoUI {
  E: number;
  A: number;
  fy: number;
  FS: number;
  P: number;
  x: EjePandeo;
  y: EjePandeo;
}

export const defecto: EntradaPandeoUI = {
  E: 200000,
  A: 4000,
  fy: 250,
  FS: 2,
  P: 150e3,
  x: { I: 30e6, L: 6000, extremos: 'articulada-articulada', K: 1 },
  y: { I: 6e6, L: 3000, extremos: 'articulada-articulada', K: 1 },
};

const EXTREMOS: { valor: Extremos; texto: string }[] = [
  { valor: 'articulada-articulada', texto: 'Articulada – articulada (K = 1)' },
  { valor: 'empotrada-libre', texto: 'Empotrada – libre (K = 2)' },
  { valor: 'empotrada-articulada', texto: 'Empotrada – articulada (K = 0.699)' },
  { valor: 'empotrada-empotrada', texto: 'Empotrada – empotrada (K = 0.5)' },
  { valor: 'personalizado', texto: 'K definido por el usuario' },
];

function CamposEje({
  titulo,
  eje,
  onCambio,
}: {
  titulo: string;
  eje: EjePandeo;
  onCambio: (e: EjePandeo) => void;
}) {
  return (
    <Grupo titulo={titulo}>
      <CampoNumero
        etiqueta="Inercia I"
        dim="inercia"
        valor={eje.I}
        onCambio={(I) => onCambio({ ...eje, I })}
      />
      <CampoNumero
        etiqueta="Longitud no arriostrada L"
        dim="longitud"
        valor={eje.L}
        onCambio={(L) => onCambio({ ...eje, L })}
      />
      <CampoSeleccion
        etiqueta="Condición de extremos"
        valor={eje.extremos}
        onCambio={(extremos) => onCambio({ ...eje, extremos })}
        opciones={EXTREMOS}
      />
      {eje.extremos === 'personalizado' && (
        <CampoNumero etiqueta="K" valor={eje.K} onCambio={(K) => onCambio({ ...eje, K })} />
      )}
    </Grupo>
  );
}

export default function Pandeo({ entradas: e, setEntradas: set }: PropsModulo<EntradaPandeoUI>) {
  const { r, errores } = useCalculo(
    () =>
      calcularPandeo({
        E: e.E,
        A: e.A,
        fy: e.fy,
        FS: e.FS,
        P: e.P,
        ejes: [
          { nombre: 'x', eje: e.x },
          { nombre: 'y', eje: e.y },
        ],
      }),
    [e],
  );
  const f = useFormato();
  const v = r?.valores;
  const lmax = v ? Math.max(200, ...v.ejes.map((x) => x.esbeltez * 1.2)) : 200;
  const curva = (modo: 'Euler' | 'todo'): [number, number][] => {
    const pts: [number, number][] = [];
    for (let k = 1; k <= 200; k++) {
      const l = (lmax * k) / 200;
      const s = modo === 'Euler' ? (Math.PI ** 2 * e.E) / l ** 2 : esfuerzoCritico(e.E, e.fy, l).sigma;
      if (s <= e.fy * 1.6) pts.push([l, s]);
    }
    return pts;
  };
  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Material y sección">
            <CampoNumero
              etiqueta="Módulo de elasticidad E"
              dim="esfuerzo"
              valor={e.E}
              onCambio={(E) => set({ ...e, E })}
            />
            <CampoNumero
              etiqueta="Esfuerzo de fluencia fy"
              dim="esfuerzo"
              valor={e.fy}
              onCambio={(fy) => set({ ...e, fy })}
            />
            <CampoNumero etiqueta="Área A" dim="area" valor={e.A} onCambio={(A) => set({ ...e, A })} />
          </Grupo>
          <CamposEje titulo="Pandeo alrededor del eje x" eje={e.x} onCambio={(x) => set({ ...e, x })} />
          <CamposEje titulo="Pandeo alrededor del eje y" eje={e.y} onCambio={(y) => set({ ...e, y })} />
          <Grupo titulo="Carga">
            <CampoNumero
              etiqueta="Factor de seguridad (0 = comparar con la carga crítica)"
              valor={e.FS}
              onCambio={(FS) => set({ ...e, FS })}
              min={0}
            />
            <CampoNumero
              etiqueta="Carga axial de compresión a verificar (0 = no verificar)"
              dim="fuerza"
              valor={e.P}
              onCambio={(P) => set({ ...e, P })}
              min={0}
            />
          </Grupo>
          <p className="ayuda">
            Módulo de mecánica de materiales. Para diseñar columnas de acero según la NSR-10 use el módulo del
            Título F.
          </p>
        </>
      }
      grafico={
        v ? (
          <GraficoXY
            series={[
              { nombre: 'Euler', puntos: curva('Euler'), discontinua: true, color: COLORES[7] },
              { nombre: 'Curva de diseño (Johnson + Euler)', puntos: curva('todo') },
              {
                nombre: 'Ejes de la columna',
                puntos: v.ejes.map((x) => [x.esbeltez, x.sigmaCr] as [number, number]),
                marcadores: true,
                grosor: 0,
                color: COLORES[2],
              },
            ]}
            ejeX={{ titulo: 'Esbeltez KL/r', min: 0 }}
            ejeY={{ titulo: 'σcr (MPa)', min: 0 }}
          />
        ) : null
      }
      resultado={r}
      errores={errores}
      datosEntrada={[
        ['E, fy, A', `${f(e.E, 'esfuerzo')}, ${f(e.fy, 'esfuerzo')}, ${f(e.A, 'area')}`],
        ['Eje x', `I = ${f(e.x.I, 'inercia')}, L = ${f(e.x.L, 'longitud')}, ${e.x.extremos}`],
        ['Eje y', `I = ${f(e.y.I, 'inercia')}, L = ${f(e.y.L, 'longitud')}, ${e.y.extremos}`],
        ['FS, P', `${e.FS}, ${f(e.P, 'fuerza')}`],
      ]}
      resumen={
        v ? (
          <table className="tabla">
            <thead>
              <tr>
                <th>Eje</th>
                <th className="n">K</th>
                <th className="n">KL/r</th>
                <th className="n">σcr</th>
                <th>Régimen</th>
                <th className="n">P crítica</th>
              </tr>
            </thead>
            <tbody>
              {v.ejes.map((x) => (
                <tr key={x.nombre} className={x === v.gobierna ? 'fila-destacada' : undefined}>
                  <td>{x.nombre}</td>
                  <td className="n">{x.K}</td>
                  <td className="n">{x.esbeltez.toFixed(1)}</td>
                  <td className="n">{f(x.sigmaCr, 'esfuerzo')}</td>
                  <td>{x.modo}</td>
                  <td className="n">{f(x.Pcrit, 'fuerza')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null
      }
    />
  );
}
