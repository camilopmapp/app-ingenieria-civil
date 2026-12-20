import {
  calcularDemanda,
  type Censo,
  type EntradaDemanda,
  type MetodoPoblacion,
  type RiesgoIncendio,
  NOMBRE_METODO,
} from '../../../engine/hidraulica/acueducto/demanda';
import { dotacionNetaMaxima } from '../../../engine/norma/ras/acueducto';
import { formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { COLORES, GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato, type FilaEntrada } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { TablaEditable } from '../../componentes/TablaEditable';
import type { PropsModulo } from '../../tipos';

export const defecto: EntradaDemanda = {
  metodo: 'geometrico',
  censos: [
    { anio: 1993, poblacion: 4120 },
    { anio: 2005, poblacion: 5310 },
    { anio: 2018, poblacion: 6480 },
  ],
  anioInicial: 2026,
  periodo: 25,
  poblacionDada: 8000,
  altitud: 1760,
  dotacionNeta: 120,
  perdidas: 0.25,
  K1: 1.3,
  K2: 1.6,
  horasBombeo: 24,
  riesgoIncendio: 'medio',
  consumoHorario: Array(24).fill(100 / 24),
  inicioBombeo: 6,
};

const METODOS: { valor: MetodoPoblacion; texto: string }[] = [
  { valor: 'geometrico', texto: 'Proyección geométrica' },
  { valor: 'aritmetico', texto: 'Proyección aritmética' },
  { valor: 'exponencial', texto: 'Proyección exponencial' },
  { valor: 'promedio', texto: 'Promedio de los tres métodos' },
  { valor: 'dada', texto: 'Población de diseño conocida (p. ej. DANE)' },
];

const RIESGOS: { valor: RiesgoIncendio; texto: string }[] = [
  { valor: 'alto', texto: 'Alto (+25 %)' },
  { valor: 'medio', texto: 'Medio (+20 %)' },
  { valor: 'bajo', texto: 'Bajo (+15 %)' },
];

export default function Acueducto({ entradas: e, setEntradas: set }: PropsModulo<EntradaDemanda>) {
  const { r, errores } = useCalculo(() => calcularDemanda(e), [e]);
  const f = useFormato();
  const v = r?.valores;
  const dmax = dotacionNetaMaxima(e.altitud);

  const clave: FilaEntrada[] = v
    ? [
        ['Población de diseño', `${formatear(v.poblacion, 0)} hab`],
        ['QMD', f(v.QMD, 'caudal')],
        ['QMH', f(v.QMH, 'caudal')],
        ['Tanque', f(v.volumenTanque, 'volumenH')],
      ]
    : [];

  const datos: FilaEntrada[] = [
    ['Población', METODOS.find((m) => m.valor === e.metodo)?.texto ?? ''],
    ...(e.metodo === 'dada'
      ? ([['Población de diseño', `${formatear(e.poblacionDada, 0)} hab`]] as FilaEntrada[])
      : ([
          ['Censos', e.censos.map((c) => `${c.anio}: ${formatear(c.poblacion, 0)}`).join('; ')],
          ['Año inicial y período', `${e.anioInicial}, ${e.periodo} años`],
        ] as FilaEntrada[])),
    ['Altura promedio de la zona', `${formatear(e.altitud, 0)} m s. n. m.`],
    ['Dotación neta', `${formatear(e.dotacionNeta)} L/hab·día`],
    ['Pérdidas técnicas', `${formatear(e.perdidas * 100)} %`],
    ['K1 / K2', `${formatear(e.K1)} / ${formatear(e.K2)}`],
    [
      'Horas de bombeo',
      e.horasBombeo >= 24
        ? 'Suministro continuo (24 h)'
        : `${formatear(e.horasBombeo)} h desde las ${formatear(e.inicioBombeo)} h`,
    ],
    ['Riesgo de incendio', RIESGOS.find((x) => x.valor === e.riesgoIncendio)?.texto ?? ''],
    ['Consumo horario (% del día)', e.consumoHorario.map((c) => formatear(c, 2)).join('; ')],
  ];

  const grafico = v ? (
    <GraficoXY
      series={[
        {
          nombre: 'Suministro − consumo acumulado (% del día)',
          puntos: v.curvaMasa.map((y, h) => [h, y] as [number, number]),
          color: COLORES[0],
          grosor: 2,
          marcadores: true,
        },
        {
          nombre: 'Consumo horario (%)',
          puntos: e.consumoHorario.flatMap((c, h) => [
            [h, c],
            [h + 1, c],
          ]) as [number, number][],
          color: COLORES[3],
        },
      ]}
      ejeX={{ titulo: 'Hora del día', min: 0, max: 24 }}
      ejeY={{ titulo: '% del volumen diario' }}
    />
  ) : undefined;

  return (
    <ModuloLayout
      clave={clave}
      datosEntrada={datos}
      errores={errores}
      resultado={r}
      entradas={
        <>
          <Grupo titulo="Población">
            <CampoSeleccion
              etiqueta="Método"
              valor={e.metodo}
              opciones={METODOS}
              onCambio={(metodo) => set({ ...e, metodo })}
            />
            {e.metodo === 'dada' ? (
              <CampoNumero
                etiqueta="Población de diseño (hab)"
                valor={e.poblacionDada}
                onCambio={(poblacionDada) => set({ ...e, poblacionDada })}
              />
            ) : (
              <>
                <TablaEditable<Censo>
                  titulo="Censos"
                  columnas={[
                    { clave: 'anio', titulo: 'Año' },
                    { clave: 'poblacion', titulo: 'Población (hab)' },
                  ]}
                  filas={e.censos}
                  onCambio={(censos) => set({ ...e, censos })}
                  minFilas={2}
                  nuevaFila={(fs) => {
                    const u = fs[fs.length - 1];
                    return { anio: (u?.anio ?? 2000) + 10, poblacion: u?.poblacion ?? 1000 };
                  }}
                />
                <CampoNumero
                  etiqueta="Año inicial del proyecto"
                  valor={e.anioInicial}
                  onCambio={(anioInicial) => set({ ...e, anioInicial })}
                />
              </>
            )}
            <CampoNumero
              etiqueta="Período de diseño (años)"
              valor={e.periodo}
              onCambio={(periodo) => set({ ...e, periodo })}
              ayuda="Res. 330/2017, art. 40: 25 años."
            />
          </Grupo>
          <Grupo titulo="Dotación">
            <CampoNumero
              etiqueta="Altura promedio de la zona (m s. n. m.)"
              valor={e.altitud}
              onCambio={(altitud) => set({ ...e, altitud })}
            />
            <CampoNumero
              etiqueta="Dotación neta (L/hab·día)"
              valor={e.dotacionNeta}
              onCambio={(dotacionNeta) => set({ ...e, dotacionNeta })}
              ayuda={`Máxima para esta altura: ${dmax} L/hab·día (art. 43). Use los consumos históricos de los suscriptores.`}
            />
            <CampoNumero
              etiqueta="Pérdidas técnicas para diseño (%)"
              valor={e.perdidas * 100}
              onCambio={(p) => set({ ...e, perdidas: p / 100 })}
              ayuda="Máximo 25 % (art. 44)."
            />
          </Grupo>
          <Grupo titulo="Factores de mayoración">
            <CampoNumero etiqueta="K1 (máximo diario)" valor={e.K1} onCambio={(K1) => set({ ...e, K1 })} />
            <CampoNumero
              etiqueta="K2 (máximo horario)"
              valor={e.K2}
              onCambio={(K2) => set({ ...e, K2 })}
              ayuda="De la macromedición. Límites: K1 ≤ 1,3 y K2 ≤ 1,6 hasta 12 500 hab; K1 ≤ 1,2 y K2 ≤ 1,5 por encima (art. 47)."
            />
          </Grupo>
          <Grupo titulo="Suministro al tanque">
            <CampoNumero
              etiqueta="Horas diarias de bombeo (24 = gravedad o continuo)"
              valor={e.horasBombeo}
              onCambio={(horasBombeo) => set({ ...e, horasBombeo })}
            />
            {e.horasBombeo < 24 ? (
              <CampoNumero
                etiqueta="Hora de inicio del bombeo (0 a 23)"
                valor={e.inicioBombeo}
                onCambio={(inicioBombeo) => set({ ...e, inicioBombeo })}
              />
            ) : null}
            <CampoSeleccion
              etiqueta="Riesgo de incendio de la localidad"
              valor={e.riesgoIncendio}
              opciones={RIESGOS}
              onCambio={(riesgoIncendio) => set({ ...e, riesgoIncendio })}
              ayuda="Según el plan de gestión del riesgo y NSR-10 J.3.3 (art. 81, parágrafo)."
            />
          </Grupo>
          <TablaEditable<{ h: string; c: number }>
            titulo="Consumo horario del día de máximo consumo (% del día)"
            columnas={[
              { clave: 'h', titulo: 'Hora', tipo: 'texto' },
              { clave: 'c', titulo: '% del día' },
            ]}
            filas={e.consumoHorario.map((c, h) => ({ h: `${h}–${h + 1}`, c }))}
            onCambio={(fs) => set({ ...e, consumoHorario: fs.map((x) => x.c) })}
            numerar={false}
          />
          <p className="ayuda">
            Ingrese el patrón de consumo de la zona (art. 81). Si la suma no es 100 %, se normaliza.
          </p>
        </>
      }
      grafico={grafico}
      resumen={
        v ? (
          <TablaResultados
            filas={[
              ...(v.proyecciones.length
                ? v.proyecciones.map(
                    (p) =>
                      [
                        `Población, método ${NOMBRE_METODO[p.metodo]} (${v.anioFinal})`,
                        `${formatear(p.poblacion, 0)} hab`,
                      ] as [string, string],
                  )
                : []),
              ['Población de diseño', `${formatear(v.poblacion, 0)} hab`],
              ['Dotación bruta', `${formatear(v.dotacionBruta)} L/hab·día`],
              ['Caudal medio diario Qmd', f(v.Qmd, 'caudal')],
              ['Caudal máximo diario QMD', f(v.QMD, 'caudal')],
              ['Caudal máximo horario QMH', f(v.QMH, 'caudal')],
              ['Almacenamiento (1/3 del día)', f(v.volumenAlmacenamiento, 'volumenH')],
              ['Regulación (curva de masa)', f(v.volumenRegulacion, 'volumenH')],
              ['Volumen útil del tanque', f(v.volumenTanque, 'volumenH')],
            ]}
          />
        ) : null
      }
      extra={
        v ? (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Componente (art. 47, Tabla 2)</th>
                  <th>Caudal de diseño</th>
                  <th>Criterio</th>
                </tr>
              </thead>
              <tbody>
                {v.componentes.map((c) => (
                  <tr key={c.componente}>
                    <td>{c.componente}</td>
                    <td>{f(c.Q, 'caudal')}</td>
                    <td>{c.nota}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null
      }
    />
  );
}
