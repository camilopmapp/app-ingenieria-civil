/**
 * Pruebas del espectro NSR-10 y de la fuerza horizontal equivalente.
 * - Apéndice A-4 contra la Tabla A.2.3-2 (capitales), NSR-10 pág. A-15: fuente independiente de la tabla A-4.
 * - Espectro y FHE: ecuaciones A.2.6-1 a A.2.6-4, A.4.2-2, A.4.2-3, A.4.3-1 a A.4.3-3 evaluadas a mano.
 * Ejemplo resuelto publicado con página: pendiente (PENDIENTES.md, "sin verificación externa").
 */
import { describe, expect, it } from 'vitest';
import { MUNICIPIOS_A4 } from '../../norma/nsr10/municipios';
import {
  aceleracionEspectral,
  calcularEspectro,
  espectroPorDefecto,
  interpolarTabla,
  periodosEspectro,
} from './espectro';
import { TABLA_FA, TABLA_FV } from '../../norma/nsr10/sismo';

// Tabla A.2.3-2 (Decreto 926/2010, pág. A-15): ciudad, código DANE, Aa, Av.
const CAPITALES: [string, string, number, number][] = [
  ['Arauca', '81001', 0.15, 0.15],
  ['Armenia', '63001', 0.25, 0.25],
  ['Barranquilla', '08001', 0.1, 0.1],
  ['Bogotá', '11001', 0.15, 0.2],
  ['Bucaramanga', '68001', 0.25, 0.25],
  ['Cali', '76001', 0.25, 0.25],
  ['Cartagena', '13001', 0.1, 0.1],
  ['Cúcuta', '54001', 0.35, 0.3],
  ['Florencia', '18001', 0.2, 0.15],
  ['Ibagué', '73001', 0.2, 0.2],
  ['Leticia', '91001', 0.05, 0.05],
  ['Manizales', '17001', 0.25, 0.25],
  ['Medellín', '05001', 0.15, 0.2],
  ['Mitú', '97001', 0.05, 0.05],
  ['Mocoa', '86001', 0.3, 0.25],
  ['Montería', '23001', 0.1, 0.15],
  ['Neiva', '41001', 0.25, 0.25],
  ['Pasto', '52001', 0.25, 0.25],
  ['Pereira', '66001', 0.25, 0.25],
  ['Popayán', '19001', 0.25, 0.2],
  ['Puerto Carreño', '99001', 0.05, 0.05],
  ['Puerto Inírida', '94001', 0.05, 0.05],
  ['Quibdó', '27001', 0.35, 0.35],
  ['Riohacha', '44001', 0.1, 0.15],
  ['San Andrés', '88001', 0.1, 0.1],
  ['Santa Marta', '47001', 0.15, 0.1],
  ['San José del Guaviare', '95001', 0.05, 0.05],
  ['Sincelejo', '70001', 0.1, 0.15],
  ['Tunja', '15001', 0.2, 0.2],
  ['Valledupar', '20001', 0.1, 0.1],
  ['Villavicencio', '50001', 0.35, 0.3],
  ['Yopal', '85001', 0.3, 0.2],
];

describe('Apéndice A-4 contra la Tabla A.2.3-2', () => {
  it.each(CAPITALES)('%s', (_nombre, codigo, Aa, Av) => {
    const m = MUNICIPIOS_A4.find((x) => x.codigo === codigo);
    expect(m).toBeDefined();
    expect(m!.Aa).toBe(Aa);
    expect(m!.Av).toBe(Av);
  });
  it('códigos DANE únicos', () => {
    expect(new Set(MUNICIPIOS_A4.map((m) => m.codigo)).size).toBe(MUNICIPIOS_A4.length);
  });
});

describe('Coeficientes de sitio', () => {
  it('interpolación lineal (A.2.4.5.5 y A.2.4.5.6): perfil D, Aa = 0.25 → Fa = 1.3; Av = 0.20 → Fv = 2.0', () => {
    expect(interpolarTabla(TABLA_FA.D, 0.25)).toBeCloseTo(1.3, 10);
    expect(interpolarTabla(TABLA_FV.D, 0.2)).toBeCloseTo(2.0, 10);
  });
  it('extremos: Aa ≤ 0.1 y ≥ 0.5', () => {
    expect(interpolarTabla(TABLA_FA.E, 0.05)).toBe(2.5);
    expect(interpolarTabla(TABLA_FV.C, 0.6)).toBe(1.3);
  });
});

describe('Espectro de Popayán, perfil D, grupo I', () => {
  const p = { Aa: 0.25, Av: 0.2, Fa: 1.3, Fv: 2.0, I: 1 };
  it('TC = 0.48·0.2·2/(0.25·1.3) = 0.5908 s; TL = 4.8 s; T0 = 0.1231 s', () => {
    const t = periodosEspectro(p);
    expect(t.TC).toBeCloseTo(0.59077, 4);
    expect(t.TL).toBeCloseTo(4.8, 10);
    expect(t.T0).toBeCloseTo(0.12308, 4);
  });
  it('meseta 2.5·0.25·1.3 = 0.8125; rama 1.2AvFvI/T; rama 1.2AvFvTLI/T²', () => {
    expect(aceleracionEspectral(p, 0.3)).toBeCloseTo(0.8125, 10);
    expect(aceleracionEspectral(p, 2)).toBeCloseTo(0.24, 10);
    expect(aceleracionEspectral(p, 6)).toBeCloseTo((1.2 * 0.4 * 4.8) / 36, 10);
    expect(aceleracionEspectral(p, 0, true)).toBeCloseTo(0.8125 * 0.4, 10);
  });
  it('FHE del ejemplo por defecto: Ta = 0.047·15^0.9, Vs = 0.8125·8500 kN', () => {
    const r = calcularEspectro(espectroPorDefecto);
    const Ta = 0.047 * 15 ** 0.9;
    expect(r.valores.Ta).toBeCloseTo(Ta, 6);
    expect(r.valores.Cu).toBeCloseTo(1.27, 10);
    expect(r.valores.Vs / 1e3).toBeCloseTo(0.8125 * 8500, 3);
    expect(r.valores.k).toBeCloseTo(0.75 + 0.5 * Ta, 10);
    expect(r.valores.fuerzas[0].cortante).toBeCloseTo(r.valores.Vs, 3);
  });
});

describe('Distribución en altura', () => {
  it('k = 1, pesos iguales en 3, 6 y 9 m: Cvx = 1/6, 2/6, 3/6', () => {
    const r = calcularEspectro({
      ...espectroPorDefecto,
      metodoPeriodo: 'analisis',
      Tanalisis: 0.3,
      pisos: [
        { altura: 3000, peso: 1000e3 },
        { altura: 3000, peso: 1000e3 },
        { altura: 3000, peso: 1000e3 },
      ],
    });
    expect(r.valores.k).toBe(1);
    expect(r.valores.fuerzas.map((f) => f.Cvx)).toEqual(
      [1 / 6, 2 / 6, 3 / 6].map((x) => expect.closeTo(x, 10)),
    );
    // Momento de vuelco en la base: Σ Fx hx = Vs (1/6·3 + 2/6·6 + 3/6·9) m = 7 m · Vs
    expect(r.valores.fuerzas[0].momento).toBeCloseTo(7000 * r.valores.Vs, -3);
  });
  it('período del análisis limitado a CuTa', () => {
    const r = calcularEspectro({ ...espectroPorDefecto, metodoPeriodo: 'analisis', Tanalisis: 3 });
    expect(r.valores.T).toBeCloseTo(r.valores.Cu * r.valores.Ta, 10);
  });
});

describe('Supía bloqueado (Decreto 1711 de 2021 sin anexo técnico)', () => {
  it('lanza un error claro', () => {
    expect(() => calcularEspectro({ ...espectroPorDefecto, municipio: '17777' })).toThrow();
  });
});
