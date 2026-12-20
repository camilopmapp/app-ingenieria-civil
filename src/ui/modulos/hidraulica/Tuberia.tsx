import {
  ajusteBomba,
  calcularTuberia,
  cargaBomba,
  cargaSistema,
  type EntradaTuberia,
  type MetodoFriccion,
  type Problema,
  type PuntoBomba,
  type Tramo,
} from '../../../engine/hidraulica/tuberias/tuberias';
import { deInterna, formatear } from '../../../engine/units';
import { CampoNumero, CampoSeleccion, Grupo } from '../../componentes/Campos';
import { COLORES, GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato, type FilaEntrada } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import { TablaEditable, type ColumnaDef } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

export const defecto: EntradaTuberia = {
  problema: 'bomba',
  metodo: 'darcy',
  nu: 1.004e-6,
  tramos: [
    { L: 12, D: 0.1016, ks: 1.5e-6, C: 150, K: 3.5 },
    { L: 380, D: 0.0814, ks: 1.5e-6, C: 150, K: 6 },
  ],
  dz: 35,
  dp: 0,
  Q: 0.008,
  bomba: [
    { Q: 0, H: 62 },
    { Q: 0.004, H: 59 },
    { Q: 0.008, H: 52 },
    { Q: 0.012, H: 41 },
    { Q: 0.016, H: 26 },
  ],
  eficiencia: 0.65,
};

const PROBLEMAS: { valor: Problema; texto: string }[] = [
  { valor: 'bomba', texto: 'Punto de operación con la curva de la bomba' },
  { valor: 'carga', texto: 'Altura y potencia de bomba para un caudal' },
  { valor: 'gravedad', texto: 'Caudal por gravedad (sin bomba)' },
];

export default function Tuberia({ entradas: e, setEntradas: set }: PropsModulo<EntradaTuberia>) {
  const { r, errores } = useCalculo(() => calcularTuberia(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uQ = unidad('caudal');
  const uL = unidad('longitudH');
  const v = r?.valores;
  const darcy = e.metodo === 'darcy';

  const colTramos: ColumnaDef<Tramo>[] = [
    { clave: 'L', titulo: 'Longitud', dim: 'longitudH' },
    { clave: 'D', titulo: 'Diámetro interno', dim: 'diametroH' },
    darcy ? { clave: 'ks', titulo: 'Rugosidad ks', dim: 'diametroH' } : { clave: 'C', titulo: 'C (H-W)' },
    { clave: 'K', titulo: 'ΣK accesorios' },
  ];

  const grafico = (() => {
    if (!v || errores.length) return undefined;
    const qmax = Math.max(v.Qmax, v.Q * 1.3, 1e-6);
    const sis: [number, number][] = [];
    const bom: [number, number][] = [];
    const ajuste = e.problema === 'bomba' ? ajusteBomba(e.bomba) : undefined;
    for (let i = 0; i <= 60; i++) {
      const q = (qmax * i) / 60;
      const X = deInterna(q, 'caudal', uQ);
      sis.push([X, deInterna(cargaSistema(e, q), 'longitudH', uL)]);
      if (ajuste) {
        const h = cargaBomba(ajuste, q);
        if (h >= 0) bom.push([X, deInterna(h, 'longitudH', uL)]);
      }
    }
    const series = [{ nombre: 'Curva del sistema', puntos: sis, color: COLORES[0], grosor: 2 }];
    if (ajuste)
      series.push({ nombre: 'Bomba (ajuste)', puntos: bom, color: COLORES[1], grosor: 2 }, {
        nombre: 'Catálogo',
        puntos: e.bomba.map((p) => [deInterna(p.Q, 'caudal', uQ), deInterna(p.H, 'longitudH', uL)]),
        color: COLORES[1],
        marcadores: true,
        grosor: 0,
      } as (typeof series)[number]);
    if (v.Q > 0 && e.problema !== 'gravedad')
      series.push({
        nombre: 'Operación',
        puntos: [[deInterna(v.Q, 'caudal', uQ), deInterna(v.H, 'longitudH', uL)]],
        color: COLORES[2],
        marcadores: true,
        grosor: 0,
      } as (typeof series)[number]);
    return (
      <GraficoXY
        series={series}
        ejeX={{ titulo: `Caudal (${uQ})`, min: 0 }}
        ejeY={{ titulo: `Altura (${uL})` }}
      />
    );
  })();

  const clave: FilaEntrada[] = v
    ? e.problema === 'gravedad'
      ? [
          ['Caudal', f(v.Q, 'caudal')],
          ['Velocidad (tramo 1)', f(v.tramos[0]?.V ?? 0, 'velocidad')],
        ]
      : [
          ['Caudal', f(v.Q, 'caudal')],
          ['Altura dinámica', f(v.H, 'longitudH')],
          ['Potencia en el eje', f(v.potenciaEje, 'potencia')],
        ]
    : [];

  const datos: FilaEntrada[] = [
    ['Problema', PROBLEMAS.find((p) => p.valor === e.problema)?.texto ?? ''],
    ['Fricción', darcy ? 'Darcy-Weisbach y Colebrook-White' : 'Hazen-Williams'],
    ...(darcy ? ([['Viscosidad cinemática', f(e.nu, 'viscosidadCinematica')]] as FilaEntrada[]) : []),
    ['Δz (llegada − salida)', f(e.dz, 'longitudH')],
    ['Δp requerida en la llegada', `${formatear(e.dp)} m.c.a.`],
    ...e.tramos.map(
      (t, i) =>
        [
          `Tramo ${i + 1}`,
          `L = ${f(t.L, 'longitudH')}, D = ${f(t.D, 'diametroH')}, ${
            darcy ? `ks = ${f(t.ks, 'diametroH', 4)}` : `C = ${formatear(t.C)}`
          }, ΣK = ${formatear(t.K)}`,
        ] as FilaEntrada,
    ),
    ...(e.problema === 'carga' ? ([['Caudal', f(e.Q, 'caudal')]] as FilaEntrada[]) : []),
    ...(e.problema === 'bomba'
      ? ([
          [
            'Curva de la bomba',
            e.bomba.map((p) => `(${f(p.Q, 'caudal')}; ${f(p.H, 'longitudH')})`).join(' '),
          ],
        ] as FilaEntrada[])
      : []),
    ...(e.problema !== 'gravedad'
      ? ([['Eficiencia', `${formatear(e.eficiencia * 100)} %`]] as FilaEntrada[])
      : []),
  ];

  return (
    <ModuloLayout
      clave={clave}
      datosEntrada={datos}
      errores={errores}
      resultado={r}
      entradas={
        <>
          <CampoSeleccion
            etiqueta="Problema"
            valor={e.problema}
            opciones={PROBLEMAS}
            onCambio={(problema) => set({ ...e, problema })}
          />
          <CampoSeleccion<MetodoFriccion>
            etiqueta="Pérdidas por fricción"
            valor={e.metodo}
            opciones={[
              { valor: 'darcy', texto: 'Darcy-Weisbach (Colebrook-White)' },
              { valor: 'hazen', texto: 'Hazen-Williams' },
            ]}
            onCambio={(metodo) => set({ ...e, metodo })}
          />
          {darcy ? (
            <CampoNumero
              etiqueta="Viscosidad cinemática del agua"
              dim="viscosidadCinematica"
              valor={e.nu}
              onCambio={(nu) => set({ ...e, nu })}
              ayuda="Agua a 20 °C ≈ 1,0 × 10⁻⁶ m²/s (aumenta con el frío)."
            />
          ) : null}
          <Grupo titulo="Niveles">
            <CampoNumero
              etiqueta="Δz = cota de llegada − cota de salida"
              dim="longitudH"
              valor={e.dz}
              onCambio={(dz) => set({ ...e, dz })}
              ayuda="Negativo si el agua baja (conducción por gravedad)."
            />
            <CampoNumero
              etiqueta="Presión requerida en la llegada (m.c.a.)"
              valor={e.dp}
              onCambio={(dp) => set({ ...e, dp })}
              ayuda="0 si descarga a un tanque abierto."
            />
          </Grupo>
          <TablaEditable
            titulo="Tramos en serie"
            columnas={colTramos}
            filas={e.tramos}
            onCambio={(tramos) => set({ ...e, tramos })}
            minFilas={1}
            nuevaFila={(fs) => ({ ...(fs[fs.length - 1] ?? defecto.tramos[0]) })}
          />
          <p className="ayuda">
            ΣK: suma de coeficientes de accesorios (codos, válvulas, entrada, salida). Use el diámetro interno
            de la tubería, no el nominal.
          </p>
          {e.problema === 'carga' ? (
            <CampoNumero etiqueta="Caudal" dim="caudal" valor={e.Q} onCambio={(Q) => set({ ...e, Q })} />
          ) : null}
          {e.problema === 'bomba' ? (
            <TablaEditable<PuntoBomba>
              titulo="Curva de la bomba (catálogo)"
              columnas={[
                { clave: 'Q', titulo: 'Caudal', dim: 'caudal' },
                { clave: 'H', titulo: 'Altura', dim: 'longitudH' },
              ]}
              filas={e.bomba}
              onCambio={(bomba) => set({ ...e, bomba })}
              minFilas={3}
              nuevaFila={(fs) => {
                const u = fs[fs.length - 1];
                return { Q: (u?.Q ?? 0) + 0.002, H: Math.max((u?.H ?? 10) - 5, 1) };
              }}
            />
          ) : null}
          {e.problema !== 'gravedad' ? (
            <CampoNumero
              etiqueta="Eficiencia de la bomba (0 a 1)"
              valor={e.eficiencia}
              onCambio={(eficiencia) => set({ ...e, eficiencia })}
            />
          ) : null}
        </>
      }
      grafico={grafico}
      resumen={
        v ? (
          <TablaResultados
            filas={[
              ['Caudal Q', f(v.Q, 'caudal')],
              ['Pérdidas por fricción', f(v.hf, 'longitudH')],
              ['Pérdidas menores', f(v.hm, 'longitudH')],
              ...(e.problema !== 'gravedad'
                ? ([
                    ['Altura dinámica total', f(v.H, 'longitudH')],
                    ['Potencia hidráulica', f(v.potenciaHidraulica, 'potencia')],
                    ['Potencia en el eje', f(v.potenciaEje, 'potencia')],
                    ['Potencia en el eje', `${formatear(v.potenciaEje / 745.7)} HP`],
                  ] as [string, string][])
                : []),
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
                  <th>Tramo</th>
                  <th>V</th>
                  {darcy ? (
                    <>
                      <th>Re</th>
                      <th>f</th>
                    </>
                  ) : null}
                  <th>hf</th>
                  <th>hm</th>
                </tr>
              </thead>
              <tbody>
                {v.tramos.map((d, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{f(d.V, 'velocidad')}</td>
                    {darcy ? (
                      <>
                        <td>{formatear(d.Re, 0)}</td>
                        <td>{formatear(d.f, 4)}</td>
                      </>
                    ) : null}
                    <td>{f(d.hf, 'longitudH')}</td>
                    <td>{f(d.hm, 'longitudH')}</td>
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
