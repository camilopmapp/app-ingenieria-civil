import { barra } from '../../../engine/norma/nsr10/barras';
import {
  alturaEn,
  calcularCartelas,
  cartelasPorDefecto,
  type ApoyoCartela,
  type EntradaCartelas,
} from '../../../engine/concreto/vigas/cartelas';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaCartelas;
export const defecto: E = cartelasPorDefecto;

interface FilaTramo {
  L: number;
  wD: number;
  wL: number;
  aIzq: number;
  dhIzq: number;
  aDer: number;
  dhDer: number;
}
interface FilaApoyo {
  tipo: ApoyoCartela;
  ancho: number;
}

/** Alzado a escala horizontal con la altura exagerada para que se lean las cartelas. */
function Alzado({ e }: { e: E }) {
  const W = 560;
  const total = e.tramos.reduce((s, t) => s + t.L, 0);
  const sx = (W - 20) / total;
  const hMax = Math.max(
    ...e.tramos.flatMap((t, k) => [alturaEn(e, k, 0), alturaEn(e, k, t.L), alturaEn(e, k, t.L / 2)]),
  );
  const sy = 70 / hMax;
  const y0 = 26;
  const puntos: string[] = [];
  let xg = 0;
  e.tramos.forEach((t, k) => {
    for (let q = 0; q <= 80; q++) {
      const x = (t.L * q) / 80;
      puntos.push(`${10 + (xg + x) * sx},${y0 + alturaEn(e, k, x) * sy}`);
    }
    xg += t.L;
  });
  const fondo = `M10,${y0} L${10 + total * sx},${y0} L${puntos.slice().reverse().join(' L')} Z`;
  const apoyosX: number[] = [0];
  e.tramos.forEach((t) => apoyosX.push(apoyosX[apoyosX.length - 1] + t.L));
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${y0 + 70 + 60}`} role="img" aria-label="Alzado de la viga con cartelas">
        <path d={fondo} className="svg-concreto" />
        {apoyosX.map((x, q) => {
          const c = (e.anchoApoyos[q] ?? 0) * sx;
          const yb = y0 + 70 + 8;
          return (
            <g key={q}>
              <rect
                x={10 + x * sx - c / 2}
                y={yb - 6}
                width={Math.max(c, 3)}
                height={22}
                fill="var(--texto, #444)"
                opacity={0.45}
              />
              {e.apoyos[q] === 'empotrado' ? (
                <line
                  x1={10 + x * sx - 8}
                  x2={10 + x * sx + 8}
                  y1={yb + 18}
                  y2={yb + 18}
                  stroke="currentColor"
                  strokeWidth={3}
                />
              ) : null}
            </g>
          );
        })}
        {e.tramos.map((t, k) => (
          <text key={k} x={10 + (apoyosX[k] + t.L / 2) * sx} y={16} textAnchor="middle" className="svg-texto">
            {formatear(t.L / 1000, 2)} m
          </text>
        ))}
        <text x={W / 2} y={y0 + 70 + 52} textAnchor="middle" className="svg-texto">
          Escala vertical exagerada · h = {formatear(e.h, 0)} mm ·{' '}
          {e.forma === 'recta' ? 'cartelas rectas' : 'cartelas parabólicas'}
        </text>
      </svg>
    </figure>
  );
}

export default function VigaCartelas({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularCartelas(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const uL = unidad('longitud');
  const uD = unidad('longitudSeccion');
  const xm = (x: number) => deInterna(x, 'longitud', uL);
  const ym = (m: number) => deInterna(m, 'momento', uM);
  const yv = (v: number) => deInterna(v, 'fuerza', uV);
  const v = r?.valores;
  const est = v?.estaciones ?? [];

  const tramos: FilaTramo[] = e.tramos.map((t) => ({
    L: t.L,
    wD: t.wD,
    wL: t.wL,
    aIzq: t.izq.a,
    dhIzq: t.izq.dh,
    aDer: t.der.a,
    dhDer: t.der.dh,
  }));
  const apoyos: FilaApoyo[] = e.apoyos.map((tipo, k) => ({ tipo, ancho: e.anchoApoyos[k] ?? 0 }));
  const setTramos = (filas: FilaTramo[]) => {
    const nt = filas.length;
    const ap = [...e.apoyos];
    const an = [...e.anchoApoyos];
    while (ap.length < nt + 1) {
      ap.push('articulado');
      an.push(an[an.length - 1] ?? 400);
    }
    ap.length = nt + 1;
    an.length = nt + 1;
    set({
      ...e,
      tramos: filas.map((x) => ({
        L: x.L,
        wD: x.wD,
        wL: x.wL,
        izq: { a: x.aIzq, dh: x.dhIzq },
        der: { a: x.aDer, dh: x.dhDer },
      })),
      apoyos: ap,
      anchoApoyos: an,
    });
  };

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Materiales">
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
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
              etiqueta="Altura h fuera de las cartelas"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoSeleccion
              etiqueta="Forma de las cartelas"
              valor={e.forma}
              onCambio={campo(e, set, 'forma')}
              opciones={[
                { valor: 'recta', texto: 'Recta (lineal)' },
                { valor: 'parabolica', texto: 'Parabólica' },
              ]}
            />
            <CampoNumero
              etiqueta="Recubrimiento libre al estribo"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
          </Grupo>
          <Grupo titulo="Refuerzo">
            <SelectorBarra
              etiqueta="Barra inferior"
              valor={e.barraInf}
              onCambio={campo(e, set, 'barraInf')}
              min={4}
            />
            <SelectorBarra
              etiqueta="Barra superior"
              valor={e.barraSup}
              onCambio={campo(e, set, 'barraSup')}
              min={4}
            />
            <SelectorBarra
              etiqueta="Barra del estribo"
              valor={e.estribo}
              onCambio={campo(e, set, 'estribo')}
              min={3}
              max={5}
            />
            <CampoNumero
              etiqueta="Ramas del estribo"
              valor={e.ramas}
              onCambio={(x) => set({ ...e, ramas: Math.max(2, Math.round(x)) })}
            />
          </Grupo>
          <TablaEditable<FilaTramo>
            titulo="Tramos y cartelas (cargas de servicio sin peso propio; a se mide desde la cara del apoyo)"
            columnas={[
              { clave: 'L', titulo: 'Luz entre ejes', dim: 'longitud' },
              { clave: 'wD', titulo: 'wD', dim: 'fuerzaPorLongitud' },
              { clave: 'wL', titulo: 'wL', dim: 'fuerzaPorLongitud' },
              { clave: 'aIzq', titulo: 'a izq.', dim: 'longitudSeccion' },
              { clave: 'dhIzq', titulo: 'Δh izq.', dim: 'longitudSeccion' },
              { clave: 'aDer', titulo: 'a der.', dim: 'longitudSeccion' },
              { clave: 'dhDer', titulo: 'Δh der.', dim: 'longitudSeccion' },
            ]}
            filas={tramos}
            onCambio={setTramos}
            nuevaFila={(fs) => ({
              ...(fs[fs.length - 1] ?? { L: 6000, wD: 15, wL: 8, aIzq: 0, dhIzq: 0, aDer: 0, dhDer: 0 }),
            })}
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
                ],
              },
              { clave: 'ancho', titulo: 'Ancho del apoyo', dim: 'longitudSeccion' },
            ]}
            filas={apoyos}
            onCambio={(fs) =>
              set({ ...e, apoyos: fs.map((x) => x.tipo), anchoApoyos: fs.map((x) => x.ancho) })
            }
          />
          <Grupo titulo="Opciones">
            <CampoCasilla
              etiqueta="Incluir peso propio (variable con la altura)"
              valor={e.pesoPropio}
              onCambio={campo(e, set, 'pesoPropio')}
            />
            <CampoCasilla
              etiqueta="Disposiciones de carga viva (C.8.11.2)"
              valor={e.patronVivo}
              onCambio={campo(e, set, 'patronVivo')}
            />
          </Grupo>
        </>
      }
      grafico={
        <>
          <Alzado e={e} />
          {est.length ? (
            <>
              <GraficoXY
                ejeX={{ titulo: `x (${uL})` }}
                ejeY={{ titulo: `Mu (${uM})`, invertido: true }}
                series={[
                  {
                    nombre: 'Con cartelas, máx',
                    puntos: est.map((s) => [xm(s.xg), ym(s.MuMax)]),
                    color: '#2a6fdb',
                    relleno: true,
                  },
                  {
                    nombre: 'Con cartelas, mín',
                    puntos: est.map((s) => [xm(s.xg), ym(s.MuMin)]),
                    color: '#d1495b',
                    relleno: true,
                  },
                  {
                    nombre: 'Prismática',
                    puntos: est.map((s) => [xm(s.xg), ym(s.MuMinPrismatica)]),
                    color: '#555',
                    discontinua: true,
                  },
                  {
                    nombre: '',
                    puntos: est.map((s) => [xm(s.xg), ym(s.MuMaxPrismatica)]),
                    color: '#555',
                    discontinua: true,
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
                alto={190}
              />
            </>
          ) : null}
        </>
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ["f'c / fy / fyt", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')} / ${f(e.fyt, 'esfuerzo')}`],
        ['Sección b × h', `${f(e.b, 'longitudSeccion')} × ${f(e.h, 'longitudSeccion')}`],
        ['Cartelas', e.forma === 'recta' ? 'Rectas' : 'Parabólicas'],
        ...e.tramos.map(
          (t, k) =>
            [
              `Tramo ${k + 1}`,
              `L = ${f(t.L, 'longitud')}; wD = ${f(t.wD, 'fuerzaPorLongitud')}; wL = ${f(t.wL, 'fuerzaPorLongitud')}; cartela izq. ${f(t.izq.a, 'longitudSeccion')} × ${f(t.izq.dh, 'longitudSeccion')}; der. ${f(t.der.a, 'longitudSeccion')} × ${f(t.der.dh, 'longitudSeccion')}`,
            ] as [string, string],
        ),
        [
          'Apoyos',
          e.apoyos.map((a, k) => `${k + 1}: ${a} (${f(e.anchoApoyos[k], 'longitudSeccion')})`).join('; '),
        ],
        [
          'Barras',
          `inferior ${barra(e.barraInf).id}, superior ${barra(e.barraSup).id}, estribo ${barra(e.estribo).id} de ${e.ramas} ramas`,
        ],
        [
          'Peso propio / patrones de carga viva',
          `${e.pesoPropio ? 'sí' : 'no'} / ${e.patronVivo ? 'sí' : 'no'}`,
        ],
      ]}
      resumen={
        v ? (
          <section>
            <h3>Efecto de las cartelas</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Tramo</th>
                    <th className="n">Mu⁻ izq. ({uM})</th>
                    <th className="n">Mu⁺ ({uM})</th>
                    <th className="n">Mu⁻ der. ({uM})</th>
                    <th>Inferior</th>
                    <th>Estribos {barra(e.estribo).id}</th>
                  </tr>
                </thead>
                <tbody>
                  {v.tramos.map((t, k) => (
                    <tr key={k}>
                      <td>{k + 1}</td>
                      <td className="n">
                        {formatear(ym(t.MuNegIzq))}
                        <span className="ayuda"> ({formatear(ym(t.MuNegIzqPrismatica))})</span>
                      </td>
                      <td className="n">
                        {formatear(ym(t.MuPos))}
                        <span className="ayuda"> ({formatear(ym(t.MuPosPrismatica))})</span>
                      </td>
                      <td className="n">
                        {formatear(ym(t.MuNegDer))}
                        <span className="ayuda"> ({formatear(ym(t.MuNegDerPrismatica))})</span>
                      </td>
                      <td>
                        {t.barrasInf} {barra(e.barraInf).id}
                      </td>
                      <td>
                        c/{formatear(t.sCartela, 0)} mm en cartelas, c/{formatear(t.sCentro, 0)} mm al centro
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              Entre paréntesis, los momentos de la misma viga sin cartelas (prismática de altura h). Momentos
              en las caras de los apoyos (C.8.9.3).
            </p>
            <h3>Secciones críticas a flexión</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Tramo</th>
                    <th>Sección</th>
                    <th className="n">h ({uD})</th>
                    <th className="n">d ({uD})</th>
                    <th className="n">Mu ({uM})</th>
                    <th className="n">As req. (mm²)</th>
                    <th>Barras</th>
                  </tr>
                </thead>
                <tbody>
                  {v.secciones.map((s, q) => (
                    <tr key={q}>
                      <td>{s.tramo + 1}</td>
                      <td>{s.nombre}</td>
                      <td className="n">{formatear(deInterna(s.h, 'longitudSeccion', uD), 0)}</td>
                      <td className="n">{formatear(deInterna(s.d, 'longitudSeccion', uD), 0)}</td>
                      <td className="n">
                        {s.negativo ? '−' : ''}
                        {formatear(ym(s.Mu))}
                      </td>
                      <td className="n">{formatear(s.AsReq, 0)}</td>
                      <td>
                        {s.barras} {barra(s.negativo ? e.barraSup : e.barraInf).id}{' '}
                        {s.negativo ? 'arriba' : 'abajo'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              Superior por apoyo:{' '}
              {v.barrasSupApoyo
                .map((nb, q) => `${q + 1}: ${nb ? `${nb} ${barra(e.barraSup).id}` : 'montaje'}`)
                .join(' · ')}
              . Reacciones mayoradas:{' '}
              {v.reaccionesMax.map((R, q) => `${q + 1}: ${f(R, 'fuerza')}`).join(' · ')}.
            </p>
          </section>
        ) : null
      }
    />
  );
}
