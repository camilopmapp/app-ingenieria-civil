# ROADMAP

Casillas por módulo: **M** motor · **P** pruebas · **I** interfaz · **C** memoria de cálculo · **D** desplegado.
Estado especial: `BLOQUEADO POR NORMA` (causa en `PENDIENTES.md`).

## Fase 0. Núcleo
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 0.1 Unidades (`src/engine/units.ts`) | [x] | [x] | [x] | – | [x] |
| 0.2 Gestor de proyectos (IndexedDB, JSON) | [x] | [x] | [x] | – | [x] |
| 0.3 Base de materiales | [x] | [x] | [x] | – | [x] |
| 0.4 Barras colombianas n.º 2 a n.º 11 | [x] | [x] | [x] | – | [x] |
| 0.5 Motor de traza | [x] | [x] | [x] | – | [x] |
| 0.6 Memoria de cálculo | – | [x] | [x] | [x] | [x] |
| 0.7 PWA sin conexión | – | [x] | [x] | – | [x] |
| 0.8 Workflow de despliegue | – | – | – | – | [x] |

## Fase 1. Concreto armado básico (NSR-10 Título C)
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 1.1 Vigas (análisis, flexión simple/doble, cortante, deflexiones, despiece) | [x] | [x] | [x] | [x] | [x] |
| 1.2 Columnas (interacción P–M, verificación, transversal) | [x] | [x] | [x] | [x] | [x] |
| 1.3 Losas en una dirección (macizas y aligeradas) | [x] | [x] | [x] | [x] | [x] |
| 1.4 Zapatas aisladas | [x] | [x] | [x] | [x] | [x] |
| 1.5 Pórticos y armaduras 2D por rigidez | [x] | [x] | [x] | [x] | [x] |
| 1.6 Espectro sísmico NSR-10 y FHE | [x] | [x] | [x] | [x] | [x] |

## Fase 2. Análisis estructural
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 2.1 Cross (distribución de momentos) | [x] | [x] | [x] | [x] | [x] |
| 2.2 Kani | [x] | [x] | [x] | [x] | [x] |
| 2.3 Pendiente-deflexión | [x] | [x] | [x] | [x] | [x] |
| 2.4 Trabajo virtual | [x] | [x] | [x] | [x] | [x] |
| 2.5 Castigliano | [x] | [x] | [x] | [x] | [x] |
| 2.6 Tres momentos | [x] | [x] | [x] | [x] | [x] |
| 2.7 Líneas de influencia y trenes de carga | [x] | [x] | [x] | [x] | [x] |
| 2.8 Círculo de Mohr y esfuerzos combinados | [x] | [x] | [x] | [x] | [x] |
| 2.9 Pandeo de Euler | [x] | [x] | [x] | [x] | [x] |
| 2.10 Vigas hiperestáticas | [x] | [x] | [x] | [x] | [x] |
| 2.11 Recipientes a presión | [x] | [x] | [x] | [x] | [x] |
| 2.12 Propiedades de sección poligonal | [x] | [x] | [x] | [x] | [x] |
| 2.13 Catálogo de perfiles de acero | [x] | [x] | [x] | [x] | [x] |
| 2.14 Matricial paso a paso (didáctico) | [x] | [x] | [x] | [x] | [x] |

Revisión adversarial de la fase 2: hecha y corregida (signo de pares aplicados, cargas en la punta de voladizos,
integración de tres momentos, nudos sin apoyo en vigas, sección en el extremo de líneas de influencia, huecos y
sólidos superpuestos, presión admisible con presión externa, FS ≥ 1, momentos en nudos de armadura).

## Fase 3. Concreto y acero avanzado
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 3.1 Losas en dos direcciones | [x] | [x] | [x] | [x] | [x] |
| 3.2 Losas planas | [x] | [x] | [x] | [x] | [x] |
| 3.3 Vigas sismorresistentes DES y DMO | [x] | [x] | [x] | [x] | [x] |
| 3.4 Vigas con cartelas | [x] | [x] | [x] | [x] | [ ] |
| 3.5 Columnas esbeltas (magnificación) | [x] | [x] | [x] | [x] | [ ] |
| 3.6 Flexión biaxial (superficie 3D) | [x] | [x] | [x] | [x] | [ ] |
| 3.7 Zapatas combinadas | [x] | [x] | [x] | [x] | [ ] |
| 3.8 Zapatas conectadas | [x] | [x] | [x] | [x] | [ ] |
| 3.9 Losas de cimentación | [x] | [x] | [x] | [x] | [ ] |
| 3.10 Pilotes y dados | [x] | [x] | [x] | [x] | [ ] |
| 3.11 Escaleras (rectas, U, L, autoportantes) | [x] | [x] | [x] | [x] | [ ] |
| 3.12 Muros de contención (voladizo, gravedad) | [x] | [x] | [x] | [x] | [ ] |
| 3.13 Muros de sótano | [x] | [x] | [x] | [x] | [ ] |
| 3.14 Muros estructurales | [x] | [x] | [ ] | [ ] | [ ] |
| 3.15 Vigas de acero (Título F) — en pausa (prioridad Fase 5) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 3.16 Columnas de acero (Título F) — en pausa (prioridad Fase 5) | [ ] | [ ] | [ ] | [ ] | [ ] |

## Fase 4. Geotecnia
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 4.1 Granulometría con curva | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.2 Límites de Atterberg | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.3 Clasificación SUCS y AASHTO | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.4 Proctor | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.5 Consolidación (asentamiento y tiempo) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.6 Triaxial y corte directo (Mohr-Coulomb) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.7 Capacidad portante (Terzaghi, Meyerhof, Hansen) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.8 Estabilidad de taludes (Fellenius, Bishop) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.9 Capacidad de pilotes | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4.10 Empujes de tierra | [ ] | [ ] | [ ] | [ ] | [ ] |

## Fase 5. Hidráulica y recurso hídrico
Prioridad acordada con el usuario: herramienta de campo. Primero el modo campo y el registro de mediciones; luego los módulos.

| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 5.0 Modo campo y registro de mediciones (GPS, foto, nota, CSV/JSON) | [x] | [x] | [x] | [x] | [x] |
| 5.1 Presión sobre superficies y compuertas | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.2 Flotación y estabilidad | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.3 Bernoulli | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.4 Tuberías con bombas (Darcy, Colebrook, Hazen-Williams, curva del sistema) | [x] | [x] | [x] | [x] | [x] |
| 5.5 Redes por Hardy Cross | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.6 Redes por método del gradiente | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.7 Canales: 15 secciones y Manning | [x] | [x] | [x] | [x] | [x] |
| 5.8 Flujo crítico | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.9 Resalto hidráulico | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.10 Flujo gradualmente variado | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.11 Parámetros de cuencas | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.12 Distribuciones de probabilidad | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.13 Curvas IDF | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.14 Método racional | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.15 Hidrogramas unitarios | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.16 Bocatomas | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.17 Desarenadores | [x] | [x] | [x] | [x] | [ ] |
| 5.18 Sifones | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.19 Alcantarillado (RAS) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.20 Aforos (sección-velocidad, flotador, vertederos) | [x] | [x] | [x] | [x] | [x] |
| 5.21 Socavación | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.22 Transporte de sedimentos | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.23 Tránsito de crecientes (embalse y cauce) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.24 Niveles de inundación | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.25 Calidad del agua: Streeter-Phelps y dilución de vertimientos | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.26 Balance hídrico, caudal ambiental e índice de uso del agua (IDEAM) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.27 Acueducto RAS: población, dotación, caudales de diseño | [x] | [x] | [x] | [x] | [x] |
| 5.28 Acueducto RAS: conducción con diámetros comerciales de PVC | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5.29 Acueducto RAS: desinfección (el volumen del tanque ya está en el módulo 5.27) | [ ] | [ ] | [ ] | [ ] | [ ] |

## Fase 6. Topografía y vías
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 6.1 Nivelación | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.2 Poligonales (cierre y compensación) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.3 Curvas de nivel | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.4 Curvas horizontales circulares | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.5 Espirales | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.6 Peralte | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.7 Curvas verticales (INVÍAS) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.8 Pavimento flexible (AASHTO 93 / INVÍAS) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6.9 Pavimento rígido (AASHTO 93 / INVÍAS) | [ ] | [ ] | [ ] | [ ] | [ ] |

## Fase 7. Dinámica y sismo avanzado
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 7.1 Análisis modal 3D | [ ] | [ ] | [ ] | [ ] | [ ] |
| 7.2 Análisis espectral NSR-10 | [ ] | [ ] | [ ] | [ ] | [ ] |
| 7.3 Tiempo-historia (Newmark) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 7.4 Edificios 3D con derivas (Título A) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 7.5 Puentes CCP-14 (vigas T, pilas, estribos) | [ ] | [ ] | [ ] | [ ] | [ ] |

## Fase 8. Ciencias
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| 8.1 Raíces de ecuaciones | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.2 Sistemas lineales | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.3 Interpolación | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.4 Integración numérica | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.5 EDO | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.6 Ajuste de curvas | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.7 Circuitos DC | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.8 Circuitos AC (fasores) | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.9 Thévenin y Norton | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.10 Transitorios RL, RC, RLC | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.11 Laplace | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.12 Diagramas de Bode | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.13 Sistemas trifásicos | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8.14 Series de Fourier | [ ] | [ ] | [ ] | [ ] | [ ] |

## Fase transversal
| Módulo | M | P | I | C | D |
|---|---|---|---|---|---|
| T.1 Sincronización Firebase | [ ] | [ ] | [ ] | – | [ ] |
| T.2 Exportación CSV | [ ] | [ ] | [ ] | – | [ ] |
| T.3 Ayuda por módulo | – | – | [ ] | – | [ ] |
| T.4 Acerca de y advertencia legal | – | – | [ ] | – | [ ] |
