import { useEffect, useRef, useState } from 'react';
import {
  crearProyecto,
  duplicarProyecto,
  exportarProyecto,
  importarProyecto,
  type Proyecto,
} from '../../engine/proyectos';
import { eliminarProyecto, guardarProyecto, listarProyectos } from '../almacen';
import { usePreferencias } from '../contexto';
import { moduloPorId } from '../registro';

function descargar(nombre: string, contenido: string, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Proyectos() {
  const { proyecto, setProyectoActivo, actualizarProyecto } = usePreferencias();
  const [lista, setLista] = useState<Proyecto[]>([]);
  const [form, setForm] = useState({
    nombre: '',
    ingeniero: '',
    matricula: '',
    fecha: new Date().toISOString().slice(0, 10),
  });
  const [msg, setMsg] = useState('');
  const archivo = useRef<HTMLInputElement>(null);

  const recargar = () =>
    listarProyectos()
      .then(setLista)
      .catch(() => setMsg('No se pudo leer el almacenamiento local.'));
  useEffect(() => {
    recargar();
  }, []);

  const crear = async () => {
    const p = crearProyecto(form);
    await guardarProyecto(p);
    await setProyectoActivo(p.id);
    setForm({ ...form, nombre: '' });
    recargar();
  };

  const importar = async (f: File) => {
    try {
      const p = importarProyecto(await f.text());
      await guardarProyecto(p);
      setMsg(`Proyecto "${p.nombre}" importado.`);
      recargar();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Error al importar.');
    }
  };

  return (
    <div className="proyectos">
      <h1>Proyectos</h1>
      <p className="ayuda">
        Los proyectos se guardan en este navegador (IndexedDB) y funcionan sin conexión. Exporte a JSON para
        hacer copias de seguridad o pasarlos a otro equipo.
      </p>
      <section className="tarjeta">
        <h2>Nuevo proyecto</h2>
        <div className="form-fila">
          {(
            [
              ['nombre', 'Nombre del proyecto'],
              ['ingeniero', 'Ingeniero responsable'],
              ['matricula', 'Matrícula profesional'],
            ] as const
          ).map(([k, e]) => (
            <label key={k} className="campo">
              {e}
              <input value={form[k]} onChange={(ev) => setForm({ ...form, [k]: ev.target.value })} />
            </label>
          ))}
          <label className="campo">
            Fecha
            <input
              type="date"
              value={form.fecha}
              onChange={(e) => setForm({ ...form, fecha: e.target.value })}
            />
          </label>
        </div>
        <button type="button" className="boton" onClick={crear}>
          Crear proyecto
        </button>{' '}
        <button type="button" className="boton secundario" onClick={() => archivo.current?.click()}>
          Importar JSON
        </button>
        <input
          ref={archivo}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importar(f);
            e.target.value = '';
          }}
        />
        {msg ? <p className="aviso">{msg}</p> : null}
      </section>
      {lista.length === 0 ? <p>Aún no hay proyectos.</p> : null}
      {lista.map((p) => (
        <section key={p.id} className={`tarjeta${proyecto?.id === p.id ? ' activa' : ''}`}>
          <h2>
            {p.nombre} {proyecto?.id === p.id ? <span className="insignia cumple">Activo</span> : null}
          </h2>
          <p className="ayuda">
            {p.ingeniero || 'Sin ingeniero'} · Matrícula {p.matricula || '—'} · {p.fecha} ·{' '}
            {p.calculos.length} cálculo(s)
          </p>
          <div className="acciones">
            <button type="button" className="boton" onClick={() => setProyectoActivo(p.id)}>
              Activar
            </button>
            <button
              type="button"
              className="boton secundario"
              onClick={async () => {
                await guardarProyecto(duplicarProyecto(p));
                recargar();
              }}
            >
              Duplicar
            </button>
            <button
              type="button"
              className="boton secundario"
              onClick={() =>
                descargar(`${p.nombre.replace(/[^\w\-áéíóúñ ]/gi, '_')}.json`, exportarProyecto(p))
              }
            >
              Exportar JSON
            </button>
            <button
              type="button"
              className="boton peligro"
              onClick={async () => {
                if (!confirm(`¿Eliminar el proyecto "${p.nombre}"? Esta acción no se puede deshacer.`))
                  return;
                await eliminarProyecto(p.id);
                if (proyecto?.id === p.id) await setProyectoActivo(null);
                recargar();
              }}
            >
              Eliminar
            </button>
          </div>
          {p.calculos.length ? (
            <ul className="lista-calculos">
              {p.calculos.map((c) => (
                <li key={c.id}>
                  <a
                    href={`#/m/${c.moduloId}?calc=${c.id}`}
                    onClick={() => (proyecto?.id !== p.id ? setProyectoActivo(p.id) : undefined)}
                  >
                    {c.titulo}
                  </a>{' '}
                  <span className="ayuda">
                    {moduloPorId(c.moduloId)?.titulo ?? c.moduloId} · {c.actualizado.slice(0, 10)}
                  </span>{' '}
                  <button
                    type="button"
                    className="boton-icono"
                    aria-label={`Eliminar cálculo ${c.titulo}`}
                    onClick={async () => {
                      const nuevo = { ...p, calculos: p.calculos.filter((x) => x.id !== c.id) };
                      if (proyecto?.id === p.id) await actualizarProyecto(nuevo);
                      else await guardarProyecto(nuevo);
                      recargar();
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </div>
  );
}
