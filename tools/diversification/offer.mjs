// Scope requests by email. No purchase or payment is initiated on these pages.
export const CAMPAIGN_ID = 'WH-DIVERSIFICATION-ES-20261216';
export const SERVICE_ID = 'component-manufacturing-study';

export const GATES = Object.freeze({
  // Scope request (Javier, launch 17 Dec 2026): the private company form, with review before any payment. Open.
  scopeRequest: true,
  // EUR payment: the server applies EUR 1,000 and 7 days to new orders of this service and refuses approval and checkout
  // until the configured Stripe price is a one-time EUR 1,000 price. Closed until that price exists (Javier).
  eurCheckout: false,
  // Deliverable 2, the general sector opportunity report: Codex prepares it from the private source.
  sectorReport: false,
  // Deliverable 4, the downloadable decision and execution agent: Codex is responsible for it.
  agent: false,
  // The ten company sheets as a public PDF: the two reviewed, illustrated editions.
  casebookPdf: true,
  // The Spanish request form (server/src/orders/intake-es.js): linked only once the Worker that serves it is deployed
  // and verified; until then the Spanish page asks by email and the form page stays unlinked and noindex.
  spanishForm: true,
});
// Delivery term of the package (Javier, revision 3, 16 Dec 2026): seven days from confirmed payment. The live order
// order flow applies it to new orders of this service (server/src/orders/services.js); earlier USD orders keep 24 hours.
export const DELIVERY = Object.freeze({
  days: 7,
  en: 'We deliver the report within 7 days of confirmed payment.',
  es: 'Entregamos el informe en 7 días desde la confirmación del pago.',
});
export const isOrderable = () => Object.values(GATES).every(Boolean);
// The public sample of the personalised report (Codex, 16 Dec 2026): 8 fictional pages, in Spanish only.
export const SAMPLE_PDF = '/assets/diversificacion-industrial-muestra-informe-es.pdf';

export const PATHS = Object.freeze({ en: '/industrial-diversification/', es: '/es/diversificacion-industrial/' });
export const PDF_PATHS = Object.freeze({
  // The reviewed illustrated casebooks, published only once GATES.casebookPdf opens.
  en: '/assets/industrial-diversification-ten-case-sheets-en.pdf',
  es: '/assets/diversificacion-industrial-diez-fichas-es.pdf',
});
// The Spanish request page (form and emails in Spanish, 17 Dec 2026).
export const REQUEST_PATH_ES = '/es/diversificacion-industrial/solicitud/';
// Codex, 17 Dec 2026: requests go by email (#request on each page) until the Worker with the Spanish form is deployed
// and checked; GATES.spanishForm then points the Spanish page at its own form. The English app is never linked.
export const ORDER_URL = '#request';
export const ORDER_URLS = Object.freeze({ en: ORDER_URL, es: ORDER_URL });
export const orderUrl = (lang) => (lang === 'es' && GATES.spanishForm ? REQUEST_PATH_ES : ORDER_URLS[lang]);
// Javier, 17 Dec 2026: EUR 1,000 is the price before taxes. Applicable taxes are added on top; no universal rate is
// stated, because it depends on the buyer and is set when tax configuration is reviewed.
export const PRICE = Object.freeze({ currency: 'eur', unitAmount: 100000, display: { en: 'EUR 1,000', es: '1.000 €' }, tax: { en: 'excluding applicable taxes', es: '+ impuestos aplicables' }, full: { en: 'EUR 1,000 excluding applicable taxes', es: '1.000 € + impuestos aplicables' } });

const DELIVERY_EN = DELIVERY.en;
const DELIVERY_ES = DELIVERY.es;

const en = {
  lang: 'en',
  title: 'Industrial diversification report: what your factory could supply to humanoid robotics · whyhumanoid',
  description: 'Find out which of your parts, processes or services could supply companies that build humanoid robots, what you would need to prove, and how to test it. EUR 1,000 per company excluding applicable taxes, one-off.',
  crumbs: ['Reports', 'Industrial diversification'],
  other: { label: 'Leer en español', lang: 'es' },
  kicker: 'Reports · Industrial diversification',
  h1: 'What could your factory supply to humanoid robotics?',
  lede: 'We analyse which of your parts, processes or services could supply the companies that build humanoid robots and their components, and what you would have to prove before investing.',
  intro: 'Robot makers and their component suppliers need machined and moulded parts, assemblies, cabling, electronics, inspection and testing. We compare what your company already does with what those buyers ask for, and rank the routes that are worth testing first.',
  priceKicker: 'One package per company',
  priceUnit: 'excluding applicable taxes · one-off payment · no subscription',
  priceList: ['Personalised report, about 20 pages', 'General sector opportunity report', 'Decision and execution AI agent', 'Free casebook of ten European cases'],
  priceNote: `Each participating company receives its own private package. ${DELIVERY_EN}`,
  notOrderable: 'There is no charge for enquiries. We will confirm scope, availability and the total including applicable taxes by email before requesting payment.',
  orderCta: 'Request the report',
  casebookCta: 'Download a sample report (Spanish, PDF, 8 pages)',
  jump: [['#deliverables', 'What you receive'], ['#example', 'Worked example'], ['#pathways', 'Company or association'], ['#information', 'Information needed'], ['#questions', 'Questions']],
  deliverablesKicker: 'Four deliverables, one decision',
  deliverablesH2: 'What you receive and how to use it',
  deliverables: [
    { tag: 'Private', title: 'Your personalised report', body: 'About 20 pages that rank your routes into the humanoid supply chain: which part, process or service, for which type of buyer, what you would need to qualify, what a first test would cost in your terms and when to stop. Based on your answers and the evidence we can cite.' },
    { tag: 'Private · in validation', title: 'General sector opportunity report', body: 'A neutral overview of where industrial suppliers across sectors can enter humanoid robotics, which subsystems buy what, and how buyers qualify new suppliers. It gives your team the context behind the ranking in your report.' },
    { tag: 'Private · in validation', title: 'Decision and execution AI agent', body: 'A downloadable agent to help your team work through the plan: skills, templates for recurring tasks, a workflow and installation instructions for your own AI platform. You install and configure it, including any scheduled tasks; compatibility depends on your platform.' },
    { tag: 'Free for everyone', title: 'Ten European cases', body: 'How Schaeffler, maxon, HARTING, RLS, Stabilus, igus, FAULHABER, Infineon, STMicroelectronics and Hexagon moved from their original competence into robotics, with dates, sources and the status of each project.' },
  ],
  privateValue: 'The casebook is public context. The value of the package is the private part: your processes, capacity and constraints turned into a ranked, sourced plan your team can act on.',
  exampleKicker: 'Worked example · fictional workshop M-01',
  exampleH2: 'One part before a factory',
  exampleIntro: 'This is the same fictional case as the downloadable sample report (in Spanish, 8 pages), summarised. The workshop, its capabilities, the part and the figures are teaching assumptions, not a result for any real company.',
  example: [
    ['Fictional company', 'Workshop M-01: a small Spanish company that turns and mills parts for industrial machinery, works in short runs and subcontracts treatments.'],
    ['First opportunity', 'A machined actuator cover with no load-bearing role and no critical bearing seat, if the customer\'s design allows that separation.'],
    ['Alternatives', 'A ground shaft as the second route. A complete gearbox is postponed until design, testing capability and a buyer are proven.'],
    ['Possible buyer', 'Whoever defines the subsystem: an actuator or gearbox maker that sets the drawing, the test and the purchase of the part.'],
    ['Missing qualification', 'A drawing authorised for quotation, a test criterion accepted by a technical lead and a batch estimate; measurement reports and traceability as the buyer requires.'],
    ['Economical first test', 'Make only the authorised trial batch and measure the agreed features, within a spending cap approved in advance (EUR 1,500 in the sample, as a teaching limit, not a budget).'],
    ['Stop criterion', 'Stop if the test needs investment that is not backed or there is no validated buyer interest. Reframe if the deviation can be resolved.'],
  ],
  planH3: 'A 90-day plan for the example',
  plan: [
    ['Days 1 to 30', 'Requirements: find who decides on the subsystem, obtain shareable requirements, check the drawing against the workshop and get the trial budget approved.'],
    ['Days 31 to 60', 'Bounded sample: make only the authorised trial batch, measure the agreed features and record times, incidents and rejects against the spending cap.'],
    ['Days 61 to 90', 'Decision: review the technical result, full cost and buyer response, then move to a pre-series, reframe or stop.'],
  ],
  pathwaysKicker: 'Two ways to take part',
  pathwaysH2: 'One company or several members of an association',
  pathways: [
    { title: 'A single company', body: 'Your company submits its information, we review it before payment and you receive your private package.' },
    { title: 'Through an association', body: 'An industry association can tell its members about the service. Each participating company makes its own request and receives its own independent, private analysis. Members\' information is not shared with the association or with other members. This page does not offer group packages or collective terms.' },
  ],
  processKicker: 'How it works',
  processH2: 'How to request your report',
  process: [
    'Email us what your company makes and which decision you need to take. You can request the report in English or Spanish.',
    'We review whether the information is sufficient and ask for anything missing. Nothing is charged at this stage.',
    'After agreeing on the scope and availability, we will confirm the total including taxes and explain how to pay.',
    DELIVERY_EN,
  ],
  infoKicker: 'Information needed',
  infoH2: 'What we will ask you',
  info: ['Your products or services and your role in the value chain', 'Main processes, and which are in-house or outsourced', 'Materials, technologies and technical capabilities', 'Design, engineering, prototyping and assembly capability', 'Typical volumes, batch sizes and spare capacity', 'Quality, testing, tolerances and certifications', 'Skills, team, R&D and partners', 'Robotics areas that interest you, and any to exclude', 'Investment range, timescale and commercial priorities', 'The decision the report should support'],
  infoNote: 'Ranges or "Unknown" are valid answers. We do not need financial statements or customer names.',
  faqH2: 'Questions',
  faq: [
    ['Is this about buying or installing robots?', 'No. It looks at what your company could sell to the robotics supply chain. For using robots in your own operations, see the robot integration diagnostic in <a href="/reports/">Reports</a>.'],
    ['Do I need a subscription?', 'No. The package is a one-off purchase per company.'],
    ['When will I receive the report?', `${DELIVERY_EN} Payment is requested only after we have reviewed your information.`],
    ['Will you find me customers?', 'No. The report identifies types of buyers and, where public evidence supports it, possible companies to approach. Contacting them and any sale remain your decisions.'],
    ['Why is the casebook free?', 'It is general context from public sources. The package applies the same kind of analysis to your own processes and constraints, privately.'],
    ['Can an association order for its members?', 'Each participating company makes its own request and receives its own private analysis.'],
    ['What do you do with my information?', 'It is used to prepare your report and is visible only to you and the people reviewing your request. See <a href="/privacy/">Privacy</a>.'],
  ],
  finishH2: 'Start with what your factory already does well.',
  finishP: 'Read the sample and the ten cases, then tell us about your processes and constraints.',
  casebookKicker: 'Free cases',
  casebookH2: 'Ten European companies moving into robotics',
  casebookP: 'Discover how manufacturers of motors, plastics, connectors and sensors, among others, are contributing to the development of humanoid robots. Each case takes you through a company’s work and links to the original sources so you can explore it in more detail.',
  casebookTable: ['Company', 'Case'],
  sheetsCta: 'Download the ten case sheets (PDF)',
  related: 'See also <a href="/components/">Components</a>, the free catalogue of robot hardware, and <a href="/reports/#report-component-manufacturing-study">the report in Reports</a>.',
};

const es = {
  lang: 'es',
  title: 'Informe de diversificación industrial: qué podría suministrar tu fábrica a la robótica humanoide · whyhumanoid',
  description: 'Descubre qué piezas, procesos o servicios de tu empresa podrían suministrar a quienes fabrican robots humanoides, qué tendrías que demostrar y cómo probarlo. 1.000 € + impuestos aplicables por empresa, pago único.',
  crumbs: ['Informes', 'Diversificación industrial'],
  other: { label: 'Read in English', lang: 'en' },
  kicker: 'Informes · Diversificación industrial',
  h1: '¿Qué podría suministrar tu fábrica a la robótica humanoide?',
  lede: 'Si tu empresa ya mecaniza piezas, inyecta plásticos o fabrica componentes electrónicos, es posible que tenga parte de lo que necesita para trabajar con un fabricante de robots humanoides.',
  intro: 'Los fabricantes de robots y sus proveedores de componentes necesitan piezas mecanizadas e inyectadas, conjuntos montados, cableado, electrónica, inspección y ensayos. Comparamos lo que tu empresa ya hace con lo que piden esos compradores y ordenamos las vías que merece la pena probar primero.',
  priceKicker: 'Un paquete por empresa',
  priceUnit: '+ impuestos aplicables · pago único · sin suscripción',
  priceList: ['Informe personalizado de unas 20 páginas', 'Informe general de oportunidades por sector', 'Agente de IA para decidir y ejecutar', 'Casos de diez empresas europeas, gratis'],
  priceNote: `Cada empresa participante recibe su propio paquete privado. ${DELIVERY_ES}`,
  notOrderable: 'La solicitud es gratuita. Antes de pedirte el pago, te confirmaremos por correo el alcance, la disponibilidad y el importe con los impuestos aplicables.',
  orderCta: 'Solicitar el informe',
  casebookCta: 'Descargar una muestra del informe (PDF, 8 páginas)',
  jump: [['#deliverables', 'Qué recibes'], ['#example', 'Ejemplo'], ['#pathways', 'Empresa o asociación'], ['#information', 'Información necesaria'], ['#questions', 'Preguntas']],
  deliverablesKicker: 'Cuatro entregables, una decisión',
  deliverablesH2: 'Qué vas a recibir y cómo puedes utilizarlo',
  deliverables: [
    { tag: 'Privado', title: 'Tu informe personalizado', body: 'Unas 20 páginas que ordenan tus vías de entrada en la cadena de suministro de los humanoides: qué pieza, proceso o servicio, para qué tipo de comprador, qué tendrías que cualificar, cuánto costaría una primera prueba con tus datos y cuándo parar. Basado en tus respuestas y en la evidencia que podemos citar.' },
    { tag: 'Privado · en validación', title: 'Informe general de oportunidades por sector', body: 'Una visión neutral de dónde pueden entrar proveedores industriales de distintos sectores en la robótica humanoide, qué compra cada subsistema y cómo cualifican los compradores a un proveedor nuevo. Da a tu equipo el contexto de la clasificación de tu informe.' },
    { tag: 'Privado · en validación', title: 'Agente de IA para decidir y ejecutar', body: 'Un agente descargable que ayuda a tu equipo a llevar a cabo el plan: habilidades, plantillas de tareas recurrentes, un flujo de trabajo e instrucciones de instalación en tu propia plataforma de IA. Lo instalas y configuras tú, también las tareas programadas; la compatibilidad depende de tu plataforma.' },
    { tag: 'Gratis para todos', title: 'Diez casos europeos', body: 'Cómo Schaeffler, maxon, HARTING, RLS, Stabilus, igus, FAULHABER, Infineon, STMicroelectronics y Hexagon pasaron de su competencia original a la robótica, con fechas, fuentes y el estado de cada proyecto.' },
  ],
  privateValue: 'Los casos son contexto público. El valor del paquete está en la parte privada: tus procesos, tu capacidad y tus límites convertidos en un plan ordenado y con fuentes con el que tu equipo puede actuar.',
  exampleKicker: 'Ejemplo · taller ficticio M-01',
  exampleH2: 'Una pieza antes que una fábrica',
  exampleIntro: 'Es el mismo caso ficticio de la muestra descargable de 8 páginas, resumido. El taller, sus capacidades, la pieza y las cifras son supuestos didácticos, no un resultado de ninguna empresa real.',
  example: [
    ['Empresa ficticia', 'Taller M-01: una pyme española que tornea y fresa piezas para maquinaria industrial, trabaja series cortas y subcontrata tratamientos.'],
    ['Primera oportunidad', 'Una tapa mecanizada de actuador sin función portante ni alojamiento crítico de rodamiento, si el diseño del cliente permite esa separación.'],
    ['Alternativas', 'Un eje rectificado como segunda vía. El reductor completo se aplaza hasta acreditar diseño, capacidad de ensayo y comprador.'],
    ['Comprador posible', 'Quien define el subsistema: un fabricante de actuadores o reductores que fija el plano, la prueba y la compra de la pieza.'],
    ['Cualificación que falta', 'Un plano autorizado para cotizar, un criterio de ensayo aceptado por un responsable técnico y una estimación de lote; informes de medición y trazabilidad según exija el comprador.'],
    ['Primera prueba económica', 'Fabricar solo el lote de prueba autorizado y medir las características acordadas, con un tope de gasto aprobado antes (1.500 € en la muestra, como límite didáctico, no como presupuesto).'],
    ['Criterio de parada', 'Parar si la prueba exige una inversión no respaldada o no hay interés validado del comprador. Reformular si la desviación es resoluble.'],
  ],
  planH3: 'Plan de 90 días para el ejemplo',
  plan: [
    ['Días 1 a 30', 'Requisitos: localizar a quien decide sobre el subsistema, conseguir requisitos compartibles, contrastar el plano con el taller y aprobar el presupuesto de la prueba.'],
    ['Días 31 a 60', 'Muestra acotada: fabricar solo el lote de prueba autorizado, medir las características acordadas y registrar tiempos, incidencias y rechazos frente al tope de gasto.'],
    ['Días 61 a 90', 'Decisión: revisar el resultado técnico, el coste completo y la respuesta del comprador, y pasar a preserie, reformular o parar.'],
  ],
  pathwaysKicker: 'Dos formas de participar',
  pathwaysH2: 'Una empresa o varias empresas de una asociación',
  pathways: [
    { title: 'Una empresa', body: 'Tu empresa envía su información, la revisamos antes del pago y recibes tu paquete privado.' },
    { title: 'A través de una asociación', body: 'Una asociación sectorial puede dar a conocer el servicio a sus socios. Cada empresa participante hace su propia solicitud y recibe su propio análisis, independiente y privado. La información de cada socio no se comparte con la asociación ni con otros socios. Esta página no ofrece paquetes de grupo ni condiciones colectivas.' },
  ],
  processKicker: 'Cómo funciona',
  processH2: 'Cómo solicitar tu informe',
  process: [
    'Accede al formulario privado con tu correo y cuéntanos qué fabrica tu empresa y qué decisión necesitas tomar. Puedes pedir el informe en español o en inglés.',
    'Revisamos si la información es suficiente y te pedimos lo que falte. En esta fase no se cobra nada.',
    'Cuando hayamos acordado el alcance y la disponibilidad, te confirmaremos el importe con impuestos y la forma de pago.',
    DELIVERY_ES,
  ],
  infoKicker: 'Información necesaria',
  infoH2: 'Qué te preguntaremos',
  info: ['Tus productos o servicios y tu papel en la cadena de valor', 'Procesos principales, y cuáles son propios o subcontratados', 'Materiales, tecnologías y capacidades técnicas', 'Capacidad de diseño, ingeniería, prototipos y montaje', 'Volúmenes típicos, tamaños de lote y capacidad libre', 'Calidad, ensayos, tolerancias y certificaciones', 'Personas, equipo, I+D y socios', 'Áreas de la robótica que te interesan y las que quieres excluir', 'Rango de inversión, plazos y prioridades comerciales', 'La decisión que debe apoyar el informe'],
  infoNote: 'Los rangos o «No lo sé» son respuestas válidas. No necesitamos cuentas anuales ni nombres de clientes.',
  faqH2: 'Preguntas',
  faq: [
    ['¿Se trata de comprar o instalar robots?', 'No. Analiza lo que tu empresa podría vender a la cadena de suministro de la robótica. Para usar robots en tus propias operaciones, consulta el diagnóstico de integración de robots en <a href="/reports/" hreflang="en">Informes</a> (en inglés).'],
    ['¿Necesito una suscripción?', 'No. El paquete es una compra única por empresa.'],
    ['¿Cuándo recibo el informe?', `${DELIVERY_ES} El pago solo se pide después de revisar tu información.`],
    ['¿Me vais a conseguir clientes?', 'No. El informe identifica tipos de compradores y, cuando la evidencia pública lo respalda, empresas a las que podrías dirigirte. El contacto y cualquier venta son decisiones tuyas.'],
    ['¿Por qué los casos son gratis?', 'Son contexto general a partir de fuentes públicas. El paquete aplica ese tipo de análisis a tus propios procesos y límites, de forma privada.'],
    ['¿Puede una asociación pedirlo para sus socios?', 'Cada empresa participante hace su propia solicitud y recibe su propio análisis privado.'],
    ['¿Qué hacéis con mi información?', 'Se usa para preparar tu informe y solo la ves tú y las personas que revisan tu solicitud. Consulta la <a href="/privacy/">política de privacidad</a> (en inglés).'],
  ],
  finishH2: 'Empieza por lo que tu fábrica ya hace bien.',
  finishP: 'Lee la muestra y los diez casos, y después cuéntanos tus procesos y tus límites.',
  casebookKicker: 'Casos gratuitos',
  casebookH2: 'Diez empresas europeas que apuestan por la robótica',
  casebookP: 'Descubre qué están aportando los fabricantes de motores, plásticos, conectores y sensores, entre otros, al desarrollo de los robots humanoides. A través de estas fichas podrás conocer el caso y ampliar información con las fuentes originales.',
  casebookTable: ['Empresa', 'Caso'],
  sheetsCta: 'Descargar las diez fichas (PDF)',
  related: 'Consulta también <a href="/components/">Components</a>, el catálogo gratuito de hardware para robots, y <a href="/reports/#report-component-manufacturing-study" hreflang="en">la ficha del informe en la página de informes</a> (en inglés).',
};

export const COPY = Object.freeze({ en, es });
