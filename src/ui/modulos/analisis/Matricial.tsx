import { useState } from 'react';
import { calcularMatricial } from '../../../engine/analisis/matricial/pasoAPaso';
import type { Matriz } from '../../../engine/numerico/lineal';
import { formatear } from '../../../engine/units';
import { CampoSeleccion, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import type { PropsModulo } from '../../tipos';
import { Dibujo, EntradasPortico, aModelo, datosEntradaPortico, type EntradaPortico } from './porticoComun';

export type EntradaMatricialUI = EntradaPortico;

/** Viga continua de dos elementos con un voladizo: 9 g.d.l., matrices legibles en pantalla. */
export const defecto: EntradaMatricialUI = {
  nodos: [
    { x: 0, y: 0 },
    { x: 6000, y: 0 },
    { x: 6000, y: -4000 },
  ],
  elementos: [
    { i: 1, j: 2, E: 200000, A: 6000, I: 1.2e8, tipo: 'portico' },
    { i: 3, j: 2, E: 200000, A: 6000, I: 1.2e8, tipo: 'portico' },
  ],
  apoyos: [
    { nodo: 1, tipo: 'empotrado' },
    { nodo: 3, tipo: 'articulado' },
  ],
  cargasN: [{ nodo: 2, fx: 20000, fy: 0, m: 0 }],
  cargasE: [{ elem: 1, dir: 'globalY', w1: -15, w2: -15 }],
  puntuales: [],
};

// Presentación didáctica fija en kN y m (como en Kassimali): factores desde N, mm
const esGiro = (g: number) => g % 3 === 2;
const fK = (p: number, q: number) => (esGiro(p) ? 1e-3 : 1) * (esGiro(q) ? 1e-3 : 1);
const fF = (p: number) => (esGiro(p) ? 1e-6 : 1e-3);
const fU = (p: number) => (esGiro(p) ? 1 : 1e-3);
const nombreGdl = (g: number) => `${g + 1} (${['X', 'Y', 'θ'][g % 3]}${Math.floor(g / 3) + 1})`;

function TablaMatriz({
  A,
  filas,
  cols,
  factor,
  resaltar,
}: {
  A: Matriz;
  filas: number[];
  cols: number[];
  factor: (p: number, q: number) => number;
  resaltar?: (p: number) => boolean;
}) {
  return (
    <div className="tabla-scroll">
      <table className="tabla tabla-matriz">
        <thead>
          <tr>
            <th />
            {cols.map((q) => (
              <th key={q} className={`n${resaltar?.(q) ? ' gdl-libre' : ''}`}>
                {q + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {A.map((fila, a) => (
            <tr key={a}>
              <th className={resaltar?.(filas[a]) ? 'gdl-libre' : undefined}>{filas[a] + 1}</th>
              {fila.map((x, b) => {
                const v = x * factor(filas[a], cols[b]);
                return (
                  <td key={b} className="n">
                    {Math.abs(v) < 1e-9 ? '0' : formatear(v, 4)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablaVector({
  titulo,
  gdl,
  valores,
  factor,
  unidad,
}: {
  titulo: string;
  gdl: number[];
  valores: number[];
  factor: (p: number) => number;
  unidad: (p: number) => string;
}) {
  return (
    <div className="tabla-scroll">
      <table className="tabla">
        <thead>
          <tr>
            <th>G.d.l.</th>
            <th className="n">{titulo}</th>
          </tr>
        </thead>
        <tbody>
          {gdl.map((p, k) => (
            <tr key={p}>
              <td>{nombreGdl(p)}</td>
              <td className="n">
                {formatear(Math.abs(valores[k] * factor(p)) < 1e-12 ? 0 : valores[k] * factor(p), 5)}{' '}
                {unidad(p)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Vista = 'k' | 'T' | 'Ke' | 'K' | 'Kff' | 'u' | 'R' | 'f';

export default function Matricial({ entradas: e, setEntradas: set }: PropsModulo<EntradaMatricialUI>) {
  const { r, errores } = useCalculo(() => calcularMatricial(aModelo(e)), [e]);
  const f = useFormato();
  const [vista, setVista] = useState<Vista>('Ke');
  const [elem, setElem] = useState(0);
  const v = r?.valores;
  const el = v?.elementos[Math.min(elem, (v?.elementos.length ?? 1) - 1)];
  const loc = [0, 1, 2, 3, 4, 5];
  const libre = (p: number) => !!v?.libres.includes(p);
  let contenido = null;
  if (v && el) {
    if (vista === 'k') contenido = <TablaMatriz A={el.kLocal} filas={loc} cols={loc} factor={fK} />;
    else if (vista === 'T') contenido = <TablaMatriz A={el.T} filas={loc} cols={loc} factor={() => 1} />;
    else if (vista === 'Ke')
      contenido = (
        <TablaMatriz A={el.kGlobal} filas={el.codigos} cols={el.codigos} factor={fK} resaltar={libre} />
      );
    else if (vista === 'K') {
      const todos = [...Array(v.ndof).keys()];
      contenido = <TablaMatriz A={v.K} filas={todos} cols={todos} factor={fK} resaltar={libre} />;
    } else if (vista === 'Kff')
      contenido = <TablaMatriz A={v.Kff} filas={v.libres} cols={v.libres} factor={fK} />;
    else if (vista === 'u')
      contenido = (
        <TablaVector
          titulo="Desplazamiento"
          gdl={[...Array(v.ndof).keys()]}
          valores={v.u}
          factor={fU}
          unidad={(p) => (esGiro(p) ? 'rad' : 'm')}
        />
      );
    else if (vista === 'R')
      contenido = (
        <TablaVector
          titulo="Reacción"
          gdl={v.restringidos}
          valores={v.restringidos.map((p) => v.R[p])}
          factor={fF}
          unidad={(p) => (esGiro(p) ? 'kN·m' : 'kN')}
        />
      );
    else
      contenido = (
        <div className="tabla-scroll">
          <table className="tabla">
            <thead>
              <tr>
                <th>Elem.</th>
                <th className="n">Nᵢ (kN)</th>
                <th className="n">Vᵢ (kN)</th>
                <th className="n">Mᵢ (kN·m)</th>
                <th className="n">Nⱼ (kN)</th>
                <th className="n">Vⱼ (kN)</th>
                <th className="n">Mⱼ (kN·m)</th>
              </tr>
            </thead>
            <tbody>
              {v.elementos.map((x, k) => (
                <tr key={k}>
                  <td>E{k + 1}</td>
                  {x.fLocal.map((q, a) => (
                    <td key={a} className="n">
                      {formatear(Math.abs(q) < 1e-6 ? 0 : q * fF(a), 4)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
  return (
    <ModuloLayout
      entradas={
        <>
          <EntradasPortico entradas={e} setEntradas={(p) => set({ ...e, ...p })} />
          <p className="ayuda">
            Módulo didáctico: no admite articulaciones internas en elementos de pórtico (use el módulo de
            pórticos). Matrices y vectores en kN, m y rad.
          </p>
        </>
      }
      grafico={<Dibujo e={e} r={null} diag="M" escalaDef={1} />}
      resultado={r}
      errores={errores}
      datosEntrada={datosEntradaPortico(e, f)}
      resumen={
        v ? (
          <section>
            <p className="resultado-principal">
              {v.ndof} g.d.l.: {v.libres.length} libres y {v.restringidos.length} restringidos
            </p>
            <Grupo titulo="Ver paso">
              <CampoSeleccion
                etiqueta="Matriz o vector"
                valor={vista}
                onCambio={setVista}
                opciones={[
                  { valor: 'k', texto: "1. k' local del elemento" },
                  { valor: 'T', texto: '2. T de transformación del elemento' },
                  { valor: 'Ke', texto: "3. K_e = Tᵀk'T del elemento (números de código)" },
                  { valor: 'K', texto: '4. K ensamblada de la estructura' },
                  { valor: 'Kff', texto: '5. K_ff (g.d.l. libres)' },
                  { valor: 'u', texto: '6. Desplazamientos u' },
                  { valor: 'R', texto: '7. Reacciones R' },
                  { valor: 'f', texto: "8. Fuerzas en los extremos f' (locales)" },
                ]}
              />
              {(vista === 'k' || vista === 'T' || vista === 'Ke') && (
                <CampoSeleccion
                  etiqueta="Elemento"
                  valor={Math.min(elem, v.elementos.length - 1)}
                  onCambio={setElem}
                  opciones={v.elementos.map((x, k) => ({
                    valor: k,
                    texto: `E${k + 1}: L = ${formatear(x.L / 1000, 4)} m, c = ${formatear(x.c, 4)}, s = ${formatear(x.s, 4)}`,
                  }))}
                />
              )}
            </Grupo>
            {contenido}
            <p className="ayuda">
              Encabezados en negrita azul: g.d.l. libres. G.d.l. 3n−2, 3n−1 y 3n del nudo n (X, Y y giro).
            </p>
          </section>
        ) : null
      }
    />
  );
}
