/**
 * Losa plana por el método de diseño directo (NSR-10 C.13.6).
 * Los valores esperados se calculan dentro de cada prueba a partir de los coeficientes leídos de la norma
 * (C.13.6.3.2, C.13.6.3.3, C.13.6.4, Tabla C.9.5(c)) y de la definición del momento polar Jc de la sección crítica
 * integrada numéricamente sobre las caras. Falta contrastar con un ejemplo resuelto publicado (PENDIENTES.md).
 * Tolerancia: 1e-6 relativa salvo indicación.
 */
import { describe, expect, it } from 'vitest';
import { PUNZONAMIENTO } from '../../norma/nsr10/concreto';
import {
  calcularLosaPlana,
  fraccionNegativoExterior,
  jcInterior,
  losaPlanaPorDefecto,
  seccionBorde,
  type EntradaLosaPlana,
} from './losaPlana';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const base: EntradaLosaPlana = { ...losaPlanaPorDefecto, pesoPropio: false, qD: 4e-3, qL: 2e-3 };

describe('Losa plana: momentos (C.13.6.2 a C.13.6.4)', () => {
  it('vano final sin viga de borde: 0.26 / 0.52 / 0.70 Mo y franjas 100 % / 60 % / 75 %', () => {
    const r = calcularLosaPlana(base);
    const v = r.valores;
    const qu = Math.max(1.2 * 4e-3 + 1.6 * 2e-3, 1.4 * 4e-3);
    const ln = 6000 - 400;
    const Mo = (qu * 5500 * ln ** 2) / 8;
    expect(rel(v.Mo, Mo)).toBeLessThan(1e-9);
    const [ext, pos, int] = v.franjas;
    expect(rel(ext.M, 0.26 * Mo)).toBeLessThan(1e-9);
    expect(rel(pos.M, 0.52 * Mo)).toBeLessThan(1e-9);
    expect(rel(int.M, 0.7 * Mo)).toBeLessThan(1e-9);
    expect(ext.fraccionColumna).toBe(1);
    expect(pos.fraccionColumna).toBe(0.6);
    expect(int.fraccionColumna).toBe(0.75);
    // Franja de columnas: 2·0.25·min(ℓ1, ℓ2) = 2750 mm; la suma de franjas reproduce el momento total
    expect(v.anchoColumna).toBeCloseTo(2750, 9);
    for (const f of v.franjas)
      expect(rel((f.mColumna * v.anchoColumna + f.mCentral * v.anchoCentral) / 1000, f.M)).toBeLessThan(1e-9);
  });

  it('vano interior: 0.65 / 0.35 Mo; ℓn no menor que 0.65ℓ1', () => {
    const r = calcularLosaPlana({ ...base, vano: 'interior', l1: 3000, c1: 1100, c2: 400 });
    const v = r.valores;
    expect(v.ln).toBeCloseTo(0.65 * 3000, 9); // 3000 − 1100 = 1900 < 1950
    const [neg1, pos, neg2] = v.franjas;
    expect(rel(neg1.M, 0.65 * v.Mo)).toBeLessThan(1e-9);
    expect(rel(pos.M, 0.35 * v.Mo)).toBeLessThan(1e-9);
    expect(rel(neg2.M, 0.65 * v.Mo)).toBeLessThan(1e-9);
  });

  it('viga de borde: 0.30 / 0.50 / 0.70 Mo y negativo exterior interpolado en βt (100 % → 75 % en 2.5)', () => {
    expect(fraccionNegativoExterior(0)).toBe(1);
    expect(fraccionNegativoExterior(1.25)).toBeCloseTo(0.875, 12);
    expect(fraccionNegativoExterior(4)).toBe(0.75);
    const v = calcularLosaPlana({ ...base, bordeExterior: 'conVigaBorde', betaT: 1 }).valores;
    expect(rel(v.franjas[0].M, 0.3 * v.Mo)).toBeLessThan(1e-9);
    expect(rel(v.franjas[1].M, 0.5 * v.Mo)).toBeLessThan(1e-9);
    expect(v.franjas[0].fraccionColumna).toBeCloseTo(1 - 0.25 / 2.5, 12);
    // Borde no restringido: sin negativo exterior y 0.63 Mo positivo
    const w = calcularLosaPlana({ ...base, bordeExterior: 'noRestringido' }).valores;
    expect(w.franjas[0].M).toBe(0);
    expect(rel(w.franjas[1].M, 0.63 * w.Mo)).toBeLessThan(1e-9);
    expect(rel(w.franjas[2].M, 0.75 * w.Mo)).toBeLessThan(1e-9);
  });
});

describe('Losa plana: espesor mínimo (Tabla C.9.5(c))', () => {
  it('panel exterior sin viga de borde fy 420: ℓn/30; interior fy 350: ℓn/34.5; mínimo 125 mm', () => {
    const v = calcularLosaPlana(base).valores;
    expect(v.hMin).toBeCloseTo((6000 - 400) / 30, 9);
    const w = calcularLosaPlana({ ...base, vano: 'interior', fy: 350 }).valores;
    expect(w.hMin).toBeCloseTo((6000 - 400) / 34.5, 9);
    const p = calcularLosaPlana({ ...base, l1: 3000, l2: 3000, vano: 'interior', h: 130 }).valores;
    expect(p.hMin).toBe(125);
    // Con ábacos: interior fy 420 → ℓn/36 y mínimo 100 mm
    const a = calcularLosaPlana({ ...base, vano: 'interior', abaco: true }).valores;
    expect(a.hMin).toBeCloseTo((6000 - 400) / 36, 9);
  });
  it('espesor insuficiente y ábaco corto se reportan como incumplimientos', () => {
    const r = calcularLosaPlana({ ...base, h: 150, abaco: true, abacoA1: 1500, abacoH: 20 });
    const falla = r.verificaciones.filter((x) => !x.cumple).map((x) => x.descripcion);
    expect(falla.some((d) => d.includes('Espesor h'))).toBe(true);
    expect(falla.some((d) => d.includes('proyección'))).toBe(true);
    expect(falla.some((d) => d.includes('ℓ1/6'))).toBe(true);
  });
});

/** Jc por integración numérica sobre las caras de la sección crítica (tira de espesor d). */
function jcNumerico(
  caras: { x0: number; x1: number; perpendicular: boolean }[],
  d: number,
  xc: number,
): number {
  let J = 0;
  const N = 4000;
  for (const c of caras) {
    if (c.perpendicular) {
      // Cara perpendicular al eje de giro: se integra x² dA y se suma su torsión b·d³/12
      const L = c.x1 - c.x0;
      for (let k = 0; k < N; k++) {
        const x = c.x0 + ((k + 0.5) * L) / N - xc;
        J += x ** 2 * d * (L / N);
      }
      J += (L * d ** 3) / 12;
    } else {
      // Cara paralela al eje (longitud en x0 = largo, x1 = posición)
      J += c.x0 * d * (c.x1 - xc) ** 2;
    }
  }
  return J;
}

describe('Losa plana: punzonamiento (C.11.11)', () => {
  it('Jc interior y de borde coinciden con la integración numérica de las caras', () => {
    const [b1, b2, d] = [580, 640, 180];
    const ji = jcNumerico(
      [
        { x0: -b1 / 2, x1: b1 / 2, perpendicular: true },
        { x0: -b1 / 2, x1: b1 / 2, perpendicular: true },
        { x0: b2, x1: -b1 / 2, perpendicular: false },
        { x0: b2, x1: b1 / 2, perpendicular: false },
      ],
      d,
      0,
    );
    expect(rel(jcInterior(b1, b2, d), ji)).toBeLessThan(1e-6);
    // Borde: dos caras de largo b1 desde el borde (x = 0) y una cara de largo b2 en x = b1
    const xc = (2 * b1 * (b1 / 2) + b2 * b1) / (2 * b1 + b2);
    const s = seccionBorde(b1, b2, d);
    expect(rel(s.cAB, b1 - xc)).toBeLessThan(1e-12);
    const jb = jcNumerico(
      [
        { x0: 0, x1: b1, perpendicular: true },
        { x0: 0, x1: b1, perpendicular: true },
        { x0: b2, x1: b1, perpendicular: false },
      ],
      d,
      xc,
    );
    expect(rel(s.Jc, jb)).toBeLessThan(1e-6);
  });

  it('columna interior: Vu = qu(ℓ1ℓ2 − b1b2), γv y φvc según C.11-31 a C.11-33', () => {
    const v = calcularLosaPlana({ ...base, vano: 'interior' }).valores;
    const p = v.punzonamiento[0];
    const d = 220 - 20 - 12.7; // barra n.º 4
    expect(p.d).toBeCloseTo(d, 9);
    const b1 = 400 + d;
    const qu = Math.max(1.2 * 4e-3 + 1.6 * 2e-3, 1.4 * 4e-3);
    expect(rel(p.Vu, qu * (6000 * 5500 - b1 * b1))).toBeLessThan(1e-9);
    const gv = 1 - 1 / (1 + (2 / 3) * Math.sqrt(1));
    expect(p.gammaV).toBeCloseTo(gv, 12);
    const b0 = 4 * b1;
    const vc =
      Math.min(PUNZONAMIENTO.coefA * 3, PUNZONAMIENTO.coefB * ((40 * d) / b0 + 2), PUNZONAMIENTO.coefC) *
      Math.sqrt(28);
    expect(rel(p.phiVc, 0.75 * vc)).toBeLessThan(1e-9);
    const Mu = 0.07 * 0.5 * 1.6 * 2e-3 * 5500 * (6000 - 400) ** 2;
    const vu = p.Vu / (b0 * d) + (gv * Mu * (b1 / 2)) / jcInterior(b1, b1, d);
    expect(rel(p.vu, vu)).toBeLessThan(1e-9);
  });

  it('columna de borde con Mu = 0.3 Mo; con ábaco se revisan también los bordes del ábaco', () => {
    const v = calcularLosaPlana(base).valores;
    const borde = v.punzonamiento.find((p) => p.ubicacion === 'borde')!;
    expect(rel(borde.Mu, 0.3 * v.Mo)).toBeLessThan(1e-9);
    expect(borde.b0).toBeCloseTo(2 * (400 + borde.d / 2) + (400 + borde.d), 9);
    const a = calcularLosaPlana({ ...base, abaco: true }).valores;
    expect(a.punzonamiento).toHaveLength(4);
    expect(a.punzonamiento[0].d).toBeCloseTo(v.punzonamiento[0].d + 60, 9);
  });

  it('valida entradas fuera de rango', () => {
    expect(() => calcularLosaPlana({ ...base, fy: 240 })).toThrow(/fy/);
    expect(() => calcularLosaPlana({ ...base, c1: 3500 })).toThrow(/media luz/);
  });
});
