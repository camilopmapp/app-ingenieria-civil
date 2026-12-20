import type { ModuloDef } from './tipos';

/** Registro de todos los módulos. Las vistas se cargan bajo demanda. */
export const MODULOS: ModuloDef[] = [
  {
    id: 'barras',
    grupo: 'concreto',
    titulo: 'Barras de refuerzo y materiales',
    resumen: 'Tabla de barras No. 2 a No. 11, módulos de elasticidad y densidades de la NSR-10',
    claves: 'varillas acero diametro area peso ec es densidad',
    fase: 0,
    referencias: ['NSR-10 Tabla C.3.5.3-2', 'NSR-10 C.8.5', 'NSR-10 Tabla B.3.2-1'],
    cargar: () => import('./modulos/nucleo/Barras'),
  },
  {
    id: 'vigas',
    grupo: 'concreto',
    titulo: 'Vigas de concreto reforzado',
    resumen:
      'Simples y continuas con voladizos: envolventes, flexión simple y doble, cortante, deflexiones y despiece',
    claves: 'viga continua flexion cortante estribos deflexion despiece refuerzo',
    fase: 1,
    referencias: [
      'NSR-10 C.8.9, C.8.11 (análisis)',
      'NSR-10 C.9.2.1 modificado por el Decreto 092 de 2011 (combinaciones)',
      'NSR-10 C.9.3, C.10 (flexión)',
      'NSR-10 C.11 (cortante)',
      'NSR-10 C.9.5 (deflexiones)',
      'NSR-10 C.7, C.12 (detalles, desarrollo y empalmes)',
    ],
    cargar: () => import('./modulos/concreto/Vigas'),
  },
  {
    id: 'columnas',
    grupo: 'concreto',
    titulo: 'Columnas de concreto reforzado',
    resumen: 'Diagrama de interacción P–M uniaxial, verificación de cargas, cuantías y estribos',
    claves: 'columna interaccion flexocompresion estribos cuantia',
    fase: 1,
    referencias: [
      'NSR-10 C.10.2, C.10.3 (flexocompresión)',
      'NSR-10 C.10.9 (cuantías)',
      'NSR-10 C.7.10.5 y Decreto 092 de 2011 (estribos)',
      'NSR-10 C.9.3.2 (φ)',
    ],
    cargar: () => import('./modulos/concreto/Columnas'),
  },
  {
    id: 'losas',
    grupo: 'concreto',
    titulo: 'Losas en una dirección',
    resumen: 'Macizas y aligeradas: flexión, cortante, espesor mínimo, deflexiones, temperatura y despiece',
    claves: 'losa maciza aligerada nervada nervio viguetas temperatura retraccion entrepiso',
    fase: 1,
    referencias: [
      'NSR-10 C.8.13 y Decretos 092/2011 y 340/2012 (losas nervadas)',
      'NSR-10 C.10.5.4 y C.7.12 (refuerzo mínimo y de temperatura)',
      'NSR-10 C.11.4.6.1 y C.8.13.8 (cortante)',
      'NSR-10 Tabla C.9.5(a) y (b) (espesores y deflexiones)',
    ],
    cargar: () => import('./modulos/concreto/Losas'),
  },
  {
    id: 'losa-dos-direcciones',
    grupo: 'concreto',
    titulo: 'Losas en dos direcciones',
    resumen:
      'Losa maciza apoyada en vigas: método de coeficientes, refuerzo por franjas, cortante, carga en vigas y esquinas',
    claves: 'losa dos direcciones maciza panel coeficientes franja central columnas esquina vigas',
    fase: 3,
    referencias: [
      'NSR-10 C.13.9 y tablas C.13.9-1 a C.13.9-4 (método de los coeficientes)',
      'NSR-10 C.9.5.3.3, ecuación C.9-13 (espesor mínimo)',
      'NSR-10 C.13.3.2 y C.13.3.6 (separación y refuerzo de esquina)',
      'NSR-10 C.10.5.4 y C.7.12 (refuerzo mínimo)',
    ],
    cargar: () => import('./modulos/concreto/LosaDosDirecciones'),
  },
  {
    id: 'losa-plana',
    grupo: 'concreto',
    titulo: 'Losas planas',
    resumen:
      'Losa sin vigas, con o sin ábacos: método directo, franjas, punzonamiento y transferencia de momento',
    claves: 'losa plana reticular sin vigas abaco punzonamiento metodo directo franja columnas placa',
    fase: 3,
    referencias: [
      'NSR-10 C.13.6 (método de diseño directo)',
      'NSR-10 Tabla C.9.5(c) y C.9.5.3.2 (espesores mínimos)',
      'NSR-10 C.11.11.2.1 y C.11.11.7 (punzonamiento y transferencia de momento)',
      'NSR-10 C.13.5.3 y C.13.2.5 (transferencia por flexión y ábacos)',
    ],
    cargar: () => import('./modulos/concreto/LosaPlana'),
  },
  {
    id: 'viga-sismica',
    grupo: 'concreto',
    titulo: 'Vigas sismorresistentes DES y DMO',
    resumen:
      'Requisitos de C.21 para vigas de pórticos: cuantías, relación de resistencias, Mpr y estribos por capacidad',
    claves: 'viga sismica sismorresistente des dmo mpr capacidad confinamiento estribos portico',
    fase: 3,
    referencias: [
      'NSR-10 C.21.5 y Decretos 092/2011 y 340/2012 (vigas DES)',
      'NSR-10 C.21.3.3 y C.21.3.4 (vigas DMO)',
      'NSR-10 C.9.3.4 (φ para cortante) y B.2.4-5 (combinación con sismo)',
    ],
    cargar: () => import('./modulos/concreto/VigaSismica'),
  },
  {
    id: 'viga-cartelas',
    grupo: 'concreto',
    titulo: 'Vigas con cartelas',
    resumen:
      'Vigas continuas con cartelas rectas o parabólicas: análisis con inercia variable, efecto en los momentos, flexión y cortante con d(x)',
    claves: 'cartela acartelada altura variable inercia variable no prismatica viga continua haunch',
    fase: 3,
    referencias: [
      'NSR-10 C.8.7.1 y C.8.7.2 (rigidez y efecto de las cartelas)',
      'NSR-10 C.9.2.1 (Decreto 092/2011) y C.8.11.2 (combinaciones y patrones de carga viva)',
      'NSR-10 C.10, C.11 y C.12.12.3 (flexión, cortante y extensión del refuerzo negativo)',
      'Hibbeler, Structural Analysis, sec. 12.5–12.6 (elementos no prismáticos)',
    ],
    cargar: () => import('./modulos/concreto/VigaCartelas'),
  },
  {
    id: 'columna-esbelta',
    grupo: 'concreto',
    titulo: 'Columnas esbeltas',
    resumen:
      'Magnificación de momentos en pórticos arriostrados y no arriostrados: kℓu/r, Pc, δ, δs, M2,min y verificación con el diagrama P–M',
    claves: 'esbeltez esbelta pandeo magnificacion momentos delta k psi nomograma segundo orden columna',
    fase: 3,
    referencias: [
      'NSR-10 C.10.10 (efectos de esbeltez, ecs. C.10-6 a C.10-21)',
      'NSR-10 C.10.2 y C.10.3 (diagrama de interacción)',
      'Nomogramas de alineamiento: ecuaciones de Julian y Lawrence (MacGregor y Wight, Reinforced Concrete, cap. 12)',
    ],
    cargar: () => import('./modulos/concreto/ColumnaEsbelta'),
  },
  {
    id: 'biaxial',
    grupo: 'concreto',
    titulo: 'Flexión biaxial',
    resumen:
      'Superficie de interacción 3D de columnas rectangulares por compatibilidad, con eje neutro inclinado, y verificación de (Pu, Mux, Muy)',
    claves: 'biaxial flexion superficie interaccion 3d columna esquina mux muy bresler contorno',
    fase: 3,
    referencias: [
      'NSR-10 C.10.2 (hipótesis de diseño) y C.10.3 (principios generales, φPn,max)',
      'NSR-10 C.9.3.2 (factor φ según εt)',
    ],
    cargar: () => import('./modulos/concreto/Biaxial'),
  },
  {
    id: 'zapatas',
    grupo: 'concreto',
    titulo: 'Zapatas aisladas',
    resumen: 'Presiones con excentricidad biaxial, cortante, punzonamiento, flexión y aplastamiento',
    claves: 'zapata cimentacion punzonamiento presion suelo excentricidad aislada',
    fase: 1,
    referencias: [
      'NSR-10 C.15 (cimentaciones)',
      'NSR-10 C.11.11 (cortante en una y dos direcciones, transferencia de momento)',
      'NSR-10 C.10.14 y C.15.8 (aplastamiento y pasadores)',
      'NSR-10 C.10.5.4 y C.7.12 (refuerzo mínimo)',
    ],
    cargar: () => import('./modulos/concreto/Zapatas'),
  },
  {
    id: 'zapata-combinada',
    grupo: 'concreto',
    titulo: 'Zapatas combinadas',
    resumen:
      'Zapata rectangular de dos columnas por el método rígido: dimensiones, presiones, diagramas V y M, punzonamiento, franjas transversales y refuerzo',
    claves: 'zapata combinada cimentacion dos columnas lindero medianera punzonamiento franja transversal',
    fase: 3,
    referencias: [
      'NSR-10 C.15 (zapatas), C.11.11 (cortante en una y dos direcciones), C.10.14 (aplastamiento)',
      'Método rígido: McCormac y Brown, Design of Reinforced Concrete, cap. 12; Nilson, Design of Concrete Structures, cap. 15',
    ],
    cargar: () => import('./modulos/concreto/ZapataCombinada'),
  },
  {
    id: 'zapata-conectada',
    grupo: 'concreto',
    titulo: 'Zapatas conectadas',
    resumen:
      'Columna de lindero con zapata excéntrica unida por viga de enlace a una zapata interior: dimensiones, viga de enlace y diseño de ambas zapatas',
    claves: 'zapata conectada viga enlace amarre lindero medianera excentrica strap cimentacion',
    fase: 3,
    referencias: [
      'NSR-10 C.15 (zapatas), C.10 y C.11 (flexión y cortante de la viga de enlace), C.12 (desarrollo)',
      'McCormac y Brown, Design of Reinforced Concrete, cap. 12; Bowles, Foundation Analysis and Design, cap. 10',
    ],
    cargar: () => import('./modulos/concreto/ZapataConectada'),
  },
  {
    id: 'losa-cimentacion',
    grupo: 'concreto',
    titulo: 'Losas de cimentación',
    resumen:
      'Placa de cimentación por el método rígido convencional: presiones, franjas en x y y con diagramas V–M, punzonamiento en cada columna y mallas de refuerzo',
    claves: 'losa cimentacion placa platea mat franjas punzonamiento metodo rigido',
    fase: 3,
    referencias: [
      'NSR-10 C.15 (cimentaciones), C.11.11 (cortante en dos direcciones), C.7.12 y C.10.5.4 (refuerzo mínimo)',
      'ACI 336.2R; Das, Principles of Foundation Engineering, cap. 6 (método rígido convencional)',
    ],
    cargar: () => import('./modulos/concreto/LosaCimentacion'),
  },
  {
    id: 'dado-pilotes',
    grupo: 'concreto',
    titulo: 'Pilotes y dados',
    resumen:
      'Dado rígido sobre pilotes: reacciones, capacidad y esfuerzos axiales del pilote, flexión, cortante con la regla de C.15.5.4, punzonamiento y refuerzo mínimo del pilote',
    claves: 'pilote pilotes dado cabezal encepado grupo reaccion punzonamiento cimentacion profunda',
    fase: 3,
    referencias: [
      'NSR-10 C.15.2, C.15.5.3, C.15.5.4, C.15.7 y C.15.11 (Tabla C.15.11-1)',
      'Bowles, Foundation Analysis and Design, cap. 18 (dados de pilotes)',
    ],
    cargar: () => import('./modulos/concreto/Dado'),
  },
  {
    id: 'escalera',
    grupo: 'concreto',
    titulo: 'Escaleras',
    resumen:
      'Escaleras rectas, en L, en U y autoportantes como losas en su desarrollo: cargas en proyección, envolvente de momentos, refuerzo, cortante, espesor mínimo y geometría del Título K',
    claves: 'escalera escaleras peldaño huella contrahuella descanso tramo autoportante losa inclinada',
    fase: 3,
    referencias: [
      'NSR-10 Tabla B.4.2.1-1, C.7.12, C.9.5 (Tabla C.9.5(a)), C.10.5, C.11.2 y K.3.8.3 (Decreto 340 de 2012)',
      'Nilson, Design of Concrete Structures, cap. 13; Harmsen, Diseño de estructuras de concreto armado, cap. 12',
    ],
    cargar: () => import('./modulos/concreto/Escalera'),
  },
  {
    id: 'muro-contencion',
    grupo: 'concreto',
    titulo: 'Muros de contención',
    resumen:
      'Muros en voladizo y de gravedad: empuje de Rankine y Mononobe-Okabe, deslizamiento, volcamiento, excentricidad y presiones (Tabla H.6.9-1), diseño de pantalla y zapata o esfuerzos en concreto simple',
    claves:
      'muro contencion voladizo gravedad empuje rankine mononobe okabe deslizamiento volcamiento pantalla talon puntera',
    fase: 3,
    referencias: [
      'NSR-10 H.6 (Tabla H.6.9-1), H.5.2.5, B.2.4.2.6 (Decreto 092 de 2011), C.14.1.2, C.14.3 y C.22',
      'Das, Principles of Foundation Engineering, 7.ª ed., caps. 13 y 14',
    ],
    cargar: () => import('./modulos/concreto/MuroContencion'),
  },
  {
    id: 'muro-sotano',
    grupo: 'concreto',
    titulo: 'Muros de sótano',
    resumen:
      'Muro apoyado en losas y cimentación con empuje en reposo, nivel freático y sobrecarga: viga continua vertical, momentos, reacciones sobre las losas y refuerzo en ambas caras',
    claves: 'muro sotano sótano reposo nivel freatico empuje subterraneo contencion losas apoyos',
    fase: 3,
    referencias: [
      'NSR-10 B.5.1, H.6.4.3, H.6.4.4, B.2.4.2.6 (Decreto 092 de 2011), C.14.3 y C.14.5.3.2',
      'AISC Steel Construction Manual, Tabla 3-23 (vigas con carga triangular)',
    ],
    cargar: () => import('./modulos/concreto/MuroSotano'),
  },
  {
    id: 'muro-estructural',
    grupo: 'concreto',
    titulo: 'Muros estructurales',
    resumen:
      'Muros de cortante DES, DMO y DMI: diagrama de interacción P–M, cortante en el plano, cuantías mínimas y elementos de borde por desplazamientos o esfuerzos',
    claves: 'muro estructural cortante pantalla elemento de borde des dmo dmi sismo interaccion',
    fase: 3,
    referencias: [
      'NSR-10 C.11.9, C.14.3, C.21.9 (Decreto 092 de 2011), C.21.4.4 (Decreto 340 de 2012), C.21.6.4 y C.9.3.4',
      'Wight y MacGregor, Reinforced Concrete: Mechanics and Design, 6.ª ed., cap. 18',
    ],
    cargar: () => import('./modulos/concreto/MuroEstructural'),
  },

  {
    id: 'aforo',
    grupo: 'hidraulica',
    titulo: 'Aforos de caudal',
    resumen: 'Sección-velocidad (molinete), flotador, volumétrico y vertederos, para uso en campo',
    claves:
      'aforo caudal molinete correntometro flotador balde volumetrico vertedero triangular rectangular cipolletti quebrada rio campo',
    fase: 5,
    referencias: [
      'ISO 748, Hidrometría: medición del caudal de líquidos en canales abiertos con molinetes o flotadores',
      'Rantz et al. (1982), Measurement and Computation of Streamflow, USGS Water-Supply Paper 2175, cap. 5',
      'Sotelo Ávila, Hidráulica general, cap. 7 (vertederos)',
      'Chow, Maidment y Mays, Hidrología aplicada, cap. 6',
    ],
    cargar: () => import('./modulos/hidraulica/Aforo'),
  },

  {
    id: 'canal',
    grupo: 'hidraulica',
    titulo: 'Canales: Manning y flujo crítico',
    resumen:
      '15 secciones (abiertas, conductos y cauce natural): tirante normal, caudal, Froude y tirante crítico',
    claves:
      'canal manning tirante normal critico froude seccion trapezoidal circular tuberia alcantarilla herradura ovoide cajon box culvert cuneta acequia cauce natural',
    fase: 5,
    referencias: [
      'Chow, Hidráulica de canales abiertos (Open-Channel Hydraulics, 1959), caps. 2, 4, 5 y 6',
      'French, Hidráulica de canales abiertos, cap. 4',
    ],
    cargar: () => import('./modulos/hidraulica/Canal'),
  },
  {
    id: 'tuberia',
    grupo: 'hidraulica',
    titulo: 'Tuberías con bombas',
    resumen:
      'Pérdidas (Darcy-Colebrook o Hazen-Williams), curva del sistema, punto de operación, potencia y flujo por gravedad',
    claves:
      'tuberia bomba impulsion conduccion gravedad perdidas friccion darcy weisbach colebrook hazen williams curva sistema punto operacion potencia accesorios',
    fase: 5,
    referencias: [
      'Saldarriaga, Hidráulica de tuberías, caps. 1 a 3',
      'White, Mecánica de fluidos, cap. 6',
      'Swamee y Jain (1976), Explicit equations for pipe-flow problems, J. Hydraul. Div. ASCE 102(5)',
    ],
    cargar: () => import('./modulos/hidraulica/Tuberia'),
  },
  {
    id: 'acueducto',
    grupo: 'hidraulica',
    titulo: 'Acueducto: población, caudales y tanque (RAS)',
    resumen:
      'Proyección de población, dotaciones, Qmd, QMD, QMH, caudal por componente y volumen del tanque según la Res. 330/2017',
    claves:
      'acueducto ras resolucion 330 799 poblacion censo proyeccion dotacion neta bruta perdidas caudal medio maximo diario horario k1 k2 tanque almacenamiento regulacion curva masa incendio',
    fase: 5,
    referencias: [
      'Resolución 0330 de 2017 (RAS), arts. 40, 43, 44, 47 y 81, con las modificaciones de la Resolución 799 de 2021',
      'López Cualla, Elementos de diseño para acueductos y alcantarillados, caps. 2 y 3',
    ],
    cargar: () => import('./modulos/hidraulica/Acueducto'),
  },
  {
    id: 'desarenador',
    grupo: 'hidraulica',
    titulo: 'Desarenador (RAS)',
    resumen:
      'Velocidad de asentamiento, retención, dimensiones y verificaciones del art. 55 de la Res. 330/2017; diseño o revisión',
    claves:
      'desarenador sedimentacion arena particula asentamiento stokes hazen retencion velocidad horizontal ras 330 acueducto bocatoma',
    fase: 5,
    referencias: [
      'Resolución 0330 de 2017 (RAS), art. 55, con las modificaciones de la Resolución 799 de 2021',
      'López Cualla, Elementos de diseño para acueductos y alcantarillados, cap. 9',
      'Fair, Geyer y Okun, Purificación de aguas y tratamiento y remoción de aguas residuales',
    ],
    cargar: () => import('./modulos/hidraulica/Desarenador'),
  },
  {
    id: 'portico2d',
    grupo: 'analisis',
    titulo: 'Pórticos y armaduras 2D',
    resumen: 'Método de rigidez: desplazamientos, reacciones, fuerzas internas y diagramas',
    claves: 'portico armadura cercha marco rigidez matricial diagramas momento cortante axial',
    fase: 1,
    referencias: [
      'Kassimali, Matrix Analysis of Structures, 2.ª ed.',
      'McGuire, Gallagher y Ziemian, Matrix Structural Analysis, 2.ª ed.',
    ],
    cargar: () => import('./modulos/analisis/Portico'),
  },
  {
    id: 'espectro',
    grupo: 'analisis',
    titulo: 'Espectro sísmico NSR-10 y fuerza horizontal equivalente',
    resumen: 'Aa y Av por municipio (A-4), Fa, Fv, I, Sa(T), período aproximado y fuerzas por piso',
    claves: 'sismo espectro aa av municipio fa fv fhe cortante basal periodo nsr',
    fase: 1,
    referencias: [
      'NSR-10 A.2.2 y Apéndice A-4, con correcciones del Decreto 092 de 2011',
      'NSR-10 A.2.4 (Tablas A.2.4-3 y A.2.4-4), A.2.5 (Tabla A.2.5-1), A.2.6',
      'NSR-10 A.4.2 y A.4.3 (período y fuerza horizontal equivalente)',
    ],
    cargar: () => import('./modulos/analisis/Espectro'),
  },
  {
    id: 'cross',
    grupo: 'analisis',
    titulo: 'Método de Cross (distribución de momentos)',
    resumen: 'Vigas continuas y pórticos sin desplazamiento lateral, con la tabla de distribución',
    claves: 'cross distribucion momentos hardy viga continua',
    fase: 2,
    referencias: ['Hibbeler, Análisis estructural, cap. 12'],
    cargar: () => import('./modulos/analisis/Cross'),
  },
  {
    id: 'kani',
    grupo: 'analisis',
    titulo: 'Método de Kani',
    resumen: 'Iteración de momentos de giro en vigas continuas y pórticos sin desplazamiento lateral',
    claves: 'kani iteracion momentos giro',
    fase: 2,
    referencias: ['Kani, Cálculo de pórticos de varios pisos; McCormac, Análisis de estructuras'],
    cargar: () => import('./modulos/analisis/Kani'),
  },
  {
    id: 'pendiente-deflexion',
    grupo: 'analisis',
    titulo: 'Método de pendiente-deflexión',
    resumen: 'Ecuaciones de giro de los nudos y su solución',
    claves: 'pendiente deflexion slope deflection giros',
    fase: 2,
    referencias: ['Hibbeler, Análisis estructural, cap. 11'],
    cargar: () => import('./modulos/analisis/PendienteDeflexion'),
  },
  {
    id: 'trabajo-virtual',
    grupo: 'analisis',
    titulo: 'Trabajo virtual (carga unitaria)',
    resumen: 'Desplazamientos y giros de vigas, pórticos y armaduras 2D por el método de la carga unitaria',
    claves: 'trabajo virtual carga unitaria deflexion armadura desplazamiento',
    fase: 2,
    referencias: ['Hibbeler, Análisis estructural, cap. 9; Kassimali, Análisis estructural, cap. 7'],
    cargar: () => import('./modulos/analisis/TrabajoVirtual'),
  },
  {
    id: 'castigliano',
    grupo: 'analisis',
    titulo: 'Teorema de Castigliano',
    resumen: 'Energía de deformación y desplazamientos por el segundo teorema de Castigliano',
    claves: 'castigliano energia deformacion desplazamiento',
    fase: 2,
    referencias: ['Hibbeler, Análisis estructural, cap. 9'],
    cargar: () => import('./modulos/analisis/Castigliano'),
  },
  {
    id: 'influencia',
    grupo: 'analisis',
    titulo: 'Líneas de influencia y trenes de carga',
    resumen:
      'Reacciones, cortantes y momentos en vigas continuas bajo el camión y el tándem CCP-14 o un tren propio',
    claves: 'lineas influencia tren cargas camion tandem ccp-14 puente muller breslau',
    fase: 2,
    referencias: ['Hibbeler, Análisis estructural, caps. 6 y 10', 'CCP-14 3.6.1.2'],
    cargar: () => import('./modulos/analisis/Influencia'),
  },
  {
    id: 'mohr',
    grupo: 'analisis',
    titulo: 'Círculo de Mohr y esfuerzos combinados',
    resumen: 'Esfuerzos principales, cortante máximo, transformación, von Mises y Tresca (plano y triaxial)',
    claves: 'mohr esfuerzos principales combinados von mises tresca transformacion',
    fase: 2,
    referencias: [
      'Beer y Johnston, Mecánica de materiales, cap. 7',
      'Hibbeler, Mecánica de materiales, caps. 8 y 9',
    ],
    cargar: () => import('./modulos/analisis/Mohr'),
  },
  {
    id: 'pandeo',
    grupo: 'analisis',
    titulo: 'Pandeo de Euler',
    resumen: 'Carga crítica de columnas con longitud efectiva teórica y parábola de Johnson',
    claves: 'pandeo euler columna esbeltez carga critica johnson',
    fase: 2,
    referencias: [
      'Hibbeler, Mecánica de materiales, cap. 13',
      'Timoshenko y Gere, Theory of Elastic Stability',
    ],
    cargar: () => import('./modulos/analisis/Pandeo'),
  },
  {
    id: 'vigas-hiperestaticas',
    grupo: 'analisis',
    titulo: 'Vigas hiperestáticas',
    resumen: 'Método de las fuerzas con apoyos elásticos y asentamientos; diagramas M, V y elástica',
    claves: 'viga hiperestatica indeterminada metodo fuerzas flexibilidad redundante resorte asentamiento',
    fase: 2,
    referencias: ['Hibbeler, Análisis estructural, cap. 10', 'Kassimali, Análisis estructural, cap. 13'],
    cargar: () => import('./modulos/analisis/VigasHiperestaticas'),
  },
  {
    id: 'recipientes',
    grupo: 'analisis',
    titulo: 'Recipientes a presión',
    resumen: 'Cilindros y esferas de pared delgada y gruesa (Lamé), von Mises, presión admisible',
    claves: 'recipiente presion cilindro esfera tanque tuberia lame pared delgada gruesa',
    fase: 2,
    referencias: [
      'Hibbeler, Mecánica de materiales, sec. 8.1',
      'Timoshenko, Resistencia de materiales, t. II, cap. 9',
    ],
    cargar: () => import('./modulos/analisis/Recipientes'),
  },
  {
    id: 'seccion-poligonal',
    grupo: 'analisis',
    titulo: 'Propiedades de sección',
    resumen:
      'Área, centroide, inercias, ejes principales y módulos elástico y plástico de cualquier polígono',
    claves: 'seccion propiedades poligono centroide inercia modulo plastico ejes principales radio giro',
    fase: 2,
    referencias: ['Hibbeler, Estática, cap. 10', 'Beer y Johnston, Estática, cap. 9'],
    cargar: () => import('./modulos/analisis/SeccionPoligonal'),
  },
  {
    id: 'perfiles-acero',
    grupo: 'analisis',
    titulo: 'Catálogo de perfiles de acero',
    resumen: 'W, HP, S, C, L, WT, HSS y tubería: dimensiones y propiedades (base AISC v15.0 en SI)',
    claves: 'perfil acero catalogo w hss tubular angulo canal ipe propiedades',
    fase: 2,
    referencias: ['AISC Shapes Database v15.0', 'AISC Steel Construction Manual, 15.ª ed., parte 1'],
    cargar: () => import('./modulos/analisis/Perfiles'),
  },
  {
    id: 'matricial-didactico',
    grupo: 'analisis',
    titulo: 'Método matricial paso a paso',
    resumen: "Matrices k', T, Tᵀk'T, ensamblaje, partición, solución y fuerzas en los extremos (didáctico)",
    claves: 'matricial rigidez paso a paso didactico ensamblaje matriz transformacion kassimali',
    fase: 2,
    referencias: [
      'Kassimali, Matrix Analysis of Structures, caps. 3, 5 y 6',
      'Hibbeler, Análisis estructural, caps. 14–16',
    ],
    cargar: () => import('./modulos/analisis/Matricial'),
  },
  {
    id: 'tres-momentos',
    grupo: 'analisis',
    titulo: 'Ecuación de los tres momentos',
    resumen: 'Clapeyron para vigas continuas, con empotramientos, voladizos y asentamientos de apoyos',
    claves: 'tres momentos clapeyron viga continua asentamiento',
    fase: 2,
    referencias: ['Beer y Johnston, Mecánica de materiales; Timoshenko, Resistencia de materiales'],
    cargar: () => import('./modulos/analisis/TresMomentos'),
  },
];

export const moduloPorId = (id: string): ModuloDef | undefined => MODULOS.find((m) => m.id === id);

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function buscarModulos(texto: string): ModuloDef[] {
  const t = sinTildes(texto.trim());
  if (!t) return MODULOS;
  const palabras = t.split(/\s+/);
  return MODULOS.filter((m) => {
    const heno = sinTildes(`${m.titulo} ${m.resumen} ${m.claves ?? ''} ${m.referencias.join(' ')}`);
    return palabras.every((p) => heno.includes(p));
  });
}
