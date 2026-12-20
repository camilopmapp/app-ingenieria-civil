import { calcularRecipiente, type EntradaRecipiente } from '../../../engine/analisis/recipientes/recipientes';
import { deInterna } from '../../../engine/units';
import { CampoCasilla, CampoNumero, CampoSeleccion, Grupo, campo } from '../../componentes/Campos';
import { COLORES, GraficoXY } from '../../componentes/Grafico';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

export type EntradaRecipienteUI = EntradaRecipiente;

export const defecto: EntradaRecipienteUI = {
  forma: 'cilindro',
  a: 600,
  t: 12,
  pi: 2,
  pe: 0,
  tapas: true,
  teoria: 'auto',
  E: 200000,
  nu: 0.3,
  sAdm: 140,
};

export default function Recipientes({ entradas: e, setEntradas: set }: PropsModulo<EntradaRecipienteUI>) {
  const { r, errores } = useCalculo(() => calcularRecipiente(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uS = unidad('esfuerzo');
  const uR = unidad('longitudSeccion');
  const v = r?.valores;
  const S = (s: number) => deInterna(s, 'esfuerzo', uS);
  const R = (x: number) => deInterna(x, 'longitudSeccion', uR);
  const cil = e.forma === 'cilindro';
  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Geometría">
            <CampoSeleccion
              etiqueta="Forma"
              valor={e.forma}
              onCambio={campo(e, set, 'forma')}
              opciones={[
                { valor: 'cilindro', texto: 'Cilindro' },
                { valor: 'esfera', texto: 'Esfera' },
              ]}
            />
            <CampoNumero
              etiqueta="Radio interior a"
              dim="longitudSeccion"
              valor={e.a}
              onCambio={campo(e, set, 'a')}
            />
            <CampoNumero
              etiqueta="Espesor t"
              dim="longitudSeccion"
              valor={e.t}
              onCambio={campo(e, set, 't')}
            />
            {cil && (
              <CampoCasilla
                etiqueta="Extremos cerrados con tapas (esfuerzo longitudinal)"
                valor={e.tapas}
                onCambio={campo(e, set, 'tapas')}
              />
            )}
            <CampoSeleccion
              etiqueta="Teoría"
              valor={e.teoria}
              onCambio={campo(e, set, 'teoria')}
              opciones={[
                { valor: 'auto', texto: 'Automática (delgada si r/t ≥ 10)' },
                { valor: 'delgada', texto: 'Pared delgada' },
                { valor: 'gruesa', texto: 'Pared gruesa (Lamé)' },
              ]}
            />
          </Grupo>
          <Grupo titulo="Presiones">
            <CampoNumero
              etiqueta="Presión interna pi"
              dim="presion"
              valor={e.pi}
              onCambio={campo(e, set, 'pi')}
            />
            <CampoNumero
              etiqueta="Presión externa pe (solo pared gruesa)"
              dim="presion"
              valor={e.pe}
              onCambio={campo(e, set, 'pe')}
              min={0}
            />
          </Grupo>
          <Grupo titulo="Material">
            <CampoNumero etiqueta="E" dim="esfuerzo" valor={e.E} onCambio={campo(e, set, 'E')} />
            <CampoNumero etiqueta="Relación de Poisson ν" valor={e.nu} onCambio={campo(e, set, 'nu')} />
            <CampoNumero
              etiqueta="Esfuerzo admisible (0 = no verificar)"
              dim="esfuerzo"
              valor={e.sAdm}
              onCambio={campo(e, set, 'sAdm')}
              min={0}
            />
          </Grupo>
        </>
      }
      grafico={
        v ? (
          <GraficoXY
            series={[
              {
                nombre: cil ? 'σθ circunferencial' : 'σt tangencial',
                puntos: v.perfil.map((p) => [R(p.r), S(p.sT)]),
              },
              ...(cil
                ? [
                    {
                      nombre: 'σz longitudinal',
                      puntos: v.perfil.map((p) => [R(p.r), S(p.sZ)] as [number, number]),
                      color: COLORES[3],
                    },
                  ]
                : []),
              { nombre: 'σr radial', puntos: v.perfil.map((p) => [R(p.r), S(p.sR)]), color: COLORES[2] },
              {
                nombre: 'von Mises',
                puntos: v.perfil.map((p) => [R(p.r), S(p.vonMises)]),
                color: COLORES[1],
                discontinua: true,
              },
            ]}
            ejeX={{ titulo: `Radio r (${uR})` }}
            ejeY={{ titulo: `Esfuerzo (${uS})` }}
          />
        ) : null
      }
      resultado={r}
      errores={errores}
      datosEntrada={[
        ['Forma', `${e.forma}${cil ? (e.tapas ? ', con tapas' : ', sin tapas') : ''}`],
        ['a, t', `${f(e.a, 'longitudSeccion')}, ${f(e.t, 'longitudSeccion')}`],
        ['pi, pe', `${f(e.pi, 'presion')}, ${f(e.pe, 'presion')}`],
        ['E, ν, σadm', `${f(e.E, 'esfuerzo')}, ${e.nu}, ${f(e.sAdm, 'esfuerzo')}`],
      ]}
      resumen={
        v ? (
          <section>
            <p className="resultado-principal">
              Pared {v.teoria} (r/t = {v.relacion.toFixed(1)})
            </p>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Cara</th>
                  <th className="n">{cil ? 'σθ' : 'σt'}</th>
                  <th className="n">{cil ? 'σz' : 'σφ'}</th>
                  <th className="n">σr</th>
                  <th className="n">von Mises</th>
                  <th className="n">Tresca</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Interior', v.interior],
                    ['Exterior', v.exterior],
                  ] as const
                ).map(([nombre, p]) => (
                  <tr key={nombre}>
                    <td>{nombre}</td>
                    <td className="n">{f(p.sT, 'esfuerzo')}</td>
                    <td className="n">{f(p.sZ, 'esfuerzo')}</td>
                    <td className="n">{f(p.sR, 'esfuerzo')}</td>
                    <td className="n">{f(p.vonMises, 'esfuerzo')}</td>
                    <td className="n">{f(p.tresca, 'esfuerzo')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="tabla">
              <tbody>
                <tr>
                  <td>Aumento del radio interior</td>
                  <td className="n">{f(v.dRadio, 'longitudSeccion')}</td>
                </tr>
                {Number.isFinite(v.pAdm) && (
                  <tr>
                    <td>Presión interna admisible (von Mises)</td>
                    <td className="n">{f(v.pAdm, 'presion')}</td>
                  </tr>
                )}
                {v.pAdmMin > 0 && (
                  <tr>
                    <td>Presión interna mínima (von Mises)</td>
                    <td className="n">{f(v.pAdmMin, 'presion')}</td>
                  </tr>
                )}
                {Number.isFinite(v.tReq) && (
                  <tr>
                    <td>Espesor requerido (pared delgada)</td>
                    <td className="n">{f(v.tReq, 'longitudSeccion')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        ) : null
      }
    />
  );
}
