import type { ReactNode } from 'react';
import type { GrupoId } from '../tipos';

/**
 * Íconos lineales de 48×48 dibujados a mano para cada módulo. El trazo usa currentColor y el
 * relleno de las piezas de concreto usa la clase `ic-relleno`, para respetar el modo claro y oscuro.
 */
const apoyo = (x: number, y: number) => <path d={`M${x} ${y} l-4 6 h8 z`} />;

const ICONOS: Record<string, ReactNode> = {
  barras: (
    <>
      <circle cx="12" cy="24" r="5" />
      <circle cx="26" cy="24" r="7" />
      <circle cx="40" cy="24" r="3.5" />
      <path d="M7 36 h38" strokeDasharray="2 3" />
    </>
  ),
  vigas: (
    <>
      <rect x="4" y="16" width="40" height="9" className="ic-relleno" />
      {apoyo(8, 25)}
      {apoyo(40, 25)}
      <path d="M6 40 q18 -10 36 0" />
    </>
  ),
  columnas: (
    <>
      <rect x="17" y="6" width="14" height="36" className="ic-relleno" />
      <circle cx="21" cy="11" r="1.5" />
      <circle cx="27" cy="11" r="1.5" />
      <circle cx="21" cy="37" r="1.5" />
      <circle cx="27" cy="37" r="1.5" />
      <path d="M24 2 v4 M20 4 l4 2 4 -2" />
    </>
  ),
  losas: (
    <>
      <rect x="4" y="18" width="40" height="7" className="ic-relleno" />
      <path d="M10 25 v8 M24 25 v8 M38 25 v8" />
      <path d="M4 14 h40" strokeDasharray="3 3" />
    </>
  ),
  'losa-dos-direcciones': (
    <>
      <path d="M6 14 l14 -8 h22 l-14 8 z" className="ic-relleno" />
      <path d="M6 14 v24 M28 14 v24 M42 6 v24" />
      <path d="M13 10 l18 0 M17 8 l4 4" />
    </>
  ),
  'losa-plana': (
    <>
      <path d="M4 16 h40 v6 h-40 z" className="ic-relleno" />
      <path d="M14 22 v18 M34 22 v18" />
      <path d="M10 22 h8 v3 h-8 z M30 22 h8 v3 h-8 z" />
      <path d="M8 34 l6 -6 6 6" strokeDasharray="2 2" />
    </>
  ),
  'viga-cartelas': (
    <>
      <path d="M4 16 H44 V30 L34 24 H14 L4 30 Z" className="ic-relleno" />
      {apoyo(4, 30)}
      {apoyo(44, 30)}
    </>
  ),
  'columna-esbelta': (
    <>
      <path d="M20 6 Q30 24 20 42" strokeDasharray="3 3" />
      <rect x="17" y="6" width="10" height="36" className="ic-relleno" />
      <path d="M22 0 v5 m-3 -3 l3 3 3 -3" />
      <path d="M36 30 l6 -6 M36 24 l6 6" />
    </>
  ),
  biaxial: (
    <>
      <path d="M8 40 L24 32 L40 40 L24 46 Z" className="ic-relleno" />
      <path d="M24 32 V4 M8 40 Q10 18 24 6 Q38 18 40 40" />
      <path d="M24 46 Q22 24 24 6" strokeDasharray="3 3" />
    </>
  ),
  'zapata-combinada': (
    <>
      <rect x="4" y="30" width="40" height="10" className="ic-relleno" />
      <rect x="10" y="10" width="6" height="20" />
      <rect x="32" y="10" width="6" height="20" />
      <path d="M6 44 v2 M14 44 v2 M22 44 v2 M30 44 v2 M38 44 v2" />
    </>
  ),
  'zapata-conectada': (
    <>
      <rect x="2" y="32" width="14" height="10" className="ic-relleno" />
      <rect x="30" y="32" width="16" height="10" className="ic-relleno" />
      <rect x="2" y="27" width="36" height="5" />
      <rect x="3" y="10" width="6" height="17" />
      <rect x="35" y="10" width="6" height="22" />
    </>
  ),
  'losa-cimentacion': (
    <>
      <path d="M2 36 L16 28 H46 L32 36 Z" className="ic-relleno" />
      <path d="M2 36 v5 h30 v-5 M32 41 l14 -8 v-5" />
      <rect x="12" y="14" width="4" height="16" />
      <rect x="30" y="14" width="4" height="16" />
      <rect x="22" y="20" width="4" height="12" />
    </>
  ),
  'dado-pilotes': (
    <>
      <rect x="6" y="14" width="36" height="12" className="ic-relleno" />
      <rect x="20" y="4" width="8" height="10" />
      <path d="M12 26 v18 M18 26 v18 M30 26 v18 M36 26 v18" />
    </>
  ),
  escalera: (
    <>
      <path d="M4 42 h8 v-7 h8 v-7 h8 v-7 h8 v-7 h8" />
      <path d="M4 46 L44 18" strokeWidth={1} />
    </>
  ),
  'muro-contencion': (
    <>
      <path d="M14 6 h6 v30 h18 v6 H6 v-6 h8 z" className="ic-relleno" />
      <path d="M20 10 l10 0 M20 18 l14 0 M20 26 l18 0" strokeWidth={1} />
    </>
  ),
  'muro-sotano': (
    <>
      <rect x="20" y="6" width="6" height="36" className="ic-relleno" />
      <path d="M6 14 h14 M6 28 h14 M6 42 h36" />
      <path d="M26 10 l12 0 M26 22 l14 0 M26 34 l16 0" strokeWidth={1} />
    </>
  ),
  'muro-estructural': (
    <>
      <rect x="16" y="4" width="16" height="40" className="ic-relleno" />
      <path d="M16 4 h4 v40 h-4 M32 4 h-4 v40 h4" />
      <path d="M4 10 h10 l-3 -3 M14 10 l-3 3" />
    </>
  ),
  aforo: (
    <>
      <path d="M4 14 q20 34 40 0" className="ic-relleno" />
      <path d="M2 14 h44" />
      <path d="M14 14 v14 M24 14 v18 M34 14 v14" strokeDasharray="2 2" />
      <path d="M24 6 v8 M21 9 l3 -3 3 3" />
    </>
  ),
  canal: (
    <>
      <path d="M6.5 20 L10 38 H38 L41.5 20 Z" className="ic-relleno" />
      <path d="M2 6 l8 32 h28 l8 -32" />
    </>
  ),
  tuberia: (
    <>
      <circle cx="12" cy="32" r="8" className="ic-relleno" />
      <path d="M12 32 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 M18 26 h4 v-16 h22 M22 10 v6 h22" />
    </>
  ),
  acueducto: (
    <>
      <rect x="10" y="20" width="28" height="18" className="ic-relleno" />
      <path d="M8 12 h32 v26 h-32 z M4 42 h40 M24 4 v8" />
    </>
  ),
  desarenador: (
    <>
      <rect x="6" y="18" width="36" height="16" className="ic-relleno" />
      <path d="M2 18 h44 M6 14 v24 h36 v-24 M14 24 l3 6 M24 22 l3 8 M34 24 l3 6" />
    </>
  ),
  'viga-sismica': (
    <>
      <rect x="4" y="18" width="40" height="10" className="ic-relleno" />
      <path d="M8 18 v10 M12 18 v10 M16 18 v10 M32 18 v10 M36 18 v10 M40 18 v10" />
      <path d="M6 40 l4 -4 4 4 4 -4 4 4 4 -4 4 4 4 -4 4 4 4 -4" />
    </>
  ),
  zapatas: (
    <>
      <rect x="20" y="6" width="8" height="20" className="ic-relleno" />
      <rect x="8" y="26" width="32" height="8" className="ic-relleno" />
      <path d="M8 40 v-2 M14 40 v-3 M20 40 v-4 M28 40 v-4 M34 40 v-3 M40 40 v-2" />
    </>
  ),
  portico2d: (
    <>
      <path d="M8 40 V10 H40 V40" />
      <path d="M8 25 H40" />
      {apoyo(8, 40)}
      {apoyo(40, 40)}
      <path d="M2 10 h5 m-2 -2 l2 2 -2 2" />
    </>
  ),
  espectro: (
    <>
      <path d="M4 42 H44 M6 44 V4" />
      <path d="M6 34 L12 14 H22 Q28 30 44 36" />
    </>
  ),
  cross: (
    <>
      <path d="M4 26 H44" />
      {apoyo(4, 26)}
      {apoyo(24, 26)}
      {apoyo(44, 26)}
      <path d="M10 16 a6 6 0 1 1 6 6 M32 16 a6 6 0 1 0 -6 6" />
    </>
  ),
  kani: (
    <>
      <path d="M8 40 V12 H40 V40" />
      <path d="M14 12 a6 6 0 1 0 -6 6" />
      <path d="M34 12 a6 6 0 1 1 6 6" />
      <path d="M20 26 h8 M24 22 v8" />
    </>
  ),
  'pendiente-deflexion': (
    <>
      <path d="M4 22 H44" strokeDasharray="3 3" />
      <path d="M4 22 Q24 38 44 22" />
      <path d="M4 22 l10 8 M44 22 l-10 8" />
    </>
  ),
  'trabajo-virtual': (
    <>
      <path d="M4 20 H44" />
      {apoyo(4, 20)}
      {apoyo(44, 20)}
      <path d="M24 4 v12 m-3 -3 l3 3 3 -3" />
      <text x="27" y="10" fontSize="8" stroke="none" fill="currentColor">
        1
      </text>
      <path d="M4 34 Q24 46 44 34" />
    </>
  ),
  castigliano: (
    <>
      <path d="M6 42 H44 M8 44 V4" />
      <path d="M8 42 L40 10" />
      <path d="M8 42 L40 42 L40 10 Z" className="ic-relleno" />
    </>
  ),
  influencia: (
    <>
      <path d="M4 30 H44" />
      {apoyo(4, 30)}
      {apoyo(30, 30)}
      <path d="M4 30 L20 16 L30 30 L44 36" />
      <rect x="10" y="4" width="16" height="6" />
      <circle cx="13" cy="12" r="1.8" />
      <circle cx="23" cy="12" r="1.8" />
    </>
  ),
  mohr: (
    <>
      <path d="M2 24 H46 M10 4 V44" />
      <circle cx="26" cy="24" r="14" />
      <path d="M14 31 L38 17" />
    </>
  ),
  pandeo: (
    <>
      <path d="M24 6 Q34 24 24 42" />
      <path d="M24 6 V42" strokeDasharray="2 3" />
      <path d="M24 0 v5 m-3 -3 l3 3 3 -3" />
      {apoyo(24, 42)}
    </>
  ),
  'vigas-hiperestaticas': (
    <>
      <path d="M8 8 V40" strokeWidth="3" />
      <path d="M8 22 H44" />
      {apoyo(30, 22)}
      {apoyo(44, 22)}
      <path d="M8 34 Q18 26 30 34 T44 34" />
    </>
  ),
  recipientes: (
    <>
      <rect x="10" y="10" width="28" height="28" rx="14" />
      <rect x="14" y="14" width="20" height="20" rx="10" />
      <path d="M24 2 v6 M24 40 v6 M2 24 h6 M40 24 h6" />
    </>
  ),
  'seccion-poligonal': (
    <>
      <path d="M8 40 L6 18 L22 6 L42 14 L40 40 Z" className="ic-relleno" />
      <circle cx="24" cy="26" r="5" />
      <path d="M22 26 h4 M24 24 v4" />
    </>
  ),
  'perfiles-acero': (
    <>
      <path d="M10 6 H38 M10 42 H38 M24 6 V42" strokeWidth="4" />
    </>
  ),
  'matricial-didactico': (
    <>
      <path d="M10 6 H6 V42 H10 M38 6 H42 V42 H38" />
      <path d="M12 14 h6 M22 14 h6 M32 14 h4 M12 24 h6 M22 24 h6 M32 24 h4 M12 34 h6 M22 34 h6 M32 34 h4" />
    </>
  ),
  'tres-momentos': (
    <>
      <path d="M4 20 H44" />
      {apoyo(4, 20)}
      {apoyo(18, 20)}
      {apoyo(32, 20)}
      {apoyo(44, 20)}
      <path d="M4 38 Q11 28 18 38 Q25 28 32 38 Q38 30 44 38" />
    </>
  ),
};

const POR_GRUPO: Record<GrupoId, ReactNode> = {
  concreto: ICONOS.vigas,
  analisis: ICONOS.portico2d,
  hidraulica: <path d="M4 30 q10 -8 20 0 t20 0 M4 38 q10 -8 20 0 t20 0" />,
  geotecnia: <path d="M4 14 H44 M4 24 H44 M4 34 H44" strokeDasharray="4 3" />,
  vias: <path d="M10 44 L20 4 M38 44 L28 4 M24 40 v-6 M24 28 v-6 M24 16 v-6" />,
  ciencias: <path d="M4 24 H44 M24 4 V44 M6 40 Q16 4 24 24 T42 8" />,
};

export function IconoModulo({ id, grupo }: { id: string; grupo: GrupoId }) {
  return (
    <svg
      className="icono-modulo"
      viewBox="-2 -2 52 52"
      width="44"
      height="44"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONOS[id] ?? POR_GRUPO[grupo]}
    </svg>
  );
}
