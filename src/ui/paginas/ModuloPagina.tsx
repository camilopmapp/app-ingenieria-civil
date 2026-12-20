import { useEffect, useState } from 'react';
import { guardarCalculo } from '../../engine/proyectos';
import { obtenerMedicion } from '../almacen';
import { ContextoModulo } from '../componentes/contextoModulo';
import { usePreferencias } from '../contexto';
import { moduloPorId } from '../registro';
import type { ModuloCargado } from '../tipos';

export function ModuloPagina({
  id,
  calcId,
  medId,
}: {
  id: string;
  calcId: string | null;
  medId?: string | null;
}) {
  const def = moduloPorId(id);
  const { proyecto, actualizarProyecto } = usePreferencias();
  const [cargado, setCargado] = useState<ModuloCargado<unknown> | null>(null);
  const [entradas, setEntradas] = useState<unknown>(null);
  const [error, setError] = useState('');
  const calc = calcId ? proyecto?.calculos.find((c) => c.id === calcId) : undefined;

  useEffect(() => {
    let vivo = true;
    setCargado(null);
    setError('');
    Promise.all([def?.cargar(), medId ? obtenerMedicion(medId) : Promise.resolve(undefined)])
      .then(([m, med]) => {
        if (!vivo || !m) return;
        const mod = m as unknown as ModuloCargado<unknown>;
        setCargado(mod);
        const guardadas = calc?.entradas ?? (med?.moduloId === id ? med.entradas : undefined);
        setEntradas(
          guardadas ? { ...(mod.defecto as object), ...(guardadas as object) } : structuredClone(mod.defecto),
        );
      })
      .catch(
        () => vivo && setError('No se pudo cargar el módulo. Verifique la conexión e intente de nuevo.'),
      );
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, calcId, medId]);

  if (!def)
    return (
      <p>
        Módulo no encontrado. <a href="#/">Volver al inicio</a>
      </p>
    );
  if (error) return <p className="error">{error}</p>;
  const Componente = cargado?.default;
  return (
    <div>
      <nav className="migas no-imprimir">
        <a href="#/">Inicio</a> › <span>{def.titulo}</span> · <a href={`#/ayuda/${def.id}`}>Ayuda</a>
      </nav>
      <h1 className="titulo-modulo no-imprimir">{def.titulo}</h1>
      {def.bloqueado ? (
        <div className="errores">
          <strong>Bloqueado por norma:</strong> {def.bloqueado}
        </div>
      ) : null}
      {Componente && entradas !== null ? (
        <ContextoModulo.Provider
          value={{
            def,
            entradas,
            tituloCalculo: calc?.titulo ?? '',
            guardar: async (titulo) => {
              if (!proyecto) return;
              const p = guardarCalculo(proyecto, { id: calc?.id, moduloId: def.id, titulo, entradas });
              await actualizarProyecto(p);
            },
          }}
        >
          <Componente entradas={entradas} setEntradas={setEntradas} />
        </ContextoModulo.Provider>
      ) : (
        <p>Cargando…</p>
      )}
    </div>
  );
}
