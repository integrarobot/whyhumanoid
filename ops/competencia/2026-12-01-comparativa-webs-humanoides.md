# Comparativa de webs de referencia sobre humanoides (01/12/2026)

Encargo de Javier: revisar siete webs y comparar lo que ofrecen con whyhumanoid.com, ordenando las filas por su relevancia para el propósito de Why Humanoid?: fomentar la adopción de robots humanoides.

## Alcance y límites

- Lectura del 01/12/2026, con navegador (Playwright), de la portada y las subpáginas principales de cada web. No se han recorrido todas las fichas.
- No pude ver el contenido de la pestaña Arena de humanoids.fyi (no se renderizó); lo que digo de ella sale de su registro de cambios.
- El último registro del changelog de humanoids.fyi es del 22/04/2026; no sé si se sigue actualizando (el contador de visitas sí se mueve).
- La columna de Why Humanoid? sale del repositorio y de las reglas vigentes de `AGENTS.md`, no de una auditoría nueva de producción.

## Criterio de orden (inferencia, no hecho)

La adopción la decide una empresa compradora. Ordeno por cercanía a esa decisión:

1. ¿Funciona en un sitio real? (evidencia de despliegue)
2. ¿Qué robot, cuánto cuesta, cuál me sirve? (catálogo, comparador)
3. ¿Quién me lo instala y cómo compro? (integradores, vía de compra, asesoría)
4. ¿Me fío de los datos? ¿Es seguro? (fuentes, normas)
5. Entender la tecnología (divulgación, componentes, cadena de suministro, coste)
6. Ecosistema técnico (software, benchmarks, datasets)
7. Contexto para inversor y analista (informes, inversión, geopolítica, mapa)
8. Distribución y comunidad (agentes, noticias, construir, contribuir, idiomas, HRI)

Leyenda: ✅ lo ofrece · ◐ parcial · ✗ no lo he visto.

Abreviaturas: **HI** humanoid-index.com · **HLM** humanityslastmachine.com · **Atlas** humanoids.fyi (Humanoid Atlas) · **Anatomy** humanoid-anatomy.com · **RMap** roboticsmap.org · **Robotheca** robotheca.org · **CM** corematter.com · **WH** whyhumanoid.com.

## Tabla

| # | Lo que ofrecen | HI | HLM | Atlas | Anatomy | RMap | Robotheca | CM | WH: lo que tenemos / lo que nos falta |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Casos de despliegue reales con fuentes | ✗ | ✗ | ◐ unidades enviadas en 2025 (13.323) y fábricas, sin casos | ◐ segmento Deployment, en clave inversora | ◐ capa Deployments: 63 empresas, no casos | ✗ | ◐ guía «quién envía unidades y quién demos» | ✅ 138 casos con resumen, fuentes y salvedades públicos; ficha completa de pago; etapa más avanzada documentada. Falta: nada equivalente en la competencia |
| 2 | Catálogo de humanoides con specs, precio y estado | ✅ 41 robots (27 humanoides, 8 semi, 6 otros): altura, peso, GdL, velocidad, uso, estado, precio, país | ◐ fichas de los principales de EE. UU. y China con hardware interno (motor, reductor, encoders, rodamientos) | ✅ 41 OEM con specs, sensores, cómputo, batería, actuadores y precio | ◐ 49 plataformas filtradas por región, cotización, forma y estado | ✗ | ◐ 40 humanoides open source para construir | ✗ | ✅ 213 humanoides, 32 campos (precio y disponibilidad, autonomía, comprobaciones del comprador, fuentes), página por robot, CSV. Falta: hardware interno (tipo de reductor, transmisión, encoders) |
| 3 | Comparador de robots | ✅ Compare | ◐ comparativa estática | ✅ vista comparativa | ✗ | ✗ | ◐ filtros por coste y dificultad | ✗ | ✅ comparación por métrica con su evidencia |
| 4 | Quién lo instala (integradores) | ✗ | ✗ | ✗ | ✗ | ◐ empresas en capas Deployments y Runtime & ops | ✗ | ✗ | ✅ Integrators gratis: 28 proveedores, cobertura de servicio, 9 proyectos. Falta: cobertura aún corta |
| 5 | Economía del despliegue, ROI, tareas listas | ✗ | ◐ demanda y ROI laboral EE. UU. frente a China | ◐ análisis de BOM y coste, no ROI | ◐ KPIs de analista y value pool | ✗ | ✗ | ✅ guía de economía del despliegue y «qué tareas están listas» | ◐ métricas en el detalle de pago y Robot integration diagnostic (US$1.000). Falta: guía o calculadora pública de ROI |
| 6 | Vía de compra (comprar, pedir presupuesto) | ✅ botón Buy al fabricante, con referencia | ✗ | ✅ Shop de componentes, precio bajo petición | ◐ formulario («comprar tu primer robot») | ✗ | ◐ lista de piezas; afiliación anunciada | ✗ | ✗ Falta: enlace al fabricante o integrador, o solicitud de presupuesto |
| 7 | Asesoría y análisis a medida | ✗ | ✗ | ✗ | ◐ formulario, respuesta en 24 h | ✗ | ✗ | ✅ modelos, due diligence y briefings para fondos y corporaciones | ✅ dos informes a medida a US$1.000, PDF en 24 h tras el cuestionario |
| 8 | Fuentes y método visibles | ✗ | ✅ autores, fuentes y trabajo de campo | ◐ página de fuentes genérica | ◐ etiqueta de exposición «tentative» | ◐ revisión manual de cada empresa | ✅ licencia leída de los archivos, coste del BOM, puntuación explicada | ◐ datos con fuente en las guías | ✅ fuente por registro, verificación por atributo, Method y salvedades |
| 9 | Seguridad y normas | ✗ | ✗ | ✅ 10 normas y 12 perfiles de seguridad de OEM | ✗ | ◐ capa Testing & safety (10 empresas) | ✗ | ✗ | ✗ Falta: sección de normas (ISO 10218, ISO 25785 en preparación…) y perfiles de seguridad |
| 10 | Cómo funciona un humanoide (divulgación) | ✗ | ✅ 13 capítulos de hardware con criterios de evaluación, PDF | ✅ esqueleto interactivo | ✅ 9 segmentos: qué es y por qué importa | ◐ guía de lectura del mapa | ◐ guías de construcción | ✅ 3 exposiciones en 3D (humanoide despiezado, actuador, cadena del actuador) | ✅ Wiki (28 artículos con referencias), explorador de piezas en Components, laboratorio de simulación. Falta: 3D |
| 11 | Catálogo de componentes | ✗ | ◐ por tecnología, no por producto | ✅ 10 categorías con proveedores | ◐ por segmento, empresas cotizadas | ◐ 21 empresas | ◐ piezas de cada robot, búsqueda por pieza | ◐ análisis de actuadores y manos | ✅ 54 productos con clase y fuente; pasaporte técnico de pago; clasificación mecánica |
| 12 | Cadena de suministro: quién suministra a quién | ✗ | ✅ unos 124 proveedores chinos con ciudad, año, ticker y clientes (Tesla, Figure, AgiBot, Unitree); CSV | ✅ grafo OEM-proveedor, simulador de cadena, puntos únicos de fallo | ✅ 152 cotizadas en mapa y matriz de densidad | ✅ conexiones entre 314 empresas | ✗ | ✅ exposición a China, «actuator economy» | ◐ relaciones componente-robot solo con prueba concreta. Falta: mapa de proveedores por OEM y riesgo geográfico |
| 13 | Coste y BOM | ✗ | ✅ coste por componente y qué baja con la escala | ✅ BOM & Cost Analysis | ◐ value pool | ✗ | ◐ coste para construir | ✅ «The $202 Humanoid Joint» y guía de costes | ◐ estimaciones de bancos en Reports, sin mezclar. Falta: análisis propio de BOM |
| 14 | Software y modelos (VLA, modelos de mundo, simuladores) | ✗ | ◐ ecosistemas NVIDIA y Tesla | ✅ 19 VLA, 10 reward models, 19 world models, 13 simuladores, 10 visualizadores | ◐ segmentos Data, Simulation, Model | ✅ Models 35, Simulation 25, Runtime 24 | ✅ 958 proyectos de software y 93 modelos de IA | ◐ marco de valor de la inteligencia | ✅ Software (149 entradas, búsqueda por tarea, 11 perfiles revisados, comparación Isaac Sim y Genesis) y simuladores |
| 15 | Benchmarks y evaluación | ✗ | ✗ | ◐ Arena (no visto) y puntuaciones de reward models | ✗ | ◐ capa Testing & safety | ◐ puntuación de construibilidad | ✗ | ✅ Robotics Evaluation Atlas y ficha AA-Robotics-Sim |
| 16 | Datasets | ✗ | ✗ | ◐ Data Brokerage y explorador de muestras | ◐ segmento Data | ✅ 56 servicios, 18 productores y 26 de captura | ✗ | ✗ | ✅ Robot Learning Data Atlas |
| 17 | Síntesis de informes de mercado | ✗ | ✗ | ✗ | ◐ cita Morgan Stanley en la tesis | ✗ | ✗ | ◐ notas propias | ✅ Reports Atlas: coincidencias, divergencias y supuestos, con denominadores |
| 18 | Inversión: financiación y cotizadas | ✗ | ◐ flujo de capital, tickers de proveedores | ✅ financiación (26 empresas, 12 inversores), tesis con IA | ✅ 152 cotizadas con variación bursátil en vivo, tesis, catalizadores y riesgos | ✗ | ✗ | ✅ diligence, IPO de Unitree | ✅ 277 cotizadas con comparador, tesis y financiación de fabricantes. Falta: cotización en vivo |
| 19 | Geopolítica EE. UU. y China | ✗ | ✅ ensayo con trabajo de campo | ✅ dependencias por país y soberanía | ◐ tesis | ✗ | ✗ | ✅ notas sobre China y Section 232 | ◐ artículos del Blog. Falta: sección propia |
| 20 | Mapa del ecosistema por capas | ✗ | ✗ | ✅ red | ✅ 9 segmentos | ✅ 314 empresas en 11 capas: metro, cuadrícula, mapa | ✗ | ◐ «Explore the stack» | ◐ páginas de empresa y grafo de relaciones. Falta: mapa por capas |
| 21 | Acceso para agentes y descarga de datos | ✗ | ◐ CSV de proveedores, PDF | ✅ API pública, CLI, .md para agentes, llms.txt, repo abierto | ✗ | ✗ | ✅ estándar abierto robotheca.yaml | ✗ | ✅ API, MCP, CLI, llms.txt y CSV; el detalle, con suscripción |
| 22 | Noticias, newsletter, podcast | ✗ | ✗ | ✗ | ✗ | ✗ | ◐ novedades semanales | ✅ newsletter gratis, notas y podcast | ✅ Blog y News de la newsletter de Integrarobot. Falta: podcast |
| 23 | Construir tu propio robot | ✗ | ✗ | ✗ | ✗ | ✗ | ✅ 487 robots (40 humanoides), coste y construibilidad | ✗ | ◐ Other Robots incluye educativos. Fuera de foco |
| 24 | Comunidad y contribución abierta | ✗ | ✗ | ✅ repo abierto, contribuciones, votos | ✗ | ◐ sugerir empresa por X | ✅ correcciones revisadas por una persona | ✗ | ◐ formulario de contacto. Falta: vía pública de correcciones |
| 25 | Idiomas | inglés | inglés | inglés | ✅ inglés y chino | inglés | ◐ inglés, con filtros de guías en chino y japonés | inglés | inglés. Falta: chino o español |
| 26 | Diseño de interacción (HRI) | ✗ | ✗ | ✅ 17 diseños de cabeza y pantalla | ✗ | ✗ | ✗ | ✗ | ✗ |

## Lectura

Hechos:

- Ninguna de las siete documenta casos de despliegue con fuentes. Es la fila más relevante para la adopción y es donde Why Humanoid? no tiene rival entre estas webs.
- humanoids.fyi cita integrarobot.com como una de sus cuatro fuentes de datos.

Inferencias:

- Los huecos de Why Humanoid? que más pesan para quien compra, en este orden: vía de compra o presupuesto (fila 6), seguridad y normas (fila 9) y economía del despliegue pública (fila 5). Las tres están en la parte alta de la tabla y las tres las cubre algún competidor.
- Los huecos de las filas 12 y 13 (cadena de suministro y BOM) son terreno de inversor y de OEM. HLM, Atlas, Anatomy y Core Matter ya compiten ahí, y entrar exige datos de proveedores que no tenemos.
- Las demás webs no son competidores directos en la misma tarea: Robotheca sirve al que construye, RoboticsMap al que mapea el sector, Anatomy y Core Matter al inversor, HLM al ingeniero y al analista.

Dudas abiertas:

- No he comprobado la calidad ni la actualidad de los datos de cada web, solo lo que ofrecen.
- La Arena de humanoids.fyi y el Data Brokerage pueden tener más de lo que describe su changelog.
