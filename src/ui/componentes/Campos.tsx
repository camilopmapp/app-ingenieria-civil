import { useEffect, useId, useState, type ReactNode } from 'react';
import { aInterna, deInterna, formatear, unidadesDe, type Dimension } from '../../engine/units';
import { usePreferencias } from '../contexto';

/** Interpreta texto numérico aceptando coma o punto decimal. */
export function parsearNumero(texto: string): number {
  const t = texto.trim().replace(/\s/g, '');
  if (!t) return NaN;
  // "1.234,5" → 1234.5 ; "1234,5" → 1234.5 ; "1234.5" → 1234.5
  const normal = t.includes(',') ? t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.') : t;
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(normal) ? Number(normal) : NaN;
}

const aTexto = (v: number) => {
  if (!Number.isFinite(v)) return '';
  const r = Number(v.toPrecision(10));
  return String(r).replace('.', ',');
};

interface PropsCampo {
  etiqueta: ReactNode;
  /** Valor en unidad interna. */
  valor: number;
  onCambio: (v: number) => void;
  dim?: Dimension;
  ayuda?: string;
  /** Unidad fija (sin selector) para dimensiones sin conversión útil. */
  min?: number;
  max?: number;
  paso?: number;
}

export function CampoNumero({
  etiqueta,
  valor,
  onCambio,
  dim = 'adimensional',
  ayuda,
  min,
  max,
}: PropsCampo) {
  const { unidad, setUnidad } = usePreferencias();
  const u = unidad(dim);
  const mostrado = deInterna(valor, dim, u);
  const [texto, setTexto] = useState(aTexto(mostrado));
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  useEffect(() => {
    // Sincroniza cuando cambia el valor externo o la unidad, sin pisar lo que el usuario está escribiendo.
    setTexto((t) =>
      Math.abs(parsearNumero(t) - mostrado) <= 1e-9 * Math.max(1, Math.abs(mostrado)) ? t : aTexto(mostrado),
    );
  }, [mostrado]);

  const cambiar = (t: string) => {
    setTexto(t);
    const v = parsearNumero(t);
    if (!Number.isFinite(v)) {
      setError('Ingrese un número');
      return;
    }
    const interno = aInterna(v, dim, u);
    if (min !== undefined && interno < min) setError(`Mínimo ${formatear(deInterna(min, dim, u))} ${u}`);
    else if (max !== undefined && interno > max) setError(`Máximo ${formatear(deInterna(max, dim, u))} ${u}`);
    else setError(null);
    onCambio(interno);
  };

  const unidades = unidadesDe(dim);
  return (
    <div className={`campo${error ? ' con-error' : ''}`}>
      <label htmlFor={id}>{etiqueta}</label>
      <div className="campo-fila">
        <input
          id={id}
          inputMode="decimal"
          value={texto}
          onChange={(e) => cambiar(e.target.value)}
          aria-invalid={!!error}
          title={ayuda}
        />
        {unidades.length > 1 ? (
          <select aria-label="Unidad" value={u} onChange={(e) => setUnidad(dim, e.target.value)}>
            {unidades.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ) : u ? (
          <span className="unidad-fija">{u}</span>
        ) : null}
      </div>
      {error ? (
        <small className="error">{error}</small>
      ) : ayuda ? (
        <small className="ayuda">{ayuda}</small>
      ) : null}
    </div>
  );
}

export function CampoSeleccion<V extends string | number>({
  etiqueta,
  valor,
  opciones,
  onCambio,
  ayuda,
}: {
  etiqueta: ReactNode;
  valor: V;
  opciones: { valor: V; texto: string; deshabilitada?: boolean }[];
  onCambio: (v: V) => void;
  ayuda?: string;
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <select
        id={id}
        value={String(valor)}
        onChange={(e) => {
          const o = opciones.find((x) => String(x.valor) === e.target.value);
          if (o) onCambio(o.valor);
        }}
      >
        {opciones.map((o) => (
          <option key={String(o.valor)} value={String(o.valor)} disabled={o.deshabilitada}>
            {o.texto}
          </option>
        ))}
      </select>
      {ayuda ? <small className="ayuda">{ayuda}</small> : null}
    </div>
  );
}

export function CampoTexto({
  etiqueta,
  valor,
  onCambio,
}: {
  etiqueta: ReactNode;
  valor: string;
  onCambio: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <input id={id} value={valor} onChange={(e) => onCambio(e.target.value)} />
    </div>
  );
}

export function CampoCasilla({
  etiqueta,
  valor,
  onCambio,
}: {
  etiqueta: ReactNode;
  valor: boolean;
  onCambio: (v: boolean) => void;
}) {
  return (
    <label className="campo casilla">
      <input type="checkbox" checked={valor} onChange={(e) => onCambio(e.target.checked)} /> {etiqueta}
    </label>
  );
}

/** Ayudante para actualizar una propiedad de un objeto de entradas. */
export function campo<T extends object, K extends keyof T>(e: T, set: (x: T) => void, k: K) {
  return (v: T[K]) => set({ ...e, [k]: v });
}

export function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="grupo-campos">
      <legend>{titulo}</legend>
      {children}
    </fieldset>
  );
}
