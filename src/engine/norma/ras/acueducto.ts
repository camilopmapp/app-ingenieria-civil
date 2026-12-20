/**
 * Valores normativos de acueducto del RAS: Resolución 0330 de 2017 del Ministerio de Vivienda, con las
 * modificaciones de la Resolución 799 de 2021 (texto compilado en docs/normas/RAS_Compilatorio_Res330-2017_Res799-2021.pdf).
 */

/** Art. 40: período de diseño de todos los componentes, años. */
export const PERIODO_DISENO = { anios: 25, numeral: 'Res. 330/2017, art. 40' };

/** Art. 43, Tabla 1: dotación neta máxima por habitante según la altura promedio de la zona atendida, L/hab·día. */
export const DOTACION_NETA_MAXIMA = {
  /** > 2000 m s. n. m. */
  alta: 120,
  /** 1000 – 2000 m s. n. m. */
  media: 130,
  /** < 1000 m s. n. m. */
  baja: 140,
  numeral: 'Res. 330/2017, art. 43, Tabla 1',
};

export function dotacionNetaMaxima(altitud: number): number {
  if (altitud > 2000) return DOTACION_NETA_MAXIMA.alta;
  if (altitud >= 1000) return DOTACION_NETA_MAXIMA.media;
  return DOTACION_NETA_MAXIMA.baja;
}

/** Art. 44: Dbruta = dneta/(1 − %p), con %p ≤ 25 %. */
export const PERDIDAS_MAXIMAS = { valor: 0.25, numeral: 'Res. 330/2017, art. 44' };

/** Art. 47, parágrafo 2: límites de K1 y K2 según la población al período de diseño. */
export const LIMITES_K = {
  umbralPoblacion: 12500,
  hastaUmbral: { K1: 1.3, K2: 1.6 },
  sobreUmbral: { K1: 1.2, K2: 1.5 },
  numeral: 'Res. 330/2017, art. 47, parágrafo 2',
};

export const limitesK = (poblacion: number) =>
  poblacion <= LIMITES_K.umbralPoblacion ? LIMITES_K.hastaUmbral : LIMITES_K.sobreUmbral;

/** Art. 47, Tabla 2: caudal de diseño por componente (múltiplo de QMD o QMH). */
export const CAUDALES_DISENO = {
  captacionSuperficial: { base: 'QMD', factorMax: 2 },
  captacionSubterranea: { base: 'QMD', factorMax: 1 },
  desarenador: { base: 'QMD', factorMax: 1 },
  aduccion: { base: 'QMD', factorMax: 1 },
  conduccion: { base: 'QMD', factorMax: 1 },
  tanque: { base: 'QMD', factorMax: 1 },
  red: { base: 'QMH', factorMax: 1 },
  numeral: 'Res. 330/2017, art. 47, Tabla 2',
} as const;

/** Art. 81: capacidad de almacenamiento = 1/3 del volumen del día de máximo consumo; incremento por incendio. */
export const TANQUE = {
  fraccionAlmacenamiento: 1 / 3,
  incendio: { alto: 0.25, medio: 0.2, bajo: 0.15 },
  numeral: 'Res. 330/2017, art. 81',
};

/** Art. 55: requisitos mínimos de diseño de desarenadores. */
export const DESARENADOR = {
  /** Diámetro mínimo de partícula a remover (m). */
  diametroMin: 0.1e-3,
  /** Velocidad horizontal máxima (m/s), «inferior a 0,25 m/s». */
  velocidadHorizontalMax: 0.25,
  /** Gravedad específica de la arena, 2,65 g/cm³. */
  gravedadEspecifica: 2.65,
  /** Relación máxima velocidad horizontal / velocidad de asentamiento («inferior a veinte»). */
  relacionVhVsMax: 20,
  /** Tiempo de retención mínimo de las partículas muy finas (s). */
  retencionMin: 20 * 60,
  /** Pendiente mínima del sistema de evacuación de arenas («superiores al 10 %»). */
  pendienteEvacuacionMin: 0.1,
  numeral: 'Res. 330/2017, art. 55',
};

/** Art. 121 (desinfección), parágrafo 2: tiempo de contacto mínimo del tanque de cloración, s. */
export const CONTACTO_CLORO_MIN = { valor: 20 * 60, numeral: 'Res. 330/2017, art. 121, parágrafo 2' };
