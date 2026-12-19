import { barra } from '../../../engine/norma/nsr10/barras';
import {
  calcularZapata,
  zapataPorDefecto,
  type CasoAdicional,
  type EntradaZapata,
  type PresionContacto,
} from '../../../engine/concreto/zapatas/zapata';
import { deInterna, formatear } from '../../../engine/units';
import { CampoCasilla, CampoNumero, Grupo, campo } from '../../componentes/Campos';
import { SelectorBarra } from '../../componentes/Comunes';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import { usePreferencias } from '../../contexto';
import type { PropsModulo } from '../../tipos';

type E = EntradaZapata;
export const defecto: E = zapataPorDefecto;

/** Color de presión: azul (0) → rojo (máx). */
function color(f: number): string {
  const h = 220 - 220 * Math.min(1, Math.max(0, f));
  return `hsl(${h} 70% 55%)`;
}

function Planta({ e, p, d, titulo }: { e: E; p: PresionContacto; d: number; titulo: string }) {
  const W = 320;
  const esc = (W - 40) / Math.max(e.B, e.L);
  const w = e.B * esc;
  const hh = e.L * esc;
  const x0 = (W - w) / 2;
  const y0 = 28;
  const n = 24;
  const celdas: React.ReactNode[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = -e.B / 2 + ((i + 0.5) * e.B) / n;
      const y = -e.L / 2 + ((j + 0.5) * e.L) / n;
      const q = p.q0 + p.gx * x + p.gy * y;
      celdas.push(
        <rect
          key={`${i}-${j}`}
          x={x0 + (i * w) / n}
          y={y0 + hh - ((j + 1) * hh) / n}
          width={w / n + 0.5}
          height={hh / n + 0.5}
          fill={q > 0 ? color(q / p.qmax) : '#ffffff'}
          opacity={0.75}
        />,
      );
    }
  const cxp = W / 2;
  const cyp = y0 + hh / 2;
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${hh + 70}`} role="img" aria-label="Planta de la zapata con presiones">
        <text x={W / 2} y={16} textAnchor="middle" className="svg-texto">
          {titulo}
        </text>
        {celdas}
        <rect x={x0} y={y0} width={w} height={hh} fill="none" stroke="currentColor" strokeWidth={1.5} />
        <rect
          x={cxp - (e.cx * esc) / 2}
          y={cyp - (e.cy * esc) / 2}
          width={e.cx * esc}
          height={e.cy * esc}
          className="svg-concreto"
        />
        <rect
          x={cxp - ((e.cx + d) * esc) / 2}
          y={cyp - ((e.cy + d) * esc) / 2}
          width={(e.cx + d) * esc}
          height={(e.cy + d) * esc}
          fill="none"
          stroke="#d1495b"
          strokeDasharray="4 3"
        />
        <text x={W / 2} y={y0 + hh + 18} textAnchor="middle" className="svg-texto">
          B = {formatear(e.B / 1000, 2)} m (x) · L = {formatear(e.L / 1000, 2)} m (y)
        </text>
        <text x={W / 2} y={y0 + hh + 36} textAnchor="middle" className="svg-texto">
          qmáx = {formatear(p.qmax * 1000, 1)} kPa · qmín = {formatear(p.qmin * 1000, 1)} kPa
        </text>
      </svg>
    </figure>
  );
}

function Corte({ e, nx }: { e: E; nx: number }) {
  const W = 320;
  const esc = (W - 40) / e.B;
  const w = e.B * esc;
  const h = e.h * esc;
  const x0 = 20;
  const y0 = 70;
  const colH = 50;
  const yb = y0 + h - (e.recubrimiento + barra(e.barraX).db / 2) * esc;
  const util = e.B - 2 * e.recubrimiento;
  return (
    <figure className="seccion-fig">
      <svg viewBox={`0 0 ${W} ${h + y0 + 30}`} role="img" aria-label="Corte de la zapata">
        <text x={W / 2} y={16} textAnchor="middle" className="svg-texto">
          Corte en x
        </text>
        <rect
          x={W / 2 - (e.cx * esc) / 2}
          y={y0 - colH}
          width={e.cx * esc}
          height={colH}
          className="svg-concreto"
        />
        <rect x={x0} y={y0} width={w} height={h} className="svg-concreto" />
        <line
          x1={x0 + e.recubrimiento * esc}
          x2={x0 + w - e.recubrimiento * esc}
          y1={yb}
          y2={yb}
          stroke="#d1495b"
          strokeWidth={2}
        />
        {Array.from({ length: Math.min(nx, 40) }, (_, k) => (
          <circle
            key={k}
            cx={x0 + (e.recubrimiento + (util * k) / Math.max(1, Math.min(nx, 40) - 1)) * esc}
            cy={yb - barra(e.barraY).db * esc}
            r={Math.max(1.5, (barra(e.barraY).db / 2) * esc)}
            className="svg-barra"
          />
        ))}
        <text x={W / 2} y={y0 + h + 20} textAnchor="middle" className="svg-texto">
          h = {formatear(e.h, 0)} mm
        </text>
      </svg>
    </figure>
  );
}

interface FilaCaso {
  nombre: string;
  tipo: 'servicio' | 'mayorada';
  P: number;
  Mx: number;
  My: number;
}

export default function Zapatas({ entradas: e, setEntradas: set }: PropsModulo<E>) {
  const { r, errores } = useCalculo(() => calcularZapata(e), [e]);
  const f = useFormato();
  const { unidad } = usePreferencias();
  const uM = unidad('momento');
  const uV = unidad('fuerza');
  const ym = (m: number) => deInterna(m, 'momento', uM);
  const yv = (v: number) => deInterna(v, 'fuerza', uV);

  const carga = (k: 'D' | 'Lv', titulo: string) => (
    <Grupo titulo={titulo}>
      <CampoNumero
        etiqueta="P (compresión +)"
        dim="fuerza"
        valor={e[k].P}
        onCambio={(v) => set({ ...e, [k]: { ...e[k], P: v } })}
      />
      <CampoNumero
        etiqueta="Mx (alrededor de x)"
        dim="momento"
        valor={e[k].Mx}
        onCambio={(v) => set({ ...e, [k]: { ...e[k], Mx: v } })}
      />
      <CampoNumero
        etiqueta="My (alrededor de y)"
        dim="momento"
        valor={e[k].My}
        onCambio={(v) => set({ ...e, [k]: { ...e[k], My: v } })}
      />
    </Grupo>
  );

  const critico = r ? [...r.valores.servicio].sort((a, b) => b.presion.qmax - a.presion.qmax)[0] : null;
  const criticoU = r ? [...r.valores.mayoradas].sort((a, b) => b.presion.qmax - a.presion.qmax)[0] : null;
  const grafico =
    r && critico && criticoU ? (
      <div className="graficos-fila dos">
        <Planta
          e={e}
          p={critico.presion}
          d={r.valores.punzonamiento.d}
          titulo={`Servicio: ${critico.nombre}`}
        />
        <Planta
          e={e}
          p={criticoU.presion}
          d={r.valores.punzonamiento.d}
          titulo={`Mayorada: ${criticoU.nombre}`}
        />
        <Corte e={e} nx={r.valores.y.nBarras} />
      </div>
    ) : null;

  const dirFila = (nombre: string, d: NonNullable<typeof r>['valores']['x'], num: number) => (
    <tr>
      <td>{nombre}</td>
      <td className="n">{formatear(ym(d.Mu))}</td>
      <td className={`n ${d.Vu > d.phiVc ? 'no-cumple' : ''}`}>
        {formatear(yv(d.Vu))} / {formatear(yv(d.phiVc))}
      </td>
      <td>
        {d.nBarras} {barra(num).id} c/ {formatear(d.separacion, 0)} mm
        {d.enFranja !== d.nBarras ? ` (${d.enFranja} en la franja central)` : ''}
      </td>
      <td className={d.anclaje === 'insuficiente' ? 'no-cumple' : ''}>
        {d.anclaje === 'recto' ? 'Recto' : d.anclaje === 'gancho' ? 'Gancho 90°' : 'Insuficiente'}
      </td>
    </tr>
  );

  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Materiales">
            <CampoNumero etiqueta="f'c zapata" dim="esfuerzo" valor={e.fc} onCambio={campo(e, set, 'fc')} />
            <CampoNumero
              etiqueta="f'c columna"
              dim="esfuerzo"
              valor={e.fcColumna}
              onCambio={campo(e, set, 'fcColumna')}
            />
            <CampoNumero etiqueta="fy" dim="esfuerzo" valor={e.fy} onCambio={campo(e, set, 'fy')} />
          </Grupo>
          <Grupo titulo="Geometría">
            <CampoNumero
              etiqueta="B (dirección x)"
              dim="longitud"
              valor={e.B}
              onCambio={campo(e, set, 'B')}
            />
            <CampoNumero
              etiqueta="L (dirección y)"
              dim="longitud"
              valor={e.L}
              onCambio={campo(e, set, 'L')}
            />
            <CampoNumero
              etiqueta="Altura h"
              dim="longitudSeccion"
              valor={e.h}
              onCambio={campo(e, set, 'h')}
            />
            <CampoNumero
              etiqueta="Columna cx"
              dim="longitudSeccion"
              valor={e.cx}
              onCambio={campo(e, set, 'cx')}
            />
            <CampoNumero
              etiqueta="Columna cy"
              dim="longitudSeccion"
              valor={e.cy}
              onCambio={campo(e, set, 'cy')}
            />
            <CampoNumero
              etiqueta="Recubrimiento libre"
              dim="longitudSeccion"
              valor={e.recubrimiento}
              onCambio={campo(e, set, 'recubrimiento')}
              ayuda="75 mm contra el suelo (C.7.7.1)"
            />
            <SelectorBarra
              etiqueta="Barras paralelas a x"
              valor={e.barraX}
              onCambio={campo(e, set, 'barraX')}
              min={3}
            />
            <SelectorBarra
              etiqueta="Barras paralelas a y"
              valor={e.barraY}
              onCambio={campo(e, set, 'barraY')}
              min={3}
            />
          </Grupo>
          {carga('D', 'Carga muerta (servicio)')}
          {carga('Lv', 'Carga viva (servicio)')}
          <TablaEditable<FilaCaso>
            titulo="Combinaciones adicionales (sismo, viento…)"
            columnas={[
              { clave: 'nombre', titulo: 'Nombre', tipo: 'texto' },
              {
                clave: 'tipo',
                titulo: 'Tipo',
                tipo: [
                  { valor: 'servicio', texto: 'Servicio' },
                  { valor: 'mayorada', texto: 'Mayorada' },
                ],
              },
              { clave: 'P', titulo: 'P', dim: 'fuerza' },
              { clave: 'Mx', titulo: 'Mx', dim: 'momento' },
              { clave: 'My', titulo: 'My', dim: 'momento' },
            ]}
            filas={e.adicionales as FilaCaso[]}
            onCambio={(fs) => set({ ...e, adicionales: fs as CasoAdicional[] })}
            nuevaFila={() => ({ nombre: '1.2D + 1.0E + 1.0L', tipo: 'mayorada', P: 900e3, Mx: 80e6, My: 0 })}
          />
          <Grupo titulo="Suelo">
            <CampoNumero
              etiqueta="Presión admisible"
              dim="presion"
              valor={e.qadm}
              onCambio={campo(e, set, 'qadm')}
              ayuda="Del estudio de suelos"
            />
            <CampoNumero
              etiqueta="Profundidad de desplante Df"
              dim="longitud"
              valor={e.Df}
              onCambio={campo(e, set, 'Df')}
            />
            <CampoNumero
              etiqueta="Peso unitario del relleno"
              dim="pesoUnitario"
              valor={e.gammaRelleno}
              onCambio={campo(e, set, 'gammaRelleno')}
            />
            <CampoCasilla
              etiqueta="Sumar peso de zapata y relleno a la carga de servicio"
              valor={e.incluirPesoPropio}
              onCambio={campo(e, set, 'incluirPesoPropio')}
            />
          </Grupo>
        </>
      }
      grafico={grafico}
      resultado={r}
      errores={errores}
      cantidades={r?.valores.cantidades}
      datosEntrada={[
        [
          "f'c / fy / f'c columna",
          `${f(e.fc, 'esfuerzo')} / ${f(e.fy, 'esfuerzo')} / ${f(e.fcColumna, 'esfuerzo')}`,
        ],
        ['Zapata B × L × h', `${f(e.B, 'longitud')} × ${f(e.L, 'longitud')} × ${f(e.h, 'longitudSeccion')}`],
        ['Columna cx × cy', `${f(e.cx, 'longitudSeccion')} × ${f(e.cy, 'longitudSeccion')}`],
        ['Carga muerta P, Mx, My', `${f(e.D.P, 'fuerza')}, ${f(e.D.Mx, 'momento')}, ${f(e.D.My, 'momento')}`],
        [
          'Carga viva P, Mx, My',
          `${f(e.Lv.P, 'fuerza')}, ${f(e.Lv.Mx, 'momento')}, ${f(e.Lv.My, 'momento')}`,
        ],
        ...e.adicionales.map(
          (a) =>
            [
              `${a.nombre} (${a.tipo})`,
              `${f(a.P, 'fuerza')}, ${f(a.Mx, 'momento')}, ${f(a.My, 'momento')}`,
            ] as [string, string],
        ),
        ['Presión admisible', f(e.qadm, 'presion')],
        ['Desplante / relleno', `${f(e.Df, 'longitud')} / ${f(e.gammaRelleno, 'pesoUnitario')}`],
      ]}
      resumen={
        r ? (
          <section>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Combinación</th>
                    <th className="n">P ({uV})</th>
                    <th className="n">qmáx / qmín (kPa)</th>
                    <th className="n">Área comprimida</th>
                  </tr>
                </thead>
                <tbody>
                  {[...r.valores.servicio, ...r.valores.mayoradas].map((c, k) => (
                    <tr key={k}>
                      <td>
                        {c.nombre} {k < r.valores.servicio.length ? '(servicio)' : '(mayorada, neta)'}
                      </td>
                      <td className="n">{formatear(yv(c.P))}</td>
                      <td
                        className={`n ${k < r.valores.servicio.length && c.presion.qmax > e.qadm ? 'no-cumple' : ''}`}
                      >
                        {formatear(c.presion.qmax * 1000, 1)} / {formatear(c.presion.qmin * 1000, 1)}
                      </td>
                      <td className="n">{formatear(c.presion.areaComprimida * 100, 0)} %</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Diseño por dirección</h3>
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Barras</th>
                    <th className="n">Mu ({uM})</th>
                    <th className="n">Vu / φVc ({uV})</th>
                    <th>Refuerzo</th>
                    <th>Anclaje</th>
                  </tr>
                </thead>
                <tbody>
                  {dirFila('Paralelas a x', r.valores.x, e.barraX)}
                  {dirFila('Paralelas a y', r.valores.y, e.barraY)}
                </tbody>
              </table>
            </div>
            <p className="ayuda">
              Punzonamiento: vu = {formatear(r.valores.punzonamiento.vu, 3)} MPa ≤ φvc ={' '}
              {formatear(r.valores.punzonamiento.phiVc, 3)} MPa (gobierna {r.valores.punzonamiento.gobierna}).
              Pasadores mínimos: {formatear(r.valores.aplastamiento.AsDowels, 0)} mm².
            </p>
          </section>
        ) : null
      }
    />
  );
}
