import { useEffect, useState } from 'react';
import { aInterna, deInterna, type Dimension } from '../../engine/units';
import { usePreferencias } from '../contexto';
import { parsearNumero } from './Campos';

export interface ColumnaDef<F> {
  clave: keyof F & string;
  titulo: string;
  dim?: Dimension;
  /** 'numero' (por defecto), 'texto' o lista de opciones. */
  tipo?: 'numero' | 'texto' | { valor: string | number; texto: string }[];
  ancho?: string;
}

function CeldaNumero({
  valor,
  dim,
  onCambio,
}: {
  valor: number;
  dim: Dimension;
  onCambio: (v: number) => void;
}) {
  const { unidad } = usePreferencias();
  const u = unidad(dim);
  const mostrado = deInterna(valor, dim, u);
  const fmt = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(10))).replace('.', ',') : '');
  const [texto, setTexto] = useState(fmt(mostrado));
  useEffect(() => {
    setTexto((t) =>
      Math.abs(parsearNumero(t) - mostrado) <= 1e-9 * Math.max(1, Math.abs(mostrado)) ? t : fmt(mostrado),
    );
  }, [mostrado]);
  const ok = Number.isFinite(parsearNumero(texto));
  return (
    <input
      inputMode="decimal"
      className={ok ? '' : 'invalido'}
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
        const v = parsearNumero(e.target.value);
        if (Number.isFinite(v)) onCambio(aInterna(v, dim, u));
      }}
    />
  );
}

export function TablaEditable<F extends object>({
  columnas,
  filas,
  onCambio,
  nuevaFila,
  minFilas = 0,
  titulo,
  numerar = true,
}: {
  columnas: ColumnaDef<F>[];
  filas: F[];
  onCambio: (f: F[]) => void;
  nuevaFila?: (filas: F[]) => F;
  minFilas?: number;
  titulo?: string;
  numerar?: boolean;
}) {
  const { unidad } = usePreferencias();
  const set = (i: number, k: keyof F, v: unknown) => {
    const copia = filas.slice();
    copia[i] = { ...copia[i], [k]: v };
    onCambio(copia);
  };
  return (
    <div className="tabla-editable">
      {titulo ? <div className="tabla-titulo">{titulo}</div> : null}
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              {numerar ? <th>#</th> : null}
              {columnas.map((c) => (
                <th key={c.clave} style={{ width: c.ancho }}>
                  {c.titulo}
                  {c.dim && unidad(c.dim) ? <span className="unidad"> ({unidad(c.dim)})</span> : null}
                </th>
              ))}
              {nuevaFila ? <th aria-label="Acciones" /> : null}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i}>
                {numerar ? <td className="num">{i + 1}</td> : null}
                {columnas.map((c) => {
                  const v = f[c.clave] as unknown;
                  return (
                    <td key={c.clave}>
                      {Array.isArray(c.tipo) ? (
                        <select
                          value={String(v)}
                          onChange={(e) => {
                            const o = (c.tipo as { valor: string | number }[]).find(
                              (x) => String(x.valor) === e.target.value,
                            );
                            if (o) set(i, c.clave, o.valor);
                          }}
                        >
                          {c.tipo.map((o) => (
                            <option key={String(o.valor)} value={String(o.valor)}>
                              {o.texto}
                            </option>
                          ))}
                        </select>
                      ) : c.tipo === 'texto' ? (
                        <input value={String(v ?? '')} onChange={(e) => set(i, c.clave, e.target.value)} />
                      ) : (
                        <CeldaNumero
                          valor={v as number}
                          dim={c.dim ?? 'adimensional'}
                          onCambio={(x) => set(i, c.clave, x)}
                        />
                      )}
                    </td>
                  );
                })}
                {nuevaFila ? (
                  <td>
                    <button
                      type="button"
                      className="boton-icono"
                      aria-label={`Eliminar fila ${i + 1}`}
                      disabled={filas.length <= minFilas}
                      onClick={() => onCambio(filas.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nuevaFila ? (
        <button
          type="button"
          className="boton secundario"
          onClick={() => onCambio([...filas, nuevaFila(filas)])}
        >
          + Agregar fila
        </button>
      ) : null}
    </div>
  );
}
