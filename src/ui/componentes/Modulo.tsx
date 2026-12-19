import { useContext, useMemo, useState, type ReactNode } from 'react';
import type { CantidadesObra } from '../../engine/cantidades';
import type { Resultado } from '../../engine/traza';
import { deInterna, formatear, type Dimension } from '../../engine/units';
import { ErrorEntrada } from '../../engine/validacion';
import { usePreferencias } from '../contexto';
import { ContextoModulo } from './contextoModulo';
import { Advertencia, TEXTO_ADVERTENCIA } from './Advertencia';
import { VistaCantidades, VistaTraza, VistaVerificaciones } from './Resultados';

/** Ejecuta un cálculo capturando errores de entrada. */
export function useCalculo<T>(
  fn: () => Resultado<T>,
  deps: unknown[],
): { r: Resultado<T> | null; errores: string[] } {
  return useMemo(() => {
    try {
      return { r: fn(), errores: [] };
    } catch (e) {
      if (e instanceof ErrorEntrada) return { r: null, errores: e.errores };
      return { r: null, errores: [e instanceof Error ? e.message : String(e)] };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Formatea un valor interno en la unidad elegida por el usuario. */
export function useFormato() {
  const { unidad } = usePreferencias();
  return (valor: number, dim: Dimension, dec?: number) => {
    const u = unidad(dim);
    return `${formatear(deInterna(valor, dim, u), dec)}${u ? ` ${u}` : ''}`;
  };
}

export type FilaEntrada = [string, string];

export function ModuloLayout({
  entradas,
  grafico,
  resultado,
  errores,
  resumen,
  cantidades,
  datosEntrada,
  extra,
}: {
  entradas: ReactNode;
  grafico?: ReactNode;
  resultado: Resultado<unknown> | null;
  errores: string[];
  resumen?: ReactNode;
  cantidades?: CantidadesObra;
  datosEntrada: FilaEntrada[];
  extra?: ReactNode;
}) {
  const ctx = useContext(ContextoModulo);
  const { proyecto } = usePreferencias();
  const [modo, setModo] = useState<'calculo' | 'memoria'>('calculo');
  const [verTraza, setVerTraza] = useState(false);
  const [aviso, setAviso] = useState('');
  const [titulo, setTitulo] = useState(ctx?.tituloCalculo ?? '');

  const guardar = async () => {
    if (!ctx) return;
    if (!proyecto) {
      setAviso('Primero cree o seleccione un proyecto en "Proyectos".');
      return;
    }
    await ctx.guardar(titulo || ctx.def.titulo);
    setAviso(`Guardado en "${proyecto.nombre}".`);
  };

  if (modo === 'memoria')
    return (
      <Memoria
        titulo={titulo || ctx?.def.titulo || ''}
        modulo={ctx?.def.titulo ?? ''}
        referencias={ctx?.def.referencias ?? []}
        datosEntrada={datosEntrada}
        grafico={grafico}
        resultado={resultado}
        errores={errores}
        resumen={resumen}
        cantidades={cantidades}
        extra={extra}
        volver={() => setModo('calculo')}
      />
    );

  return (
    <div className="modulo">
      <div className="barra-modulo no-imprimir">
        <input
          className="titulo-calculo"
          placeholder="Nombre del cálculo (p. ej. Viga V-101)"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          aria-label="Nombre del cálculo"
        />
        <button type="button" className="boton secundario" onClick={guardar}>
          Guardar en proyecto
        </button>
        <button type="button" className="boton" onClick={() => setModo('memoria')} disabled={!resultado}>
          Memoria de cálculo
        </button>
        {aviso ? <span className="aviso">{aviso}</span> : null}
      </div>
      <div className="zonas">
        <section className="zona zona-entradas" aria-label="Datos de entrada">
          <h2>Datos de entrada</h2>
          {entradas}
        </section>
        {grafico ? (
          <section className="zona zona-grafico" aria-label="Gráfico">
            {grafico}
          </section>
        ) : null}
        <section className="zona zona-resultados" aria-label="Resultados">
          <h2>Resultados</h2>
          {errores.length ? (
            <div className="errores" role="alert">
              <strong>Revise los datos de entrada:</strong>
              <ul>
                {errores.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {resultado ? (
            <>
              {resultado.advertencias.length ? (
                <div className="avisos">
                  {resultado.advertencias.map((a, i) => (
                    <p key={i}>⚠ {a}</p>
                  ))}
                </div>
              ) : null}
              {resumen}
              <VistaVerificaciones verificaciones={resultado.verificaciones} />
              {cantidades ? <VistaCantidades c={cantidades} /> : null}
              {extra}
              <button type="button" className="boton secundario" onClick={() => setVerTraza(!verTraza)}>
                {verTraza ? 'Ocultar' : 'Ver'} traza de cálculo ({resultado.pasos.length} pasos)
              </button>
              {verTraza ? <VistaTraza pasos={resultado.pasos} /> : null}
            </>
          ) : null}
          <Advertencia compacta />
        </section>
      </div>
    </div>
  );
}

function Memoria({
  titulo,
  modulo,
  referencias,
  datosEntrada,
  grafico,
  resultado,
  errores,
  resumen,
  cantidades,
  extra,
  volver,
}: {
  titulo: string;
  modulo: string;
  referencias: string[];
  datosEntrada: FilaEntrada[];
  grafico?: ReactNode;
  resultado: Resultado<unknown> | null;
  errores: string[];
  resumen?: ReactNode;
  cantidades?: CantidadesObra;
  extra?: ReactNode;
  volver: () => void;
}) {
  const { proyecto } = usePreferencias();
  const fecha = proyecto?.fecha ?? new Date().toISOString().slice(0, 10);
  return (
    <div className="memoria">
      <div className="barra-modulo no-imprimir">
        <button type="button" className="boton secundario" onClick={volver}>
          ← Volver al cálculo
        </button>
        <button type="button" className="boton" onClick={() => window.print()}>
          Imprimir / guardar PDF
        </button>
        {!proyecto ? (
          <span className="aviso">
            Seleccione un proyecto para completar el encabezado (ingeniero, matrícula).
          </span>
        ) : null}
      </div>
      <header className="memoria-encabezado">
        <table>
          <tbody>
            <tr>
              <th>Proyecto</th>
              <td>{proyecto?.nombre ?? '—'}</td>
              <th>Fecha</th>
              <td>{fecha}</td>
            </tr>
            <tr>
              <th>Ingeniero</th>
              <td>{proyecto?.ingeniero || '—'}</td>
              <th>Matrícula</th>
              <td>{proyecto?.matricula || '—'}</td>
            </tr>
            <tr>
              <th>Cálculo</th>
              <td>{titulo}</td>
              <th>Módulo</th>
              <td>{modulo}</td>
            </tr>
          </tbody>
        </table>
      </header>
      <h1 className="memoria-titulo">Memoria de cálculo — {titulo}</h1>
      <section>
        <h2>1. Datos de entrada</h2>
        <table className="tabla">
          <tbody>
            {datosEntrada.map(([e, v], i) => (
              <tr key={i}>
                <th>{e}</th>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {grafico ? (
        <section className="memoria-grafico">
          <h2>2. Gráficos</h2>
          {grafico}
        </section>
      ) : null}
      <section>
        <h2>3. Resultados</h2>
        {errores.length ? <p className="error">Datos de entrada inválidos: {errores.join(' ')}</p> : null}
        {resumen}
        {extra}
      </section>
      {resultado ? (
        <>
          <section>
            <h2>4. Verificaciones</h2>
            <VistaVerificaciones verificaciones={resultado.verificaciones} />
            {resultado.advertencias.map((a, i) => (
              <p key={i}>⚠ {a}</p>
            ))}
          </section>
          {cantidades ? (
            <section>
              <h2>5. Cantidades de obra</h2>
              <VistaCantidades c={cantidades} />
            </section>
          ) : null}
          <section>
            <h2>{cantidades ? '6' : '5'}. Traza de cálculo</h2>
            <VistaTraza pasos={resultado.pasos} />
          </section>
        </>
      ) : null}
      <section>
        <h2>Referencias</h2>
        <ul>
          {referencias.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>
      <footer className="memoria-pie">
        <p>
          <strong>Advertencia legal.</strong> {TEXTO_ADVERTENCIA}
        </p>
        <p className="firma">
          ______________________________
          <br />
          {proyecto?.ingeniero || 'Ingeniero responsable'} · Matrícula {proyecto?.matricula || '__________'}
        </p>
      </footer>
    </div>
  );
}

export { Advertencia };
