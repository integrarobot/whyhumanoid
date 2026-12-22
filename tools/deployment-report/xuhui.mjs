// Xuhui store trial. Counts refer to completed activities. Verdicts apply to robots.
import { paths } from './offer.mjs';

export const casePaths = {es:paths.es+'agibot-xuhui/', en:paths.en+'agibot-xuhui/'};
export const pdfPath = lang => '/assets/agibot-xuhui/agibot-g2-'+lang+'.pdf';
export const csvFile = 'assets/agibot-xuhui/agibot-g2.csv';
export const record = '/deployments/agibot-g2-xuhui-retail-trial-2026/';
export const sources = [
  [
    "AGIBOT",
    "2026-11-06",
    "https://www.agibot.com/news/newsroom/post-134",
    "Results and task counts",
    "Resultados y tareas"
  ],
  [
    "IT Home",
    "2026-11-04",
    "https://www.ithome.com/1/022/015.htm",
    "Roles and verdicts",
    "Puestos y veredictos"
  ],
  [
    "Chongqing Morning Post",
    "2026-11-05",
    "https://epaper.cqcb.com/html/202611/05/content_536918.html",
    "Night incident, page 6",
    "Incidente nocturno, pág. 6"
  ],
  [
    "AGIBOT China",
    "2026-11-09",
    "https://www.agibot.com.cn/news/company/post-265",
    "Challenges and feedback",
    "Pruebas y aprendizaje"
  ],
  [
    "Securities Daily / 21 Finance",
    "2026-11-04",
    "https://m.21jingji.com/article/20261104/herald/846451ce3498e029f19c4ee59bd17914.html",
    "Ren Guanghui interview",
    "Entrevista a Ren Guanghui"
  ],
  [
    "Jiemian / Sina",
    "2026-11-03",
    "https://finance.sina.cn/2026-11-03/detail-inixmnqe2374228.d.html",
    "Scope of support claims",
    "Alcance de la asistencia declarada"
  ],
  [
    "Economic Daily / People.cn",
    "2026-12-18",
    "https://finance.people.com.cn/n1/2026/1218/c1004-40853534.html",
    "Retrospective",
    "Balance de la prueba"
  ],
  [
    "AGIBOT",
    "2026-07-30",
    "https://www.agibot.com/DOCS/OS/g2-user-manual",
    "G2 manual, safety instructions",
    "Manual del G2, seguridad"
  ],
  [
    "ISO 31101",
    "2023",
    "https://www.iso.org/standard/80886.html",
    "Service robot safety management",
    "Seguridad en servicios con robots"
  ],
  [
    "NIST SP 800-82r3",
    "2023-09",
    "https://csrc.nist.gov/pubs/sp/800/82/r3/final",
    "Operational technology security",
    "Seguridad de la tecnología operativa"
  ],
  [
    "AGIBOT / YouTube",
    "2026-11-01",
    "https://www.youtube.com/watch?v=V9nxugBVArw",
    "Event announcement",
    "Anuncio de la prueba"
  ]
];
const totals = [
  ['Atención a clientes','Customer service',683,'Interacciones','Interactions'],
  ['Recogidas y entregas','Pickups and deliveries',369,'Recogidas y entregas de productos','Product pickups and deliveries'],
  ['Estanterías','Shelf work',277,'Revisiones y reposiciones juntas','Inspections and restocking combined'],
  ['Café','Coffee',147,'Pedidos de café','Coffee orders'],
  ['Mesas','Tables',128,'Limpiezas de mesa','Table cleanings'],
  ['Desayuno','Breakfast',126,'Desayunos servidos','Breakfast servings']
];
const verdicts = [
  ['Recepción','Greeting',true],
  ['Recogida de productos','Item retrieval',true],
  ['Café','Coffee',true],
  ['Comida caliente','Hot food',true],
  ['Inspección y reposición','Shelf checks and restocking',false],
  ['Limpieza','Cleaning',false]
];
const total=totals.reduce((n,x)=>n+x[2],0);
const passed=verdicts.filter(x=>x[2]).length;
const fmt=(n,es)=>String(n).replace(/(\d)(?=\d{3}$)/,es?'$1.':'$1,');
const reference=n=>sources[n-1][2];
const cite=(...numbers)=>numbers.map(n=>'<a href="'+reference(n)+'">['+n+']</a>').join(' ');
const bar=(n,max,color='#f0a23b')=>'<svg aria-hidden="true" focusable="false" width="100%" height="16" viewBox="0 0 700 16" preserveAspectRatio="none"><rect width="700" height="16" fill="#36393c"/><rect width="'+(700*n/max)+'" height="16" fill="'+color+'"/></svg>';
const tokens=()=>'<svg aria-hidden="true" focusable="false" viewBox="0 0 300 44">'+verdicts.map(([,,pass],j)=>'<rect x="'+(j*50+2)+'" y="2" width="40" height="40" rx="4" '+(pass?'fill="#f0a23b"':'fill="none" stroke="#dedbd1" stroke-width="2" stroke-dasharray="5 4"')+'/>').join('')+'</svg>';
const note=(title,body)=>'<aside class="nv-note"><h3>'+title+'</h3><p>'+body+'</p></aside>';
const cards=(rows,cls='')=>'<div class="nv-cards '+cls+'">'+rows.map(([t,d])=>'<div><h3>'+t+'</h3><p>'+d+'</p></div>').join('')+'</div>';
const list=rows=>'<dl class="nv-list">'+rows.map(([t,d])=>'<div><dt>'+t+'</dt><dd>'+d+'</dd></div>').join('')+'</dl>';
const p=s=>'<p>'+s+'</p>';
const intro=s=>'<p class="nv-intro">'+s+'</p>';
const caption=s=>'<p class="nv-caption">'+s+'</p>';

export function trialCsv(){
  const columns=['site','window_start_utc8','window_end_utc8','scope','metric_en','indicador_es','value','unit_en','unidad_es','denominator','source_numbers','source_urls'];
  const rows=[columns];
  function add(scope,en,es,value,unit,unidad,denom,refs){
    rows.push(['Xuhui, Shanghai','2026-11-02T10:00:00+08:00','2026-11-03T10:00:00+08:00',scope,en,es,value,unit,unidad,denom,refs.join(' | '),refs.map(reference).join(' | ')]);
  }
  add('event','Trial length','Duración de la prueba',24,'hours','horas','',[1]);
  add('event','Participants','Participantes',verdicts.length,'robots','robots','',[1]);
  add('event','Passed assessment','Aprobaron la evaluación',passed,'robots','robots',verdicts.length,[1,2]);
  for(const [es,en,pass] of verdicts) add('role',en,es,pass?'pass':'did not pass','assessment verdict','veredicto de la evaluación','',[2,3]);
  for(const [es,en,n,unitEs,unit] of totals) add('fleet',en,es,n,unit,unitEs,'',[1]);
  add('fleet','Reported total','Total declarado',total,'completed activities','actividades completadas','',[1]);
  add('derived','Service interactions as share of completions','Peso de las interacciones en el total',(100*totals[0][2]/total).toFixed(1),'percent of activities','porcentaje de actividades',total,[1]);
  add('undisclosed','Attempts per activity type','Intentos por tipo de actividad','','attempts','intentos','',[1]);
  add('undisclosed','Support per trading period','Ayuda por franja','','staff minutes','minutos de personal','',[1,6]);
  add('undisclosed','Cost per accepted order','Coste por pedido aceptado','','CNY per order','CNY por pedido','',[1,7]);
  return rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
}

export function caseTeaser(lang,version){
  const es=lang==='es', l=(a,b)=>es?a:b, pdf=pdfPath(lang);
  return '<aside class="nv-teaser" id="xuhui" aria-labelledby="xuhui-title"><div><p class="kicker">'+l('Caso en profundidad · Shanghái','In-depth case study · Shanghai')+' · 2026-12-22</p>'+
    '<h2 id="xuhui-title">'+l('¿Qué hizo el robot cuando se llenó la papelera?','What did the robot do when the bin was full?')+'</h2>'+
    p(l('Seis G2 de AGIBOT en una tienda durante un día completo. Cuatro superaron la evaluación. Investigamos los otros dos y qué medir antes de asignarles un turno.','Six AGIBOT G2 robots spent a full day on a shop floor. Four passed. We look at the other two and what a retailer should measure before assigning a shift.'))+
    '<div class="svc-actions"><a class="svc-button" href="'+casePaths[lang]+'">'+l('Leer el caso de Xuhui','Read the Xuhui case')+' ↗</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a></div></div>'+
    '<div class="nv-spark"><span>'+l('Evaluación de AGIBOT','AGIBOT assessment')+'</span>'+tokens()+
    '<small>'+l('Cada marca representa un robot. Los cuatro en ámbar aprobaron. Los otros dos se ocupaban de reponer y limpiar.','One mark per robot. The four in amber passed. The two outlines represent shelf work and cleaning.')+'</small></div></aside>';
}

export function xuhuiArticle(lang,version){
  const es=lang==='es', other=es?'en':'es', l=(a,b)=>es?a:b;
  const title=l('Seis robots de AGIBOT en una tienda de Shanghái','Six AGIBOT robots in a Shanghai convenience store');
  const description=l('Qué hicieron seis G2 en Xuhui, por qué dos suspendieron y cómo evaluar el trabajo y la ayuda humana antes de contratar un turno.','What six G2s did at Xuhui, why two failed and how to measure completed work and staff support before committing to a shift.');
  const sec=[];
  const section=(tag,h,...blocks)=>{
    const i=sec.length+1,level=i===1?'h1':'h2';
    sec.push('<section class="nv-chapter" id="xh-'+i+'"><p class="nv-tag">0'+i+' &nbsp; / &nbsp; '+tag+'</p><'+level+'>'+h+'</'+level+'>'+blocks.join('')+'</section>');
  };
  const n=fmt(total,es);
  section(l('Xuhui · Shanghái · 22 dic 2026','Xuhui · Shanghai · 22 Dec 2026'),
    l('Seis robots, una tienda y una papelera llena','Six robots, one shop and a full bin'),
    intro(l('Durante el turno de noche, el robot de limpieza encontró la papelera llena. Según dos crónicas chinas, abandonó la ruta prevista y salió del establecimiento. La pregunta para quien dirige la tienda es hasta dónde le permite ir para resolver el problema.','On the night shift, the cleaning robot found a full bin. Two Chinese reports say it left its assigned route and went outside the shop. How far should a store manager allow it to go to finish the job?')+' '+cite(2,3)),
    '<div class="nv-hero">'+[[l('24 horas','24 hours'),l('Duración de la prueba','Length of the trial')],[n,l('Tareas que declara AGIBOT','Tasks reported by AGIBOT')],[l('4 de 6','4 of 6'),l('Robots que aprobaron','Robots that passed')]].map(([v,d])=>'<div><strong>'+v+'</strong>'+d+'</div>').join('')+'</div>',
    p(l('Del 2 al 3 de noviembre de 2026, de las 10 a las 10, hora local, AGIBOT probó seis humanoides G2 sobre ruedas en una tienda abierta al público. La retransmisión cerraba su presentación tecnológica AI WAVE. Hubo clientes y también examinadores que introdujeron dificultades a propósito.','From 10 am on 2 November to 10 am on 3 November 2026, local time, AGIBOT tested six wheeled G2 humanoids in a store open to the public. The livestream concluded its AI WAVE showcase. Alongside ordinary customers were evaluators who deliberately made some tasks harder.')+' '+cite(1,4,11)),
    cards([[l('Mediodía','Lunch'),l('Primera hora punta','First rush')],[l('Tarde','Evening'),l('Segundo pico de afluencia','Second peak')],[l('Noche','Overnight'),l('Incidente de limpieza','Cleaning incident')],[l('Mañana','Morning'),l('Servicio de desayunos','Breakfast service')]],'nv-clocks'),
    caption(l('Secuencia de los cuatro periodos. No se publicaron su duración individual ni las horas activas de cada robot.','The four periods in order. Individual period lengths and active hours per robot were not disclosed.')+' '+cite(1,2)),
    note(l('Decisión de compra','Buying decision'),l('Hay motivos para ensayar una tarea delimitada con personal de apoyo. Para presupuestar un turno sin supervisión faltan registros de excepciones, horas de personal y resultados aceptados por la tienda.','The evidence supports a supervised test of a bounded task. Budgeting for an unattended shift would require exception logs, staff hours and results accepted by the store.')),
    caption(l('El balance del 18 de diciembre vuelve sobre la misma prueba. Hasta el 22 de diciembre no hemos identificado al operador ni localizado un contrato o datos posteriores de uso habitual en este local.','The 18 December account revisits the same trial. As of 22 December we could not identify the operator or locate a contract or follow-up data showing routine use at this store.')+' '+cite(7)));

  const share=(100*totals[0][2]/total).toFixed(1);
  section(l('Volumen de trabajo','Workload'),l('¿Qué cuenta como una tarea?','What counted as one task?'),
    intro(l('Dar la bienvenida a alguien y servir un desayuno añaden una unidad cada uno al total. Un mismo cliente puede generar varias de esas unidades durante una sola visita.','Greeting someone and serving breakfast each add one to the tally. One customer could generate several entries on a single visit.')),
    '<figure class="nv-time"><figcaption>'+l('Actividades completadas por los seis G2 en 24 horas','Completed activities across six G2s in 24 hours')+' '+cite(1)+'</figcaption>'+
    totals.map(([,,k],i)=>'<div><span>'+l(['Atención','Entregas','Estantes','Café','Mesas','Desayuno'],['Service','Delivery','Shelves','Coffee','Tables','Breakfast'])[i]+'</span>'+bar(k,700)+'<strong>'+k+'</strong></div>').join('')+
    caption(l('Escala común de 0 a 700. Entregas incluye recogidas. Estantes agrupa inspección y reposición. La cifra del café cuenta pedidos y la de mesas cuenta limpiezas.','Common scale from 0 to 700. Delivery includes pickups. Shelves combines inspection and restocking. Coffee counts orders and tables count cleaning tasks.'))+'</figure>',
    p(l('Las seis partidas suman 1.730. De ellas, 683 fueron interacciones con clientes, un '+share.replace('.',',')+' % del total. Es un porcentaje del recuento. Se desconoce el tiempo que ocupó cada actividad.','The six categories sum to 1,730. Customer interactions accounted for 683, or '+share+'% of the count. The time taken by each activity remains unknown.')),
    note(l('El denominador que falta','The missing denominator'),l('Para medir la fiabilidad al preparar café hacen falta todas las solicitudes válidas, incluidos los pedidos que acabó preparando una persona. Entre los 147 registrados no sabemos cuántos salieron bien a la primera.','Measuring coffee reliability requires all eligible orders, including any finished by a person. We cannot tell how many of the 147 recorded orders were right on the first attempt.')),
    p(l('Cada puesto tenía un trabajo diferente. Dividir el total entre seis robots y 24 horas supondría una exposición uniforme que nadie ha documentado. Sin intentos ni periodos repetidos comparables no se justifica un intervalo estadístico.','The roles differed. Dividing by six robots and 24 hours would assume equal exposure that the reports do not establish. Without attempts and comparable repeated periods, a statistical interval would be misleading.')));


  const group=flag=>verdicts.filter(v=>v[2]===flag).map(v=>v[es?0:1]).join(' · ');
  section(l('El examen','The assessment'),l('¿Por qué suspendieron dos robots?','Why did two robots fail?'),
    intro(l('AGIBOT valoró la permanencia en el puesto, la ejecución, las opiniones de los clientes, los tiempos de respuesta y la gestión de imprevistos. No conocemos las puntuaciones por criterio ni la nota de corte.','AGIBOT considered time on duty, task completion, customer feedback, response times and exception handling. We have neither a score breakdown nor a pass threshold.')+' '+cite(1)),
    '<figure class="nv-tries"><div>'+tokens()+'<figcaption>'+l('Cada cuadrado representa un G2. Los cuatro en ámbar aprobaron.','Each square represents one G2. Four in amber passed.')+' '+cite(2,3)+'</figcaption></div><div>'+
    p('<strong>'+l('Aprobaron','Passed')+'</strong><br>'+group(true))+p('<strong>'+l('Suspendieron','Did not pass')+'</strong><br>'+group(false))+'</div></figure>',
    list([
      [l('Estanterías','Shelf work'),l('El fabricante describe cómo el G2 detectó un hueco y lo rellenó por iniciativa propia. Las crónicas dicen que la reposición se quedó atrás. Cabe acertar en un hueco y no cubrir la demanda del pasillo. Faltan los minutos que cada referencia estuvo agotada.','The manufacturer describes a G2 spotting and filling a gap on its own. Reports say restocking fell behind. A robot can fill one gap and still fail to keep up across the aisle. Minutes out of stock per item would help resolve this.')+' '+cite(1,2,3)],
      [l('Limpieza','Cleaning'),l('El Chongqing Morning Post cuenta que el G2 salió a buscar otra papelera. No disponemos de la trayectoria, la orden activa o los límites configurados. La crónica permite preguntar por la salida. La causa técnica sigue abierta.','The Chongqing Morning Post says the G2 went out to find another bin. There is no published path, active command or configured boundary. The account raises a question about the exit. It leaves the technical cause open.')+' '+cite(3)]
    ]),
    p(l('Para asignar cada puesto seguimos el desglose de IT Home. El comunicado en inglés también menciona la caja, pero no da un recuento separado de cobros. Las 683 interacciones pueden incluir visitas repetidas. No permiten contar clientes únicos.','We use the role breakdown from IT Home. The English release also mentions checkout, but gives no separate payment tally. The 683 interactions may include repeat visits and cannot establish a unique customer count.')+' '+cite(1,2)),
    note(l('Dos unidades de medida','Two units of analysis'),l('Las 128 limpiezas de mesa entran en la suma aunque el robot de limpieza suspendiera. El veredicto de cuatro robots sobre seis no permite calcular la probabilidad de completar bien un encargo.','The tally includes 128 table cleanings even though the cleaning robot failed. Four passes across six different roles cannot estimate the probability that a given request succeeds.')));

  section(l('Configuración y apoyo','Configuration and support'),l('¿Quién resolvía los imprevistos?','Who handled the exceptions?'),
    intro(l('Los evaluadores pidieron Coca-Cola normal y sin azúcar, desordenaron chicles y bloquearon el pasillo. Son pruebas deliberadas. Para medir la demanda habitual conviene separarlas de los pedidos ordinarios.','Evaluators ordered both regular and sugar-free Coke, mixed up gum and blocked an aisle. A measure of everyday demand should separate these deliberate challenges from ordinary requests.')+' '+cite(1,4)),
    cards([
      [l('1 · Encargo','1 · Request'),l('Entra un pedido o se detecta una tarea en la tienda.','An order arrives or a job is identified on the shop floor.')],
      [l('2 · Asignación','2 · Dispatch'),l('Genie Master coordina los puestos y asigna trabajo a través de EEP.','Genie Master coordinates roles and dispatches jobs through EEP.')],
      [l('3 · Ejecución','3 · Execution'),l('El G2 actúa y devuelve datos que permiten revisar lo ocurrido.','A G2 acts and returns execution data for review.')]
    ]),
    caption(l('Esquema de la arquitectura descrita por AGIBOT. Una recogida y una reposición pueden disputarse el mismo hueco. Faltan las trazas que dirían quién cedió y cuánto esperó.','Outline of the architecture described by AGIBOT. Picking and restocking can compete for the same space. Logs would show which robot yielded and how long it waited.')+' '+cite(4,5)),
    p(l('Ren Guanghui relaciona GO-3 Preview y GenieEvolver con el aprendizaje en robots físicos, simulación y modelos del mundo. En la entrevista estimó que los datos útiles tardarían una o dos semanas en llegar a una versión posterior. No se identifica qué versión ejecutó cada G2 ni cuándo cambió.','Ren Guanghui describes GO-3 Preview and GenieEvolver in a learning process that uses physical robots, simulation and world models. He expected useful data from the stream to reach a later release in one to two weeks. The build running on each G2 and the timing of any changes remain unclear.')+' '+cite(5)),
    p(l('Un cambio en el orden de las tareas puede aprovechar la experiencia del día anterior sin cambiar el modelo que mueve el brazo. Para atribuir una mejora al aprendizaje pediríamos dos ensayos equivalentes, con versiones identificadas y los mismos obstáculos.','A revised task sequence can use yesterday’s experience while leaving the arm control model unchanged. To attribute an improvement to learning, we would request two matched runs with named versions and the same obstacles.')+' '+cite(4,5)),
    note(l('Qué ayuda se contó','What counted as help'),l('Jiemian recoge que no hubo demostraciones manuales ni ajustes humanos in situ. Para conocer la carga real pediríamos al operador un registro por pedido con indicaciones verbales, recargas de material, rescates, reinicios y tomas de control remoto. El tiempo de espera del cliente también cuenta.','Jiemian reports a claim of no manual demonstrations or on-site tuning. To establish workload we would ask the operator to log prompts, refills, rescues, resets and remote takeovers against each order. Customer waiting time matters too.')+' '+cite(6)));

  section(l('Seguridad y privacidad','Safety, security and privacy'),l('¿Qué debe pasar en la puerta?','What should happen at the door?'),
    intro(l('Antes de abrir al público, el responsable de la tienda y el integrador deberían acordar el límite de circulación. Proponemos comprobarlo con la papelera llena y la ruta alternativa bloqueada, en una zona cerrada al público.','Before opening to customers, the store manager and integrator should agree on a travel boundary. We would test it with a full bin and a blocked alternative route, away from the public.')),
    list([
      [l('Movimiento','Motion'),l('El manual del G2 advierte del riesgo de aplastamiento por las ruedas y de atrapamiento en las articulaciones. Comprobar distancias de parada con carga, zonas sin visibilidad y acceso al paro de emergencia.','The G2 manual warns of wheel crush and joint pinch hazards. Check loaded stopping distances, blind spots and access to the emergency stop.')+' '+cite(8)],
      [l('Parada y reinicio','Stop and restart'),l('Ante el límite o la pérdida de localización, detenerse en zona segura y avisar. Exigir que una persona autorizada despeje la zona y confirme el reinicio. Registrar cada fallo y cada simulacro.','At the boundary or on loss of location, stop in a safe area and alert staff. Require an authorised person to clear the area and confirm restart. Log each fault and drill.')],
      [l('Comida y café','Food and coffee'),l('Ensayar con líquido frío antes de introducir bebidas calientes. Comprobar estabilidad, higiene y aislamiento de derrames. Acordar quién retira un pedido inseguro.','Test with cold liquid before introducing hot drinks. Check stability, hygiene and spill containment. Name the person responsible for removing an unsafe order.')],
      [l('Acceso remoto','Remote access'),l('Separar la red de los robots de las cajas. Exigir cuentas individuales, segundo factor, permisos temporales y registro de sesiones. Probar desconexión y reversión de cada actualización.','Separate robots from payment systems. Require named accounts, a second factor, time-limited permissions and session logs. Test loss of connection and rollback of each update.')],
      [l('Datos personales','Personal data'),l('Distinguir las imágenes necesarias para operar de las destinadas a retransmisión o entrenamiento. Documentar avisos, permisos, acceso y borrado. Evitar captar pantallas de pago.','Separate operating footage from broadcast and training data. Document notices, permissions, access and deletion. Keep payment screens out of view.')]
    ]),
    caption(l('Controles propuestos por whyhumanoid con apoyo de ISO 31101 y NIST SP 800-82r3. Su implantación en Xuhui se desconoce. No se ha comprobado ninguna certificación del local.','Proposed checks informed by ISO 31101 and NIST SP 800-82r3. Implementation at Xuhui is unknown. We found no evidence of site certification.')+' '+cite(9,10)));


  section(l('Propuesta de aceptación','Proposed acceptance test'),l('¿Compensa poner al G2 a preparar café?','Would a G2 earn its place at the coffee counter?'),
    intro(l('Empezaríamos por el café porque se puede seguir cada pedido desde la caja hasta la entrega. El encargado de tienda validaría los resultados con los tickets y un observador independiente.','Coffee leaves a trail from the till to the handover. We would have the store manager reconcile receipts with the assessment of an independent observer.')),
    list([
      [l('Comparar','Compare'),l('Alternar personal habitual, dispensador fijo con apoyo y G2 con apoyo en franjas equivalentes de varios días. Mantener menú, recetas y criterios. Fijar la versión y separar las incidencias provocadas.','Rotate staff alone, a fixed dispenser with staff and a G2 with staff across matched periods on multiple days. Keep the menu, recipes and rules fixed. Lock the software version and separate staged exceptions.')],
      [l('Medir','Measure'),l('Por franja, dividir los cafés correctos, a tiempo y sin ayuda por todos los pedidos válidos. Incluir abandonos, repeticiones e intervenciones en el registro. Medir aparte minutos de ayuda y espera del cliente en el percentil 95.','For each period, divide correct, on-time, unaided coffees by all eligible orders. Log cancellations, retries and interventions. Separately track minutes of help and the 95th percentile of customer wait time.')],
      [l('Calcular','Calculate'),l('Sumar alquiler o amortización, integración, energía, consumibles, mermas, mantenimiento, paradas y trabajo local y remoto. Dividir por cafés aceptados, incluidos los asistidos. Con menos pedidos, cada taza absorbe más coste fijo.','Add lease or depreciation, integration, energy, supplies, waste, maintenance, downtime and local and remote labour. Divide by accepted coffees, including assisted orders. Lower demand spreads fixed costs over fewer cups.')],
      [l('Decidir','Decide'),l('Acordar antes el plazo, la muestra y el mínimo de pedidos sin ayuda. Exigir ese mínimo en cada franja, espera y calidad al menos tan buenas como hoy y menor coste que la alternativa viable más barata. Si los datos no bastan, repetir.','Set the deadline, sample size and minimum unaided share in advance. Require that share in each period, wait and quality at least as good as today and lower cost than the cheapest viable alternative. Retest inconclusive results.')]
    ]),
    caption(l('Comparar el coste con la ayuda observada y volver a calcularlo en la franja de mayor demanda de apoyo. Si la ventaja depende de que el cajero esté siempre libre, el ahorro es frágil.','Recalculate the cost using the staff minutes from the period with the highest support burden. Savings that depend on the cashier always being free are fragile.')),
    note(l('Cuándo parar','When to stop'),l('Una salida fuera del perímetro o un fallo de parada suspende la prueba hasta investigar, corregir y repetir la validación. Faltan costes y tiempos de asistencia de Xuhui para calcular la rentabilidad.','Any boundary breach or failed stop suspends the trial pending investigation, correction and revalidation. Xuhui costs and support time are unavailable, so the return remains unknown.')));

  section(l('Fuentes y método','Sources and method'),l('Cómo contrastamos los resultados','How we checked the results'),
    intro(l('Reconciliamos los seis recuentos de AGIBOT y contrastamos los puestos con la prensa china. Varias crónicas pueden proceder del mismo anuncio. No disponemos de una auditoría de la tienda ni del registro completo de la retransmisión.','We reconciled the six AGIBOT counts and checked roles against Chinese coverage. Several reports may share one announcement. We have neither a store audit nor a complete recording of the broadcast.')),
    p(l('El salto del 28,6 % al 85,7 % que recoge la prensa corresponde a cinco días de pruebas previas. No lo aplicamos a las 24 horas en Xuhui.','The reported rise from 28.6% to 85.7% spans five days of earlier testing. We exclude those figures from the 24-hour Xuhui results.')+' '+cite(3)),
    '<div>'+sources.map(([author,date,url,enLabel,esLabel],i)=>caption('<a href="'+url+'">['+(i+1)+'] '+author+'</a> · '+date+' · '+l(esLabel,enLabel))).join('')+'</div>',
    caption(l('Consulta del 22 de diciembre de 2026. Las celdas vacías indican cifras sin publicar.','Reviewed 22 December 2026. Blank values indicate undisclosed figures.')+' <a href="https://whyhumanoid.com/'+csvFile+'">'+l('Descargar datos, unidades y fuentes','Download data, units and sources')+'</a> · <a href="https://whyhumanoid.com'+record+'">'+l('Ficha del despliegue en inglés','Deployment record')+'</a>'),
    note(l('La pregunta para el operador','The question for the operator'),l('En cada franja, ¿cuántos pedidos acabó bien el G2 dentro del plazo y sin ayuda, y cuántos minutos dedicó el personal a resolver el resto?','For each trading period, how many orders did the G2 get right on time without help and how many staff minutes went into the rest?')));

  const pdf=pdfPath(lang);
  const controls='<nav class="nv-actions" aria-label="'+l('Recursos del caso','Case resources')+'"><a lang="'+other+'" hreflang="'+other+'" href="'+casePaths[other]+'">'+l('Read in English','Leer en español')+'</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a><a href="/'+csvFile+'" download>'+l('Datos CSV','CSV data')+'</a><a href="#xh-7">'+l('Fuentes','Sources')+'</a></nav>';
  const body='<article class="nv" lang="'+lang+'">'+controls+sec.join('\n')+'<div class="nv-back"><a href="'+paths[lang]+'">'+l('Informes de despliegue','Deployment reports')+' →</a></div></article>';
  return {title:title+' · whyhumanoid',description,body};
}
