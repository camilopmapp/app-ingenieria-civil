/**
 * Vigas sismorresistentes DMO y DES (NSR-10 C.21.3.3, C.21.3.4, C.21.5).
 * Mn y Mpr se contrastan con la solución cerrada de la sección doblemente reforzada (cuadrática en c, acero a
 * compresión elástico; procedimiento de Nilson, "Diseño de estructuras de concreto", cap. 3, y McCormac, cap. 5;
 * páginas por confirmar) y los límites con los numerales de la norma. Falta un ejemplo resuelto publicado de viga
 * DES con Mpr (PENDIENTES.md). Tolerancia 1e-4 relativa (la bisección del motor converge a 1e-9 de h).
 */
import { describe, expect, it } from 'vitest';
import { calcularVigaSismica, vigaSismicaPorDefecto, type EntradaVigaSismica } from './vigaSismica';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

/** Mn de sección rectangular con As' elástico (se comprueba la hipótesis). */
function mnCerrado(b: number, As: number, Asp: number, d: number, dp: number, fc: number, fy: number) {
  const beta1 = 0.85; // f'c ≤ 28 MPa (C.10.2.7.3)
  const A = 0.85 * fc * b * beta1;
  const resolver = (desplazado: boolean) => {
    const B = 600 * Asp - (desplazado ? 0.85 * fc * Asp : 0) - As * fy;
    const C = -600 * Asp * dp;
    return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  };
  // Si As' queda dentro del bloque comprimido se descuenta el concreto desplazado; si c < d', As' trabaja a tracción.
  let c = resolver(true);
  let fsp = (600 * (c - dp)) / c;
  let desc = 0.85 * fc;
  if (fsp <= 0) {
    c = resolver(false);
    fsp = (600 * (c - dp)) / c;
    desc = 0;
  }
  expect(Math.abs(fsp)).toBeLessThan(fy); // hipótesis: As' elástico
  const a = beta1 * c;
  const Cc = 0.85 * fc * b * a;
  const Cs = Asp * (fsp - desc);
  expect(rel(Cc + Cs, As * fy)).toBeLessThan(1e-12);
  return Cc * (d - a / 2) + Cs * (d - dp);
}

const base = vigaSismicaPorDefecto;
const d = 500 - 40 - 9.5 - 19.1 / 2;
const dp = 40 + 9.5 + 19.1 / 2;

describe('Vigas sismorresistentes', () => {
  it('Mn y Mpr de la cara: solución cerrada de la sección doblemente reforzada', () => {
    const r = calcularVigaSismica(base);
    const s = r.valores.secciones[0];
    expect(r.valores.d).toBeCloseTo(d, 9);
    const AsSup = 4 * 284;
    const AsInf = 3 * 199;
    expect(rel(s.MnNeg, mnCerrado(300, AsSup, AsInf, d, dp, 28, 420))).toBeLessThan(1e-4);
    expect(rel(s.MprNeg, mnCerrado(300, AsSup, AsInf, d, dp, 28, 1.25 * 420))).toBeLessThan(1e-4);
    expect(rel(s.MnPos, mnCerrado(300, AsInf, AsSup, d, dp, 28, 420))).toBeLessThan(2e-4);
  });

  it('DES: Ve = (Mpr⁻ + Mpr⁺)/ℓn + wu ℓn/2 con wu = 1.2D + 1.0L; Vc = 0 si el sismo domina', () => {
    const r = calcularVigaSismica(base);
    const [iz, , de] = r.valores.secciones;
    const Vpr = Math.max(iz.MprNeg + de.MprPos, iz.MprPos + de.MprNeg) / 5500;
    const wu = 1.2 * 20 + 1.0 * 8;
    expect(r.valores.wu).toBeCloseTo(wu, 12);
    expect(rel(r.valores.Ve, Vpr + (wu * 5500) / 2)).toBeLessThan(1e-12);
    expect(r.valores.vc0).toBe(Vpr >= 0.5 * r.valores.Ve);
    expect(r.valores.phiCortante).toBe(0.75);
    // 0.5L reduce la carga (B.2.4.2.1)
    const r2 = calcularVigaSismica({ ...base, reducirL: true });
    expect(r2.valores.wu).toBeCloseTo(1.2 * 20 + 0.5 * 8, 12);
  });

  it('separación máxima en la zona confinada: DES min(d/4, 6db, 150); DMO min(d/4, 8db, 24dbe, 300)', () => {
    // Barras longitudinales menores n.º 5 (15.9 mm): DES 6·15.9 = 95.4 mm → 75 mm al redondear a 25
    const r = calcularVigaSismica({ ...base, wD: 1, wL: 0 });
    expect(r.valores.sConf).toBeLessThanOrEqual(95.4);
    expect(r.valores.sConf).toBe(75);
    expect(r.valores.zona).toBe(1000);
    // DMO: d/4 = 110.2 < 8·15.9 = 127.2 < 24·9.5 = 228 < 300 → 100 mm si la resistencia no exige menos
    const m = calcularVigaSismica({ ...base, capacidad: 'DMO', wD: 1, wL: 0, VE: 0 });
    expect(m.valores.sConf).toBe(100);
    expect(m.valores.sCentro).toBeLessThanOrEqual(d / 2);
  });

  it('DMO: si el cortante con 2E es menor que el asociado a Mn, gobierna y φ = 0.60 (C.9.3.4)', () => {
    const r = calcularVigaSismica({ ...base, capacidad: 'DMO', VE: 20e3 });
    const Vg = ((1.2 * 20 + 8) * 5500) / 2;
    expect(rel(r.valores.Ve, Vg + 2 * 20e3)).toBeLessThan(1e-12);
    expect(r.valores.phiCortante).toBe(0.6);
    const s = calcularVigaSismica({ ...base, capacidad: 'DMO', VE: 1e6 });
    const [iz, , de] = s.valores.secciones;
    expect(rel(s.valores.Ve, Math.max(iz.MnNeg + de.MnPos, iz.MnPos + de.MnNeg) / 5500 + Vg)).toBeLessThan(
      1e-12,
    );
    expect(s.valores.phiCortante).toBe(0.75);
  });

  it('reporta incumplimientos geométricos y de relación de resistencias', () => {
    const falla = (e: EntradaVigaSismica) =>
      calcularVigaSismica(e)
        .verificaciones.filter((x) => !x.cumple)
        .map((x) => x.descripcion);
    // DES con b = 240: bw ≥ max(0.3·500, 250) = 250 no se cumple; en DMO (bw ≥ 200) sí cumple
    expect(falla({ ...base, b: 240 }).some((x) => x.includes('bw ≥ max'))).toBe(true);
    expect(falla({ ...base, b: 240, capacidad: 'DMO' }).some((x) => x.includes('bw ≥ 200'))).toBe(false);
    // DES con 2 n.º 4 abajo en la cara izquierda: Mn⁺ < Mn⁻/2
    const f2 = falla({ ...base, izquierda: { sup: { n: 4, barra: 6 }, inf: { n: 2, barra: 4 } } });
    expect(f2.some((x) => x.includes('Cara izquierda: Mn⁺ ≥ 1/2'))).toBe(true);
    // DMO exige barras continuas n.º 4 o mayores
    const f3 = falla({
      ...base,
      capacidad: 'DMO',
      centro: { sup: { n: 2, barra: 3 }, inf: { n: 3, barra: 5 } },
    });
    expect(f3.some((x) => x.includes('n.º 4 o mayores'))).toBe(true);
  });

  it('valida entradas', () => {
    expect(() => calcularVigaSismica({ ...base, ramas: 1 })).toThrow(/ramas/);
    expect(() =>
      calcularVigaSismica({ ...base, centro: { sup: { n: 0, barra: 5 }, inf: { n: 2, barra: 5 } } }),
    ).toThrow(/arriba y abajo/);
  });
});
