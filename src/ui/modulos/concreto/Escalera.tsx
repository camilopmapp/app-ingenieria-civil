import { barra } from '../../../engine/norma/nsr10/barras';
import { CARGA_VIVA_ESCALERAS, type OcupacionEscalera } from '../../../engine/norma/nsr10/escaleras';
import {
  calcularEscalera,
  escaleraPorDefecto,
  plantillasEscalera,
  type EntradaEscalera,
  type SegmentoEscalera,
  type TipoEscalera,
  type ValoresEscalera,
} from '../../../engine/concreto/escaleras/escalera';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaEscalera;
export const defecto: E = escaleraPorDefecto;

const TIPOS: { valor: TipoEscalera; texto: string }[] = [
  { valor: 'recta', texto: 'Recta' },
  { valor: 'L', texto: 'En L (recorrido de un tramo y su descanso)' },
  { valor: 'U', texto: 'En U (recorrido de un tramo y su descanso)' },
  { valor: 'autoportante', texto: 'Autoportante (descanso sin apoyo, modelo plano)' },
];

function Elevacion({ e, v }: { e: E; v: ValoresEscalera }) {
  const W = 340;
  const xs = v.nudos.map((u) => u.x);
  const ys = v.nudos.map((u) => u.y);
  const ancho = Math.max(...xs) - Math.min(...xs) || 1;
  const alto = Math.max(...ys) - Math.min(...ys) + e.h * 2;
  const esc = Math.min((W - 40) / ancho, 220 / Math.max(alto, 1));
  const H = alto * esc + 60;
  const X = (x: number) => 20 + x * esc;
  const Y = (y: number) => H - 30 - y * esc;
  const cosA = Math.cos(v.alfa);
  // Perfil superior (con peldaños) y fondo de la losa
  const arriba: [number, number][] = [[0, 0]];
  const abajo: [number, number][] = [];
  e.segmentos.forEach((s, k) => {
    const a = v.nudos[k];
    const b = v.nudos[k + 1];
    if (s.tipo === 'tramo') {
      for (let i = 0; i < s.valor; i++) {
        const x = a.x + i * e.huella;
        const y = a.y + (i + 1) * e.contrahuella;
        arriba.push([x, y], [x + e.huella, y]);
      }
      abajo.push([a.x, a.y - e.h / cosA], [b.x, b.y - e.h / cosA]);
    } else {
      arriba.push([b.x, b.y]);
      abajo.push([a.x, a.y - e.h], [b.x, b.y - e.h]);
    }
  });
  const poligono = [...arriba, ...abajo.reverse()].map(([x, y]) => `${X(x)},${Y(y)}`).join(' ');
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Elevación de la escalera en su desarrollo">
        <polygon points={poligono} className="svg-concreto" />
        {v.nudos.map((u, k) =>
          u.apoyo === 'ninguno' ? null : u.apoyo === 'articulado' ? (
            <path
              key={k}
              d={`M${X(u.x)},${Y(u.y) + 2} l-7,11 h14 z`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.4}
            />
          ) : (
            <g key={k}>
              <rect
                x={X(u.x) + (k === 0 ? -8 : 0)}
                y={Y(u.y) - 12}
                width={8}
                height={26}
                fill="currentColor"
                opacity={0.35}
              />
            </g>
          ),
        )}
        <text x={W / 2} y={H - 6} textAnchor="middle" className="svg-texto">
          Desarrollo · α = {formatear((v.alfa * 180) / Math.PI, 1)}°
        </text>
      </svg>
    </figure>
  );
}

export default function Escalera({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularEscalera(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const v = r?.valores;
  const puntos = v?.envolvente.flatMap((el) => el.puntos) ?? [];

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Tipo y geometría">
            <CampoSeleccion
              etiqueta="Tipo de escalera"
              valor={e.tipo}
              onCambio={(tipo) => set({ ...e, tipo, ...plantillasEscalera[tipo] })}
              opciones={TIPOS}
            />
            <CampoNumero
              etiqueta="Huella p"
              dim="longitudSeccion"
              valor={e.huella}
              onCambio={campo(e, set, 'huella')}
            />
            <CampoNumero
              etiqueta="Contrahuella cp"
              dim="longitudSeccion"
              valor={e.contrahuella}
              onCambio={campo(e, set, 'contrahuella')}
            />
            <CampoNumero
              etiqueta="Espesor de la losa h (garganta)"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Ancho de la escalera"
              dim="longitud"
              valor={e.ancho}
              onCambio={campo(e, set, 'ancho')}
            />
            <CampoSeleccion
              etiqueta="Apoyo inicial"
              valor={e.apoyoInicial}
              onCambio={campo(e, set, 'apoyoInicial')}
              opciones={[
                { valor: 'articulado', texto: 'Articulado (viga o muro)' },
                { valor: 'empotrado', texto: 'Empotrado' },
                { valor: 'ninguno', texto: 'Sin apoyo (voladizo)' },
              ]}
            />
          </Grupo>
          <TablaEditable<SegmentoEscalera>
            titulo="Recorrido: tramos y descansos (en orden de subida)"
            columnas={[
              {
                clave: 'tipo',
                titulo: 'Segmento',
                tipo: [
                  { valor: 'tramo', texto: 'Tramo' },
                  { valor: 'descanso', texto: 'Descanso' },
                ],
              },
              { clave: 'valor', titulo: 'Pasos (tramo) o longitud en mm (descanso)' },
              {
                clave: 'apoyoFinal',
                titulo: 'Apoyo al final',
                tipo: [
                  { valor: 'ninguno', texto: 'Ninguno' },
                  { valor: 'articulado', texto: 'Articulado' },
                  { valor: 'empotrado', texto: 'Empotrado' },
                ],
              },
            ]}
            filas={e.segmentos}
            onCambio={(segmentos) => set({ ...e, segmentos })}
            nuevaFila={() => ({ tipo: 'descanso', valor: 1200, apoyoFinal: 'articulado' })}
            minFilas={1}
          />
          <Grupo titulo="Cargas">
            <CampoSeleccion<OcupacionEscalera>
              etiqueta="Ocupación (Tabla B.4.2.1-1)"
              valor={e.ocupacion}
              onCambio={campo(e, set, 'ocupacion')}
              opciones={(Object.keys(CARGA_VIVA_ESCALERAS) as OcupacionEscalera[]).map((k) => ({
                valor: k,
                texto: CARGA_VIVA_ESCALERAS[k].texto,
              }))}
            />
            <CampoNumero
              etiqueta="Acabados (proyección horizontal)"
              dim="presion"
              valor={e.acabados}
              onCambio={campo(e, set, 'acabados')}
            />
          </Grupo>
          <Grupo titulo="Materiales y refuerzo">
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoNumero
              etiqueta="Recubrimiento"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <SelectorBarra etiqueta="Barra longitudinal" valor={e.barra} onCambio={campo(e, set, 'barra')} />
            <SelectorBarra
              etiqueta="Barra de repartición"
              valor={e.barraReparticion}
              onCambio={campo(e, set, 'barraReparticion')}
            />
          </Grupo>
        </>
      }
      grafico={
        v ? (
          <>
            <Elevacion e={e} v={v} />
            <GraficoXY
              ejeX={{ titulo: 'x horizontal (m)', min: 0 }}
              ejeY={{ titulo: `Mu (${uM}), + = tracción abajo` }}
              series={[
                {
                  nombre: 'Envolvente máx.',
                  puntos: puntos.map(
                    (q) => [q.x / 1000, deInterna(q.Mmax, 'momento', uM)] as [number, number],
                  ),
                  color: '#2a6fdb',
                },
                {
                  nombre: 'Envolvente mín.',
                  puntos: puntos.map(
                    (q) => [q.x / 1000, deInterna(q.Mmin, 'momento', uM)] as [number, number],
                  ),
                  color: '#d1495b',
                },
              ]}
              alto={220}
            />
            <GraficoXY
              ejeX={{ titulo: 'x horizontal (m)', min: 0 }}
              ejeY={{ titulo: `|Vu| (${uV}), perpendicular a la losa` }}
              series={[
                {
                  nombre: '|Vu| máx.',
                  puntos: puntos.map(
                    (q) => [q.x / 1000, deInterna(q.Vmax, 'fuerza', uV)] as [number, number],
                  ),
                  color: '#e08a1e',
                },
              ]}
              alto={180}
            />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Tipo', TIPOS.find((x) => x.valor === e.tipo)?.texto ?? e.tipo],
        [
          'Peldaño',
          `huella ${f(e.huella, 'longitudSeccion')}, contrahuella ${f(e.contrahuella, 'longitudSeccion')}`,
        ],
        ['Losa', `h = ${f(e.h, 'longitudSeccion')}, ancho = ${f(e.ancho, 'longitud')}`],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        ['Ocupación', CARGA_VIVA_ESCALERAS[e.ocupacion].texto],
        ['Acabados', f(e.acabados, 'presion')],
        ['Apoyo inicial', e.apoyoInicial],
        ...e.segmentos.map(
          (s, k) =>
            [
              `Segmento ${k + 1}`,
              `${s.tipo === 'tramo' ? `tramo de ${s.valor} pasos` : `descanso de ${f(s.valor, 'longitud')}`}, apoyo final: ${s.apoyoFinal}`,
            ] as [string, string],
        ),
      ]}
      resumen={
        v ? (
          <TablaResultados
            filas={[
              [
                'Carga muerta tramo / descanso',
                `${f(v.cargas.tramoD, 'presion')} / ${f(v.cargas.descansoD, 'presion')}`,
              ],
              ['Carga viva', f(v.cargas.L, 'presion')],
              ['Mu+ / Mu−', `${f(v.MuPos, 'momento')} / ${f(v.MuNeg, 'momento')}`],
              ['Vu / φVc', `${f(v.Vu, 'fuerza')} / ${f(v.phiVc, 'fuerza')}`],
              ['Refuerzo inferior', `${barra(e.barra).id} c/${v.sInf} mm`],
              ['Refuerzo superior', `${barra(e.barra).id} c/${v.sSup} mm`],
              ['Repartición', `${barra(e.barraReparticion).id} c/${v.sRep} mm`],
              ['h mínimo (Tabla C.9.5(a))', f(v.hMin, 'longitudSeccion')],
            ]}
          />
        ) : null
      }
    />
  );
}
