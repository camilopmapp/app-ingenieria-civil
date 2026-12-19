import type { ReactNode } from 'react';
import type { CantidadesObra } from '../../engine/cantidades';
import type { Paso, Verificacion } from '../../engine/traza';
import { formatear } from '../../engine/units';
import { Tex } from './Tex';

const simbolo = { '<=': '≤', '>=': '≥', '<': '<', '>': '>', '=': '=' } as const;

export function VistaVerificaciones({ verificaciones }: { verificaciones: Verificacion[] }) {
  if (!verificaciones.length) return null;
  const fallas = verificaciones.filter((v) => !v.cumple).length;
  return (
    <section className="verificaciones">
      <h3>
        Verificaciones{' '}
        <span className={fallas ? 'insignia no-cumple' : 'insignia cumple'}>
          {fallas ? `${fallas} no cumple${fallas > 1 ? 'n' : ''}` : 'Todas cumplen'}
        </span>
      </h3>
      <ul>
        {verificaciones.map((v, i) => (
          <li key={i} className={v.cumple ? 'cumple' : 'no-cumple'}>
            <span className="estado">{v.cumple ? '✔ Cumple' : '✘ No cumple'}</span>
            <span className="desc">{v.descripcion}</span>
            <span className="valores">
              {formatear(v.valor)} {simbolo[v.comparacion]} {formatear(v.limite)} {v.unidad}
            </span>
            {v.numeral ? <span className="numeral">{v.numeral}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function VistaTraza({ pasos }: { pasos: Paso[] }) {
  return (
    <ol className="traza">
      {pasos.map((p, i) =>
        p.nivel === 0 ? (
          <li key={i} className="traza-seccion">
            <h4>
              {p.descripcion}
              {p.numeral ? <span className="numeral">{p.numeral}</span> : null}
            </h4>
          </li>
        ) : (
          <li key={i} className={p.nivel === 2 ? 'traza-nota' : 'traza-paso'}>
            <div className="traza-desc">
              {p.descripcion}
              {p.numeral ? <span className="numeral">{p.numeral}</span> : null}
            </div>
            {p.formula || p.sustitucion || p.resultado !== undefined ? (
              <div className="traza-mat">
                {p.formula ? <Tex>{p.formula}</Tex> : null}
                {p.sustitucion ? (
                  <>
                    {' '}
                    <span className="sep">→</span> <Tex>{p.sustitucion}</Tex>
                  </>
                ) : null}
                {p.resultado !== undefined ? (
                  <strong className="traza-res">
                    {' '}
                    = {typeof p.resultado === 'number' ? formatear(p.resultado) : p.resultado}
                    {p.unidad ? ` ${p.unidad}` : ''}
                  </strong>
                ) : null}
              </div>
            ) : null}
          </li>
        ),
      )}
    </ol>
  );
}

export function VistaCantidades({ c }: { c: CantidadesObra }) {
  return (
    <section className="cantidades">
      <h3>Cantidades de obra</h3>
      <table className="tabla">
        <thead>
          <tr>
            <th>Barra</th>
            <th>Longitud total (m)</th>
            <th>Masa (kg)</th>
          </tr>
        </thead>
        <tbody>
          {c.acero.map((f) => (
            <tr key={f.barra}>
              <td>{f.barra}</td>
              <td>{formatear(f.longitudTotal, 2)}</td>
              <td>{formatear(f.masa, 1)}</td>
            </tr>
          ))}
          <tr className="total">
            <td colSpan={2}>Acero total</td>
            <td>{formatear(c.aceroTotal, 1)}</td>
          </tr>
        </tbody>
      </table>
      <p>
        Concreto: <strong>{formatear(c.concreto, 3)} m³</strong>
        {c.formaleta !== undefined ? (
          <>
            {' '}
            · Formaleta: <strong>{formatear(c.formaleta, 2)} m²</strong>
          </>
        ) : null}
      </p>
      <small className="ayuda">
        Masa por metro: {c.fuente}. No incluye desperdicios ni traslapos adicionales.
      </small>
    </section>
  );
}

/** Tabla simple de resultados principales: [etiqueta, valor, unidad]. */
export function TablaResultados({
  filas,
  titulo,
}: {
  filas: [ReactNode, number | string, string?][];
  titulo?: string;
}) {
  return (
    <section className="resultados-principales">
      {titulo ? <h3>{titulo}</h3> : null}
      <dl>
        {filas.map(([e, v, u], i) => (
          <div key={i}>
            <dt>{e}</dt>
            <dd>
              {typeof v === 'number' ? formatear(v) : v}
              {u ? <span className="unidad"> {u}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
