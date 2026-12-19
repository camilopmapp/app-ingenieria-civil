import { MUNICIPIOS_A4 } from '../../../engine/norma/nsr10/municipios';
import {
  DESCRIPCION_GRUPO,
  DESCRIPCION_PERFIL,
  TABLA_CT,
  type GrupoUso,
  type PerfilSuelo,
  type SistemaTa,
} from '../../../engine/norma/nsr10/sismo';
import {
  calcularEspectro,
  espectroPorDefecto,
  type EntradaEspectro,
  type Piso,
} from '../../../engine/sismo/espectro/espectro';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaEspectro;
export const defecto: E = espectroPorDefecto;

const DEPARTAMENTOS = [...new Set(MUNICIPIOS_A4.map((m) => m.departamento))].sort((a, b) =>
  a.localeCompare(b, 'es'),
);

function Edificio({ fuerzas, uF }: { fuerzas: { hx: number; Fx: number }[]; uF: string }) {
  const W = 320;
  const H = 260;
  const hmax = fuerzas[fuerzas.length - 1]?.hx ?? 1;
  const Fmax = Math.max(...fuerzas.map((f) => f.Fx), 1);
  const y = (h: number) => H - 20 - (h / hmax) * (H - 50);
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Fuerzas sísmicas por nivel">
        <line x1={60} x2={60} y1={y(0)} y2={y(hmax)} className="svg-linea" strokeWidth={3} />
        <line x1={20} x2={100} y1={y(0)} y2={y(0)} className="svg-linea" strokeWidth={2} />
        {fuerzas.map((f, i) => {
          const L = 20 + (f.Fx / Fmax) * 160;
          return (
            <g key={i}>
              <line x1={40} x2={80} y1={y(f.hx)} y2={y(f.hx)} className="svg-linea" />
              <line
                x1={80 + L}
                x2={84}
                y1={y(f.hx)}
                y2={y(f.hx)}
                stroke="#d1495b"
                strokeWidth={2}
                markerEnd="url(#fl-sismo)"
              />
              <text x={88 + L} y={y(f.hx) + 4} className="svg-texto">
                {formatear(deInterna(f.Fx, 'fuerza', uF))} {uF}
              </text>
            </g>
          );
        })}
        <defs>
          <marker id="fl-sismo" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0L8,4L0,8z" fill="#d1495b" />
          </marker>
        </defs>
      </svg>
    </figure>
  );
}

export default function Espectro({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularEspectro(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uF = unidad('fuerza');
  const uM = unidad('momento');
  const mun = MUNICIPIOS_A4.find((m) => m.codigo === e.municipio);
  const depto = mun?.departamento ?? (e.municipio === '' ? '' : DEPARTAMENTOS[0]);

  const v = r?.valores;
  const grafico = v ? (
    <>
      <GraficoXY
        ejeX={{ titulo: 'T (s)' }}
        ejeY={{ titulo: 'Sa (g)' }}
        series={[
          { nombre: 'Sa(T)', puntos: v.curva.map((p) => [p.T, p.Sa]), color: '#2a6fdb', grosor: 2.5 },
          {
            nombre: 'Rama para modos superiores (A.2.6.1.3)',
            puntos: [
              [0, v.curva[0].Sa * 0.4],
              [v.T0, v.curva[0].Sa],
            ],
            color: '#7b4fb8',
            discontinua: true,
          },
          {
            nombre: `T = ${formatear(v.T, 3)} s`,
            puntos: [[v.T, v.Sa]],
            color: '#d1495b',
            marcadores: true,
            grosor: 0,
          },
        ]}
        alto={280}
      />
      <Edificio fuerzas={v.fuerzas} uF={uF} />
    </>
  ) : null;

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Localización (Apéndice A-4)">
            <CampoSeleccion
              etiqueta="Departamento"
              valor={depto}
              onCambio={(d: string) => {
                if (d === '') return set({ ...e, municipio: '' });
                const primero = MUNICIPIOS_A4.find((m) => m.departamento === d);
                set({ ...e, municipio: primero?.codigo ?? '' });
              }}
              opciones={[
                { valor: '', texto: 'Ingresar Aa y Av manualmente' },
                ...DEPARTAMENTOS.map((d) => ({ valor: d, texto: d })),
              ]}
            />
            {e.municipio !== '' ? (
              <CampoSeleccion
                etiqueta="Municipio"
                valor={e.municipio}
                onCambio={campo(e, set, 'municipio')}
                opciones={MUNICIPIOS_A4.filter((m) => m.departamento === depto)
                  .sort((a, b) => a.municipio.localeCompare(b.municipio, 'es'))
                  .map((m) => ({ valor: m.codigo, texto: `${m.municipio} (Aa ${m.Aa}, Av ${m.Av})` }))}
              />
            ) : (
              <>
                <CampoNumero etiqueta="Aa" valor={e.AaManual} onCambio={campo(e, set, 'AaManual')} />
                <CampoNumero etiqueta="Av" valor={e.AvManual} onCambio={campo(e, set, 'AvManual')} />
              </>
            )}
          </Grupo>
          <Grupo titulo="Sitio y uso">
            <CampoSeleccion
              etiqueta="Perfil de suelo (Tabla A.2.4-1)"
              valor={e.suelo}
              onCambio={(s: PerfilSuelo) => set({ ...e, suelo: s })}
              opciones={(['A', 'B', 'C', 'D', 'E'] as PerfilSuelo[]).map((s) => ({
                valor: s,
                texto: DESCRIPCION_PERFIL[s],
              }))}
              ayuda="El perfil F exige un estudio de amplificación en el sitio (A.2.10)."
            />
            <CampoSeleccion
              etiqueta="Grupo de uso (A.2.5.1)"
              valor={e.grupo}
              onCambio={(g: GrupoUso) => set({ ...e, grupo: g })}
              opciones={(['I', 'II', 'III', 'IV'] as GrupoUso[]).map((g) => ({
                valor: g,
                texto: DESCRIPCION_GRUPO[g],
              }))}
            />
          </Grupo>
          <Grupo titulo="Período fundamental (A.4.2)">
            <CampoSeleccion
              etiqueta="Sistema estructural (Tabla A.4.2-1)"
              valor={e.sistema}
              onCambio={(s: SistemaTa) => set({ ...e, sistema: s })}
              opciones={(Object.keys(TABLA_CT) as SistemaTa[]).map((k) => ({
                valor: k,
                texto: TABLA_CT[k].texto,
              }))}
            />
            <CampoSeleccion
              etiqueta="Método"
              valor={e.metodoPeriodo}
              onCambio={campo(e, set, 'metodoPeriodo')}
              opciones={[
                { valor: 'CtH', texto: 'Ta = Ct h^α (A.4.2-3)' },
                { valor: 'pisos', texto: 'Ta = 0.1N (A.4.2-5)' },
                { valor: 'analisis', texto: 'T de un análisis (≤ CuTa)' },
              ]}
            />
            {e.metodoPeriodo === 'analisis' && (
              <CampoNumero
                etiqueta="T del análisis"
                dim="tiempo"
                valor={e.Tanalisis}
                onCambio={campo(e, set, 'Tanalisis')}
              />
            )}
          </Grupo>
          <TablaEditable<Piso>
            titulo="Pisos (de abajo hacia arriba)"
            columnas={[
              { clave: 'altura', titulo: 'Altura de entrepiso', dim: 'longitud' },
              { clave: 'peso', titulo: 'Peso sísmico (M·g)', dim: 'fuerza' },
            ]}
            filas={e.pisos}
            onCambio={(pisos) => set({ ...e, pisos })}
            nuevaFila={(fs) => ({ ...(fs[fs.length - 1] ?? { altura: 3000, peso: 1000e3 }) })}
            minFilas={1}
          />
        </>
      }
      grafico={grafico}
      resultado={r}
      errores={errores}
      datosEntrada={[
        ['Municipio', mun ? `${mun.municipio} (${mun.departamento})` : 'Manual'],
        ['Aa / Av', v ? `${v.Aa} / ${v.Av}` : '—'],
        ['Perfil de suelo', DESCRIPCION_PERFIL[e.suelo]],
        ['Grupo de uso', DESCRIPCION_GRUPO[e.grupo]],
        ['Sistema', TABLA_CT[e.sistema].texto],
        [
          'Pisos',
          `${e.pisos.length}; altura total ${f(
            e.pisos.reduce((s, p) => s + p.altura, 0),
            'longitud',
          )}`,
        ],
      ]}
      resumen={
        v ? (
          <section>
            <div className="tabla-scroll">
              <table className="tabla">
                <tbody>
                  <tr>
                    <td>Fa / Fv / I</td>
                    <td className="n">
                      {formatear(v.Fa, 3)} / {formatear(v.Fv, 3)} / {formatear(v.I, 2)}
                    </td>
                  </tr>
                  <tr>
                    <td>T0 / TC / TL (s)</td>
                    <td className="n">
                      {formatear(v.T0, 3)} / {formatear(v.TC, 3)} / {formatear(v.TL, 3)}
                    </td>
                  </tr>
                  <tr>
                    <td>Ta / Cu / T de diseño (s)</td>
                    <td className="n">
                      {formatear(v.Ta, 3)} / {formatear(v.Cu, 3)} / {formatear(v.T, 3)}
                    </td>
                  </tr>
                  <tr>
                    <td>Sa (g) / k</td>
                    <td className="n">
                      {formatear(v.Sa, 4)} / {formatear(v.k, 3)}
                    </td>
                  </tr>
                  <tr>
                    <td>W / Vs ({uF})</td>
                    <td className="n">
                      {formatear(deInterna(v.W, 'fuerza', uF))} / {formatear(deInterna(v.Vs, 'fuerza', uF))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <h3>Fuerzas por nivel</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Nivel</th>
                    <th className="n">hx (m)</th>
                    <th className="n">Cvx</th>
                    <th className="n">Fx ({uF})</th>
                    <th className="n">Cortante ({uF})</th>
                    <th className="n">Vuelco ({uM})</th>
                  </tr>
                </thead>
                <tbody>
                  {[...v.fuerzas].reverse().map((p) => (
                    <tr key={p.nivel}>
                      <td>{p.nivel}</td>
                      <td className="n">{formatear(p.hx / 1000, 2)}</td>
                      <td className="n">{formatear(p.Cvx, 4)}</td>
                      <td className="n">{formatear(deInterna(p.Fx, 'fuerza', uF))}</td>
                      <td className="n">{formatear(deInterna(p.cortante, 'fuerza', uF))}</td>
                      <td className="n">{formatear(deInterna(p.momento, 'momento', uM))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null
      }
    />
  );
}
