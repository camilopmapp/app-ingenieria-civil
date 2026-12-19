/** Persistencia de proyectos en IndexedDB. */
import { openDB, type IDBPDatabase } from 'idb';
import type { Proyecto } from '../engine/proyectos';

const NOMBRE_BD = 'app-ingenieria-civil';
let bd: Promise<IDBPDatabase> | null = null;

function abrir(): Promise<IDBPDatabase> {
  bd ??= openDB(NOMBRE_BD, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('proyectos')) db.createObjectStore('proyectos', { keyPath: 'id' });
    },
  });
  return bd;
}

export async function listarProyectos(): Promise<Proyecto[]> {
  const lista = (await (await abrir()).getAll('proyectos')) as Proyecto[];
  return lista.sort((a, b) => b.actualizado.localeCompare(a.actualizado));
}

export async function obtenerProyecto(id: string): Promise<Proyecto | undefined> {
  return (await (await abrir()).get('proyectos', id)) as Proyecto | undefined;
}

export async function guardarProyecto(p: Proyecto): Promise<void> {
  await (await abrir()).put('proyectos', { ...p, actualizado: new Date().toISOString() });
}

export async function eliminarProyecto(id: string): Promise<void> {
  await (await abrir()).delete('proyectos', id);
}
