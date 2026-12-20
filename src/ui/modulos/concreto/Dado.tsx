import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularDado,
  dadoPorDefecto,
  type CargaDado,
  type EntradaDado,
  type Pilote,
  type ValoresDado,
} from '../../../engine/concreto/zapatas/dado';
import { formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { TablaEditable } from '../../componentes/TablaEditable';
import type { PropsModulo } from '../../tipos';

type E = EntradaDado;
export const defecto: E = dadoPorDefecto;

function Planta({ e, v }: { e: E; v: ValoresDado }) {
  const W = 320;
  const esc = (W - 60) / Math.max(e.Bx, e.By);
  const cx = W / 2;
  const cy = 20 + (e.By * esc) / 2;
  const Rmax = Math.max(...v.reacciones.map((r) => r.servicio));
  const b = e.cx + v.d;
  const c = e.cy + v.d;
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${e.By * esc + 60}`} role="img" aria-label="Planta del dado">
        <rect
          x={cx - (e.Bx / 2) * esc}
          y={cy - (e.By / 2) * esc}
          width={e.Bx * esc}
          height={e.By * esc}
          className="svg-concreto"
        />
        <rect
          x={cx - (b / 2) * esc}
          y={cy - (c / 2) * esc}
          width={b * esc}
          height={c * esc}
          fill="none"
          stroke="#d1495b"
          strokeDasharray="4 3"
        />
        {e.pilotes.map((p, k) => {
          const r = v.reacciones[k];
          const mal = r.servicio > e.qadmPilote;
          return (
            <g key={k}>
              <circle
                cx={cx + p.x * esc}
                cy={cy - p.y * esc}
                r={(e.diametro / 2) * esc}
                fill={mal ? '#d1495b' : '#2a6fdb'}
                opacity={0.35 + 0.55 * (r.servicio / Rmax)}
              />
              <text
                x={cx + p.x * esc}
                y={cy - p.y * esc + 4}
                textAnchor="middle"
                className="svg-texto"
                style={{ fontSize: 10 }}
              >
                {formatear(r.servicio / 1e3, 0)}
              </text>
            </g>
          );
        })}
        <rect
          x={cx - (e.cx / 2) * esc}
          y={cy - (e.cy / 2) * esc}
          width={e.cx * esc}
          height={e.cy * esc}
          fill="#555"
        />
        <text x={W / 2} y={e.By * esc + 40} textAnchor="middle" className="svg-texto">
          Reacciones en kN · rojo: perímetro crítico
        </text>
      </svg>
    </figure>
  );
}

function CamposCarga({ e, set, k, titulo }: { e: E; set: (e: E) => void; k: 'D' | 'L'; titulo: string }) {
  const c = e[k];
  const cambiar = (clave: keyof CargaDado) => (x: number) => set({ ...e, [k]: { ...c, [clave]: x } });
  return (
    <Grupo titulo={titulo}>
      <CampoNumero etiqueta="P" dim="fuerza" valor={c.P} onCambio={cambiar('P')} />
      <CampoNumero etiqueta="Mx (varía con y)" dim="momento" valor={c.Mx} onCambio={cambiar('Mx')} />
      <CampoNumero etiqueta="My (varía con x)" dim="momento" valor={c.My} onCambio={cambiar('My')} />
    </Grupo>
  );
}

export default function Dado({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularDado(e), [e]);
  const f = useFormato();
  const v = r?.valores;

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Dado y columna">
            <CampoNumero etiqueta="Bx" dim="longitud" valor={e.Bx} onCambio={campo(e, set, 'Bx')} />
            <CampoNumero etiqueta="By" dim="longitud" valor={e.By} onCambio={campo(e, set, 'By')} />
            <CampoNumero
              etiqueta="Altura h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Fondo del dado al refuerzo inferior"
              dim="longitudSeccion"
              valor={e.rInf}
              onCambio={campo(e, set, 'rInf')}
              ayuda="Por encima de las cabezas de los pilotes"
            />
            <CampoNumero
              etiqueta="Empotramiento del pilote en el dado"
              dim="longitudSeccion"
              valor={e.empotramiento}
              onCambio={campo(e, set, 'empotramiento')}
            />
            <CampoNumero etiqueta="f'c dado" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <SelectorBarra
              etiqueta="Barra del dado"
              valor={e.barraDado}
              onCambio={campo(e, set, 'barraDado')}
            />
            <CampoNumero
              etiqueta="Columna cx"
              dim="longitudSeccion"
              valor={e.cx}
              onCambio={campo(e, set, 'cx')}
            />
            <CampoNumero
              etiqueta="Columna cy"
              dim="longitudSeccion"
              valor={e.cy}
              onCambio={campo(e, set, 'cy')}
            />
          </Grupo>
          <CamposCarga e={e} set={set} k="D" titulo="Carga muerta (servicio)" />
          <CamposCarga e={e} set={set} k="L" titulo="Carga viva (servicio)" />
          <Grupo titulo="Pilotes">
            <CampoNumero
              etiqueta="Diámetro"
              dim="longitudSeccion"
              valor={e.diametro}
              onCambio={campo(e, set, 'diametro')}
            />
            <CampoNumero
              etiqueta="Longitud"
              dim="longitud"
              valor={e.longitudPilote}
              onCambio={campo(e, set, 'longitudPilote')}
            />
            <CampoNumero
              etiqueta="f'c pilote"
              dim="esfuerzo"
              valor={e.fcPilote}
              onCambio={campo(e, set, 'fcPilote')}
            />
            <CampoNumero
              etiqueta="Capacidad admisible por pilote"
              dim="fuerza"
              valor={e.qadmPilote}
              onCambio={campo(e, set, 'qadmPilote')}
              ayuda="Del estudio geotécnico (C.15.2.2)"
            />
            <CampoSeleccion
              etiqueta="Capacidad de disipación de la estructura"
              valor={e.disipacion}
              onCambio={campo(e, set, 'disipacion')}
              opciones={[
                { valor: 'DMI', texto: 'Mínima (DMI)' },
                { valor: 'DMO_DES', texto: 'Moderada o especial (DMO, DES)' },
              ]}
            />
            <SelectorBarra
              etiqueta="Barra longitudinal del pilote"
              valor={e.barraPilote}
              onCambio={campo(e, set, 'barraPilote')}
            />
          </Grupo>
          <TablaEditable<Pilote>
            titulo="Posición de los pilotes (origen en el eje de la columna)"
            columnas={[
              { clave: 'x', titulo: 'x', dim: 'longitudSeccion' },
              { clave: 'y', titulo: 'y', dim: 'longitudSeccion' },
            ]}
            filas={e.pilotes}
            onCambio={(pilotes) => set({ ...e, pilotes })}
            nuevaFila={() => ({ x: 0, y: 0 })}
            minFilas={1}
          />
        </>
      }
      grafico={v ? <Planta e={e} v={v} /> : null}
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Dado', `${f(e.Bx, 'longitud')} × ${f(e.By, 'longitud')} × ${f(e.h, 'longitudSeccion')}`],
        ['Columna', `${f(e.cx, 'longitudSeccion')} × ${f(e.cy, 'longitudSeccion')}`],
        [
          "f'c dado / pilote / fy",
          `${f(e.fc, 'esfuerzo')} / ${f(e.fcPilote, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`,
        ],
        ['D', `P = ${f(e.D.P, 'fuerza')}, Mx = ${f(e.D.Mx, 'momento')}, My = ${f(e.D.My, 'momento')}`],
        ['L', `P = ${f(e.L.P, 'fuerza')}, Mx = ${f(e.L.Mx, 'momento')}, My = ${f(e.L.My, 'momento')}`],
        [
          'Pilotes',
          `${e.pilotes.length} de Ø ${f(e.diametro, 'longitudSeccion')}, L = ${f(e.longitudPilote, 'longitud')}, Qadm = ${f(e.qadmPilote, 'fuerza')}`,
        ],
        ...e.pilotes.map(
          (p, k) =>
            [`Pilote ${k + 1}`, `(${f(p.x, 'longitudSeccion')}; ${f(p.y, 'longitudSeccion')})`] as [
              string,
              string,
            ],
        ),
      ]}
      resumen={
        v ? (
          <>
            <TablaResultados
              filas={[
                ['Reacción de servicio máx.', f(Math.max(...v.reacciones.map((x) => x.servicio)), 'fuerza')],
                ['Mu x / Mu y', `${f(v.Mux, 'momento')} / ${f(v.Muy, 'momento')}`],
                ['Refuerzo del dado', `${v.nX} + ${v.nY} ${barra(e.barraDado).id}`],
                [
                  'Punzonamiento columna / pilote',
                  `${formatear(v.punzColumna.vu / v.punzColumna.phiVc, 2)} / ${formatear(v.punzPilote.vu / v.punzPilote.phiVc, 2)}`,
                ],
                [
                  'Pilote: refuerzo',
                  `${v.pilote.nBarras} ${barra(e.barraPilote).id} en ${f(v.pilote.longitud, 'longitud')}`,
                ],
                [
                  'Pilote: estribos',
                  `${barra(v.pilote.estribo).id} c/${v.pilote.sSup} mm arriba, c/${v.pilote.sResto} mm resto`,
                ],
                [
                  'Tipo de dado (C.15.5.3)',
                  v.dadoEsbelto ? 'Esbelto: método seccional' : 'Poco esbelto: admite puntal-tensor',
                ],
              ]}
            />
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Pilote</th>
                    <th className="n">Servicio</th>
                    <th className="n">Mayorada máx.</th>
                    <th className="n">Mayorada mín.</th>
                  </tr>
                </thead>
                <tbody>
                  {v.reacciones.map((x, k) => (
                    <tr key={k} className={x.servicio > e.qadmPilote ? 'error' : ''}>
                      <td>{k + 1}</td>
                      <td className="n">{f(x.servicio, 'fuerza')}</td>
                      <td className="n">{f(x.mayorada, 'fuerza')}</td>
                      <td className="n">{f(x.minima, 'fuerza')}</td>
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
