import { useEffect, useMemo, useRef, useState } from 'react';
import {
  enlaceMapa,
  exportarCSV,
  exportarJSON,
  fechaLocal,
  filtrarMediciones,
  importarJSON,
  type Medicion,
} from '../../engine/campo/registro';
import { eliminarMedicion, guardarMedicion, listarMediciones } from '../almacen';
import { usePreferencias } from '../contexto';
import { descargar } from '../descargar';

const hoy = () => new Date().toISOString().slice(0, 10);

export function Campo() {
  const { proyecto, modoCampo, setModoCampo } = usePreferencias();
  const [lista, setLista] = useState<Medicion[]>([]);
  const [texto, setTexto] = useState('');
  const [soloProyecto, setSoloProyecto] = useState(false);
  const [soloNoCumple, setSoloNoCumple] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const archivo = useRef<HTMLInputElement>(null);

  const recargar = () =>
    listarMediciones()
      .then(setLista)
      .catch(() => setMsg('No se pudo leer el almacenamiento local.'));
  useEffect(() => {
    recargar();
  }, []);

  const visibles = useMemo(
    () =>
      filtrarMediciones(lista, {
        texto,
        soloNoCumple,
        proyectoId: soloProyecto && proyecto ? proyecto.id : undefined,
      }),
    [lista, texto, soloNoCumple, soloProyecto, proyecto],
  );

  const borrar = async (m: Medicion) => {
    if (!window.confirm(`¿Eliminar la medición "${m.titulo}" del ${fechaLocal(m.fecha)}?`)) return;
    await eliminarMedicion(m.id);
    recargar();
  };

  const importar = async (f: File | undefined) => {
    if (!f) return;
    try {
      const ms = importarJSON(await f.text());
      for (const m of ms) await guardarMedicion(m);
      setMsg(`${ms.length} medición(es) importada(s).`);
      recargar();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="pagina-campo">
      <h1>Registro de campo</h1>
      <p className="aviso">
        Mediciones guardadas en este dispositivo con fecha, ubicación GPS, fotos y nota. Para registrar, abra
        un módulo, calcule y pulse <strong>📍 Registrar en campo</strong>. Funciona sin internet.
      </p>
      <div className="barra-campo">
        <label className="casilla">
          <input type="checkbox" checked={modoCampo} onChange={(e) => setModoCampo(e.target.checked)} /> Modo
          campo (botones grandes, resultado clave primero)
        </label>
      </div>
      <div className="barra-campo">
        <input
          type="search"
          placeholder="Buscar por sitio, nota o módulo"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Buscar mediciones"
        />
        {proyecto ? (
          <label className="casilla">
            <input
              type="checkbox"
              checked={soloProyecto}
              onChange={(e) => setSoloProyecto(e.target.checked)}
            />{' '}
            Solo «{proyecto.nombre}»
          </label>
        ) : null}
        <label className="casilla">
          <input type="checkbox" checked={soloNoCumple} onChange={(e) => setSoloNoCumple(e.target.checked)} />{' '}
          Solo las que no cumplen
        </label>
      </div>
      <div className="barra-campo">
        <button
          type="button"
          className="boton"
          disabled={!visibles.length}
          onClick={() =>
            descargar(`registro-campo-${hoy()}.csv`, exportarCSV(visibles), 'text/csv;charset=utf-8')
          }
        >
          Exportar a Excel (CSV)
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={!visibles.length}
          onClick={() => descargar(`registro-campo-${hoy()}.json`, exportarJSON(visibles))}
        >
          Respaldo con fotos (JSON)
        </button>
        <button type="button" className="boton secundario" onClick={() => archivo.current?.click()}>
          Importar respaldo
        </button>
        <input
          ref={archivo}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            void importar(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {msg ? <p className="aviso">{msg}</p> : null}
      <p className="aviso">
        {visibles.length} de {lista.length} medición(es).
      </p>
      <ul className="lista-mediciones">
        {visibles.map((m) => (
          <li key={m.id} className={m.cumple === false ? 'no-cumple' : m.cumple ? 'cumple' : ''}>
            <button
              type="button"
              className="cabeza-medicion"
              onClick={() => setAbierta(abierta === m.id ? null : m.id)}
              aria-expanded={abierta === m.id}
            >
              <strong>{m.titulo}</strong>
              <span>
                {fechaLocal(m.fecha)} · {m.moduloTitulo}
                {m.proyectoNombre ? ` · ${m.proyectoNombre}` : ''}
              </span>
              <span className="estado">
                {m.cumple === null ? '' : m.cumple ? '✔ Cumple' : '✘ No cumple'}
                {m.posicion ? ' · 📍' : ''}
                {m.fotos.length ? ` · 📷${m.fotos.length}` : ''}
              </span>
            </button>
            {abierta === m.id ? (
              <div className="detalle-medicion">
                {m.posicion ? (
                  <p>
                    📍 {m.posicion.lat.toFixed(6)}, {m.posicion.lon.toFixed(6)}
                    {m.posicion.precision !== undefined
                      ? ` (±${Math.round(m.posicion.precision)} m)`
                      : ''} ·{' '}
                    <a href={enlaceMapa(m.posicion)} target="_blank" rel="noreferrer">
                      ver en mapa
                    </a>
                  </p>
                ) : (
                  <p className="aviso">Sin coordenadas.</p>
                )}
                {m.nota ? <p>{m.nota}</p> : null}
                {m.resultados.length ? (
                  <table className="tabla">
                    <tbody>
                      {m.resultados.map(([k, v], i) => (
                        <tr key={i}>
                          <th>{k}</th>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
                {m.verificaciones.length ? (
                  <ul className="verif-texto">
                    {m.verificaciones.map((v, i) => (
                      <li key={i} className={v.cumple ? 'cumple' : 'no-cumple'}>
                        {v.cumple ? '✔' : '✘'} {v.descripcion}: {v.valor}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {m.fotos.length ? (
                  <div className="fila-fotos">
                    {m.fotos.map((f, i) => (
                      <a key={i} href={f} download={`${m.titulo}-${i + 1}.jpg`} className="miniatura">
                        <img src={f} alt={`Foto ${i + 1} de ${m.titulo}`} />
                      </a>
                    ))}
                  </div>
                ) : null}
                <details>
                  <summary>Datos de entrada</summary>
                  <table className="tabla">
                    <tbody>
                      {m.datos.map(([k, v], i) => (
                        <tr key={i}>
                          <th>{k}</th>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
                <div className="acciones-registro">
                  <a className="boton" href={`#/m/${m.moduloId}?med=${m.id}`}>
                    Abrir el cálculo
                  </a>
                  <button type="button" className="boton peligro" onClick={() => void borrar(m)}>
                    Eliminar
                  </button>
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {!lista.length ? (
        <p>
          Aún no hay mediciones. <a href="#/">Ir a los módulos</a>
        </p>
      ) : null}
    </div>
  );
}
