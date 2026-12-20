import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularLosaPlana,
  losaPlanaPorDefecto,
  type EntradaLosaPlana,
  type SeccionMomento,
} from '../../../engine/concreto/losas/losaPlana';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaLosaPlana;
export const defecto: E = losaPlanaPorDefecto;

const NOMBRES: Record<SeccionMomento, string> = {
  negativoExterior: 'Negativo exterior',
  positivo: 'Positivo',
  negativoInterior: 'Negativo interior',
};

/** Planta del vano analizado: columnas en los extremos, franja de columnas sombreada y ábacos. */
function PlantaVano({ e, anchoColumna }: { e: E; anchoColumna: number }) {
  const W = 360;
  const esc = Math.min((W - 60) / e.l1, 220 / e.l2);
  const w = e.l1 * esc;
  const h = e.l2 * esc;
  const x0 = (W - w) / 2;
  const y0 = 28;
  const yc = y0 + h / 2;
  const bc = anchoColumna * esc;
  const extremo = e.vano === 'extremo';
  const col = (x: number, k: string) => (
    <rect
      key={k}
      x={x - (e.c1 * esc) / 2}
      y={yc - (e.c2 * esc) / 2}
      width={e.c1 * esc}
      height={e.c2 * esc}
      fill="var(--texto, #333)"
    />
  );
  const abaco = (x: number, k: string) =>
    e.abaco ? (
      <rect
        key={k}
        x={x - (e.abacoA1 * esc) / 2}
        y={yc - (e.abacoA2 * esc) / 2}
        width={e.abacoA1 * esc}
        height={e.abacoA2 * esc}
        fill="none"
        stroke="#7b4fb8"
        strokeDasharray="5 3"
      />
    ) : null;
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${h + 76}`} role="img" aria-label="Planta del vano de losa plana">
        <rect x={x0} y={y0} width={w} height={h} className="svg-concreto" />
        <rect x={x0} y={yc - bc / 2} width={w} height={bc} fill="#2a6fdb" opacity={0.12} />
        <line x1={x0} x2={x0 + w} y1={yc} y2={yc} stroke="#2a6fdb" strokeDasharray="8 4" />
        {abaco(x0, 'a0')}
        {abaco(x0 + w, 'a1')}
        {col(x0, 'c0')}
        {col(x0 + w, 'c1')}
        {extremo && <line x1={x0} x2={x0} y1={y0 - 6} y2={y0 + h + 6} stroke="#d1495b" strokeWidth={3} />}
        <text x={W / 2} y={16} textAnchor="middle" className="svg-texto">
          ℓ1 = {formatear(e.l1 / 1000, 2)} m (analizada) · ℓ2 = {formatear(e.l2 / 1000, 2)} m
        </text>
        <text x={W / 2} y={y0 + h + 22} textAnchor="middle" className="svg-texto">
          Sombreado: franja de columnas ({formatear(anchoColumna / 1000, 2)} m)
          {e.abaco ? ' · discontinuo: ábaco' : ''}
        </text>
        <text x={W / 2} y={y0 + h + 40} textAnchor="middle" className="svg-texto">
          {extremo ? 'Vano extremo: borde exterior a la izquierda (rojo)' : 'Vano interior'}
        </text>
      </svg>
    </figure>
  );
}

export default function LosaPlana({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularLosaPlana(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const uS = unidad('esfuerzo');
  const ym = (m: number) => deInterna(m, 'momento', uM);
  const v = r?.valores;
  const id = barra(e.barra).id;
  const sep = (s: number) => (s > 0 ? `${id} c/${formatear(s, 0)} mm` : '—');
  const anchoCol = v?.anchoColumna ?? Math.min(0.5 * Math.min(e.l1, e.l2), e.l2);

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Vano y columnas">
            <CampoNumero
              etiqueta="Luz ℓ1 (dirección analizada, eje a eje)"
              dim="longitud"
              valor={e.l1}
              onCambio={campo(e, set, 'l1')}
            />
            <CampoNumero
              etiqueta="Ancho ℓ2 de la franja de diseño (eje a eje)"
              dim="longitud"
              valor={e.l2}
              onCambio={campo(e, set, 'l2')}
              ayuda="Promedio de las luces transversales adyacentes (C.13.6.2.3)"
            />
            <CampoNumero
              etiqueta="Columna c1 (paralela a ℓ1)"
              dim="longitudSeccion"
              valor={e.c1}
              onCambio={campo(e, set, 'c1')}
            />
            <CampoNumero
              etiqueta="Columna c2 (paralela a ℓ2)"
              dim="longitudSeccion"
              valor={e.c2}
              onCambio={campo(e, set, 'c2')}
            />
            <CampoSeleccion
              etiqueta="Vano"
              valor={e.vano}
              onCambio={campo(e, set, 'vano')}
              opciones={[
                { valor: 'extremo', texto: 'Extremo (final)' },
                { valor: 'interior', texto: 'Interior' },
              ]}
            />
            {e.vano === 'extremo' && (
              <CampoSeleccion
                etiqueta="Borde exterior"
                valor={e.bordeExterior}
                onCambio={campo(e, set, 'bordeExterior')}
                opciones={[
                  { valor: 'sinVigaBorde', texto: 'Columnas sin viga de borde' },
                  { valor: 'conVigaBorde', texto: 'Columnas con viga de borde' },
                  { valor: 'noRestringido', texto: 'No restringido (p. ej. sobre mampostería)' },
                  { valor: 'restringido', texto: 'Totalmente restringido (muro monolítico)' },
                ]}
              />
            )}
            {e.vano === 'extremo' && e.bordeExterior === 'conVigaBorde' && (
              <CampoNumero
                etiqueta="βt de la viga de borde (C.13-5)"
                valor={e.betaT}
                onCambio={campo(e, set, 'betaT')}
              />
            )}
          </Grupo>
          <Grupo titulo="Ábacos">
            <CampoCasilla etiqueta="Con ábacos" valor={e.abaco} onCambio={campo(e, set, 'abaco')} />
            {e.abaco && (
              <>
                <CampoNumero
                  etiqueta="Dimensión del ábaco paralela a ℓ1"
                  dim="longitudSeccion"
                  valor={e.abacoA1}
                  onCambio={campo(e, set, 'abacoA1')}
                />
                <CampoNumero
                  etiqueta="Dimensión del ábaco paralela a ℓ2"
                  dim="longitudSeccion"
                  valor={e.abacoA2}
                  onCambio={campo(e, set, 'abacoA2')}
                />
                <CampoNumero
                  etiqueta="Proyección bajo la losa"
                  dim="longitudSeccion"
                  valor={e.abacoH}
                  onCambio={campo(e, set, 'abacoH')}
                />
              </>
            )}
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
              min={3}
              max={7}
            />
            <CampoCasilla
              etiqueta="La dirección analizada va en la capa exterior"
              valor={e.capaExterior}
              onCambio={campo(e, set, 'capaExterior')}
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
      grafico={<PlantaVano e={e} anchoColumna={anchoCol} />}
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['ℓ1 × ℓ2 (eje a eje)', `${f(e.l1, 'longitud')} × ${f(e.l2, 'longitud')}`],
        ['Columnas c1 × c2', `${f(e.c1, 'longitudSeccion')} × ${f(e.c2, 'longitudSeccion')}`],
        [
          'Vano',
          e.vano === 'interior'
            ? 'Interior'
            : `Extremo, borde ${e.bordeExterior}${e.bordeExterior === 'conVigaBorde' ? ` (βt = ${e.betaT})` : ''}`,
        ],
        [
          'Ábacos',
          e.abaco
            ? `${f(e.abacoA1, 'longitudSeccion')} × ${f(e.abacoA2, 'longitudSeccion')}, proyección ${f(e.abacoH, 'longitudSeccion')}`
            : 'No',
        ],
        [
          'Espesor / recubrimiento',
          `${f(e.h, 'longitudSeccion')} / ${f(e.recubrimiento, 'longitudSeccion')}`,
        ],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        ['Barra', `${id} (${e.capaExterior ? 'capa exterior' : 'capa interior'})`],
        [
          'Cargas qD / qL',
          `${f(e.qD, 'presion')} / ${f(e.qL, 'presion')}${e.pesoPropio ? ' + peso propio' : ''}`,
        ],
      ]}
      resumen={
        v ? (
          <section>
            <p className="ayuda">
              ℓn = {f(v.ln, 'longitud')} · qu = {f(v.qu, 'presion')} · Mo = {f(v.Mo, 'momento')} · h mín ={' '}
              {f(v.hMin, 'longitudSeccion')}
            </p>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Sección</th>
                    <th className="n">M ({uM})</th>
                    <th className="n">% franja col.</th>
                    <th className="n">Franja col. ({uM}/m)</th>
                    <th>Refuerzo franja col.</th>
                    <th className="n">Franja central ({uM}/m)</th>
                    <th>Refuerzo franja central</th>
                  </tr>
                </thead>
                <tbody>
                  {v.franjas.map((fr) => (
                    <tr key={fr.seccion}>
                      <td>{NOMBRES[fr.seccion]}</td>
                      <td className="n">{formatear(ym(fr.M))}</td>
                      <td className="n">{formatear(100 * fr.fraccionColumna, 1)}</td>
                      <td className="n">{formatear(ym(fr.mColumna))}</td>
                      <td>
                        {sep(fr.sColumna)}{' '}
                        {fr.seccion === 'positivo' ? '(inferior)' : fr.M > 0 ? '(superior)' : ''}
                      </td>
                      <td className="n">{formatear(ym(fr.mCentral))}</td>
                      <td>{sep(fr.sCentral)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Punzonamiento</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Sección crítica</th>
                    <th className="n">b0 (mm)</th>
                    <th className="n">d (mm)</th>
                    <th className="n">Vu ({uV})</th>
                    <th className="n">Mu ({uM})</th>
                    <th className="n">γv</th>
                    <th className="n">vu / φvc ({uS})</th>
                  </tr>
                </thead>
                <tbody>
                  {v.punzonamiento.map((p) => (
                    <tr key={p.descripcion}>
                      <td>{p.descripcion}</td>
                      <td className="n">{formatear(p.b0, 0)}</td>
                      <td className="n">{formatear(p.d, 0)}</td>
                      <td className="n">{formatear(deInterna(p.Vu, 'fuerza', uV))}</td>
                      <td className="n">{p.Mu > 0 ? formatear(ym(p.Mu)) : '—'}</td>
                      <td className="n">{p.Mu > 0 ? formatear(p.gammaV, 3) : '—'}</td>
                      <td className={`n ${p.vu > p.phiVc ? 'no-cumple' : ''}`}>
                        {formatear(deInterna(p.vu, 'esfuerzo', uS), 3)} /{' '}
                        {formatear(deInterna(p.phiVc, 'esfuerzo', uS), 3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={`ayuda ${v.cortanteViga.Vu > v.cortanteViga.phiVc ? 'no-cumple' : ''}`}>
              Cortante como viga: Vu = {f(v.cortanteViga.Vu, 'fuerza')} ≤ φVc ={' '}
              {f(v.cortanteViga.phiVc, 'fuerza')}
            </p>
            {v.transferencia.map((x) => (
              <p className="ayuda" key={x.descripcion}>
                {x.descripcion}: γf·Mu = {f(x.Mu, 'momento')} en {f(x.ancho, 'longitudSeccion')} (c2 + 3h):{' '}
                {x.barrasAdicionales > 0
                  ? `${x.barrasAdicionales} barras ${id} adicionales concentradas sobre la columna.`
                  : 'el refuerzo de la franja de columnas es suficiente.'}
              </p>
            ))}
            <p className="ayuda">
              Resultados para la dirección ℓ1. Para la dirección ortogonal intercambie ℓ1 con ℓ2 y c1 con c2,
              y cambie la capa del refuerzo.
            </p>
          </section>
        ) : null
      }
    />
  );
}
