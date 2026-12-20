import { useState } from 'react';
import { buscarModulos, moduloPorId, MODULOS } from '../registro';
import { GRUPOS, type GrupoId } from '../tipos';
import { Advertencia } from '../componentes/Advertencia';
import { IconoModulo } from '../componentes/IconoModulo';
import { usePreferencias } from '../contexto';

function Bienvenida() {
  const { proyecto } = usePreferencias();
  const recientes = proyecto
    ? [...proyecto.calculos].sort((a, b) => b.actualizado.localeCompare(a.actualizado)).slice(0, 4)
    : [];
  return (
    <section className="bienvenida">
      <div className="bienvenida-texto">
        <h1>Cálculo estructural y civil con la NSR-10</h1>
        <p>
          Diseñe, verifique y entregue la memoria de cálculo desde el celular o el computador. Cada resultado
          muestra la fórmula, los valores y el numeral de la norma.
        </p>
        <ul className="sellos">
          <li>NSR-10 con decretos 092, 340 y 945</li>
          <li>Funciona sin internet</li>
          <li>Memoria imprimible en PDF</li>
          <li>Cantidades de obra</li>
        </ul>
        <div className="acciones">
          {proyecto ? (
            <a className="boton claro" href="#/proyectos">
              📁 {proyecto.nombre}
            </a>
          ) : (
            <a className="boton claro" href="#/proyectos">
              Crear un proyecto
            </a>
          )}
          <a className="boton contorno" href="#/m/vigas">
            Probar con una viga
          </a>
        </div>
      </div>
      {recientes.length ? (
        <div className="recientes">
          <h2>Cálculos recientes</h2>
          <ul>
            {recientes.map((c) => (
              <li key={c.id}>
                <a href={`#/m/${c.moduloId}?calc=${c.id}`}>
                  <strong>{c.titulo}</strong>
                  <span>
                    {moduloPorId(c.moduloId)?.titulo ?? c.moduloId} · {c.actualizado.slice(0, 10)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function Inicio() {
  const [q, setQ] = useState('');
  const [grupo, setGrupo] = useState<GrupoId | 'todos'>('todos');
  const encontrados = buscarModulos(q).filter((m) => grupo === 'todos' || m.grupo === grupo);
  const gruposConModulos = GRUPOS.filter((g) => MODULOS.some((m) => m.grupo === g.id));
  return (
    <div className="inicio">
      <Bienvenida />
      <div className="filtros">
        <input
          type="search"
          className="buscador"
          placeholder="Buscar módulo (p. ej. zapata, espectro, punzonamiento)…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar módulo"
        />
        <div className="chips" role="group" aria-label="Filtrar por grupo">
          {[{ id: 'todos' as const, titulo: 'Todos' }, ...gruposConModulos].map((g) => (
            <button
              key={g.id}
              type="button"
              className={`chip${grupo === g.id ? ' activo' : ''}`}
              aria-pressed={grupo === g.id}
              onClick={() => setGrupo(g.id)}
            >
              {g.titulo}{' '}
              <span>
                {g.id === 'todos' ? MODULOS.length : MODULOS.filter((m) => m.grupo === g.id).length}
              </span>
            </button>
          ))}
        </div>
      </div>
      {encontrados.length === 0 ? <p>No hay módulos que coincidan con “{q}”.</p> : null}
      {GRUPOS.map((g) => {
        const mods = encontrados.filter((m) => m.grupo === g.id);
        if (!mods.length) return null;
        return (
          <section key={g.id} className="grupo">
            <h2>
              {g.titulo} <span className="ayuda">{g.descripcion}</span>
            </h2>
            <ul className="tarjetas-modulo">
              {mods.map((m) => (
                <li key={m.id}>
                  <a href={`#/m/${m.id}`} className={`tarjeta-modulo grupo-${m.grupo}`}>
                    <IconoModulo id={m.id} grupo={m.grupo} />
                    <span className="tm-texto">
                      <strong>{m.titulo}</strong>
                      <span>{m.resumen}</span>
                      {m.bloqueado ? <em className="bloqueado">Bloqueado por norma</em> : null}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <Advertencia />
    </div>
  );
}
