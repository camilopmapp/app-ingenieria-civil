import { barra } from '../../../engine/norma/nsr10/barras';
import { TABLA_C95B, XI_TIEMPO, type CasoDeflexion } from '../../../engine/norma/nsr10/concreto';
import { calcularLosa, losaPorDefecto, type EntradaLosa } from '../../../engine/concreto/losas/losa';
import type { TipoApoyoContinuo } from '../../../engine/concreto/continua';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaLosa;
export const defecto: E = losaPorDefecto;

interface FilaTramo {
  L: number;
  qD: number;
  qL: number;
}
interface FilaApoyo {
  tipo: TipoApoyoContinuo;
  ancho: number;
}

/** Corte transversal de la losa (perpendicular a la luz), con el refuerzo inferior del primer tramo. */
function CorteLosa({ e, nInf, sInf, sTemp }: { e: E; nInf: number; sInf: number; sTemp: number }) {
  const ali = e.tipo === 'aligerada';
  const ancho = ali ? 2 * e.sNervios : 1000;
  const W = 340;
  const esc = (W - 20) / ancho;
  const H = e.h * esc;
  const x0 = 10;
  const y0 = 24;
  const rB = (num: number) => Math.max(2, (barra(num).db / 2) * esc);
  const yInf = y0 + H - (e.recubrimiento + barra(e.barraInf).db / 2) * esc;
  const elementos: React.ReactNode[] = [];
  if (ali) {
    const path: string[] = [`M${x0},${y0}h${ancho * esc}v${e.hf * esc}`];
    for (let k = 1; k >= 0; k--) {
      const cx = (k + 0.5) * e.sNervios;
      path.push(`H${x0 + (cx + e.bw / 2) * esc}V${y0 + H}H${x0 + (cx - e.bw / 2) * esc}V${y0 + e.hf * esc}`);
    }
    path.push(`H${x0}z`);
    elementos.push(<path key="c" d={path.join('')} className="svg-concreto" />);
    for (let k = 0; k < 2; k++) {
      const cx = (k + 0.5) * e.sNervios;
      const nb = Math.max(1, nInf);
      for (let j = 0; j < nb; j++) {
        const dx = nb === 1 ? 0 : (j / (nb - 1) - 0.5) * (e.bw - 2 * e.recubrimiento - barra(e.barraInf).db);
        elementos.push(
          <circle
            key={`b${k}${j}`}
            cx={x0 + (cx + dx) * esc}
            cy={yInf}
            r={rB(e.barraInf)}
            className="svg-barra"
          />,
        );
      }
    }
  } else {
    elementos.push(<rect key="c" x={x0} y={y0} width={ancho * esc} height={H} className="svg-concreto" />);
    if (sInf > 0)
      for (let x = sInf / 2; x < ancho; x += sInf)
        elementos.push(
          <circle key={`b${x}`} cx={x0 + x * esc} cy={yInf} r={rB(e.barraInf)} className="svg-barra" />,
        );
  }
  // refuerzo de temperatura (paralelo al corte): línea
  const yT = y0 + (e.recubrimiento + barra(e.barraTemp).db / 2) * esc;
  elementos.push(
    <line key="t" x1={x0 + 4} x2={x0 + ancho * esc - 4} y1={yT} y2={yT} stroke="#d1495b" strokeWidth={1.5} />,
  );
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${H + 44}`} role="img" aria-label="Corte de la losa">
        <text x={W / 2} y={14} textAnchor="middle" className="svg-texto">
          {ali ? `Corte: 2 nervios a ${formatear(e.sNervios, 0)} mm` : 'Corte: franja de 1 m'}
        </text>
        {elementos}
        <text x={W / 2} y={H + 40} textAnchor="middle" className="svg-texto">
          h = {formatear(e.h, 0)} mm · temperatura {barra(e.barraTemp).id} c/{sTemp} mm
        </text>
      </svg>
    </figure>
  );
}

export default function Losas({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularLosa(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const uL = unidad('longitud');
  const uD = unidad('longitudSeccion');
  const ali = e.tipo === 'aligerada';

  const tramos: FilaTramo[] = e.tramos.map((t) => ({ ...t }));
  const apoyos: FilaApoyo[] = e.apoyos.map((tipo, k) => ({ tipo, ancho: e.anchoApoyos[k] ?? 0 }));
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
    set({ ...e, tramos: filas, apoyos: ap, anchoApoyos: an });
  };

  const est = r?.valores.estaciones ?? [];
  const xm = (x: number) => deInterna(x, 'longitud', uL);
  const ym = (m: number) => deInterna(m, 'momento', uM);
  const yv = (v: number) => deInterna(v, 'fuerza', uV);
  const franja = ali ? 'por nervio' : 'por metro';

  const grafico = r ? (
    <>
      <GraficoXY
        ejeX={{ titulo: `x (${uL})` }}
        ejeY={{ titulo: `Mu ${franja} (${uM})`, invertido: true }}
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
        ejeY={{ titulo: `Vu ${franja} (${uV})` }}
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
      <CorteLosa
        e={e}
        nInf={r.valores.tramos[0].inf.n}
        sInf={r.valores.tramos[0].inf.s}
        sTemp={r.valores.temperatura.s}
      />
    </>
  ) : null;

  const casos = Object.entries(TABLA_C95B) as [CasoDeflexion, (typeof TABLA_C95B)[CasoDeflexion]][];

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Tipo y materiales">
            <CampoSeleccion
              etiqueta="Tipo de losa"
              valor={e.tipo}
              onCambio={campo(e, set, 'tipo')}
              opciones={[
                { valor: 'maciza', texto: 'Maciza' },
                { valor: 'aligerada', texto: 'Aligerada (nervada en una dirección)' },
              ]}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
          </Grupo>
          <Grupo titulo="Geometría">
            <CampoNumero
              etiqueta="Espesor total h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Recubrimiento libre"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
              ayuda="Mínimo 20 mm en losas interiores con barras No. 11 o menores (C.7.7.1)"
            />
            {ali && (
              <>
                <CampoNumero
                  etiqueta="Ancho del nervio bw"
                  dim="longitudSeccion"
                  valor={e.bw}
                  onCambio={campo(e, set, 'bw')}
                />
                <CampoNumero
                  etiqueta="Separación entre nervios (c. a c.)"
                  dim="longitudSeccion"
                  valor={e.sNervios}
                  onCambio={campo(e, set, 'sNervios')}
                />
                <CampoNumero
                  etiqueta="Espesor de la loseta hf"
                  dim="longitudSeccion"
                  valor={e.hf}
                  onCambio={campo(e, set, 'hf')}
                />
                <CampoSeleccion
                  etiqueta="Aligeramiento"
                  valor={e.aligeramiento}
                  onCambio={campo(e, set, 'aligeramiento')}
                  opciones={[
                    { valor: 'removible', texto: 'Casetón removible' },
                    { valor: 'permanente', texto: 'Permanente (bloque de arcilla o concreto)' },
                  ]}
                />
                <CampoNumero
                  etiqueta="Peso del aligeramiento por m² de losa"
                  dim="presion"
                  valor={e.pesoAligeramiento}
                  onCambio={campo(e, set, 'pesoAligeramiento')}
                  ayuda="Dato del fabricante; 0 si es removible"
                />
              </>
            )}
            <CampoNumero
              etiqueta="Ancho de la losa (perpendicular a la luz)"
              dim="longitud"
              valor={e.anchoLosa}
              onCambio={campo(e, set, 'anchoLosa')}
              ayuda="Solo para las cantidades de obra"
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
              etiqueta="Barra superior"
              valor={e.barraSup}
              onCambio={campo(e, set, 'barraSup')}
              min={3}
            />
            <SelectorBarra
              etiqueta="Barra de temperatura"
              valor={e.barraTemp}
              onCambio={campo(e, set, 'barraTemp')}
              min={2}
              max={5}
            />
          </Grupo>
          <TablaEditable<FilaTramo>
            titulo="Tramos (cargas de servicio por m², sin peso propio)"
            columnas={[
              { clave: 'L', titulo: 'Luz', dim: 'longitud' },
              { clave: 'qD', titulo: 'qD', dim: 'presion' },
              { clave: 'qL', titulo: 'qL', dim: 'presion' },
            ]}
            filas={tramos}
            onCambio={setTramos}
            nuevaFila={(fs) => ({ ...(fs[fs.length - 1] ?? { L: 4000, qD: 3e-3, qL: 1.8e-3 }) })}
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
              { clave: 'ancho', titulo: 'Ancho de la viga o muro', dim: 'longitudSeccion' },
            ]}
            filas={apoyos}
            onCambio={(fs) =>
              set({ ...e, apoyos: fs.map((x) => x.tipo), anchoApoyos: fs.map((x) => x.ancho) })
            }
          />
          <Grupo titulo="Opciones">
            <CampoCasilla
              etiqueta="Incluir peso propio"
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
          </Grupo>
        </>
      }
      grafico={grafico}
      resultado={r}
      errores={errores}
      cantidades={r?.valores.cantidades}
      datosEntrada={[
        ['Tipo', ali ? `Aligerada, aligeramiento ${e.aligeramiento}` : 'Maciza'],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        ['Espesor h', f(e.h, 'longitudSeccion')],
        ...(ali
          ? [
              [
                'Nervios bw / separación / loseta',
                `${f(e.bw, 'longitudSeccion')} / ${f(e.sNervios, 'longitudSeccion')} / ${f(e.hf, 'longitudSeccion')}`,
              ] as [string, string],
            ]
          : []),
        ['Recubrimiento libre', f(e.recubrimiento, 'longitudSeccion')],
        ...e.tramos.map(
          (t, k) =>
            [
              `Tramo ${k + 1}`,
              `L = ${f(t.L, 'longitud')}; qD = ${f(t.qD, 'presion')}; qL = ${f(t.qL, 'presion')}`,
            ] as [string, string],
        ),
        [
          'Apoyos',
          e.apoyos.map((a, k) => `${k + 1}: ${a} (${f(e.anchoApoyos[k], 'longitudSeccion')})`).join('; '),
        ],
        [
          'Peso propio',
          e.pesoPropio ? `Incluido: ${r ? f(r.valores.pesoPropio, 'presion') : '—'}` : 'No incluido',
        ],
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
                    <th>Inferior</th>
                    <th className="n">Vu / φVc ({uV})</th>
                    <th className="n">Δ / límite ({uD})</th>
                    {ali && <th className="n">Riostras</th>}
                  </tr>
                </thead>
                <tbody>
                  {r.valores.tramos.map((t, k) => (
                    <tr key={k}>
                      <td>{k + 1}</td>
                      <td className="n">{formatear(ym(t.MuPos))}</td>
                      <td>{t.inf.texto}</td>
                      <td className={`n ${t.Vu > t.phiVc ? 'no-cumple' : ''}`}>
                        {formatear(yv(t.Vu))} / {formatear(yv(t.phiVc))}
                      </td>
                      <td className={`n ${t.deflexion > t.deflexionLimite ? 'no-cumple' : ''}`}>
                        {formatear(deInterna(t.deflexion, 'longitudSeccion', uD))} /{' '}
                        {formatear(deInterna(t.deflexionLimite, 'longitudSeccion', uD))}
                      </td>
                      {ali && <td className="n">{t.riostras}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Refuerzo superior en apoyos</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Apoyo</th>
                    <th className="n">Mu⁻ ({uM})</th>
                    <th>Refuerzo</th>
                    <th className="n">Longitud izq. / der. del eje (m)</th>
                  </tr>
                </thead>
                <tbody>
                  {r.valores.apoyos.map((a, k) => (
                    <tr key={k}>
                      <td>{k + 1}</td>
                      <td className="n">{formatear(ym(a.Mu))}</td>
                      <td>{a.texto}</td>
                      <td className="n">
                        {formatear(a.longitudIzq / 1000, 2)} / {formatear(a.longitudDer / 1000, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              Temperatura: {r.valores.temperatura.texto}. Reacciones mayoradas por metro de losa:{' '}
              {r.valores.reaccionesMax.map((R, k) => `${k + 1}: ${f(R, 'fuerzaPorLongitud')}`).join(' · ')}
            </p>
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
          </section>
        ) : null
      }
    />
  );
}
