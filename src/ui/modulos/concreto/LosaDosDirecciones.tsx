import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularLosa2D,
  type DireccionLosa,
  type EntradaLosa2D,
} from '../../../engine/concreto/losas/losa2d';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaLosa2D;
export const defecto: E = {
  lx: 5000,
  ly: 6000,
  contX: 1,
  contY: 1,
  negativoBordeDiscontinuo: true,
  h: 150,
  recubrimiento: 20,
  fc: 21,
  fy: 420,
  barra: 3,
  qD: 2.5e-3,
  qL: 1.8e-3,
  pesoPropio: true,
  anchoVigas: 300,
};

const OPC_CONT = [
  { valor: 0, texto: 'Ninguno (dos bordes discontinuos)' },
  { valor: 1, texto: 'Uno (un borde continuo)' },
  { valor: 2, texto: 'Dos (ambos bordes continuos)' },
];

/**
 * Planta del panel. Los bordes continuos se dibujan con trazo grueso y achurado; cuando hay un solo borde
 * continuo en una dirección se dibuja, por convención, a la izquierda (luz X) o abajo (luz Y).
 */
function PlantaPanel({ e, a, b }: { e: E; a?: DireccionLosa; b?: DireccionLosa }) {
  const W = 340;
  const Hmax = 260;
  const esc = Math.min((W - 80) / e.lx, (Hmax - 70) / e.ly);
  const w = e.lx * esc;
  const h = e.ly * esc;
  const x0 = (W - w) / 2;
  const y0 = 30;
  // Bordes: izquierdo y derecho limitan la luz X; inferior y superior, la luz Y.
  const continuo = {
    izq: e.contX >= 1,
    der: e.contX === 2,
    inf: e.contY >= 1,
    sup: e.contY === 2,
  };
  const borde = (x1: number, y1: number, x2: number, y2: number, cont: boolean, k: string) => (
    <line
      key={k}
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={cont ? 'var(--texto, #222)' : '#888'}
      strokeWidth={cont ? 4 : 1.5}
      strokeDasharray={cont ? undefined : '6 4'}
    />
  );
  const dir = (nombre: 'X' | 'Y') => (a?.nombre === nombre ? a : b?.nombre === nombre ? b : undefined);
  const dX = dir('X');
  const dY = dir('Y');
  const momento = (M: number | undefined) => (M === undefined ? '—' : formatear(M / 1e6, 1));
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${h + 80}`} role="img" aria-label="Planta del panel de losa">
        <rect x={x0} y={y0} width={w} height={h} className="svg-concreto" />
        {borde(x0, y0, x0, y0 + h, continuo.izq, 'i')}
        {borde(x0 + w, y0, x0 + w, y0 + h, continuo.der, 'd')}
        {borde(x0, y0 + h, x0 + w, y0 + h, continuo.inf, 'b')}
        {borde(x0, y0, x0 + w, y0, continuo.sup, 's')}
        {/* Flechas de refuerzo en la franja central */}
        <line
          x1={x0 + 12}
          x2={x0 + w - 12}
          y1={y0 + h / 2}
          y2={y0 + h / 2}
          stroke="#2a6fdb"
          strokeWidth={2}
        />
        <line
          x1={x0 + w / 2}
          x2={x0 + w / 2}
          y1={y0 + 12}
          y2={y0 + h - 12}
          stroke="#d1495b"
          strokeWidth={2}
        />
        <text x={x0 + w - 14} y={y0 + h / 2 - 6} textAnchor="end" className="svg-texto">
          X: M⁺ {momento(dX?.MuPos)}
        </text>
        <text x={x0 + w / 2 + 6} y={y0 + 22} className="svg-texto">
          Y: M⁺ {momento(dY?.MuPos)}
        </text>
        <text x={W / 2} y={16} textAnchor="middle" className="svg-texto">
          ℓnx = {formatear(e.lx / 1000, 2)} m · ℓny = {formatear(e.ly / 1000, 2)} m
        </text>
        <text x={W / 2} y={y0 + h + 22} textAnchor="middle" className="svg-texto">
          Trazo grueso: borde continuo · discontinuo: borde exterior
        </text>
        <text x={W / 2} y={y0 + h + 40} textAnchor="middle" className="svg-texto">
          Momentos mayorados en kN·m/m (franja central)
        </text>
      </svg>
    </figure>
  );
}

export default function LosaDosDirecciones({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularLosa2D(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uW = unidad('fuerzaPorLongitud');
  const ym = (m: number) => deInterna(m, 'momento', uM);
  const yw = (w: number) => deInterna(w, 'fuerzaPorLongitud', uW);
  const v = r?.valores;
  const id = barra(e.barra).id;
  const sep = (s: number) => (s > 0 ? `${id} c/${formatear(s, 0)} mm` : '—');

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Panel">
            <CampoNumero
              etiqueta="Luz libre ℓnx"
              dim="longitud"
              valor={e.lx}
              onCambio={campo(e, set, 'lx')}
            />
            <CampoNumero
              etiqueta="Luz libre ℓny"
              dim="longitud"
              valor={e.ly}
              onCambio={campo(e, set, 'ly')}
            />
            <CampoSeleccion
              etiqueta="Bordes continuos en los extremos de la luz X"
              valor={e.contX}
              onCambio={(x) => set({ ...e, contX: Number(x) as E['contX'] })}
              opciones={OPC_CONT}
            />
            <CampoSeleccion
              etiqueta="Bordes continuos en los extremos de la luz Y"
              valor={e.contY}
              onCambio={(x) => set({ ...e, contY: Number(x) as E['contY'] })}
              opciones={OPC_CONT}
            />
            <CampoCasilla
              etiqueta="Momento negativo en bordes discontinuos (1/3 del positivo, C.13.9.4.2)"
              valor={e.negativoBordeDiscontinuo}
              onCambio={campo(e, set, 'negativoBordeDiscontinuo')}
            />
            <CampoNumero
              etiqueta="Ancho de las vigas de apoyo"
              dim="longitudSeccion"
              valor={e.anchoVigas}
              onCambio={campo(e, set, 'anchoVigas')}
              ayuda="Solo para las cantidades de obra"
            />
          </Grupo>
          <Grupo titulo="Sección y materiales">
            <CampoNumero
              etiqueta="Espesor h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Recubrimiento libre"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <SelectorBarra
              etiqueta="Barra"
              valor={e.barra}
              onCambio={campo(e, set, 'barra')}
              min={2}
              max={6}
            />
          </Grupo>
          <Grupo titulo="Cargas de servicio por m²">
            <CampoNumero
              etiqueta="Muerta sobreimpuesta qD"
              dim="presion"
              valor={e.qD}
              onCambio={campo(e, set, 'qD')}
            />
            <CampoNumero etiqueta="Viva qL" dim="presion" valor={e.qL} onCambio={campo(e, set, 'qL')} />
            <CampoCasilla
              etiqueta="Incluir peso propio"
              valor={e.pesoPropio}
              onCambio={campo(e, set, 'pesoPropio')}
            />
          </Grupo>
        </>
      }
      grafico={<PlantaPanel e={e} a={v?.a} b={v?.b} />}
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Luces libres ℓnx × ℓny', `${f(e.lx, 'longitud')} × ${f(e.ly, 'longitud')}`],
        ['Bordes continuos X / Y', `${e.contX} / ${e.contY}`],
        [
          'Espesor / recubrimiento',
          `${f(e.h, 'longitudSeccion')} / ${f(e.recubrimiento, 'longitudSeccion')}`,
        ],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        ['Barra', id],
        [
          'Cargas qD / qL',
          `${f(e.qD, 'presion')} / ${f(e.qL, 'presion')}${e.pesoPropio ? ' + peso propio' : ''}`,
        ],
        ['Negativo en bordes discontinuos', e.negativoBordeDiscontinuo ? 'Sí (1/3 del positivo)' : 'No'],
      ]}
      resumen={
        v ? (
          <section>
            <p className="ayuda">
              Caso {v.caso} de las tablas C.13.9 · m = {formatear(v.m, 3)} · qu = {f(v.qu, 'presion')} · h mín
              = {f(v.hMin, 'longitudSeccion')}
            </p>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Dirección</th>
                    <th className="n">Mu⁻ ({uM}/m)</th>
                    <th className="n">Mu⁺ ({uM}/m)</th>
                    <th>Superior (continuo)</th>
                    <th>Inferior</th>
                    <th>Superior (discontinuo)</th>
                    <th>Franja de columnas +/−</th>
                    <th className="n">Vu / φVc ({uW})</th>
                    <th className="n">Carga en viga ({uW})</th>
                  </tr>
                </thead>
                <tbody>
                  {[v.a, v.b].map((d) => (
                    <tr key={d.nombre}>
                      <td>
                        {d.nombre} ({d.corta ? 'corta' : 'larga'})
                      </td>
                      <td className="n">{d.Cneg === null ? '—' : formatear(ym(d.MuNeg))}</td>
                      <td className="n">{formatear(ym(d.MuPos))}</td>
                      <td>{d.Cneg === null ? '—' : sep(d.sNeg)}</td>
                      <td>{sep(d.sPos)}</td>
                      <td>{d.MuNegDiscontinuo > 0 ? sep(d.sNegDisc) : '—'}</td>
                      <td>
                        {sep(d.sPosColumna)} / {d.Cneg === null ? '—' : sep(d.sNegColumna)}
                      </td>
                      <td className={`n ${d.Vu > d.phiVc ? 'no-cumple' : ''}`}>
                        {formatear(yw(d.Vu))} / {formatear(yw(d.phiVc))}
                      </td>
                      <td className="n">{formatear(yw(d.cargaViga))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {v.esquinas > 0 && (
              <p className="ayuda">
                Refuerzo de esquina (C.13.3.6) en {v.esquinas} esquina(s) exterior(es): {sep(v.sEsquina)}{' '}
                superior e inferior, en una zona de {f(v.longitudEsquina, 'longitud')} desde la esquina.
              </p>
            )}
            <p className="ayuda">
              Franja central: mitad del panel en cada dirección; franjas de columnas: cuarto de panel junto a
              cada borde, armadas con el promedio 2/3 del momento de la franja central (C.13.9.7).
            </p>
          </section>
        ) : null
      }
    />
  );
}
