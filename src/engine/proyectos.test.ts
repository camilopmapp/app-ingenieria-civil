import { describe, expect, it } from 'vitest';
import {
  crearProyecto,
  duplicarProyecto,
  exportarProyecto,
  guardarCalculo,
  importarProyecto,
} from './proyectos';

describe('proyectos', () => {
  it('crea, guarda cálculos, duplica y exporta/importa', () => {
    let p = crearProyecto({ nombre: 'Edificio', ingeniero: 'C. P.', matricula: '19202-12345' });
    p = guardarCalculo(p, { moduloId: 'vigas', titulo: 'V-1', entradas: { L: 5 } });
    expect(p.calculos).toHaveLength(1);
    const id = p.calculos[0].id;
    p = guardarCalculo(p, { id, moduloId: 'vigas', titulo: 'V-1b', entradas: { L: 6 } });
    expect(p.calculos).toHaveLength(1);
    expect(p.calculos[0].titulo).toBe('V-1b');
    const d = duplicarProyecto(p);
    expect(d.id).not.toBe(p.id);
    expect(d.calculos[0].id).not.toBe(id);
    const imp = importarProyecto(exportarProyecto(p));
    expect(imp.nombre).toBe('Edificio');
    expect(imp.calculos[0].entradas).toEqual({ L: 6 });
    expect(imp.id).not.toBe(p.id);
  });
  it('rechaza archivos inválidos con mensajes claros', () => {
    expect(() => importarProyecto('{x')).toThrow(/JSON/);
    expect(() => importarProyecto('{"a":1}')).toThrow(/no corresponde/);
    expect(() =>
      importarProyecto(
        JSON.stringify({ formato: 'app-ingenieria-civil/proyecto', version: 99, proyecto: {} }),
      ),
    ).toThrow(/más reciente/);
  });
});
