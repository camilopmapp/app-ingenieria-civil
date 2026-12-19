/**
 * Módulo 1.6 — Espectro elástico de diseño NSR-10 (A.2) y fuerza horizontal equivalente (A.4).
 * Unidades internas: N, mm, s. Las alturas para Ta y para k se convierten a m dentro de las fórmulas de la norma.
 */
import { MUNICIPIOS_A4, type MunicipioA4 } from '../../norma/nsr10/municipios';
import {
  ABSCISAS_FA_FV,
  CU,
  ESPECTRO,
  IMPORTANCIA,
  TABLA_CT,
  TABLA_FA,
  TABLA_FV,
  TA_PISOS,
  exponenteK,
  type GrupoUso,
  type PerfilSuelo,
  type SistemaTa,
} from '../../norma/nsr10/sismo';
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

export type MetodoPeriodo = 'CtH' | 'pisos' | 'analisis';

export interface Piso {
  altura: number; // altura del entrepiso, mm
  peso: number; // N (masa × g), según A.4.0 (M)
}

export interface EntradaEspectro {
  municipio: string; // código DANE; '' para ingreso manual
  AaManual: number;
  AvManual: number;
  suelo: PerfilSuelo;
  grupo: GrupoUso;
  sistema: SistemaTa;
  metodoPeriodo: MetodoPeriodo;
  Tanalisis: number; // s, si metodoPeriodo = 'analisis'
  pisos: Piso[]; // de abajo hacia arriba
}

export interface FuerzaPiso {
  nivel: number;
  hx: number; // altura desde la base, mm
  peso: number;
  Cvx: number;
  Fx: number;
  cortante: number;
  momento: number; // momento de vuelco en la base del piso
}

export interface ValoresEspectro {
  municipio?: MunicipioA4;
  Aa: number;
  Av: number;
  Fa: number;
  Fv: number;
  I: number;
  T0: number;
  TC: number;
  TL: number;
  Ta: number;
  Cu: number;
  T: number;
  Sa: number;
  k: number;
  W: number;
  Vs: number;
  fuerzas: FuerzaPiso[];
  curva: { T: number; Sa: number }[];
}

export const espectroPorDefecto: EntradaEspectro = {
  municipio: '19001',
  AaManual: 0.25,
  AvManual: 0.2,
  suelo: 'D',
  grupo: 'I',
  sistema: 'porticoConcreto',
  metodoPeriodo: 'CtH',
  Tanalisis: 0.5,
  pisos: [
    { altura: 3000, peso: 1800e3 },
    { altura: 3000, peso: 1800e3 },
    { altura: 3000, peso: 1800e3 },
    { altura: 3000, peso: 1800e3 },
    { altura: 3000, peso: 1300e3 },
  ],
};

/** Interpolación lineal en las tablas A.2.4-3 / A.2.4-4, con los extremos ≤ 0.1 y ≥ 0.5. */
export function interpolarTabla(fila: number[], A: number): number {
  const xs = ABSCISAS_FA_FV;
  if (A <= xs[0]) return fila[0];
  if (A >= xs[xs.length - 1]) return fila[fila.length - 1];
  let k = 0;
  while (A > xs[k + 1]) k++;
  return fila[k] + ((fila[k + 1] - fila[k]) * (A - xs[k])) / (xs[k + 1] - xs[k]);
}

export interface ParametrosEspectro {
  Aa: number;
  Av: number;
  Fa: number;
  Fv: number;
  I: number;
}

export function periodosEspectro(p: ParametrosEspectro): { T0: number; TC: number; TL: number } {
  const r = (p.Av * p.Fv) / (p.Aa * p.Fa);
  return { T0: ESPECTRO.t0 * r, TC: ESPECTRO.tc * r, TL: ESPECTRO.tl * p.Fv };
}

/** Sa(T) en fracción de g. Con `dinamico`, rama ascendente para T < T0 (A.2.6.1.3, modos no fundamentales). */
export function aceleracionEspectral(p: ParametrosEspectro, T: number, dinamico = false): number {
  const { T0, TC, TL } = periodosEspectro(p);
  const meseta = ESPECTRO.meseta * p.Aa * p.Fa * p.I;
  if (dinamico && T < T0) return meseta * (ESPECTRO.rampaBase + (ESPECTRO.rampaPend * T) / T0);
  if (T <= TC) return meseta;
  if (T <= TL) return (ESPECTRO.descendente * p.Av * p.Fv * p.I) / T;
  return (ESPECTRO.descendente * p.Av * p.Fv * TL * p.I) / (T * T);
}

export function buscarMunicipio(codigo: string): MunicipioA4 | undefined {
  return MUNICIPIOS_A4.find((m) => m.codigo === codigo);
}

export function calcularEspectro(e: EntradaEspectro): Resultado<ValoresEspectro> {
  const v = new Validador();
  const mun = e.municipio ? buscarMunicipio(e.municipio) : undefined;
  if (e.municipio) v.condicion(!!mun, 'El municipio seleccionado no está en el Apéndice A-4.');
  if (mun?.codigo === '17777')
    v.condicion(
      false,
      'Supía (Caldas): sus valores fueron modificados por el Decreto 1711 de 2021, cuyo anexo técnico no está disponible. Ingrese Aa y Av manualmente según el anexo.',
    );
  if (!e.municipio) {
    v.rango(e.AaManual, 'Aa', 0.05, 0.5).rango(e.AvManual, 'Av', 0.05, 0.5);
  }
  v.condicion(e.pisos.length >= 1 && e.pisos.length <= 100, 'Defina entre 1 y 100 pisos.');
  e.pisos.forEach((p, i) => {
    v.rango(p.altura, `Altura del piso ${i + 1}`, 1500, 20000, 'mm');
    v.rango(p.peso, `Peso del piso ${i + 1}`, 0, 1e9, 'N');
  });
  if (e.metodoPeriodo === 'analisis') v.rango(e.Tanalisis, 'Período T del análisis', 0.01, 10, 's');
  v.lanzar();

  const t = new Traza();
  const Aa = mun ? mun.Aa : e.AaManual;
  const Av = mun ? mun.Av : e.AvManual;
  t.seccion('Amenaza sísmica', 'NSR-10 A.2.2 y Apéndice A-4');
  if (mun) {
    t.nota(
      `${mun.municipio} (${mun.departamento}), código ${mun.codigo}: zona de amenaza ${mun.zona.toLowerCase()}${mun.nota ? `. ${mun.nota}` : ''}.`,
      'NSR-10 Apéndice A-4',
    );
    t.advertir(
      'Si el municipio tiene un estudio de microzonificación sísmica adoptado, deben usarse sus espectros (A.2.9).',
    );
  } else t.nota('Aa y Av ingresados manualmente.');
  t.valor('Coeficiente de aceleración pico efectiva', Aa, '', 'A_a', undefined, 'NSR-10 A.2.2');
  t.valor('Coeficiente de velocidad pico efectiva', Av, '', 'A_v', undefined, 'NSR-10 A.2.2');

  t.seccion('Efectos locales e importancia', 'NSR-10 A.2.4 y A.2.5');
  const Fa = interpolarTabla(TABLA_FA[e.suelo], Aa);
  const Fv = interpolarTabla(TABLA_FV[e.suelo], Av);
  t.valor(`Fa (perfil ${e.suelo}, interpolado con Aa)`, Fa, '', 'F_a', undefined, 'NSR-10 Tabla A.2.4-3');
  t.valor(
    `Fv (perfil ${e.suelo}, interpolado con Av)`,
    Fv,
    '',
    'F_v',
    undefined,
    'NSR-10 Tabla A.2.4-4 y Decreto 092/2011',
  );
  const I = IMPORTANCIA[e.grupo];
  t.valor(`Coeficiente de importancia (grupo ${e.grupo})`, I, '', 'I', undefined, 'NSR-10 Tabla A.2.5-1');

  t.seccion('Espectro elástico de aceleraciones', 'NSR-10 A.2.6');
  const p = { Aa, Av, Fa, Fv, I };
  const { T0, TC, TL } = periodosEspectro(p);
  t.valor(
    'Período T0',
    T0,
    's',
    'T_0 = 0.1\\frac{A_vF_v}{A_aF_a}',
    `0.1\\frac{${n(Av)}\\cdot${n(Fv, 3)}}{${n(Aa)}\\cdot${n(Fa, 3)}}`,
    'NSR-10 ec. A.2.6-6',
  );
  t.valor(
    'Período TC',
    TC,
    's',
    'T_C = 0.48\\frac{A_vF_v}{A_aF_a}',
    `0.48\\frac{${n(Av)}\\cdot${n(Fv, 3)}}{${n(Aa)}\\cdot${n(Fa, 3)}}`,
    'NSR-10 ec. A.2.6-2',
  );
  t.valor('Período TL', TL, 's', 'T_L = 2.4F_v', `2.4\\cdot${n(Fv, 3)}`, 'NSR-10 ec. A.2.6-4');
  t.valor(
    'Meseta',
    ESPECTRO.meseta * Aa * Fa * I,
    'g',
    'S_a = 2.5A_aF_aI',
    `2.5\\cdot${n(Aa)}\\cdot${n(Fa, 3)}\\cdot${n(I, 2)}`,
    'NSR-10 ec. A.2.6-3',
  );

  // Período
  t.seccion('Período fundamental', 'NSR-10 A.4.2');
  const hn = e.pisos.reduce((s, x) => s + x.altura, 0);
  const ct = TABLA_CT[e.sistema];
  const Cu = Math.max(CU.minimo, CU.a - CU.b * Av * Fv);
  t.valor(
    'Coeficiente Cu',
    Cu,
    '',
    'C_u = 1.75 - 1.2A_vF_v \\ge 1.2',
    `1.75 - 1.2\\cdot${n(Av)}\\cdot${n(Fv, 3)}`,
    'NSR-10 ec. A.4.2-2',
  );
  let Ta: number;
  if (e.metodoPeriodo === 'pisos') {
    Ta = TA_PISOS.coef * e.pisos.length;
    t.valor('Período aproximado', Ta, 's', 'T_a = 0.1N', `0.1\\cdot${e.pisos.length}`, 'NSR-10 ec. A.4.2-5');
    t.verificar(
      'Número de pisos para usar Ta = 0.1N',
      e.pisos.length,
      '<=',
      TA_PISOS.maxPisos,
      'pisos',
      'NSR-10 A.4.2.2',
    );
    t.verificar(
      'Altura promedio de piso para usar Ta = 0.1N',
      hn / e.pisos.length,
      '<=',
      TA_PISOS.maxAlturaPiso,
      'mm',
      'NSR-10 A.4.2.2',
    );
    t.verificar(
      'Ta = 0.1N solo para pórticos de concreto o acero',
      e.sistema === 'porticoConcreto' || e.sistema === 'porticoAcero' ? 0 : 1,
      '<=',
      0,
      '',
      'NSR-10 A.4.2.2',
    );
  } else {
    Ta = ct.Ct * (hn / 1000) ** ct.alfa;
    t.valor(
      `Período aproximado (${ct.texto.toLowerCase()})`,
      Ta,
      's',
      'T_a = C_t h^{\\alpha}',
      `${n(ct.Ct, 3)}\\cdot${n(hn / 1000, 2)}^{${n(ct.alfa, 2)}}`,
      'NSR-10 ec. A.4.2-3 y Tabla A.4.2-1',
    );
  }
  let T = Ta;
  if (e.metodoPeriodo === 'analisis') {
    T = Math.min(e.Tanalisis, Cu * Ta);
    t.valor(
      'Período de diseño',
      T,
      's',
      'T = \\min(T_{análisis},\\ C_uT_a)',
      `\\min(${n(e.Tanalisis, 3)},\\ ${n(Cu * Ta, 3)})`,
      'NSR-10 A.4.2.1',
    );
    if (e.Tanalisis > Cu * Ta) t.nota('El período del análisis excede CuTa: se usa CuTa.', 'NSR-10 A.4.2.1');
  }

  // Fuerza horizontal equivalente
  t.seccion('Fuerza horizontal equivalente', 'NSR-10 A.4.3');
  const Sa = aceleracionEspectral(p, T);
  t.valor('Aceleración espectral para T', Sa, 'g', 'S_a(T)', `T = ${n(T, 3)}\\ \\text{s}`, 'NSR-10 A.2.6');
  const W = e.pisos.reduce((s, x) => s + x.peso, 0);
  const Vs = Sa * W;
  t.valor(
    'Cortante sísmico en la base',
    Vs / 1e3,
    'kN',
    'V_s = S_a\\,g\\,M = S_a W',
    `${n(Sa, 4)}\\cdot${n(W / 1e3)}`,
    'NSR-10 ec. A.4.3-1',
  );
  const k = exponenteK(T);
  t.valor(
    'Exponente k',
    k,
    '',
    'k = 1 (T \\le 0.5);\\ 0.75 + 0.5T;\\ 2 (T > 2.5)',
    `T = ${n(T, 3)}`,
    'NSR-10 A.4.3.2',
  );
  let h = 0;
  const hs = e.pisos.map((x) => (h += x.altura));
  const suma = e.pisos.reduce((s, x, i) => s + x.peso * (hs[i] / 1000) ** k, 0);
  const fuerzas: FuerzaPiso[] = e.pisos.map((x, i) => {
    const Cvx = suma > 0 ? (x.peso * (hs[i] / 1000) ** k) / suma : 0;
    return { nivel: i + 1, hx: hs[i], peso: x.peso, Cvx, Fx: Cvx * Vs, cortante: 0, momento: 0 };
  });
  for (let i = fuerzas.length - 1; i >= 0; i--) {
    fuerzas[i].cortante = fuerzas[i].Fx + (i + 1 < fuerzas.length ? fuerzas[i + 1].cortante : 0);
    const zBase = i > 0 ? hs[i - 1] : 0;
    fuerzas[i].momento = fuerzas.slice(i).reduce((s, f) => s + f.Fx * (f.hx - zBase), 0);
  }
  fuerzas.forEach((f) =>
    t.valor(
      `Nivel ${f.nivel}: fuerza Fx`,
      f.Fx / 1e3,
      'kN',
      'F_x = C_{vx}V_s,\\ C_{vx} = \\frac{m_xh_x^k}{\\sum m_ih_i^k}',
      `C_{vx} = ${n(f.Cvx, 4)}`,
      'NSR-10 ec. A.4.3-2 y A.4.3-3',
    ),
  );
  t.verificar(
    'Equilibrio: ΣFx = Vs',
    fuerzas.reduce((s, f) => s + f.Fx, 0) / 1e3,
    '=',
    Vs / 1e3,
    'kN',
    'NSR-10 A.4.3',
  );
  t.nota(
    'Las fuerzas son del sismo de diseño sin reducir; para el diseño de los elementos se dividen por R (A.3) según el sistema estructural.',
    'NSR-10 A.3.1',
  );

  const curva: { T: number; Sa: number }[] = [];
  const Tmax = Math.max(4, TL * 1.3);
  for (let i = 0; i <= 400; i++) {
    const Ti = (Tmax * i) / 400;
    curva.push({ T: Ti, Sa: aceleracionEspectral(p, Ti) });
  }
  [TC, TL].forEach((Tx) => curva.push({ T: Tx, Sa: aceleracionEspectral(p, Tx) }));
  curva.sort((a, b) => a.T - b.T);

  return t.resultado({
    municipio: mun,
    Aa,
    Av,
    Fa,
    Fv,
    I,
    T0,
    TC,
    TL,
    Ta,
    Cu,
    T,
    Sa,
    k,
    W,
    Vs,
    fuerzas,
    curva,
  });
}
