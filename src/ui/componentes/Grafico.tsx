import { useId, type ReactNode } from 'react';
import { formatear } from '../../engine/units';

export interface Serie {
  nombre: string;
  puntos: [number, number][];
  color?: string;
  relleno?: boolean;
  discontinua?: boolean;
  marcadores?: boolean;
  grosor?: number;
}

export interface EjeDef {
  titulo: string;
  log?: boolean;
  invertido?: boolean;
  min?: number;
  max?: number;
}

export const COLORES = ['#2a6fdb', '#d1495b', '#2e9e6a', '#e09f3e', '#7b4fb8', '#1b998b', '#8c564b', '#555'];

/** Marcas "bonitas" (1, 2, 5 × 10^n). */
export function marcas(min: number, max: number, cuantas = 6): number[] {
  if (!(max > min)) return [min];
  const paso0 = (max - min) / cuantas;
  const mag = Math.pow(10, Math.floor(Math.log10(paso0)));
  const r = paso0 / mag;
  const paso = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  const res: number[] = [];
  for (let v = Math.ceil(min / paso - 1e-9) * paso; v <= max + paso * 1e-9; v += paso)
    res.push(Math.abs(v) < paso * 1e-9 ? 0 : v);
  return res;
}

function marcasLog(min: number, max: number): number[] {
  const res: number[] = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
    const v = Math.pow(10, e);
    if (v >= min * 0.999 && v <= max * 1.001) res.push(v);
  }
  return res;
}

export function GraficoXY({
  series,
  ejeX,
  ejeY,
  alto = 300,
  ancho = 560,
  extra,
  leyenda = true,
  igualEscala = false,
}: {
  series: Serie[];
  ejeX: EjeDef;
  ejeY: EjeDef;
  alto?: number;
  ancho?: number;
  /** Elementos SVG extra; reciben funciones de escala. */
  extra?: (sx: (x: number) => number, sy: (y: number) => number) => ReactNode;
  leyenda?: boolean;
  igualEscala?: boolean;
}) {
  const clip = useId().replace(/:/g, '');
  const m = { izq: 62, der: 14, arr: 12, aba: 44 };
  const todos = series.flatMap((s) => s.puntos).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const filtroX = (x: number) => !ejeX.log || x > 0;
  const filtroY = (y: number) => !ejeY.log || y > 0;
  const xs = todos.map((p) => p[0]).filter(filtroX);
  const ys = todos.map((p) => p[1]).filter(filtroY);
  let x0 = ejeX.min ?? (xs.length ? Math.min(...xs) : 0);
  let x1 = ejeX.max ?? (xs.length ? Math.max(...xs) : 1);
  let y0 = ejeY.min ?? (ys.length ? Math.min(...ys) : 0);
  let y1 = ejeY.max ?? (ys.length ? Math.max(...ys) : 1);
  if (!ejeY.log && ejeY.min === undefined && y0 > 0 && y0 < 0.5 * y1) y0 = 0;
  if (!ejeY.log && ejeY.max === undefined && y1 < 0 && y1 > 0.5 * y0) y1 = 0;
  if (x1 - x0 < 1e-12) {
    x0 -= 1;
    x1 += 1;
  }
  if (y1 - y0 < 1e-12) {
    const d = Math.abs(y0) * 0.1 || 1;
    y0 -= d;
    y1 += d;
  }
  if (!ejeY.log && ejeY.min === undefined && ejeY.max === undefined) {
    const pad = (y1 - y0) * 0.06;
    if (y0 !== 0) y0 -= pad;
    if (y1 !== 0) y1 += pad;
  }
  const W = ancho - m.izq - m.der;
  const H = alto - m.arr - m.aba;
  if (igualEscala) {
    const ex = W / (x1 - x0);
    const ey = H / (y1 - y0);
    if (ex > ey) {
      const extraX = (W / ey - (x1 - x0)) / 2;
      x0 -= extraX;
      x1 += extraX;
    } else {
      const extraY = (H / ex - (y1 - y0)) / 2;
      y0 -= extraY;
      y1 += extraY;
    }
  }
  const tx = (x: number) => (ejeX.log ? Math.log10(x) : x);
  const ty = (y: number) => (ejeY.log ? Math.log10(y) : y);
  const sx = (x: number) => {
    const f = (tx(x) - tx(x0)) / (tx(x1) - tx(x0));
    return m.izq + (ejeX.invertido ? 1 - f : f) * W;
  };
  const sy = (y: number) => {
    const f = (ty(y) - ty(y0)) / (ty(y1) - ty(y0));
    return m.arr + (ejeY.invertido ? f : 1 - f) * H;
  };
  const mx = ejeX.log ? marcasLog(x0, x1) : marcas(x0, x1);
  const my = ejeY.log ? marcasLog(y0, y1) : marcas(y0, y1, 5);
  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label={`${ejeY.titulo} contra ${ejeX.titulo}`}>
        <defs>
          <clipPath id={clip}>
            <rect x={m.izq} y={m.arr} width={W} height={H} />
          </clipPath>
        </defs>
        <rect x={m.izq} y={m.arr} width={W} height={H} className="g-fondo" />
        {mx.map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={m.arr} y2={m.arr + H} className="g-rejilla" />
            <text x={sx(v)} y={m.arr + H + 16} textAnchor="middle" className="g-marca">
              {formatear(v)}
            </text>
          </g>
        ))}
        {my.map((v) => (
          <g key={`y${v}`}>
            <line x1={m.izq} x2={m.izq + W} y1={sy(v)} y2={sy(v)} className="g-rejilla" />
            <text x={m.izq - 6} y={sy(v) + 4} textAnchor="end" className="g-marca">
              {formatear(v)}
            </text>
          </g>
        ))}
        {!ejeY.log && y0 < 0 && y1 > 0 ? (
          <line x1={m.izq} x2={m.izq + W} y1={sy(0)} y2={sy(0)} className="g-cero" />
        ) : null}
        {!ejeX.log && x0 < 0 && x1 > 0 ? (
          <line x1={sx(0)} x2={sx(0)} y1={m.arr} y2={m.arr + H} className="g-cero" />
        ) : null}
        <g clipPath={`url(#${clip})`}>
          {series.map((s, i) => {
            const pts = s.puntos.filter(
              ([x, y]) => Number.isFinite(x) && Number.isFinite(y) && filtroX(x) && filtroY(y),
            );
            if (!pts.length) return null;
            const color = s.color ?? COLORES[i % COLORES.length];
            const d = pts
              .map(([x, y], j) => `${j ? 'L' : 'M'}${sx(x).toFixed(2)},${sy(y).toFixed(2)}`)
              .join('');
            const base = sy(ejeY.log ? y0 : Math.max(y0, Math.min(0, y1)));
            return (
              <g key={i}>
                {s.relleno ? (
                  <path
                    d={`${d}L${sx(pts[pts.length - 1][0]).toFixed(2)},${base}L${sx(pts[0][0]).toFixed(2)},${base}Z`}
                    fill={color}
                    opacity={0.15}
                  />
                ) : null}
                {s.marcadores === true || pts.length === 1
                  ? pts.map(([x, y], j) => <circle key={j} cx={sx(x)} cy={sy(y)} r={3.2} fill={color} />)
                  : null}
                {pts.length > 1 && s.grosor !== 0 ? (
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={s.grosor ?? 2}
                    strokeDasharray={s.discontinua ? '6 4' : undefined}
                  />
                ) : null}
              </g>
            );
          })}
          {extra?.(sx, sy)}
        </g>
        <text x={m.izq + W / 2} y={alto - 6} textAnchor="middle" className="g-titulo">
          {ejeX.titulo}
        </text>
        <text
          transform={`translate(14 ${m.arr + H / 2}) rotate(-90)`}
          textAnchor="middle"
          className="g-titulo"
        >
          {ejeY.titulo}
        </text>
      </svg>
      {leyenda && series.length > 1 ? (
        <figcaption className="leyenda">
          {series.map((s, i) =>
            s.nombre.trim() ? (
              <span key={i}>
                <i style={{ background: s.color ?? COLORES[i % COLORES.length] }} />
                {s.nombre}
              </span>
            ) : null,
          )}
        </figcaption>
      ) : null}
    </figure>
  );
}
