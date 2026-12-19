import { useState } from 'react';
import {
  calcularCross,
  calcularKani,
  calcularPendienteDeflexion,
  calcularTresMomentos,
} from '../../../engine/analisis/clasicos/metodos';
import type { ApoyoClasico, CargaClasica, ModeloClasico } from '../../../engine/analisis/clasicos/modelo';
import { deInterna, formatear } from '../../../engine/units';
import { CampoSeleccion } from '../../componentes/Campos';
import { ModuloLayout, useCalculo } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

export type Metodo = 'cross' | 'kani' | 'pendiente' | 'tres';

interface FilaNodo {
  x: number;
  y: number;
  apoyo: ApoyoClasico;
  M: number;
  /** Asentamiento hacia abajo (mm). */
  asentamiento: number;
}
interface FilaBarra {
  i: number;
  j: number;
  EI: number;
}
interface FilaCarga {
  barra: number;
  tipo: 'uniforme' | 'puntual' | 'momento';
  w: number;
  P: number;
  M: number;
  a: number;
  b: number;
}

export interface EntradaClasicos {
  nodos: FilaNodo[];
  barras: FilaBarra[];
  cargas: FilaCarga[];
}

export const defectoClasicos: EntradaClasicos = {
  nodos: [
    { x: 0, y: 0, apoyo: 'empotrado', M: 0, asentamiento: 0 },
    { x: 6000, y: 0, apoyo: 'articulado', M: 0, asentamiento: 0 },
    { x: 11000, y: 0, apoyo: 'articulado', M: 0, asentamiento: 0 },
    { x: 13000, y: 0, apoyo: 'libre', M: 0, asentamiento: 0 },
  ],
  barras: [
    { i: 1, j: 2, EI: 50e12 },
    { i: 2, j: 3, EI: 50e12 },
    { i: 3, j: 4, EI: 50e12 },
  ],
  cargas: [
    { barra: 1, tipo: 'uniforme', w: 20, P: 0, M: 0, a: 0, b: 6000 },
    { barra: 2, tipo: 'puntual', w: 0, P: 60e3, M: 0, a: 2500, b: 0 },
    { barra: 3, tipo: 'uniforme', w: 20, P: 0, M: 0, a: 0, b: 2000 },
  ],
};

function aModelo(e: EntradaClasicos): ModeloClasico {
  return {
    nodos: e.nodos.map((p) => ({
      x: p.x,
      y: p.y,
      apoyo: p.apoyo,
      M: p.M,
      asentamiento: p.asentamiento ?? 0,
    })),
    barras: e.barras.map((b, k) => ({
      i: Math.round(b.i) - 1,
      j: Math.round(b.j) - 1,
      EI: b.EI,
      cargas: e.cargas
        .filter((c) => Math.round(c.barra) === k + 1)
        .map((c): CargaClasica =>
          c.tipo === 'uniforme'
            ? { tipo: 'uniforme', w: c.w, a: c.a, b: c.b }
            : c.tipo === 'puntual'
              ? { tipo: 'puntual', P: c.P, a: c.a }
              : { tipo: 'momento', M: c.M, a: c.a },
        ),
    })),
  };
}

function Dibujo({
  e,
  diag,
  datos,
}: {
  e: EntradaClasicos;
  diag: 'M' | 'V';
  datos: { x: number; M: number; V: number }[][] | null;
}) {
  const xs = e.nodos.map((p) => p.x);
  const ys = e.nodos.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0, 1);
  const W = 600;
  const H = 360;
  const pad = 60;
  const esc = Math.min(
    (W - 2 * pad) / Math.max(x1 - x0, span * 0.3),
    (H - 2 * pad) / Math.max(y1 - y0, span * 0.3),
  );
  const X = (x: number) => (W - (x1 - x0) * esc) / 2 + (x - x0) * esc;
  const Y = (y: number) => (H + (y1 - y0) * esc) / 2 - (y - y0) * esc;
  const vmax = datos ? Math.max(1e-9, ...datos.flat().map((p) => Math.abs(diag === 'M' ? p.M : p.V))) : 1;
  const k = (0.15 * span) / vmax;
  const color = diag === 'M' ? '#d1495b' : '#2e9e6a';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="esquema" role="img" aria-label="Modelo y diagrama">
      {e.barras.map((b, q) => {
        const a = e.nodos[Math.round(b.i) - 1];
        const c = e.nodos[Math.round(b.j) - 1];
        if (!a || !c) return null;
        const L = Math.hypot(c.x - a.x, c.y - a.y) || 1;
        const cs = (c.x - a.x) / L;
        const sn = (c.y - a.y) / L;
        const d = datos?.[q];
        const path = d
          ? `M${X(a.x)},${Y(a.y)}` +
            d
              .map((p) => {
                const val = diag === 'M' ? -p.M : p.V;
                return `L${X(a.x + cs * p.x - sn * val * k).toFixed(1)},${Y(a.y + sn * p.x + cs * val * k).toFixed(1)}`;
              })
              .join('') +
            `L${X(c.x)},${Y(c.y)}Z`
          : '';
        return (
          <g key={q}>
            <line x1={X(a.x)} y1={Y(a.y)} x2={X(c.x)} y2={Y(c.y)} className="svg-linea" strokeWidth={3.5} />
            {path && <path d={path} fill={color} fillOpacity={0.15} stroke={color} strokeWidth={2} />}
            <text
              x={(X(a.x) + X(c.x)) / 2 + 6}
              y={(Y(a.y) + Y(c.y)) / 2 - 8}
              className="svg-texto"
              fontSize={11}
            >
              B{q + 1}
            </text>
          </g>
        );
      })}
      {e.nodos.map((p, q) => (
        <g key={q}>
          {p.apoyo === 'empotrado' ? (
            <rect x={X(p.x) - 4} y={Y(p.y) - 12} width={8} height={24} className="svg-concreto" />
          ) : p.apoyo === 'articulado' ? (
            <path d={`M${X(p.x)},${Y(p.y) + 3}l-9,15h18z`} className="svg-concreto" />
          ) : null}
          <circle cx={X(p.x)} cy={Y(p.y)} r={3.5} className="svg-barra" />
          <text x={X(p.x) + 6} y={Y(p.y) + 28} className="svg-texto" fontSize={11}>
            {q + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function VistaClasicos({
  entradas: e,
  setEntradas: set,
  metodo,
}: PropsModulo<EntradaClasicos> & { metodo: Metodo }) {
  const calc = {
    cross: calcularCross,
    kani: calcularKani,
    pendiente: calcularPendienteDeflexion,
    tres: calcularTresMomentos,
  }[metodo];
  const { r, errores } = useCalculo(() => calc(aModelo(e)), [e, metodo]);
  const [diag, setDiag] = useState<'M' | 'V'>('M');
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uF = unidad('fuerza');
  const fm = (v: number) => formatear(deInterna(v, 'momento', uM));
  const v = r?.valores;

  const grafico = (
    <>
      <CampoSeleccion
        etiqueta="Diagrama"
        valor={diag}
        onCambio={setDiag}
        opciones={[
          { valor: 'M', texto: 'Momento flector (lado traccionado)' },
          { valor: 'V', texto: 'Cortante' },
        ]}
      />
      <Dibujo e={e} diag={diag} datos={v ? v.barras.map((b) => b.diagrama) : null} />
    </>
  );

  return (
    <ModuloLayout
      entradas={
        <>
          <TablaEditable<FilaNodo>
            titulo="Nudos"
            columnas={[
              { clave: 'x', titulo: 'x', dim: 'longitud' },
              { clave: 'y', titulo: 'y', dim: 'longitud' },
              {
                clave: 'apoyo',
                titulo: 'Condición',
                tipo: [
                  { valor: 'nudo', texto: 'Nudo libre de girar' },
                  { valor: 'articulado', texto: 'Apoyo articulado' },
                  { valor: 'empotrado', texto: 'Empotramiento' },
                  { valor: 'libre', texto: 'Extremo de voladizo' },
                ],
              },
              { clave: 'M', titulo: 'Momento externo (horario +)', dim: 'momento' },
              { clave: 'asentamiento', titulo: 'Asentamiento (↓ +)', dim: 'longitudSeccion' },
            ]}
            filas={e.nodos}
            onCambio={(nodos) => set({ ...e, nodos })}
            nuevaFila={(fs) => ({
              ...(fs[fs.length - 1] ?? { x: 0, y: 0, apoyo: 'articulado', M: 0, asentamiento: 0 }),
              x: (fs[fs.length - 1]?.x ?? 0) + 5000,
            })}
            minFilas={2}
          />
          <TablaEditable<FilaBarra>
            titulo="Barras"
            columnas={[
              { clave: 'i', titulo: 'Nudo i' },
              { clave: 'j', titulo: 'Nudo j' },
              { clave: 'EI', titulo: 'EI', dim: 'rigidezFlexion' },
            ]}
            filas={e.barras}
            onCambio={(barras) => set({ ...e, barras })}
            nuevaFila={(fs) => ({ i: fs.length + 1, j: fs.length + 2, EI: fs[fs.length - 1]?.EI ?? 50e12 })}
            minFilas={1}
          />
          <TablaEditable<FilaCarga>
            titulo="Cargas en barras (perpendiculares, + hacia abajo en barras horizontales)"
            columnas={[
              { clave: 'barra', titulo: 'Barra' },
              {
                clave: 'tipo',
                titulo: 'Tipo',
                tipo: [
                  { valor: 'uniforme', texto: 'Uniforme w' },
                  { valor: 'puntual', texto: 'Puntual P' },
                  { valor: 'momento', texto: 'Momento M (horario +)' },
                ],
              },
              { clave: 'w', titulo: 'w', dim: 'fuerzaPorLongitud' },
              { clave: 'P', titulo: 'P', dim: 'fuerza' },
              { clave: 'M', titulo: 'M', dim: 'momento' },
              { clave: 'a', titulo: 'a desde i', dim: 'longitud' },
              { clave: 'b', titulo: 'b (fin de la uniforme)', dim: 'longitud' },
            ]}
            filas={e.cargas}
            onCambio={(cargas) => set({ ...e, cargas })}
            nuevaFila={() => ({ barra: 1, tipo: 'uniforme', w: 10, P: 0, M: 0, a: 0, b: 5000 })}
          />
          <p className="ayuda">
            Método sin desplazamiento lateral de los nudos: en pórticos que pueden desplazarse use el módulo
            de pórticos por rigidez. Cada carga usa la columna de su tipo (w, P o M).
          </p>
        </>
      }
      grafico={grafico}
      resultado={r}
      errores={errores}
      datosEntrada={[
        [
          'Nudos',
          e.nodos
            .map(
              (p, k) => `${k + 1}: (${formatear(p.x / 1000, 2)}; ${formatear(p.y / 1000, 2)}) m, ${p.apoyo}`,
            )
            .join(' · '),
        ],
        [
          'Barras',
          e.barras.map((b, k) => `B${k + 1}: ${b.i}→${b.j}, EI = ${formatear(b.EI / 1e9)} kN·m²`).join(' · '),
        ],
        [
          'Cargas',
          e.cargas
            .map(
              (c) =>
                `B${c.barra}: ${c.tipo === 'uniforme' ? `w = ${formatear(c.w)} kN/m` : c.tipo === 'puntual' ? `P = ${formatear(c.P / 1e3)} kN` : `M = ${formatear(c.M / 1e6)} kN·m`} (a = ${formatear(c.a / 1000, 2)} m)`,
            )
            .join(' · ') || 'Ninguna',
        ],
      ]}
      resumen={
        v ? (
          <section>
            <h3>Factores de distribución y momentos de empotramiento</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Nudo</th>
                    <th>Barra</th>
                    <th className="n">FD</th>
                    <th className="n">MEP ({uM})</th>
                    <th className="n">M final ({uM})</th>
                  </tr>
                </thead>
                <tbody>
                  {v.extremos.map((x, q) => (
                    <tr key={q}>
                      <td>{x.nodo + 1}</td>
                      <td>
                        B{x.barra + 1} ({x.nodo + 1}→{x.lejano + 1})
                      </td>
                      <td className="n">{formatear(x.FD, 4)}</td>
                      <td className="n">{fm(x.MEP)}</td>
                      <td className="n">{fm(v.momentos[x.barra][x.extremo === 'i' ? 0 : 1])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {v.iteraciones.length > 0 && (
              <>
                <h3>
                  {metodo === 'cross' ? 'Distribución y transporte' : 'Momentos de giro por ciclo'} (
                  {v.ciclos} ciclos
                  {v.iteraciones.length > 25 ? '; se muestran los primeros y el final' : ''})
                </h3>
                <div className="tabla-scroll">
                  <table className="tabla">
                    <thead>
                      <tr>
                        <th>Paso</th>
                        {v.extremos.map((x, q) => (
                          <th key={q} className="n">
                            {x.nodo + 1}-{x.lejano + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(v.iteraciones.length > 25
                        ? [...v.iteraciones.slice(0, 20), ...v.iteraciones.slice(-3)]
                        : v.iteraciones
                      ).map((it, q) => (
                        <tr key={q}>
                          <td>{it.etiqueta}</td>
                          {it.valores.map((x, s) => (
                            <td key={s} className="n">
                              {Math.abs(x) < 1 ? '0' : fm(x)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {v.reacciones && (
              <p className="ayuda">
                Reacciones verticales:{' '}
                {v.reacciones
                  .map((R, k) => `${k + 1}: ${formatear(deInterna(R, 'fuerza', uF))} ${uF}`)
                  .join(' · ')}
              </p>
            )}
          </section>
        ) : null
      }
    />
  );
}
