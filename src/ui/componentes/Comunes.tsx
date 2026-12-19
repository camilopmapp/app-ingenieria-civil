import { BARRAS } from '../../engine/norma/nsr10/barras';
import { CampoSeleccion } from './Campos';

export function SelectorBarra({
  etiqueta,
  valor,
  onCambio,
  min = 2,
  max = 11,
}: {
  etiqueta: string;
  valor: number;
  onCambio: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <CampoSeleccion
      etiqueta={etiqueta}
      valor={valor}
      onCambio={onCambio}
      opciones={BARRAS.filter((b) => b.numero >= min && b.numero <= max).map((b) => ({
        valor: b.numero,
        texto: `${b.id} (${b.pulgadas}, ${b.db} mm)`,
      }))}
    />
  );
}

/** Dibujo de una sección rectangular o T con barras (mm). */
export function SeccionSVG({
  b,
  h,
  bf = 0,
  hf = 0,
  r,
  dbE,
  inf,
  sup,
  titulo,
}: {
  b: number;
  h: number;
  bf?: number;
  hf?: number;
  r: number;
  dbE: number;
  inf: { n: number; db: number };
  sup: { n: number; db: number };
  titulo?: string;
}) {
  const B = Math.max(b, bf);
  const pad = 30;
  const esc = 180 / Math.max(B, h);
  const W = B * esc + 2 * pad;
  const H = h * esc + 2 * pad + 16;
  const x0 = pad + ((B - b) / 2) * esc;
  const barras = (cant: number, db: number, y: number) => {
    if (cant <= 0) return null;
    const xi = r + dbE + db / 2;
    const xf = b - xi;
    return Array.from({ length: cant }, (_, k) => {
      const x = cant === 1 ? b / 2 : xi + ((xf - xi) * k) / (cant - 1);
      return (
        <circle
          key={k}
          cx={x0 + x * esc}
          cy={pad + y * esc}
          r={Math.max(2.2, (db / 2) * esc)}
          className="svg-barra"
        />
      );
    });
  };
  const nPorCapa = (db: number) =>
    Math.max(2, Math.floor((b - 2 * (r + dbE) + Math.max(db, 25)) / (db + Math.max(db, 25))));
  const capas = (cant: number, db: number, yBase: number, dir: number) => {
    const m = nPorCapa(db);
    return (
      <>
        {barras(Math.min(cant, m), db, yBase)}
        {cant > m ? barras(cant - m, db, yBase + dir * (db + 25)) : null}
      </>
    );
  };
  return (
    <figure className="grafico seccion-svg">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: 320 }} role="img" aria-label="Sección transversal">
        {bf > b && hf > 0 ? (
          <path
            d={`M${pad},${pad}h${B * esc}v${hf * esc}h${-((B - b) / 2) * esc}v${(h - hf) * esc}h${-b * esc}v${-(h - hf) * esc}h${-((B - b) / 2) * esc}Z`}
            className="svg-concreto"
          />
        ) : (
          <rect x={x0} y={pad} width={b * esc} height={h * esc} className="svg-concreto" />
        )}
        <rect
          x={x0 + r * esc}
          y={pad + r * esc}
          width={(b - 2 * r) * esc}
          height={(h - 2 * r) * esc}
          rx={4}
          className="svg-estribo"
        />
        {capas(sup.n, sup.db, r + dbE + sup.db / 2, 1)}
        {capas(inf.n, inf.db, h - r - dbE - inf.db / 2, -1)}
        <text x={W / 2} y={H - 4} textAnchor="middle" className="svg-texto">
          {titulo ?? `${b} × ${h} mm`}
        </text>
      </svg>
    </figure>
  );
}
