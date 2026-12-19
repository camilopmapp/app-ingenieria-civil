/** Validación de entradas con mensajes en español. */

export class ErrorEntrada extends Error {
  readonly errores: string[];
  constructor(errores: string[]) {
    super(errores.join(' '));
    this.name = 'ErrorEntrada';
    this.errores = errores;
  }
}

export class Validador {
  readonly errores: string[] = [];

  numero(valor: unknown, nombre: string): valor is number {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) {
      this.errores.push(`${nombre}: ingrese un número válido.`);
      return false;
    }
    return true;
  }

  positivo(valor: unknown, nombre: string): this {
    if (this.numero(valor, nombre) && valor <= 0) this.errores.push(`${nombre} debe ser mayor que cero.`);
    return this;
  }

  noNegativo(valor: unknown, nombre: string): this {
    if (this.numero(valor, nombre) && valor < 0) this.errores.push(`${nombre} no puede ser negativo.`);
    return this;
  }

  rango(valor: unknown, nombre: string, min: number, max: number, unidad = ''): this {
    if (this.numero(valor, nombre) && (valor < min || valor > max)) {
      const u = unidad ? ` ${unidad}` : '';
      this.errores.push(`${nombre} debe estar entre ${min}${u} y ${max}${u} (valor: ${valor}${u}).`);
    }
    return this;
  }

  entero(valor: unknown, nombre: string, min = -Infinity, max = Infinity): this {
    if (this.numero(valor, nombre)) {
      if (!Number.isInteger(valor)) this.errores.push(`${nombre} debe ser un número entero.`);
      else if (valor < min || valor > max) this.errores.push(`${nombre} debe estar entre ${min} y ${max}.`);
    }
    return this;
  }

  condicion(ok: boolean, mensaje: string): this {
    if (!ok) this.errores.push(mensaje);
    return this;
  }

  get valido(): boolean {
    return this.errores.length === 0;
  }

  /** Lanza ErrorEntrada si hay errores. */
  lanzar(): void {
    if (this.errores.length) throw new ErrorEntrada([...this.errores]);
  }
}
