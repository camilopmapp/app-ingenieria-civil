/** Persistencia de proyectos y del registro de campo en IndexedDB. */
import { openDB, type IDBPDatabase } from 'idb';
import type { Medicion } from '../engine/campo/registro';
import type { Proyecto } from '../engine/proyectos';

const NOMBRE_BD = 'app-ingenieria-civil';
let bd: Promise<IDBPDatabase> | null = null;

function abrir(): Promise<IDBPDatabase> {
  // Versión 2: se agrega el almacén «mediciones» (registro de campo). La migración no toca «proyectos».
  bd ??= openDB(NOMBRE_BD, 2, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('proyectos')) db.createObjectStore('proyectos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('mediciones')) db.createObjectStore('mediciones', { keyPath: 'id' });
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

export async function listarMediciones(): Promise<Medicion[]> {
  const lista = (await (await abrir()).getAll('mediciones')) as Medicion[];
  return lista.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export async function obtenerMedicion(id: string): Promise<Medicion | undefined> {
  return (await (await abrir()).get('mediciones', id)) as Medicion | undefined;
}

export async function guardarMedicion(m: Medicion): Promise<void> {
  await (await abrir()).put('mediciones', m);
}

export async function eliminarMedicion(id: string): Promise<void> {
  await (await abrir()).delete('mediciones', id);
}
