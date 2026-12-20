import { barra, BARRAS } from '../../../engine/norma/nsr10/barras';
import {
  calcularVigaSismica,
  vigaSismicaPorDefecto,
  type EntradaVigaSismica,
  type SeccionViga,
} from '../../../engine/concreto/vigas/vigaSismica';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaVigaSismica;
export const defecto: E = vigaSismicaPorDefecto;

interface FilaSeccion {
  nSup: number;
  bSup: number;
  nInf: number;
  bInf: number;
}
const OPC_BARRAS = BARRAS.filter((b) => b.numero >= 3).map((b) => ({ valor: b.numero, texto: b.id }));
const aFila = (s: SeccionViga): FilaSeccion => ({
  nSup: s.sup.n,
  bSup: s.sup.barra,
  nInf: s.inf.n,
  bInf: s.inf.barra,
});
const deFila = (f: FilaSeccion): SeccionViga => ({
  sup: { n: Math.round(f.nSup), barra: f.bSup },
  inf: { n: Math.round(f.nInf), barra: f.bInf },
});

/** Alzado de la viga entre caras de columnas con las zonas confinadas y la separación de estribos. */
function Alzado({ e, zona, sConf, sCentro }: { e: E; zona: number; sConf: number; sCentro: number }) {
  const W = 380;
  const total = e.ln + e.c1;
  const esc = (W - 20) / total;
  const H = Math.max(40, Math.min(90, e.h * esc * 2));
  const x0 = 10 + (e.c1 / 2) * esc;
  const x1 = x0 + e.ln * esc;
  const y0 = 30;
  const lineas: number[] = [];
  if (sConf > 0 && sCentro > 0) {
    for (const lado of [0, 1]) {
      for (let x = 50; x <= zona + 1e-6; x += sConf) lineas.push(lado === 0 ? x : e.ln - x);
    }
    for (let x = zona + sCentro; x < e.ln - zona - 1e-6; x += sCentro) lineas.push(x);
  }
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${H + 80}`} role="img" aria-label="Alzado de la viga con estribos">
        <rect
          x={10}
          y={y0 - 10}
          width={(e.c1 / 2) * esc}
          height={H + 20}
          fill="var(--texto, #444)"
          opacity={0.5}
        />
        <rect
          x={x1}
          y={y0 - 10}
          width={(e.c1 / 2) * esc}
          height={H + 20}
          fill="var(--texto, #444)"
          opacity={0.5}
        />
        <rect x={x0} y={y0} width={x1 - x0} height={H} className="svg-concreto" />
        <rect x={x0} y={y0} width={zona * esc} height={H} fill="#d1495b" opacity={0.12} />
        <rect x={x1 - zona * esc} y={y0} width={zona * esc} height={H} fill="#d1495b" opacity={0.12} />
        {lineas.map((x, k) => (
          <line
            key={k}
            x1={x0 + x * esc}
            x2={x0 + x * esc}
            y1={y0 + 3}
            y2={y0 + H - 3}
            stroke="#2a6fdb"
            strokeWidth={1}
          />
        ))}
        <text x={W / 2} y={16} textAnchor="middle" className="svg-texto">
          ℓn = {formatear(e.ln / 1000, 2)} m · {e.capacidad}
        </text>
        <text x={W / 2} y={y0 + H + 22} textAnchor="middle" className="svg-texto">
          Zonas confinadas 2h = {formatear(zona, 0)} mm: estribos c/{formatear(sConf, 0)} mm
        </text>
        <text x={W / 2} y={y0 + H + 40} textAnchor="middle" className="svg-texto">
          Centro: c/{formatear(sCentro, 0)} mm · primer estribo a 50 mm de la cara
        </text>
      </svg>
    </figure>
  );
}

/** Corte transversal con las barras de una sección. */
function Corte({ e, s, titulo }: { e: E; s: SeccionViga; titulo: string }) {
  const W = 120;
  const esc = Math.min((W - 20) / e.b, 150 / e.h);
  const w = e.b * esc;
  const h = e.h * esc;
  const x0 = (W - w) / 2;
  const y0 = 22;
  const r = (e.recubrimiento + barra(e.estribo).db) * esc;
  const fila = (g: SeccionViga['sup'], y: number) => {
    const rb = Math.max(1.8, (barra(g.barra).db / 2) * esc);
    return Array.from({ length: g.n }, (_, k) => {
      const x = g.n === 1 ? W / 2 : x0 + r + rb + ((w - 2 * r - 2 * rb) * k) / (g.n - 1);
      return <circle key={`${y}-${k}`} cx={x} cy={y} r={rb} className="svg-barra" />;
    });
  };
  return (
    <svg viewBox={`0 0 ${W} ${h + 50}`} role="img" aria-label={`Corte ${titulo}`} style={{ maxWidth: 150 }}>
      <text x={W / 2} y={14} textAnchor="middle" className="svg-texto">
        {titulo}
      </text>
      <rect x={x0} y={y0} width={w} height={h} className="svg-concreto" />
      <rect
        x={x0 + e.recubrimiento * esc}
        y={y0 + e.recubrimiento * esc}
        width={w - 2 * e.recubrimiento * esc}
        height={h - 2 * e.recubrimiento * esc}
        fill="none"
        stroke="#2a6fdb"
      />
      {fila(s.sup, y0 + r + (barra(s.sup.barra).db / 2) * esc)}
      {fila(s.inf, y0 + h - r - (barra(s.inf.barra).db / 2) * esc)}
      <text x={W / 2} y={y0 + h + 16} textAnchor="middle" className="svg-texto">
        {s.sup.n} {barra(s.sup.barra).id} / {s.inf.n} {barra(s.inf.barra).id}
      </text>
    </svg>
  );
}

export default function VigaSismica({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularVigaSismica(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const ym = (m: number) => formatear(deInterna(m, 'momento', uM));
  const v = r?.valores;
  const filas = [e.izquierda, e.centro, e.derecha].map(aFila);
  const des = e.capacidad === 'DES';

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Sistema y materiales">
            <CampoSeleccion
              etiqueta="Capacidad de disipación de energía"
              valor={e.capacidad}
              onCambio={campo(e, set, 'capacidad')}
              opciones={[
                { valor: 'DES', texto: 'Especial (DES), C.21.5' },
                { valor: 'DMO', texto: 'Moderada (DMO), C.21.3.4' },
              ]}
            />
            <CampoNumero etiqueta="f'c" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
            <CampoNumero
              etiqueta="fyt (estribos)"
              dim="esfuerzo"
              valor={e.fyt}
              onCambio={campo(e, set, 'fyt')}
            />
          </Grupo>
          <Grupo titulo="Geometría">
            <CampoNumero etiqueta="Ancho b" dim="longitudSeccion" valor={e.b} onCambio={campo(e, set, 'b')} />
            <CampoNumero
              etiqueta="Altura h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Recubrimiento libre al estribo"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
            />
            <CampoNumero etiqueta="Luz libre ℓn" dim="longitud" valor={e.ln} onCambio={campo(e, set, 'ln')} />
            <CampoNumero
              etiqueta="Columna c1 (paralela a la viga)"
              dim="longitudSeccion"
              valor={e.c1}
              onCambio={campo(e, set, 'c1')}
            />
            <CampoNumero
              etiqueta="Columna c2 (perpendicular)"
              dim="longitudSeccion"
              valor={e.c2}
              onCambio={campo(e, set, 'c2')}
            />
          </Grupo>
          <TablaEditable<FilaSeccion>
            titulo="Refuerzo longitudinal: 1 cara izquierda · 2 centro (barras continuas) · 3 cara derecha"
            columnas={[
              { clave: 'nSup', titulo: 'Cant. sup.' },
              { clave: 'bSup', titulo: 'Barra sup.', tipo: OPC_BARRAS },
              { clave: 'nInf', titulo: 'Cant. inf.' },
              { clave: 'bInf', titulo: 'Barra inf.', tipo: OPC_BARRAS },
            ]}
            filas={filas}
            onCambio={(fs) =>
              set({ ...e, izquierda: deFila(fs[0]), centro: deFila(fs[1]), derecha: deFila(fs[2]) })
            }
          />
          <Grupo titulo="Estribos">
            <SelectorBarra
              etiqueta="Barra del estribo"
              valor={e.estribo}
              onCambio={campo(e, set, 'estribo')}
              min={3}
              max={5}
            />
            <CampoNumero etiqueta="Número de ramas" valor={e.ramas} onCambio={campo(e, set, 'ramas')} />
          </Grupo>
          <Grupo titulo="Cargas y solicitaciones">
            <CampoNumero
              etiqueta="Carga muerta de servicio wD"
              dim="fuerzaPorLongitud"
              valor={e.wD}
              onCambio={campo(e, set, 'wD')}
            />
            <CampoNumero
              etiqueta="Carga viva de servicio wL"
              dim="fuerzaPorLongitud"
              valor={e.wL}
              onCambio={campo(e, set, 'wL')}
            />
            <CampoCasilla
              etiqueta="Usar 0.5L en la combinación con sismo (B.2.4.2.1)"
              valor={e.reducirL}
              onCambio={campo(e, set, 'reducirL')}
            />
            <CampoNumero
              etiqueta="Mu⁻ cara izquierda"
              dim="momento"
              valor={e.MuIzqNeg}
              onCambio={campo(e, set, 'MuIzqNeg')}
            />
            <CampoNumero
              etiqueta="Mu⁺ cara izquierda"
              dim="momento"
              valor={e.MuIzqPos}
              onCambio={campo(e, set, 'MuIzqPos')}
            />
            <CampoNumero
              etiqueta="Mu⁺ centro"
              dim="momento"
              valor={e.MuCentro}
              onCambio={campo(e, set, 'MuCentro')}
            />
            <CampoNumero
              etiqueta="Mu⁻ cara derecha"
              dim="momento"
              valor={e.MuDerNeg}
              onCambio={campo(e, set, 'MuDerNeg')}
            />
            <CampoNumero
              etiqueta="Mu⁺ cara derecha"
              dim="momento"
              valor={e.MuDerPos}
              onCambio={campo(e, set, 'MuDerPos')}
            />
            <CampoNumero
              etiqueta="Fuerza axial mayorada Pu"
              dim="fuerza"
              valor={e.Pu}
              onCambio={campo(e, set, 'Pu')}
            />
            {!des && (
              <CampoNumero
                etiqueta="Cortante por sismo E en el extremo (opción b)"
                dim="fuerza"
                valor={e.VE}
                onCambio={campo(e, set, 'VE')}
                ayuda="0 para usar solo la opción (a), con Mn"
              />
            )}
          </Grupo>
        </>
      }
      grafico={
        <>
          <Alzado e={e} zona={v?.zona ?? 2 * e.h} sConf={v?.sConf ?? 0} sCentro={v?.sCentro ?? 0} />
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Corte e={e} s={e.izquierda} titulo="Cara izq." />
            <Corte e={e} s={e.centro} titulo="Centro" />
            <Corte e={e} s={e.derecha} titulo="Cara der." />
          </div>
        </>
      }
      resultado={r}
      errores={errores}
      cantidades={v?.cantidades}
      datosEntrada={[
        ['Capacidad', des ? 'DES (C.21.5)' : 'DMO (C.21.3.4)'],
        ['Sección b × h', `${f(e.b, 'longitudSeccion')} × ${f(e.h, 'longitudSeccion')}`],
        [
          'Luz libre / columna c1 × c2',
          `${f(e.ln, 'longitud')} / ${f(e.c1, 'longitudSeccion')} × ${f(e.c2, 'longitudSeccion')}`,
        ],
        ["f'c / fy / fyt", `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')} / ${f(e.fyt, 'esfuerzo')}`],
        ...(['izquierda', 'centro', 'derecha'] as const).map(
          (k) =>
            [
              `Refuerzo ${k}`,
              `${e[k].sup.n} ${barra(e[k].sup.barra).id} arriba, ${e[k].inf.n} ${barra(e[k].inf.barra).id} abajo`,
            ] as [string, string],
        ),
        ['Estribo', `${barra(e.estribo).id}, ${e.ramas} ramas`],
        ['wD / wL', `${f(e.wD, 'fuerzaPorLongitud')} / ${f(e.wL, 'fuerzaPorLongitud')}`],
      ]}
      resumen={
        v ? (
          <section>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Sección</th>
                    <th className="n">Mn⁻ ({uM})</th>
                    <th className="n">Mn⁺ ({uM})</th>
                    {des && <th className="n">Mpr⁻ ({uM})</th>}
                    {des && <th className="n">Mpr⁺ ({uM})</th>}
                    <th className="n">ρ sup / inf</th>
                  </tr>
                </thead>
                <tbody>
                  {v.secciones.map((s) => (
                    <tr key={s.nombre}>
                      <td>{s.nombre}</td>
                      <td className="n">{ym(s.MnNeg)}</td>
                      <td className="n">{ym(s.MnPos)}</td>
                      {des && <td className="n">{ym(s.MprNeg)}</td>}
                      {des && <td className="n">{ym(s.MprPos)}</td>}
                      <td className="n">
                        {formatear(s.rhoSup, 4)} / {formatear(s.rhoInf, 4)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              Ve = {f(v.Ve, 'fuerza')} (sísmico {f(v.Vsismo, 'fuerza')}; wu = {f(v.wu, 'fuerzaPorLongitud')})
              · φ = {formatear(v.phiCortante, 2)}
              {v.vc0 ? ' · Vc = 0 en la zona confinada (C.21.5.4.2)' : ''}
            </p>
            <p className="ayuda">
              Estribos {barra(e.estribo).id} de {e.ramas} ramas: en 2h = {f(v.zona, 'longitudSeccion')} desde
              cada cara a {formatear(v.sConf, 0)} mm (primero a 50 mm); en el centro a{' '}
              {formatear(v.sCentro, 0)} mm. Total {v.nEstribos} estribos de{' '}
              {formatear(v.longitudEstribo / 1000, 2)} m.
            </p>
          </section>
        ) : null
      }
    />
  );
}
