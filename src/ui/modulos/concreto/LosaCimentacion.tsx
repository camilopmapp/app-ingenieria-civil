import { useState } from 'react';
import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularLosaCimentacion,
  losaCimentacionPorDefecto,
  type ColumnaLosa,
  type EntradaLosaCimentacion,
  type ValoresLosaCimentacion,
} from '../../../engine/concreto/zapatas/losaCimentacion';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaLosaCimentacion;
export const defecto: E = losaCimentacionPorDefecto;

function Planta({ e, v, franja }: { e: E; v: ValoresLosaCimentacion; franja: number }) {
  const W = 340;
  const esc = (W - 40) / Math.max(e.Lx, e.Ly);
  const w = e.Lx * esc;
  const hh = e.Ly * esc;
  const x0 = (W - w) / 2;
  const y0 = 16;
  const X = (x: number) => x0 + x * esc;
  const Y = (y: number) => y0 + hh - y * esc;
  const f = v.franjas[franja];
  // Límites de la franja seleccionada
  const lineas = v.franjas.filter((g) => g.direccion === f?.direccion).map((g) => g.linea);
  const j = f ? lineas.indexOf(f.linea) : -1;
  const ancho = f?.direccion === 'x' ? e.Ly : e.Lx;
  const a = j <= 0 ? 0 : (lineas[j - 1] + lineas[j]) / 2;
  const b = j < 0 || j === lineas.length - 1 ? ancho : (lineas[j] + lineas[j + 1]) / 2;
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${hh + 56}`} role="img" aria-label="Planta de la losa de cimentación">
        <rect x={x0} y={y0} width={w} height={hh} className="svg-concreto" />
        {f ? (
          f.direccion === 'x' ? (
            <rect x={x0} y={Y(b)} width={w} height={(b - a) * esc} fill="#e9a03b" opacity={0.3} />
          ) : (
            <rect x={X(a)} y={y0} width={(b - a) * esc} height={hh} fill="#e9a03b" opacity={0.3} />
          )
        ) : null}
        {e.columnas.map((c, k) => {
          const p = v.punzonamiento[k];
          const mal = p && p.vu > p.phiVc;
          return (
            <g key={k}>
              <rect
                x={X(c.x - c.cx / 2)}
                y={Y(c.y + c.cy / 2)}
                width={c.cx * esc}
                height={c.cy * esc}
                fill={mal ? '#d1495b' : '#555'}
              />
              <text x={X(c.x) + 6} y={Y(c.y) - 6} className="svg-texto" style={{ fontSize: 10 }}>
                {k + 1}
              </text>
            </g>
          );
        })}
        <text x={W / 2} y={y0 + hh + 18} textAnchor="middle" className="svg-texto">
          {formatear(e.Lx / 1000, 2)} × {formatear(e.Ly / 1000, 2)} m · q servicio{' '}
          {formatear(v.qmin * 1e3, 1)} a {formatear(v.qmax * 1e3, 1)} kPa
        </text>
        <text x={W / 2} y={y0 + hh + 36} textAnchor="middle" className="svg-texto">
          Naranja: franja · rojo: no cumple punzonamiento
        </text>
      </svg>
    </figure>
  );
}

export default function LosaCimentacion({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularLosaCimentacion(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const v = r?.valores;
  const [sel, setSel] = useState(0);
  const franja = v ? Math.min(sel, v.franjas.length - 1) : 0;
  const fr = v?.franjas[franja];

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Losa y materiales">
            <CampoNumero etiqueta="Lx" dim="longitud" valor={e.Lx} onCambio={campo(e, set, 'Lx')} />
            <CampoNumero etiqueta="Ly" dim="longitud" valor={e.Ly} onCambio={campo(e, set, 'Ly')} />
            <CampoNumero
              etiqueta="Espesor h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoNumero
              etiqueta="Recubrimiento inferior (contra el suelo)"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <SelectorBarra etiqueta="Barra de las mallas" valor={e.barra} onCambio={campo(e, set, 'barra')} />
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
          <TablaEditable<ColumnaLosa>
            titulo="Columnas (origen en la esquina inferior izquierda)"
            columnas={[
              { clave: 'x', titulo: 'x', dim: 'longitud' },
              { clave: 'y', titulo: 'y', dim: 'longitud' },
              { clave: 'cx', titulo: 'cx', dim: 'longitudSeccion' },
              { clave: 'cy', titulo: 'cy', dim: 'longitudSeccion' },
              { clave: 'D', titulo: 'D', dim: 'fuerza' },
              { clave: 'L', titulo: 'L', dim: 'fuerza' },
            ]}
            filas={e.columnas}
            onCambio={(columnas) => set({ ...e, columnas })}
            nuevaFila={() => ({ x: e.Lx / 2, y: e.Ly / 2, cx: 500, cy: 500, D: 500e3, L: 250e3 })}
            minFilas={1}
          />
        </>
      }
      grafico={
        v && fr ? (
          <>
            <Planta e={e} v={v} franja={franja} />
            <CampoSeleccion
              etiqueta="Franja para los diagramas"
              valor={String(franja)}
              onCambio={(x) => setSel(Number(x))}
              opciones={v.franjas.map((g, k) => ({
                valor: String(k),
                texto: `Franja en ${g.direccion} sobre ${g.direccion === 'x' ? 'y' : 'x'} = ${formatear(g.linea / 1000, 2)} m (ancho ${formatear(g.ancho / 1000, 2)} m)`,
              }))}
            />
            <GraficoXY
              ejeX={{ titulo: `${fr.direccion} (m)`, min: 0 }}
              ejeY={{ titulo: `Mu (${uM}), + = tracción abajo` }}
              series={[
                {
                  nombre: 'Mu (1.2D + 1.6L)',
                  puntos: fr.estaciones.map(
                    (s) => [s.s / 1000, deInterna(s.M, 'momento', uM)] as [number, number],
                  ),
                  color: '#2a6fdb',
                },
              ]}
              alto={220}
            />
            <GraficoXY
              ejeX={{ titulo: `${fr.direccion} (m)`, min: 0 }}
              ejeY={{ titulo: `Vu (${uV})` }}
              series={[
                {
                  nombre: 'Vu (1.2D + 1.6L)',
                  puntos: fr.estaciones.map(
                    (s) => [s.s / 1000, deInterna(s.V, 'fuerza', uV)] as [number, number],
                  ),
                  color: '#d1495b',
                },
              ]}
              alto={200}
            />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Losa', `${f(e.Lx, 'longitud')} × ${f(e.Ly, 'longitud')} × ${f(e.h, 'longitudSeccion')}`],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        ['Presión admisible', f(e.qadm, 'presion')],
        ['Desplante / relleno', `${f(e.Df, 'longitud')} / ${f(e.gammaRelleno, 'pesoUnitario')}`],
        ...e.columnas.map(
          (c, k) =>
            [
              `Columna ${k + 1}`,
              `(${f(c.x, 'longitud')}; ${f(c.y, 'longitud')}), ${f(c.cx, 'longitudSeccion')} × ${f(c.cy, 'longitudSeccion')}, D = ${f(c.D, 'fuerza')}, L = ${f(c.L, 'fuerza')}`,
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
                    <th>Franja</th>
                    <th className="n">Ancho</th>
                    <th className="n">Mu+ / Mu−</th>
                    <th className="n">Vu / φVc</th>
                    <th className="n">As inf. / sup. (mm²/m)</th>
                  </tr>
                </thead>
                <tbody>
                  {v.franjas.map((g, k) => (
                    <tr key={k} className={g.Vu > g.phiVc ? 'error' : ''}>
                      <td>
                        {g.direccion} · {g.direccion === 'x' ? 'y' : 'x'} = {formatear(g.linea / 1000, 2)} m
                      </td>
                      <td className="n">{f(g.ancho, 'longitud')}</td>
                      <td className="n">
                        {f(g.MuPos, 'momento')} / {f(g.MuNeg, 'momento')}
                      </td>
                      <td className="n">
                        {f(g.Vu, 'fuerza')} / {f(g.phiVc, 'fuerza')}
                      </td>
                      <td className="n">
                        {formatear(g.AsInfM, 0)} / {formatear(g.AsSupM, 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Malla</th>
                    <th className="n">As requerido (mm²/m)</th>
                    <th className="n">Refuerzo</th>
                  </tr>
                </thead>
                <tbody>
                  {v.mallas.map((m, k) => (
                    <tr key={k}>
                      <td>
                        {m.cara}, barras en {m.direccion}
                      </td>
                      <td className="n">{formatear(m.AsM, 0)}</td>
                      <td className="n">
                        {barra(e.barra).id} c/{m.s} mm
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Columna</th>
                    <th className="n">Lados</th>
                    <th className="n">vu / φvc (MPa)</th>
                  </tr>
                </thead>
                <tbody>
                  {v.punzonamiento.map((p, k) => (
                    <tr key={k} className={p.vu > p.phiVc ? 'error' : ''}>
                      <td>{k + 1}</td>
                      <td className="n">{p.lados}</td>
                      <td className="n">
                        {formatear(p.vu, 3)} / {formatear(p.phiVc, 3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null
      }
    />
  );
}
