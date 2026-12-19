import { BARRAS, NUMERAL_BARRAS } from '../../../engine/norma/nsr10/barras';
import {
  DENSIDADES,
  NUMERAL_DENSIDADES,
  NUMERAL_EC,
  NUMERAL_ES,
} from '../../../engine/norma/nsr10/materiales';
import { moduloConcreto, pesoUnitario } from '../../../engine/materiales/materiales';
import { Traza, n } from '../../../engine/traza';
import { Validador } from '../../../engine/validacion';
import { CampoNumero, campo, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaResultados } from '../../componentes/Resultados';
import type { PropsModulo } from '../../tipos';

interface E {
  fc: number;
}
export const defecto: E = { fc: 21 };

function calcular(e: E) {
  const v = new Validador();
  v.rango(e.fc, "f'c", 17, 100, 'MPa');
  v.lanzar();
  const t = new Traza();
  t.seccion('Módulo de elasticidad del concreto', NUMERAL_EC);
  const Ec = t.valor(
    'Concreto de densidad normal',
    moduloConcreto(e.fc),
    'MPa',
    "E_c = 4700\\sqrt{f'_c}",
    `E_c = 4700\\sqrt{${n(e.fc)}}`,
    NUMERAL_EC,
  );
  t.valor('Módulo del acero de refuerzo', 200000, 'MPa', 'E_s', undefined, NUMERAL_ES);
  const nRel = t.valor('Relación modular', 200000 / Ec, '', 'n = E_s/E_c', `n = 200000/${n(Ec, 0)}`);
  return t.resultado({ Ec, n: nRel });
}

export default function Barras({ entradas, setEntradas }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcular(entradas), [entradas]);
  const f = useFormato();
  return (
    <ModuloLayout
      entradas={
        <Grupo titulo="Concreto">
          <CampoNumero
            etiqueta="f'c"
            dim="esfuerzo"
            valor={entradas.fc}
            onCambio={campo(entradas, setEntradas, 'fc')}
            min={17}
          />
        </Grupo>
      }
      resultado={r}
      errores={errores}
      datosEntrada={[["f'c", f(entradas.fc, 'esfuerzo')]]}
      resumen={
        r ? (
          <TablaResultados
            filas={[
              ['Ec', f(r.valores.Ec, 'esfuerzo', 0), ''],
              ['Es', f(200000, 'esfuerzo', 0), ''],
              ['n = Es/Ec', r.valores.n],
            ]}
          />
        ) : null
      }
      extra={
        <>
          <h3>Barras de refuerzo ({NUMERAL_BARRAS})</h3>
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Barra</th>
                  <th>Diámetro ref.</th>
                  <th className="n">db (mm)</th>
                  <th className="n">Área (mm²)</th>
                  <th className="n">Perímetro (mm)</th>
                  <th className="n">Masa (kg/m)</th>
                </tr>
              </thead>
              <tbody>
                {BARRAS.map((b) => (
                  <tr key={b.id}>
                    <td>{b.id}</td>
                    <td>{b.pulgadas}</td>
                    <td className="n">{b.db.toLocaleString('es-CO')}</td>
                    <td className="n">{b.area}</td>
                    <td className="n">{b.perimetro.toLocaleString('es-CO')}</td>
                    <td className="n">{b.masa.toLocaleString('es-CO')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Densidades de materiales ({NUMERAL_DENSIDADES})</h3>
          <table className="tabla">
            <thead>
              <tr>
                <th>Material</th>
                <th className="n">Densidad (kg/m³)</th>
                <th className="n">Peso unitario</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(DENSIDADES).map(([k, d]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td className="n">{d.toLocaleString('es-CO')}</td>
                  <td className="n">{f(pesoUnitario(d), 'pesoUnitario')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      }
    />
  );
}
