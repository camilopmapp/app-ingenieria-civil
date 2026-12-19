# DECISIONES DE DISEÑO

1. **Stack**: React 19 + Vite 8 + TypeScript 5.9 estricto. Vitest 5 para unitarias, Playwright 1.63 (fijado a la versión del navegador instalado) para extremo a extremo.
2. **Enrutamiento por hash** (`#/modulo/id`) sin librería: GitHub Pages no reescribe rutas y el service worker queda simple.
3. **Unidades internas**. Estructuras, concreto, acero y geotecnia: N, mm, MPa, s (como pide `CLAUDE.md`). Hidráulica, vías y topografía: SI base (m, s, kg, Pa, m³/s), porque los manuales RAS e INVÍAS y los libros de referencia trabajan así y llevar caudales a mm³/s solo agrega errores de escala. La conversión de la interfaz vive solo en `src/engine/units.ts`, que define cada magnitud con su unidad interna.
4. **g = 9.8 m/s²** para convertir kgf↔N, como usa la NSR-10 (B.3.2, A.2). La tonelada fuerza es 1000 kgf.
5. **Traza**: cada cálculo usa `Traza` (`src/engine/traza.ts`); los pasos guardan LaTeX, la sustitución, el resultado, la unidad y el numeral. Las verificaciones guardan valor, límite, sentido de la comparación y numeral.
6. **Datos normativos** en `src/engine/norma/nsr10/*.ts` como constantes tipadas con el numeral de origen; el motor los recibe o los importa por un índice de norma, nunca escribe números normativos dentro de las fórmulas.
7. **Proyectos** en IndexedDB con `idb`. Un proyecto guarda encabezado (nombre, ingeniero, matrícula, fecha) y una lista de cálculos (id de módulo + entradas). Exportación/importación en JSON versionado.
