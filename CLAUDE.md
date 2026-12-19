# Proyecto: web app profesional de cálculo para ingeniería civil (Colombia)

## Misión
Construye completa, de principio a fin y sin detenerte a pedir aprobación entre fases, una web app profesional de cálculo para ingenieros civiles en Colombia. Debe funcionar en cualquier navegador (celular y computador) e incluir los 8 grupos de módulos descritos abajo. La referencia funcional es el producto para calculadoras "SERIES H". No copies su código, nombre, marca ni textos.

Soy Camilo Pabón, desarrollador en Popayán. Este documento es la especificación completa. Trabaja de forma autónoma hasta terminar todas las fases o hasta que se agote la sesión. Si la sesión se corta, en la siguiente retomas desde `ROADMAP.md` sin que tenga que explicarte nada.

## Reglas de trabajo autónomo
1. **Al iniciar**: este documento ya está en la raíz como `CLAUDE.md`. Crea `ROADMAP.md` con todos los módulos de las 8 fases, cada uno con casillas: motor, pruebas, interfaz, memoria de cálculo, desplegado.
2. **Al iniciar cada sesión**: lee `CLAUDE.md`, `ROADMAP.md` y `PENDIENTES.md`, ejecuta las pruebas y continúa con el primer módulo sin terminar.
3. **Orden**: fase por fase y módulo por módulo. No empieces un módulo nuevo dejando el anterior con pruebas fallando.
4. **Commits**: uno por cada etapa cerrada de cada módulo, con mensajes en español. Push y despliegue al cerrar cada fase.
5. **No te detengas a pedir aprobación.** Toma las decisiones de diseño de software tú mismo, documéntalas en `DECISIONES.md` y sigue.
6. **Valores normativos: nunca los inventes.** Coeficientes, tablas, factores φ, Aa y Av por municipio, Fa y Fv, cuantías, recubrimientos, longitudes de desarrollo: todo sale de los PDF de la carpeta `docs/normas/` y lleva en el código el numeral de la norma. Si falta un documento o no puedes leer un valor con certeza, no lo adivines: anótalo en `PENDIENTES.md` (qué falta, para qué módulo y qué numeral), deja el módulo marcado como "bloqueado por norma" y sigue con el siguiente. Los módulos que no dependen de normas (métodos clásicos, matricial, hidráulica básica, métodos numéricos, circuitos) nunca deben quedar bloqueados.
7. **Usa subagentes** para tareas independientes en paralelo (por ejemplo, buscar casos de prueba en libros o revisar un módulo terminado), pero la integración y los commits los haces tú.
8. **Revisión adversarial**: al cerrar cada fase, lanza un subagente que no haya escrito el código para que revise los módulos de esa fase contra la norma y los casos de prueba, y corrige lo que encuentre antes de seguir.
9. **Comunicación**: en español, breve. Al final de cada sesión dame un resumen de máximo 10 líneas: qué quedó terminado, qué quedó bloqueado y qué necesito entregarte.

## Stack
- React + Vite + TypeScript estricto, mobile-first.
- Vitest para pruebas unitarias y Playwright para pruebas de extremo a extremo de los flujos principales.
- PWA con service worker: debe funcionar sin internet una vez cargada (se usa en obra).
- Proyectos en IndexedDB. Sincronización opcional con Firebase (Auth con Google + Firestore) en la fase transversal; la app debe funcionar completa sin iniciar sesión.
- Despliegue en GitHub Pages con GitHub Actions (repositorio camilopmapp/app-ingenieria-civil). El workflow ejecuta pruebas y lint antes de desplegar; si fallan, no despliega.
- ESLint y Prettier configurados.
- Gráficos en SVG generado por código. Para modelos 3D (fase 7) usa Three.js.
- Cálculo matricial con una librería probada (por ejemplo, ml-matrix o mathjs) o con implementación propia cubierta por pruebas.

## Arquitectura obligatoria
- **Motor separado de la interfaz.** `src/engine/<grupo>/<modulo>/` con funciones puras en TypeScript, sin React ni DOM. La interfaz vive en `src/ui/`.
- **Unidades.** Internamente SI coherente: N, mm, MPa, s. La interfaz trabaja en kN, m, MPa y también en kgf, tf, cm, kgf/cm², con conversión en una sola capa (`src/engine/units.ts`).
- **Traza de cálculo.** Cada función devuelve el resultado y una lista de pasos: descripción, fórmula (en LaTeX, renderizada con KaTeX), valores sustituidos, resultado, unidad y numeral de la norma.
- **Verificaciones explícitas.** Cada chequeo normativo se devuelve como "cumple / no cumple" con su valor y su límite. Un incumplimiento nunca se oculta y se muestra en rojo.
- **Validación de entradas.** Rangos físicos razonables y mensajes claros en español. Nada de NaN ni resultados vacíos en pantalla.
- **Memoria de cálculo.** Vista imprimible (CSS de impresión, para guardar como PDF desde el navegador) con encabezado del proyecto (nombre, ingeniero, matrícula, fecha), datos de entrada, la traza completa, las verificaciones, los gráficos, las cantidades de obra y la advertencia legal.
- **Cantidades de obra** en los módulos de diseño: acero (kg, por diámetro), concreto (m³) y, cuando aplique, formaleta (m²).
- **Advertencia visible** en la app y en cada memoria: es una herramienta de apoyo; los resultados deben ser revisados por un ingeniero con matrícula profesional, que es el responsable del diseño.

## Diseño de interfaz
- Aspecto sobrio y profesional, tipo software de ingeniería: tipografía clara, buena jerarquía, modo claro y oscuro.
- Menú principal por grupos (Concreto, Análisis, Hidráulica, Geotecnia, Vías, Ciencias) con búsqueda de módulos.
- Cada módulo con tres zonas: datos de entrada, gráfico y resultados con verificaciones. En celular se apilan.
- Entrada de geometría cómoda en celular: tablas editables con vista previa SVG en vivo.
- Toda la app en español de Colombia.

## Pruebas (requisito, no opcional)
- Cada módulo lleva al menos 3 casos contra ejercicios resueltos publicados (Hibbeler, Kassimali, Chopra, Harmsen, McCormac, Nilson, Braja Das, Ven Te Chow, Saldarriaga, Cárdenas Grisales, Chapra-Canale, Alexander-Sadiku, o ejemplos de la propia norma). En cada prueba anota el libro, la edición, la página y la tolerancia.
- Si un libro usa otra norma u otras unidades, ajusta el caso y explica el ajuste en un comentario.
- Análisis matricial: pruebas de equilibrio (suma de reacciones igual a las cargas) y simetría de la matriz de rigidez.
- Cuando no puedas verificar un caso contra una fuente, márcalo en `PENDIENTES.md` como "sin verificación externa". Nunca escribas una prueba que solo copie la salida de tu propio código.
- Un módulo no está terminado si sus pruebas no pasan.

## Normativa colombiana
No uses E030, E060 ni normas de otros países para diseño. Los módulos de análisis clásico, métodos numéricos y circuitos no dependen de norma: usan los métodos de los libros.

### Archivos en `docs/normas/` y qué módulo usa cada uno
Los PDF de más de 25 MB se dividieron por páginas para poder subirlos (sufijos `_parteN`, `_A`, `_B`). La CCP-14 y las normas de ensayo vienen por secciones, tal como las publica el INVÍAS.

| Archivo(s) | Contenido | Módulos |
|---|---|---|
| `NSR-10_Decreto926-2010_completo.pdf` | NSR-10 completa, edición del Diario Oficial 47.663 (Títulos A a K y apéndices, incluido el A-4 con Aa y Av por municipio) | Fases 1, 3 y 7 |
| `NSR-10_Decreto092-2011.pdf` | Anexo técnico de correcciones generales | Todos los de NSR-10 |
| `NSR-10_Decreto340-2012.pdf` | Modificación parcial | Todos los de NSR-10 |
| `NSR-10_Decreto945-2017.pdf` | Modificación parcial (incluye instrumentación sísmica A.11) | Sismo |
| `NSR-10_Decreto1711-2021.pdf` | Solo el decreto, SIN anexo técnico (ver `PENDIENTES.md`) | Cargas de viento, Aa/Av de Supía |
| `NSR-10_Decreto1401-2023.pdf` y `NSR-10_Decreto1580-2023.pdf` | Evaluación y reducción de vulnerabilidad en mampostería; el 1580 corrige el 1401 | Referencia |
| `RAS_Compilatorio_Res330-2017_Res799-2021.pdf` | Articulado vigente del RAS (Res. 330 de 2017 con los cambios de la Res. 799 de 2021). Usar este primero | Fase 5 |
| `RAS_Resolucion0330-2017_original_parte1.pdf` a `_parte4.pdf` | Resolución 0330 de 2017 original completa (tablas y anexos) | Fase 5 |
| `INVIAS_Manual_Diseno_Geometrico_2008.pdf` | Diseño geométrico (Res. 744 de 2009) | Fase 6 |
| `INVIAS_Pavimentos_Asfalticos_Medios_Altos.pdf` | Pavimentos flexibles, medios y altos volúmenes (1998) | Fase 6 |
| `INVIAS_Pavimentos_Asfalticos_Bajos_2007.pdf` y `..._Fe_de_erratas.pdf` | Pavimentos flexibles, bajos volúmenes | Fase 6 |
| `INVIAS_Pavimentos_Concreto_2008.pdf` | Pavimentos rígidos | Fase 6 |
| `INVIAS_Manual_Drenaje_2009.pdf` | Drenaje vial | Fases 5 y 6 |
| `INVIAS_Normas_Ensayo_2013_*.pdf` | Normas INV E 2013 por secciones: 100 (suelos: granulometría, límites, Proctor, CBR), 200 (agregados), 300, 400 (mezclas asfálticas), 600, 700 y 800. La sección 700-800 primera parte está dividida en `_A` y `_B` | Fase 4 |
| `CCP-14_PREFACIO.pdf` y `CCP-14_SECCION_01` a `_15` | Norma Colombiana de Diseño de Puentes (Res. 108 de 2015), una sección por archivo | Fase 7 |

### Reglas sobre las normas
- Las modificaciones prevalecen sobre el texto original. Antes de transcribir un valor de la NSR-10, revisa si algún decreto modificatorio cambió ese numeral.
- Si un archivo de la tabla no está en la carpeta, sigue el procedimiento de `PENDIENTES.md` y continúa con otro módulo.
- La NSR-10 sigue vigente, pero su actualización está en curso (la AIS tiene la propuesta AIS 100-24). Por eso, todos los valores normativos (tablas, coeficientes, Aa/Av por municipio) van en archivos de datos versionados en `src/engine/norma/nsr10/`, nunca escritos dentro de las fórmulas. Cuando salga la norma nueva se agrega `src/engine/norma/<nueva>/` sin tocar el motor.
- Las NTC de ICONTEC no son necesarias: usa los datos que la NSR-10 ya trae.
- Las curvas IDF del IDEAM (hidrología) son datos, no norma: el módulo debe permitir ingresarlas a mano.
- Si encuentras que una norma fue actualizada o reemplazada, anótalo en `PENDIENTES.md`.

## Módulos

### Fase 0. Núcleo
Unidades, gestor de proyectos (crear, guardar, duplicar, eliminar, exportar e importar JSON), base de materiales (f'c, fy, Es, pesos unitarios), barras colombianas n.º 2 a n.º 11 (diámetro, área, peso por metro), motor de traza, memoria de cálculo, PWA, workflow de despliegue.

### Fase 1. Concreto armado básico (NSR-10 Título C)
1. Vigas simplemente apoyadas y continuas: análisis, flexión simple y doblemente reforzada, cortante, deflexiones y despiece.
2. Columnas: diagrama de interacción P–M uniaxial, verificación de cargas, refuerzo transversal.
3. Losas en una dirección: macizas y aligeradas.
4. Zapatas aisladas: presiones con excentricidad, cortante en una dirección, punzonamiento, flexión.
5. Pórticos y armaduras 2D por rigidez: desplazamientos, reacciones, fuerzas internas y diagramas.
6. Espectro sísmico NSR-10: municipio (Aa y Av del Apéndice A-4), tipo de suelo, grupo de uso, Fa y Fv, gráfica Sa(T) y fuerza horizontal equivalente.

### Fase 2. Análisis estructural
Métodos clásicos (Cross, Kani, pendiente-deflexión, trabajo virtual, Castigliano, tres momentos), líneas de influencia y trenes de carga, círculo de Mohr y esfuerzos combinados, pandeo de Euler, vigas hiperestáticas, recipientes a presión, propiedades de cualquier sección poligonal, catálogo de perfiles de acero, método matricial paso a paso con fines didácticos (mostrando cada matriz).

### Fase 3. Concreto y acero avanzado
Losas en dos direcciones y losas planas, vigas sismorresistentes (DES y DMO), vigas con cartelas, columnas esbeltas (magnificación de momentos), flexión biaxial con superficie de interacción 3D, zapatas combinadas y conectadas, losas de cimentación, pilotes y dados, escaleras (rectas, en U, en L, autoportantes), muros de contención (voladizo y gravedad), muros de sótano, muros estructurales, vigas y columnas de acero (Título F).

### Fase 4. Geotecnia
Granulometría con curva, límites de Atterberg, clasificación SUCS y AASHTO, Proctor, consolidación (asentamientos y tiempo), triaxial y corte directo con envolvente de Mohr-Coulomb, capacidad portante (Terzaghi, Meyerhof, Hansen), estabilidad de taludes (Fellenius, Bishop), capacidad de pilotes, empujes de tierra.

### Fase 5. Hidráulica
Fluidos: presión sobre superficies y compuertas, flotación y estabilidad, Bernoulli. Tuberías con bombas (Darcy-Weisbach, Colebrook, Hazen-Williams, curva del sistema). Redes de agua por Hardy Cross y método del gradiente. Canales: 15 secciones, Manning, flujo crítico, resalto hidráulico, perfiles de flujo gradualmente variado. Hidrología: parámetros de cuencas, distribuciones (normal, log-normal, Gumbel, Pearson III, log-Pearson III y otras), curvas IDF, método racional, hidrogramas unitarios. Obras de riego: bocatomas, desarenadores, sifones. Alcantarillado según RAS.

### Fase 6. Topografía y vías
Nivelación, poligonales (cierre y compensación), curvas de nivel, curvas horizontales circulares, espirales, peralte, curvas verticales (INVÍAS), pavimentos flexibles y rígidos (AASHTO 93 y método INVÍAS).

### Fase 7. Dinámica y sismo avanzado
Análisis modal 3D (Three.js para el modelo), análisis espectral con NSR-10, tiempo-historia con integración de Newmark, edificios 3D con derivas según NSR-10 Título A, puentes (vigas T, pilas y estribos) con CCP-14.

### Fase 8. Ciencias
Métodos numéricos (raíces, sistemas lineales, interpolación, integración, EDO, ajuste de curvas). Circuitos DC y AC, Thévenin y Norton, transitorios RL, RC y RLC, Laplace, diagramas de Bode, sistemas trifásicos, series de Fourier.

### Fase transversal (al final)
Sincronización con Firebase, exportación CSV de resultados, página de ayuda por módulo con las fórmulas usadas y las referencias, y pantalla "Acerca de" con la advertencia legal.

## Criterio de terminado
La app está terminada cuando todos los módulos de `ROADMAP.md` están completos o marcados como "bloqueado por norma" con su causa en `PENDIENTES.md`, todas las pruebas pasan, el sitio está desplegado en GitHub Pages, funciona sin internet y una memoria de cálculo de cada grupo se imprime correctamente.

## Empieza ahora
Crea `ROADMAP.md`, `PENDIENTES.md` y `DECISIONES.md`, monta el núcleo y avanza sin detenerte. Primera entrada de `PENDIENTES.md`: falta el anexo técnico del Decreto 1711 de 2021 (Figura B.6.4-1 de vientos y Aa/Av de Supía); no uses esos valores hasta que esté.
