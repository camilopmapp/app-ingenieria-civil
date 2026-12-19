import {
  calcularColumna,
  capasColumna,
  columnaPorDefecto,
  type CargaColumna,
  type EntradaColumna,
} from '../../../engine/concreto/columnas/columna';
import { barra } from '../../../engine/norma/nsr10/barras';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { TablaResultados } from '../../componentes/Resultados';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaColumna;
export const defecto: E = columnaPorDefecto;

function SeccionColumna({ e }: { e: E }) {
  const esc = 200 / Math.max(e.b, e.h);
  const pad = 20;
  const W = e.b * esc + 2 * pad;
  const H = e.h * esc + 2 * pad;
  const db = barra(e.barra).db;
  const r = e.recubrimiento;
  const x0 = r + barra(e.estribo).db + db / 2;
  const capas = capasColumna(e);
  const puntos: [number, number][] = [];
  capas.forEach((c, k) => {
    const extremo = k === 0 || k === capas.length - 1;
    const nb = extremo ? e.nCara : 2;
    for (let q = 0; q < nb; q++)
      puntos.push([nb === 1 ? e.b / 2 : x0 + ((e.b - 2 * x0) * q) / (nb - 1), c.y]);
  });
  return (
    <figure className="grafico">
      <svg
        viewBox={`0 0 ${W} ${H + 16}`}
        style={{ maxWidth: 260 }}
        role="img"
        aria-label="Sección de la columna"
      >
        <rect x={pad} y={pad} width={e.b * esc} height={e.h * esc} className="svg-concreto" />
        <rect
          x={pad + r * esc}
          y={pad + r * esc}
          width={(e.b - 2 * r) * esc}
          height={(e.h - 2 * r) * esc}
          rx={3}
          className="svg-estribo"
        />
        {puntos.map(([x, y], k) => (
          <circle
            key={k}
            cx={pad + x * esc}
            cy={pad + y * esc}
            r={Math.max(2.5, (db / 2) * esc)}
            className="svg-barra"
          />
        ))}
        <text x={W / 2} y={H + 12} textAnchor="middle" className="svg-texto">
          b = {e.b} mm (flexión en dirección h = {e.h} mm ↕)
        </text>
      </svg>
    </figure>
  );
}

export default function Columnas({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularColumna(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uP = unidad('fuerza');
  const uM = unidad('momento');
  const P = (x: number) => deInterna(x, 'fuerza', uP);
  const M = (x: number) => deInterna(x, 'momento', uM);
  const curva = r?.valores.curva ?? [];
  const espejo = (pts: [number, number][]) => [
    ...pts.map(([m, p]) => [-m, p] as [number, number]).reverse(),
    ...pts,
  ];
  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Sección y materiales">
            <CampoNumero
              etiqueta="b (paralela al eje de flexión)"
              dim="longitudSeccion"
              valor={e.b}
              onCambio={campo(e, set, 'b')}
            />
            <CampoNumero
              etiqueta="h (en la dirección de la flexión)"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoNumero
              etiqueta="Recubrimiento libre"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <CampoNumero
              etiqueta="Altura libre (para cantidades)"
              dim="longitud"
              valor={e.altura}
              onCambio={campo(e, set, 'altura')}
            />
          </Grupo>
          <Grupo titulo="Refuerzo">
            <SelectorBarra
              etiqueta="Barra longitudinal"
              valor={e.barra}
              onCambio={campo(e, set, 'barra')}
              min={4}
            />
            <CampoNumero
              etiqueta="Barras en cada cara de ancho b"
              valor={e.nCara}
              onCambio={(v) => set({ ...e, nCara: Math.round(v) })}
            />
            <CampoNumero
              etiqueta="Barras intermedias en cada cara de ancho h"
              valor={e.nLateral}
              onCambio={(v) => set({ ...e, nLateral: Math.round(v) })}
            />
            <SelectorBarra
              etiqueta="Estribo"
              valor={e.estribo}
              onCambio={campo(e, set, 'estribo')}
              min={2}
              max={5}
            />
            <CampoNumero
              etiqueta="Separación de estribos"
              dim="longitudSeccion"
              valor={e.sEstribo}
              onCambio={campo(e, set, 'sEstribo')}
            />
            <CampoCasilla
              etiqueta="Refuerzo en espiral (φ = 0.75 solo si cumple C.10.9.3 y C.7.10.4; el estribo y su separación definen la espiral y su paso)"
              valor={e.espiral}
              onCambio={campo(e, set, 'espiral')}
            />
          </Grupo>
          <TablaEditable<CargaColumna>
            titulo="Cargas mayoradas (compresión positiva)"
            columnas={[
              { clave: 'Pu', titulo: 'Pu', dim: 'fuerza' },
              { clave: 'Mu', titulo: 'Mu', dim: 'momento' },
            ]}
            filas={e.cargas}
            onCambio={(cargas) => set({ ...e, cargas })}
            nuevaFila={() => ({ Pu: 1000e3, Mu: 100e6 })}
            minFilas={1}
          />
        </>
      }
      grafico={
        r ? (
          <>
            <GraficoXY
              ejeX={{ titulo: `M (${uM})` }}
              ejeY={{ titulo: `P (${uP})` }}
              series={[
                {
                  nombre: 'Nominal (Pn, Mn)',
                  puntos: espejo(curva.map((p) => [M(p.Mn), P(p.Pn)])),
                  color: '#888',
                  discontinua: true,
                },
                {
                  nombre: 'Diseño (φPn, φMn)',
                  puntos: espejo(curva.map((p) => [M(p.phiMn), P(p.phiPn)])),
                  color: '#2a6fdb',
                  relleno: false,
                },
                {
                  nombre: 'Cargas (Pu, Mu)',
                  puntos: e.cargas.map((c) => [M(Math.abs(c.Mu)), P(c.Pu)]),
                  color: '#d1495b',
                  marcadores: true,
                  grosor: 0,
                },
              ]}
              alto={380}
            />
            <SeccionColumna e={e} />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={r?.valores.cantidades}
      datosEntrada={[
        ['Sección b × h', `${f(e.b, 'longitudSeccion')} × ${f(e.h, 'longitudSeccion')}`],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        [
          'Refuerzo',
          `${2 * e.nCara + 2 * e.nLateral} ${barra(e.barra).id} (${e.nCara} por cara b, ${e.nLateral} intermedias por cara h)`,
        ],
        [
          'Transversal',
          `${e.espiral ? 'Espiral' : 'Estribos'} ${barra(e.estribo).id} c/${f(e.sEstribo, 'longitudSeccion')}`,
        ],
        ['Recubrimiento libre', f(e.recubrimiento, 'longitudSeccion')],
        ...e.cargas.map(
          (c, k) =>
            [`Carga ${k + 1}`, `Pu = ${f(c.Pu, 'fuerza')}, Mu = ${f(c.Mu, 'momento')}`] as [string, string],
        ),
      ]}
      resumen={
        r ? (
          <>
            <TablaResultados
              filas={[
                ['Ast', f(r.valores.Ast, 'area')],
                ['ρ', formatear(r.valores.rho * 100, 2) + ' %'],
                ['Po', f(r.valores.Po, 'fuerza')],
                ['φPn,máx', f(r.valores.phiPnMax, 'fuerza')],
                [
                  'Pb / Mb',
                  `${f(r.valores.balanceado.Pn, 'fuerza')} / ${f(r.valores.balanceado.Mn, 'momento')}`,
                ],
                ['s máx estribos', f(r.valores.sMax, 'longitudSeccion')],
              ]}
            />
            <table className="tabla">
              <thead>
                <tr>
                  <th>Carga</th>
                  <th className="n">Pu</th>
                  <th className="n">Mu</th>
                  <th className="n">φMn (para Pu)</th>
                  <th className="n">Mu/φMn</th>
                </tr>
              </thead>
              <tbody>
                {r.valores.utilizacion.map((u, k) => (
                  <tr key={k} className={u.razon > 1 ? 'error' : ''}>
                    <td>{k + 1}</td>
                    <td className="n">{f(u.Pu, 'fuerza')}</td>
                    <td className="n">{f(u.Mu, 'momento')}</td>
                    <td className="n">{f(u.phiMn, 'momento')}</td>
                    <td className="n">
                      {Number.isFinite(u.razon) ? formatear(u.razon, 3) : '> 1 (Pu excede φPn,máx)'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null
      }
    />
  );
}
