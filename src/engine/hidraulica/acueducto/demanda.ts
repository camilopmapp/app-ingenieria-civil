/**
 * Módulos 5.27 y 5.29 (tanque) — Acueducto: población de diseño, dotaciones, caudales de diseño por componente y
 * volumen del tanque de almacenamiento según el RAS (Res. 330 de 2017 con la Res. 799 de 2021).
 * La Res. 330 no fija método de proyección de población: se ofrecen los métodos clásicos (aritmético, geométrico y
 * exponencial; López Cualla, "Elementos de diseño para acueductos y alcantarillados", cap. 2) o una población de
 * diseño dada (p. ej. proyecciones DANE). Unidades: habitantes, L/hab·día, m³/s, m³.
 */
import {
  CAUDALES_DISENO,
  dotacionNetaMaxima,
  limitesK,
  LIMITES_K,
  DOTACION_NETA_MAXIMA,
  PERDIDAS_MAXIMAS,
  PERIODO_DISENO,
  TANQUE,
} from '../../norma/ras/acueducto';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

export interface Censo {
  anio: number;
  poblacion: number;
}

export type MetodoPoblacion = 'dada' | 'aritmetico' | 'geometrico' | 'exponencial' | 'promedio';
export type RiesgoIncendio = 'alto' | 'medio' | 'bajo';

export interface EntradaDemanda {
  metodo: MetodoPoblacion;
  censos: Censo[];
  /** Año inicial del proyecto (el período de diseño se cuenta desde él). */
  anioInicial: number;
  periodo: number;
  /** Población de diseño si el método es «dada». */
  poblacionDada: number;
  /** Altura promedio de la zona atendida, m s. n. m. */
  altitud: number;
  /** Dotación neta adoptada, L/hab·día. */
  dotacionNeta: number;
  /** Pérdidas técnicas para diseño (fracción). */
  perdidas: number;
  K1: number;
  K2: number;
  /** Horas diarias de bombeo en la aducción o conducción (24 si es por gravedad). */
  horasBombeo: number;
  riesgoIncendio: RiesgoIncendio;
  /** Consumo horario del día de máximo consumo, % del volumen diario por hora (24 valores, suma 100). */
  consumoHorario: number[];
  /** Hora de inicio del bombeo al tanque (0–23); el suministro es continuo si horasBombeo = 24. */
  inicioBombeo: number;
}

export interface Proyeccion {
  metodo: Exclude<MetodoPoblacion, 'dada' | 'promedio'>;
  tasa: number;
  poblacion: number;
}

export interface SalidaDemanda {
  anioFinal: number;
  proyecciones: Proyeccion[];
  poblacion: number;
  dotacionBruta: number;
  Qmd: number;
  QMD: number;
  QMH: number;
  componentes: { componente: string; Q: number; nota: string }[];
  volumenAlmacenamiento: number;
  volumenRegulacion: number;
  volumenTanque: number;
  /** Diferencia acumulada suministro − consumo, % del volumen diario, al final de cada hora (25 valores con t = 0). */
  curvaMasa: number[];
}

const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Tasas promedio entre censos consecutivos (López Cualla, cap. 2). */
export function tasas(cs: Censo[]) {
  const ka: number[] = [];
  const r: number[] = [];
  const k: number[] = [];
  for (let i = 1; i < cs.length; i++) {
    const dt = cs[i].anio - cs[i - 1].anio;
    ka.push((cs[i].poblacion - cs[i - 1].poblacion) / dt);
    r.push((cs[i].poblacion / cs[i - 1].poblacion) ** (1 / dt) - 1);
    k.push(Math.log(cs[i].poblacion / cs[i - 1].poblacion) / dt);
  }
  return { ka: media(ka), r: media(r), k: media(k) };
}

export function proyectar(cs: Censo[], anioFinal: number): Proyeccion[] {
  const u = cs[cs.length - 1];
  const dt = anioFinal - u.anio;
  const { ka, r, k } = tasas(cs);
  return [
    { metodo: 'aritmetico', tasa: ka, poblacion: u.poblacion + ka * dt },
    { metodo: 'geometrico', tasa: r, poblacion: u.poblacion * (1 + r) ** dt },
    { metodo: 'exponencial', tasa: k, poblacion: u.poblacion * Math.exp(k * dt) },
  ];
}

/**
 * Volumen de regulación por la curva de masa: suministro uniforme durante las horas de bombeo (o continuo) contra el
 * consumo horario. Devuelve el volumen en % del volumen diario y la curva de diferencias acumuladas.
 */
export function regulacion(
  consumo: number[],
  horas: number,
  inicio: number,
): { pct: number; curva: number[] } {
  const sum = consumo.reduce((s, x) => s + x, 0);
  const c = consumo.map((x) => (100 * x) / sum);
  const curva = [0];
  let acum = 0;
  for (let h = 0; h < 24; h++) {
    // Fracción de la hora h con bombeo (intervalo desde «inicio», con vuelta a medianoche).
    const bombeo = horas >= 24 ? 1 : Math.min(1, solape(h, inicio, horas));
    acum += (100 / horas) * bombeo - c[h];
    curva.push(acum);
  }
  const pct = Math.max(...curva) - Math.min(...curva);
  // Ruido de redondeo de las sumas acumuladas.
  return { pct: pct < 1e-9 ? 0 : pct, curva };
}

/** Longitud del solape entre la hora [h, h+1) y el intervalo de bombeo [inicio, inicio + horas) módulo 24. */
function solape(h: number, inicio: number, horas: number): number {
  let s = 0;
  for (const des of [-24, 0, 24]) {
    const a = inicio + des;
    s += Math.max(0, Math.min(h + 1, a + horas) - Math.max(h, a));
  }
  return s;
}

function validar(e: EntradaDemanda): void {
  const v = new Validador();
  v.entero(e.periodo, 'Período de diseño', 1, 100);
  if (e.metodo === 'dada') v.positivo(e.poblacionDada, 'Población de diseño');
  else {
    v.condicion(e.censos.length >= 2, 'Ingrese al menos dos censos.');
    e.censos.forEach((c, i) => {
      v.positivo(c.poblacion, `Población del censo ${i + 1}`);
      v.entero(c.anio, `Año del censo ${i + 1}`, 1800, 2200);
      if (i > 0)
        v.condicion(c.anio > e.censos[i - 1].anio, `Los censos deben ir en orden de año (censo ${i + 1}).`);
    });
    v.entero(e.anioInicial, 'Año inicial', 1900, 2200);
  }
  v.rango(e.altitud, 'Altitud', -100, 6000, 'm');
  v.rango(e.dotacionNeta, 'Dotación neta', 20, 500, 'L/hab·día');
  v.rango(e.perdidas, 'Pérdidas técnicas', 0, 0.6);
  v.rango(e.K1, 'K1', 1, 3);
  v.rango(e.K2, 'K2', 1, 4);
  v.rango(e.horasBombeo, 'Horas de bombeo', 1, 24, 'h');
  v.rango(e.inicioBombeo, 'Hora de inicio del bombeo', 0, 23.99, 'h');
  v.condicion(e.consumoHorario.length === 24, 'El consumo horario debe tener 24 valores.');
  e.consumoHorario.forEach((c, i) => v.noNegativo(c, `Consumo de la hora ${i}`));
  v.condicion(e.consumoHorario.reduce((s, x) => s + x, 0) > 0, 'El consumo horario no puede ser todo cero.');
  v.lanzar();
}

export const NOMBRE_METODO = {
  aritmetico: 'aritmético',
  geometrico: 'geométrico',
  exponencial: 'exponencial',
} as const;

export function calcularDemanda(e: EntradaDemanda): Resultado<SalidaDemanda> {
  validar(e);
  const t = new Traza();
  const anioFinal = e.anioInicial + e.periodo;

  t.seccion('Período de diseño y población', PERIODO_DISENO.numeral);
  t.verificar('Período de diseño', e.periodo, '>=', PERIODO_DISENO.anios, 'años', PERIODO_DISENO.numeral);
  let proyecciones: Proyeccion[] = [];
  let P: number;
  if (e.metodo === 'dada') {
    P = t.valor('Población de diseño (dada)', e.poblacionDada, 'hab');
  } else {
    t.nota(
      'La Res. 330 de 2017 no fija el método de proyección; se usan los métodos clásicos con tasas promedio entre censos consecutivos.',
    );
    proyecciones = proyectar(e.censos, anioFinal);
    const u = e.censos[e.censos.length - 1];
    const dt = anioFinal - u.anio;
    const [a, g, x] = proyecciones;
    t.valor(
      `Método aritmético (año ${anioFinal})`,
      a.poblacion,
      'hab',
      'P_f = P_{uc} + k_a (T_f - T_{uc})',
      `${n(u.poblacion, 0)} + ${n(a.tasa, 2)}\\times ${dt}`,
    );
    t.valor(
      `Método geométrico (año ${anioFinal})`,
      g.poblacion,
      'hab',
      'P_f = P_{uc}(1 + r)^{T_f - T_{uc}}',
      `${n(u.poblacion, 0)}(1 + ${n(g.tasa, 5)})^{${dt}}`,
    );
    t.valor(
      `Método exponencial (año ${anioFinal})`,
      x.poblacion,
      'hab',
      'P_f = P_{uc}\\,e^{k (T_f - T_{uc})}',
      `${n(u.poblacion, 0)}\\,e^{${n(x.tasa, 5)}\\times ${dt}}`,
    );
    P =
      e.metodo === 'promedio'
        ? media(proyecciones.map((p) => p.poblacion))
        : proyecciones.find((p) => p.metodo === e.metodo)!.poblacion;
    P = Math.ceil(P);
    t.valor(
      `Población de diseño (${e.metodo === 'promedio' ? 'promedio de los tres métodos' : `método ${NOMBRE_METODO[e.metodo]}`})`,
      P,
      'hab',
    );
    if (dt < 0) t.advertir('El año final es anterior al último censo: revise el año inicial.');
  }

  t.seccion('Dotaciones', DOTACION_NETA_MAXIMA.numeral);
  const dmax = dotacionNetaMaxima(e.altitud);
  t.verificar(
    `Dotación neta ≤ máxima para ${n(e.altitud, 0)} m s. n. m.`,
    e.dotacionNeta,
    '<=',
    dmax,
    'L/hab·día',
    DOTACION_NETA_MAXIMA.numeral,
  );
  t.verificar(
    'Pérdidas técnicas para diseño',
    e.perdidas * 100,
    '<=',
    PERDIDAS_MAXIMAS.valor * 100,
    '%',
    PERDIDAS_MAXIMAS.numeral,
  );
  const db = t.valor(
    'Dotación bruta',
    e.dotacionNeta / (1 - e.perdidas),
    'L/hab·día',
    'D_{bruta} = \\frac{d_{neta}}{1 - \\%p}',
    `\\frac{${n(e.dotacionNeta)}}{1 - ${n(e.perdidas)}}`,
    PERDIDAS_MAXIMAS.numeral,
  );

  t.seccion('Caudales', LIMITES_K.numeral);
  const Qmd = t.valor(
    'Caudal medio diario',
    (P * db) / 86400 / 1000,
    'm³/s',
    'Q_{md} = \\frac{P\\,D_{bruta}}{86\\,400}',
    `\\frac{${n(P, 0)}\\times ${n(db)}}{86\\,400}\\ \\text{L/s}`,
  );
  const lk = limitesK(P);
  t.verificar(`K1 para población de ${n(P, 0)} hab`, e.K1, '<=', lk.K1, '', LIMITES_K.numeral);
  t.verificar(`K2 para población de ${n(P, 0)} hab`, e.K2, '<=', lk.K2, '', LIMITES_K.numeral);
  t.nota(
    'K1 y K2 deben salir de los registros de macromedición; sin ellos, justifique los valores adoptados.',
    LIMITES_K.numeral,
  );
  const QMD = t.valor(
    'Caudal máximo diario',
    e.K1 * Qmd,
    'm³/s',
    'QMD = K_1\\,Q_{md}',
    `${n(e.K1)}\\times ${n(Qmd * 1000)}\\ \\text{L/s}`,
  );
  const QMH = t.valor(
    'Caudal máximo horario',
    e.K2 * QMD,
    'm³/s',
    'QMH = K_2\\,QMD',
    `${n(e.K2)}\\times ${n(QMD * 1000)}\\ \\text{L/s}`,
  );

  t.seccion('Caudal de diseño por componente', CAUDALES_DISENO.numeral);
  const fb = 24 / e.horasBombeo;
  const bombeo = e.horasBombeo < 24;
  const componentes = [
    {
      componente: 'Captación de fuente superficial',
      Q: CAUDALES_DISENO.captacionSuperficial.factorMax * QMD,
      nota: 'Hasta 2 QMD; el excedente se devuelve a la fuente',
    },
    { componente: 'Captación de fuente subterránea', Q: QMD, nota: 'QMD' },
    { componente: 'Desarenador', Q: QMD, nota: 'QMD' },
    {
      componente: 'Aducción',
      Q: QMD * fb,
      nota: bombeo ? `QMD × 24/${String(e.horasBombeo).replace('.', ',')} h de bombeo` : 'QMD',
    },
    {
      componente: 'Conducción',
      Q: QMD * fb,
      nota: bombeo ? `QMD × 24/${String(e.horasBombeo).replace('.', ',')} h de bombeo` : 'QMD',
    },
    { componente: 'Tanque', Q: QMD, nota: 'QMD' },
    { componente: 'Red de distribución', Q: QMH, nota: 'QMH' },
  ];
  for (const c of componentes)
    t.valor(`${c.componente} (${c.nota})`, c.Q, 'm³/s', undefined, undefined, CAUDALES_DISENO.numeral);
  if (bombeo)
    t.nota(
      'Con bombeo, el caudal de diseño es el QMD afectado por el porcentaje de horas diarias de bombeo. Se aplicó también a la conducción, que en este caso es una impulsión.',
      'Res. 330/2017, art. 47, parágrafo 3',
    );

  t.seccion('Volumen del tanque de almacenamiento', TANQUE.numeral);
  const Vdia = QMD * 86400;
  t.valor('Volumen del día de máximo consumo', Vdia, 'm³', 'V_d = QMD \\times 86\\,400');
  const Valm = t.valor(
    'Capacidad de almacenamiento',
    TANQUE.fraccionAlmacenamiento * Vdia,
    'm³',
    'V_{alm} = \\tfrac{1}{3}V_d',
    undefined,
    TANQUE.numeral,
  );
  const reg = regulacion(e.consumoHorario, e.horasBombeo, e.inicioBombeo);
  const Vreg = t.valor(
    'Capacidad de regulación (curva de masa)',
    (reg.pct / 100) * Vdia,
    'm³',
    'V_{reg} = (\\max\\Delta - \\min\\Delta)\\,V_d',
    `${n(reg.pct, 2)}\\,\\%\\times ${n(Vdia, 1)}`,
    TANQUE.numeral,
  );
  const inc = TANQUE.incendio[e.riesgoIncendio];
  const Vt = t.valor(
    `Volumen útil con incremento por incendio (riesgo ${e.riesgoIncendio}, ${n(inc * 100, 0)} %)`,
    Math.max(Valm, Vreg) * (1 + inc),
    'm³',
    'V = \\max(V_{alm}, V_{reg})(1 + i)',
    `\\max(${n(Valm, 1)}, ${n(Vreg, 1)})(1 + ${n(inc)})`,
    TANQUE.numeral,
  );
  const uniforme = e.consumoHorario.every((c) => Math.abs(c - e.consumoHorario[0]) < 1e-12);
  if (uniforme)
    t.advertir(
      'El consumo horario es uniforme. La regulación debe estimarse con el patrón de consumo real de la zona (art. 81): ingréselo para obtener el volumen de regulación.',
    );

  return t.resultado({
    anioFinal,
    proyecciones,
    poblacion: P,
    dotacionBruta: db,
    Qmd,
    QMD,
    QMH,
    componentes,
    volumenAlmacenamiento: Valm,
    volumenRegulacion: Vreg,
    volumenTanque: Vt,
    curvaMasa: reg.curva,
  });
}
