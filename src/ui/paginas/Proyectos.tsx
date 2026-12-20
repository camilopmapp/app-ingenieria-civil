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
  const [editando, setEditando] = useState<Proyecto | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const recargar = () =>
    listarProyectos()
      .then(setLista)
      .catch(() => setMsg('No se pudo leer el almacenamiento local.'));
  useEffect(() => {
    recargar();
  }, []);

  const nombreValido = form.nombre.trim().length > 0;

  const crear = async () => {
    if (!nombreValido) {
      setMsg('Escriba el nombre del proyecto.');
      return;
    }
    const p = crearProyecto(form);
    await guardarProyecto(p);
    await setProyectoActivo(p.id);
    setForm({ ...form, nombre: '' });
    setMsg(
      `Proyecto "${p.nombre}" creado. Es el proyecto activo: abra un módulo desde Inicio para calcular.`,
    );
    recargar();
  };

  const guardarEdicion = async () => {
    if (!editando) return;
    const nombre = editando.nombre.trim();
    if (!nombre) {
      setMsg('El nombre del proyecto no puede quedar vacío.');
      return;
    }
    const p = { ...editando, nombre, actualizado: new Date().toISOString() };
    if (proyecto?.id === p.id) await actualizarProyecto(p);
    else await guardarProyecto(p);
    setEditando(null);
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
      <ol className="pasos">
        <li>Cree un proyecto. Queda como proyecto activo (su nombre aparece arriba, junto a la carpeta).</li>
        <li>
          Vaya a <a href="#/">Inicio</a>, abra un módulo y calcule.
        </li>
        <li>
          Pulse <b>Guardar en proyecto</b>: el cálculo queda en el proyecto activo y su memoria lleva el
          nombre, el ingeniero, la matrícula y la fecha del proyecto.
        </li>
      </ol>
      <p className="ayuda">
        Si tiene varios proyectos, pulse <b>Usar este proyecto</b> en el que quiera trabajar. Los proyectos se
        guardan en este navegador y funcionan sin conexión; exporte a JSON para hacer copias de seguridad o
        pasarlos a otro equipo.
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
        <button type="button" className="boton" onClick={crear} disabled={!nombreValido}>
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
      {lista.map((p) => {
        const activo = proyecto?.id === p.id;
        return (
          <section key={p.id} className={`tarjeta${activo ? ' activa' : ''}`}>
            <h2>
              {p.nombre} {activo ? <span className="insignia cumple">Activo</span> : null}
            </h2>
            {activo ? <p className="ayuda">Los cálculos que guarde quedan en este proyecto.</p> : null}
            {editando?.id === p.id ? (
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
                    <input
                      value={editando[k]}
                      onChange={(ev) => setEditando({ ...editando, [k]: ev.target.value })}
                    />
                  </label>
                ))}
                <label className="campo">
                  Fecha
                  <input
                    type="date"
                    value={editando.fecha}
                    onChange={(ev) => setEditando({ ...editando, fecha: ev.target.value })}
                  />
                </label>
                <div className="acciones">
                  <button type="button" className="boton" onClick={guardarEdicion}>
                    Guardar cambios
                  </button>
                  <button type="button" className="boton secundario" onClick={() => setEditando(null)}>
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <p className="ayuda">
                {p.ingeniero || 'Sin ingeniero'} · Matrícula {p.matricula || '—'} · {p.fecha} ·{' '}
                {p.calculos.length} cálculo(s)
              </p>
            )}
            <div className="acciones">
              {activo ? (
                <a className="boton" href="#/">
                  Ir a los módulos
                </a>
              ) : (
                <button type="button" className="boton" onClick={() => setProyectoActivo(p.id)}>
                  Usar este proyecto
                </button>
              )}
              <button type="button" className="boton secundario" onClick={() => setEditando({ ...p })}>
                Editar datos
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
        );
      })}
    </div>
  );
}
