/**
 * Módulo 3.1 — Losa maciza en dos direcciones apoyada en vigas rígidas o muros: método de los coeficientes de la
 * NSR-10 C.13.9 (tablas C.13.9-1 a C.13.9-4), espesor mínimo C.9.5.3.3, flexión C.10 con mínimo C.10.5.4 / C.7.12,
 * separación C.13.3.2 y C.10.6.4, cortante sin estribos C.11, carga sobre las vigas C.13.9.10 y refuerzo de esquina
 * C.13.3.6. Un panel por cálculo. Unidades internas: N, mm, MPa.
 * Entre filas de la tabla (m cada 0.05) se interpola linealmente (DECISIONES.md).
 */
import { cantidades, type CantidadesObra, type ItemAcero } from '../../cantidades';
import { barra } from '../../norma/nsr10/barras';
import { PHI, VC_COEF, cuantiaRetraccion } from '../../norma/nsr10/concreto';
import {
  CARGA_MIN_VIGA_CORTA_DIV,
  CASO_POR_CONTINUIDAD,
  C_NEGATIVO,
  C_POSITIVO_MUERTA,
  C_POSITIVO_VIVA,
  ESPESOR_MIN_VIGAS_RIGIDAS,
  FRACCION_CARGA,
  FRANJA_COLUMNA_FRACCION,
  M_MINIMO_DOS_DIRECCIONES,
  NEGATIVO_BORDE_DISCONTINUO,
  NUMERAL_C139,
  REDUCCION_FRANJA_COLUMNA,
  REFUERZO_ESQUINA,
  RELACION_M,
  SEPARACION_MAX_DOS_DIRECCIONES,
} from '../../norma/nsr10/losasDosDirecciones';
import { DENSIDADES } from '../../norma/nsr10/materiales';
import { pesoUnitario } from '../../materiales/materiales';
import { Traza, n, type Resultado } from '../../traza';
import { ErrorEntrada, Validador } from '../../validacion';
import { raizFc } from '../cortante';
import { separacionMaxFisuracion, verificarFisuracion } from '../fisuracion';
import { disenarFlexion, revisarFlexion } from '../flexion';

export interface EntradaLosa2D {
  /** Luces libres del panel en X y en Y (mm). */
  lx: number;
  ly: number;
  /** Número de bordes continuos en los extremos de la luz X (bordes paralelos a Y) y de la luz Y. */
  contX: 0 | 1 | 2;
  contY: 0 | 1 | 2;
  /** Bordes discontinuos con viga sin rigidez torsional: negativo = 1/3 del positivo (C.13.9.4.2). */
  negativoBordeDiscontinuo: boolean;
  h: number;
  recubrimiento: number;
  fc: number;
  fy: number;
  barra: number;
  /** Carga muerta sobreimpuesta y viva de servicio (N/mm²). */
  qD: number;
  qL: number;
  pesoPropio: boolean;
  /** Ancho de las vigas de apoyo (mm), para cantidades de obra. */
  anchoVigas: number;
}

export interface DireccionLosa {
  nombre: 'X' | 'Y';
  ln: number;
  corta: boolean;
  d: number;
  /** Coeficientes interpolados. */
  Cneg: number | null;
  CposD: number;
  CposL: number;
  fraccionCarga: number;
  /** Momentos por metro de ancho en la franja central (N·mm/m). */
  MuNeg: number;
  MuNegDiscontinuo: number;
  MuPos: number;
  /** Refuerzo de la franja central. */
  sPos: number;
  sNeg: number;
  sNegDisc: number;
  /** Refuerzo de la franja de columnas (promedio 2/3 del central, C.13.9.7). */
  sPosColumna: number;
  sNegColumna: number;
  /** Cortante por metro en el borde perpendicular a esta dirección y carga sobre la viga. */
  Vu: number;
  phiVc: number;
  cargaViga: number;
}

export interface ValoresLosa2D {
  m: number;
  caso: number;
  qu: number;
  qDu: number;
  qLu: number;
  hMin: number;
  a: DireccionLosa;
  b: DireccionLosa;
  esquinas: number;
  sEsquina: number;
  longitudEsquina: number;
  cantidades: CantidadesObra;
}

/** Interpolación lineal en m (tablas de 1.00 a 0.50 cada 0.05) del coeficiente de un caso. */
export function coeficiente(tabla: (number | null)[][], m: number, caso: number): number | null {
  const ms = RELACION_M;
  const mm = Math.min(1, Math.max(M_MINIMO_DOS_DIRECCIONES, m));
  let k = ms.findIndex((x) => x <= mm + 1e-12);
  if (k <= 0) k = 0;
  const v1 = tabla[k][caso - 1];
  if (Math.abs(ms[k] - mm) < 1e-12 || k === 0) return v1;
  const v0 = tabla[k - 1][caso - 1];
  if (v0 === null || v1 === null) return null;
  const tt = (mm - ms[k]) / (ms[k - 1] - ms[k]);
  return v1 + (v0 - v1) * tt;
}

export function calcularLosa2D(e: EntradaLosa2D): Resultado<ValoresLosa2D> {
  const v = new Validador();
  v.rango(e.lx, 'Luz libre en X', 500, 15000, 'mm').rango(e.ly, 'Luz libre en Y', 500, 15000, 'mm');
  v.rango(e.h, 'Espesor h', 60, 600, 'mm').rango(e.recubrimiento, 'Recubrimiento', 15, 100, 'mm');
  v.rango(e.fc, "f'c", 17, 80, 'MPa').rango(e.fy, 'fy', 240, 550, 'MPa');
  v.rango(e.qD, 'Carga muerta sobreimpuesta', 0, 0.1, 'N/mm²').rango(e.qL, 'Carga viva', 0, 0.1, 'N/mm²');
  v.rango(e.anchoVigas, 'Ancho de las vigas', 0, 2000, 'mm');
  v.lanzar();
  const t = new Traza();
  const Ab = barra(e.barra).area;
  const db = barra(e.barra).db;

  // Dirección corta (a) y larga (b)
  const xCorta = e.lx <= e.ly;
  const lna = Math.min(e.lx, e.ly);
  const lnb = Math.max(e.lx, e.ly);
  const nA = xCorta ? e.contX : e.contY;
  const nB = xCorta ? e.contY : e.contX;
  t.seccion('Geometría y caso del panel', NUMERAL_C139);
  const m = t.valor(
    'Relación de luces libres m',
    lna / lnb,
    '',
    'm = \\ell_{na}/\\ell_{nb}',
    `${n(lna)}/${n(lnb)}`,
    'NSR-10 C.13.9',
  );
  if (m < M_MINIMO_DOS_DIRECCIONES)
    throw new ErrorEntrada([
      `m = ${m.toFixed(3)} < 0.5: la losa trabaja en una dirección (C.13.9.3). Use el módulo de losas en una dirección; el negativo paralelo a la luz larga se toma con m = 0.5.`,
    ]);
  const caso = CASO_POR_CONTINUIDAD[`${nA},${nB}`];
  t.paso({
    descripcion: `Bordes continuos: ${nA} en los extremos de la luz corta y ${nB} en los de la luz larga → caso ${caso} de las tablas C.13.9-1 a C.13.9-4.`,
    numeral: 'NSR-10 C.13.9.4',
  });

  // Espesor mínimo (vigas rígidas: αfm > 2)
  t.seccion('Espesor mínimo', 'NSR-10 C.9.5.3.3(c)');
  const E = ESPESOR_MIN_VIGAS_RIGIDAS;
  const beta = lnb / lna;
  const hMin = t.valor(
    'Espesor mínimo con vigas rígidas (αfm > 2)',
    Math.max((lnb * (E.base + e.fy / E.divFy)) / (E.c0 + E.cBeta * beta), E.minimo),
    'mm',
    'h_{min} = \\dfrac{\\ell_n(0.8 + f_y/1400)}{36 + 9\\beta} \\ge 90\\ \\text{mm}',
    `\\dfrac{${n(lnb)}(0.8 + ${n(e.fy)}/1400)}{36 + 9\\cdot${n(beta, 3)}}`,
    'NSR-10 C.9.5.3.3(c), ec. (C.9-13)',
  );
  t.verificar('Espesor h ≥ h mínimo', e.h, '>=', hMin, 'mm', 'NSR-10 C.9.5.3.3');
  t.nota(
    'El método exige vigas rígidas: αf ≥ 2 o, en losas macizas, altura de la viga ≥ 3h (C.13.9.1.1). Con ello se cumple también αf ≥ 0.8 en bordes discontinuos (C.9.5.3.3(d)).',
    'NSR-10 C.13.9.1.1',
  );

  // Cargas
  t.seccion('Cargas mayoradas', 'NSR-10 C.9.2.1');
  const gamma = pesoUnitario(DENSIDADES['Concreto reforzado']);
  const qPP = e.pesoPropio ? gamma * e.h : 0;
  if (e.pesoPropio)
    t.valor(
      'Peso propio',
      qPP * 1e3,
      'kN/m²',
      '\\gamma_c h',
      `${n(gamma * 1e6, 1)}\\cdot${n(e.h / 1000, 3)}`,
      'NSR-10 B.3.2',
    );
  const D = qPP + e.qD;
  const qDu = t.valor('Carga muerta mayorada', 1.2 * D * 1e3, 'kN/m²', 'q_{Du} = 1.2\\,q_D') / 1e3;
  const qLu = t.valor('Carga viva mayorada', 1.6 * e.qL * 1e3, 'kN/m²', 'q_{Lu} = 1.6\\,q_L') / 1e3;
  const qu12 = qDu + qLu;
  const qu14 = 1.4 * D;
  const qu =
    t.valor(
      'Carga total mayorada',
      Math.max(qu12, qu14) * 1e3,
      'kN/m²',
      'q_u = \\max(1.2D + 1.6L,\\ 1.4D)',
      `\\max(${n(qu12 * 1e3)},\\ ${n(qu14 * 1e3)})`,
      'NSR-10 C.9.2.1',
    ) / 1e3;
  if (qu14 > qu12) t.nota('Gobierna 1.4D: los momentos positivos se calculan con q_Du = 1.4D y q_Lu = 0.');
  const qDuPos = qu14 > qu12 ? qu14 : qDu;
  const qLuPos = qu14 > qu12 ? 0 : qLu;

  // Alturas efectivas: la dirección corta va en la capa exterior
  const dA = e.h - e.recubrimiento - db / 2;
  const dB = dA - db;
  const sMax2h = SEPARACION_MAX_DOS_DIRECCIONES.factorH * e.h;
  const sFis = separacionMaxFisuracion(e.fy, e.recubrimiento).sMax;
  const asMin = cuantiaRetraccion(e.fy) * 1000 * e.h;
  const g = { b: 1000, h: e.h };

  const armar = (Mu: number, d: number, etiqueta: string, positivo: boolean) => {
    const dz = disenarFlexion(t, {
      Mu,
      g,
      d,
      dp: e.recubrimiento + db / 2,
      fc: e.fc,
      fy: e.fy,
      positivo,
      asMin: {
        valor: asMin,
        formula: 'A_{s,min} = \\rho_t\\,b\\,h',
        sustitucion: `${n(cuantiaRetraccion(e.fy), 4)}\\cdot1000\\cdot${n(e.h)}`,
        numeral: 'NSR-10 C.10.5.4 y C.7.12.2.1',
      },
    });
    t.verificar(
      `${etiqueta}: no requiere refuerzo a compresión (1 = sí; aumente h)`,
      dz.doble ? 1 : 0,
      '<=',
      0,
      '',
      'NSR-10 C.10.3.5',
    );
    const sCalc = (Ab * 1000) / dz.As;
    const s = Math.max(50, Math.floor(Math.min(sCalc, sMax2h, sFis) / 10) * 10);
    t.valor(
      `${etiqueta}: separación de ${barra(e.barra).id}`,
      s,
      'mm',
      's = \\min\\left(\\frac{A_b\\cdot1000}{A_s},\\ 2h,\\ s_{fis}\\right)',
      `\\min\\left(\\frac{${n(Ab)}\\cdot1000}{${n(dz.As, 0)}},\\ ${n(sMax2h)},\\ ${n(sFis, 0)}\\right)`,
      'NSR-10 C.13.3.2 y C.10.6.4',
    );
    revisarFlexion(t, {
      g,
      capas: [{ y: d, As: (Ab * 1000) / s }],
      fc: e.fc,
      fy: e.fy,
      positivo,
      Mu,
      etiqueta,
    });
    t.verificar(`${etiqueta}: separación ≤ 2h`, s, '<=', sMax2h, 'mm', 'NSR-10 C.13.3.2');
    verificarFisuracion(t, { etiqueta, s, cc: e.recubrimiento, fy: e.fy });
    return s;
  };

  const direccion = (dir: 'a' | 'b'): DireccionLosa => {
    const corta = dir === 'a';
    const nombre: 'X' | 'Y' = corta === xCorta ? 'X' : 'Y';
    const ln = corta ? lna : lnb;
    const d = corta ? dA : dB;
    const nCont = corta ? nA : nB;
    const Cneg = coeficiente(C_NEGATIVO[dir], m, caso);
    const CposD = coeficiente(C_POSITIVO_MUERTA[dir], m, caso)!;
    const CposL = coeficiente(C_POSITIVO_VIVA[dir], m, caso)!;
    const fr = coeficiente(FRACCION_CARGA[dir], m, caso)!;
    const sub = corta ? 'a' : 'b';
    t.seccion(
      `Dirección ${nombre} (luz ${corta ? 'corta' : 'larga'} ℓn${sub} = ${n(ln / 1000, 3)} m)`,
      NUMERAL_C139,
    );
    t.paso({
      descripcion: 'Coeficientes de las tablas (interpolados en m)',
      formula: `C_{${sub},neg} = ${Cneg === null ? '\\text{—}' : n(Cneg, 4)},\\ C_{${sub},D} = ${n(CposD, 4)},\\ C_{${sub},L} = ${n(CposL, 4)},\\ q_${sub} = ${n(fr, 3)}`,
      numeral: 'NSR-10 Tablas C.13.9-1 a C.13.9-4',
    });
    // Momentos por metro de ancho (N·mm/m): (N/mm²)·mm²·1000 mm
    const MuPosN = (CposD * qDuPos + CposL * qLuPos) * ln ** 2 * 1000;
    t.valor(
      'Momento positivo en la franja central',
      MuPosN / 1e6,
      'kN·m/m',
      `M_{${sub},pos} = (C_{${sub},D}\\,q_{Du} + C_{${sub},L}\\,q_{Lu})\\,\\ell_{n${sub}}^2`,
      `(${n(CposD, 4)}\\cdot${n(qDuPos * 1e3)} + ${n(CposL, 4)}\\cdot${n(qLuPos * 1e3)})\\cdot${n(ln / 1000, 3)}^2`,
      `NSR-10 ${corta ? '(C.13-8)' : '(C.13-9)'}`,
    );
    const MuNegN = Cneg !== null ? Cneg * qu * ln ** 2 * 1000 : 0;
    if (Cneg !== null)
      t.valor(
        'Momento negativo en los bordes continuos',
        MuNegN / 1e6,
        'kN·m/m',
        `M_{${sub},neg} = C_{${sub},neg}\\,q_u\\,\\ell_{n${sub}}^2`,
        `${n(Cneg, 4)}\\cdot${n(qu * 1e3)}\\cdot${n(ln / 1000, 3)}^2`,
        'NSR-10 Tabla C.13.9-1',
      );
    const MuNegDisc = nCont < 2 && e.negativoBordeDiscontinuo ? NEGATIVO_BORDE_DISCONTINUO * MuPosN : 0;
    if (MuNegDisc > 0)
      t.valor(
        'Momento negativo en los bordes discontinuos',
        MuNegDisc / 1e6,
        'kN·m/m',
        'M_{neg,disc} = M_{pos}/3',
        undefined,
        'NSR-10 C.13.9.4.2',
      );

    t.seccion(`Dirección ${nombre}: refuerzo por metro`, 'NSR-10 C.13.3');
    const sPos = armar(MuPosN, d, `${nombre} franja central (+)`, true);
    const sNeg = MuNegN > 0 ? armar(MuNegN, dA, `${nombre} franja central (−) borde continuo`, false) : 0;
    const sNegDisc = MuNegDisc > 0 ? armar(MuNegDisc, dA, `${nombre} (−) borde discontinuo`, false) : 0;
    // Franja de columnas: el momento baja linealmente de M (límite con la franja central) a M/3 (borde): promedio 2/3
    const fCol = (1 + REDUCCION_FRANJA_COLUMNA) / 2;
    t.nota(
      `Franja de columnas: el momento varía de su valor total a 1/3 en el borde del panel; se arma con el promedio ${n(fCol, 3)}·M.`,
      'NSR-10 C.13.9.7',
    );
    const sPosColumna = armar(fCol * MuPosN, d, `${nombre} franja de columnas (+)`, true);
    const sNegColumna = MuNegN > 0 ? armar(fCol * MuNegN, dA, `${nombre} franja de columnas (−)`, false) : 0;

    // Cortante en los bordes perpendiculares a esta dirección (C.13.9.9) y carga sobre la viga (C.13.9.10)
    t.seccion(`Dirección ${nombre}: cortante y carga sobre las vigas`, 'NSR-10 C.13.9.9 y C.13.9.10');
    // Fuerzas por unidad de ancho en N/mm (numéricamente igual a kN/m)
    const Vu = t.valor(
      'Cortante por metro en el borde (carga de la dirección repartida por igual a ambos apoyos)',
      (fr * qu * ln) / 2,
      'kN/m',
      `V_u = q_${sub}\\,q_u\\,\\ell_{n${sub}}/2`,
      `${n(fr, 3)}\\cdot${n(qu * 1e3)}\\cdot${n(ln / 1000, 3)}/2`,
      'NSR-10 C.13.9.9 y Tabla C.13.9-4',
    );
    const phiVc = t.valor(
      'Resistencia a cortante por metro',
      PHI.cortante * VC_COEF * raizFc(e.fc) * d,
      'kN/m',
      "\\phi V_c = \\phi\\,0.17\\lambda\\sqrt{f'_c}\\,b\\,d",
      `0.75\\cdot0.17\\sqrt{${n(e.fc)}}\\cdot1000\\cdot${n(d)}\\ \\text{N por metro}`,
      'NSR-10 C.11.2.1.1',
    );
    t.verificar(
      `${nombre}: Vu ≤ φVc (sin refuerzo de cortante)`,
      Vu,
      '<=',
      phiVc,
      'kN/m',
      'NSR-10 C.11.4.6.1',
    );
    // La dirección a (corta) descarga en las vigas largas; la dirección b, en las vigas cortas (C.13.9.10)
    let cargaViga = Vu;
    if (!corta) {
      const minimo = t.valor(
        'Carga mínima sobre la viga de la luz corta (área en triángulo a 45°)',
        (qu * lna) / CARGA_MIN_VIGA_CORTA_DIV,
        'kN/m',
        'q_u\\,\\ell_{na}/3',
        `${n(qu * 1e3)}\\cdot${n(lna / 1000, 3)}/3`,
        'NSR-10 C.13.9.10.1',
      );
      cargaViga = Math.max(Vu, minimo);
    }
    t.valor(
      `Carga uniforme sobre cada viga ${corta ? 'larga (de longitud ℓnb)' : 'corta (de longitud ℓna)'} aportada por este panel`,
      cargaViga,
      'kN/m',
      undefined,
      undefined,
      'NSR-10 C.13.9.10',
    );
    return {
      nombre,
      ln,
      corta,
      d,
      Cneg,
      CposD,
      CposL,
      fraccionCarga: fr,
      MuNeg: MuNegN,
      MuNegDiscontinuo: MuNegDisc,
      MuPos: MuPosN,
      sPos,
      sNeg,
      sNegDisc,
      sPosColumna,
      sNegColumna,
      Vu,
      phiVc,
      cargaViga,
    };
  };
  const a = direccion('a');
  const b = direccion('b');

  // Refuerzo de esquina (C.13.3.6): esquinas exteriores donde se encuentran dos bordes discontinuos
  const esquinas = (2 - nA) * (2 - nB);
  let sEsquina = 0;
  const longitudEsquina = REFUERZO_ESQUINA.fraccionLuz * lnb;
  if (esquinas > 0) {
    t.seccion('Refuerzo de esquina', 'NSR-10 C.13.3.6');
    const Mmax = Math.max(a.MuPos, b.MuPos);
    t.valor(
      'Momento de diseño de esquina (positivo máximo por unidad de ancho)',
      Mmax / 1e6,
      'kN·m/m',
      undefined,
      undefined,
      'NSR-10 C.13.3.6.1',
    );
    sEsquina = armar(Mmax, dB, 'Esquina (arriba y abajo, dos capas)', true);
    t.valor(
      `Extensión desde cada una de las ${esquinas} esquinas exteriores`,
      longitudEsquina,
      'mm',
      '\\ell_{nb}/5',
      undefined,
      'NSR-10 C.13.3.6.3',
    );
  }

  // Cantidades de obra (estimación del panel)
  const items: ItemAcero[] = [];
  const bv = e.anchoVigas;
  const piezas = (ancho: number, s: number) => (s > 0 ? Math.ceil(ancho / s) + 1 : 0);
  const anchoCol = FRANJA_COLUMNA_FRACCION * lna; // por lado
  for (const dir of [a, b]) {
    const otro = dir === a ? b : a;
    const anchoCentral = otro.ln - 2 * anchoCol;
    const lInf = dir.ln + bv; // de eje a eje de las vigas
    items.push({
      numero: e.barra,
      descripcion: `Inferior ${dir.nombre} franja central`,
      cantidad: piezas(anchoCentral, dir.sPos),
      longitud: lInf,
    });
    items.push({
      numero: e.barra,
      descripcion: `Inferior ${dir.nombre} franjas de columnas`,
      cantidad: 2 * piezas(anchoCol, dir.sPosColumna),
      longitud: lInf,
    });
    const nCont = dir.corta ? nA : nB;
    // Superior en bordes continuos: se estima ℓn/3 hacia el panel más medio ancho de viga (solo la parte de este panel)
    const lSup = dir.ln / 3 + bv / 2;
    if (dir.sNeg > 0)
      items.push({
        numero: e.barra,
        descripcion: `Superior ${dir.nombre} bordes continuos (aporte del panel)`,
        cantidad: nCont * (piezas(anchoCentral, dir.sNeg) + 2 * piezas(anchoCol, dir.sNegColumna)),
        longitud: lSup,
      });
    if (dir.sNegDisc > 0)
      items.push({
        numero: e.barra,
        descripcion: `Superior ${dir.nombre} bordes discontinuos`,
        cantidad: (2 - nCont) * piezas(otro.ln, dir.sNegDisc),
        longitud: lSup + barra(e.barra).db * 12,
      });
  }
  if (esquinas > 0)
    items.push({
      numero: e.barra,
      descripcion: 'Esquinas (2 capas arriba y 2 abajo)',
      cantidad: esquinas * 4 * piezas(longitudEsquina, sEsquina),
      longitud: longitudEsquina,
    });
  const cant = cantidades(items, lna * lnb * e.h, lna * lnb);
  t.nota(
    'Cantidades estimadas del panel: barras superiores con ℓn/3 hacia el panel; la longitud definitiva sale del despiece (C.12).',
  );

  return t.resultado({
    m,
    caso,
    qu,
    qDu: qDuPos,
    qLu: qLuPos,
    hMin,
    a,
    b,
    esquinas,
    sEsquina,
    longitudEsquina,
    cantidades: cant,
  });
}
