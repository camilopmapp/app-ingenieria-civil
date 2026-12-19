import { barra } from '../../../engine/norma/nsr10/barras';
import { TABLA_C95B, XI_TIEMPO, type CasoDeflexion } from '../../../engine/norma/nsr10/concreto';
import {
  calcularViga,
  vigaPorDefecto,
  type EntradaViga,
  type TipoApoyo,
} from '../../../engine/concreto/vigas/viga';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra, SeccionSVG } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaViga;
export const defecto: E = vigaPorDefecto;

interface FilaTramo {
  L: number;
  wD: number;
  wL: number;
}
interface FilaApoyo {
  tipo: TipoApoyo;
  ancho: number;
}
interface FilaPuntual {
  tramo: number;
  a: number;
  PD: number;
  PL: number;
}

function EsquemaViga({ e }: { e: E }) {
  const Lt = e.tramos.reduce((s, t) => s + t.L, 0);
  const W = 600;
  const pad = 30;
  const esc = (W - 2 * pad) / Lt;
  let x = 0;
  const xs = [0, ...e.tramos.map((t) => (x += t.L))];
  const y = 50;
  return (
    <svg viewBox={`0 0 ${W} 100`} className="esquema" role="img" aria-label="Esquema de la viga">
      <line x1={pad} x2={pad + Lt * esc} y1={y} y2={y} className="svg-linea" strokeWidth={4} />
      {e.tramos.map((t, k) => {
        const x0 = pad + xs[k] * esc;
        const w = t.L * esc;
        return (
          <g key={k}>
            <rect x={x0} y={y - 22} width={w} height={14} fill="#2a6fdb" opacity={0.18} />
            <text x={x0 + w / 2} y={y - 26} textAnchor="middle" className="svg-texto">
              {formatear(t.L / 1000)} m
            </text>
            {t.puntuales.map((p, j) => (
              <line
                key={j}
                x1={x0 + p.a * esc}
                x2={x0 + p.a * esc}
                y1={y - 40}
                y2={y - 4}
                stroke="#d1495b"
                strokeWidth={2}
                markerEnd="url(#flecha)"
              />
            ))}
          </g>
        );
      })}
      {e.apoyos.map((a, k) => {
        const cx = pad + xs[k] * esc;
        if (a === 'libre') return null;
        if (a === 'empotrado')
          return (
            <rect
              key={k}
              x={cx - (k === 0 ? 8 : 0)}
              y={y - 18}
              width={8}
              height={36}
              className="svg-concreto"
            />
          );
        return <path key={k} d={`M${cx},${y + 2}l-9,16h18z`} className="svg-concreto" />;
      })}
      <defs>
        <marker id="flecha" markerWidth="8" markerHeight="8" refX="4" refY="7" orient="auto">
          <path d="M0,0L8,0L4,8z" fill="#d1495b" transform="rotate(-90 4 4)" />
        </marker>
      </defs>
    </svg>
  );
}

export default function Vigas({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularViga(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const uL = unidad('longitud');
  const uD = unidad('longitudSeccion');

  const tramos: FilaTramo[] = e.tramos.map((t) => ({ L: t.L, wD: t.wD, wL: t.wL }));
  const apoyos: FilaApoyo[] = e.apoyos.map((tipo, k) => ({ tipo, ancho: e.anchoApoyos[k] ?? 0 }));
  const puntuales: FilaPuntual[] = e.tramos.flatMap((t, k) =>
    t.puntuales.map((p) => ({ tramo: k + 1, ...p })),
  );

  const setTramos = (filas: FilaTramo[]) => {
    const nt = filas.length;
    const ap = [...e.apoyos];
    const an = [...e.anchoApoyos];
    while (ap.length < nt + 1) {
      ap.push('articulado');
      an.push(an[an.length - 1] ?? 300);
    }
    ap.length = nt + 1;
    an.length = nt + 1;
    set({
      ...e,
      tramos: filas.map((x, k) => ({ ...x, puntuales: e.tramos[k]?.puntuales ?? [] })),
      apoyos: ap,
      anchoApoyos: an,
    });
  };
  const setPuntuales = (filas: FilaPuntual[]) =>
    set({
      ...e,
      tramos: e.tramos.map((t, k) => ({
        ...t,
        puntuales: filas.filter((p) => Math.round(p.tramo) === k + 1).map(({ a, PD, PL }) => ({ a, PD, PL })),
      })),
    });

  const est = r?.valores.estaciones ?? [];
  const xm = (x: number) => deInterna(x, 'longitud', uL);
  const ym = (m: number) => deInterna(m, 'momento', uM);
  const yv = (v: number) => deInterna(v, 'fuerza', uV);

  const grafico = r ? (
    <>
      <EsquemaViga e={e} />
      <GraficoXY
        ejeX={{ titulo: `x (${uL})` }}
        ejeY={{ titulo: `Mu (${uM})`, invertido: true }}
        series={[
          {
            nombre: 'Mu máx',
            puntos: est.map((s) => [xm(s.xg), ym(s.MuMax)]),
            color: '#2a6fdb',
            relleno: true,
          },
          {
            nombre: 'Mu mín',
            puntos: est.map((s) => [xm(s.xg), ym(s.MuMin)]),
            color: '#d1495b',
            relleno: true,
          },
        ]}
        alto={240}
      />
      <GraficoXY
        ejeX={{ titulo: `x (${uL})` }}
        ejeY={{ titulo: `Vu (${uV})` }}
        series={[
          { nombre: 'Vu máx', puntos: est.map((s) => [xm(s.xg), yv(s.VuMax)]), color: '#2e9e6a' },
          { nombre: 'Vu mín', puntos: est.map((s) => [xm(s.xg), yv(s.VuMin)]), color: '#e09f3e' },
        ]}
        alto={200}
      />
      <GraficoXY
        ejeX={{ titulo: `x (${uL})` }}
        ejeY={{ titulo: `Deflexión a largo plazo (${uD})` }}
        series={[
          {
            nombre: 'Δ',
            puntos: est.map((s) => [xm(s.xg), deInterna(s.dServicio, 'longitudSeccion', uD)]),
            color: '#7b4fb8',
          },
        ]}
        alto={180}
      />
      <div className="graficos-fila dos">
        {r.valores.tramos.map((t, k) => (
          <SeccionSVG
            key={k}
            b={e.b}
            h={e.h}
            bf={e.bf}
            hf={e.hf}
            r={e.recubrimiento}
            dbE={barra(e.estribo).db}
            inf={{ n: t.barrasInf, db: barra(e.barraInf).db }}
            sup={{ n: e.montaje.cantidad, db: barra(e.montaje.numero).db }}
            titulo={`Tramo ${k + 1}, centro: ${t.barrasInf} ${barra(e.barraInf).id}`}
          />
        ))}
      </div>
    </>
  ) : null;

  const casos = Object.entries(TABLA_C95B) as [CasoDeflexion, (typeof TABLA_C95B)[CasoDeflexion]][];

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Materiales">
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero
              etiqueta="fy (longitudinal)"
              dim="esfuerzo"
              valor={e.fy}
              onCambio={campo(e, set, 'fy')}
            />
            <CampoNumero
              etiqueta="fyt (estribos)"
              dim="esfuerzo"
              valor={e.fyt}
              onCambio={campo(e, set, 'fyt')}
            />
          </Grupo>
          <Grupo titulo="Sección">
            <CampoNumero etiqueta="Ancho b" dim="longitudSeccion" valor={e.b} onCambio={campo(e, set, 'b')} />
            <CampoNumero
              etiqueta="Altura h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Ancho de ala bf (0 = rectangular)"
              dim="longitudSeccion"
              valor={e.bf}
              onCambio={campo(e, set, 'bf')}
              ayuda="Ancho efectivo según C.8.12"
            />
            <CampoNumero
              etiqueta="Espesor de ala hf"
              dim="longitudSeccion"
              valor={e.hf}
              onCambio={campo(e, set, 'hf')}
            />
            <CampoNumero
              etiqueta="Recubrimiento libre al estribo"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
              ayuda="Mínimo 40 mm en vigas interiores (C.7.7.1)"
            />
          </Grupo>
          <Grupo titulo="Refuerzo">
            <SelectorBarra
              etiqueta="Barra inferior"
              valor={e.barraInf}
              onCambio={campo(e, set, 'barraInf')}
              min={3}
            />
            <SelectorBarra
              etiqueta="Barra superior adicional"
              valor={e.barraSup}
              onCambio={campo(e, set, 'barraSup')}
              min={3}
            />
            <SelectorBarra
              etiqueta="Barra superior corrida (montaje)"
              valor={e.montaje.numero}
              onCambio={(v) => set({ ...e, montaje: { ...e.montaje, numero: v } })}
              min={3}
            />
            <CampoNumero
              etiqueta="Cantidad de barras corridas"
              valor={e.montaje.cantidad}
              onCambio={(v) => set({ ...e, montaje: { ...e.montaje, cantidad: Math.round(v) } })}
            />
            <SelectorBarra
              etiqueta="Estribo"
              valor={e.estribo}
              onCambio={campo(e, set, 'estribo')}
              min={2}
              max={5}
            />
            <CampoNumero
              etiqueta="Ramas del estribo"
              valor={e.ramas}
              onCambio={(v) => set({ ...e, ramas: Math.max(2, Math.round(v)) })}
            />
          </Grupo>
          <TablaEditable<FilaTramo>
            titulo="Tramos (cargas de servicio, sin peso propio)"
            columnas={[
              { clave: 'L', titulo: 'Luz', dim: 'longitud' },
              { clave: 'wD', titulo: 'wD', dim: 'fuerzaPorLongitud' },
              { clave: 'wL', titulo: 'wL', dim: 'fuerzaPorLongitud' },
            ]}
            filas={tramos}
            onCambio={setTramos}
            nuevaFila={(fs) => ({ ...(fs[fs.length - 1] ?? { L: 5000, wD: 15, wL: 8 }) })}
            minFilas={1}
          />
          <TablaEditable<FilaApoyo>
            titulo="Apoyos (de izquierda a derecha)"
            columnas={[
              {
                clave: 'tipo',
                titulo: 'Tipo',
                tipo: [
                  { valor: 'articulado', texto: 'Articulado' },
                  { valor: 'empotrado', texto: 'Empotrado' },
                  { valor: 'libre', texto: 'Libre (voladizo)' },
                ],
              },
              { clave: 'ancho', titulo: 'Ancho del apoyo', dim: 'longitudSeccion' },
            ]}
            filas={apoyos}
            onCambio={(fs) =>
              set({ ...e, apoyos: fs.map((x) => x.tipo), anchoApoyos: fs.map((x) => x.ancho) })
            }
          />
          <TablaEditable<FilaPuntual>
            titulo="Cargas puntuales (servicio)"
            columnas={[
              { clave: 'tramo', titulo: 'Tramo' },
              { clave: 'a', titulo: 'Distancia', dim: 'longitud' },
              { clave: 'PD', titulo: 'PD', dim: 'fuerza' },
              { clave: 'PL', titulo: 'PL', dim: 'fuerza' },
            ]}
            filas={puntuales}
            onCambio={setPuntuales}
            nuevaFila={() => ({ tramo: 1, a: e.tramos[0].L / 2, PD: 10000, PL: 5000 })}
          />
          <Grupo titulo="Opciones">
            <CampoCasilla
              etiqueta="Incluir peso propio (24 kN/m³ × 9,8/10)"
              valor={e.pesoPropio}
              onCambio={campo(e, set, 'pesoPropio')}
            />
            <CampoCasilla
              etiqueta="Patrones de carga viva (C.8.11.2)"
              valor={e.patronVivo}
              onCambio={campo(e, set, 'patronVivo')}
            />
            <CampoSeleccion
              etiqueta="Límite de deflexión (Tabla C.9.5(b))"
              valor={e.casoDeflexion}
              onCambio={campo(e, set, 'casoDeflexion')}
              opciones={casos.map(([k, v]) => ({ valor: k, texto: `ℓ/${v.divisor}: ${v.descripcion}` }))}
            />
            <CampoSeleccion
              etiqueta="Duración de la carga sostenida (ξ)"
              valor={e.xiMeses}
              onCambio={campo(e, set, 'xiMeses')}
              opciones={XI_TIEMPO.map((x) => ({ valor: x.meses, texto: `${x.texto} (ξ = ${x.xi})` }))}
            />
            <CampoNumero
              etiqueta="Fracción de la carga viva sostenida (0 a 1)"
              valor={e.fraccionLSostenida}
              onCambio={campo(e, set, 'fraccionLSostenida')}
            />
            <CampoNumero
              etiqueta="Longitud comercial de barras"
              dim="longitud"
              valor={e.longitudComercial}
              onCambio={campo(e, set, 'longitudComercial')}
            />
          </Grupo>
        </>
      }
      grafico={grafico}
      resultado={r}
      errores={errores}
      cantidades={r?.valores.cantidades}
      datosEntrada={[
        ["f'c / fy / fyt", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')} / ${f(e.fyt, 'esfuerzo')}`],
        ['Sección b × h', `${f(e.b, 'longitudSeccion')} × ${f(e.h, 'longitudSeccion')}`],
        ...(e.bf > e.b
          ? [
              ['Ala bf × hf', `${f(e.bf, 'longitudSeccion')} × ${f(e.hf, 'longitudSeccion')}`] as [
                string,
                string,
              ],
            ]
          : []),
        ['Recubrimiento libre', f(e.recubrimiento, 'longitudSeccion')],
        ...e.tramos.map(
          (t, k) =>
            [
              `Tramo ${k + 1}`,
              `L = ${f(t.L, 'longitud')}; wD = ${f(t.wD, 'fuerzaPorLongitud')}; wL = ${f(t.wL, 'fuerzaPorLongitud')}${t.puntuales.length ? `; ${t.puntuales.length} cargas puntuales` : ''}`,
            ] as [string, string],
        ),
        [
          'Apoyos',
          e.apoyos.map((a, k) => `${k + 1}: ${a} (${f(e.anchoApoyos[k], 'longitudSeccion')})`).join('; '),
        ],
        ['Peso propio', e.pesoPropio ? 'Incluido' : 'No incluido'],
        ['Patrones de carga viva', e.patronVivo ? 'Sí' : 'No'],
        ['Límite de deflexión', `ℓ/${TABLA_C95B[e.casoDeflexion].divisor}`],
      ]}
      resumen={
        r ? (
          <section>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Tramo</th>
                    <th className="n">Mu⁺ ({uM})</th>
                    <th className="n">Mu⁻ izq / der</th>
                    <th className="n">Vu izq / der ({uV})</th>
                    <th>Inferior</th>
                    <th>Estribos</th>
                    <th className="n">Δ / límite ({uD})</th>
                  </tr>
                </thead>
                <tbody>
                  {r.valores.tramos.map((t, k) => (
                    <tr key={k}>
                      <td>{k + 1}</td>
                      <td className="n">{formatear(ym(t.MuPos))}</td>
                      <td className="n">
                        {formatear(ym(t.MuNegIzq))} / {formatear(ym(t.MuNegDer))}
                      </td>
                      <td className="n">
                        {formatear(yv(t.VuIzq))} / {formatear(yv(t.VuDer))}
                      </td>
                      <td>{t.barrasInf ? `${t.barrasInf} ${barra(e.barraInf).id}` : '—'}</td>
                      <td>
                        {barra(e.estribo).id} c/{t.sEstribo}
                        {t.zonaConfinada > 0 && t.sEstribo !== t.sEstriboCentro
                          ? ` (centro c/${t.sEstriboCentro})`
                          : ''}{' '}
                        mm
                      </td>
                      <td className="n">
                        {formatear(deInterna(t.deflexionLargoPlazo, 'longitudSeccion', uD))} /{' '}
                        {formatear(deInterna(t.deflexionLimite, 'longitudSeccion', uD))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Despiece</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Elemento</th>
                    <th>Barra</th>
                    <th className="n">Cant.</th>
                    <th className="n">Longitud c/u (m)</th>
                  </tr>
                </thead>
                <tbody>
                  {r.valores.despiece.map((d, k) => (
                    <tr key={k}>
                      <td>{d.descripcion}</td>
                      <td>{barra(d.numero).id}</td>
                      <td className="n">{d.cantidad}</td>
                      <td className="n">{formatear(d.longitud / 1000, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              Reacciones mayoradas máximas:{' '}
              {r.valores.reaccionesMax.map((R, k) => `${k + 1}: ${f(R, 'fuerza')}`).join(' · ')}
            </p>
          </section>
        ) : null
      }
    />
  );
}
