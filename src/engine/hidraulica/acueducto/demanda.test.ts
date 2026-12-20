/**
 * Pruebas de los módulos 5.27 y 5.29 (demanda y tanque de acueducto). Los valores normativos se contrastan con el
 * texto de la Res. 330 de 2017 compilada con la Res. 799 de 2021 (arts. 40, 43, 44, 47 y 81). La proyección de
 * población y la curva de masa se calculan a mano en la prueba (sin verificación externa, ver PENDIENTES).
 */
import { describe, expect, it } from 'vitest';
import { dotacionNetaMaxima, limitesK } from '../../norma/ras/acueducto';
import { ErrorEntrada } from '../../validacion';
import { calcularDemanda, proyectar, regulacion, type EntradaDemanda } from './demanda';

const uniforme = Array(24).fill(100 / 24);
const base: EntradaDemanda = {
  metodo: 'dada',
  censos: [
    { anio: 2005, poblacion: 10000 },
    { anio: 2018, poblacion: 13000 },
  ],
  anioInicial: 2025,
  periodo: 25,
  poblacionDada: 10000,
  altitud: 1760,
  dotacionNeta: 120,
  perdidas: 0.25,
  K1: 1.3,
  K2: 1.6,
  horasBombeo: 24,
  riesgoIncendio: 'alto',
  consumoHorario: uniforme,
  inicioBombeo: 0,
};

describe('Acueducto: demanda y tanque (RAS)', () => {
  it('Res. 330/2017 art. 43, Tabla 1: dotación neta máxima 120 / 130 / 140 L/hab·día; art. 47: K1 y K2', () => {
    expect(dotacionNetaMaxima(2600)).toBe(120);
    expect(dotacionNetaMaxima(2000)).toBe(130);
    expect(dotacionNetaMaxima(1000)).toBe(130);
    expect(dotacionNetaMaxima(999)).toBe(140);
    expect(limitesK(12500)).toEqual({ K1: 1.3, K2: 1.6 });
    expect(limitesK(12501)).toEqual({ K1: 1.2, K2: 1.5 });
  });

  it('dotación bruta (art. 44) y caudales Qmd, QMD, QMH a mano', () => {
    const r = calcularDemanda(base);
    expect(r.valores.dotacionBruta).toBeCloseTo(160, 10);
    expect(r.valores.Qmd * 1000).toBeCloseTo((10000 * 160) / 86400, 10);
    expect(r.valores.QMD * 1000).toBeCloseTo((1.3 * 10000 * 160) / 86400, 10);
    expect(r.valores.QMH * 1000).toBeCloseTo((1.6 * 1.3 * 10000 * 160) / 86400, 10);
    expect(r.valores.componentes[0].Q).toBeCloseTo(2 * r.valores.QMD, 12);
    expect(r.verificaciones.every((v) => v.cumple)).toBe(true);
  });

  it('incumplimientos: dotación sobre la máxima, pérdidas > 25 %, K1 > 1,2 con más de 12 500 hab', () => {
    const r = calcularDemanda({ ...base, dotacionNeta: 135, perdidas: 0.3, poblacionDada: 20000 });
    const no = r.verificaciones.filter((v) => !v.cumple).map((v) => v.descripcion);
    expect(no.some((d) => d.startsWith('Dotación neta'))).toBe(true);
    expect(no.some((d) => d.startsWith('Pérdidas'))).toBe(true);
    expect(no.some((d) => d.startsWith('K1'))).toBe(true);
    expect(no.some((d) => d.startsWith('K2'))).toBe(true);
  });

  it('proyección de población: aritmético, geométrico y exponencial a mano', () => {
    const p = proyectar(base.censos, 2050);
    expect(p[0].poblacion).toBeCloseTo(13000 + (3000 / 13) * 32, 6);
    expect(p[1].poblacion).toBeCloseTo(13000 * 1.3 ** (32 / 13), 6);
    expect(p[2].poblacion).toBeCloseTo(13000 * Math.exp((Math.log(1.3) / 13) * 32), 6);
    // Geométrico y exponencial coinciden con un solo par de censos.
    expect(p[1].poblacion).toBeCloseTo(p[2].poblacion, 6);
    const r = calcularDemanda({ ...base, metodo: 'aritmetico' });
    expect(r.valores.poblacion).toBe(Math.ceil(13000 + (3000 / 13) * 32));
  });

  it('curva de masa: bombeo de 12 h (6 a 18 h) con consumo uniforme → regulación del 50 % del volumen diario', () => {
    const r = regulacion(uniforme, 12, 6);
    expect(r.pct).toBeCloseTo(50, 10);
    expect(regulacion(uniforme, 24, 0).pct).toBeCloseTo(0, 10);
    // Bombeo nocturno que cruza la medianoche: 20 h a 8 h.
    expect(regulacion(uniforme, 12, 20).pct).toBeCloseTo(50, 10);
  });

  it('tanque (art. 81): máx(1/3 Vd, regulación) × (1 + 25 %) con riesgo alto; aducción con bombeo QMD·24/h', () => {
    const r = calcularDemanda({ ...base, horasBombeo: 12, inicioBombeo: 6 });
    const Vd = r.valores.QMD * 86400;
    expect(r.valores.volumenAlmacenamiento).toBeCloseTo(Vd / 3, 8);
    expect(r.valores.volumenRegulacion).toBeCloseTo(Vd / 2, 8);
    expect(r.valores.volumenTanque).toBeCloseTo((Vd / 2) * 1.25, 8);
    expect(r.valores.componentes[3].Q).toBeCloseTo(2 * r.valores.QMD, 12);
    const s = calcularDemanda({ ...base, riesgoIncendio: 'bajo' });
    expect(s.valores.volumenTanque).toBeCloseTo((s.valores.QMD * 86400 * 1.15) / 3, 8);
  });

  it('valida entradas', () => {
    expect(() => calcularDemanda({ ...base, metodo: 'geometrico', censos: [base.censos[0]] })).toThrow(
      ErrorEntrada,
    );
    expect(() => calcularDemanda({ ...base, consumoHorario: [1, 2] })).toThrow(ErrorEntrada);
  });
});
