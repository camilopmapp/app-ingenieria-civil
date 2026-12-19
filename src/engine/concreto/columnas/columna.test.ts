/**
 * Columnas: valores esperados calculados en la prueba con las expresiones cerradas de compatibilidad de
 * deformaciones (Nilson, 12.ª ed., cap. 8; McCormac y Brown, 8.ª ed., cap. 10). Página por confirmar (PENDIENTES.md).
 */
import { describe, expect, it } from 'vitest';
import {
  calcularColumna,
  columnaPorDefecto,
  diagramaInteraccion,
  momentoResistente,
  type EntradaColumna,
} from './columna';

// Sección 400×500, 8 No. 8 en dos caras (4 + 4), sin barras laterales; f'c = 28, fy = 420.
const e: EntradaColumna = {
  ...columnaPorDefecto,
  b: 400,
  h: 500,
  barra: 8,
  nCara: 4,
  nLateral: 0,
  estribo: 3,
  recubrimiento: 40,
};
const As = 4 * 510;
const dp = 40 + 9.5 + 25.4 / 2; // 62,2 mm
const d = 500 - dp;

describe('columna — diagrama de interacción', () => {
  it("Po = 0.85 f'c (Ag − Ast) + fy Ast y φPn,max = 0.75·0.65·Po (C.10-2)", () => {
    const r = diagramaInteraccion(e);
    const Po = 0.85 * 28 * (200000 - 2 * As) + 420 * 2 * As;
    expect(r.Po).toBeCloseTo(Po, 3);
    expect(r.phiPnMax).toBeCloseTo(0.75 * 0.65 * Po, 3);
  });

  it('punto balanceado por compatibilidad (cálculo a mano)', () => {
    const cb = (0.003 * d) / (0.003 + 420 / 200000);
    const a = 0.85 * cb;
    const esP = (0.003 * (cb - dp)) / cb;
    const fsP = Math.min(420, 200000 * esP);
    const Cc = 0.85 * 28 * a * 400;
    const Cs = As * (fsP - 0.85 * 28);
    const T = As * 420;
    const Pb = Cc + Cs - T;
    const Mb = Cc * (250 - a / 2) + Cs * (250 - dp) + T * (d - 250);
    const r = calcularColumna({ ...e, cargas: [{ Pu: 0, Mu: 0 }] });
    expect(r.valores.balanceado.Pn).toBeCloseTo(Pb, 0);
    expect(r.valores.balanceado.Mn).toBeCloseTo(Mb, -2);
  });

  it('tracción pura = −fy Ast con φ = 0.9', () => {
    const r = diagramaInteraccion(e);
    expect(r.curva[0].Pn).toBeCloseTo(-420 * 2 * As, 6);
    expect(r.curva[0].phiPn).toBeCloseTo(-0.9 * 420 * 2 * As, 6);
  });

  it('φMn interpolado y verificaciones de carga', () => {
    const r = calcularColumna({
      ...e,
      cargas: [
        { Pu: 1000e3, Mu: 100e6 },
        { Pu: 5000e3, Mu: 10e6 },
      ],
    });
    const ok = r.verificaciones.filter((v) => v.descripcion.startsWith('Combinación 1'));
    expect(ok.every((v) => v.cumple)).toBe(true);
    const mal = r.verificaciones.find((v) => v.descripcion.startsWith('Combinación 2: Pu'));
    expect(mal?.cumple).toBe(false);
    expect(momentoResistente(r.valores.curva, 1e12, r.valores.phiPnMax)).toBe(0);
  });

  it('cuantía y separación de estribos (C.10.9.1, C.7.10.5.2)', () => {
    const r = calcularColumna(e);
    expect(r.valores.rho).toBeCloseTo((8 * 510) / 200000, 12);
    expect(r.valores.sMax).toBeCloseTo(Math.min(16 * 25.4, 48 * 9.5, 400), 9);
  });
});
