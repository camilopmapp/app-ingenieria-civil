# PENDIENTES

Formato: **qué falta** · módulo afectado · numeral · estado.

## Normas faltantes o ilegibles
1. **Anexo técnico del Decreto 1711 de 2021** (Figura B.6.4-1, mapa de amenaza eólica, y Aa/Av de Supía). En `docs/normas/` solo está el decreto. No se usan esos valores hasta tenerlo. Módulos: cargas de viento (no programado aún) y espectro sísmico (1.6) para el municipio de Supía, que queda deshabilitado en la lista.
2. **PDF escaneados sin capa de texto** (no hay OCR en el contenedor). No se transcriben valores de ellos hasta tener una versión con texto o una transcripción revisada:
   - `RAS_Resolucion0330-2017_original_parte1..4.pdf` (tablas y anexos de la Res. 330 original). Se usa el compilatorio, que sí tiene texto.
   - `NSR-10_Decreto945-2017.pdf` (modificación parcial; instrumentación sísmica A.11). Si este decreto modificó algún valor del Título A usado en 1.6, no se ha podido comprobar.
   - `INVIAS_Pavimentos_Asfalticos_Medios_Altos.pdf` (método INVÍAS medios y altos volúmenes, módulo 6.8).
3. `CCP-14_SECCION_08_-_ESTRUCTURAS_DE_MADERA.pdf` tiene una sola página (incompleto). No afecta los módulos programados.

- **Perfiles europeos y nacionales (módulo 2.13).** Faltan tablas de IPE, HEA y HEB (EN 10365) y de los tubulares estructurales de fabricación colombiana (catálogos de los fabricantes). Si se entregan en PDF o CSV se agregan como otro archivo de datos. Por ahora el catálogo solo trae la base AISC v15.0.

## Casos de prueba sin verificación externa
Sin acceso a los libros en el contenedor. Las pruebas usan fórmulas cerradas publicadas (calculadas dentro de la prueba) pero falta contrastarlas con ejercicios resueltos con libro, edición y página:
- `src/engine/analisis/portico2d.test.ts` (fórmulas de Hibbeler y Kleinlogel; páginas por confirmar).
- `src/engine/concreto/concreto.test.ts` (Whitney, Vc, ℓd, Icr; Nilson / McCormac, páginas por confirmar).
- `src/engine/concreto/vigas/cartelas.test.ts`: momentos de empotramiento contra compatibilidad de giros integrada en la prueba, equilibrio, Whitney y volumen; falta comparar con las tablas PCA de factores de rigidez y transporte de elementos con cartelas (reproducidas en Hibbeler, Structural Analysis, sec. 12.5) con página.
- `src/engine/concreto/columnas/esbelta.test.ts`: magnificación calculada a mano con las ecuaciones de C.10.10 dentro de la prueba y k contra las lecturas de los nomogramas (MacGregor y Wight, 6.ª ed., fig. 12-16, página por confirmar); falta un ejemplo resuelto publicado de columna esbelta con página (p. ej. McCormac y Brown o Nilson, capítulo de columnas esbeltas).
- `src/engine/concreto/columnas/biaxial.test.ts`: contrastado con el diagrama uniaxial del módulo 1.2 (eje neutro paralelo a un lado), con un cálculo a mano a 45° con bloque triangular y con Po en forma cerrada. Falta un ejemplo publicado resuelto por compatibilidad con eje neutro inclinado (los libros usan Bresler, que es aproximado).
- `src/engine/concreto/zapatas/combinada.test.ts`: estática del método rígido calculada a mano en la prueba (momentos, cortantes, perímetros, franjas). Falta un ejemplo publicado con página (p. ej. McCormac y Brown, cap. 12, convertido de ACI y unidades inglesas).
- `src/engine/concreto/zapatas/conectada.test.ts`: estática de la viga de enlace calculada a mano en la prueba; zapata interior contrastada con el módulo 1.4. Falta un ejemplo publicado con página (p. ej. McCormac y Brown, cap. 12, o Bowles, cap. 10).
- `src/engine/concreto/zapatas/losaCimentacion.test.ts`: presiones, franja interior y punzonamiento calculados a mano en la prueba. Falta un ejemplo publicado con página (p. ej. Das, Principles of Foundation Engineering, ejemplo de losa por el método rígido convencional).
- `src/engine/concreto/zapatas/dado.test.ts`: reacciones, momentos, regla de C.15.5.4 y Tabla C.15.11-1 calculados a mano en la prueba. Falta un ejemplo publicado con página (p. ej. Bowles, cap. 18).
- `src/engine/concreto/escaleras/escalera.test.ts`: estática de la losa inclinada (M = wℓh²/8, empotrada wℓ²/12 y wℓ²/24, tramo con descanso) calculada a mano en la prueba. Falta un ejemplo publicado con página (p. ej. Nilson, cap. 13, o Harmsen, cap. 12).
- `src/engine/concreto/muros/contencion.test.ts`: Ka de Rankine con relleno inclinado contra la tabla de Das (Principles of Foundation Engineering, 7.ª ed.); Mononobe-Okabe y estabilidad de un muro rectangular calculados a mano. Falta un ejemplo completo publicado con página (p. ej. Das, ejemplos del cap. 13).
- `src/engine/concreto/muros/sotano.test.ts`: fórmulas de vigas con carga triangular (AISC, Tabla 3-23) y K0 de Jaky. Falta un ejemplo completo publicado de muro de sótano con página.
- `src/engine/concreto/muros/estructural.test.ts`: equilibrio de la sección, C.21-10, C.11-27 y C.21-11 calculados a mano. Falta un ejemplo publicado de muro especial con página (p. ej. Wight y MacGregor, cap. 18).
- `src/engine/hidraulica/canales/canales.test.ts`: ejemplos 6.2 (yn = 3,36 ft) y 4.2 (yc = 2,15 ft) de Chow, Open-Channel Hydraulics (1959), citados de memoria sin el libro a la mano: falta confirmar página. También Qmax/Qlleno = 1,076 en y/D = 0,938, la herradura estándar (A = 0,8293 D², P = 3,267 D) y el ovoide 3:2 (A = 4,594 R²); los números coinciden con el cálculo geométrico independiente, pero falta la página de la figura o tabla.
- `src/engine/hidraulica/tuberias/tuberias.test.ts`: Colebrook contra Swamee-Jain y la lectura de Moody para tubo liso; Hazen-Williams SI contra la forma inglesa; punto de operación y gravedad con soluciones cerradas. Falta un ejercicio resuelto con página (p. ej. Saldarriaga, Hidráulica de tuberías, cap. 2 o 3; White, Mecánica de fluidos, cap. 6).
- Diámetros comerciales de PVC y RDE: no están en `docs/normas/` (son de la NTC 382 o de catálogos de fabricantes). Por ahora el usuario ingresa el diámetro interno. Se necesita la tabla de diámetros internos por RDE de un catálogo para el módulo 5.28.
- `src/engine/hidraulica/acueducto/demanda.test.ts`: los valores normativos (arts. 40, 43, 44, 47 y 81 de la Res. 330/2017 con la Res. 799/2021) se contrastan con el texto. La proyección de población y la curva de masa se calculan a mano en la prueba. Falta un ejemplo resuelto con página (p. ej. López Cualla, Elementos de diseño para acueductos y alcantarillados, cap. 2 y cap. de tanques).
- `src/engine/hidraulica/desarenador/desarenador.test.ts`: art. 55 contrastado con el texto; propiedades del agua contra White, tabla A.1; asentamiento y dimensiones a mano. Falta un ejemplo resuelto con página (p. ej. López Cualla, cap. 9).
- `src/engine/hidraulica/aforos/aforos.test.ts`: sección media, velocidad en la vertical, vertederos (Francis, Cipolletti, triangular contra Thompson Q ≈ 1,4 H^{5/2}), volumétrico y flotador calculados a mano. Falta un aforo resuelto publicado con página (p. ej. Rantz 1982, USGS WSP 2175, fig. 42, o USBR Water Measurement Manual, fig. 10-17; los sitios no son accesibles desde el contenedor). Útil también un aforo real resuelto de la especialista en recurso hídrico.
- Muros estructurales (3.14): la modificación de C.21.9.6.4(c) para DMO (C.21.4.4.3, texto incompleto en la extracción del PDF) no se implementa aparte; se usa el confinamiento de DES (más exigente) con la separación mínima de 75 mm del Decreto 340 de 2012. Solo sección rectangular (sin alas, C.21.9.5.2) y sin vigas de acople ni machones (C.21.9.7, C.21.9.8).
- Muros de sótano (3.13): no se implementa el coeficiente para terreno inclinado (H.6.4-5, no legible con certeza en el PDF); el módulo admite solo superficie horizontal.
- Muros de contención (3.12): la capacidad portante se compara con la presión admisible que da el estudio geotécnico (Tabla H.4.1 no transcrita: el módulo no calcula la capacidad última). Los empujes sísmicos usan K_ST ingresado por el usuario (H.5.2.5).
- Escaleras autoportantes (3.11): se analizan con un modelo plano en el desarrollo; falta el análisis tridimensional (torsión y flexión lateral del descanso libre, método de Cusens y Kuang). El módulo lo advierte.
- `src/engine/concreto/vigas/vigaSismica.test.ts`: Mn y Mpr contra la solución cerrada de la sección doblemente reforzada; falta un ejemplo resuelto publicado de viga DES con Mpr y Ve (p. ej. McCormac o Nilson, capítulo de diseño sísmico) con página.
- `src/engine/concreto/losas/losaPlana.test.ts`: coeficientes de C.13.6 y Tabla C.9.5(c) calculados dentro de la prueba y Jc por integración numérica; falta un ejemplo resuelto publicado de losa plana por el método directo (p. ej. Nilson o McCormac) con página.
- `src/engine/concreto/losas/losa2d.test.ts`: coeficientes leídos de las tablas C.13.9 y momentos calculados a mano; falta un ejemplo resuelto publicado (p. ej. Nilson, cap. de losas en dos direcciones, método de coeficientes) con página.
- `src/engine/concreto/vigas/viga.test.ts` (integración del módulo 1.1).
- `src/engine/concreto/losas/losa.test.ts` (losas en una dirección: wL²/8, viga continua de Hibbeler, cuadrática de Whitney; páginas por confirmar).
- `src/engine/concreto/zapatas/zapata.test.ts` (presiones de Das, momentos y punzonamiento de McCormac en forma cerrada; páginas por confirmar).
- `src/engine/sismo/espectro/espectro.test.ts` (A-4 verificado contra la Tabla A.2.3-2; espectro y FHE evaluados a mano; falta un ejemplo resuelto con página).
- `src/engine/analisis/clasicos/clasicos.test.ts` (coeficientes de vigas continuas de Hibbeler, asentamientos 3EIΔ/L² y 6EIΔ/L², comparación con rigidez; páginas por confirmar). Incluye tres momentos.
- `src/engine/analisis/energia/energia.test.ts` (tabla de deflexiones de Hibbeler/Gere, armadura de dos barras, pórtico en L; páginas por confirmar).
- `src/engine/analisis/influencia/influencia.test.ts` (líneas de Hibbeler caps. 6 y 10 en forma cerrada y camión CCP-14 calculado a mano; páginas por confirmar).
- `src/engine/analisis/mohr/mohr.test.ts` (Beer problema modelo 7.1 y transformación de Hibbeler; páginas por confirmar).
- `src/engine/analisis/pandeo/pandeo.test.ts` (Euler y Johnson de Hibbeler cap. 13 en forma cerrada; páginas por confirmar).
- `src/engine/analisis/hiperestaticas/vigaH.test.ts` (fórmulas cerradas de tablas de vigas indeterminadas de Hibbeler y Gere; páginas por confirmar).
- `src/engine/analisis/matricial/pasoAPaso.test.ts` (fórmulas cerradas; más simetría, equilibrio y comparación con `portico2d`).
- `src/engine/analisis/recipientes/recipientes.test.ts` (Hibbeler ej. 8.1 de memoria, página por confirmar; Lamé en forma cerrada).
- `src/engine/analisis/secciones/poligono.test.ts` (fórmulas cerradas de tablas de figuras de Hibbeler y Beer; páginas por confirmar).
- `src/engine/analisis/perfiles/perfiles.test.ts` (valores del AISC Manual 15.ª ed. citados de memoria para W12×26, W14×90 y HSS6×6×3/8; tabla y página por confirmar).
- `src/engine/concreto/fisuracion.test.ts` (C.10-4 evaluada a mano; falta ejemplo resuelto).
Si me entregas ejemplos resueltos (foto o PDF de la página), los convierto en pruebas.

## Notas del Apéndice A-4
- El A-4 de 2010 no trae Norosí, Tuchín, San José de Uré ni Guachené (municipios creados después). Para ellos, Aa y Av deben ingresarse a mano.
- El Decreto 092 de 2011 cambia la región de San Andrés y Providencia en las figuras A.2.3-2 y A.2.3-3 (de 3 a 2) sin corregir el A-4; los valores del A-4 (Aa = Av = 0.10) ya corresponden a la región 2.
- Los municipios con microzonificación sísmica adoptada (A.2.9) deben usar sus propios espectros; la app lo advierte, pero no trae esos espectros.
