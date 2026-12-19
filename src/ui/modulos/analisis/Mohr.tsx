import {
  calcularMohr,
  esfuerzosCombinados,
  type EntradaCombinados,
  type ValoresMohr,
} from '../../../engine/analisis/mohr/mohr';
import { Traza } from '../../../engine/traza';
import { formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { marcas } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import type { PropsModulo } from '../../tipos';

export interface EntradaMohrUI {
  modo: 'directo' | 'combinados';
  sx: number;
  sy: number;
  txy: number;
  sz: number;
  tyz: number;
  tzx: number;
  theta: number;
  fy: number;
  comb: EntradaCombinados;
}

export const defecto: EntradaMohrUI = {
  modo: 'directo',
  sx: 50,
  sy: -10,
  txy: 40,
  sz: 0,
  tyz: 0,
  tzx: 0,
  theta: (30 * Math.PI) / 180,
  fy: 250,
  comb: {
    N: 20e3,
    A: 1963.5,
    M: 500e3,
    y: 25,
    I: 306796,
    V: 0,
    Q: 0,
    t: 50,
    T: 400e3,
    rho: 25,
    J: 613592,
  },
};

function calcular(e: EntradaMohrUI) {
  if (e.modo === 'directo')
    return calcularMohr({
      sx: e.sx,
      sy: e.sy,
      txy: e.txy,
      sz: e.sz,
      tyz: e.tyz,
      tzx: e.tzx,
      theta: e.theta,
      fy: e.fy,
    });
  const t = new Traza();
  const c = esfuerzosCombinados(e.comb, t);
  const r = calcularMohr({ sx: c.sx, sy: 0, txy: c.txy, theta: e.theta, fy: e.fy });
  return { ...r, pasos: [...t.pasos, ...r.pasos] };
}

function Circulo({ v, sx, sy, txy }: { v: ValoresMohr; sx: number; sy: number; txy: number }) {
  const [p1, p2, p3] = v.principales;
  const W = 520;
  const H = 400;
  const pad = 48;
  const smin = Math.min(p3, v.centro - v.radio, 0);
  const smax = Math.max(p1, v.centro + v.radio, 0);
  const tmax = Math.max((p1 - p3) / 2, v.radio, 1e-9);
  const ancho = Math.max(smax - smin, 1e-9);
  const esc = Math.min((W - 2 * pad) / ancho, (H - 2 * pad) / (2 * tmax));
  const ox = pad + (W - 2 * pad - ancho * esc) / 2 - smin * esc;
  const oy = H / 2;
  // Convención gráfica: τ positivo hacia abajo (así el giro en el círculo tiene el mismo sentido que en el elemento)
  const X = (s: number) => ox + s * esc;
  const Y = (t: number) => oy + t * esc;
  const circ = (a: number, b: number, k: number, cls: string) => (
    <circle key={k} cx={X((a + b) / 2)} cy={oy} r={(Math.abs(a - b) / 2) * esc} className={cls} />
  );
  const ticks = marcas(smin, smax, 6);
  const tr = v.transformado;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="esquema" role="img" aria-label="Círculo de Mohr">
      <line x1={pad / 2} x2={W - pad / 2} y1={oy} y2={oy} className="svg-eje" />
      <line x1={X(0)} x2={X(0)} y1={pad / 2} y2={H - pad / 2} className="svg-eje" />
      {ticks.map((s) => (
        <text key={s} x={X(s)} y={oy + 14} className="svg-texto" fontSize={10} textAnchor="middle">
          {formatear(s)}
        </text>
      ))}
      <text x={W - pad / 2} y={oy - 6} className="svg-texto" fontSize={12} textAnchor="end">
        σ (MPa)
      </text>
      <text x={X(0) + 6} y={H - pad / 2} className="svg-texto" fontSize={12}>
        τ (+ hacia abajo)
      </text>
      {[circ(p1, p3, 0, 'mohr-ext'), circ(p1, p2, 1, 'mohr-aux'), circ(p2, p3, 2, 'mohr-aux')]}
      <circle cx={X(v.centro)} cy={oy} r={v.radio * esc} className="mohr-plano" />
      <line x1={X(sx)} y1={Y(txy)} x2={X(sy)} y2={Y(-txy)} className="mohr-diam" />
      <line x1={X(tr.sx)} y1={Y(tr.txy)} x2={X(tr.sy)} y2={Y(-tr.txy)} className="mohr-diam2" />
      {[
        { s: sx, t: txy, l: 'X' },
        { s: sy, t: -txy, l: 'Y' },
        { s: tr.sx, t: tr.txy, l: "X'" },
      ].map((p) => (
        <g key={p.l}>
          <circle cx={X(p.s)} cy={Y(p.t)} r={4} className="mohr-punto" />
          <text x={X(p.s) + 6} y={Y(p.t) - 6} className="svg-texto" fontSize={12}>
            {p.l}
          </text>
        </g>
      ))}
      {[
        { s: p1, l: 'σ1' },
        { s: p2, l: 'σ2' },
        { s: p3, l: 'σ3' },
      ].map((p) => (
        <text key={p.l} x={X(p.s)} y={oy - 6} className="svg-texto" fontSize={11} textAnchor="middle">
          {p.l}
        </text>
      ))}
    </svg>
  );
}

export default function Mohr({ entradas: e, setEntradas: set }: PropsModulo<EntradaMohrUI>) {
  const { r, errores } = useCalculo(() => calcular(e), [e]);
  const f = useFormato();
  const v = r?.valores;
  const c = e.comb;
  const setC = (k: keyof EntradaCombinados) => (x: number) => set({ ...e, comb: { ...c, [k]: x } });
  const entradaPlano =
    e.modo === 'directo' ? { sx: e.sx, sy: e.sy, txy: e.txy } : { ...esfuerzosCombinados(c), sy: 0 };
  const grados = (x: number) => `${formatear((x * 180) / Math.PI, 2)}°`;
  return (
    <ModuloLayout
      entradas={
        <>
          <CampoSeleccion
            etiqueta="Datos"
            valor={e.modo}
            onCambio={(modo) => set({ ...e, modo })}
            opciones={[
              { valor: 'directo', texto: 'Estado de esfuerzos (σ, τ)' },
              { valor: 'combinados', texto: 'Esfuerzos combinados en un punto de una sección' },
            ]}
          />
          {e.modo === 'directo' ? (
            <>
              <Grupo titulo="Esfuerzos en el plano xy">
                <CampoNumero etiqueta="σx" dim="esfuerzo" valor={e.sx} onCambio={(sx) => set({ ...e, sx })} />
                <CampoNumero etiqueta="σy" dim="esfuerzo" valor={e.sy} onCambio={(sy) => set({ ...e, sy })} />
                <CampoNumero
                  etiqueta="τxy"
                  dim="esfuerzo"
                  valor={e.txy}
                  onCambio={(txy) => set({ ...e, txy })}
                />
              </Grupo>
              <Grupo titulo="Fuera del plano (0 para esfuerzo plano)">
                <CampoNumero etiqueta="σz" dim="esfuerzo" valor={e.sz} onCambio={(sz) => set({ ...e, sz })} />
                <CampoNumero
                  etiqueta="τyz"
                  dim="esfuerzo"
                  valor={e.tyz}
                  onCambio={(tyz) => set({ ...e, tyz })}
                />
                <CampoNumero
                  etiqueta="τzx"
                  dim="esfuerzo"
                  valor={e.tzx}
                  onCambio={(tzx) => set({ ...e, tzx })}
                />
              </Grupo>
            </>
          ) : (
            <>
              <Grupo titulo="Fuerza axial y flexión">
                <CampoNumero etiqueta="N (tracción +)" dim="fuerza" valor={c.N} onCambio={setC('N')} />
                <CampoNumero etiqueta="A" dim="area" valor={c.A} onCambio={setC('A')} />
                <CampoNumero etiqueta="M" dim="momento" valor={c.M} onCambio={setC('M')} />
                <CampoNumero
                  etiqueta="y del punto (+ hacia la fibra en tracción)"
                  dim="longitudSeccion"
                  valor={c.y}
                  onCambio={setC('y')}
                />
                <CampoNumero etiqueta="I" dim="inercia" valor={c.I} onCambio={setC('I')} />
              </Grupo>
              <Grupo titulo="Cortante y torsión">
                <CampoNumero etiqueta="V" dim="fuerza" valor={c.V} onCambio={setC('V')} />
                <CampoNumero
                  etiqueta="Q sobre el punto"
                  dim="moduloSeccion"
                  valor={c.Q}
                  onCambio={setC('Q')}
                />
                <CampoNumero
                  etiqueta="t (ancho en el punto)"
                  dim="longitudSeccion"
                  valor={c.t}
                  onCambio={setC('t')}
                />
                <CampoNumero etiqueta="T" dim="momento" valor={c.T} onCambio={setC('T')} />
                <CampoNumero
                  etiqueta="ρ (distancia al centro)"
                  dim="longitudSeccion"
                  valor={c.rho}
                  onCambio={setC('rho')}
                />
                <CampoNumero etiqueta="J" dim="inercia" valor={c.J} onCambio={setC('J')} />
              </Grupo>
            </>
          )}
          <Grupo titulo="Transformación y falla">
            <CampoNumero
              etiqueta="Ángulo θ del elemento girado (antihorario +)"
              dim="angulo"
              valor={e.theta}
              onCambio={(theta) => set({ ...e, theta })}
            />
            <CampoNumero
              etiqueta="Esfuerzo de fluencia fy (0 = no verificar)"
              dim="esfuerzo"
              valor={e.fy}
              onCambio={(fy) => set({ ...e, fy })}
              min={0}
            />
          </Grupo>
        </>
      }
      grafico={v ? <Circulo v={v} {...entradaPlano} /> : null}
      resultado={r}
      errores={errores}
      datosEntrada={
        e.modo === 'directo'
          ? [
              ['σx, σy, τxy', `${f(e.sx, 'esfuerzo')}, ${f(e.sy, 'esfuerzo')}, ${f(e.txy, 'esfuerzo')}`],
              ['σz, τyz, τzx', `${f(e.sz, 'esfuerzo')}, ${f(e.tyz, 'esfuerzo')}, ${f(e.tzx, 'esfuerzo')}`],
              ['θ', grados(e.theta)],
            ]
          : [
              ['N, A', `${f(c.N, 'fuerza')}, ${f(c.A, 'area')}`],
              ['M, y, I', `${f(c.M, 'momento')}, ${f(c.y, 'longitudSeccion')}, ${f(c.I, 'inercia')}`],
              ['V, Q, t', `${f(c.V, 'fuerza')}, ${f(c.Q, 'moduloSeccion')}, ${f(c.t, 'longitudSeccion')}`],
              ['T, ρ, J', `${f(c.T, 'momento')}, ${f(c.rho, 'longitudSeccion')}, ${f(c.J, 'inercia')}`],
              ['θ', grados(e.theta)],
            ]
      }
      resumen={
        v ? (
          <table className="tabla">
            <tbody>
              <tr>
                <td>Esfuerzos principales σ1, σ2, σ3</td>
                <td className="n">{v.principales.map((p) => f(p, 'esfuerzo')).join(' · ')}</td>
              </tr>
              <tr>
                <td>Plano principal θp (de σ1 en el plano xy)</td>
                <td className="n">{grados(v.thetaP)}</td>
              </tr>
              <tr>
                <td>Cortante máximo en el plano / absoluto</td>
                <td className="n">
                  {f(v.tauMaxPlano, 'esfuerzo')} / {f(v.tauMaxAbs, 'esfuerzo')}
                </td>
              </tr>
              <tr>
                <td>Elemento girado: σx′, σy′, τx′y′</td>
                <td className="n">
                  {f(v.transformado.sx, 'esfuerzo')} · {f(v.transformado.sy, 'esfuerzo')} ·{' '}
                  {f(v.transformado.txy, 'esfuerzo')}
                </td>
              </tr>
              <tr>
                <td>von Mises / Tresca</td>
                <td className="n">
                  {f(v.vonMises, 'esfuerzo')} / {f(v.tresca, 'esfuerzo')}
                </td>
              </tr>
            </tbody>
          </table>
        ) : null
      }
    />
  );
}
