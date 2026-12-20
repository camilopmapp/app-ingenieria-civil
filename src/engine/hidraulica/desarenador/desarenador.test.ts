/**
 * Pruebas del módulo 5.17 (desarenador). Valores del art. 55 de la Res. 330/2017 contrastados con el texto; propiedades
 * del agua contra la tabla de White, Mecánica de fluidos, tabla A.1 (tol. 1 %); asentamiento y dimensiones a mano.
 */
import { describe, expect, it } from 'vitest';
import { ErrorEntrada } from '../../validacion';
import {
  calcularDesarenador,
  densidadAgua,
  velocidadAsentamiento,
  viscosidadDinamica,
  type EntradaDesarenador,
} from './desarenador';

const g = 9.80665;
const base: EntradaDesarenador = {
  modo: 'disenar',
  Q: 0.03,
  T: 18,
  d: 0.1e-3,
  Ss: 2.65,
  H: 1.5,
  relacionLB: 4,
  factorHazen: 3,
  L: 6,
  B: 1.5,
  modulos: 1,
};

describe('Desarenador (RAS art. 55)', () => {
  it('propiedades del agua: μ(10 °C) = 1,307, μ(20 °C) = 1,005 mPa·s; ρ(20 °C) = 998 kg/m³ (White, tabla A.1; tol. 1 %)', () => {
    expect(Math.abs(viscosidadDinamica(10) / 1.307e-3 - 1)).toBeLessThan(0.01);
    expect(Math.abs(viscosidadDinamica(20) / 1.005e-3 - 1)).toBeLessThan(0.01);
    expect(Math.abs(densidadAgua(20) / 998 - 1)).toBeLessThan(0.001);
    expect(densidadAgua(4)).toBeCloseTo(1000, 0);
  });

  it('Stokes a mano para arena fina y coeficiente de arrastre consistente en transición', () => {
    const nu = 1.1e-6;
    const s = velocidadAsentamiento(0.05e-3, 2.65, nu);
    expect(s.regimen).toBe('laminar');
    expect(s.Vs).toBeCloseTo((g * 1.65 * 0.05e-3 ** 2) / (18 * nu), 12);
    const tr = velocidadAsentamiento(0.5e-3, 2.65, nu);
    expect(tr.regimen).toBe('transición');
    const CD = 24 / tr.Re + 3 / Math.sqrt(tr.Re) + 0.34;
    expect(tr.Vs).toBeCloseTo(Math.sqrt((4 * g * 1.65 * 0.5e-3) / (3 * CD)), 8);
    // En transición la velocidad es menor que la de Stokes extrapolada.
    expect(tr.Vs).toBeLessThan((g * 1.65 * 0.5e-3 ** 2) / (18 * nu));
  });

  it('diseño: θ = máx(a·t, 20 min), V = Qθ, B = √(V/H/(L/B)); cumple el art. 55', () => {
    const r = calcularDesarenador(base);
    const v = r.valores;
    const th = Math.max(3 * (1.5 / v.Vs), 1200);
    expect(v.theta).toBeCloseTo(th, 6);
    expect(v.B).toBeCloseTo(Math.sqrt((0.03 * th) / 1.5 / 4), 8);
    expect(v.L).toBeCloseTo(4 * v.B, 8);
    expect(v.Vh).toBeCloseTo(0.03 / (v.B * 1.5), 10);
    expect(r.verificaciones.every((x) => x.cumple)).toBe(true);
  });

  it('revisión de un desarenador pequeño: retención < 20 min y Vh/Vs ≥ 20 no cumplen', () => {
    const r = calcularDesarenador({ ...base, modo: 'revisar', Q: 0.2, L: 4, B: 1, H: 1 });
    expect(r.valores.theta).toBeCloseTo(20, 8);
    const no = r.verificaciones.filter((x) => !x.cumple).map((x) => x.descripcion);
    expect(no.some((d) => d.startsWith('Tiempo de retención'))).toBe(true);
    expect(no.some((d) => d.startsWith('Relación Vh/Vs'))).toBe(true);
    expect(no.some((d) => d.startsWith('Carga superficial'))).toBe(true);
    // Partícula de diseño mayor que 0,1 mm no cumple.
    expect(calcularDesarenador({ ...base, d: 0.2e-3 }).verificaciones[0].cumple).toBe(false);
  });

  it('valida entradas', () => {
    expect(() => calcularDesarenador({ ...base, T: 60 })).toThrow(ErrorEntrada);
    expect(() => calcularDesarenador({ ...base, modo: 'revisar', L: 0 })).toThrow(ErrorEntrada);
  });
});
