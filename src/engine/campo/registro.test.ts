import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../validacion';
import {
  campoCSV,
  COLUMNAS_CSV,
  crearMedicion,
  distancia,
  enlaceMapa,
  exportarCSV,
  exportarJSON,
  filtrarMediciones,
  importarJSON,
  numeroCSV,
  verificacionesATexto,
} from './registro';

const base = {
  moduloId: 'aforo',
  moduloTitulo: 'Aforo por sección-velocidad',
  entradas: { a: 1 },
  datos: [['Ancho', '3,2 m']] as [string, string][],
};

describe('Registro de campo', () => {
  it('CSV con BOM, separador ; y escape RFC 4180 de comillas, ; y saltos de línea', () => {
    expect(campoCSV('simple')).toBe('simple');
    expect(campoCSV('a;b')).toBe('"a;b"');
    expect(campoCSV('dijo "hola"')).toBe('"dijo ""hola"""');
    expect(campoCSV('línea 1\nlínea 2')).toBe('"línea 1\nlínea 2"');
    const m = crearMedicion({
      ...base,
      titulo: 'Quebrada; punto 1',
      nota: 'Agua "turbia"',
      posicion: { lat: 2.441667, lon: -76.606111, precision: 8 },
      resultados: [['Q', '1,25 m³/s']],
      fecha: new Date(2026, 2, 5, 9, 7),
    });
    const csv = exportarCSV([m]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lineas = csv.slice(1).split('\r\n');
    expect(lineas[0]).toBe(COLUMNAS_CSV.join(';'));
    expect(lineas[1]).toContain('2026-03-05 09:07;');
    expect(lineas[1]).toContain(';"Quebrada; punto 1";2,441667;-76,606111;8;;');
    expect(lineas[1]).toContain(';"Agua ""turbia""";0');
    expect(lineas[2]).toBe('');
  });

  it('estado cumple / no cumple / sin verificaciones y texto de verificaciones', () => {
    const vs = verificacionesATexto(
      [
        { descripcion: 'V ≤ Vmax', valor: 2.5, limite: 3, comparacion: '<=', unidad: 'm/s', cumple: true },
        { descripcion: 'V ≥ Vmin', valor: 0.4, limite: 0.6, comparacion: '>=', unidad: 'm/s', cumple: false },
      ],
      (x) => x.toString().replace('.', ','),
    );
    expect(vs[0].valor).toBe('2,5 ≤ 3 m/s');
    expect(crearMedicion({ ...base, verificaciones: vs }).cumple).toBe(false);
    expect(crearMedicion({ ...base, verificaciones: [vs[0]] }).cumple).toBe(true);
    expect(crearMedicion(base).cumple).toBeNull();
    expect(crearMedicion(base).titulo).toBe(base.moduloTitulo);
  });

  it('valida la posición GPS', () => {
    expect(() => crearMedicion({ ...base, posicion: { lat: 95, lon: 0 } })).toThrow(ErrorEntrada);
    expect(() => crearMedicion({ ...base, posicion: { lat: 0, lon: -200 } })).toThrow(ErrorEntrada);
    expect(numeroCSV(undefined, 3)).toBe('');
    expect(enlaceMapa({ lat: 2.4416667, lon: -76.6061111 })).toBe(
      'https://www.google.com/maps?q=2.441667,-76.606111',
    );
  });

  it('distancia haversine: 1° de meridiano en esfera R = 6371 km = 2πR/360 = 111,195 km', () => {
    // Identidad geométrica: arco = R·Δφ. Tolerancia 1 m.
    expect(distancia({ lat: 0, lon: -76 }, { lat: 1, lon: -76 })).toBeCloseTo(
      (2 * Math.PI * 6371000) / 360,
      0,
    );
    // Sobre el ecuador, Δλ = 90° → cuarto de circunferencia.
    expect(distancia({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo((Math.PI * 6371000) / 2, 0);
  });

  it('JSON ida y vuelta conserva fotos y rechaza archivos ajenos', () => {
    const m = crearMedicion({ ...base, fotos: ['data:image/jpeg;base64,AAA'] });
    const r = importarJSON(exportarJSON([m]));
    expect(r).toHaveLength(1);
    expect(r[0].fotos[0]).toBe('data:image/jpeg;base64,AAA');
    expect(r[0].entradas).toEqual({ a: 1 });
    expect(() => importarJSON('{"formato":"otro","mediciones":[]}')).toThrow(/registro de campo/);
    expect(() => importarJSON('no json')).toThrow(/JSON/);
  });

  it('filtra por texto, módulo y no cumple, ordenado del más reciente al más antiguo', () => {
    const a = crearMedicion({ ...base, titulo: 'Río Molino', fecha: new Date(2026, 0, 1) });
    const b = crearMedicion({ ...base, moduloId: 'otro', titulo: 'Tanque', fecha: new Date(2026, 0, 3) });
    const c = crearMedicion({
      ...base,
      titulo: 'Río Ejido',
      fecha: new Date(2026, 0, 2),
      verificaciones: [{ descripcion: 'x', valor: '1', cumple: false }],
    });
    expect(filtrarMediciones([a, b, c], {}).map((m) => m.titulo)).toEqual([
      'Tanque',
      'Río Ejido',
      'Río Molino',
    ]);
    expect(filtrarMediciones([a, b, c], { texto: 'río' })).toHaveLength(2);
    expect(filtrarMediciones([a, b, c], { moduloId: 'otro' })[0].titulo).toBe('Tanque');
    expect(filtrarMediciones([a, b, c], { soloNoCumple: true })[0].titulo).toBe('Río Ejido');
  });
});
