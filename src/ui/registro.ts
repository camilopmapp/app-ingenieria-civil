import type { ModuloDef } from './tipos';

/** Registro de todos los módulos. Las vistas se cargan bajo demanda. */
export const MODULOS: ModuloDef[] = [
  {
    id: 'barras',
    grupo: 'concreto',
    titulo: 'Barras de refuerzo y materiales',
    resumen: 'Tabla de barras No. 2 a No. 11, módulos de elasticidad y densidades de la NSR-10',
    claves: 'varillas acero diametro area peso ec es densidad',
    fase: 0,
    referencias: ['NSR-10 Tabla C.3.5.3-2', 'NSR-10 C.8.5', 'NSR-10 Tabla B.3.2-1'],
    cargar: () => import('./modulos/nucleo/Barras'),
  },
];

export const moduloPorId = (id: string): ModuloDef | undefined => MODULOS.find((m) => m.id === id);

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function buscarModulos(texto: string): ModuloDef[] {
  const t = sinTildes(texto.trim());
  if (!t) return MODULOS;
  const palabras = t.split(/\s+/);
  return MODULOS.filter((m) => {
    const heno = sinTildes(`${m.titulo} ${m.resumen} ${m.claves ?? ''} ${m.referencias.join(' ')}`);
    return palabras.every((p) => heno.includes(p));
  });
}
