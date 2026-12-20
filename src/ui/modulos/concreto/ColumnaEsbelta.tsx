import { barra } from '../../../engine/norma/nsr10/barras';
import { columnaPorDefecto } from '../../../engine/concreto/columnas/columna';
import {
  calcularEsbelta,
  esbeltaPorDefecto,
  type EntradaEsbelta,
} from '../../../engine/concreto/columnas/esbelta';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';
import { SeccionColumna } from './Columnas';

type E = EntradaEsbelta;
export const defecto: E = esbeltaPorDefecto;

export default function ColumnaEsbelta({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularEsbelta(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uP = unidad('fuerza');
  const M = (m: number) => deInterna(m, 'momento', uM);
  const P = (p: number) => deInterna(p, 'fuerza', uP);
  const v = r?.valores;
  const noArr = e.desplazamiento === 'noArriostrado';
  const M2primer = noArr ? e.M2ns + e.M2s : e.M2ns;

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Sección y materiales">
            <CampoNumero
              etiqueta="b (perpendicular a la flexión)"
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
              etiqueta="Recubrimiento libre al estribo"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <SelectorBarra etiqueta="Barra longitudinal" valor={e.barra} onCambio={campo(e, set, 'barra')} />
            <CampoNumero
              etiqueta="Barras en cada cara b"
              valor={e.nCara}
              onCambio={(x) => set({ ...e, nCara: Math.max(2, Math.round(x)) })}
            />
            <CampoNumero
              etiqueta="Barras intermedias en cada cara h"
              valor={e.nLateral}
              onCambio={(x) => set({ ...e, nLateral: Math.max(0, Math.round(x)) })}
            />
            <SelectorBarra
              etiqueta="Barra del estribo"
              valor={e.estribo}
              onCambio={campo(e, set, 'estribo')}
              min={3}
              max={5}
            />
          </Grupo>
          <Grupo titulo="Esbeltez">
            <CampoNumero
              etiqueta="Longitud no apoyada ℓu"
              dim="longitud"
              valor={e.lu}
              onCambio={campo(e, set, 'lu')}
              ayuda="Distancia libre entre losas o vigas (C.10.10.1.1)"
            />
            <CampoSeleccion
              etiqueta="Pórtico"
              valor={e.desplazamiento}
              onCambio={campo(e, set, 'desplazamiento')}
              opciones={[
                { valor: 'arriostrado', texto: 'Arriostrado (sin desplazamiento lateral)' },
                { valor: 'noArriostrado', texto: 'No arriostrado (con desplazamiento lateral)' },
              ]}
            />
            <CampoSeleccion
              etiqueta="Factor k"
              valor={e.modoK}
              onCambio={campo(e, set, 'modoK')}
              opciones={[
                { valor: 'manual', texto: 'Ingresarlo' },
                { valor: 'psi', texto: 'Calcularlo con ψA y ψB (nomogramas)' },
              ]}
            />
            {e.modoK === 'manual' ? (
              <CampoNumero
                etiqueta="k"
                valor={e.k}
                onCambio={campo(e, set, 'k')}
                ayuda={noArr ? 'No menor que 1.0 (C.10.10.7.2)' : 'Se permite 1.0 (C.10.10.6.3)'}
              />
            ) : (
              <>
                <CampoNumero
                  etiqueta="ψA (extremo superior)"
                  valor={e.psiA}
                  onCambio={campo(e, set, 'psiA')}
                  ayuda="Σ(EI/ℓ) columnas / Σ(EI/ℓ) vigas, con 0.70Ig y 0.35Ig"
                />
                <CampoNumero
                  etiqueta="ψB (extremo inferior)"
                  valor={e.psiB}
                  onCambio={campo(e, set, 'psiB')}
                />
              </>
            )}
            <CampoSeleccion
              etiqueta="Rigidez EI"
              valor={e.metodoEI}
              onCambio={campo(e, set, 'metodoEI')}
              opciones={[
                { valor: 'sinRefuerzo', texto: '0.4EcIg/(1+βdns) (C.10-15)' },
                { valor: 'conRefuerzo', texto: '(0.2EcIg + EsIse)/(1+βdns) (C.10-14)' },
              ]}
            />
            <CampoNumero
              etiqueta="βdns"
              valor={e.betaDns}
              onCambio={campo(e, set, 'betaDns')}
              ayuda="Carga axial sostenida mayorada / carga axial mayorada (≤ 1.0)"
            />
          </Grupo>
          <Grupo titulo="Cargas mayoradas (primer orden)">
            <CampoNumero etiqueta="Pu" dim="fuerza" valor={e.Pu} onCambio={campo(e, set, 'Pu')} />
            <CampoNumero
              etiqueta={noArr ? 'M1ns (extremo de menor momento)' : 'M1 (menor momento de extremo)'}
              dim="momento"
              valor={e.M1ns}
              onCambio={campo(e, set, 'M1ns')}
            />
            <CampoNumero
              etiqueta={noArr ? 'M2ns (extremo de mayor momento)' : 'M2 (mayor momento de extremo)'}
              dim="momento"
              valor={e.M2ns}
              onCambio={campo(e, set, 'M2ns')}
            />
            {noArr ? (
              <>
                <CampoNumero
                  etiqueta="M1s (por desplazamiento lateral)"
                  dim="momento"
                  valor={e.M1s}
                  onCambio={campo(e, set, 'M1s')}
                />
                <CampoNumero
                  etiqueta="M2s (por desplazamiento lateral)"
                  dim="momento"
                  valor={e.M2s}
                  onCambio={campo(e, set, 'M2s')}
                />
                <CampoSeleccion
                  etiqueta="Magnificador δs"
                  valor={e.metodoDeltaS}
                  onCambio={campo(e, set, 'metodoDeltaS')}
                  opciones={[
                    { valor: 'Q', texto: '1/(1 − Q) (C.10-20)' },
                    { valor: 'sumas', texto: 'Con ΣPu y ΣPc del piso (C.10-21)' },
                  ]}
                />
                {e.metodoDeltaS === 'Q' ? (
                  <CampoNumero
                    etiqueta="Índice de estabilidad Q"
                    valor={e.Q}
                    onCambio={campo(e, set, 'Q')}
                    ayuda="Q = ΣPu Δo / (Vus ℓc) (C.10-10)"
                  />
                ) : (
                  <>
                    <CampoNumero
                      etiqueta="ΣPu del piso"
                      dim="fuerza"
                      valor={e.sumaPu}
                      onCambio={campo(e, set, 'sumaPu')}
                    />
                    <CampoNumero
                      etiqueta="ΣPc del piso"
                      dim="fuerza"
                      valor={e.sumaPc}
                      onCambio={campo(e, set, 'sumaPc')}
                    />
                  </>
                )}
              </>
            ) : null}
            <CampoCasilla
              etiqueta="Curvatura simple (M1/M2 positivo)"
              valor={e.curvaturaSimple}
              onCambio={campo(e, set, 'curvaturaSimple')}
            />
            <CampoCasilla
              etiqueta="Hay cargas transversales entre los apoyos (Cm = 1.0)"
              valor={e.cargaTransversal}
              onCambio={campo(e, set, 'cargaTransversal')}
            />
          </Grupo>
        </>
      }
      grafico={
        v ? (
          <>
            <GraficoXY
              ejeX={{ titulo: `M (${uM})`, min: 0 }}
              ejeY={{ titulo: `P (${uP})` }}
              series={[
                {
                  nombre: 'Diseño (φPn, φMn)',
                  puntos: v.curva.map((p) => [M(p.phiMn), P(p.phiPn)]),
                  color: '#2a6fdb',
                },
                {
                  nombre: 'Primer orden (Pu, M2)',
                  puntos: [[M(Math.max(M2primer, v.M2min)), P(e.Pu)]],
                  color: '#888',
                  marcadores: true,
                  grosor: 0,
                },
                {
                  nombre: 'Magnificado (Pu, Mc)',
                  puntos: Number.isFinite(v.Mc) ? [[M(v.Mc), P(e.Pu)]] : [],
                  color: '#d1495b',
                  marcadores: true,
                  grosor: 0,
                },
              ]}
              alto={340}
            />
            <SeccionColumna
              e={{
                ...columnaPorDefecto,
                b: e.b,
                h: e.h,
                fc: e.fc,
                fy: e.fy,
                recubrimiento: e.recubrimiento,
                barra: e.barra,
                nCara: e.nCara,
                nLateral: e.nLateral,
                estribo: e.estribo,
              }}
            />
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      datosEntrada={[
        ['Sección b × h', `${f(e.b, 'longitudSeccion')} × ${f(e.h, 'longitudSeccion')}`],
        ["f'c / fy", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')}`],
        [
          'Refuerzo',
          `${2 * e.nCara + 2 * e.nLateral} ${barra(e.barra).id} (${e.nCara} por cara b, ${e.nLateral} intermedias por cara h), estribo ${barra(e.estribo).id}`,
        ],
        ['ℓu', f(e.lu, 'longitud')],
        ['Pórtico', noArr ? 'No arriostrado' : 'Arriostrado'],
        [
          'k',
          e.modoK === 'manual' ? formatear(e.k, 3) : `ψA = ${formatear(e.psiA)}, ψB = ${formatear(e.psiB)}`,
        ],
        ['EI / βdns', `${e.metodoEI === 'conRefuerzo' ? 'C.10-14' : 'C.10-15'} / ${formatear(e.betaDns)}`],
        ['Pu', f(e.Pu, 'fuerza')],
        ['M1ns / M2ns', `${f(e.M1ns, 'momento')} / ${f(e.M2ns, 'momento')}`],
        ...(noArr
          ? ([
              ['M1s / M2s', `${f(e.M1s, 'momento')} / ${f(e.M2s, 'momento')}`],
              [
                'δs',
                e.metodoDeltaS === 'Q'
                  ? `Q = ${formatear(e.Q)}`
                  : `ΣPu = ${f(e.sumaPu, 'fuerza')}, ΣPc = ${f(e.sumaPc, 'fuerza')}`,
              ],
            ] as [string, string][])
          : []),
        [
          'Curvatura / cargas transversales',
          `${e.curvaturaSimple ? 'simple' : 'doble'} / ${e.cargaTransversal ? 'sí' : 'no'}`,
        ],
      ]}
      resumen={
        v ? (
          <section>
            <div className="tabla-scroll">
              <table className="tabla">
                <tbody>
                  <tr>
                    <td>k · kℓu/r (límite)</td>
                    <td className="n">
                      {formatear(v.k, 3)} · {formatear(v.esbeltez, 1)} ({formatear(v.limite, 1)}){' '}
                      {v.ignorable ? '— se puede ignorar la esbeltez' : '— esbelta'}
                    </td>
                  </tr>
                  <tr>
                    <td>EI · Pc</td>
                    <td className="n">
                      {formatear(v.EI / 1e9, 0)} kN·m² · {f(v.Pc, 'fuerza')}
                    </td>
                  </tr>
                  {noArr ? (
                    <tr>
                      <td>δs · M2 = M2ns + δs M2s</td>
                      <td className="n">
                        {formatear(v.deltaS, 3)} · {f(v.M2, 'momento')}
                      </td>
                    </tr>
                  ) : null}
                  <tr>
                    <td>Cm · δ</td>
                    <td className="n">
                      {formatear(v.Cm, 3)} · {Number.isFinite(v.delta) ? formatear(v.delta, 3) : 'inestable'}
                    </td>
                  </tr>
                  <tr>
                    <td>M2,min · Mc</td>
                    <td className="n">
                      {f(v.M2min, 'momento')} · {Number.isFinite(v.Mc) ? f(v.Mc, 'momento') : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td>φMn para Pu</td>
                    <td className="n">{f(v.phiMn, 'momento')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        ) : null
      }
    />
  );
}
