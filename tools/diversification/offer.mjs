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
export const ORDER_URL = '#request';
export const PRICE = Object.freeze({ currency: 'eur', unitAmount: 100000, display: { en: 'EUR 1,000', es: '1.000 €' } });

const DELIVERY_EN = DELIVERY.en;
const DELIVERY_ES = DELIVERY.es;

const en = {
  lang: 'en',
  title: 'Industrial diversification report: what your factory could supply to humanoid robotics · whyhumanoid',
  description: 'Find out which of your parts, processes or services could supply companies that build humanoid robots, what you would need to prove, and how to test it. EUR 1,000 per company before tax, paid once.',
  crumbs: ['Reports', 'Industrial diversification'],
  other: { label: 'Leer en español', lang: 'es' },
  kicker: 'Reports · Industrial diversification',
  h1: 'What could your factory supply to humanoid robotics?',
  lede: 'This is not about buying robots. It is about finding which of your parts, processes or services could be sold to the companies that build them, and what you would have to prove before investing.',
  intro: 'Robot makers and their component suppliers need machined and moulded parts, assemblies, cabling, electronics, inspection and testing. We compare what your company already does with what those buyers ask for, and rank the routes that are worth testing first.',
  priceKicker: 'One package per company',
  priceUnit: '+ applicable taxes · one payment per company',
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
  exampleKicker: 'Worked example · fictional company',
  exampleH2: 'From an existing process to a first test',
  exampleIntro: 'This fictional example looks at housings and flanges. Download the sample report to see how the same method applies to a different part, an aluminium cover.',
  example: [
    ['Existing process', 'A 60-person machining company turns and mills aluminium and steel parts for automotive, with in-house dimensional inspection.'],
    ['Possible part', 'Machined aluminium housings and output flanges for robot joint actuators, where bearing seats and concentricity matter.'],
    ['Possible buyer', 'An actuator module maker or a humanoid developer that buys joint parts from subcontractors, identified from public evidence of its supply needs.'],
    ['Missing qualification', 'No robotics reference yet; inspection reports to the buyer\'s drawing; traceability by batch; a first article inspection accepted by the buyer.'],
    ['Economical first test', 'Machine a small batch of sample housings to a drawing supplied by a buyer, measure them and send the report, within a budget the company sets in advance.'],
    ['Stop criterion', 'Stop if no buyer shares a drawing or a request for quotation within the agreed period, or if the samples fail critical dimensions after two iterations, or if the target price is below your cost.'],
  ],
  planH3: 'A 90-day plan for the example',
  plan: [
    ['Days 1 to 30', 'Choose one part family, list ten potential buyers from public evidence and prepare a one-page capability sheet with real tolerances and equipment.'],
    ['Days 31 to 60', 'Contact the buyers, ask for one drawing or request for quotation and agree what a sample must demonstrate.'],
    ['Days 61 to 90', 'Make and inspect the sample batch, send the report and decide: continue, change the part family or stop.'],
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
  description: 'Descubre qué piezas, procesos o servicios de tu empresa podrían suministrar a quienes fabrican robots humanoides, qué tendrías que demostrar y cómo probarlo. 1.000 € por empresa antes de impuestos, en un solo pago.',
  crumbs: ['Reports', 'Diversificación industrial'],
  other: { label: 'Read in English', lang: 'en' },
  kicker: 'Informes · Diversificación industrial',
  h1: '¿Qué podría suministrar tu fábrica a la robótica humanoide?',
  lede: 'Si tu empresa ya mecaniza piezas, inyecta plásticos o fabrica componentes electrónicos, es posible que tenga parte de lo que necesita para trabajar con un fabricante de robots humanoides.',
  intro: 'Los fabricantes de robots y sus proveedores de componentes necesitan piezas mecanizadas e inyectadas, conjuntos montados, cableado, electrónica, inspección y ensayos. Comparamos lo que tu empresa ya hace con lo que piden esos compradores y ordenamos las vías que merece la pena probar primero.',
  priceKicker: 'Un paquete por empresa',
  priceUnit: '+ impuestos aplicables · pago único por empresa',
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
  exampleKicker: 'Ejemplo · empresa ficticia',
  exampleH2: 'De un proceso que ya tienes a una primera prueba',
  exampleIntro: 'En este ejemplo ficticio analizamos las carcasas y las bridas de un actuador. Si descargas el informe de muestra, podrás ver cómo se aplica el mismo método a otra pieza, una tapa de aluminio.',
  example: [
    ['Proceso actual', 'Una empresa de mecanizado de 60 personas tornea y fresa piezas de aluminio y acero para automoción, con control dimensional propio.'],
    ['Pieza posible', 'Carcasas y bridas de salida de aluminio mecanizado para actuadores de articulación, donde importan los asientos de rodamiento y la concentricidad.'],
    ['Comprador posible', 'Un fabricante de módulos de actuador o un desarrollador de humanoides que compra piezas de articulación a subcontratistas, identificado por evidencia pública de sus necesidades de suministro.'],
    ['Cualificación que falta', 'Ninguna referencia en robótica todavía; informes de medición según el plano del comprador; trazabilidad por lote; una inspección de primera pieza aceptada por el comprador.'],
    ['Primera prueba económica', 'Mecanizar una serie corta de carcasas de muestra según un plano facilitado por un comprador, medirlas y enviar el informe, con un presupuesto que la empresa fija de antemano.'],
    ['Criterio de parada', 'Parar si ningún comprador comparte un plano o una petición de oferta en el plazo acordado, si las muestras no cumplen cotas críticas tras dos iteraciones o si el precio objetivo está por debajo de tu coste.'],
  ],
  planH3: 'Plan de 90 días para el ejemplo',
  plan: [
    ['Días 1 a 30', 'Elegir una familia de piezas, listar diez compradores posibles a partir de evidencia pública y preparar una ficha de capacidades de una página con tolerancias y equipos reales.'],
    ['Días 31 a 60', 'Contactar con los compradores, pedir un plano o una petición de oferta y acordar qué debe demostrar una muestra.'],
    ['Días 61 a 90', 'Fabricar e inspeccionar la serie de muestra, enviar el informe y decidir: seguir, cambiar de familia de piezas o parar.'],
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
    'Cuéntanos por correo qué fabrica tu empresa y qué decisión necesitas tomar. Puedes pedir el informe en español o en inglés.',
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
    ['¿Se trata de comprar o instalar robots?', 'No. Analiza lo que tu empresa podría vender a la cadena de suministro de la robótica. Para usar robots en tus propias operaciones, consulta el diagnóstico de integración de robots en <a href="/reports/">Reports</a>.'],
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
  related: 'Consulta también <a href="/components/">Components</a>, el catálogo gratuito de hardware para robots, y <a href="/reports/#report-component-manufacturing-study">el informe en Reports</a> (en inglés).',
};

export const COPY = Object.freeze({ en, es });
