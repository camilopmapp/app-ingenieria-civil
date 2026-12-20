import { useMemo, useState } from 'react';
import { barra } from '../../../engine/norma/nsr10/barras';
import {
  barrasBiaxial,
  biaxialPorDefecto,
  calcularBiaxial,
  type CargaBiaxial,
  type EntradaBiaxial,
  type PuntoSuperficie,
} from '../../../engine/concreto/columnas/biaxial';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { TablaResultados } from '../../componentes/Resultados';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaBiaxial;
export const defecto: E = biaxialPorDefecto;

const COLORES = ['#d1495b', '#2a9d8f', '#e9a03b', '#7b5ea7', '#3d8bd9', '#6c757d'];

/** Sección con ejes x (horizontal, a lo largo de b) e y (vertical, a lo largo de h). */
function SeccionBiaxial({ e }: { e: E }) {
  const esc = 200 / Math.max(e.b, e.h);
  const pad = 26;
  const W = e.b * esc + 2 * pad;
  const H = e.h * esc + 2 * pad;
  const db = barra(e.barra).db;
  const r = e.recubrimiento;
  const cx = W / 2;
  const cy = H / 2;
  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${W} ${H + 16}`} style={{ maxWidth: 260 }} role="img" aria-label="Sección">
        <rect x={pad} y={pad} width={e.b * esc} height={e.h * esc} className="svg-concreto" />
        <rect
          x={pad + r * esc}
          y={pad + r * esc}
          width={(e.b - 2 * r) * esc}
          height={(e.h - 2 * r) * esc}
          rx={3}
          className="svg-estribo"
        />
        {barrasBiaxial(e).map((s, k) => (
          <circle
            key={k}
            cx={cx + s.x * esc}
            cy={cy - s.y * esc}
            r={Math.max(2.5, (db / 2) * esc)}
            className="svg-barra"
          />
        ))}
        <line x1={cx} y1={cy} x2={W - 6} y2={cy} className="svg-eje" strokeDasharray="4 3" />
        <line x1={cx} y1={cy} x2={cx} y2={6} className="svg-eje" strokeDasharray="4 3" />
        <text x={W - 8} y={cy - 4} textAnchor="end" className="svg-texto">
          x
        </text>
        <text x={cx + 5} y={12} className="svg-texto">
          y
        </text>
        <text x={W / 2} y={H + 12} textAnchor="middle" className="svg-texto">
          b = {e.b} (en x) × h = {e.h} mm (en y)
        </text>
      </svg>
    </figure>
  );
}

/** Vista axonométrica de la superficie: meridianos y curvas de nivel de φPn, con giro ajustable. */
function Superficie3D({
  meridianos,
  phiPnMax,
  cargas,
  giro,
}: {
  meridianos: PuntoSuperficie[][];
  phiPnMax: number;
  cargas: CargaBiaxial[];
  giro: number;
}) {
  const geo = useMemo(() => {
    const Mmax = Math.max(...meridianos.flat().map((p) => Math.hypot(p.phiMnx, p.phiMny)), 1);
    const Pmin = Math.min(...meridianos.flat().map((p) => p.phiPn));
    const g = (giro * Math.PI) / 180;
    const elev = (25 * Math.PI) / 180;
    // Proyección: rotación alrededor del eje P y luego inclinación
    const proy = (mx: number, my: number, p: number): [number, number] => {
      const X = mx / Mmax;
      const Y = my / Mmax;
      const Z = (p - Pmin) / (phiPnMax - Pmin) - 0.5;
      const xr = X * Math.cos(g) - Y * Math.sin(g);
      const yr = X * Math.sin(g) + Y * Math.cos(g);
      return [xr, -Z * 1.6 * Math.cos(elev) + yr * Math.sin(elev)];
    };
    const meridianosP = meridianos
      .filter((_, q) => q % 4 === 0)
      .map((m) => m.map((p) => proy(p.phiMnx, p.phiMny, p.phiPn)));
    // Curvas de nivel: interpolación lineal de cada meridiano en φPn = nivel
    const niveles = [0.05, 0.25, 0.45, 0.65, 0.85, 0.93].map((t) => Pmin + t * (phiPnMax - Pmin));
    const curvas = niveles.map((Pn) =>
      meridianos.flatMap((m) => {
        for (let k = 1; k < m.length; k++) {
          const a = m[k - 1];
          const b = m[k];
          if ((a.phiPn - Pn) * (b.phiPn - Pn) <= 0 && a.phiPn !== b.phiPn) {
            const t = (Pn - a.phiPn) / (b.phiPn - a.phiPn);
            return [proy(a.phiMnx + t * (b.phiMnx - a.phiMnx), a.phiMny + t * (b.phiMny - a.phiMny), Pn)];
          }
        }
        return [];
      }),
    );
    const ejes = {
      x: [proy(0, 0, Pmin), proy(1.15 * Mmax, 0, Pmin)],
      y: [proy(0, 0, Pmin), proy(0, 1.15 * Mmax, Pmin)],
      p: [proy(0, 0, Pmin), proy(0, 0, phiPnMax + 0.15 * (phiPnMax - Pmin))],
    };
    const puntos = cargas.map((c) => proy(Math.abs(c.Mux), Math.abs(c.Muy), c.Pu));
    return { meridianosP, curvas, ejes, puntos };
  }, [meridianos, phiPnMax, cargas, giro]);
  const S = 150;
  const W = 360;
  const H = 360;
  const tx = (p: [number, number]) => `${W / 2 + p[0] * S},${H / 2 + p[1] * S}`;
  const linea = (ps: [number, number][], cerrar = false) =>
    ps.length ? `M${ps.map(tx).join('L')}${cerrar ? 'Z' : ''}` : '';
  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Superficie de interacción 3D">
        {(['x', 'y', 'p'] as const).map((k) => (
          <g key={k}>
            <path d={linea(geo.ejes[k])} className="svg-eje" />
            <text
              x={W / 2 + geo.ejes[k][1][0] * S}
              y={H / 2 + geo.ejes[k][1][1] * S - 4}
              textAnchor="middle"
              className="svg-texto"
            >
              {k === 'x' ? 'φMnx' : k === 'y' ? 'φMny' : 'φPn'}
            </text>
          </g>
        ))}
        {geo.meridianosP.map((m, k) => (
          <path key={k} d={linea(m)} fill="none" stroke="#2a6fdb" strokeOpacity={0.45} strokeWidth={0.8} />
        ))}
        {geo.curvas.map((c, k) => (
          <path key={k} d={linea(c, true)} fill="none" stroke="#2a6fdb" strokeWidth={1.3} />
        ))}
        {geo.puntos.map((p, k) => (
          <circle
            key={k}
            cx={W / 2 + p[0] * S}
            cy={H / 2 + p[1] * S}
            r={4}
            fill={COLORES[k % COLORES.length]}
          />
        ))}
      </svg>
      <figcaption>
        Superficie de diseño (φPn, φMnx, φMny), curvas de nivel de φPn y combinaciones de carga. Los momentos
        se grafican en valor absoluto en el cuadrante positivo.
      </figcaption>
    </figure>
  );
}

export default function Biaxial({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularBiaxial(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const M = (m: number) => deInterna(m, 'momento', uM);
  const [giro, setGiro] = useState(35);
  const v = r?.valores;

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Sección y materiales">
            <CampoNumero
              etiqueta="b (en x)"
              dim="longitudSeccion"
              valor={e.b}
              onCambio={campo(e, set, 'b')}
            />
            <CampoNumero
              etiqueta="h (en y)"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoNumero
              etiqueta="Recubrimiento libre al estribo"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <SelectorBarra etiqueta="Barra longitudinal" valor={e.barra} onCambio={campo(e, set, 'barra')} />
            <CampoNumero
              etiqueta="Barras en cada cara b (con esquinas)"
              valor={e.nx}
              onCambio={(x) => set({ ...e, nx: Math.max(2, Math.round(x)) })}
            />
            <CampoNumero
              etiqueta="Barras intermedias en cada cara h"
              valor={e.ny}
              onCambio={(x) => set({ ...e, ny: Math.max(0, Math.round(x)) })}
            />
            <SelectorBarra
              etiqueta="Barra del estribo"
              valor={e.estribo}
              onCambio={campo(e, set, 'estribo')}
              min={3}
              max={5}
            />
            <CampoNumero
              etiqueta="Separación de estribos (cantidades)"
              dim="longitudSeccion"
              valor={e.sEstribo}
              onCambio={campo(e, set, 'sEstribo')}
            />
            <CampoNumero
              etiqueta="Altura de la columna (cantidades)"
              dim="longitud"
              valor={e.altura}
              onCambio={campo(e, set, 'altura')}
            />
          </Grupo>
          <TablaEditable<CargaBiaxial>
            titulo="Cargas mayoradas (Pu en compresión positiva)"
            columnas={[
              { clave: 'Pu', titulo: 'Pu', dim: 'fuerza' },
              { clave: 'Mux', titulo: 'Mux (alrededor de x)', dim: 'momento' },
              { clave: 'Muy', titulo: 'Muy (alrededor de y)', dim: 'momento' },
            ]}
            filas={e.cargas}
            onCambio={(cargas) => set({ ...e, cargas })}
            nuevaFila={() => ({ Pu: 1000e3, Mux: 100e6, Muy: 50e6 })}
            minFilas={1}
          />
        </>
      }
      grafico={
        v ? (
          <>
            <GraficoXY
              ejeX={{ titulo: `φMnx (${uM})` }}
              ejeY={{ titulo: `φMny (${uM})` }}
              series={e.cargas.flatMap((c, k) => {
                const color = COLORES[k % COLORES.length];
                const cont = v.contornos[k];
                return [
                  {
                    nombre: `Contorno a Pu ${k + 1} = ${f(c.Pu, 'fuerza')}`,
                    puntos: cont.length
                      ? [...cont, cont[0]].map((p) => [M(p.Mx), M(p.My)] as [number, number])
                      : [],
                    color,
                  },
                  {
                    nombre: '',
                    puntos: [[M(Math.abs(c.Mux)), M(Math.abs(c.Muy))]] as [number, number][],
                    color,
                    marcadores: true,
                    grosor: 0,
                  },
                ];
              })}
              alto={360}
            />
            <Superficie3D meridianos={v.meridianos} phiPnMax={v.phiPnMax} cargas={e.cargas} giro={giro} />
            <label className="campo">
              <span>Giro de la vista 3D: {giro}°</span>
              <input
                type="range"
                min={0}
                max={90}
                value={giro}
                onChange={(ev) => setGiro(Number(ev.target.value))}
              />
            </label>
            <SeccionBiaxial e={e} />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Sección b × h', `${f(e.b, 'longitudSeccion')} × ${f(e.h, 'longitudSeccion')}`],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        [
          'Refuerzo',
          `${2 * e.nx + 2 * e.ny} ${barra(e.barra).id} (${e.nx} por cara b, ${e.ny} intermedias por cara h), estribo ${barra(e.estribo).id}`,
        ],
        ['Recubrimiento libre', f(e.recubrimiento, 'longitudSeccion')],
        ...e.cargas.map(
          (c, k) =>
            [
              `Carga ${k + 1}`,
              `Pu = ${f(c.Pu, 'fuerza')}, Mux = ${f(c.Mux, 'momento')}, Muy = ${f(c.Muy, 'momento')}`,
            ] as [string, string],
        ),
      ]}
      resumen={
        v ? (
          <>
            <TablaResultados
              filas={[
                ['Ast', f(v.Ast, 'area')],
                ['ρ', formatear(v.rho * 100, 2) + ' %'],
                ['Po', f(v.Po, 'fuerza')],
                ['φPn,máx', f(v.phiPnMax, 'fuerza')],
              ]}
            />
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Carga</th>
                    <th className="n">Pu</th>
                    <th className="n">Mux / Muy</th>
                    <th className="n">φMnx / φMny en esa dirección</th>
                    <th className="n">Razón</th>
                  </tr>
                </thead>
                <tbody>
                  {v.verificaciones.map((u, k) => (
                    <tr key={k} className={u.razon > 1 ? 'error' : ''}>
                      <td>{k + 1}</td>
                      <td className="n">{f(u.Pu, 'fuerza')}</td>
                      <td className="n">
                        {f(u.Mux, 'momento')} / {f(u.Muy, 'momento')}
                      </td>
                      <td className="n">
                        {Number.isFinite(u.razon)
                          ? `${f(u.phiMnx, 'momento')} / ${f(u.phiMny, 'momento')}`
                          : '—'}
                      </td>
                      <td className="n">
                        {Number.isFinite(u.razon) ? formatear(u.razon, 3) : '> 1 (Pu excede φPn,máx)'}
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
