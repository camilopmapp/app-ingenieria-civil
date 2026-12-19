/**
 * Motor de traza de cálculo. Cada función de cálculo construye una `Traza` con los pasos y las
 * verificaciones normativas, y devuelve `Resultado<T>`.
 */

export interface Paso {
  descripcion: string;
  /** Fórmula en LaTeX (sin delimitadores). */
  formula?: string;
  /** Fórmula con los valores sustituidos, en LaTeX. */
  sustitucion?: string;
  resultado?: number | string;
  unidad?: string;
  /** Numeral de la norma o referencia bibliográfica. */
  numeral?: string;
  /** Nivel de sangría para agrupar pasos (0 = título de sección). */
  nivel?: number;
}

export type Comparacion = '<=' | '>=' | '<' | '>' | '=';

export interface Verificacion {
  descripcion: string;
  valor: number;
  limite: number;
  comparacion: Comparacion;
  unidad: string;
  cumple: boolean;
  numeral?: string;
}

export interface Resultado<T> {
  valores: T;
  pasos: Paso[];
  verificaciones: Verificacion[];
  advertencias: string[];
}

export class Traza {
  readonly pasos: Paso[] = [];
  readonly verificaciones: Verificacion[] = [];
  readonly advertencias: string[] = [];

  seccion(titulo: string, numeral?: string): this {
    this.pasos.push({ descripcion: titulo, nivel: 0, numeral });
    return this;
  }

  paso(p: Paso): number | string | undefined {
    this.pasos.push({ nivel: 1, ...p });
    return p.resultado;
  }

  /** Registra un paso numérico y devuelve el valor (azúcar para encadenar cálculos). */
  valor(
    descripcion: string,
    resultado: number,
    unidad = '',
    formula?: string,
    sustitucion?: string,
    numeral?: string,
  ): number {
    this.pasos.push({ descripcion, resultado, unidad, formula, sustitucion, numeral, nivel: 1 });
    return resultado;
  }

  nota(texto: string, numeral?: string): void {
    this.pasos.push({ descripcion: texto, numeral, nivel: 2 });
  }

  verificar(
    descripcion: string,
    valor: number,
    comparacion: Comparacion,
    limite: number,
    unidad = '',
    numeral?: string,
    tolerancia = 1e-9,
  ): boolean {
    const tol = tolerancia * Math.max(1, Math.abs(limite));
    let cumple: boolean;
    switch (comparacion) {
      case '<=':
        cumple = valor <= limite + tol;
        break;
      case '>=':
        cumple = valor >= limite - tol;
        break;
      case '<':
        cumple = valor < limite;
        break;
      case '>':
        cumple = valor > limite;
        break;
      default:
        cumple = Math.abs(valor - limite) <= tol;
    }
    this.verificaciones.push({ descripcion, valor, limite, comparacion, unidad, cumple, numeral });
    return cumple;
  }

  advertir(texto: string): void {
    this.advertencias.push(texto);
  }

  resultado<T>(valores: T): Resultado<T> {
    return {
      valores,
      pasos: this.pasos,
      verificaciones: this.verificaciones,
      advertencias: this.advertencias,
    };
  }
}

/** Formatea un número para LaTeX (punto decimal → coma decimal de Colombia, con {,} para KaTeX). */
export function n(valor: number, decimales = 3): string {
  if (!Number.isFinite(valor)) return '\\text{—}';
  const abs = Math.abs(valor);
  let s: string;
  if (abs !== 0 && (abs < 1e-4 || abs >= 1e9)) {
    const [m, e] = valor.toExponential(3).split('e');
    s = `${m}\\times 10^{${Number(e)}}`;
  } else {
    const dec = abs >= 1000 ? Math.min(decimales, 1) : abs >= 100 ? Math.min(decimales, 2) : decimales;
    s = String(Number(valor.toFixed(dec)));
  }
  return s.replace('.', '{,}');
}

export const todasCumplen = (v: Verificacion[]): boolean => v.every((x) => x.cumple);
