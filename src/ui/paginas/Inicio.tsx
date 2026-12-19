import { useState } from 'react';
import { buscarModulos } from '../registro';
import { GRUPOS } from '../tipos';
import { Advertencia } from '../componentes/Advertencia';

export function Inicio() {
  const [q, setQ] = useState('');
  const encontrados = buscarModulos(q);
  return (
    <div className="inicio">
      <input
        type="search"
        className="buscador"
        placeholder="Buscar módulo (p. ej. zapata, espectro, Manning)…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Buscar módulo"
        autoFocus
      />
      {encontrados.length === 0 ? <p>No hay módulos que coincidan con “{q}”.</p> : null}
      <div className="grupos">
        {GRUPOS.map((g) => {
          const mods = encontrados.filter((m) => m.grupo === g.id);
          if (!mods.length) return null;
          return (
            <section key={g.id} className="grupo">
              <h2>{g.titulo}</h2>
              <p className="ayuda">{g.descripcion}</p>
              <ul>
                {mods.map((m) => (
                  <li key={m.id}>
                    <a href={`#/m/${m.id}`}>
                      <strong>{m.titulo}</strong>
                      <span>{m.resumen}</span>
                      {m.bloqueado ? <em className="bloqueado">Bloqueado por norma</em> : null}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <Advertencia />
    </div>
  );
}
