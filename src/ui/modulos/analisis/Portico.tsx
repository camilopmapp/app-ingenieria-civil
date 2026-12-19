import {
  analizarPortico,
  type ModeloPortico,
  type ResultadoPortico,
} from '../../../engine/analisis/portico2d';
import { Traza, n } from '../../../engine/traza';
import { deInterna, formatear } from '../../../engine/units';
import { ErrorEntrada } from '../../../engine/validacion';
import { CampoSeleccion } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';
import { useState } from 'react';

type TipoApoyo = 'empotrado' | 'articulado' | 'rodilloX' | 'rodilloY';
interface FNodo {
  x: number;
  y: number;
}
interface FElem {
  i: number;
  j: number;
  E: number;
  A: number;
  I: number;
  tipo: 'portico' | 'armadura' | 'articI' | 'articJ' | 'articIJ';
}
interface FApoyo {
  nodo: number;
  tipo: TipoApoyo;
}
interface FCargaN {
  nodo: number;
  fx: number;
  fy: number;
  m: number;
}
interface FCargaE {
  elem: number;
  dir: 'globalY' | 'globalX' | 'localY';
  w1: number;
  w2: number;
}
interface FPuntual {
  elem: number;
  dir: 'globalY' | 'globalX' | 'localY';
  P: number;
  a: number;
}
interface E {
  nodos: FNodo[];
  elementos: FElem[];
  apoyos: FApoyo[];
  cargasN: FCargaN[];
  cargasE: FCargaE[];
  puntuales: FPuntual[];
}

export const defecto: E = {
  nodos: [
    { x: 0, y: 0 },
    { x: 0, y: 4000 },
    { x: 6000, y: 4000 },
    { x: 6000, y: 0 },
  ],
  elementos: [
    { i: 1, j: 2, E: 21538, A: 160000, I: 2.133e9, tipo: 'portico' },
    { i: 2, j: 3, E: 21538, A: 135000, I: 2.278e9, tipo: 'portico' },
    { i: 4, j: 3, E: 21538, A: 160000, I: 2.133e9, tipo: 'portico' },
  ],
  apoyos: [
    { nodo: 1, tipo: 'empotrado' },
    { nodo: 4, tipo: 'empotrado' },
  ],
  cargasN: [{ nodo: 2, fx: 20000, fy: 0, m: 0 }],
  cargasE: [{ elem: 2, dir: 'globalY', w1: -25, w2: -25 }],
  puntuales: [],
};

function aModelo(e: E): ModeloPortico {
  const idx = (k: number, total: number, que: string) => {
    if (!Number.isInteger(k) || k < 1 || k > total)
      throw new ErrorEntrada([`${que} ${k}: no existe (use 1 a ${total}).`]);
    return k - 1;
  };
  return {
    nodos: e.nodos,
    elementos: e.elementos.map((x) => ({
      i: idx(x.i, e.nodos.length, 'Nudo'),
      j: idx(x.j, e.nodos.length, 'Nudo'),
      E: x.E,
      A: x.A,
      I: x.I,
      armadura: x.tipo === 'armadura',
      articI: x.tipo === 'articI' || x.tipo === 'articIJ',
      articJ: x.tipo === 'articJ' || x.tipo === 'articIJ',
    })),
    apoyos: e.apoyos.map((a) => ({
      nodo: idx(a.nodo, e.nodos.length, 'Nudo'),
      ux: a.tipo !== 'rodilloX',
      uy: a.tipo !== 'rodilloY',
      rz: a.tipo === 'empotrado',
    })),
    cargasNodales: e.cargasN.map((c) => ({ ...c, nodo: idx(c.nodo, e.nodos.length, 'Nudo') })),
    cargasElementos: [
      ...e.cargasE.map((c) => ({
        tipo: 'distribuida' as const,
        elem: idx(c.elem, e.elementos.length, 'Elemento'),
        dir: c.dir,
        w1: c.w1,
        w2: c.w2,
      })),
      ...e.puntuales.map((c) => ({
        tipo: 'puntual' as const,
        elem: idx(c.elem, e.elementos.length, 'Elemento'),
        dir: c.dir,
        P: c.P,
        a: c.a,
      })),
    ],
  };
}

function calcular(e: E) {
  const m = aModelo(e);
  const r = analizarPortico(m);
  const t = new Traza();
  t.seccion('Método de rigidez', 'Kassimali, Matrix Analysis of Structures, caps. 3–6');
  t.paso({
    descripcion: 'Ecuación del sistema',
    formula: '\\mathbf{K}_{ff}\\,\\mathbf{d}_f = \\mathbf{P}_f - \\mathbf{K}_{fr}\\,\\mathbf{d}_r',
  });
  t.valor('Grados de libertad libres', r.libres.length);
  t.valor('Grados de libertad restringidos', r.restringidos.length);
  r.elementos.forEach((el, k) => {
    t.paso({
      descripcion: `Elemento ${k + 1}: L = ${n(el.L, 0)} mm, cosθ = ${n(el.c, 4)}, senθ = ${n(el.s, 4)}`,
      formula:
        '\\mathbf{k}_g = \\mathbf{T}^T\\mathbf{k}_l\\mathbf{T},\\quad \\mathbf{f} = \\mathbf{k}_l\\mathbf{u}_l - \\mathbf{f}_{eq}',
    });
  });
  const sum = r.reacciones.reduce((s, x) => [s[0] + x.R[0], s[1] + x.R[1]], [0, 0]);
  const cargas = [0, 0];
  for (let g = 0; g < r.F.length; g += 3) {
    cargas[0] += r.F[g];
    cargas[1] += r.F[g + 1];
  }
  const escala = Math.max(1, Math.abs(cargas[0]), Math.abs(cargas[1]));
  t.seccion('Equilibrio global');
  t.verificar('ΣRx + ΣFx = 0', Math.abs(sum[0] + cargas[0]) / escala, '<=', 1e-6, '(relativo)');
  t.verificar('ΣRy + ΣFy = 0', Math.abs(sum[1] + cargas[1]) / escala, '<=', 1e-6, '(relativo)');
  if (r.girosAuto.length)
    t.nota(`Giros fijados en nudos articulados: ${r.girosAuto.map((x) => x + 1).join(', ')}.`);
  return t.resultado({ r, m });
}

function Dibujo({
  e,
  r,
  diag,
  escalaDef,
}: {
  e: E;
  r: ResultadoPortico | null;
  diag: 'M' | 'V' | 'N' | 'def';
  escalaDef: number;
}) {
  const xs = e.nodos.map((p) => p.x);
  const ys = e.nodos.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0, 1);
  const W = 600;
  const H = 420;
  const pad = 60;
  const esc = Math.min(
    (W - 2 * pad) / Math.max(x1 - x0, span * 0.3),
    (H - 2 * pad) / Math.max(y1 - y0, span * 0.3),
  );
  const cx = (W - (x1 - x0) * esc) / 2;
  const cy = (H + (y1 - y0) * esc) / 2;
  const X = (x: number) => cx + (x - x0) * esc;
  const Y = (y: number) => cy - (y - y0) * esc;
  let curvas: string[] = [];
  if (r) {
    const vals = r.elementos.flatMap((el) =>
      el.diagrama.map((p) =>
        Math.abs(diag === 'M' ? p.M : diag === 'V' ? p.V : diag === 'N' ? p.N : Math.hypot(p.u, p.v)),
      ),
    );
    const vmax = Math.max(1e-9, ...vals);
    const k = diag === 'def' ? (0.12 * span * escalaDef) / vmax : (0.15 * span) / vmax;
    curvas = r.elementos.map((el, q) => {
      const ni = e.nodos[e.elementos[q].i - 1];
      const cuerpo = el.diagrama
        .map((p) => {
          const bx = ni.x + el.c * p.x;
          const by = ni.y + el.s * p.x;
          let ox: number, oy: number;
          if (diag === 'def') {
            ox = (p.u * el.c - p.v * el.s) * k;
            oy = (p.u * el.s + p.v * el.c) * k;
          } else {
            // M positivo dibujado del lado traccionado (−y local)
            const val = diag === 'M' ? -p.M : diag === 'V' ? p.V : p.N;
            ox = -el.s * val * k;
            oy = el.c * val * k;
          }
          return `L${X(bx + ox).toFixed(1)},${Y(by + oy).toFixed(1)}`;
        })
        .join('');
      const nj = e.nodos[e.elementos[q].j - 1];
      const ini = `M${X(ni.x).toFixed(1)},${Y(ni.y).toFixed(1)}`;
      return diag === 'def' ? ini + cuerpo : `${ini}${cuerpo}L${X(nj.x).toFixed(1)},${Y(nj.y).toFixed(1)}Z`;
    });
  }
  const color = { M: '#d1495b', V: '#2e9e6a', N: '#7b4fb8', def: '#2a6fdb' }[diag];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="esquema" role="img" aria-label="Modelo del pórtico">
      {e.elementos.map((el, k) => {
        const a = e.nodos[el.i - 1];
        const b = e.nodos[el.j - 1];
        if (!a || !b) return null;
        return (
          <g key={k}>
            <line
              x1={X(a.x)}
              y1={Y(a.y)}
              x2={X(b.x)}
              y2={Y(b.y)}
              className="svg-linea"
              strokeWidth={el.tipo === 'armadura' ? 2 : 3.5}
            />
            <text
              x={(X(a.x) + X(b.x)) / 2 + 6}
              y={(Y(a.y) + Y(b.y)) / 2 - 6}
              className="svg-texto"
              fontSize={11}
            >
              E{k + 1}
            </text>
          </g>
        );
      })}
      {curvas.map((d, k) => (
        <path
          key={k}
          d={d}
          fill={diag === 'def' ? 'none' : color}
          fillOpacity={0.15}
          stroke={color}
          strokeWidth={2}
        />
      ))}
      {e.nodos.map((p, k) => (
        <g key={k}>
          <circle cx={X(p.x)} cy={Y(p.y)} r={4} className="svg-barra" />
          <text x={X(p.x) + 6} y={Y(p.y) + 14} className="svg-texto" fontSize={11}>
            {k + 1}
          </text>
        </g>
      ))}
      {e.apoyos.map((a, k) => {
        const p = e.nodos[a.nodo - 1];
        if (!p) return null;
        return a.tipo === 'empotrado' ? (
          <rect key={k} x={X(p.x) - 12} y={Y(p.y)} width={24} height={8} className="svg-concreto" />
        ) : (
          <path key={k} d={`M${X(p.x)},${Y(p.y)}l-9,15h18z`} className="svg-concreto" />
        );
      })}
    </svg>
  );
}

export default function Portico({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcular(e), [e]);
  const [diag, setDiag] = useState<'M' | 'V' | 'N' | 'def'>('M');
  const f = useFormato();
  const { unidad } = usePreferencias();
  const res = r?.valores.r ?? null;
  const dirs = [
    { valor: 'globalY', texto: 'Global Y' },
    { valor: 'globalX', texto: 'Global X' },
    { valor: 'localY', texto: 'Perpendicular' },
  ];
  return (
    <ModuloLayout
      entradas={
        <>
          <p className="ayuda">
            Convención: X a la derecha, Y hacia arriba, giros antihorarios positivos. Las cargas hacia abajo
            son negativas.
          </p>
          <TablaEditable<FNodo>
            titulo="Nudos"
            columnas={[
              { clave: 'x', titulo: 'X', dim: 'longitud' },
              { clave: 'y', titulo: 'Y', dim: 'longitud' },
            ]}
            filas={e.nodos}
            onCambio={(nodos) => set({ ...e, nodos })}
            nuevaFila={(fs) => ({ x: (fs.at(-1)?.x ?? 0) + 3000, y: fs.at(-1)?.y ?? 0 })}
            minFilas={2}
          />
          <TablaEditable<FElem>
            titulo="Elementos"
            columnas={[
              { clave: 'i', titulo: 'Nudo i' },
              { clave: 'j', titulo: 'Nudo j' },
              { clave: 'E', titulo: 'E', dim: 'esfuerzo' },
              { clave: 'A', titulo: 'A', dim: 'area' },
              { clave: 'I', titulo: 'I', dim: 'inercia' },
              {
                clave: 'tipo',
                titulo: 'Tipo',
                tipo: [
                  { valor: 'portico', texto: 'Pórtico' },
                  { valor: 'armadura', texto: 'Armadura' },
                  { valor: 'articI', texto: 'Rótula en i' },
                  { valor: 'articJ', texto: 'Rótula en j' },
                  { valor: 'articIJ', texto: 'Rótulas i y j' },
                ],
              },
            ]}
            filas={e.elementos}
            onCambio={(elementos) => set({ ...e, elementos })}
            nuevaFila={(fs) => ({ ...(fs.at(-1) ?? defecto.elementos[0]) })}
            minFilas={1}
          />
          <TablaEditable<FApoyo>
            titulo="Apoyos"
            columnas={[
              { clave: 'nodo', titulo: 'Nudo' },
              {
                clave: 'tipo',
                titulo: 'Tipo',
                tipo: [
                  { valor: 'empotrado', texto: 'Empotrado' },
                  { valor: 'articulado', texto: 'Articulado' },
                  { valor: 'rodilloX', texto: 'Rodillo (libre en X)' },
                  { valor: 'rodilloY', texto: 'Rodillo (libre en Y)' },
                ],
              },
            ]}
            filas={e.apoyos}
            onCambio={(apoyos) => set({ ...e, apoyos })}
            nuevaFila={() => ({ nodo: 1, tipo: 'articulado' })}
          />
          <TablaEditable<FCargaN>
            titulo="Cargas en nudos"
            columnas={[
              { clave: 'nodo', titulo: 'Nudo' },
              { clave: 'fx', titulo: 'Fx', dim: 'fuerza' },
              { clave: 'fy', titulo: 'Fy', dim: 'fuerza' },
              { clave: 'm', titulo: 'M', dim: 'momento' },
            ]}
            filas={e.cargasN}
            onCambio={(cargasN) => set({ ...e, cargasN })}
            nuevaFila={() => ({ nodo: 1, fx: 0, fy: -10000, m: 0 })}
          />
          <TablaEditable<FCargaE>
            titulo="Cargas distribuidas (trapezoidales, toda la longitud)"
            columnas={[
              { clave: 'elem', titulo: 'Elem.' },
              { clave: 'dir', titulo: 'Dirección', tipo: dirs },
              { clave: 'w1', titulo: 'w en i', dim: 'fuerzaPorLongitud' },
              { clave: 'w2', titulo: 'w en j', dim: 'fuerzaPorLongitud' },
            ]}
            filas={e.cargasE}
            onCambio={(cargasE) => set({ ...e, cargasE })}
            nuevaFila={() => ({ elem: 1, dir: 'globalY', w1: -10, w2: -10 })}
          />
          <TablaEditable<FPuntual>
            titulo="Cargas puntuales en elementos"
            columnas={[
              { clave: 'elem', titulo: 'Elem.' },
              { clave: 'dir', titulo: 'Dirección', tipo: dirs },
              { clave: 'P', titulo: 'P', dim: 'fuerza' },
              { clave: 'a', titulo: 'Distancia desde i', dim: 'longitud' },
            ]}
            filas={e.puntuales}
            onCambio={(puntuales) => set({ ...e, puntuales })}
            nuevaFila={() => ({ elem: 1, dir: 'globalY', P: -10000, a: 1000 })}
          />
        </>
      }
      grafico={
        <>
          <CampoSeleccion
            etiqueta="Diagrama"
            valor={diag}
            onCambio={setDiag}
            opciones={[
              { valor: 'M', texto: 'Momento flector (lado traccionado)' },
              { valor: 'V', texto: 'Cortante' },
              { valor: 'N', texto: 'Fuerza axial' },
              { valor: 'def', texto: 'Deformada (amplificada)' },
            ]}
          />
          <Dibujo e={e} r={res} diag={diag} escalaDef={1} />
        </>
      }
      resultado={r}
      errores={errores}
      datosEntrada={[
        [
          'Nudos',
          e.nodos.map((p, k) => `${k + 1}: (${f(p.x, 'longitud')}, ${f(p.y, 'longitud')})`).join('; '),
        ],
        [
          'Elementos',
          e.elementos
            .map(
              (x, k) =>
                `E${k + 1}: ${x.i}→${x.j}, ${x.tipo}, E = ${f(x.E, 'esfuerzo')}, A = ${f(x.A, 'area')}, I = ${f(x.I, 'inercia')}`,
            )
            .join('; '),
        ],
        ['Apoyos', e.apoyos.map((a) => `${a.nodo}: ${a.tipo}`).join('; ')],
        [
          'Cargas en nudos',
          e.cargasN
            .map((c) => `${c.nodo}: Fx ${f(c.fx, 'fuerza')}, Fy ${f(c.fy, 'fuerza')}, M ${f(c.m, 'momento')}`)
            .join('; ') || '—',
        ],
        [
          'Cargas distribuidas',
          e.cargasE
            .map(
              (c) => `E${c.elem}: ${c.dir} ${f(c.w1, 'fuerzaPorLongitud')} → ${f(c.w2, 'fuerzaPorLongitud')}`,
            )
            .join('; ') || '—',
        ],
        [
          'Cargas puntuales',
          e.puntuales
            .map((c) => `E${c.elem}: ${c.dir} ${f(c.P, 'fuerza')} a ${f(c.a, 'longitud')}`)
            .join('; ') || '—',
        ],
      ]}
      resumen={
        res ? (
          <section>
            <h3>Reacciones</h3>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nudo</th>
                  <th className="n">Rx ({unidad('fuerza')})</th>
                  <th className="n">Ry ({unidad('fuerza')})</th>
                  <th className="n">M ({unidad('momento')})</th>
                </tr>
              </thead>
              <tbody>
                {res.reacciones.map((x) => (
                  <tr key={x.nodo}>
                    <td>{x.nodo + 1}</td>
                    <td className="n">{formatear(deInterna(x.R[0], 'fuerza', unidad('fuerza')))}</td>
                    <td className="n">{formatear(deInterna(x.R[1], 'fuerza', unidad('fuerza')))}</td>
                    <td className="n">{formatear(deInterna(x.R[2], 'momento', unidad('momento')))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>Desplazamientos</h3>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nudo</th>
                  <th className="n">ux ({unidad('longitudSeccion')})</th>
                  <th className="n">uy ({unidad('longitudSeccion')})</th>
                  <th className="n">θ (rad)</th>
                </tr>
              </thead>
              <tbody>
                {res.desplazamientos.map((d, k) => (
                  <tr key={k}>
                    <td>{k + 1}</td>
                    <td className="n">
                      {formatear(deInterna(d[0], 'longitudSeccion', unidad('longitudSeccion')))}
                    </td>
                    <td className="n">
                      {formatear(deInterna(d[1], 'longitudSeccion', unidad('longitudSeccion')))}
                    </td>
                    <td className="n">{formatear(d[2])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>Fuerzas internas en los extremos (ejes locales)</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Elem.</th>
                    <th className="n">N i / j</th>
                    <th className="n">V i / j</th>
                    <th className="n">M i / j</th>
                    <th className="n">M máx / mín</th>
                  </tr>
                </thead>
                <tbody>
                  {res.elementos.map((el, k) => {
                    const d0 = el.diagrama[0];
                    const d1 = el.diagrama[el.diagrama.length - 1];
                    const Ms = el.diagrama.map((p) => p.M);
                    return (
                      <tr key={k}>
                        <td>E{k + 1}</td>
                        <td className="n">
                          {f(d0.N, 'fuerza')} / {f(d1.N, 'fuerza')}
                        </td>
                        <td className="n">
                          {f(d0.V, 'fuerza')} / {f(d1.V, 'fuerza')}
                        </td>
                        <td className="n">
                          {f(d0.M, 'momento')} / {f(d1.M, 'momento')}
                        </td>
                        <td className="n">
                          {f(Math.max(...Ms), 'momento')} / {f(Math.min(...Ms), 'momento')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              N positiva a tracción. M positivo tracciona la cara inferior (lado −y local).
            </p>
          </section>
        ) : null
      }
    />
  );
}
