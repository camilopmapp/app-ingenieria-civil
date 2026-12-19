import {
  calcularSeccion,
  type Signo,
  type ValoresSeccion,
} from '../../../engine/analisis/secciones/poligono';
import { CampoSeleccion, Grupo } from '../../componentes/Campos';
import { ModuloLayout, useCalculo, useFormato } from '../../componentes/Modulo';
import { TablaEditable } from '../../componentes/TablaEditable';
import type { PropsModulo } from '../../tipos';

interface FilaVertice {
  contorno: number;
  x: number;
  y: number;
}
interface FilaContorno {
  tipo: Signo;
}
interface FilaCirculo {
  tipo: Signo;
  xc: number;
  yc: number;
  r: number;
}

export interface EntradaSeccionUI {
  contornos: FilaContorno[];
  vertices: FilaVertice[];
  circulos: FilaCirculo[];
}

const poli = (c: number, pts: [number, number][]): FilaVertice[] =>
  pts.map(([x, y]) => ({ contorno: c, x, y }));

const FIGURAS: Record<string, { texto: string; e: EntradaSeccionUI }> = {
  T: {
    texto: 'Sección T (600 × 100 + 300 × 400)',
    e: {
      contornos: [{ tipo: 'solido' }],
      vertices: poli(1, [
        [150, 0],
        [450, 0],
        [450, 400],
        [600, 400],
        [600, 500],
        [0, 500],
        [0, 400],
        [150, 400],
      ]),
      circulos: [],
    },
  },
  I: {
    texto: 'Perfil I (200 × 400, alas 15, alma 10)',
    e: {
      contornos: [{ tipo: 'solido' }],
      vertices: poli(1, [
        [0, 0],
        [200, 0],
        [200, 15],
        [105, 15],
        [105, 385],
        [200, 385],
        [200, 400],
        [0, 400],
        [0, 385],
        [95, 385],
        [95, 15],
        [0, 15],
      ]),
      circulos: [],
    },
  },
  L: {
    texto: 'Ángulo L (150 × 100 × 12)',
    e: {
      contornos: [{ tipo: 'solido' }],
      vertices: poli(1, [
        [0, 0],
        [100, 0],
        [100, 12],
        [12, 12],
        [12, 150],
        [0, 150],
      ]),
      circulos: [],
    },
  },
  cajon: {
    texto: 'Cajón (300 × 500, paredes 20)',
    e: {
      contornos: [{ tipo: 'solido' }, { tipo: 'hueco' }],
      vertices: [
        ...poli(1, [
          [0, 0],
          [300, 0],
          [300, 500],
          [0, 500],
        ]),
        ...poli(2, [
          [20, 20],
          [280, 20],
          [280, 480],
          [20, 480],
        ]),
      ],
      circulos: [],
    },
  },
  tubo: {
    texto: 'Tubo circular (D 300, e 20)',
    e: {
      contornos: [],
      vertices: [],
      circulos: [
        { tipo: 'solido', xc: 0, yc: 0, r: 150 },
        { tipo: 'hueco', xc: 0, yc: 0, r: 130 },
      ],
    },
  },
  trapecio: {
    texto: 'Trapecio con hueco circular',
    e: {
      contornos: [{ tipo: 'solido' }],
      vertices: poli(1, [
        [0, 0],
        [800, 0],
        [600, 500],
        [200, 500],
      ]),
      circulos: [{ tipo: 'hueco', xc: 400, yc: 200, r: 100 }],
    },
  },
};

export const defecto: EntradaSeccionUI = FIGURAS.T.e;

const TIPOS = [
  { valor: 'solido', texto: 'Sólido' },
  { valor: 'hueco', texto: 'Hueco' },
];

function aEntrada(e: EntradaSeccionUI) {
  return {
    contornos: e.contornos.map((c, k) => ({
      tipo: c.tipo,
      vertices: e.vertices
        .filter((v) => Math.round(v.contorno) === k + 1)
        .map((v) => [v.x, v.y] as [number, number]),
    })),
    circulos: e.circulos,
  };
}

export function DibujoSeccion({ v }: { v: ValoresSeccion }) {
  const W = 420;
  const H = 360;
  const m = 30;
  const dx = v.xmax - v.xmin || 1;
  const dy = v.ymax - v.ymin || 1;
  const s = Math.min((W - 2 * m) / dx, (H - 2 * m) / dy);
  const ox = (W - s * dx) / 2;
  const oy = (H - s * dy) / 2;
  const X = (x: number) => ox + (x - v.xmin) * s;
  const Y = (y: number) => H - oy - (y - v.ymin) * s;
  const d = v.piezas
    .map((p) => 'M' + p.v.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join('L') + 'Z')
    .join('');
  const largo = Math.max(dx, dy) * 0.6;
  const eje = (ang: number) => {
    const c = Math.cos(ang) * largo;
    const sn = Math.sin(ang) * largo;
    return { x1: X(v.xc - c), y1: Y(v.yc - sn), x2: X(v.xc + c), y2: Y(v.yc + sn) };
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="esquema" role="img" aria-label="Sección transversal">
      <path d={d} className="svg-concreto" fillRule="nonzero" />
      <line x1={X(v.xmin) - 10} x2={X(v.xmax) + 10} y1={Y(v.yp)} y2={Y(v.yp)} className="mohr-aux" />
      <line {...eje(v.theta)} className="mohr-diam" />
      <line {...eje(v.theta + Math.PI / 2)} className="mohr-diam2" />
      <circle cx={X(v.xc)} cy={Y(v.yc)} r={4} className="svg-barra" />
      <text x={X(v.xc) + 6} y={Y(v.yc) - 6} className="svg-texto">
        C
      </text>
    </svg>
  );
}

export default function SeccionPoligonal({ entradas: e, setEntradas: set }: PropsModulo<EntradaSeccionUI>) {
  const { r, errores } = useCalculo(() => calcularSeccion(aEntrada(e)), [e]);
  const f = useFormato();
  const v = r?.valores;
  const fila = (nombre: string, valor: string) => (
    <tr key={nombre}>
      <td>{nombre}</td>
      <td className="n">{valor}</td>
    </tr>
  );
  return (
    <ModuloLayout
      entradas={
        <>
          <Grupo titulo="Figura">
            <CampoSeleccion
              etiqueta="Cargar una figura de ejemplo (reemplaza las tablas)"
              valor=""
              onCambio={(k) => k && set(structuredClone(FIGURAS[k].e))}
              opciones={[
                { valor: '', texto: 'Seleccione…' },
                ...Object.entries(FIGURAS).map(([k, x]) => ({ valor: k, texto: x.texto })),
              ]}
            />
          </Grupo>
          <TablaEditable<FilaContorno>
            titulo="Contornos poligonales"
            columnas={[{ clave: 'tipo', titulo: 'Tipo', tipo: TIPOS }]}
            filas={e.contornos}
            onCambio={(contornos) => set({ ...e, contornos })}
            nuevaFila={() => ({ tipo: 'solido' })}
          />
          <TablaEditable<FilaVertice>
            titulo="Vértices (en orden alrededor de cada contorno, en cualquier sentido)"
            columnas={[
              { clave: 'contorno', titulo: 'Contorno' },
              { clave: 'x', titulo: 'x', dim: 'longitudSeccion' },
              { clave: 'y', titulo: 'y', dim: 'longitudSeccion' },
            ]}
            filas={e.vertices}
            onCambio={(vertices) => set({ ...e, vertices })}
            nuevaFila={(fs) => ({ contorno: fs.at(-1)?.contorno ?? 1, x: 0, y: 0 })}
          />
          <TablaEditable<FilaCirculo>
            titulo="Círculos"
            columnas={[
              { clave: 'tipo', titulo: 'Tipo', tipo: TIPOS },
              { clave: 'xc', titulo: 'xc', dim: 'longitudSeccion' },
              { clave: 'yc', titulo: 'yc', dim: 'longitudSeccion' },
              { clave: 'r', titulo: 'Radio', dim: 'longitudSeccion' },
            ]}
            filas={e.circulos}
            onCambio={(circulos) => set({ ...e, circulos })}
            nuevaFila={() => ({ tipo: 'hueco', xc: 0, yc: 0, r: 50 })}
          />
          <p className="ayuda">
            Los huecos deben quedar dentro de los sólidos y las figuras sólidas no deben superponerse. J = Ix
            + Iy es el momento polar, no la constante de torsión de Saint-Venant.
          </p>
        </>
      }
      grafico={
        v ? (
          <>
            <DibujoSeccion v={v} />
            <p className="ayuda">
              Rojo: eje principal mayor · Verde: eje principal menor · Discontinua: eje neutro plástico
              horizontal
            </p>
          </>
        ) : null
      }
      resultado={r}
      errores={errores}
      datosEntrada={[
        ...e.contornos.map(
          (c, k) =>
            [
              `Contorno ${k + 1} (${c.tipo})`,
              e.vertices
                .filter((x) => Math.round(x.contorno) === k + 1)
                .map((x) => `(${f(x.x, 'longitudSeccion')}; ${f(x.y, 'longitudSeccion')})`)
                .join(' '),
            ] as [string, string],
        ),
        ...e.circulos.map(
          (c, k) =>
            [
              `Círculo ${k + 1} (${c.tipo})`,
              `centro (${f(c.xc, 'longitudSeccion')}; ${f(c.yc, 'longitudSeccion')}), r = ${f(c.r, 'longitudSeccion')}`,
            ] as [string, string],
        ),
      ]}
      resumen={
        v ? (
          <table className="tabla">
            <tbody>
              {fila('Área A', f(v.A, 'area'))}
              {fila('Centroide (x̄; ȳ)', `(${f(v.xc, 'longitudSeccion')}; ${f(v.yc, 'longitudSeccion')})`)}
              {fila('Ix centroidal', f(v.Ix, 'inercia'))}
              {fila('Iy centroidal', f(v.Iy, 'inercia'))}
              {fila('Ixy centroidal', f(v.Ixy, 'inercia'))}
              {fila('I₁ / I₂ principales', `${f(v.I1, 'inercia')} / ${f(v.I2, 'inercia')}`)}
              {fila('Ángulo del eje mayor', `${((v.theta * 180) / Math.PI).toFixed(2)}°`)}
              {fila('rx / ry', `${f(v.rx, 'longitudSeccion')} / ${f(v.ry, 'longitudSeccion')}`)}
              {fila('Sx sup. / inf.', `${f(v.SxSup, 'moduloSeccion')} / ${f(v.SxInf, 'moduloSeccion')}`)}
              {fila('Sy izq. / der.', `${f(v.SyIzq, 'moduloSeccion')} / ${f(v.SyDer, 'moduloSeccion')}`)}
              {fila('Zx / Zy plásticos', `${f(v.Zx, 'moduloSeccion')} / ${f(v.Zy, 'moduloSeccion')}`)}
              {fila('Ix / Iy respecto al origen', `${f(v.IxO, 'inercia')} / ${f(v.IyO, 'inercia')}`)}
            </tbody>
          </table>
        ) : null
      }
    />
  );
}
