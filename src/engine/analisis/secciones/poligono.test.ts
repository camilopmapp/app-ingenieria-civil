/**
 * Propiedades de secciones poligonales. Casos en forma cerrada de las tablas de propiedades de figuras de
 * Hibbeler, "Estática", 12.ª ed., contraportada interior, y Beer y Johnston, "Estática", tabla 9.2 (páginas por
 * confirmar en PENDIENTES.md). Módulos plásticos de rectángulo, I y círculo según Gere y Goodno, sec. 6.10.
 * Tolerancia 1e-9 relativa para fórmulas de polígonos (exactas) y 1e-5 para propiedades plásticas con círculos.
 */
import { describe, expect, it } from 'vitest';
import { calcularSeccion, type Contorno } from './poligono';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const rect = (x0: number, y0: number, b: number, h: number, tipo: Contorno['tipo'] = 'solido'): Contorno => ({
  tipo,
  vertices: [
    [x0, y0],
    [x0 + b, y0],
    [x0 + b, y0 + h],
    [x0, y0 + h],
  ],
});

describe('Propiedades de sección poligonal', () => {
  it('rectángulo: A = bh, I = bh³/12, S = bh²/6, Z = bh²/4 (orientación horaria también)', () => {
    const b = 300;
    const h = 500;
    const c = rect(10, 20, b, h);
    for (const vs of [c.vertices, c.vertices.slice().reverse()]) {
      const v = calcularSeccion({ contornos: [{ tipo: 'solido', vertices: vs }], circulos: [] }).valores;
      expect(rel(v.A, b * h)).toBeLessThan(1e-12);
      expect(rel(v.yc, 20 + h / 2)).toBeLessThan(1e-12);
      expect(rel(v.Ix, (b * h ** 3) / 12)).toBeLessThan(1e-9);
      expect(rel(v.Iy, (h * b ** 3) / 12)).toBeLessThan(1e-9);
      expect(Math.abs(v.Ixy)).toBeLessThan(1e-6 * v.Ix);
      expect(rel(v.SxSup, (b * h ** 2) / 6)).toBeLessThan(1e-9);
      expect(rel(v.Zx, (b * h ** 2) / 4)).toBeLessThan(1e-9);
    }
  });

  it('triángulo rectángulo: ȳ = h/3, Ix = bh³/36, Ixy = −b²h²/72 (Hibbeler, contraportada)', () => {
    const b = 600;
    const h = 900;
    const v = calcularSeccion({
      contornos: [
        {
          tipo: 'solido',
          vertices: [
            [0, 0],
            [b, 0],
            [0, h],
          ],
        },
      ],
      circulos: [],
    }).valores;
    expect(rel(v.xc, b / 3)).toBeLessThan(1e-12);
    expect(rel(v.yc, h / 3)).toBeLessThan(1e-12);
    expect(rel(v.Ix, (b * h ** 3) / 36)).toBeLessThan(1e-9);
    // Producto de inercia centroidal de un triángulo rectángulo con catetos en +x y +y: −b²h²/72
    expect(rel(v.Ixy, -(b ** 2 * h ** 2) / 72)).toBeLessThan(1e-9);
  });

  it('perfil I armado con tres rectángulos y con un contorno de 12 vértices: mismos resultados', () => {
    const bf = 200;
    const tf = 15;
    const d = 400;
    const tw = 10;
    const hw = d - 2 * tf;
    const tres = calcularSeccion({
      contornos: [rect(0, 0, bf, tf), rect((bf - tw) / 2, tf, tw, hw), rect(0, d - tf, bf, tf)],
      circulos: [],
    }).valores;
    const xw = (bf - tw) / 2;
    const uno = calcularSeccion({
      contornos: [
        {
          tipo: 'solido',
          vertices: [
            [0, 0],
            [bf, 0],
            [bf, tf],
            [xw + tw, tf],
            [xw + tw, d - tf],
            [bf, d - tf],
            [bf, d],
            [0, d],
            [0, d - tf],
            [xw, d - tf],
            [xw, tf],
            [0, tf],
          ],
        },
      ],
      circulos: [],
    }).valores;
    const Ix = (bf * d ** 3 - (bf - tw) * hw ** 3) / 12;
    const Zx = bf * tf * (d - tf) + (tw * hw ** 2) / 4;
    for (const v of [tres, uno]) {
      expect(rel(v.Ix, Ix)).toBeLessThan(1e-9);
      expect(rel(v.Zx, Zx)).toBeLessThan(1e-9);
      expect(rel(v.yc, d / 2)).toBeLessThan(1e-12);
    }
  });

  it('tubo circular (círculo con hueco): I = π(R⁴−r⁴)/4, Z = 4(R³−r³)/3', () => {
    const R = 100;
    const r0 = 80;
    const v = calcularSeccion({
      contornos: [],
      circulos: [
        { tipo: 'solido', xc: 50, yc: 50, r: R },
        { tipo: 'hueco', xc: 50, yc: 50, r: r0 },
      ],
    }).valores;
    expect(rel(v.Ix, (Math.PI * (R ** 4 - r0 ** 4)) / 4)).toBeLessThan(1e-12);
    expect(rel(v.Zx, (4 * (R ** 3 - r0 ** 3)) / 3)).toBeLessThan(1e-5);
    expect(rel(v.SxSup, (Math.PI * (R ** 4 - r0 ** 4)) / (4 * R))).toBeLessThan(1e-5);
  });

  it('ángulo de lados iguales: ejes principales a ±45° e invariancia ante rotación', () => {
    const L = 100;
    const tt = 10;
    const angulo = {
      tipo: 'solido' as const,
      vertices: [
        [0, 0],
        [L, 0],
        [L, tt],
        [tt, tt],
        [tt, L],
        [0, L],
      ] as [number, number][],
    };
    const v = calcularSeccion({ contornos: [angulo], circulos: [] }).valores;
    expect(rel(v.Ix, v.Iy)).toBeLessThan(1e-12);
    expect(Math.abs(Math.abs(v.theta) - Math.PI / 4)).toBeLessThan(1e-12);
    // Rotar la figura 30°: I1, I2, J y A no cambian; el ángulo principal se desplaza 30°
    const a = Math.PI / 6;
    const rot = calcularSeccion({
      contornos: [
        {
          tipo: 'solido',
          vertices: angulo.vertices.map(([x, y]) => [
            x * Math.cos(a) - y * Math.sin(a),
            x * Math.sin(a) + y * Math.cos(a),
          ]),
        },
      ],
      circulos: [],
    }).valores;
    expect(rel(rot.I1, v.I1)).toBeLessThan(1e-9);
    expect(rel(rot.I2, v.I2)).toBeLessThan(1e-9);
    expect(rel(rot.J, v.J)).toBeLessThan(1e-9);
  });

  it('valida contornos que se cruzan y área neta nula', () => {
    expect(() =>
      calcularSeccion({
        contornos: [
          {
            tipo: 'solido',
            vertices: [
              [0, 0],
              [10, 10],
              [10, 0],
              [0, 10],
            ],
          },
        ],
        circulos: [],
      }),
    ).toThrow(/se cruzan/);
    expect(() =>
      calcularSeccion({ contornos: [rect(0, 0, 10, 10), rect(0, 0, 10, 10, 'hueco')], circulos: [] }),
    ).toThrow(/área neta/);
  });

  it('rechaza huecos fuera de los sólidos y sólidos superpuestos; acepta figuras que solo se tocan', () => {
    expect(() =>
      calcularSeccion({ contornos: [rect(0, 0, 100, 100), rect(80, 20, 60, 40, 'hueco')], circulos: [] }),
    ).toThrow(/fuera de los sólidos/);
    expect(() =>
      calcularSeccion({
        contornos: [rect(0, 0, 100, 100)],
        circulos: [{ tipo: 'hueco', xc: 300, yc: 50, r: 10 }],
      }),
    ).toThrow(/fuera de los sólidos/);
    expect(() =>
      calcularSeccion({ contornos: [rect(0, 0, 100, 100), rect(50, 50, 100, 100)], circulos: [] }),
    ).toThrow(/se superponen/);
    expect(() =>
      calcularSeccion({ contornos: [rect(0, 0, 100, 100), rect(0, 0, 100, 100)], circulos: [] }),
    ).toThrow(/se superponen/);
    // Dos rectángulos que comparten un lado con un hueco que pasa de uno a otro: válido; A = 2·100² − 20·40
    const r = calcularSeccion({
      contornos: [rect(0, 0, 100, 100), rect(100, 0, 100, 100), rect(80, 40, 40, 20, 'hueco')],
      circulos: [{ tipo: 'hueco', xc: 50, yc: 50, r: 20 }],
    });
    expect(r.valores.A).toBeCloseTo(20000 - 800 - Math.PI * 400, 6);
    // Barra circular tangente a una platina: válido
    expect(() =>
      calcularSeccion({
        contornos: [rect(-50, 0, 100, 10)],
        circulos: [{ tipo: 'solido', xc: 0, yc: 20, r: 10 }],
      }),
    ).not.toThrow();
  });
});
