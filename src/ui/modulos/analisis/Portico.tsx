import { analizarPortico } from '../../../engine/analisis/portico2d';
import { Traza, n } from '../../../engine/traza';
import { deInterna, formatear } from '../../../engine/units';
import { CampoSeleccion } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';
import { useState } from 'react';

import {
  Dibujo,
  EntradasPortico,
  aModelo,
  datosEntradaPortico,
  defectoPortico,
  type EntradaPortico,
} from './porticoComun';

type E = EntradaPortico;
export const defecto = defectoPortico;

function calcular(e: E) {
  const m = aModelo(e);
  const r = analizarPortico(m);
  const t = new Traza();
  t.seccion('Método de rigidez', 'Kassimali, Matrix Analysis of Structures, caps. 3–6');
  t.paso({
    descripcion: 'Ecuación del sistema',
    formula: '\\mathbf{K}_{ff}\\,\\mathbf{d}_f = \\mathbf{P}_f - \\mathbf{K}_{fr}\\,\\mathbf{d}_r',
  });
  t.valor('Grados de libertad libres', r.libres.length);
  t.valor('Grados de libertad restringidos', r.restringidos.length);
  r.elementos.forEach((el, k) => {
    t.paso({
      descripcion: `Elemento ${k + 1}: L = ${n(el.L, 0)} mm, cosθ = ${n(el.c, 4)}, senθ = ${n(el.s, 4)}`,
      formula:
        '\\mathbf{k}_g = \\mathbf{T}^T\\mathbf{k}_l\\mathbf{T},\\quad \\mathbf{f} = \\mathbf{k}_l\\mathbf{u}_l - \\mathbf{f}_{eq}',
    });
  });
  const sum = r.reacciones.reduce((s, x) => [s[0] + x.R[0], s[1] + x.R[1]], [0, 0]);
  const cargas = [0, 0];
  for (let g = 0; g < r.F.length; g += 3) {
    cargas[0] += r.F[g];
    cargas[1] += r.F[g + 1];
  }
  const escala = Math.max(1, Math.abs(cargas[0]), Math.abs(cargas[1]));
  t.seccion('Equilibrio global');
  t.verificar('ΣRx + ΣFx = 0', Math.abs(sum[0] + cargas[0]) / escala, '<=', 1e-6, '(relativo)');
  t.verificar('ΣRy + ΣFy = 0', Math.abs(sum[1] + cargas[1]) / escala, '<=', 1e-6, '(relativo)');
  if (r.girosAuto.length)
    t.nota(`Giros fijados en nudos articulados: ${r.girosAuto.map((x) => x + 1).join(', ')}.`);
  return t.resultado({ r, m });
}

export default function Portico({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcular(e), [e]);
  const [diag, setDiag] = useState<'M' | 'V' | 'N' | 'def'>('M');
  const f = useFormato();
  const { unidad } = usePreferencias();
  const res = r?.valores.r ?? null;
  return (
    <ModuloLayout
      entradas={
        <>
          <EntradasPortico entradas={e} setEntradas={set} />
        </>
      }
      grafico={
        <>
          <CampoSeleccion
            etiqueta="Diagrama"
            valor={diag}
            onCambio={setDiag}
            opciones={[
              { valor: 'M', texto: 'Momento flector (lado traccionado)' },
              { valor: 'V', texto: 'Cortante' },
              { valor: 'N', texto: 'Fuerza axial' },
              { valor: 'def', texto: 'Deformada (amplificada)' },
            ]}
          />
          <Dibujo e={e} r={res} diag={diag} escalaDef={1} />
        </>
      }
      resultado={r}
      errores={errores}
      datosEntrada={datosEntradaPortico(e, f)}
      resumen={
        res ? (
          <section>
            <h3>Reacciones</h3>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nudo</th>
                  <th className="n">Rx ({unidad('fuerza')})</th>
                  <th className="n">Ry ({unidad('fuerza')})</th>
                  <th className="n">M ({unidad('momento')})</th>
                </tr>
              </thead>
              <tbody>
                {res.reacciones.map((x) => (
                  <tr key={x.nodo}>
                    <td>{x.nodo + 1}</td>
                    <td className="n">{formatear(deInterna(x.R[0], 'fuerza', unidad('fuerza')))}</td>
                    <td className="n">{formatear(deInterna(x.R[1], 'fuerza', unidad('fuerza')))}</td>
                    <td className="n">{formatear(deInterna(x.R[2], 'momento', unidad('momento')))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>Desplazamientos</h3>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nudo</th>
                  <th className="n">ux ({unidad('longitudSeccion')})</th>
                  <th className="n">uy ({unidad('longitudSeccion')})</th>
                  <th className="n">θ (rad)</th>
                </tr>
              </thead>
              <tbody>
                {res.desplazamientos.map((d, k) => (
                  <tr key={k}>
                    <td>{k + 1}</td>
                    <td className="n">
                      {formatear(deInterna(d[0], 'longitudSeccion', unidad('longitudSeccion')))}
                    </td>
                    <td className="n">
                      {formatear(deInterna(d[1], 'longitudSeccion', unidad('longitudSeccion')))}
                    </td>
                    <td className="n">{formatear(d[2])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>Fuerzas internas en los extremos (ejes locales)</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Elem.</th>
                    <th className="n">N i / j</th>
                    <th className="n">V i / j</th>
                    <th className="n">M i / j</th>
                    <th className="n">M máx / mín</th>
                  </tr>
                </thead>
                <tbody>
                  {res.elementos.map((el, k) => {
                    const d0 = el.diagrama[0];
                    const d1 = el.diagrama[el.diagrama.length - 1];
                    const Ms = el.diagrama.map((p) => p.M);
                    return (
                      <tr key={k}>
                        <td>E{k + 1}</td>
                        <td className="n">
                          {f(d0.N, 'fuerza')} / {f(d1.N, 'fuerza')}
                        </td>
                        <td className="n">
                          {f(d0.V, 'fuerza')} / {f(d1.V, 'fuerza')}
                        </td>
                        <td className="n">
                          {f(d0.M, 'momento')} / {f(d1.M, 'momento')}
                        </td>
                        <td className="n">
                          {f(Math.max(...Ms), 'momento')} / {f(Math.min(...Ms), 'momento')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              N positiva a tracción. M positivo tracciona la cara inferior (lado −y local).
            </p>
          </section>
        ) : null
      }
    />
  );
}
