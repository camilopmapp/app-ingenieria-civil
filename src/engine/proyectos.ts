/** Modelo de datos de proyectos (puro, sin almacenamiento). */

export const VERSION_FORMATO = 1;

export interface Calculo {
  id: string;
  moduloId: string;
  titulo: string;
  entradas: unknown;
  actualizado: string;
}

export interface Proyecto {
  id: string;
  nombre: string;
  ingeniero: string;
  matricula: string;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  descripcion: string;
  calculos: Calculo[];
  creado: string;
  actualizado: string;
}

export interface ArchivoProyecto {
  formato: 'app-ingenieria-civil/proyecto';
  version: number;
  proyecto: Proyecto;
}

export function nuevoId(): string {
  const c = globalThis.crypto;
  if (c && 'randomUUID' in c) return c.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const hoy = () => new Date().toISOString().slice(0, 10);

export function crearProyecto(datos: Partial<Proyecto> = {}): Proyecto {
  const ahora = new Date().toISOString();
  return {
    id: nuevoId(),
    nombre: datos.nombre?.trim() || 'Proyecto sin nombre',
    ingeniero: datos.ingeniero ?? '',
    matricula: datos.matricula ?? '',
    fecha: datos.fecha ?? hoy(),
    descripcion: datos.descripcion ?? '',
    calculos: datos.calculos ?? [],
    creado: ahora,
    actualizado: ahora,
  };
}

export function duplicarProyecto(p: Proyecto): Proyecto {
  const copia = structuredClone(p);
  const ahora = new Date().toISOString();
  return {
    ...copia,
    id: nuevoId(),
    nombre: `${p.nombre} (copia)`,
    calculos: copia.calculos.map((c) => ({ ...c, id: nuevoId() })),
    creado: ahora,
    actualizado: ahora,
  };
}

export function guardarCalculo(
  p: Proyecto,
  calc: Omit<Calculo, 'id' | 'actualizado'> & { id?: string },
): Proyecto {
  const ahora = new Date().toISOString();
  const existente = calc.id ? p.calculos.findIndex((c) => c.id === calc.id) : -1;
  const nuevo: Calculo = { ...calc, id: calc.id ?? nuevoId(), actualizado: ahora };
  const calculos = [...p.calculos];
  if (existente >= 0) calculos[existente] = nuevo;
  else calculos.push(nuevo);
  return { ...p, calculos, actualizado: ahora };
}

export function exportarProyecto(p: Proyecto): string {
  const archivo: ArchivoProyecto = {
    formato: 'app-ingenieria-civil/proyecto',
    version: VERSION_FORMATO,
    proyecto: p,
  };
  return JSON.stringify(archivo, null, 2);
}

/** Importa un proyecto desde JSON. Asigna un id nuevo para no sobrescribir proyectos existentes. */
export function importarProyecto(json: string): Proyecto {
  let datos: unknown;
  try {
    datos = JSON.parse(json);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  const a = datos as Partial<ArchivoProyecto>;
  if (!a || a.formato !== 'app-ingenieria-civil/proyecto' || typeof a.proyecto !== 'object' || !a.proyecto)
    throw new Error('El archivo no corresponde a un proyecto de esta aplicación.');
  if (typeof a.version !== 'number' || a.version > VERSION_FORMATO)
    throw new Error('El archivo fue creado con una versión más reciente de la aplicación.');
  const p = a.proyecto as Partial<Proyecto>;
  if (typeof p.nombre !== 'string' || !Array.isArray(p.calculos))
    throw new Error('El proyecto está incompleto (falta nombre o lista de cálculos).');
  for (const c of p.calculos) {
    if (!c || typeof c.moduloId !== 'string') throw new Error('Hay un cálculo sin módulo en el archivo.');
  }
  return { ...crearProyecto(p), calculos: p.calculos.map((c) => ({ ...c, id: c.id ?? nuevoId() })) };
}
