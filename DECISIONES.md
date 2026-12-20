# DECISIONES DE DISEÑO

1. **Stack**: React 19 + Vite 8 + TypeScript 5.9 estricto. Vitest 5 para unitarias, Playwright 1.63 (fijado a la versión del navegador instalado) para extremo a extremo.
2. **Enrutamiento por hash** (`#/modulo/id`) sin librería: GitHub Pages no reescribe rutas y el service worker queda simple.
3. **Unidades internas**. Estructuras, concreto, acero y geotecnia: N, mm, MPa, s (como pide `CLAUDE.md`). Hidráulica, vías y topografía: SI base (m, s, kg, Pa, m³/s), porque los manuales RAS e INVÍAS y los libros de referencia trabajan así y llevar caudales a mm³/s solo agrega errores de escala. La conversión de la interfaz vive solo en `src/engine/units.ts`, que define cada magnitud con su unidad interna.
4. **g = 9.8 m/s²** para convertir kgf↔N, como usa la NSR-10 (B.3.2, A.2). La tonelada fuerza es 1000 kgf.
5. **Traza**: cada cálculo usa `Traza` (`src/engine/traza.ts`); los pasos guardan LaTeX, la sustitución, el resultado, la unidad y el numeral. Las verificaciones guardan valor, límite, sentido de la comparación y numeral.
6. **Datos normativos** en `src/engine/norma/nsr10/*.ts` como constantes tipadas con el numeral de origen; el motor los recibe o los importa por un índice de norma, nunca escribe números normativos dentro de las fórmulas.
7. **Proyectos** en IndexedDB con `idb`. Un proyecto guarda encabezado (nombre, ingeniero, matrícula, fecha) y una lista de cálculos (id de módulo + entradas). Exportación/importación en JSON versionado.
8. **Diseño a flexión controlado por tracción**: el diseño (no la revisión) busca As con εt ≥ 0.005 (φ = 0.90). Si no basta, agrega refuerzo a compresión (C.10.3.5.1). La revisión del refuerzo colocado sí usa φ según εt (C.9.3.2) y exige εt ≥ 0.004 (C.10.3.5).
9. **Concreto de peso normal (λ = 1)** en los módulos del Título C. La expresión "otros casos, No. 7 y mayores" de la tabla C.12.2.2 trae un λ extra en el numerador (errata evidente frente a ACI 318-08); con λ = 1 no tiene efecto. Se usa la ecuación general C.12.2.3.
10. **Vigas**: análisis elástico con Ig de la sección rectangular (C.8.8 permite rigideces razonables); momentos de diseño en la cara de los apoyos (C.8.9.3); Vu a d de la cara (C.11.1.3.1); patrones de carga viva de C.8.11.2 más cada vano aislado. Combinaciones 1.4D y 1.2D + 1.6L del C.9.2.1 modificado (Decreto 092/2011).
11. **Despiece de vigas**: barras inferiores por tramo con traslapo Clase B centrado en los apoyos interiores y gancho de 90° en los exteriores; barras superiores adicionales hasta el punto de inflexión + max(d, 12db, ℓn/16) y al menos ℓd desde la cara (C.12.10, C.12.12); 2 barras superiores corridas de montaje. Longitud comercial de barra configurable (12 m por defecto, no es valor normativo).
12. **Pruebas sin página verificada**: no hay acceso a los libros en esta sesión. Las pruebas de concreto comparan con fórmulas cerradas de los libros calculadas dentro de la prueba (independientes del método numérico del motor). Quedan listadas en PENDIENTES.md como "sin verificación externa" hasta contrastarlas con ejercicios con página.
13. **Losas en una dirección**: franja de 1 m (maciza) o un nervio con su ancho aferente analizado como viga T (aligerada), con el mismo análisis por rigidez y patrones de carga que las vigas (`src/engine/concreto/continua.ts`). Mínimo de flexión en macizas según C.10.5.4 (cuantía de C.7.12.2.1, sin la regla de 4/3, que es de vigas); en nervios, C.10.5.1. Sin estribos: se exige Vu ≤ φVc (C.11.4.6.1 (a) y (c)), con Vc + 10 % en nervadas (C.8.13.8). La altura del nervio para el límite "≤ 5 veces su ancho" (C.8.13.2) se toma como el espesor total h (lado conservador). Loseta según C.8.13.6 renumerado por el Decreto 340/2012 (45 mm, 40 mm sobre aligeramientos permanentes, ≥ 1/20 de la luz libre entre nervios). Barras inferiores corridas por tramo penetrando 75 mm más allá del eje de cada apoyo (aproximación para cantidades; C.12.11.1 pide al menos 150 mm del refuerzo positivo dentro del apoyo).
14. **Zapatas aisladas**: columna centrada. Presión de contacto sin tracción con un plano q = q0 + gx·x + gy·y resuelto por Newton (cuadratura de Gauss 2×2 por celda) cuando hay despegue. Servicio: D + L (más el peso de la zapata y el relleno) contra la presión admisible del estudio de suelos; diseño con presión neta de 1.4D y 1.2D + 1.6L, y con las combinaciones adicionales que ingrese el usuario (sismo, viento) para no fijar factores de reducción que dependen del estudio geotécnico. Punzonamiento con transferencia de momento (C.11.11.7) tomando conservadoramente el momento completo de la columna; Jc de la sección crítica rectangular (expresión de mecánica). Capa inferior: barras de la dirección larga.
15. **Espectro NSR-10**: el A-4 vive en `src/engine/norma/nsr10/municipios.ts` con las 29 correcciones del Decreto 092 de 2011 (cada una con nota del valor original). Supía queda bloqueada con error hasta tener el anexo del Decreto 1711 de 2021. Fv se interpola con Av (corrección del Decreto 092 a A.2.4.5.6). La FHE entrega fuerzas sin dividir por R; el perfil F exige estudio de sitio y no se ofrece.
16. **Métodos clásicos (Cross, Kani, pendiente-deflexión)**: comparten modelo (`src/engine/analisis/clasicos/modelo.ts`), para vigas continuas y pórticos sin desplazamiento lateral de los nudos (los pórticos con desplazamiento se resuelven con el módulo de rigidez). Convención de momentos en extremos: horario positivo. Los voladizos se tratan como barras de rigidez nula cuyo momento en el apoyo es isostático. Unidades nuevas: `rigidezFlexion` (EI).

17. **Tres momentos y asentamientos.** La ecuación de Clapeyron se resuelve sobre el mismo modelo de los métodos clásicos (vigas colineales, nudos ordenados); los términos 6Aā/L y 6Ab̄/L se integran numéricamente (Simpson, 400 tramos) a partir del momento isostático, así cualquier combinación de cargas sirve. El empotramiento se trata con un tramo ficticio de longitud cero y los voladizos aportan un momento conocido. Los asentamientos (positivos hacia abajo) entran en los MEP de Cross, Kani y pendiente-deflexión como −6EIψ/L en ambos extremos, con ψ = (δj − δi)/L.

18. **Correcciones de la revisión adversarial de la fase 1.**
    - Cortante: si hay una carga concentrada entre la cara del apoyo y d, se diseña con Vu en la cara (C.11.1.3(c)).
    - Columnas con espiral: φ = 0.75 y 0.80φPo solo si la espiral cumple C.10.9.3 y C.7.10.4.2/3. Si no cumple, se diseña con los valores de estribos. En la sección rectangular, el núcleo se toma como el círculo inscrito: Dch = min(b, h) − 2r.
    - Deflexiones:
      - En voladizos, Ie y ρ' se calculan en el apoyo, con la sección invertida y el refuerzo superior colocado (C.9.5.2.4).
      - El momento vivo de servicio se toma con el patrón más desfavorable.
      - ΔL de cada tramo se calcula con la viva en los vanos alternos que incluyen ese tramo.
    - Fisuración (C.10.6.4), con fs = 2/3 fy:
      - Se verifica en vigas (caras inferior y superior) y en losas macizas. En losas macizas, la separación del refuerzo principal ya se limita con este valor.
      - En nervios de losas aligeradas solo se verifica la cara inferior. La cara superior es la loseta, que lleva malla de retracción.
    - Ala T: se verifican los límites ℓ/4 y 8hf (C.8.12.2). La mitad de la distancia libre a la siguiente alma queda como nota.

19. **Líneas de influencia.** Cada ordenada se calcula resolviendo la viga por rigidez con la carga unitaria en esa posición (120 puntos por tramo, con valores a ambos lados de la sección). Entre muestras se interpola linealmente.
    - El efecto máximo del tren se busca poniendo cada eje sobre cada abscisa de la muestra, en ambos sentidos de avance.
    - La separación variable del camión CCP-14 se recorre cada 100 mm.
    - La carga de carril se integra por trapecios sobre las áreas positivas y negativas (error relativo cercano a 1e-5 en vigas hiperestáticas).
    - Las cargas del camión, el tándem y el carril están en `src/engine/norma/ccp14/cargas.ts`. La amplificación dinámica y las combinaciones de 3.6.1.3 no se aplican en este módulo de análisis.

20. **Vigas hiperestáticas, recipientes y secciones.**
    - Vigas hiperestáticas por el método de las fuerzas. La estructura primaria es un voladizo desde el primer empotramiento o, si no hay, una viga simple entre el primer y el último apoyo vertical. f_ij y Δ_i0 se obtienen resolviendo la primaria con `portico2d`. Los redundantes se comparan con las reacciones del modelo completo por rigidez y la diferencia se muestra como verificación.
    - Recipientes: pared delgada con radio interior (Hibbeler) y Lamé para pared gruesa. El modo automático usa pared delgada si r/t ≥ 10. La presión admisible se obtiene con von Mises.
    - Secciones poligonales: fórmula del lazo con orientación normalizada. Los huecos se restan. Los círculos son exactos para las propiedades elásticas y se aproximan con polígonos de 2048 lados de igual área para el módulo plástico. El eje neutro plástico se halla por bisección con recorte de Sutherland–Hodgman.

21. **Catálogo de perfiles.** Las dimensiones de perfiles no son valores de la NSR-10 y ningún PDF de `docs/normas/` las trae.
    - Se usa la AISC Shapes Database v15.0 en SI, tomada de la copia en CSV de github.com/ambaker1/aisc-csv. Se guarda en `src/engine/datos/perfiles/aisc-v15-si.json`, solo con los tipos W, HP, S, M, C, MC, L, WT, HSS y PIPE, y en unidades internas.
    - La copia se contrastó con valores publicados del AISC Manual (W12×26, W14×90, HSS6×6×3/8). También se contrastó con la geometría nominal de cada perfil calculada con el motor de secciones.
    - En la copia, los ángulos tienen el ala vertical de longitud b y la horizontal de longitud d.
22. **Losas en dos direcciones (método de coeficientes, C.13.9).**
    - Entre filas de las tablas C.13.9-1 a -4 (m cada 0.05) se interpola linealmente en m.
    - El caso se determina por el número de bordes continuos en cada dirección; con un solo borde continuo la app no distingue cuál es (las tablas tampoco).
    - La franja de columnas se arma con el promedio 2/3 del momento de la franja central, porque C.13.9.7 lo hace variar linealmente de M a M/3.
    - Las cantidades de obra suponen que el refuerzo superior se extiende ℓn/3 desde cada borde; es una estimación para presupuesto, no un despiece.
    - Un panel por cálculo; la losa completa se arma panel por panel.
23. **Losas planas (método directo, C.13.6).**
    - Se calcula un vano de la franja de diseño en una dirección; la otra dirección se obtiene repitiendo el cálculo con ℓ1 ↔ ℓ2.
    - Momento no balanceado en la columna interior con la ec. (C.13-7) suponiendo vanos adyacentes iguales; en la columna de borde, 0.3Mo (C.13.6.3.6). Se aplica respecto al centroide de la sección crítica.
    - Jc de las secciones críticas interior (4 lados) y de borde (3 lados) por la definición geométrica (polar de las caras); γf sin los aumentos opcionales de C.13.5.3.3 (conservador para cortante).
    - Cortantes de punzonamiento por área aferente desde los ejes; la columna de borde se supone al ras del borde de la losa. En la sección en el borde del ábaco no se considera transferencia de momento.
    - Para flexión se usa la altura de la losa también sobre el ábaco (conservador); el ábaco sí aumenta d en el punzonamiento.
    - Concreto de peso normal (λ = 1). fy limitado al rango de la Tabla C.9.5(c) (280 a 520 MPa).
24. **Vigas sismorresistentes (C.21).**
    - El módulo revisa una viga ya armada (refuerzo en las dos caras y en el centro) y diseña los estribos por capacidad; los momentos de diseño se ingresan desde el análisis.
    - Mn y Mpr incluyen el acero a compresión por compatibilidad de deformaciones; Mpr con 1.25fy y φ = 1 (definición de C.2).
    - Ve con los dos sentidos del sismo (Mpr⁻ en un extremo con Mpr⁺ en el otro) y wu = 1.2D + 1.0L (o 0.5L) según B.2.4-5.
    - DMO: si se ingresa el cortante sísmico E y la opción (b) con 2E gobierna, se usa φ = 0.60 (C.9.3.4(a)).
    - Se supone una capa de barras y se verifica que quepa (C.7.6.1). Fuera de la zona confinada se diseña con el cortante a 2h de la cara.
25. **Vigas con cartelas (3.4).**
    - Análisis por rigidez con la inercia bruta variable (C.8.7.1, C.8.7.2): cada tramo se divide en segmentos prismáticos (16 por cartela y 8 en el centro) con inercia equivalente de igual flexibilidad, ℓ/∫dx/I por Simpson. Con eso el error de los momentos de empotramiento es menor de 0.3 % frente a la integración directa. Dentro del apoyo se toma la altura de la cara (sin zona rígida).
    - Las cartelas van por debajo (cara superior horizontal). El refuerzo inferior va recto con d constante; el superior se diseña con d(x).
    - No se usa el beneficio permitido de la compresión inclinada en Vc (C.11.1.1.2, "pueden incluirse"): es conservador y la norma no da la expresión.
    - Las deflexiones no se calculan: se verifica la altura mínima de la Tabla C.9.5(a) con h fuera de las cartelas, conservador porque las cartelas solo rigidizan. Si no cumple, la verificación sale en rojo.
    - Para rapidez, el As positivo se diseña en la estación de momento máximo (d constante) y el negativo en las tres estaciones de cada lado con mayor Mu/d.
    - Se muestra al lado el análisis de la misma viga prismática, para que se vea cómo la cartela atrae momento negativo.
26. **Columnas esbeltas (3.5).**
    - Sección rectangular con flexión uniaxial; la resistencia sale del diagrama de interacción del módulo 1.2. La flexión biaxial queda para el 3.6.
    - k se ingresa o se calcula con las ecuaciones exactas de los nomogramas de alineamiento (Julian y Lawrence), que son de estabilidad elástica y no valores normativos. ψ lo calcula el usuario con 0.70Ig y 0.35Ig (C.10.10.4.1).
    - En pórticos no arriostrados, los efectos a lo largo del elemento (C.10.10.2.2) se revisan con C.10.10.6 y k = 1.0 (C.10.10.6.3), con M1 y M2 ya magnificados por δs.
    - Si M2,min gobierna se toma Cm = 1.0, la opción conservadora de C.10.10.6.5.
    - Es un módulo de verificación de una sección dada: no calcula cantidades de obra (las da el módulo 1.2).
27. **Flexión biaxial (3.6).**
    - Compatibilidad de deformaciones exacta con el eje neutro inclinado (θ, c), no el método aproximado de Bresler. El bloque de 0.85f'c se obtiene recortando el rectángulo con el semiplano de profundidad β1c (Sutherland–Hodgman), y se descuenta el concreto desplazado por las barras comprimidas, igual que en el módulo 1.2.
    - La verificación usa el contorno de la superficie al nivel Pu (144 orientaciones). La razón de demanda es |(Mux, Muy)| dividida por la distancia al contorno en la misma dirección.
    - La vista 3D es SVG axonométrico con giro ajustable, no Three.js: basta para leer la superficie y funciona igual en celular. Three.js queda para la fase 7.
28. **Zapatas combinadas (3.7).**
    - Método rígido: presión lineal a lo largo (trapecio, o triángulo sin tracción si |e| > L/6) y uniforme en el ancho. Las columnas solo transmiten carga axial; sus cargas se reparten en su ancho cx para obtener V y M en las caras.
    - Con dimensionamiento automático, L se toma para que la resultante de servicio caiga en el centro y B con la presión admisible neta (qadm − γc h − γr(Df − h)); ambos se redondean a 50 mm.
    - Las franjas transversales tienen ancho cx + dt (d/2 a cada lado, recortado en el borde), la convención de McCormac y Nilson; no es un valor de la NSR-10. Fuera de las franjas va refuerzo de retracción (C.7.12.2.1).
    - Punzonamiento con la sección crítica recortada por los bordes (3 lados en columna de lindero) y el momento no balanceado de la carga de la columna y de la reacción dentro del perímetro respecto al centroide de la sección crítica.
    - Refuerzo longitudinal inferior en la capa más baja; el superior lleva el recubrimiento de concreto expuesto al relleno (C.7.7.1(b)).
29. **Zapatas conectadas (3.8).**
    - Columna de lindero con su cara exterior en el borde de la zapata (e = L1/2 − cx/2). Estática clásica: R1 = P1 s/(s − e); la viga de enlace transmite ΔP = R1 − P1 hacia abajo a la columna interior.
    - La zapata interior se diseña con el motor del módulo 1.4 para la carga completa de la columna 2, sin restar ΔP (conservador; si la carga viva no está presente, ΔP se reduce y restarlo no sería seguro). Su traza y sus verificaciones se integran en la memoria.
    - Con dimensionamiento automático se busca B1 ≈ 2 L1 (proporción usual en la práctica, no normativa) y B2 = √(P2/qn).
    - Se desprecia el peso propio de la viga de enlace y se supone que no se apoya en el suelo (se recomienda dejar material compresible bajo ella). La columna de lindero se apoya sobre la viga, por eso no se revisa punzonamiento en la zapata exterior.
30. **Losas de cimentación (3.9).**
    - Método rígido convencional (ACI 336.2R, Das cap. 6): presión plana sin despegue y franjas de ancho tributario por cada línea de columnas en x y en y. Si la presión neta resulta negativa en una esquina se advierte que el método no aplica.
    - En cada franja se promedian la reacción del suelo y la suma de cargas (factor F), y la presión de la franja se toma lineal en equilibrio de fuerza y momento con las cargas modificadas. Así V y M cierran en cero en el extremo, en lugar del error de cierre del método tradicional.
    - Las columnas se agrupan en líneas si sus coordenadas difieren menos de 1 mm. Las mallas son uniformes con el máximo de todas las franjas, y el punzonamiento incluye el momento no balanceado en las dos direcciones con la sección crítica recortada por los bordes.
    - Para losas flexibles (separaciones grandes entre columnas o suelos rígidos) el método rígido no es apropiado: se requiere un análisis sobre resortes (módulo de reacción), que no se implementa aquí.
31. **Pilotes y dados (3.10).**
    - Dado rígido: reacciones lineales respecto al centroide del grupo. La capacidad geotécnica del pilote es un dato del estudio de suelos (C.15.2.2); la de fase 4 podrá calcularla.
    - Diseño seccional (C.11.11 y C.15.5.4), válido en todos los casos; cuando C.15.5.3 permite el Apéndice C-A (dado poco esbelto) se informa, pero no se implementa el puntal-tensor.
    - La regla de C.15.5.4 se aplica a la sección de una dirección (distancia en x o y) y al perímetro de punzonamiento (distancia del centro del pilote al rectángulo crítico).
    - El punzonamiento de cada pilote usa el cuadrado de igual área (C.15.3, por analogía con columnas circulares), recortado por los bordes del dado.
    - Las reacciones mayoradas para diseñar el dado no incluyen su peso propio (no produce flexión neta). Las de servicio y las de los esfuerzos axiales del pilote (C.15-2, C.15-3) sí lo incluyen.
    - El refuerzo mínimo del pilote es el de la Tabla C.15.11-1 para pilotes vaciados en sitio. Los efectos sísmicos y la flexión del pilote (C.15-4 a C.15-6, C.15.11.4) dependen del estudio geotécnico y no se evalúan.
32. **Escaleras (3.11).**
    - La escalera se modela en su desarrollo (tramos inclinados y descansos sucesivos) como pórtico plano con el motor 1.5. Las escaleras en L y en U se analizan por recorridos entre apoyos; la autoportante, como un modelo plano con el descanso sin apoyo y advertencia de que falta el análisis 3D.
    - Cargas por m² de proyección horizontal: γc(h/cos α + cp/2) + acabados en tramos; γc h + acabados en descansos; carga viva de la Tabla B.4.2.1-1 (escaleras por ocupación). Se convierten a carga por longitud del elemento (w cos α).
    - Solo el primer apoyo restringe el desplazamiento horizontal (sin empuje de arco). Patrones de carga viva por luces entre apoyos (todas las combinaciones hasta 6 luces).
    - Espesor mínimo de la Tabla C.9.5(a) con la luz desarrollada entre apoyos (conservador). Geometría de peldaños según K.3.8.3 con el Decreto 340 de 2012.
33. **Muros de contención (3.12).**
    - Rankine sobre el respaldo virtual (plano vertical por el extremo del talón), con relleno horizontal o inclinado; el relleno sobre el talón se suma como peso. Sismo con Mononobe-Okabe (kv = 0, δ = β) y el incremento dinámico a 0.6 H' (Seed y Whitman), más la inercia K_ST·W del muro y del relleno sobre el talón.
    - Deslizamiento sin empuje pasivo (H.6.7(b)) con tan(2φf/3) y adhesión 2cf/3 (Das). No se cuentan el suelo sobre la puntera ni la sobrecarga sobre el talón como fuerzas estabilizantes; la sobrecarga sí se suma para la presión máxima.
    - Factores de seguridad de la Tabla H.6.9-1. Presión máxima contra la admisible del estudio geotécnico (estática y sísmica por separado).
    - Pantalla y zapata con H mayorado por 1.6 (B.2.4.2.6); en sismo se suma E con factor 1.0. Zapata con los casos 1.2D + 1.6H + 1.6L y 0.9D + 1.6H. Mínimos: C.10.5.4 para flexión, C.14.3 para el refuerzo de muro (2/3 del horizontal en la cara expuesta).
    - Muro de gravedad en concreto simple: esfuerzos en 10 secciones horizontales con 0.9D y 1.6H (C.22-3, C.22-7, C.22-9, φ = 0.6).
34. **Muros de sótano (3.13).**
    - Empuje en reposo K0 = 1 − sen φ (H.6.4-1), con la corrección por sobreconsolidación (H.6.4-4); bajo el nivel freático, suelo sumergido más presión hidrostática completa (B.5.1.1). Sobrecarga uniforme como presión K q.
    - El muro se analiza como viga continua vertical (franja de 1 m) con el motor de rigidez: apoyos en las losas (articulados) y en la cimentación (articulada o empotrada). Todo el empuje se mayora por 1.6 (H).
    - Refuerzo vertical en ambas caras por flexión con mínimo ½ρv b t por cara (C.14.3.2), horizontal ρt b t repartido en dos caras (C.14.3.3), separación ≤ min(3t, 450). Espesor mínimo 190 mm (C.14.5.3.2). La carga axial se desprecia (favorable en flexión controlada por tracción).
35. **Muros estructurales (3.14).**
    - Sección rectangular con barras de borde en filas de dos y alma con una o dos capas. Diagrama P–M por compatibilidad (motor de sección de la fase 1), φPn,max de C.10.3.6.2 (conservador: C.21.9.5.1 exime de C.10.3.7, que no se usa).
    - DMI: cortante con C.11.9 (Vc = mín(C.11-27, C.11-28) con Mu a ℓw/2 de la base, C.11.9.7) y cuantías de C.11.9.9 o C.14.3. DES y DMO: C.21-10 con αc interpolado, tope 0.83Acv√f'c, φ = 0.60 si Vn < Vu·Mn/Mu (C.9.3.4(a)), cuantías y dos capas de C.21.9.2.
    - Elementos de borde por desplazamientos (C.21-11, δu/hw ≥ 0.007 en DES y 0.0035 en DMO) o por esfuerzos (0.2f'c DES, 0.3f'c DMO). Si se requieren: extensión, altura y separación de estribos con C.21-8 (sin C.21-7), b/3, 6db y so.
36. **Pausa de la Fase 3 y prioridad de la Fase 5 (pedido del usuario).**
    - Quedan en pausa 3.15 y 3.16 (acero, Título F), la revisión adversarial y el despliegue de la Fase 3. Se retoman después de la Fase 5.
    - La Fase 5 se amplía con hidráulica fluvial, riesgo, calidad del agua, gestión del recurso y acueducto RAS completo. POMCA completo y SIG quedan fuera del alcance.
37. **Modo campo y registro de mediciones (5.0).**
    - El modo campo es una preferencia global (`pref.campo`, atributo `data-campo` en `<html>`), no una segunda aplicación. Con él activo: objetivos táctiles de 48 px, letra mayor, tarjeta de resultado clave y, en celular, los resultados antes que los datos de entrada.
    - Cada módulo puede pasar `clave` (resultados principales, ya formateados) a `ModuloLayout`. Se muestran grandes en modo campo y se guardan en el registro.
    - El botón «Registrar en campo» guarda una medición en IndexedDB (almacén `mediciones`, base de datos versión 2). La medición lleva fecha, módulo, proyecto activo, posición GPS (`enableHighAccuracy`), fotos y nota. Las fotos se reducen a 1280 px y se guardan en JPEG con calidad 0.72 como data URL. También guarda los datos, los resultados y las verificaciones como texto (lo que se vio en pantalla) y las entradas crudas, para volver a abrir el cálculo (`#/m/<id>?med=<id>`).
    - Exportación CSV para Excel en configuración regional de Colombia: BOM UTF-8, separador «;», coma decimal, CRLF y una fila por medición. El respaldo completo con fotos se exporta en JSON (`formato: 'registro-campo'`) y se puede importar.
    - El motor del registro (`src/engine/campo/registro.ts`) es puro y tiene pruebas. No es un cálculo normativo: sus pruebas verifican el formato RFC 4180 y una identidad geométrica (haversine), no ejemplos de libro.

38. **Aforos (5.20).**
    - Método de la sección media (ISO 748, Rantz 1982) con velocidad en la vertical a 0,6d, 0,2d–0,8d, tres puntos o superficial × k. Advertencia si un segmento aporta más del 10 % del caudal.
    - Flotador y volumétrico con promedio de tiempos y coeficiente de variación; vertederos de pared delgada triangular (Cd del usuario), rectangular de Francis y Cipolletti. El coeficiente k del flotador lo ingresa el usuario (no es un valor normativo).
39. **Canales (5.7).**
    - Todas las secciones se representan por su contorno (polilínea abierta o anillo cerrado). A, P y T se obtienen recortando el contorno con la superficie libre. Así sirve el mismo motor para las 14 formas paramétricas y para el cauce natural levantado en campo. Los arcos se discretizan (96 a 1440 segmentos); el error en área es menor que 0,01 %.
    - Tirante normal y crítico por bisección. En conductos cerrados se busca el caudal máximo a superficie libre (sección áurea) y el tirante normal se busca por debajo de él; si el caudal lo supera, se reporta «no cumple» (trabajaría a presión).
    - n de Manning, velocidades mínima/máxima y borde libre los fija el diseñador: no se transcriben tablas de n ni límites que no estén en `docs/normas/`.
40. **Tuberías con bombas (5.4).**
    - Conducción simple con tramos en serie. Fricción por Darcy-Weisbach con Colebrook-White resuelto por punto fijo (laminar 64/Re), o por Hazen-Williams SI (10,67). Pérdidas menores ΣK·V²/2g por tramo, con K que ingresa el usuario.
    - Curva de la bomba: ajuste por mínimos cuadrados H = a + bQ + cQ² de los puntos del catálogo; punto de operación por bisección contra la curva del sistema. Potencia = γQH/η.
    - Rugosidades, C de Hazen-Williams, K de accesorios y viscosidad los ingresa el usuario: no se transcriben tablas que no están en `docs/normas/`. Diámetros en la nueva dimensión `diametroH` (interna m, se muestra en mm).
41. **Acueducto RAS (5.27, con el volumen del tanque de 5.29).**
    - Valores normativos en `src/engine/norma/ras/acueducto.ts`, transcritos de la Res. 330 de 2017 compilada con la Res. 799 de 2021: período de 25 años (art. 40), dotación neta máxima por altura (art. 43), Dbruta = dneta/(1 − %p) con %p ≤ 25 % (art. 44), caudal de diseño por componente y límites de K1 y K2 (art. 47), y almacenamiento de 1/3 del día de máximo consumo con incremento por incendio (art. 81).
    - La Res. 330 no fija el método de proyección de población. Se ofrecen los métodos clásicos con tasas promedio entre censos consecutivos, o una población dada (p. ej. DANE).
    - Con bombeo, el factor 24/h del parágrafo 3 del art. 47 se aplica a la aducción y a la conducción (impulsión).
    - La regulación se calcula por la curva de masa con el consumo horario que ingresa el usuario. No se trae una curva de consumo típica porque la norma pide el patrón real de la zona. Con consumo uniforme y suministro continuo la regulación es cero y gobierna el almacenamiento de 1/3, con una advertencia.
42. **Desarenador (5.17).**
    - Requisitos del art. 55 de la Res. 330/2017 en `norma/ras/acueducto.ts`: partícula de 0,1 mm, Ss = 2,65, Vh < 0,25 m/s, Vh/Vs < 20, retención ≥ 20 min.
    - La norma pide Vs en función de la temperatura. Viscosidad por la ecuación de Vogel y densidad por la de Thiesen. Stokes si Re < 1; en transición, CD = 24/Re + 3/√Re + 0,34 (Fair, Geyer y Okun), iterado.
    - Dimensionamiento con θ = máx(a·t, 20 min), con el factor a = θ/t de Hazen que elige el diseñador (no se transcribe la tabla de Hazen, que no es normativa), y modo de revisión de un desarenador existente.
