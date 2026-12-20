import { calcularCanal, type EntradaCanal, type Incognita } from '../../../engine/hidraulica/canales/canales';
import {
  contorno,
  esCerrada,
  SECCIONES,
  type ParamsSeccion,
  type Punto,
  type TipoSeccion,
} from '../../../engine/hidraulica/canales/secciones';
import { formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato, type FilaEntrada } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { TablaEditable } from '../../componentes/TablaEditable';
import type { PropsModulo } from '../../tipos';

export const defecto: EntradaCanal = {
  seccion: {
    tipo: 'trapezoidal',
    b: 0.6,
    z1: 1,
    z2: 1.5,
    D: 0.6,
    r: 0.15,
    H: 0.8,
    T: 1.5,
    puntos: [
      [0, 101.8],
      [2, 100.9],
      [3.5, 100.2],
      [5, 100],
      [6.5, 100.3],
      [8, 101.1],
      [9, 101.9],
    ],
  },
  incognita: 'tirante',
  Q: 0.3,
  y: 0.4,
  nManning: 0.015,
  S: 0.001,
  Vmin: 0,
  Vmax: 0,
  bordeLibre: 0,
};

/** Qué parámetros pide cada sección. */
const USA: Record<TipoSeccion, (keyof ParamsSeccion)[]> = {
  rectangular: ['b', 'H'],
  trapezoidal: ['b', 'z1', 'H'],
  'trapezoidal-asimetrica': ['b', 'z1', 'z2', 'H'],
  triangular: ['z1', 'H'],
  'triangular-asimetrica': ['z1', 'z2', 'H'],
  parabolica: ['T', 'H'],
  'rectangular-redondeada': ['b', 'r', 'H'],
  'triangular-redondeada': ['z1', 'r', 'H'],
  u: ['D', 'H'],
  circular: ['D'],
  herradura: ['D'],
  ovoide: ['D'],
  cajon: ['b', 'H'],
  baul: ['b', 'H'],
  natural: [],
};

const ETIQUETA: Partial<Record<keyof ParamsSeccion, string>> = {
  b: 'Ancho de fondo b',
  z1: 'Talud z (horizontal por 1 vertical)',
  z2: 'Talud derecho z₂',
  D: 'Diámetro D',
  r: 'Radio de redondeo r',
  H: 'Altura de las paredes H',
  T: 'Ancho superficial T a la altura H',
};

function etiqueta(tipo: TipoSeccion, k: keyof ParamsSeccion): string {
  if (k === 'D' && tipo === 'ovoide') return 'Altura total D (ancho 2D/3)';
  if (k === 'D' && tipo === 'herradura') return 'Altura y ancho D';
  if (k === 'D' && tipo === 'u') return 'Ancho de la U (diámetro del fondo)';
  if (k === 'z1' && (tipo === 'trapezoidal-asimetrica' || tipo === 'triangular-asimetrica'))
    return 'Talud izquierdo z₁';
  if (k === 'H' && (tipo === 'cajon' || tipo === 'baul')) return 'Altura interior H';
  return ETIQUETA[k] ?? k;
}

function SeccionSVG({ c, y, yc, cerrada }: { c: Punto[]; y?: number; yc?: number; cerrada: boolean }) {
  const xs = c.map((p) => p[0]);
  const zs = c.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const z1 = Math.max(...zs);
  const W = 560;
  const Hh = 300;
  const m = 34;
  const esc = Math.min((W - 2 * m) / (x1 - x0 || 1), (Hh - 2 * m) / (z1 || 1));
  const X = (x: number) => m + (x - x0) * esc + (W - 2 * m - (x1 - x0) * esc) / 2;
  const Z = (z: number) => Hh - m - z * esc;
  const pts = c.map((p) => `${X(p[0])},${Z(p[1])}`).join(' ');
  // Agua: polígono del contorno recortado por debajo de y.
  const agua = (() => {
    if (y === undefined || y <= 0) return '';
    const poli = cerrada ? c.slice(0, -1) : c;
    const out: Punto[] = [];
    for (let i = 0; i < poli.length; i++) {
      const p = poli[i];
      const q = poli[(i + 1) % poli.length];
      if (p[1] <= y) out.push(p);
      if (p[1] <= y !== q[1] <= y) {
        const t = (y - p[1]) / (q[1] - p[1]);
        out.push([p[0] + t * (q[0] - p[0]), y]);
      }
    }
    return out.map((p) => `${X(p[0])},${Z(p[1])}`).join(' ');
  })();
  return (
    <svg
      viewBox={`0 0 ${W} ${Hh}`}
      className="seccion-fig fig-ancha"
      role="img"
      aria-label="Sección del canal"
    >
      {agua ? <polygon points={agua} fill="#6fa8dc" opacity={0.65} /> : null}
      <polyline points={pts} fill="none" className="svg-eje" strokeWidth={2.5} />
      {yc !== undefined ? (
        <>
          <line x1={m} x2={W - m} y1={Z(yc)} y2={Z(yc)} stroke="#d1495b" strokeDasharray="6 4" />
          <text x={W - m} y={Z(yc) - 4} textAnchor="end" className="svg-texto" fill="#d1495b">
            yc = {formatear(yc)} m
          </text>
        </>
      ) : null}
      {y !== undefined ? (
        <text x={m} y={Z(y) - 4} className="svg-texto">
          y = {formatear(y)} m
        </text>
      ) : null}
    </svg>
  );
}

export default function Canal({ entradas: e, setEntradas: set }: PropsModulo<EntradaCanal>) {
  const { r, errores } = useCalculo(() => calcularCanal(e), [e]);
  const f = useFormato();
  const v = r?.valores;
  const s = e.seccion;
  const setS = (p: Partial<ParamsSeccion>) => set({ ...e, seccion: { ...s, ...p } });
  const cerrada = esCerrada(s.tipo);
  const nombre = SECCIONES.find((x) => x.valor === s.tipo)?.texto ?? '';
  const c: Punto[] = (() => {
    try {
      return contorno(s);
    } catch {
      return [];
    }
  })();

  const clave: FilaEntrada[] = v
    ? [
        [
          e.incognita === 'tirante' ? 'Tirante normal yn' : 'Caudal Q',
          e.incognita === 'tirante' ? f(v.normal.y, 'longitudH') : f(v.Q, 'caudal'),
        ],
        ['Velocidad V', f(v.V, 'velocidad')],
        ['Froude', `${formatear(v.Fr)} (${v.regimen})`],
      ]
    : [];

  const datos: FilaEntrada[] = [
    ['Sección', nombre],
    ...USA[s.tipo].map(
      (k) =>
        [
          etiqueta(s.tipo, k),
          k === 'z1' || k === 'z2' ? formatear(s[k] as number) : f(s[k] as number, 'longitudH'),
        ] as FilaEntrada,
    ),
    ...(s.tipo === 'natural'
      ? s.puntos.map(
          (p, i) =>
            [`Punto ${i + 1}`, `x = ${formatear(p[0])} m, cota = ${formatear(p[1])} m`] as FilaEntrada,
        )
      : []),
    ['Incógnita', e.incognita === 'tirante' ? 'Tirante normal' : 'Caudal'],
    e.incognita === 'tirante' ? ['Caudal Q', f(e.Q, 'caudal')] : ['Tirante y', f(e.y, 'longitudH')],
    ['n de Manning', formatear(e.nManning, 4)],
    ['Pendiente S', `${formatear(e.S, 5)} m/m`],
  ];

  return (
    <ModuloLayout
      clave={clave}
      datosEntrada={datos}
      errores={errores}
      resultado={r}
      entradas={
        <>
          <Grupo titulo="Sección">
            <CampoSeleccion
              etiqueta="Tipo de sección"
              valor={s.tipo}
              opciones={SECCIONES.map((x) => ({ valor: x.valor, texto: x.texto }))}
              onCambio={(tipo) => setS({ tipo })}
            />
            {USA[s.tipo].map((k) => (
              <CampoNumero
                key={k}
                etiqueta={etiqueta(s.tipo, k)}
                dim={k === 'z1' || k === 'z2' ? undefined : 'longitudH'}
                valor={s[k] as number}
                onCambio={(x) => setS({ [k]: x })}
              />
            ))}
            {s.tipo === 'natural' ? (
              <TablaEditable
                titulo="Puntos del cauce, de orilla a orilla"
                columnas={[
                  { clave: 'x', titulo: 'Abscisa', dim: 'longitudH' },
                  { clave: 'z', titulo: 'Cota', dim: 'longitudH' },
                ]}
                filas={s.puntos.map(([x, z]) => ({ x, z }))}
                onCambio={(fs) => setS({ puntos: fs.map((p) => [p.x, p.z] as Punto) })}
                minFilas={3}
                nuevaFila={(fs) => {
                  const u = fs[fs.length - 1];
                  return { x: (u?.x ?? 0) + 1, z: u?.z ?? 100 };
                }}
              />
            ) : null}
          </Grupo>
          <Grupo titulo="Flujo uniforme">
            <CampoSeleccion<Incognita>
              etiqueta="Calcular"
              valor={e.incognita}
              opciones={[
                { valor: 'tirante', texto: 'Tirante normal (conocido el caudal)' },
                { valor: 'caudal', texto: 'Caudal (conocido el tirante medido)' },
              ]}
              onCambio={(incognita) => set({ ...e, incognita })}
            />
            {e.incognita === 'tirante' ? (
              <CampoNumero etiqueta="Caudal Q" dim="caudal" valor={e.Q} onCambio={(Q) => set({ ...e, Q })} />
            ) : (
              <CampoNumero
                etiqueta="Tirante medido y"
                dim="longitudH"
                valor={e.y}
                onCambio={(y) => set({ ...e, y })}
              />
            )}
            <CampoNumero
              etiqueta="Coeficiente de rugosidad n de Manning"
              valor={e.nManning}
              onCambio={(nManning) => set({ ...e, nManning })}
              ayuda="Según el material y el estado del canal (Chow, tabla 5-6)."
            />
            <CampoNumero
              etiqueta="Pendiente del fondo S (m/m)"
              valor={e.S}
              onCambio={(S) => set({ ...e, S })}
              ayuda="Ejemplo: 0,5 % = 0,005."
            />
          </Grupo>
          <Grupo titulo="Criterios del diseñador (0 = no verificar)">
            <CampoNumero
              etiqueta="Velocidad mínima"
              dim="velocidad"
              valor={e.Vmin}
              onCambio={(Vmin) => set({ ...e, Vmin })}
            />
            <CampoNumero
              etiqueta="Velocidad máxima"
              dim="velocidad"
              valor={e.Vmax}
              onCambio={(Vmax) => set({ ...e, Vmax })}
            />
            {!cerrada ? (
              <CampoNumero
                etiqueta="Borde libre mínimo"
                dim="longitudH"
                valor={e.bordeLibre}
                onCambio={(bordeLibre) => set({ ...e, bordeLibre })}
              />
            ) : null}
          </Grupo>
        </>
      }
      grafico={
        c.length ? <SeccionSVG c={c} y={v?.normal.y} yc={v?.critica?.y} cerrada={cerrada} /> : undefined
      }
      resumen={
        v ? (
          <TablaResultados
            filas={[
              ['Tirante y', f(v.normal.y, 'longitudH')],
              ['Caudal Q', f(v.Q, 'caudal')],
              ['Área mojada A', f(v.normal.A, 'areaH')],
              ['Perímetro mojado P', f(v.normal.P, 'longitudH')],
              ['Radio hidráulico R', f(v.normal.R, 'longitudH')],
              ['Ancho superficial T', f(v.normal.T, 'longitudH')],
              ['Velocidad V', f(v.V, 'velocidad')],
              ['Número de Froude', `${formatear(v.Fr)} (${v.regimen})`],
              ['Energía específica E', f(v.E, 'longitudH')],
              ['Esfuerzo cortante τ₀', `${formatear(v.tau)} Pa`],
              ['Tirante crítico yc', v.critica ? f(v.critica.y, 'longitudH') : '—'],
              ['Pendiente crítica Sc', Number.isFinite(v.Sc) ? `${formatear(v.Sc, 5)} m/m` : '—'],
              ...(v.Qlleno !== undefined
                ? ([
                    ['Caudal a tubo lleno', f(v.Qlleno, 'caudal')],
                    ['Caudal máximo a superficie libre', f(v.Qmax ?? 0, 'caudal')],
                    ['Relación de llenado y/D', formatear(v.normal.y / v.alturaMax, 3)],
                  ] as [string, string][])
                : []),
            ]}
          />
        ) : null
      }
    />
  );
}
