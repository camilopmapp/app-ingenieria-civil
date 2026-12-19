/**
 * Pruebas del módulo de losas en una dirección.
 * Los valores esperados se calculan a mano con las fórmulas cerradas de los textos (Nilson, "Diseño de
 * estructuras de concreto", 12.ª ed., cap. 12 "Losas"; McCormac, "Diseño de concreto reforzado", cap. 4),
 * no con la salida del programa. Página exacta de un ejemplo publicado: pendiente (ver PENDIENTES.md,
 * "sin verificación externa").
 */
import { describe, expect, it } from 'vitest';
import { calcularLosa, losaPorDefecto, type EntradaLosa } from './losa';

const maciza = (mod: Partial<EntradaLosa> = {}): EntradaLosa => ({
  ...losaPorDefecto,
  tipo: 'maciza',
  h: 150,
  recubrimiento: 20,
  barraInf: 4,
  barraSup: 4,
  barraTemp: 3,
  tramos: [{ L: 4000, qD: 2.0e-3, qL: 2.0e-3 }],
  apoyos: ['articulado', 'articulado'],
  anchoApoyos: [0, 0],
  pesoPropio: false,
  patronVivo: false,
  ...mod,
});

describe('Losa maciza simplemente apoyada', () => {
  // Franja de 1 m: wu = 1.2·2 + 1.6·2 = 5.6 kN/m; Mu = wu L²/8 = 5.6·16/8 = 11.2 kN·m (tolerancia 0.5 %).
  const r = calcularLosa(maciza());
  it('momento mayorado wL²/8', () => {
    expect(r.valores.tramos[0].MuPos / 1e6).toBeCloseTo(11.2, 1);
  });
  it('refuerzo por resistencia y separación', () => {
    // d = 150 − 20 − 12.7/2 = 123.65 mm. Mn = 11.2/0.9 = 12.444 kN·m.
    // As fy (d − As fy /(1.7 f'c b)) = Mn → As = 245.6 mm²/m (solución de la cuadrática, f'c = 21).
    // As,min = 0.0018·1000·150 = 270 mm²/m (C.10.5.4) → gobierna el mínimo.
    // s = 129·1000/270 = 477 mm → limitado por 3h = 450 y 450 mm, y por fisuración (C.10.6.4, fs = 2/3·420 = 280,
    // cc = 20): min(380 − 2.5·20, 300) = 300 mm → 300 mm.
    expect(r.valores.tramos[0].inf.As).toBeCloseTo(270, 0);
    expect(r.valores.tramos[0].inf.s).toBe(300);
  });
  it('cortante: Vu ≤ φVc sin estribos', () => {
    // Vu (en el eje, sin ancho de apoyo) a d: 5.6·(2 − 0.12365) = 10.51 kN; φVc = 0.75·0.17·√21·1000·123.65 = 72.2 kN.
    expect(r.valores.tramos[0].Vu / 1e3).toBeCloseTo(10.51, 1);
    expect(r.valores.tramos[0].phiVc / 1e3).toBeCloseTo(72.24, 1);
  });
  it('temperatura con barra No. 3: 0.0018·1000·150 = 270 mm²/m, s = 71·1000/270 = 262 → 260 mm', () => {
    expect(r.valores.temperatura.As).toBeCloseTo(270, 6);
    expect(r.valores.temperatura.s).toBe(260);
  });
  it('espesor mínimo ℓ/20 = 200 mm > 150: no cumple la tabla pero se verifican deflexiones', () => {
    expect(r.valores.tramos[0].hMin).toBeCloseTo(200, 6);
  });
});

describe('Losa maciza con momento alto: gobierna la resistencia', () => {
  // L = 4 m, qD = 5, qL = 5 kPa → wu = 14 kN/m; Mu = 28 kN·m. d = 123.65; Mn = 31.11 kN·m.
  // As: a = As·420/(0.85·21·1000) = 0.023529 As; 420 As (123.65 − 0.011765 As) = 31.11e6
  // → 4.941 As² − 51933 As + 31.111e6 = 0 → As = (51933 − √(51933² − 4·4.941·31.111e6))/(2·4.941) = 637.8 mm²/m.
  const r = calcularLosa(maciza({ tramos: [{ L: 4000, qD: 5e-3, qL: 5e-3 }] }));
  it('As por resistencia', () => {
    expect(r.valores.tramos[0].inf.As).toBeGreaterThan(636);
    expect(r.valores.tramos[0].inf.As).toBeLessThan(640);
    // s = 129·1000/637.8 = 202.3 → 200 mm
    expect(r.valores.tramos[0].inf.s).toBe(200);
  });
});

describe('Losa maciza continua de dos luces iguales', () => {
  // Dos luces de 4 m con carga uniforme en ambas: momento en el apoyo central = wL²/8 (Hibbeler, Análisis
  // estructural, tabla de vigas continuas). Con patrones de C.8.11.2 el máximo negativo ocurre con viva en
  // ambos vanos: Mu = 5.6·16/8 = 11.2 kN·m (apoyo de ancho 0, momento en el eje).
  const r = calcularLosa(
    maciza({
      tramos: [
        { L: 4000, qD: 2e-3, qL: 2e-3 },
        { L: 4000, qD: 2e-3, qL: 2e-3 },
      ],
      apoyos: ['articulado', 'articulado', 'articulado'],
      anchoApoyos: [0, 0, 0],
      patronVivo: true,
    }),
  );
  it('momento negativo en el apoyo central', () => {
    expect(r.valores.apoyos[1].Mu / 1e6).toBeCloseTo(11.2, 1);
  });
  it('momento positivo máximo con viva en un solo vano', () => {
    // Viva en un vano: M+ máx = (por superposición) D en ambos (0.0703 wD L²) + L en un vano (0.0957 wL L²).
    // 1.2·2·16·0.0703 + 1.6·2·16·0.0957 = 2.700 + 4.900 = 7.60 kN·m.
    expect(r.valores.tramos[0].MuPos / 1e6).toBeCloseTo(7.6, 1);
  });
  it('reacción central mayorada 1.25 wu L por metro de losa', () => {
    // 1.25·5.6·4 = 28 kN/m
    expect(r.valores.reaccionesMax[1]).toBeCloseTo(28, 0);
  });
});

describe('Losa aligerada (nervada)', () => {
  const base: EntradaLosa = {
    ...losaPorDefecto,
    tipo: 'aligerada',
    h: 350,
    bw: 100,
    sNervios: 700,
    hf: 50,
    recubrimiento: 20,
    tramos: [{ L: 5000, qD: 3e-3, qL: 2e-3 }],
    apoyos: ['articulado', 'articulado'],
    anchoApoyos: [0, 0],
    pesoPropio: false,
    patronVivo: false,
  };
  const r = calcularLosa(base);
  it('carga por nervio y momento: wu = (1.2·3 + 1.6·2)·0.7 = 4.76 kN/m; Mu = 4.76·25/8 = 14.875 kN·m', () => {
    expect(r.valores.tramos[0].MuPos / 1e6).toBeCloseTo(14.875, 2);
  });
  it('Vc incrementado 10 % (C.8.13.8): φVc = 0.75·1.1·0.17·√21·100·d', () => {
    const d = 350 - 20 - 12.7 / 2;
    expect(r.valores.tramos[0].phiVc).toBeCloseTo(0.75 * 1.1 * 0.17 * Math.sqrt(21) * 100 * d, 3);
  });
  it('geometría C.8.13: separación ≤ 2.5h = 875 mm cumple; loseta 50 ≥ 45 cumple', () => {
    const v = r.verificaciones;
    expect(v.find((x) => x.descripcion.startsWith('Separación entre nervios'))?.cumple).toBe(true);
    expect(v.find((x) => x.descripcion.startsWith('Espesor de la loseta'))?.cumple).toBe(true);
  });
  it('riostras: ℓn = 5000, máx. min(10h, 4 m) = 3500 → 1 vigueta transversal', () => {
    expect(r.valores.tramos[0].riostras).toBe(1);
  });
  it('nervio demasiado esbelto y separación excesiva no cumplen', () => {
    const m = calcularLosa({ ...base, bw: 60, sNervios: 1300 });
    const v = m.verificaciones;
    expect(v.find((x) => x.descripcion.startsWith('Ancho del nervio'))?.cumple).toBe(false);
    expect(v.find((x) => x.descripcion.startsWith('Altura del nervio'))?.cumple).toBe(false);
    expect(v.find((x) => x.descripcion.startsWith('Separación entre nervios'))?.cumple).toBe(false);
  });
  // γ = 2400 kg/m³ (Tabla B.3.2-1) · 9.8 m/s² = 23.52 kN/m³.
  it('peso propio: 23.52 kN/m³·(0.7·0.05 + 0.1·0.3)/0.7 = 2.184 kN/m²', () => {
    const p = calcularLosa({ ...base, pesoPropio: true });
    expect(p.valores.pesoPropio * 1e3).toBeCloseTo(2.184, 2);
  });
});

// Revisión adversarial fase 1: ΔL con la viva en vanos alternos (C.8.11.2) es mayor que con todos los vanos
// cargados en una losa continua de dos luces iguales (por continuidad, cargar el vano vecino reduce la flecha).
describe('losa — patrón de carga viva en deflexiones', () => {
  it('la flecha con patrón supera la flecha con viva en todos los vanos', () => {
    const e = { ...losaPorDefecto, casoDeflexion: 'entrepisoSinElementos' as const };
    const conPatron = calcularLosa({ ...e, patronVivo: true }).valores.tramos[0].deflexion;
    const sinPatron = calcularLosa({ ...e, patronVivo: false }).valores.tramos[0].deflexion;
    expect(conPatron).toBeGreaterThan(sinPatron * 1.05);
  });
});
