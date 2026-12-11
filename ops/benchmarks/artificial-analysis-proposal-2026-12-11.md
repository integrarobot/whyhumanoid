# Benchmarks: proposal for the Artificial Analysis of physical AI, export of 11 December 2026

Export requested by Javier through Codex on 11 December 2026, from the project thread «construir el Artificial Analysis de la IA Física» (10 December 2026). It contains, in this order:

1. Current state (English, short).
2. Javier's request, verbatim.
3. The original proposal, verbatim: the Claude Doc «Why Humanoid? Benchmarks: plan para el Artificial Analysis de la IA física», revision 13 of 10 December 2026, converted to Markdown without edits.
4. The visual mockups delivered with it.
5. Javier's actual decisions, verbatim.
6. What was implemented and published, with PRs.
7. Where the implementation departs from the proposal.
8. Outstanding work and open decisions.

Nothing here extends the scope. Sections 6 to 8 only record what happened and what the proposal itself left open.

## 1. Current state (11 December 2026)

- Phase 0 (decision) is partly closed: Javier approved starting phase 1 with a PR and then publishing it. He has **not** answered the three strategic decisions the proposal asked for (positioning, own index, own measurement).
- Phase 1 (identity and quality) is **partly** implemented and live: model families, models and checkpoints with source aliases, reporter role, conflict-of-interest and verifiability flags, and an evidence grade per result. Embodiment and harness identity, Wilson intervals, source archives and master tabs are not done (see section 7).
- Live: section «Evidence grades and model identity» (`#evidence-grades`) on https://whyhumanoid.com/benchmarks/, now directly below the title and intro (PR 748, Codex), with every previous Atlas view below it unchanged; open data at https://whyhumanoid.com/data/benchmarks/identity.json.
- Coverage on the 7 Dec 2026 Atlas snapshot: 861 of 2,739 results linked to a checkpoint (80 of 419 benchmark-and-name pairs); grades E1 123, E2 1,284, E3 307, E4 0, E5 0, not graded 1,025. The registry is in status `proposed`, awaiting review by Javier or Codex.
- Phases 2 to 4 have not started and need separate decisions.

## 2. Javier's request (verbatim, 10 December 2026, 20:00 UTC)

> revisa esto en profundidad https://whyhumanoid.com/benchmarks/ quiero crear el https://artificialanalysis.ai/ de la IA Física, es decir, el mejor agregador sobre todas las pruebas de modelos de robots y sobre los propios robots, así que dalo todo para encontrar la mejor forma de mejorar lo que ya tenemos en whyhumanoid y construir algo que realmente marque la diferencia, sobre todo desde un punto de vista visual y de la calidad de los datos

The coordinator's brief added: analyse the live section and the repository code, study Artificial Analysis, inventory physical-AI benchmarks, describe comparability problems, and deliver a document with diagnosis, vision, product proposal (metrics, own index, views and charts, data model with provenance and verification), visual mockups and a phased roadmap; no implementation or PR without Javier's approval.

## 3. Original proposal (verbatim)

Source: Claude Doc https://claude.ai/artifact/D6dmAHaAuX9dwesqxzTjYp, revision 13 (10 December 2026). Converted from the document's structure to Markdown; headings demoted one level; wording, figures, tables and links unchanged. Figures describe the Atlas snapshot of 7 December 2026 and the public sources as read on 10 December 2026.

## Why Humanoid? Benchmarks: plan para el Artificial Analysis de la IA física

2026-12-10 · Javier Martín

### Resumen ejecutivo

Recomiendo no copiar el ranking de Artificial Analysis, sino construir la capa de evidencia que le falta a la IA física: un registro canónico de modelos y robots, con grado de evidencia por resultado, que diga qué se puede comparar y qué no, y que una lo que los modelos logran en benchmarks con lo que los robots demuestran medidos. El índice propio llega en la fase 3, y solo si los datos lo sostienen.

Tres hechos que condicionan la estrategia:

- **El hueco ya no está vacío.** Artificial Analysis publicó [AA-Robotics v0.1](https://ai.info/news/artificial-analysis-aa-robotics-real-robot-arm-benchmark) (brazo real, 14/10/2026) y [AA-Robotics-Sim v0.1](https://artificialanalysis.ai/articles/aa-robotics-sim) (Unitree G1 simulado, 25/11/2026). [Playground](https://www.withplayground.ai/) publica un «Robot Intelligence Index» de 126 políticas sobre 28 benchmarks. Competir con ellos en «quién ejecuta las pruebas» exige robots, laboratorio y capital que hoy no tienes.
- **Tus datos no sostienen todavía un índice compuesto.** El Atlas tiene 2.739 resultados de 31 benchmarks, pero de sus 388 nombres de modelo, 365 aparecen en un solo benchmark y solo 7 en tres o más. Parte de eso es real (cada benchmark evalúa cosas distintas) y parte es un defecto de datos: π0.5 aparece con más de 25 grafías distintas sin identidad común.
- **Tu ventaja es la que nadie tiene.** Why Humanoid? ya une benchmarks, configuraciones de 11 factores, robots, despliegues, datasets y un estándar de verificación V0 a V4. Ni AA ni Playground conectan «qué puntúa un modelo» con «qué hace un robot en una planta».

**Decisiones que te pido:**

1. Posicionamiento: «la referencia de evidencia de la IA física» (agregador con procedencia y comparabilidad) frente a «otro ranking». Recomiendo lo primero.
2. Índice propio: aplazarlo a la fase 3 con criterio de entrada explícito, y publicar antes vistas sin agregación (matriz de cobertura, fronteras dentro de cada benchmark, consenso entre benchmarks).
3. Medición propia: decidir en la fase 4 si Why Humanoid? ejecuta pruebas (kit tipo VLA-REPLICA de unos US$1.050 o acuerdo con un laboratorio como Fraunhofer IPA), o se queda como agregador independiente.

### Diagnóstico de /benchmarks/ hoy

El Atlas es riguroso en procedencia y prudente en comparabilidad, pero está organizado como archivo de fuentes y no como herramienta de respuesta: no dice qué modelo o qué robot es mejor para qué, ni con qué seguridad. Lo he leído en directo y en el código (commit 16bdbe47, instantánea del 07/12/2026).

#### Lo que hay (hechos)

| Pieza | Cifra | Dónde |
|---|---|---|
| Benchmarks catalogados | 31 (30 con resultados; NVIDIA RoboLab-120 pendiente) | `data/benchmarks/atlas.json` |
| Resultados transcritos de fuentes | 2.739, de ellos 336 en robot real | idem |
| Nombres de modelo distintos | 388 | idem |
| Grupos de comparabilidad | 445 (86 con un solo resultado) | idem |
| Configuraciones evaluadas con 11 factores | 11 configuraciones, 7 protocolos, 1 comparación documentada | `data/benchmarks/configurations.json` |
| Fichas de benchmark revisadas | 3 (AA-Robotics-Sim, RoboColosseum, RoboBuilder) | `/benchmarks/<slug>/` |
| Páginas de resultados por benchmark | 30 | `/benchmarks/results/<slug>/` |
| Herramientas para agentes | `get_evaluated_configurations`, `compare_evaluated_results`, `benchmark_evidence_events` | API y MCP |

Concentración: cinco benchmarks (MolmoSpaces 566, AA-Robotics-Sim 307, CALVIN 289, RoboDojo 190, HumanoidBench 186) suman el 56 % de los resultados.

#### Fortalezas

- Cada resultado lleva URL, localizador, fecha de comprobación, estado de evidencia, limitaciones y grupo de comparabilidad. Ningún agregador del mercado llega a ese detalle.
- La disciplina de no comparar entre benchmarks ni entre grupos evita los errores típicos de los rankings.
- El modelo de 11 factores de configuración (embodiment, pinzas, sensores, política, razonamiento, arnés, herramientas, adaptación, tiempo, presupuesto de llamadas, objetos) es más fino que el de Playground o AA.
- «Industrial evidence gaps» conecta benchmarks con tareas de planta y con Deployments. Es la idea más diferencial de la sección.

#### Debilidades

1. **Sin identidad de modelo.** No existe `model_id`. π0.5 aparece como `Pi_0.5`, `pi05_droid`, `Pi-05`, `π0.5`, `π₀.₅ DROID`, `pi05-yam` y más de 20 variantes de equipos en BEHAVIOR. Sin identidad no hay ficha de modelo, ni cobertura, ni vista longitudinal.
2. **Sin identidad de robot.** El embodiment es texto libre (`FR3 arms`, `Unitree G1`), sin enlace a la ficha de Humanoids ni a Components.
3. **Cobertura estadística parcial.** Solo el 55 % de los resultados tiene número de ensayos y el 46 % una incertidumbre numérica; el 45 % tiene fecha de resultado.
4. **Portada difícil de leer.** El HTML pesa 457 KB. La sección «Results» destaca Poke and Wiggle y Physics-IQ, que son 38 de 2.739 resultados; la tabla muestra 79 observaciones. El gráfico de evolución de resultados cubre 8 resultados.
5. **Sin ejes de coste, tiempo ni fiabilidad.** Los datos existen en algunas fuentes (AA publica coste y tiempo por episodio; Playground, tareas por hora), pero no hay vista que los cruce con el rendimiento.
6. **Sin distinción de quién ejecutó la prueba.** El estado de evidencia es texto libre con 8 redacciones distintas. No separa autoinforme del desarrollador, informe de los autores del benchmark y evaluación por un tercero.
7. **Los robots no tienen resultados medidos.** Humanoids guarda especificaciones del fabricante (velocidad en 101 de 256 modelos, carga en 122, autonomía en 113) sin condiciones de prueba, y no hay sitio para mediciones independientes como las de Fraunhofer IPA.

### Cómo funciona Artificial Analysis

El valor de Artificial Analysis no es el gráfico: es que ejecuta él mismo todas las pruebas en condiciones iguales y luego las resume en un número con metodología pública. Los gráficos funcionan porque los números son comparables por construcción.

| Mecanismo | Cómo lo hace AA | ¿Trasladable a IA física? |
|---|---|---|
| Evaluación propia | Ejecuta cada prueba con sus arneses (Stirrup, mini-swe-agent) y sandboxes; reintenta fallos de API hasta 30 veces y no publica resultados afectados ([metodología](https://artificialanalysis.ai/methodology/intelligence-benchmarking)) | Solo con robots o simulador propios. En software es barato; en robot real cada ensayo cuesta tiempo de operador y reseteo |
| Índice compuesto | Intelligence Index v5.0.2: 9 evaluaciones en 4 categorías al 25 % cada una | Sí, pero exige que cada modelo tenga resultado en todas las pruebas del índice. Hoy nadie cumple eso en políticas de robot |
| Ejes económicos | Inteligencia frente a precio, velocidad y latencia, por proveedor | Sí: coste por episodio, tiempo por tarea, tareas por hora, coste del hardware |
| Condiciones fijas | Temperatura, límite de salida, pass@1, número de repeticiones por prueba | Sí, como ficha de configuración (ya existe en Why Humanoid? con 11 factores) |
| Incertidumbre | Intervalos del 95 % en las pruebas tipo Elo; no publica intervalo del índice global | Sí, y es donde se puede superar a AA |
| Transparencia | Publica plantillas, extracción de respuestas y fuentes; algunas bases son privadas | Sí, total, con los JSON públicos que ya tienes |
| Páginas por modelo | Ficha con todas las métricas, historia y proveedores | Sí, cuando exista identidad de modelo |

**Lo que se copia:** la economía visual (dispersión rendimiento frente a coste con frontera, evolución temporal de la frontera, ficha por modelo), la metodología versionada y la disciplina de condiciones fijas.

**Lo que no se copia:** el índice único como titular desde el primer día. En LLM funciona porque AA genera la matriz completa modelo por prueba. En IA física, agregando resultados de terceros, la matriz está vacía en más del 90 % de las celdas y cualquier media sería una imputación disfrazada.

**Inferencia:** el modelo de ingresos de AA (según lo que conozco, no lo he comprobado hoy: informes para empresas y evaluaciones privadas para laboratorios y proveedores) depende de su independencia como ejecutor. Si Why Humanoid? no ejecuta pruebas, su independencia tiene que venir de otra parte: de la calidad y trazabilidad del dato.

### Competencia directa en IA física

El puesto de «Artificial Analysis de la IA física» lo disputan ya tres tipos de actor: los que ejecutan pruebas en robots propios, los que agregan rankings y los que puntúan robots por su ficha técnica. Ninguno combina modelos, robots y despliegues con procedencia por dato.

| Actor | Qué hace | Fuerza | Debilidad que deja hueco |
|---|---|---|---|
| [Artificial Analysis, AA-Robotics v0.1](https://ai.info/news/artificial-analysis-aa-robotics-real-robot-arm-benchmark) | 8 tareas con un brazo real Hiwonder NexArm; LLM con arnés de código (Codex, Claude Code, Antigravity). Publica coste por tarea (US$16,36 GPT-6 Astra frente a US$1,93 GPT-6.1 Sol) | Marca, ejecución propia, coste y tiempo | Evalúa LLM que programan un robot, no políticas VLA. No declara número de ensayos. Un solo brazo barato |
| [Artificial Analysis, AA-Robotics-Sim v0.1](https://artificialanalysis.ai/articles/aa-robotics-sim) | 10 tareas con un Unitree G1 simulado en Isaac Sim, 10 episodios por tarea, 5 de práctica. Índice 0 a 100 | Coste y tiempo por episodio, desglose por capacidad | Simulación; el robot se mueve entre el 1 % y el 3 % del tiempo del episodio, así que mide sobre todo razonamiento y código |
| [Playground, Robot Intelligence Index](https://www.withplayground.ai/) | Ranking de 126 políticas con 28 benchmarks de simulación y robot real; puntuación tipo Elo (GPT-6.2 Astra 2007); rendimiento en tareas por hora | Lo más parecido a AA hoy; separa simulación y real; gráficos coste frente a puntuación | No publica en la portada la fórmula del índice; las cifras cambian entre versiones (1905 con 16 benchmarks en octubre, 2007 con 28 en diciembre); evalúa y a la vez participa en su propio ranking |
| [RoboColosseum](https://agihunt.info/en/e/1a1a907fbb0a329d1e776c089d5) (Hugging Face y otros) | Ensayos ciegos en más de 100 robots distribuidos (G1, SO-101, YAM, Franka); registros publicados, fallos incluidos | Escala real y datos abiertos | Cifras de ensayos inconsistentes entre comunicaciones (20.000, 11.498, 5.699) |
| RoboArena, [RoboChallenge](https://arxiv.org/html/2510.17950v1), AutoEval | Evaluación centralizada o distribuida en robot real, por preferencias o éxito | Protocolos publicados | Cada uno su hardware y sus tareas; no se agregan entre sí |
| [The Humanoid Index](https://humanoid-index.pages.dev/methodology) | Puntúa robots de 0 a 10 en seis dimensiones a partir de especificaciones del fabricante; autonomía por juicio editorial | Sencillo y visual | Convierte afirmaciones de ficha en puntuación; sin mediciones |
| [Fraunhofer IPA](https://www.ipa.fraunhofer.de/en/press-media/press_releases/benchmark-for-humanoid-robots.html) | Banco de pruebas de humanoides en seis áreas; midió un G1 (colisión por encima de 500 N, autonomía de 1 h 49 min en uso mixto) | Medición física independiente | Servicio por encargo; no consta que publique una base comparativa |

**Inferencia:** el espacio libre es el de quien hace legible y verificable todo lo anterior, incluidos los propios rankings de AA y Playground como fuentes. Eso encaja con lo que Why Humanoid? ya hace bien.

**Riesgo:** si AA amplía AA-Robotics a políticas VLA y a humanoides reales, su marca absorberá la demanda de «quién es mejor». La respuesta no es competir en eso, sino ser la capa que AA, Playground y los compradores citan para saber qué significa cada cifra.

### Inventario de benchmarks y evaluaciones

El Atlas cubre 31 recursos; he identificado al menos 45 más que un agregador de referencia debería catalogar, sobre todo variantes de robustez de LIBERO, evaluaciones en robot real y pruebas de humanoides físicos. La columna «Atlas» indica si ya está. Los recursos sin enlace los describo de lo que conozco y del [estudio de 582 artículos sobre evaluación de VLA](https://www.preprints.org/manuscript/202606.0425): hay que verificarlos uno a uno antes de publicarlos.

#### Políticas de manipulación en simulación

| Recurso | Qué mide | Atlas | Nota de comparabilidad |
|---|---|---|---|
| LIBERO (Spatial, Object, Goal, Long, 90) | Transferencia multitarea | Sí (solo tabla original) | Saturado: los modelos recientes pasan del 98 % con menos de dos puntos entre ellos |
| LIBERO-Plus, LIBERO-PRO, LIBERO-X, LIBERO-Para | Robustez a perturbaciones de LIBERO | No | Prioridad alta: es donde LIBERO aún discrimina |
| CALVIN | Cadenas largas condicionadas por lenguaje | Sí | Muy usado; separar splits ABC→D y ABCD→D |
| SimplerEnv | Proxy real a simulación de Google Robot y WidowX | Sí | No admite cámara de muñeca; validez del proxy discutida |
| RoboCasa, RoboCasa365 | Cocina doméstica a gran escala | No | Prioridad alta por relevancia para humanoides de hogar |
| Meta-World, robosuite, RoboMimic, VIMA-Bench, Ravens | Habilidades básicas | No | Históricos; útiles como referencia, no como frontera |
| ManiSkill3 | Manipulación y GPU paralela | Sí |  |
| RLBench, The Colosseum, GemBench | Tareas y perturbaciones en CoppeliaSim | RLBench sí |  |
| RoboTwin 2.0, RoboEval, RoboFactory | Bimanual y multi brazo | Dos de tres |  |
| BEHAVIOR-1K y su desafío | Hogar de horizonte largo | Sí | Muchas entradas de equipos con π0.5 modificado: exige identidad de modelo base |
| VLABench, VLA-Arena, RoboCerebra, MIKASA-Robo | Razonamiento, memoria y horizonte largo | VLABench sí |  |
| ARNOLD, MolmoSpaces | Lenguaje y estados continuos; espacios a gran escala | Sí |  |
| NVIDIA RoboLab-120 | 120 tareas | Catalogado, sin resultados |  |

#### Proxies validados y evaluación en robot real

| Recurso | Qué mide | Atlas | Nota de comparabilidad |
|---|---|---|---|
| REALM, POLARIS, RobotArena ∞ | Simulación calibrada contra robot real | Dos de tres | Publican pares simulación y real: material para medir la validez del proxy |
| RoboArena | Preferencias por pares en robots DROID distribuidos | Sí | Puntuación relativa, no tasa de éxito |
| [RoboChallenge Table30](https://arxiv.org/html/2510.17950v1) | 30 tareas, 10 robots, 10 ensayos por tarea | No | Inferencia en el lado del usuario: no puede verificar qué modelo se ejecutó |
| [RoboColosseum](https://agihunt.info/en/e/1a1a907fbb0a329d1e776c089d5) | Ensayos ciegos distribuidos con registros | Sí |  |
| RoboDojo y RoboDojo-RC | Simulación y real unificados | Sí |  |
| [VLA-REPLICA](https://arxiv.org/html/2605.20774) | Kit SO-101 de unos US$1.050, 10 tareas, 270 ensayos por política | No | Reproducible en cualquier laboratorio: candidato a medición propia |
| AutoEval, ManipulationNet, FurnitureBench, GM-100, ManipArena, Humanoid Everyday | Distintos niveles de estandarización de hardware y tareas | No |  |
| [AA-Robotics v0.1](https://ai.info/news/artificial-analysis-aa-robotics-real-robot-arm-benchmark) | LLM controlando un brazo real | No (solo la versión de simulación) | Prioridad alta: es la fuente que más se citará |
| Poke and Wiggle, Six easy tasks, ENPIRE, RoboBuilder | Agentes que programan o mejoran robots | Sí |  |

#### Agregadores y rankings de terceros

| Recurso | Atlas | Tratamiento propuesto |
|---|---|---|
| [Playground Robot Intelligence Index](https://www.withplayground.ai/) | No | Catalogar como índice de tercero, nunca mezclarlo con resultados primarios |
| [VLA Leaderboard](https://vlaleaderboard.com/), [CodeSOTA Robotics](https://www.codesota.com/robotics) | No | Referencia de competencia; no como fuente de resultados |
| PhAIL, ArmnetBench, DataCenterBench, Embodied First Exam | No | Aparecen en Playground; por verificar |

#### Razonamiento corporizado y modelos del mundo

| Recurso | Qué mide | Atlas |
|---|---|---|
| OpenEQA, SpatialBench | Preguntas sobre entornos y razonamiento espacial | Sí |
| ERQA, EmbodiedBench, VSI-Bench, RoboSpatial | Razonamiento corporizado de modelos multimodales | No |
| Physics-IQ | Comprensión física en vídeo generado | Sí |
| WorldScore, WorldModelBench, [WorldBench](https://arxiv.org/html/2601.21282), [WoW-World-Eval](https://arxiv.org/html/2601.04137), [WorldPhy](https://arxiv.org/pdf/2611.34130) | Plausibilidad física y utilidad de modelos del mundo | No |
| RoboRewardBench, RoboMeterBench, WGO-Bench | Modelos de recompensa y anotación | Sí |

#### Humanoides, locomoción y hardware

| Recurso | Qué mide | Atlas |
|---|---|---|
| HumanoidBench | Control de humanoide en MuJoCo | Sí |
| LocoMuJoCo, Humanoid Everyday | Locomoción por imitación; 260 tareas cotidianas en humanoides reales | No |
| [Fraunhofer IPA Humanoid Benchmark](https://www.ipa.fraunhofer.de/en/press-media/press_releases/benchmark-for-humanoid-robots.html) | Seis áreas: capacidades, sala limpia, seguridad, ciberseguridad, energía | No |
| NIST, propuesta de benchmark de humanoides (mayo de 2026) | Locomoción y manipulación básicas, sin resultados entre robots todavía ([resumen](https://cre42.com/technology-physical-ai-measuring-progress.html?section=technology)) | No |
| DexBench (RLWRLD y NVIDIA) | Destreza y estándar de datos | No |
| [World Humanoid Robot Games](https://english.beijing.gov.cn/beijinginfo/sci/latesttrends/202608/t20260828_4840947.html), AgiBot World Challenge, RoboCup | Competiciones con marcas y clasificaciones | No |
| ISO 25785-1 (seguridad de humanoides, prevista para 2028), ISO 10218, ISO/TS 15066 | Marco normativo para métricas de seguridad | En Safety & Standards, no en Benchmarks |

Los datasets de aprendizaje (Open X-Embodiment, DROID, AgiBot World) pertenecen al Data Atlas, pero deben enlazarse desde cada resultado como «datos de entrenamiento», porque explican buena parte de las diferencias.

### Problemas de comparabilidad

Un resultado de IA física solo es comparable con otro si coinciden protocolo, versión, embodiment, datos de adaptación, métrica y quién lo ejecutó. En la práctica casi nunca coinciden todos. Estos son los fallos que el producto debe hacer visibles, ordenados por impacto.

| Problema | Ejemplo con datos | Qué debe hacer el producto |
|---|---|---|
| Mismo nombre, distinto modelo | «π0.5» en RoboArena es `pi05_droid`; en POLARIS, `pi05_droid_jointpos`; en RoboColosseum, `pi05-yam`, ajustado a otro robot. Son checkpoints distintos | Identidad en tres niveles: familia, modelo base y checkpoint o ajuste |
| Protocolo y versión | RoboDojo original frente a RoboDojo-RC; LIBERO frente a LIBERO-PRO | Linaje de protocolos (ya existe para 7) y nunca mezclar versiones |
| Saturación | LIBERO: modelos recientes por encima del 98 %, separados por menos de dos puntos; 70 % de los artículos con simulación usan LIBERO, SimplerEnv o CALVIN ([estudio](https://www.preprints.org/manuscript/202606.0425)) | Marcar «saturado» con regla explícita y bajar su peso visual |
| Pocos ensayos | Muchos estudios en robot real usan de 10 a 20 ensayos por tarea; solo el 16,7 % de los artículos da intervalos de confianza | Calcular un intervalo de Wilson cuando haya n y tasa, etiquetado como derivado por Why Humanoid? |
| Simulación como proxy | En los 30 pares simulación y real de POLARIS que tienes transcritos, la correlación de rangos es 0,73: útil, pero con casos como `paligemma` en apilar bloques, 2 % en simulación frente a 37 % en real (cálculo propio sobre el Atlas) | Mostrar la validez del proxy por benchmark cuando haya pares |
| Quién informa | El desarrollador del modelo, los autores del benchmark, un evaluador centralizado o un tercero que replica. Hoy es texto libre con 8 redacciones | Campo cerrado «rol de quien informa» y grado de evidencia |
| Conflicto de interés | Playground evalúa y participa en su ranking; RoboChallenge no puede verificar qué modelo ejecuta el usuario | Bandera de conflicto y de verificabilidad por fuente |
| Métricas no conmensurables | Éxito, progreso, Elo por preferencias, pass@8 con reintentos (ENPIRE 99 %) | Tipo de medida cerrado; pass@k nunca junto a pass@1 |
| Ranking inestable | En RoboColosseum, el ranking sin ajuste y el ajustado concuerdan poco (W de Kendall 0,24) | Mostrar concordancia entre rankings antes de cualquier agregado |
| Robot: ficha frente a medida | El catálogo da para el G1 «~2 h» de batería; Fraunhofer IPA midió 1 h 49 min en uso mixto y 2 h 49 min de pie | Separar especificación declarada y medición, cada una con sus condiciones |

**Hipótesis de trabajo:** la mayor parte del valor para un comprador no está en saber qué modelo gana, sino en saber cuánto se puede fiar de cada cifra. Se puede contrastar midiendo qué vistas usan más los visitantes y qué consultan los agentes por MCP.

### Visión y posicionamiento

Propuesta: «Why Humanoid? Evaluation Atlas, lo que la IA física puede hacer hoy, con qué fiabilidad y con qué evidencia». Tres preguntas, cada una con su vista: capacidad (qué tareas resuelve un modelo o robot), fiabilidad (con cuántos ensayos, qué intervalo, qué tasa de fallo) y evidencia (quién lo midió y si se puede comprobar).

| Público | Pregunta que trae | Qué le damos que no tiene en AA ni en Playground |
|---|---|---|
| Comprador o integrador (tu cliente de Deployments y Planner) | ¿Qué robot y qué modelo sirven para mi tarea y cuánto me puedo fiar? | Enlace tarea de planta, benchmark que la representa, resultado, robot y despliegue documentado |
| Laboratorio o fabricante | ¿Dónde estoy frente al resto y cómo lo demuestro? | Ficha de modelo con su evidencia, y un camino para subir de grado (registros, replicación) |
| Inversor | ¿Quién avanza de verdad? | Evolución de la frontera por capacidad y por grado de evidencia, no por anuncios |
| Agente de IA | Respuesta estructurada con salvedades | API y MCP con identidad, grado y comparabilidad en cada respuesta |

**Principios de producto:**

1. Cada número lleva su grado de evidencia visible, no en una nota al pie.
2. Ninguna vista compara lo que no es comparable; si el usuario lo pide, la vista dice por qué no.
3. Lo desconocido es nulo y se dibuja como hueco, nunca como cero.
4. Todo agregado se puede reproducir desde los JSON públicos con la fórmula publicada.
5. Los rankings de terceros (AA, Playground) son fuentes que se citan, no datos que se mezclan.

**Inferencia:** este posicionamiento convierte en ventaja lo que hoy parece una limitación (no ejecutar pruebas). Un agregador independiente que no compite en su propio ranking tiene menos conflicto de interés que Playground y más amplitud que AA.

### Propuesta de producto

El producto tiene tres capas: métricas normalizadas por familia de medida, vistas que responden a una pregunta cada una y, solo cuando los datos lo permitan, índices por capacidad con intervalo de confianza.

#### Métricas

| Familia | Modelos y políticas | Robots (hardware) | Fuente posible hoy |
|---|---|---|---|
| Capacidad | Éxito a la primera (pass@1), progreso de tarea, por grupo de capacidad | Velocidad medida, carga a un alcance dado, destreza (grados de libertad útiles) | Atlas; Fraunhofer IPA |
| Fiabilidad | n, intervalo de Wilson, varianza entre rondas, brecha simulación y real, caída fuera de distribución | Intervenciones por hora, tiempo medio entre fallos, recuperación tras empujón o caída | VLA-REPLICA, POLARIS, REALM; despliegues |
| Eficiencia | Tareas por hora, tiempo por episodio, coste de cómputo por episodio | Autonomía con ciclo de trabajo, energía por tarea, tiempo de carga | AA-Robotics(-Sim), Playground; Fraunhofer IPA |
| Seguridad | Colisiones, roturas (platos rotos en AA-Robotics-Sim), declaraciones falsas de «hecho» (11,79 % en Poke and Wiggle) | Fuerza de colisión frente a ISO/TS 15066, comportamiento ante fallo | Atlas; Safety & Standards |
| Transferencia a planta | Tareas industriales cubiertas por un benchmark | Nivel HRL, coste por tarea aceptada | Evidence gaps, Deployments, calculadora de economía |

#### Índice propio: cuándo y cómo

No recomiendo un índice único. Recomiendo índices por capacidad (manipulación en simulación, manipulación real, control de robots por agentes, cuerpo completo de humanoide), cada uno con su intervalo.

- **Método:** dentro de cada grupo de comparabilidad, cada par de modelos es un «enfrentamiento» con el resultado que indique la métrica. Un modelo de Bradley-Terry con efecto por benchmark estima una puntuación por modelo y su intervalo por remuestreo. Así se agregan escalas distintas sin promediar porcentajes de pruebas diferentes, y los huecos no se imputan.
- **Criterio de entrada:** al menos 15 modelos con resultados en 3 o más benchmarks independientes de esa capacidad, uno de ellos en robot real, y concordancia entre benchmarks medida y publicada.
- **Transparencia:** fórmula, código y datos públicos; cualquiera puede reproducir el número.
- **Mientras tanto:** «cobertura de evidencia» por modelo (cuántos benchmarks, en qué entornos, con qué grado), que no es un ranking de calidad.

**Inferencia:** con los datos de hoy (7 modelos en 3 o más benchmarks, mezclando LLM y políticas) ningún índice por capacidad pasa el criterio. La identidad de modelos y la ingesta de RoboArena, RoboChallenge, VLA-REPLICA, LIBERO-Plus y AA-Robotics es lo que puede abrirlo.

#### Vistas

| Vista | Pregunta que responde | Gráfico principal |
|---|---|---|
| Estado de la IA física (portada) | ¿Dónde está hoy la frontera en cada capacidad? | Tarjetas por capacidad con mejor resultado de grado alto, fecha y salvedad; cambios de la semana |
| Frontera rendimiento y coste | ¿Qué rinde más por dólar o por minuto dentro de un benchmark? | Dispersión con frontera de Pareto, eje de coste logarítmico |
| Matriz de cobertura | ¿Dónde se ha probado cada modelo y dónde no? | Mapa de calor modelo por benchmark, color por grado, huecos visibles |
| Simulación frente a real | ¿Predice este simulador el robot real? | Dispersión de pares con diagonal y correlación de rangos |
| Evolución y saturación | ¿Qué benchmarks todavía discriminan? | Mejor resultado por fecha con banda de saturación |
| Ficha de modelo | ¿Qué sabemos de π0.5 y con qué evidencia? | Resultados por benchmark con intervalo, checkpoints, robots, datos de entrenamiento |
| Ficha de robot: declarado frente a medido | ¿Cumple el robot lo que dice su ficha? | Gráfico de mancuernas declarado y medido, con condiciones |
| Comparador con semáforo | ¿Puedo comparar estas dos cifras? | Verde (mismo grupo), ámbar (mismo protocolo, otra configuración), rojo con el motivo |
| De la tarea al benchmark | ¿Qué evidencia hay para mover cajas o cargar una lavadora? | Ampliación de Industrial evidence gaps con robots y despliegues |

### Modelo de datos con procedencia y verificación

El esquema actual sirve; le faltan dos registros de identidad (modelo y robot), un campo cerrado de quién informa y un grado de evidencia por resultado. Todo lo demás se amplía sin romper IDs, como pide la regla del proyecto.

#### Entidades

| Entidad | Clave | Campos nuevos o cambios | Estado |
|---|---|---|---|
| Familia de modelo | `mf_` | Nombre, organización, tipo (VLA, política de difusión, LLM con arnés, modelo del mundo, modelo de recompensa), licencia | Nueva |
| Modelo | `md_` | Familia, versión, parámetros, pesos abiertos, fecha de publicación, fuente | Nueva |
| Checkpoint o ajuste | `ck_` | Modelo base, datos de ajuste (enlace a Datasets), embodiment objetivo, alias tal como aparecen en cada fuente (`pi05_droid`, `Pi-05`…) | Nueva; resuelve el problema de identidad |
| Embodiment | `emb_` | Enlace a la ficha de Humanoids, Other Robots o Components; brazos, manos, sensores | Nueva; hoy es texto libre |
| Benchmark y protocolo | `bm-`, `bp-` | Linaje, versión, estado de saturación con regla, entorno (simulación, proxy validado, real) | Existe; ampliar |
| Configuración evaluada | `cfg-` | Los 11 factores; enlace a checkpoint y embodiment | Existe para 11 configuraciones |
| Resultado | `res-` | Valor, unidad, dirección, n, intervalo, rol de quien informa, grado de evidencia, verificabilidad | Existe; añadir tres campos |
| Medición de robot | `rm-` | Robot, magnitud, valor medido, condiciones (carga, superficie, ciclo), laboratorio, norma de referencia, valor declarado con el que se compara | Nueva |
| Fuente | URL | Localizador, captura archivada con SHA-256 (ya existe para Humanoids en `data/verification/archives.json`), fecha | Existe; extender a benchmarks |
| Evento de verificación | `ver-` | Quién revisó, qué, cuándo, resultado | Existe para Humanoids; extender |
| Métrica derivada | `dm-` | Fórmula, entradas, población; etiqueta «calculado por Why Humanoid?» | Existe (1) |

#### Grado de evidencia de un resultado

Es independiente del entorno: un buen ensayo en simulación puede pesar más que una demo real con cinco intentos.

| Grado | Definición | Ejemplo actual |
|---|---|---|
| E0 | Afirmación sin cifra o sin protocolo | Vídeo promocional |
| E1 | Cifra autoinformada por el desarrollador del modelo | Tabla de un artículo de un modelo nuevo |
| E2 | Informada por los autores del benchmark con su código de evaluación publicado | Tabla original de LIBERO o CALVIN |
| E3 | Evaluación centralizada por un tercero que no compite | RoboArena, AA-Robotics-Sim |
| E4 | E3 con registros o vídeos de cada ensayo, n ≥ 30 e intervalo | RoboColosseum, si se confirman los registros publicados |
| E5 | Replicado de forma independiente, incluido por Why Humanoid? | Ninguno todavía |

Se añaden dos banderas: `conflict_of_interest` (el evaluador compite en su ranking) y `model_verifiable` (el evaluador puede comprobar qué modelo ejecutó). Para robots, las mediciones usan la escala V0 a V4 que ya publica Method.

#### Reglas de calidad automatizables

1. Ningún resultado sin `ck_` resuelto; los alias no resueltos van a una cola de revisión, no a la web.
2. Intervalo de Wilson calculado solo si la fuente da n y una tasa; si no, nulo.
3. Un resultado E1 nunca aparece en la frontera sin su etiqueta.
4. La captura archivada de cada fuente se repite cada mes; si cambia el valor, se abre un evento y no se sobrescribe.
5. Todos los cambios entran por el maestro y el flujo de importación por ID existente, con relectura y recibo.

### Maquetas

Las ocho vistas están dibujadas con datos reales del Atlas en [Evaluation Atlas mockups](https://claude.ai/artifact/XjvSsEfs3NGKbug7pQX5kQ), con el diseño negro de la web, interfaz en inglés y una nota en español en cada vista. No está publicada en whyhumanoid.com.

| Vista | Hallazgo que muestra con los datos de hoy |
|---|---|
| Estado de la IA física | Cinco tarjetas por capacidad; la de humanoide real: 12 de 25 cargas de lavadora completas con UnifoLM-WLA-1.0 en un G1, intervalo del 95 % entre 30 % y 67 %; los otros cinco modelos, 0 de 25 |
| Rendimiento frente a coste | En AA-Robotics-Sim, GPT-6.2 Sol (xhigh) da 53,7 puntos por US$0,98 por episodio; Claude Fable 5.2 da 57,5 por US$9,01 |
| Matriz de cobertura | 14 familias por 19 benchmarks; π0.5 con 13 grafías distintas en las fuentes |
| Simulación frente a real | POLARIS: correlación de rangos 0,73 en 30 pares; el simulador puntúa por debajo del robot real en la mayoría |
| Ficha de modelo π0.5 | 93,6 % ajustado en brazos YAM, 0 % ajustado en un G1, menos del 5 % sin ajuste |
| Ficha de robot G1 | Autonomía medida 1 h 49 min en uso mixto y 2 h 49 min de pie, frente a «~2 h» declaradas sin condiciones |
| Comparador con semáforo | Tres pares de ejemplo: comparable, mismo benchmark con otra pista, no comparable |
| Grados de evidencia | Escala E0 a E5 |

Los grados que aparecen en las maquetas son provisionales. La agrupación de familias es automática y tiene errores conocidos; es justo lo que la fase 1 debe resolver.

### Hoja de ruta por fases

Cinco fases; cada una tiene una puerta de salida comprobable y no empieza la siguiente sin pasarla. Las duraciones son estimaciones mías sin calibrar, con el reparto actual (Codex escribe el maestro, Claude construye y publica).

| Fase | Contenido | Puerta de salida | Duración estimada |
|---|---|---|---|
| 0. Decisión | Javier decide posicionamiento, índice y medición propia; contrato de datos v2 en `ops/` | Contrato aprobado por Javier | 1 semana |
| 1. Identidad y calidad | Registro de familias, modelos, checkpoints y embodiments como pestañas nativas del maestro; alias de las 2.739 filas resueltos; rol de quien informa, grado E0 a E5, banderas de conflicto y verificabilidad; intervalo de Wilson derivado; capturas archivadas de fuentes | 100 % de resultados publicados con checkpoint resuelto; validador y pruebas en CI; publicación por ID, sin importar el maestro completo | 3 a 4 semanas |
| 2. Vistas | Portada «State of physical AI», frontera rendimiento y coste, matriz de cobertura, simulación frente a real, fichas de modelo, comparador con semáforo; portada por debajo de 150 KB; API y MCP con `get_model` y cobertura | `verify-*` en navegador, CSP revisada, producción comprobada | 4 semanas |
| 3. Cobertura y robots | Ingesta de LIBERO-Plus y PRO, RoboChallenge, RoboArena completo, VLA-REPLICA, AA-Robotics v0.1, RoboCasa365; Playground como índice de tercero; pestaña de mediciones de robot y ficha declarado frente a medido (Fraunhofer IPA, NIST cuando publique); regla de saturación; entrada diaria desde el radar de noticias | Criterio de entrada del índice evaluado y publicado; si se cumple, índices por capacidad con intervalo y código reproducible | 6 a 8 semanas |
| 4. Medición propia | Opción A: kit VLA-REPLICA (unos US$1.050) y primeras réplicas E5. Opción B: acuerdo con un laboratorio. Opción C: seguir solo como agregador | Decisión y presupuesto de Javier | A decidir |

**Qué se puede empezar sin coste:** la fase 1 no cambia acceso, precios ni D1, y mejora también lo que ven los agentes por MCP. Es la que más valor desbloquea por esfuerzo.

**Encaje con el negocio (hipótesis):** Benchmarks sigue siendo gratis, como fija la regla vigente. El retorno vendría de tres vías a validar: tráfico y autoridad que alimentan la suscripción de Deployments y Planner, la sección de benchmarks dentro del Robot integration diagnostic (qué evidencia hay para la tarea del cliente) y, en la fase 4, evaluaciones por encargo. Esta última crea un conflicto de interés si quien paga aparece en el ranking, y habría que separarla y declararla.

### Riesgos y dudas abiertas

| Riesgo o duda | Por qué importa | Cómo resolverlo |
|---|---|---|
| AA amplía AA-Robotics a políticas y humanoides reales | Absorbería la demanda de «quién gana» | Posicionarse como capa de evidencia que cita a AA, no como rival |
| El índice nunca pasa el criterio de entrada | Sin titular numérico la sección atrae menos | Las vistas de frontera por benchmark y las fichas de modelo funcionan sin índice |
| Coste editorial de la identidad de modelos | Resolver alias exige leer cada fuente | Empezar por las 14 familias de la matriz, que cubren la mayoría de cifras de políticas conocidas |
| Cifras de terceros que cambian sin aviso | Rankings como Playground cambian entre versiones | Captura archivada con SHA-256 y evento de cambio, nunca sobrescribir |
| Datos de fuentes secundarias | La velocidad medida del G1 (0,49 m/s) viene de un resumen, no de Fraunhofer | No publicar hasta leer la fuente primaria |
| Recursos de Playground sin verificar | PhAIL, ArmnetBench, DataCenterBench y Embodied First Exam no los he podido comprobar | Revisión antes de catalogarlos |

Lo que no sé: la fórmula exacta del índice de Playground (su portada no la da), el número de ensayos de AA-Robotics v0.1 y si Fraunhofer IPA publicará su base comparativa.

### Fuentes

- [Artificial Analysis, metodología del Intelligence Index](https://artificialanalysis.ai/methodology/intelligence-benchmarking)
- [Artificial Analysis, AA-Robotics-Sim](https://artificialanalysis.ai/articles/aa-robotics-sim)
- [Resumen de AA-Robotics v0.1](https://ai.info/news/artificial-analysis-aa-robotics-real-robot-arm-benchmark)
- [Playground, Robot Intelligence Index](https://www.withplayground.ai/)
- [RoboColosseum, resumen del lanzamiento](https://agihunt.info/en/e/1a1a907fbb0a329d1e776c089d5)
- [RoboChallenge (arXiv 2510.17950)](https://arxiv.org/html/2510.17950v1)
- [VLA-REPLICA (arXiv 2605.20774)](https://arxiv.org/html/2605.20774)
- [The Evaluation Bottleneck of VLA Models](https://www.preprints.org/manuscript/202606.0425)
- [Fraunhofer IPA, benchmark de humanoides](https://www.ipa.fraunhofer.de/en/press-media/press_releases/benchmark-for-humanoid-robots.html)
- [CRE42, Measuring Progress in Robotics and Physical AI](https://cre42.com/technology-physical-ai-measuring-progress.html?section=technology)
- [The Humanoid Index, metodología](https://humanoid-index.pages.dev/methodology)
- [CodeSOTA Robotics](https://www.codesota.com/robotics)
- Repositorio integrarobot/whyhumanoid, commit 16bdbe47: `data/benchmarks/atlas.json`, `configurations.json`, `evidence-events.json`, `data/humanoids-catalogue.json`, `data/verification/`

## 4. Visual mockups delivered with the proposal

«Evaluation Atlas mockups», https://claude.ai/artifact/XjvSsEfs3NGKbug7pQX5kQ (private Claude artifact; a copy of the same HTML was saved at `/mnt/project-files/benchmarks-plan/maquetas-evaluation-atlas.html` in the project files). Eight views drawn with real Atlas data, in the site's black design, English interface with a Spanish note per view: State of physical AI, Performance versus cost, Coverage matrix, Simulation versus real, Model profile (π0.5), Robot profile G1 (declared versus measured), Comparator with traffic light, Evidence grades. They are not published on whyhumanoid.com. The grades and family grouping in the mockups were provisional and automatic, as the proposal says in its «Maquetas» section.

## 5. Javier's actual decisions (verbatim)

1. 10 December 2026, 20:38 UTC. On the decision card «¿Arranco la fase 1 (identidad de modelos y grado de evidencia) en una rama con PR?» Javier chose **«Sí, fase 1 con PR»**, whose stated consequence was: «Preparo el contrato de datos v2, el registro canónico de modelos y el grado E0-E5 en una rama y abro PR; nada se publica sin tu revisión.»
2. 10 December 2026, 21:05 UTC, message in the thread: **«adelante, publicalo, pero no borres todo lo que había antes, dejalo más abajo de esto nuevo que has creado»**.
3. 11 December 2026 (relayed by Codex, not written in this thread): the new section must sit immediately below the title and intro, with every previous Atlas view below it, unchanged. Implemented by Codex in PR 748.

Not decided by Javier (asked in the proposal's «Decisiones que te pido»): positioning («referencia de evidencia» or «otro ranking»), whether and when to build an own index, and own measurement (VLA-REPLICA kit, laboratory agreement, or aggregator only).

## 6. Implemented and published

| PR | What | Merged | Merge commit |
|---|---|---|---|
| [744](https://github.com/integrarobot/whyhumanoid/pull/744) | Phase 1 data layer: `tools/benchmark-identity.json` (reviewed registry, status `proposed`: 11 families, 28 models, 54 checkpoints with exact source aliases, 34 reporter rules), `tools/benchmark-identity.mjs` (validator and export, `--check`), `data/benchmarks/identity.json` (one row per result: `checkpoint_id`, `reporter_id`, `grade`, `grade_reason`; no result values), contract `ops/benchmarks/identity-contract.md`, tests `tools/test-benchmark-identity.mjs` in CI, allowlist in `tools/check-public.mjs`. Then the static section «Evidence grades and model identity» (`tools/benchmark-identity-view.mjs`, `assets/benchmark-identity.css`): counts, grade bar and table, «One model, many names» per model with checkpoints and source names, and the table of who reported each source. Closure `WH-20261210-2145-benchmarks-identidad-fase1`. | 10 Dec 2026, 21:32 UTC | `acf0a9766b6530668607e9ae98a19d826c1cbac6` |
| [747](https://github.com/integrarobot/whyhumanoid/pull/747) | Closure `WH-20261210-2238-benchmarks-identidad-publicada` after production check (section and JSON live, main CI and Pages green). | 10 Dec 2026, 22:07 UTC | `c105a7765b3519d65c483795dc3cae1b91a60c9d` |
| [748](https://github.com/integrarobot/whyhumanoid/pull/748) | By Codex: the section moved directly below the title and intro, previous Atlas views kept below, unchanged (`benchmarks/index.html`, `tools/atlas-view.mjs`, `tools/test-benchmark-identity.mjs`). | 11 Dec 2026, 05:59 UTC | `c1cabd521756a2492952462b79a651dbef9d659a` |

Grades as implemented (contract `benchmark-identity/1`): E1 self-reported (method authors, or a team entering its own model); E2 benchmark-reported (benchmark authors, or a central evaluator whose independence is not established or who has an interest); E3 central evaluation with `conflict_of_interest: false`; E4 = E3 plus per-trial records and at least 30 evaluations; E5 independent replication; not graded when the reporter is not reviewed. E0 is reserved; the Atlas accepts no row without a source.

## 7. Where the implementation departs from the proposal

Recorded so that nobody reads phase 1 as complete:

- **Registry location.** The proposal put families, models, checkpoints and embodiments in native master tabs. Phase 1 uses a reviewed JSON in `tools/` (the repository's precedent for reviewed interpretations), with no master tabs and no import.
- **Embodiment (`emb_`) and harness identity.** Not implemented. Embodiment and harness remain the Atlas's free-text fields.
- **Exit gate.** The proposal's gate was «100 % de resultados publicados con checkpoint resuelto». Today 861 of 2,739 are resolved; the remaining names are listed in `unresolved_names` and are published, not held back. Quality rule 1 («ningún resultado sin `ck_` resuelto… no a la web») is therefore not applied.
- **Wilson intervals.** Not derived. Rule 2 is not implemented, because `n_evals` semantics differ between sources.
- **Source archives with SHA-256 and monthly recapture** (rule 4) and verification events (`ver-`) for benchmarks: not implemented.
- **Rule 3** (an E1 result never on a frontier without its label): not applicable yet; there is no frontier view.
- **Family fields** (organisation, licence, parameters, open weights, release date): not recorded, to add no facts beyond the Atlas.
- **E3 for RoboArena, RoboColosseum and Poke and Wiggle.** The proposal's example table lists RoboArena under E3 and RoboColosseum under E4 «si se confirman los registros». As implemented, their `conflict_of_interest` is `null` (not reviewed), which caps them at E2 until a reviewer confirms independence.

## 8. Outstanding work

From the proposal, not started or not finished:

- Phase 0: Javier's three decisions (positioning, own index and its timing, own measurement).
- Phase 1 remainder: review of the registry (`proposed` to `reviewed`); reporter review for the 1,025 ungraded results (CALVIN, MolmoSpaces, BEHAVIOR, Physics-IQ and others); the unresolved-name queue; embodiment and harness identity; Wilson intervals; source archives; any move to master tabs.
- Phase 2 views: «State of physical AI» front page, performance-cost frontier, coverage matrix, simulation versus real, model profiles, comparator with traffic light; API and MCP `get_model` and coverage.
- Phase 3: ingestion of LIBERO-Plus and PRO, RoboChallenge, full RoboArena, VLA-REPLICA, AA-Robotics v0.1, RoboCasa365; Playground as a third-party index; robot measurements tab and declared-versus-measured robot profiles; saturation rule; daily intake from the news radar; evaluation of the index entry criterion, and capability indexes only if it is met.
- Phase 4: own measurement, by Javier's decision and budget.
- Open questions listed in the proposal's «Riesgos y dudas abiertas» remain open.
