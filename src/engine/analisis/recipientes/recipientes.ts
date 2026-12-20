/**
 * Módulo 2.11 — Recipientes a presión cilíndricos y esféricos: pared delgada (r/t ≥ 10) y pared gruesa (Lamé),
 * con presión interna y externa, criterios de von Mises y Tresca, presión admisible y espesor requerido.
 * Es un módulo de mecánica de materiales (no normativo).
 * Referencias: Hibbeler, "Mecánica de materiales", sec. 8.1; Timoshenko, "Resistencia de materiales", t. II,
 * cap. 9 (cilindros de pared gruesa); Boresi y Schmidt, "Advanced Mechanics of Materials", cap. 11.
 * Unidades: N, mm, MPa. Esfuerzos de tracción positivos.
 */
import { Traza, n, type Resultado } from '../../traza';
import { Validador } from '../../validacion';

export type FormaRecipiente = 'cilindro' | 'esfera';
export type TeoriaRecipiente = 'auto' | 'delgada' | 'gruesa';

export interface EntradaRecipiente {
  forma: FormaRecipiente;
  /** Radio interior a (mm). */
  a: number;
  /** Espesor de la pared t (mm). */
  t: number;
  /** Presión interna (MPa). */
  pi: number;
  /** Presión externa (MPa); solo se considera en pared gruesa. */
  pe: number;
  /** Cilindro con tapas (genera esfuerzo longitudinal). */
  tapas: boolean;
  teoria: TeoriaRecipiente;
  E: number;
  nu: number;
  /** Esfuerzo admisible (MPa); 0 = no verificar. */
  sAdm: number;
}

export interface EsfuerzosPunto {
  r: number;
  /** Circunferencial (tangencial). */
  sT: number;
  /** Longitudinal (cilindro) o meridional (esfera, igual a sT). */
  sZ: number;
  /** Radial. */
  sR: number;
  vonMises: number;
  tresca: number;
}

export interface ValoresRecipiente {
  relacion: number;
  teoria: 'delgada' | 'gruesa';
  interior: EsfuerzosPunto;
  exterior: EsfuerzosPunto;
  perfil: EsfuerzosPunto[];
  /** Cambio del radio interior (mm). */
  dRadio: number;
  /** Presión interna admisible por el criterio de von Mises (MPa), con pe actual; NaN si sAdm = 0. */
  pAdm: number;
  /**
   * Con presión externa, presión interna mínima por debajo de la cual la pared excede el admisible a compresión
   * (0 si no hay tal límite).
   */
  pAdmMin: number;
  /** Espesor requerido por pared delgada (mm), NaN si sAdm = 0. */
  tReq: number;
}

function criterios(sT: number, sZ: number, sR: number) {
  const vonMises = Math.sqrt(((sT - sZ) ** 2 + (sZ - sR) ** 2 + (sR - sT) ** 2) / 2);
  const tresca = Math.max(sT, sZ, sR) - Math.min(sT, sZ, sR);
  return { vonMises, tresca };
}

/** Esfuerzos en el radio r (a ≤ r ≤ b) para una teoría dada; lineal en (pi, pe). */
function esfuerzos(e: EntradaRecipiente, teoria: 'delgada' | 'gruesa', r: number, pi = e.pi, pe = e.pe) {
  const a = e.a;
  const b = e.a + e.t;
  let sT: number, sZ: number, sR: number;
  if (teoria === 'delgada') {
    // Hibbeler 8.1: σ1 = pr/t, σ2 = pr/2t con r interior; el radial varía de −p (interior) a 0 (exterior).
    const p = pi;
    sT = e.forma === 'cilindro' ? (p * a) / e.t : (p * a) / (2 * e.t);
    sZ = e.forma === 'cilindro' ? (e.tapas ? (p * a) / (2 * e.t) : 0) : sT;
    sR = -p * (1 - (r - a) / e.t) + 0; // + 0 evita mostrar −0
  } else if (e.forma === 'cilindro') {
    // Lamé: σθ = A + B/r², σr = A − B/r², σz = A (tapas cerradas)
    const A = (pi * a ** 2 - pe * b ** 2) / (b ** 2 - a ** 2);
    const B = ((pi - pe) * a ** 2 * b ** 2) / (b ** 2 - a ** 2);
    sT = A + B / r ** 2;
    sR = A - B / r ** 2;
    sZ = e.tapas ? A : 0;
  } else {
    // Esfera gruesa: σt = A + B/(2r³), σr = A − B/r³
    const A = (pi * a ** 3 - pe * b ** 3) / (b ** 3 - a ** 3);
    const B = ((pi - pe) * a ** 3 * b ** 3) / (b ** 3 - a ** 3);
    sT = A + B / (2 * r ** 3);
    sR = A - B / r ** 3;
    sZ = sT;
  }
  return { r, sT, sZ, sR, ...criterios(sT, sZ, sR) };
}

export function calcularRecipiente(e: EntradaRecipiente): Resultado<ValoresRecipiente> {
  const v = new Validador();
  v.rango(e.a, 'Radio interior a', 1, 1e5, 'mm').rango(e.t, 'Espesor t', 0.1, 1e5, 'mm');
  v.rango(e.pi, 'Presión interna', 0, 1e4, 'MPa').rango(e.pe, 'Presión externa', 0, 1e4, 'MPa');
  v.rango(e.E, 'Módulo de elasticidad E', 1, 1e6, 'MPa').rango(e.nu, 'Relación de Poisson ν', 0, 0.5, '');
  v.condicion(e.sAdm >= 0, 'El esfuerzo admisible no puede ser negativo.');
  v.lanzar();
  const t = new Traza();
  const a = e.a;
  const b = a + e.t;
  const rel = a / e.t;
  const teoria: 'delgada' | 'gruesa' = e.teoria === 'auto' ? (rel >= 10 ? 'delgada' : 'gruesa') : e.teoria;
  const cil = e.forma === 'cilindro';

  t.seccion('Clasificación de la pared', 'Hibbeler, Mecánica de materiales, sec. 8.1');
  t.valor('Relación r/t', rel, '', 'r/t = a/t', `${n(a)}/${n(e.t)}`);
  t.paso({
    descripcion:
      teoria === 'delgada'
        ? 'Se usa la teoría de pared delgada (válida para r/t ≥ 10).'
        : 'Se usa la solución de Lamé para pared gruesa.',
  });
  if (teoria === 'delgada' && rel < 10)
    t.advertir('r/t < 10: la teoría de pared delgada subestima el esfuerzo circunferencial máximo.');
  if (teoria === 'delgada' && e.pe > 0)
    t.advertir('La teoría de pared delgada no considera la presión externa; use pared gruesa.');

  const interior = esfuerzos(e, teoria, a);
  const exterior = esfuerzos(e, teoria, b);
  t.seccion('Esfuerzos principales');
  if (teoria === 'delgada') {
    t.valor(
      'Esfuerzo circunferencial',
      interior.sT,
      'MPa',
      cil ? '\\sigma_1 = \\dfrac{p\\,r}{t}' : '\\sigma = \\dfrac{p\\,r}{2t}',
      cil ? `${n(e.pi)}\\cdot${n(a)}/${n(e.t)}` : `${n(e.pi)}\\cdot${n(a)}/(2\\cdot${n(e.t)})`,
    );
    if (cil)
      t.valor(
        'Esfuerzo longitudinal',
        interior.sZ,
        'MPa',
        e.tapas ? '\\sigma_2 = \\dfrac{p\\,r}{2t}' : '\\sigma_2 = 0 \\text{ (sin tapas)}',
      );
    t.valor('Esfuerzo radial en la cara interior', interior.sR, 'MPa', '\\sigma_r = -p');
  } else {
    t.paso({
      descripcion: cil
        ? 'Constantes de Lamé para el cilindro'
        : 'Constantes de la solución de Lamé para la esfera',
      formula: cil
        ? 'A = \\dfrac{p_i a^2 - p_e b^2}{b^2-a^2},\\quad B = \\dfrac{(p_i-p_e)a^2b^2}{b^2-a^2},\\quad \\sigma_\\theta = A + \\dfrac{B}{r^2},\\ \\sigma_r = A - \\dfrac{B}{r^2}'
        : 'A = \\dfrac{p_i a^3 - p_e b^3}{b^3-a^3},\\quad B = \\dfrac{(p_i-p_e)a^3b^3}{b^3-a^3},\\quad \\sigma_t = A + \\dfrac{B}{2r^3},\\ \\sigma_r = A - \\dfrac{B}{r^3}',
      sustitucion: `a = ${n(a)},\\ b = ${n(b)},\\ p_i = ${n(e.pi)},\\ p_e = ${n(e.pe)}`,
    });
    t.valor('σθ en la cara interior', interior.sT, 'MPa');
    t.valor('σθ en la cara exterior', exterior.sT, 'MPa');
    t.valor('σr en la cara interior', interior.sR, 'MPa');
    t.valor(
      cil ? 'Esfuerzo longitudinal σz' : 'Esfuerzo meridional (igual al tangencial)',
      interior.sZ,
      'MPa',
      cil ? (e.tapas ? '\\sigma_z = A' : '\\sigma_z = 0') : undefined,
    );
  }
  t.seccion('Criterios de falla en la cara interior');
  t.valor(
    'Esfuerzo de von Mises',
    interior.vonMises,
    'MPa',
    '\\sigma_{vm} = \\sqrt{\\tfrac12[(\\sigma_\\theta-\\sigma_z)^2+(\\sigma_z-\\sigma_r)^2+(\\sigma_r-\\sigma_\\theta)^2]}',
  );
  t.valor('Esfuerzo de Tresca (σmáx − σmín)', interior.tresca, 'MPa');

  // Cambio de radio interior: ε_θ = [σθ − ν(σr + σz)]/E, con σr = −pi en la cara interior (se incluye el radial,
  // a diferencia de la fórmula simplificada de pared delgada que lo desprecia).
  const dRadio = (a * (interior.sT - e.nu * (interior.sR + interior.sZ))) / e.E;
  t.valor(
    'Aumento del radio interior',
    dRadio,
    'mm',
    '\\Delta a = \\dfrac{a}{E}[\\sigma_\\theta - \\nu(\\sigma_r + \\sigma_z)]',
  );

  let pAdm = NaN;
  let pAdmMin = 0;
  let tReq = NaN;
  if (e.sAdm > 0) {
    t.seccion('Verificación con el esfuerzo admisible');
    // von Mises es homogéneo de grado 1 en las presiones: con pe = 0 la presión admisible es lineal.
    if (e.pe === 0 || teoria === 'delgada') {
      const unit = esfuerzos(e, teoria, a, 1, 0).vonMises;
      pAdm = e.sAdm / unit;
      t.valor('Presión interna admisible (von Mises)', pAdm, 'MPa');
      if (teoria === 'delgada' && e.pe > 0)
        t.nota('Con pared delgada la presión externa no interviene: la presión admisible es la de pe = 0.');
    } else {
      // Con pe fija, σvm(pi) en cada radio es la norma de una función afín de pi: convexa, y su máximo en el espesor
      // está en una de las caras. El conjunto admisible {pi ≥ 0 : σvm ≤ σadm} es entonces un intervalo [pMin, pAdm]
      // (o vacío): se halla el mínimo por sección dorada y los extremos por bisección.
      const vm = (p: number) =>
        Math.max(esfuerzos(e, teoria, a, p).vonMises, esfuerzos(e, teoria, b, p).vonMises);
      let hi = Math.max(1, 2 * e.pe);
      while (vm(hi) < e.sAdm && hi < 1e7) hi *= 2;
      let [x0, x1] = [0, hi];
      const g = (Math.sqrt(5) - 1) / 2;
      for (let k = 0; k < 200; k++) {
        const c = x1 - g * (x1 - x0);
        const d = x0 + g * (x1 - x0);
        if (vm(c) <= vm(d)) x1 = d;
        else x0 = c;
      }
      const pOpt = (x0 + x1) / 2;
      const raiz = (lo: number, hiB: number, crece: boolean) => {
        for (let k = 0; k < 200; k++) {
          const m = (lo + hiB) / 2;
          if (vm(m) <= e.sAdm === crece) lo = m;
          else hiB = m;
        }
        return (lo + hiB) / 2;
      };
      if (vm(pOpt) > e.sAdm) {
        t.advertir(
          'Con la presión externa dada, ninguna presión interna cumple el esfuerzo admisible: la presión admisible no está definida.',
        );
      } else {
        pAdm = raiz(pOpt, hi, true);
        t.valor('Presión interna admisible máxima (von Mises)', pAdm, 'MPa');
        if (vm(0) > e.sAdm) {
          pAdmMin = raiz(0, pOpt, false);
          t.valor('Presión interna mínima para no exceder el admisible (von Mises)', pAdmMin, 'MPa');
        }
      }
    }
    tReq = cil ? (e.pi * a) / e.sAdm : (e.pi * a) / (2 * e.sAdm);
    t.valor(
      'Espesor requerido por pared delgada (esfuerzo circunferencial)',
      tReq,
      'mm',
      cil ? 't = \\dfrac{p\\,r}{\\sigma_{adm}}' : 't = \\dfrac{p\\,r}{2\\sigma_{adm}}',
    );
    const vmMax = Math.max(interior.vonMises, exterior.vonMises);
    t.verificar('Esfuerzo de von Mises máximo ≤ esfuerzo admisible', vmMax, '<=', e.sAdm, 'MPa');
    const sTmax = Math.max(Math.abs(interior.sT), Math.abs(exterior.sT));
    t.verificar('Esfuerzo circunferencial ≤ esfuerzo admisible', sTmax, '<=', e.sAdm, 'MPa');
  }

  const perfil: EsfuerzosPunto[] = [];
  for (let k = 0; k <= 40; k++) perfil.push(esfuerzos(e, teoria, a + (e.t * k) / 40));
  return t.resultado({ relacion: rel, teoria, interior, exterior, perfil, dRadio, pAdm, pAdmMin, tReq });
}
