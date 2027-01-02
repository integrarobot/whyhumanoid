import { REPORT_PRICE, REPORTS_LIVE_OPEN } from '../../server/src/orders/services.js';
export const paths = { en: '/robot-deployment-report/', es: '/es/despliegue-de-robots/' };
export const order = REPORTS_LIVE_OPEN ? '#enquiry' : '/reports/';
export const spanishOrder = REPORTS_LIVE_OPEN ? 'https://estudios.integrarobot.com/despliegue-de-robots/#solicitar' : '/reports/';
export const campaignLinks = () => `<p class="report-campaign"><a href="${paths.en}">Robot deployment report and ten case studies →</a> · <a href="${paths.es}" lang="es" hreflang="es">Informe de despliegue de robots en español</a></p>`;

export function copy(lang) {
  const es = lang === 'es';
  const l = (a,b) => es ? a : b;
  const h1 = l('Informe de despliegue de robots', 'Robot deployment report');
  return {
    h1, title: h1+' · whyhumanoid',
    description: l('Compara robots, integradores y costes para un trabajo de tu empresa. Descarga una muestra de 20 páginas y diez casos de uso en empresas.', 'Compare robots, integration partners and costs for a task at your site. Download a 20-page sample and ten company case studies.'),
    crumbs: [l('Informes','Reports'),h1],
    other: es ? {lang:'en',label:'Read in English'} : {lang:'es',label:'Leer en español'},
    kicker: l('¿Qué robot tendría sentido probar en tu empresa y con quién podrías hacerlo?', 'Which robot should you try at your site, and who could help you deploy it?'),
    lede: l('Cuando se acumulan las cajas al final de la línea, alguien tiene que dejar su puesto para apilarlas. Puede que ya hayas visto un robot capaz de hacerlo. Lo que te interesa saber es si llegará a tiempo cuando se junten dos pedidos y cambie el formato de la caja.', 'When boxes back up at the end of the line, someone has to leave their station to stack them. You may have seen a robot do the job. Will it still keep up when two orders arrive together and the box size changes?'),
    intro: l('Estudiamos cómo trabajáis, comparamos los robots que podrían resolver el problema y buscamos integradores que puedan ayudaros en vuestro país. Te explicamos qué pedirles, cuánto tendría sentido invertir y cómo organizar una prueba antes de comprar.', 'We study how your team works, compare robots for the task and identify potential integration partners in your country. You get a brief for suppliers, an investment limit based on your figures and a plan to test the options before buying.'),
    priceKicker:l('Precio del diagnóstico','Integration diagnostic'),
    amount:es ? '1.000 € + IVA' : REPORT_PRICE.display + ' plus VAT',
    priceUnit:l('Por empresa · Pago único por transferencia bancaria','Per company · One-off payment by bank transfer'),
    priceList:l(['Informe personalizado en PDF','Robots e integradores para tu caso','Costes y plan de pruebas','Deployment Planner con tu proyecto'],['A private PDF report','Robot and integrator shortlist','Cost comparison and pilot plan','Deployment Planner with your project']),
    priceNote:l('Te enviamos el cuestionario por correo. Recibirás el informe en un máximo de 7 días desde que recibamos el cuestionario cumplimentado. No necesitas suscripción.', 'We email you a questionnaire. We deliver your report within 7 days of receiving your completed questionnaire. No subscription required.'),
    orderCta:REPORTS_LIVE_OPEN ? l('Solicitar el informe','Request the report') : l('Ver informes','View reports'),
    orderNote:l('La consulta inicial no tiene coste ni pone en marcha el plazo de entrega. Si tu empresa tiene alguna particularidad fiscal, la revisamos por correo.', 'The initial enquiry carries no charge and does not start the delivery period. We clarify any special tax arrangements by email.'),
    casebookCta:l('Descargar el informe de ejemplo (PDF, 20 páginas)','Download the sample report (PDF, 20 pages)'),
    jump:['deliverables','example','pathways','process','information','casebook','questions'].map((h,i)=>['#'+h,l(['Qué recibes','Ejemplo','A quién acudir','Solicitud','Qué preparar','Diez casos','Preguntas'],['What you get','Example','Who can help','Process','What to prepare','Ten cases','Questions'])[i]]),
    deliverablesKicker:l('El informe y tu proyecto editable','A report and a working project'),
    deliverablesH2:l('Qué recibes y cómo utilizarlo','What you get and how to use it'),
    deliverables:l([
      ['Operaciones','El trabajo por el que empezar','De uno a tres trabajos candidatos, ordenados por su impacto y por lo que costaría probarlos. Si un cambio en el puesto resuelve el problema, sabrás qué comprobar antes de pedir un robot.'],
      ['Ingeniería','Qué robot probar y por qué','Comparamos modelos, herramientas y alternativas al humanoide con el peso, el espacio y el ritmo de tu operación. Cada descarte lleva un motivo y cada duda, una prueba.'],
      ['Compras','A quién pedir presupuesto','Identificamos fabricantes, vías de compra e integradores para el país de la instalación. Te indicamos qué incluir en cada oferta y qué queda por confirmar sobre cobertura, repuestos y asistencia.'],
      ['Dirección y equipo','Un plan que puedes actualizar','El PDF recoge la recomendación y sus supuestos. En tu Deployment Planner quedan los trabajos, requisitos y pruebas para incorporar presupuestos, registrar resultados y revisar la decisión.']
    ],[
      ['Operations','Which task comes first','We rank one to three candidate tasks by impact and the effort needed to test them. If a workstation change could solve the problem, you will know what to check before requesting a robot.'],
      ['Engineering','Which robot to test and why','We compare models, tooling and alternatives to humanoids against the loads, space and pace of your operation. Each rejection has a reason and each uncertainty has a test.'],
      ['Procurement','Who to ask for a quote','We identify manufacturers, buying routes and potential integrators for the country where you operate. You get a common specification and a list of coverage, spares and support questions to confirm.'],
      ['Management and staff','A plan you can update','The PDF records the recommendation and its assumptions. Your Deployment Planner contains tasks, requirements and tests so you can add quotations, record results and revisit the decision.']
    ]).map(([tag,title,body])=>({tag,title,body})),
    privateValue:l('Puedes pedir una versión para dirección, para el equipo técnico o para ambos. La decisión puede ser iniciar una prueba, cambiar el proceso o aplazar la inversión.', 'Choose an executive, technical or mixed audience. The recommendation may be to start a trial, change the process or defer investment.'),
    exampleKicker:l('Envases del Tajo · Empresa ficticia de Toledo','Envases del Tajo · Fictional company in Toledo, Spain'),
    exampleH2:l('El robot podría apilar las cajas. ¿Compensa comprarlo?', 'The robot could stack the cases. Is it worth buying?'),
    exampleIntro:l('Esta envasadora tiene que dejar listos los palés antes de que llegue el camión. Los importes, volúmenes y criterios son ilustrativos. Las empresas y equipos citados como referencias son reales.', 'This packing company needs pallets ready before the truck arrives. Costs, volumes and thresholds are illustrative. The companies and equipment cited as references are real.'),
    example:l([
      ['El atasco','En 400 minutos salen 2.400 cajas de 8 kg. Son seis por minuto de media. Si llegan ocho por minuto durante diez minutos y el robot solo retira seis, quedan veinte cajas esperando.'],
      ['La elección','Probaríamos primero a acercar los palés vacíos. Si el atasco persiste, compararíamos una célula con un UR20 y un paletizador industrial ABB IRB 460. La posición fija de la caja deja poco trabajo para la movilidad de un humanoide.'],
      ['La oferta','Pediríamos a Kolbi una propuesta para el brazo con su herramienta y a EIDRA una alternativa de final de línea. Ambos tendrían que acreditar la asistencia en Toledo, la configuración y el coste instalado.'],
      ['La decisión','Con los supuestos de la muestra, cada caja pasa de costar 9 a 7,4 céntimos. La inversión tarda seis años en recuperarse y la empresa exige cuatro. Conviene aplazar la compra.']
    ],[
      ['The bottleneck','The line releases 2,400 cases weighing 8 kg each in 400 minutes. That averages six per minute. Ten minutes at eight arrivals a minute leaves twenty cases waiting if the robot can only move six.'],
      ['The choice','First move empty pallets closer. If delays persist, compare a UR20 cell with an ABB IRB 460 industrial palletiser. A fixed pickup point gives a mobile humanoid little additional work to do.'],
      ['The quote','Ask Kolbi for an arm and tooling proposal and EIDRA for an alternative end-of-line cell. Both would need to confirm Toledo service coverage, configuration and installed cost.'],
      ['The decision','Under the sample assumptions, cost falls from 9 to 7.4 cents per case. Payback takes six years and the company requires four. Defer the purchase.']
    ]),
    planH3:l('Cómo organizar los primeros 90 días','How to organise the first 90 days'),
    plan:l([['Días 1 a 30','Producción mide cinco turnos, prueba el cambio de puesto y comparte la misma secuencia de llegadas con los proveedores.'],['Días 31 a 60','Ingeniería observa una prueba con cajas reales, incluidos un cambio de palé y el pico de diez minutos. Finanzas verifica qué gastos desaparecerían.'],['Días 61 a 90','Dirección decide si autoriza un piloto en la planta. Antes de empezar, el equipo responsable tiene que evaluar los riesgos de la instalación y aprobar la prueba.']],[['Days 1 to 30','Operations records five shifts, tries the layout change and gives suppliers the same arrival sequence.'],['Days 31 to 60','Engineering witnesses a trial with real cases, a pallet exchange and the ten-minute peak. Finance checks which expenses would disappear.'],['Days 61 to 90','Management decides whether to authorise a site pilot. The responsible team must assess application risks and approve the trial before it starts.']]),
    pathwaysKicker:l('Fabricantes, integradores y equipo interno','Manufacturers, integrators and your own team'),
    pathwaysH2:l('Quién responde de cada parte del proyecto','Who is responsible for each part of the project'),
    pathways:l([
      ['El fabricante y su distribuidor','Confirman el modelo, la disponibilidad, las vías de compra y los límites con la herramienta montada. Pídeles una referencia que utilice una carga y una altura similares.'],
      ['El integrador','Debe responder por el conjunto instalado. Pídele que incluya las conexiones, las protecciones, la formación, las pruebas de aceptación y el tiempo de respuesta ante una parada.'],
      ['Las personas que utilizarán el robot','Conocen las excepciones. Pregúntales qué ocurre cuando falta material, cambia el envase o se detiene la máquina siguiente. Esas situaciones deben aparecer en la prueba.'],
      ['La dirección de la empresa','Fija el presupuesto y decide con qué resultados se amplía o se detiene el proyecto. El informe separa las horas que se liberan del dinero que deja de gastarse.']
    ],[
      ['Manufacturer and distributor','Confirm the model, availability, purchase route and limits with tooling fitted. Ask for a reference with a similar load and working height.'],
      ['System integrator','Request accountability for the installed system. Include interfaces, safeguards, training, acceptance testing and breakdown response in the quote.'],
      ['People who will use the robot','They know the exceptions. Ask what happens when material runs out, packaging changes or the downstream machine stops. Include those events in the trial.'],
      ['Management','Set a budget and decide which results justify expansion or a stop. The report separates hours released from expenses you can actually eliminate.']
    ]).map(([title,body])=>({title,body})),
    processKicker:l('Del primer dato a la entrega','From first input to delivery'),
    processH2:l('Cómo solicitar el informe','How to request the report'),
    process:l(['Cuéntanos qué trabajo quieres mejorar. Antes de aceptar el encargo, comprobamos contigo quién está autorizado a recibir el proyecto y qué correo usará para acceder al Planner. Te enviamos el cuestionario por correo.','Describe el trabajo, los turnos, los costes y las limitaciones de tu instalación. Devuélvenos el cuestionario cumplimentado por correo.','Al recibirlo empezamos el análisis y te enviamos la factura de 1.000 € más IVA con los datos para pagar por transferencia bancaria.','En un máximo de 7 días desde que recibamos el cuestionario cumplimentado te entregamos el PDF y el acceso al proyecto editable en Deployment Planner, con las tareas y pruebas ya cargadas. Usa el mismo correo que hemos confirmado.'],['Tell us about the task. Before accepting the order, we confirm who is authorised to receive the project and which email they will use for Planner access. We email you the questionnaire.','Describe the task, shifts, costs and site constraints. Return the completed questionnaire by email.','On receipt, we start the analysis and send you an invoice for EUR 1,000 plus VAT with bank transfer details.','Within 7 days of receiving your completed questionnaire, we deliver the PDF and access to an editable Deployment Planner project populated with your tasks and tests. Sign in with the same confirmed email.']),
    infoKicker:l('Antes de empezar','Before you start'),infoH2:l('Qué información conviene preparar','What to bring'),
    info:l(['Actividad, país, centro de trabajo y decisión que quieres tomar.','De uno a tres trabajos, con un ciclo habitual y una excepción frecuente.','Dimensiones, pesos, cambios de formato y criterios de calidad.','Volumen por turno, picos, esperas, incidencias y tiempo de ayuda.','Espacio, máquinas, programas y restricciones de acceso.','Equipo, presupuesto, plazos y objetivos de la prueba.'],['Business, country, site and the decision you need to make.','One to three tasks with a normal cycle and a frequent exception.','Dimensions, weights, changeovers and quality requirements.','Volume per shift, peaks, queues, incidents and assistance time.','Space, machinery, software and access restrictions.','Team, budget, timeline and trial targets.']),
    infoNote:l('Puedes aportar rangos o indicar qué desconoces. Las fotos y los vídeos son opcionales. Comparte únicamente material autorizado en el área privada y evita datos personales.', 'Estimates and unknowns are welcome. Photos and videos are optional. Share authorised material only in the private workspace and avoid personal data.'),
    casebookKicker:l('Experiencias documentadas','Documented deployments'),casebookH2:l('Diez empresas que han probado o utilizado robots','Ten companies that have tested or used robots'),
    casebookP:l('Cada ficha distingue lo que comunica la empresa o su proveedor de la prueba que proponemos para tu negocio. Los pilotos tienen su propia etiqueta. Estas empresas son referencias públicas y su presencia aquí no implica que sean clientes.', 'Each sheet separates what the operator or supplier reported from a test we suggest for your business. Trials are labelled. These are public examples and do not imply a client relationship.'),
    faqH2:l('Antes de contratar','Before you order'),
    faq:l([
      ['¿Y si todavía no sé qué robot necesito?','Empieza por el trabajo. Podemos comparar una célula fija, un robot móvil, un humanoide o una mejora del proceso. Identificamos qué dato puede cambiar la selección.'],
      ['¿Puedo partir de una oferta que ya tengo?','Sí. Indica qué incluye y qué dudas necesitas resolver. Te ayudamos a detectar partidas pendientes y a preparar una prueba comparable.'],
      ['¿Me diréis a quién comprar el robot?','Buscamos opciones de compra y posibles integradores en el país de uso. Cuando falta evidencia sobre asistencia local, precio o disponibilidad, te indicamos a quién consultarlo. El proveedor debe confirmar las condiciones.'],
      ['¿Se incluye la instalación?','El precio cubre el análisis y el proyecto editable. Los equipos, la ingeniería de detalle, la instalación, la validación de seguridad y las pruebas físicas se contratan aparte.'],
      ['¿Cómo se elabora el informe?','La IA utiliza tus respuestas, el catálogo y las fuentes disponibles. Se distinguen los datos aportados, las declaraciones de proveedores y las estimaciones. Tu equipo decide sobre la inversión.'],
      ['¿Qué pasa si los números no salen?','Recibes el motivo, la alternativa y el umbral que justificaría volver a estudiarlo. Una recomendación de aplazar la compra es un posible resultado del diagnóstico.'],
      ['¿Incluye un modelo CAD o un gemelo digital?', 'Son prototipos opcionales. Si te interesa alguno, estudiamos su viabilidad por separado. El precio del estudio no incluye su entrega.'],
      ['¿Necesito suscribirme para seguir con el proyecto?','El diagnóstico incluye el acceso al proyecto entregado. La suscripción al catálogo completo y a otros servicios del Planner se ofrece por separado.']
    ],[
      ['What if I have no robot in mind?','Start with the task. We can compare a fixed cell, a mobile robot, a humanoid or a process improvement and identify which facts could change the choice.'],
      ['Can I start with an existing quote?','Yes. Tell us what it covers and which questions remain. We help identify omissions and define a comparable trial.'],
      ['Will you tell me where to buy the robot?','We look for purchase routes and potential integrators in the country of operation. Where evidence on local support, price or availability is missing, we flag whom to ask. Suppliers must confirm terms.'],
      ['Is installation included?','The fee covers research and the editable project. Equipment, detailed engineering, installation, safety validation and physical trials are separate.'],
      ['How is the report produced?','AI uses your inputs, catalogue research and available sources. The report distinguishes your data, supplier claims and estimates. Your team owns the investment decision.'],
      ['What if the numbers do not add up?','You receive the reason, an alternative and the threshold that would justify another look. Deferring a purchase is a possible outcome.'],
      ['Does the fee cover a CAD model or a digital twin?', 'These are optional prototypes. We can assess feasibility separately. Neither is included in the fee.'],
      ['Do I need a subscription to keep working on the case?','Your diagnostic includes access to the delivered project. Full catalogue access and other Planner services are offered separately.']
    ]),
    finishH2:l('Empieza por el trabajo que más os retrasa','Start with the task that slows you down most'),
    related:l('Explora también (en inglés)','Explore more')+' · <a href="/deployments/">Deployments</a> · <a href="/integrators/">Integrators</a> · <a href="/deployment-planner/">Deployment Planner</a>'
  };
}
