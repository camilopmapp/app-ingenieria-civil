import {
  calcularDesarenador,
  type EntradaDesarenador,
  type ModoDesarenador,
} from '../../../engine/hidraulica/desarenador/desarenador';
import { formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato, type FilaEntrada } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import type { PropsModulo } from '../../tipos';

export const defecto: EntradaDesarenador = {
  modo: 'disenar',
  Q: 0.03,
  T: 18,
  d: 0.1e-3,
  Ss: 2.65,
  H: 1.5,
  relacionLB: 4,
  factorHazen: 3,
  L: 8,
  B: 2,
  modulos: 1,
};

function Planta({ L, B, H }: { L: number; B: number; H: number }) {
  const W = 560;
  const Hh = 260;
  const m = 30;
  const esc = Math.min((W - 2 * m) / (L * 1.3), (Hh - 2 * m) / (B + H + 0.6));
  const x0 = m + L * 0.15 * esc;
  const yP = m;
  const yC = m + B * esc + 30;
  return (
    <svg
      viewBox={`0 0 ${W} ${Hh}`}
      className="seccion-fig fig-ancha"
      role="img"
      aria-label="Planta y corte del desarenador"
    >
      <rect x={x0} y={yP} width={L * esc} height={B * esc} className="svg-concreto" />
      <rect
        x={x0 - L * 0.12 * esc}
        y={yP + (B * esc) / 2 - 6}
        width={L * 0.12 * esc}
        height={12}
        fill="#6fa8dc"
      />
      <rect x={x0 + L * esc} y={yP + (B * esc) / 2 - 6} width={L * 0.1 * esc} height={12} fill="#6fa8dc" />
      <text x={x0 + (L * esc) / 2} y={yP + (B * esc) / 2 + 4} textAnchor="middle" className="svg-texto">
        Planta: L = {formatear(L)} m × B = {formatear(B)} m
      </text>
      <rect x={x0} y={yC} width={L * esc} height={H * esc} fill="#6fa8dc" opacity={0.5} />
      <polyline
        points={`${x0},${yC} ${x0},${yC + H * esc} ${x0 + L * esc},${yC + H * esc} ${x0 + L * esc},${yC}`}
        fill="none"
        className="svg-eje"
        strokeWidth={2}
      />
      <text x={x0 + (L * esc) / 2} y={yC + (H * esc) / 2 + 4} textAnchor="middle" className="svg-texto">
        Corte: profundidad útil H = {formatear(H)} m
      </text>
    </svg>
  );
}

export default function Desarenador({ entradas: e, setEntradas: set }: PropsModulo<EntradaDesarenador>) {
  const { r, errores } = useCalculo(() => calcularDesarenador(e), [e]);
  const f = useFormato();
  const v = r?.valores;

  const clave: FilaEntrada[] = v
    ? [
        ['Largo × ancho', `${formatear(v.L, 2)} × ${formatear(v.B, 2)} m`],
        ['Retención', `${formatear(v.theta / 60, 1)} min`],
        ['Vh', f(v.Vh, 'velocidad')],
      ]
    : [];

  const datos: FilaEntrada[] = [
    ['Modo', e.modo === 'disenar' ? 'Dimensionar' : 'Revisar existente'],
    ['Caudal de diseño (QMD)', f(e.Q, 'caudal')],
    ['Número de módulos', String(e.modulos)],
    ['Temperatura del agua', `${formatear(e.T)} °C`],
    ['Partícula de diseño', f(e.d, 'diametroH', 3)],
    ['Gravedad específica', formatear(e.Ss)],
    ['Profundidad útil H', f(e.H, 'longitudH')],
    ...(e.modo === 'disenar'
      ? ([
          ['Relación L/B', formatear(e.relacionLB)],
          ['Factor θ/t (Hazen)', formatear(e.factorHazen)],
        ] as FilaEntrada[])
      : ([
          ['Largo útil L', f(e.L, 'longitudH')],
          ['Ancho útil B', f(e.B, 'longitudH')],
        ] as FilaEntrada[])),
  ];

  return (
    <ModuloLayout
      clave={clave}
      datosEntrada={datos}
      errores={errores}
      resultado={r}
      entradas={
        <>
          <CampoSeleccion<ModoDesarenador>
            etiqueta="Modo"
            valor={e.modo}
            opciones={[
              { valor: 'disenar', texto: 'Dimensionar un desarenador nuevo' },
              { valor: 'revisar', texto: 'Revisar un desarenador existente' },
            ]}
            onCambio={(modo) => set({ ...e, modo })}
          />
          <Grupo titulo="Caudal y agua">
            <CampoNumero
              etiqueta="Caudal de diseño (QMD)"
              dim="caudal"
              valor={e.Q}
              onCambio={(Q) => set({ ...e, Q })}
              ayuda="Res. 330/2017, art. 47: el desarenador se diseña con el QMD."
            />
            <CampoNumero
              etiqueta="Número de módulos en paralelo"
              valor={e.modulos}
              onCambio={(modulos) => set({ ...e, modulos })}
            />
            <CampoNumero
              etiqueta="Temperatura del agua (°C)"
              valor={e.T}
              onCambio={(T) => set({ ...e, T })}
              ayuda="Mídala en campo: la viscosidad cambia con la temperatura."
            />
            <CampoNumero
              etiqueta="Diámetro de la partícula de diseño"
              dim="diametroH"
              valor={e.d}
              onCambio={(d) => set({ ...e, d })}
              ayuda="Art. 55: remover partículas desde 0,1 mm."
            />
            <CampoNumero
              etiqueta="Gravedad específica de la arena"
              valor={e.Ss}
              onCambio={(Ss) => set({ ...e, Ss })}
              ayuda="Art. 55: 2,65."
            />
          </Grupo>
          <Grupo titulo="Geometría">
            <CampoNumero
              etiqueta="Profundidad útil de sedimentación H"
              dim="longitudH"
              valor={e.H}
              onCambio={(H) => set({ ...e, H })}
            />
            {e.modo === 'disenar' ? (
              <>
                <CampoNumero
                  etiqueta="Relación largo/ancho L/B"
                  valor={e.relacionLB}
                  onCambio={(relacionLB) => set({ ...e, relacionLB })}
                />
                <CampoNumero
                  etiqueta="Factor θ/t (Hazen)"
                  valor={e.factorHazen}
                  onCambio={(factorHazen) => set({ ...e, factorHazen })}
                  ayuda="Relación entre el período de retención y el tiempo de caída, según el grado de remoción y las pantallas deflectoras (López Cualla, cap. 9)."
                />
              </>
            ) : (
              <>
                <CampoNumero
                  etiqueta="Largo útil L"
                  dim="longitudH"
                  valor={e.L}
                  onCambio={(L) => set({ ...e, L })}
                />
                <CampoNumero
                  etiqueta="Ancho útil B"
                  dim="longitudH"
                  valor={e.B}
                  onCambio={(B) => set({ ...e, B })}
                />
              </>
            )}
          </Grupo>
        </>
      }
      grafico={v ? <Planta L={v.L} B={v.B} H={v.H} /> : undefined}
      resumen={
        v ? (
          <TablaResultados
            filas={[
              ['Viscosidad cinemática', `${formatear(v.nu * 1e6, 4)} × 10⁻⁶ m²/s`],
              ['Velocidad de asentamiento Vs', `${formatear(v.Vs * 100, 3)} cm/s`],
              ['Reynolds de la partícula', `${formatear(v.Re)} (${v.regimen})`],
              ['Tiempo de caída t = H/Vs', `${formatear(v.t / 60, 2)} min`],
              ['Período de retención θ', `${formatear(v.theta / 60, 1)} min`],
              ['Largo útil L', f(v.L, 'longitudH')],
              ['Ancho útil B', f(v.B, 'longitudH')],
              ['Área superficial', f(v.As, 'areaH')],
              ['Carga superficial', `${formatear(v.carga * 86400)} m³/m²·día`],
              ['Velocidad horizontal Vh', f(v.Vh, 'velocidad')],
              ['Vh/Vs', formatear(v.Vh / v.Vs)],
            ]}
          />
        ) : null
      }
    />
  );
}
