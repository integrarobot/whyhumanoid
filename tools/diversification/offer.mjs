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
  en: 'We deliver the report within 7 days of receiving your completed questionnaire.',
  es: 'Entregamos el informe en un máximo de 7 días desde que recibimos el cuestionario cumplimentado.',
});
export const isOrderable = () => Object.values(GATES).every(Boolean);
// The public sample of the personalised report (Codex, 16 Dec 2026): 20 pages plus a competitor map appendix in Spanish.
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
export const ORDER_URL = REQUEST_PATH_ES;
export const ORDER_URLS = Object.freeze({ en: ORDER_URL, es: ORDER_URL });
export const orderUrl = (lang) => (lang === 'es' && GATES.spanishForm ? REQUEST_PATH_ES : ORDER_URLS[lang]);
// Javier, 17 Dec 2026: EUR 1,000 is the price before taxes. Applicable taxes are added on top; no universal rate is
// stated, because it depends on the buyer and is set when tax configuration is reviewed.
export const PRICE = Object.freeze({ currency: 'eur', unitAmount: 100000, display: { en: 'EUR 1,000', es: '1.000 €' }, tax: { en: 'excluding applicable taxes', es: 'IVA no incluido' }, full: { en: 'EUR 1,000 excluding applicable taxes', es: '1.000 € IVA no incluido' } });

const DELIVERY_EN = DELIVERY.en;
const DELIVERY_ES = DELIVERY.es;

const en = {
  lang: 'en',
  title: 'Industrial diversification report: what your factory could supply to humanoid robotics · whyhumanoid',
  description: "Find out what your factory could supply to humanoid robotics. Includes a competitor map by component. EUR 1,000 per company excluding taxes.",
  crumbs: ['Reports', 'Industrial diversification'],
  other: { label: 'Leer en español', lang: 'es' },
  kicker: "Industrial diversification report",
  h1: 'What could your factory supply to humanoid robotics?',
  lede: "Which parts could you make with the equipment you already have? Who would you compete with for your first order?",
  intro: "We match your manufacturing capabilities to specific robot parts. For each part we recommend, we research who already makes it, where they operate and which customers they supply.",
  competitors: {
    "title": "Competitor map by component",
    "link": "See a sample map",
    "heading": "Who already makes these parts, where and for whom?",
    "body": "You get a table you can filter by component, country, manufacturer, production capability and documented customer. We compare published processes, materials and batch sizes with your own to identify where you could compete.",
    "example": "Who might compete with the workshop and who might buy its covers?",
    "caption": "Mecanizados Valdeoliva, a fictional workshop in Toledo, Spain, is considering making aluminium covers for a robot elbow actuator. These three companies are real. Select a name to see the source we reviewed on 18 December 2026.",
    "rows": [
      [
        "M-Lathe",
        "https://www.m-lathe.com/robot-joint-actuator-components-m-lathe",
        "Factory in China",
        "Potential competitor",
        "Offers front and rear actuator covers made to customer drawings. Valdeoliva would need to compare lead times and costs for a small batch."
      ],
      [
        "Java Machining",
        "https://javamachining.com/industries/robotics/",
        "Workshop in Hayward, United States",
        "Manufacturing benchmark",
        "Machines housings on five axes and checks dimensions on the machine. Valdeoliva should ask the buyer which inspections the covers would need."
      ],
      [
        "Schaeffler",
        "https://www.schaeffler.com/en/media/press-releases/press-releases-detail.jsp?id=88184987",
        "Headquarters in Germany",
        "Potential buyer",
        "Announced an agreement to supply actuators to Hexagon Robotics. The workshop would need to find out whether Schaeffler buys covers from outside suppliers."
      ]
    ],
    "limit": "The map lists the manufacturers we identify for each part, with sources and research dates. We flag undisclosed customers and distinguish published supply agreements from potential sales opportunities.",
    "pdf": "Open the map in the Spanish PDF appendix"
  },
  priceKicker: 'One package per company',
  priceUnit: 'excluding applicable taxes · one-off payment · no subscription',
  priceList: ['Competitor map by component','Personalised report', 'General sector opportunity report', 'Decision and execution AI agent', 'Ten European company profiles'],
  priceNote: `Each participating company receives its own private package. ${DELIVERY_EN}`,
  orderCta: 'Request the report',
  casebookCta: "Download sample (Spanish PDF, 20 pages plus appendix)",
  jump: [['#competitors', 'Competitors'], ['#deliverables', 'What you receive'], ['#example', 'Worked example'], ['#pathways', 'Company or association'], ['#information', 'Information needed'], ['#questions', 'Questions']],
  deliverablesKicker: "Your report and supporting materials",
  deliverablesH2: 'What you receive and how to use it',
  deliverables: [
    { tag: 'Private', title: 'Your personalised report', body: 'We rank your routes into the humanoid supply chain: which part, process or service, for which type of buyer, what you would need to qualify, what a first test would cost in your terms and when to stop. Based on your answers and the evidence we can cite.' },
    { tag: 'Private · in validation', title: 'General sector opportunity report', body: 'A neutral overview of where industrial suppliers across sectors can enter humanoid robotics, which subsystems buy what, and how buyers qualify new suppliers. It gives your team the context behind the ranking in your report.' },
    { tag: 'Private · in validation', title: 'Decision and execution AI agent', body: 'A downloadable agent to help your team work through the plan: skills, templates for recurring tasks, a workflow and installation instructions for your own AI platform. You install and configure it, including any scheduled tasks; compatibility depends on your platform.' },
    { tag: 'Company profiles', title: 'Ten European cases', body: 'How Schaeffler, maxon, HARTING, RLS, Stabilus, igus, FAULHABER, Infineon, STMicroelectronics and Hexagon moved from their original competence into robotics, with dates, sources and the status of each project.' },
  ],
  privateValue: 'The casebook is public context. The value of the package is the private part: your processes, capacity and constraints turned into a ranked, sourced plan your team can act on.',
  exampleKicker: 'Worked example · Mecanizados Valdeoliva',
  exampleH2: 'A packaging machinery supplier explores robot joints',
  exampleIntro: 'This is the same fictional case as the downloadable sample report (in Spanish, 20 pages plus the competitor map), summarised. The workshop, its capabilities, the part and the figures are teaching assumptions, not a result for any real company.',
  example: [
    ['The factory','Mecanizados Valdeoliva makes covers and shafts for packaging equipment. When a major customer cuts orders, the owners look for a way to use spare machine time.'],
    ['The part','The cover of a robot elbow actuator looks similar to a part the workshop already makes. A drawing would help establish whether the same tools and checks would work.'],
    ['The buyer','If the robot company buys the joint as an assembly, the actuator supplier may be the one who orders covers.'],
    ['The trial','In this fictional example ten samples cost EUR 1,300 to make and ship. If the buyer pays EUR 750, the workshop needs to decide whether to cover the remaining EUR 550.']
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
    { title: 'A single company', body: 'We email your plant questionnaire first and issue the invoice when we receive your answers.' },
    { title: 'Through an association', body: 'You can share the sample report and competitor map about Mecanizados Valdeoliva with your members. Each company receives its own confidential assessment and a separate sector opportunities report.' },
  ],
  processKicker: 'How it works',
  processH2: 'How to request your report',
  process: [
    'Send your contact and billing details using the Spanish request form.',
    'We email you a questionnaire about your business and manufacturing capabilities. Complete it with your team and return it by email.',
    'Once we receive your answers we start preparing your report and send the invoice for payment by bank transfer.',
    DELIVERY_EN,
  ],
  infoKicker: 'Information needed',
  infoH2: 'What we will ask you',
  info: ['Products and industries served','Materials and machines','Outsourced processes','Order sizes and spare capacity','Measurements and tests','Design, prototyping and assembly experience','In-house R&D staff and external research partners','Available investment for trials and equipment, and timing','Report language, Spanish or English'],
  infoNote: 'Ranges or "Unknown" are valid answers. We do not need financial statements or customer names.',
  faqH2: 'Questions',
  faq: [
    ['Is this about buying or installing robots?', 'No. It looks at what your company could sell to the robotics supply chain. For using robots in your own operations, see the robot integration diagnostic in <a href="/reports/">Reports</a>.'],
    ['When will I receive the report?', `${DELIVERY_EN}`],
    ['Will you find me customers?', 'No. The report identifies types of buyers and, where public evidence supports it, possible companies to approach. Contacting them and any sale remain your decisions.'],
    ['What do you do with my information?', 'It is used to prepare your report and is visible only to you and the people reviewing your request. See <a href="/privacy/">Privacy</a>.'],
  ],
  finishH2: 'Start with what your factory already does well.',
  casebookKicker: 'European cases',
  casebookH2: 'Ten European companies moving into robotics',
  casebookP: 'Discover how manufacturers of motors, plastics, connectors and sensors, among others, are contributing to the development of humanoid robots. Each case takes you through a company’s work and links to the original sources so you can explore it in more detail.',
  casebookTable: ['Company', 'Case'],
  sheetsCta: 'Download the ten case sheets (PDF)',
  related: 'See also <a href="/components/">Components</a>, the catalogue of robot hardware, and <a href="/reports/#report-component-manufacturing-study">the report in Reports</a>.',
};

const es = {
  lang: 'es',
  title: 'Informe de diversificación industrial: qué podría suministrar tu fábrica a la robótica humanoide · whyhumanoid',
  description: "Qué piezas podría fabricar tu empresa para robots humanoides y a quién venderlas. Incluye mapa de competidores por componente. 1.000 € más IVA.",
  crumbs: ['Informes', 'Diversificación industrial'],
  other: { label: 'Read in English', lang: 'en' },
  kicker: "Robótica humanoide para empresas industriales",
  h1: 'Informe de diversificación industrial',
  lede: "¿Qué piezas de un robot humanoide podríais fabricar con las máquinas que ya tenéis? ¿Con quién tendríais que competir para conseguir el primer pedido?",
  intro: "Seleccionamos las piezas que mejor encajan en vuestra fábrica e investigamos quién las fabrica ya, en qué países y para quién.",
  competitors: {
    "title": "Mapa de competidores por componente",
    "link": "Ver un ejemplo del mapa",
    "heading": "Quién fabrica ya estas piezas, en qué países y para quién",
    "body": "Recibirás una tabla que podrás filtrar por componente, país, fabricante, capacidad industrial y cliente documentado. Comparamos los procesos, materiales y tamaños de lote que publica cada empresa con los de vuestra fábrica para valorar dónde podríais competir.",
    "example": "¿Quién podría competir con el taller y quién podría comprarle las tapas?",
    "caption": "Mecanizados Valdeoliva, un taller ficticio de Toledo, estudia fabricar tapas de aluminio para el mecanismo que mueve el codo de un robot. Las tres empresas del ejemplo son reales. Pulsa en sus nombres para ver las fuentes consultadas el 18 de diciembre de 2026.",
    "rows": [
      [
        "M-Lathe",
        "https://www.m-lathe.com/robot-joint-actuator-components-m-lathe",
        "Fábrica en China",
        "Competidor potencial",
        "Ofrece tapas delanteras y traseras de actuadores según plano. Valdeoliva tendría que comparar el plazo y el coste de fabricar un lote pequeño."
      ],
      [
        "Java Machining",
        "https://javamachining.com/industries/robotics/",
        "Taller en Hayward, Estados Unidos",
        "Referencia técnica",
        "Mecaniza carcasas en cinco ejes y comprueba las medidas en la propia máquina. Conviene averiguar qué controles exigiría el cliente para las tapas."
      ],
      [
        "Schaeffler",
        "https://www.schaeffler.com/en/media/press-releases/press-releases-detail.jsp?id=88184987",
        "Sede en Alemania",
        "Posible comprador",
        "Ha anunciado un acuerdo para suministrar actuadores a Hexagon Robotics. El taller tendría que averiguar si Schaeffler encarga las tapas a terceros."
      ]
    ],
    "limit": "El mapa recoge los fabricantes que identificamos para cada pieza, las fuentes y la fecha de consulta. Cuando un fabricante no revela a quién suministra, lo indicamos. Distinguimos los acuerdos publicados de las posibles oportunidades de venta.",
    "pdf": "Abrir el mapa en el anexo del PDF"
  },
  priceKicker: 'Precio por empresa',
  priceUnit: 'IVA no incluido · pago por transferencia',
  priceList: ['Mapa de competidores por componente','Informe personalizado', 'Informe general de oportunidades por sector', 'Agente de IA para decidir y ejecutar', 'Casos de diez empresas europeas'],
  priceNote: 'Te enviaremos un cuestionario por correo. Cuando nos lo devuelvas cumplimentado, empezaremos a preparar el informe y te lo entregaremos en un plazo máximo de 7 días.',
  orderCta: 'Solicitar el informe',
  casebookCta: "Descargar ejemplo (PDF, 20 páginas y anexo)",
  jump: [['#competitors', 'Competidores'], ['#deliverables','Contenido'],['#example','Ejemplo'],['#process','Cómo trabajamos'],['#information','Cuestionario'],['#casebook','Casos europeos']],
  deliverablesKicker: "Contenido del informe y materiales de apoyo",
  deliverablesH2: 'La información que vais a poder utilizar en vuestra empresa',
  deliverables: [
    {tag:'Para tu empresa',title:'El informe de tu fábrica',body:'Si podéis fabricar varias piezas, os explicamos con cuál empezaríamos y por qué. También detallamos qué tendría que comprobar vuestro equipo antes de dar un precio y qué información convendría pedir al posible cliente.'},
    {tag:'En validación',title:'Las oportunidades de vuestro sector',body:'Para entender dónde encaja vuestra empresa, os enseñamos cómo se reparte el trabajo entre quien desarrolla el robot y las empresas que fabrican los motores, los sensores o las articulaciones que necesita.'},
    {tag:'En validación',title:'Un agente de inteligencia artificial',body:'Cuando recibáis una oferta de un proveedor o cambie el número de piezas que os pide un cliente, podréis utilizar el agente para revisar los cálculos del informe. Incluimos las instrucciones para instalarlo en vuestra plataforma de IA y comprobar qué funciones admite.'},
    {tag:'Diez fichas con fuentes',title:'La experiencia de otras empresas industriales',body:'Hemos seleccionado diez empresas europeas para que puedas ver a qué se dedicaban y cómo han aprovechado su experiencia para desarrollar productos que se utilizan en robótica. Puedes descargar cada caso por separado.'}
  ],
  privateValue: 'Dos talleres pueden tener las mismas máquinas y llegar a conclusiones distintas. Si uno tiene que encargar fuera la comprobación de cada pieza, ese coste y el tiempo que tarda en recibirla pueden cambiar por completo el interés del pedido.',
  exampleKicker: 'Informe de ejemplo · empresa ficticia',
  exampleH2: 'De fabricar piezas para máquinas de envasado a estudiar cómo se mueve el brazo de un robot',
  exampleIntro: 'Para que puedas hacerte una idea del trabajo que haríamos con tu empresa, te contamos el caso de Mecanizados Valdeoliva, un taller ficticio de Toledo que hemos creado para este informe.',
  example: [
    ['La empresa','Mecanizados Valdeoliva fabrica tapas y ejes para máquinas de envasado. Su principal cliente ha reducido los pedidos y la dirección quiere aprovechar las horas que ahora quedan libres.'],
    ['La pieza que estudiaríamos','Para doblar el codo de un robot se utiliza un mecanismo llamado actuador. La tapa que protege ese mecanismo se parece a las que ya fabrica el taller, por lo que merece la pena comparar los planos.'],
    ['El posible cliente','Si el fabricante del robot compra la articulación completa, será la empresa que fabrica esa articulación la que pueda pedirle al taller un precio por las tapas.'],
    ['La primera prueba','En el ejemplo, fabricar y enviar diez muestras cuesta 1.300 €. Si el cliente paga 750 €, al taller le quedan 550 € por recuperar. Con esos datos ya puede decidir qué parte de la prueba le interesa financiar.']
  ],
  planH3: 'El trabajo que proponemos para los tres primeros meses',
  plan: [
    ['Primer mes','El equipo comercial localizaría a quien compra las tapas y le enseñaría una pieza parecida que ya fabrica el taller.'],
    ['Segundo mes','Si el cliente facilita un plano y explica cómo va a comprobar las piezas, el taller podría preparar un presupuesto y acordar quién paga las muestras antes de fabricarlas.'],
    ['Tercer mes','Con los tiempos reales de fabricación y el resultado del montaje, la dirección podría calcular a qué precio le interesaría repetir el pedido.']
  ],
  pathwaysKicker: 'Destinatarios',
  pathwaysH2: 'Un análisis de cada fábrica',
  pathways: [
    {title:'Empresas industriales',body:'Nos interesa conocer el trabajo que hacéis en la planta que queréis dedicar a esta nueva actividad. Si tenéis varias fábricas, indicadnos en el cuestionario cuál de ellas queréis que estudiemos.'},
    {title:'Asociaciones empresariales',body:'Si formas parte de una asociación, puedes compartir con tus asociados el informe de ejemplo de Mecanizados Valdeoliva. En las 20 páginas y el mapa de competidores del anexo verán cómo estudiamos las posibilidades de una fábrica concreta. Cada empresa que solicite el servicio recibirá su propio análisis confidencial y, por separado, el informe general de oportunidades de su sector.'}
  ],
  processKicker: 'De la solicitud a la entrega',
  processH2: 'Cómo vamos a preparar tu informe',
  process: [
    'Rellena el formulario con tus datos de contacto y los de facturación de la empresa.',
    'Te enviaremos por correo un cuestionario para conocer la actividad de tu empresa y sus capacidades de fabricación. Puedes completarlo con las personas que conocen los procesos de fabricación y devolvérnoslo por correo.',
    'En cuanto recibamos la información, empezaremos a trabajar en el informe y te enviaremos la factura.',
    'En un plazo máximo de 7 días desde que recibamos el cuestionario cumplimentado, recibirás el informe con las recomendaciones de diversificación industrial para tu empresa.'
  ],
  infoKicker: 'El cuestionario que recibirás por correo',
  infoH2: 'La información que nos ayudará a conocer vuestra fábrica',
  info: ['Las piezas que fabricáis y los sectores para los que trabajáis','Los materiales y las máquinas que utilizáis','Los trabajos que encargáis a otras empresas','El tamaño habitual de los pedidos y las horas que tenéis disponibles','Las medidas y los ensayos que podéis comprobar en la fábrica','La experiencia de vuestro equipo en diseño, prototipos y montaje','Si contáis con un equipo propio de I+D, cuántas personas lo forman y en qué proyectos trabajáis con centros tecnológicos u otras empresas','Qué capacidad de inversión tenéis para desarrollar un prototipo, realizar ensayos o adquirir maquinaria y en qué plazo podríais hacerlo','El idioma en el que preferís recibir el informe, español o inglés'],
  infoNote: 'Si no disponéis de una cifra exacta, podéis indicar una cantidad aproximada. Para hacer el estudio tampoco necesitamos conocer los nombres de vuestros clientes.',
  faqH2: 'Alcance y condiciones del servicio',
  faq: [
    ['Fabricar componentes para robots','El informe estudia lo que podríais vender a los fabricantes. Si lo que queréis es utilizar un robot en vuestra propia fábrica, podéis consultar el diagnóstico de integración en <a href="/reports/" hreflang="en">Informes</a> (en inglés).'],
    ['Posibles clientes','Cuando encontramos una empresa que utiliza una pieza similar, explicamos por qué nos parece interesante contactar con ella. La empresa tendrá que confirmar si compra esa pieza a terceros y si está buscando proveedores.'],
    ['Precio y plazo de entrega','El informe cuesta 1.000 € por empresa, IVA no incluido. Cuando recibamos el cuestionario cumplimentado, te enviaremos la factura para que puedas pagarla por transferencia. A partir de ese momento tendrás el informe en un máximo de 7 días.'],
    ['Uso de los datos','Utilizamos la información de la empresa para gestionar el pedido y elaborar el informe. Puedes consultar la <a href="/privacy/" hreflang="en">política de privacidad</a> (en inglés).']
  ],
  finishH2: 'Solicita el informe de diversificación industrial',
  casebookKicker: 'Casos europeos',
  casebookH2: 'Diez empresas europeas que apuestan por la robótica',
  casebookP: 'Si vuestra empresa fabrica motores, conectores o sensores, seguramente os interesará conocer cómo han llegado otras empresas de vuestro sector a trabajar en robótica. En cada ficha encontrarás los enlaces a la información que ha publicado la propia empresa.',
  casebookTable: ['Empresa', 'Caso'],
  sheetsCta: 'Descargar las diez fichas (PDF)',
  related: 'Consulta también <a href="/components/">Components</a>, el catálogo de hardware para robots, y <a href="/reports/#report-component-manufacturing-study" hreflang="en">la ficha del informe en la página de informes</a> (en inglés).',
};

export const COPY = Object.freeze({ en, es });
