import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { unidadPorDefecto, unidadesDe, type Dimension, type SistemaUnidades } from '../engine/units';
import type { Proyecto } from '../engine/proyectos';
import { guardarProyecto, listarProyectos, obtenerProyecto } from './almacen';

type Tema = 'claro' | 'oscuro';

interface Preferencias {
  sistema: SistemaUnidades;
  setSistema: (s: SistemaUnidades) => void;
  tema: Tema;
  setTema: (t: Tema) => void;
  /** Modo campo: pantalla corta, botones grandes y resultado clave primero. */
  modoCampo: boolean;
  setModoCampo: (v: boolean) => void;
  unidad: (dim: Dimension) => string;
  setUnidad: (dim: Dimension, simbolo: string) => void;
  proyecto: Proyecto | null;
  setProyectoActivo: (id: string | null) => Promise<void>;
  actualizarProyecto: (p: Proyecto) => Promise<void>;
}

const Ctx = createContext<Preferencias | null>(null);

const leerLS = <T,>(clave: string, defecto: T): T => {
  try {
    const v = localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : defecto;
  } catch {
    return defecto;
  }
};

export function ProveedorPreferencias({ children }: { children: ReactNode }) {
  const [sistema, setSistemaE] = useState<SistemaUnidades>(() => leerLS('pref.sistema', 'si'));
  const [tema, setTemaE] = useState<Tema>(() =>
    leerLS('pref.tema', window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro'),
  );
  const [modoCampo, setModoCampo] = useState<boolean>(() => leerLS('pref.campo', false));
  const [overrides, setOverrides] = useState<Record<string, string>>(() => leerLS('pref.unidades', {}));
  const [proyecto, setProyecto] = useState<Proyecto | null>(null);

  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    localStorage.setItem('pref.tema', JSON.stringify(tema));
  }, [tema]);

  useEffect(() => {
    document.documentElement.dataset.campo = modoCampo ? 'si' : 'no';
    localStorage.setItem('pref.campo', JSON.stringify(modoCampo));
  }, [modoCampo]);

  useEffect(() => {
    const id = leerLS<string | null>('pref.proyecto', null);
    if (id)
      obtenerProyecto(id)
        .then((p) => setProyecto(p ?? null))
        .catch(() => setProyecto(null));
  }, []);

  const setSistema = useCallback((s: SistemaUnidades) => {
    setSistemaE(s);
    setOverrides({});
    localStorage.setItem('pref.sistema', JSON.stringify(s));
    localStorage.setItem('pref.unidades', '{}');
  }, []);

  const unidad = useCallback(
    (dim: Dimension) => {
      const o = overrides[dim];
      return o && unidadesDe(dim).includes(o) ? o : unidadPorDefecto(dim, sistema);
    },
    [overrides, sistema],
  );

  const setUnidad = useCallback((dim: Dimension, simbolo: string) => {
    setOverrides((prev) => {
      const nuevo = { ...prev, [dim]: simbolo };
      localStorage.setItem('pref.unidades', JSON.stringify(nuevo));
      return nuevo;
    });
  }, []);

  const setProyectoActivo = useCallback(async (id: string | null) => {
    localStorage.setItem('pref.proyecto', JSON.stringify(id));
    setProyecto(id ? ((await obtenerProyecto(id)) ?? null) : null);
  }, []);

  const actualizarProyecto = useCallback(async (p: Proyecto) => {
    await guardarProyecto(p);
    setProyecto((act) => (act && act.id === p.id ? p : act));
  }, []);

  const valor = useMemo(
    () => ({
      sistema,
      setSistema,
      tema,
      setTema: setTemaE,
      modoCampo,
      setModoCampo,
      unidad,
      setUnidad,
      proyecto,
      setProyectoActivo,
      actualizarProyecto,
    }),
    [
      sistema,
      setSistema,
      tema,
      modoCampo,
      unidad,
      setUnidad,
      proyecto,
      setProyectoActivo,
      actualizarProyecto,
    ],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function usePreferencias(): Preferencias {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePreferencias fuera del proveedor');
  return c;
}

export { listarProyectos };
