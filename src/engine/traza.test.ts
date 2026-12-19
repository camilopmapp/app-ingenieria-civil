import { describe, expect, it } from 'vitest';
import { n, todasCumplen, Traza } from './traza';
import { ErrorEntrada, Validador } from './validacion';

describe('Traza', () => {
  it('acumula pasos y verificaciones', () => {
    const t = new Traza();
    t.seccion('Flexión', 'C.10');
    const a = t.valor('Profundidad', 50, 'mm', 'a = x', 'a = 50', 'C.10.2.7');
    expect(a).toBe(50);
    expect(t.verificar('ρ ≤ ρmax', 0.01, '<=', 0.02, '', 'C.10.3.5')).toBe(true);
    expect(t.verificar('φMn ≥ Mu', 90, '>=', 100, 'kN·m')).toBe(false);
    const r = t.resultado({ a });
    expect(r.pasos).toHaveLength(2);
    expect(r.verificaciones.map((v) => v.cumple)).toEqual([true, false]);
    expect(todasCumplen(r.verificaciones)).toBe(false);
  });
  it('la tolerancia relativa evita falsos incumplimientos por redondeo', () => {
    const t = new Traza();
    expect(t.verificar('igual', 0.1 + 0.2, '<=', 0.3)).toBe(true);
  });
  it('formatea números para LaTeX con coma decimal', () => {
    expect(n(3.14159, 2)).toBe('3{,}14');
    expect(n(2e-6)).toContain('10^{-6}');
    expect(n(NaN)).toContain('—');
  });
});

describe('Validador', () => {
  it('reporta errores en español y lanza ErrorEntrada', () => {
    const v = new Validador();
    v.positivo(0, 'La luz').rango(700, "f'c", 17, 100, 'MPa').numero(NaN, 'b');
    expect(v.errores).toHaveLength(3);
    expect(v.errores[0]).toMatch(/mayor que cero/);
    expect(() => v.lanzar()).toThrow(ErrorEntrada);
  });
});
