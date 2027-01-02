// GXO at Flowery Branch. Keep local, multi-program and unknown measures distinct.
import { paths } from './offer.mjs';
export const casePaths={es:paths.es+'digit-gxo/',en:paths.en+'digit-gxo/'};
export const pdfPath=l=>'/assets/digit-gxo/digit-'+l+'.pdf';
export const csvFile='assets/digit-gxo/digit.csv';
export const record='/deployments/agility-digit-gxo-spanx/';
export const studyTitle={"es":"Cómo medir el trabajo de un humanoide por turno","en":"How to measure a humanoid’s output per shift"};
export const sources=[
  [
    "GXO",
    "2023-12-06",
    "https://gxo.com/news_article/gxo-conducting-industry-leading-pilot-of-human-centric-robot/",
    "Prueba en SPANX, Flowery Branch",
    "SPANX pilot in Flowery Branch"
  ],
  [
    "Agility Robotics",
    "2025-10-02",
    "https://www.agilityrobotics.com/content/digits-next-steps",
    "Desvío de cajas y regreso a la cinta",
    "Staging and reloading totes"
  ],
  [
    "Agility Robotics",
    "2025-11-20",
    "https://www.agilityrobotics.com/content/digit-moves-over-100k-totes",
    "Hito comunicado en Georgia",
    "Georgia milestone"
  ],
  [
    "GXO",
    "2026-10-26",
    "https://gxo.com/news_article/gxo-and-agility-robotics-expand-partnership-to-accelerate-deployment-of-humanoids-in-u-s-operations/",
    "Contrato, alcance local y expansión prevista",
    "Contract, local scope and planned expansion"
  ],
  [
    "Agility Robotics · S-1/A",
    "2026-11-16",
    "https://www.sec.gov/Archives/edgar/data/2074973/000121390026120832/ea0312345-s1a1_agility.htm",
    "Buscar «while on-task» en Business",
    "Find “while on-task” in Business"
  ],
  [
    "J. Hurst · IEEE Spectrum",
    "2026-10-19",
    "https://spectrum.ieee.org/agility-robotics-digit-5-redesign",
    "Generación del robot según el cofundador",
    "Robot generation per the co-founder"
  ],
  [
    "DC Velocity",
    "2026-10-26",
    "https://www.dcvelocity.com/material-handling/robotics/gxo-to-expand-use-of-humanoid-robots-from-agility",
    "Cobertura de la ampliación prevista",
    "Coverage of the planned expansion"
  ]
];
const rows=[
 [3,'totes_moved','gt',100000,'totes','Flowery Branch','milestone in November 2025'],
 [4,'totes_moved','gt',100000,'totes','Flowery Branch','same lower bound repeated in 2026. Do not sum'],
 [5,'operational_accuracy','approx',98,'%','GXO while on task','denominator and observation window unspecified. Not uptime'],
 [4,'operating_hours','gt',65000,'hours','commercial operations and customer programs','multiple programs. Not local station hours'],
 [4,'expansion_sites','planned',2,'sites','Statesville and Lebanon','early 2027 target. Exclude from Georgia results'],
 ...[['distinct_acceptances','totes'],['scheduled_station_time','hours'],['output','accepted totes/scheduled station hour'],['first_pass','% of eligible transfers'],['assistance','person-minutes/100 eligible transfers'],['recovery','minutes/event'],['staged_at_close','totes'],['mobile_wait','seconds/arrival'],['cost','currency/accepted tote'],['incidents','events/exposure hour']].map(([m,u])=>[4,m,'unknown','',u,'Flowery Branch','not established in reviewed reports'])
];
export function trialCsv(){
 return [['deployment_url','publisher','published','metric','relation','value','unit','scope','note','source_url'],
 ...rows.map(([i,...r])=>['https://whyhumanoid.com'+record,sources[i-1][0],sources[i-1][1],...r,sources[i-1][2]])]
 .map(a=>a.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
}
const p=t=>'<p>'+t+'</p>',intro=t=>'<p class="nv-intro">'+t+'</p>',cap=t=>'<p class="nv-caption">'+t+'</p>';
const list=rs=>'<dl class="nv-list">'+rs.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>';
const note=(t,b)=>'<div class="nv-note"><h3>'+t+'</h3>'+p(b)+'</div>';
const cards=rs=>'<div class="nv-cards">'+rs.map(([a,b])=>'<div><h3>'+a+'</h3>'+p(b)+'</div>').join('')+'</div>';


function route(es){
 const labels=es?['Móvil','Digit','Cinta','Espera']:['AMR','Digit','Belt','Staging'];
 return '<svg viewBox="0 0 310 117" width="100%" aria-hidden="true" fill="none">'+
 '<path stroke="#f0a23b" stroke-width="2" d="M78 26h36m-8-7 8 7-8 7M194 26h36m-8-7 8 7-8 7M155 47v48h13m-7-6 7 6-7 6M256 95h15V49m-6 8 6-8 6 8"/>'+
 labels.map((t,i)=>'<rect x="'+[1,116,231,170][i]+'" y="'+(i===3?75:5)+'" width="'+(i===3?86:77)+'" height="41" rx="4" fill="#171a1e" stroke="'+(i===1?'#f0a23b':'#86847f')+'"/><text x="'+[40,155,270,213][i]+'" y="'+(i===3?101:32)+'" text-anchor="middle" fill="#eae6dd" font-size="17">'+t+'</text>').join('')+'</svg>';
}
export function caseTeaser(lang,version){
 const es=lang==='es', l=(a,b)=>es?a:b,pdf=pdfPath(lang);
 return '<aside class="nv-teaser" id="digit" aria-labelledby="digit-title"><div><p class="kicker">GXO · Digit · 2026-12-29</p><h2 id="digit-title">'+studyTitle[lang]+'</h2>'+
 p(l('GXO comunica más de 100.000 cajas trasladadas. ¿Qué ocurre con el recuento cuando el humanoide aparta una caja y vuelve a cogerla más tarde?','GXO reports over 100,000 totes moved. What should count when the humanoid sets a tote aside and picks it up again?'))+
 '<div class="svc-actions"><a class="svc-button" href="'+casePaths[lang]+'">'+l('Leer el caso de GXO','Read the GXO case')+' ↗</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a></div></div>'+
 '<div class="nv-spark"><span>'+l('Dos recorridos posibles','Two possible routes')+'</span>'+route(es)+'<small>'+l('Digit descarga el robot móvil. Puede llevar la caja directamente a la cinta o apilarla y cargarla después.','Digit unloads the mobile robot. It can put the tote on the belt directly or stack it for later.')+'</small></div></aside>';
}
export function digitArticle(lang,version){
 const es=lang==='es',other=es?'en':'es',l=(a,b)=>es?a:b;
 const title=studyTitle[lang],description=l('Cómo comparar el trabajo de Digit en GXO con el método anterior contando cajas recibidas en embalaje, paradas y asistencia humana por turno.','How to assess Digit at GXO by counting totes received at packing, stops and human assistance over a full shift.');
 const sec=[];
 const section=(tag,h,...blocks)=>{
  const i=sec.length+1,level=i===1?'h1':'h2';
  sec.push('<section class="nv-chapter" id="dg-'+i+'"><p class="nv-tag">0'+i+' &nbsp; / &nbsp; '+tag+'</p><'+level+'>'+h+'</'+level+'>'+blocks.join('')+'</section>');
 };

 section(l('GXO · Flowery Branch, EE. UU. · 29 dic 2026','GXO · Flowery Branch, USA · 29 Dec 2026'),title,
 intro(l('En el almacén de SPANX que gestiona GXO en Georgia, Digit puede mover la misma caja dos veces para que un robot móvil siga trabajando. El valor de esa maniobra depende de lo que ocurra al final de la cinta [1, 2].','At the SPANX warehouse operated by GXO in Georgia, Digit can move the same tote twice to free a mobile robot. The value of that extra move depends on what happens at the far end of the conveyor [1, 2].')),
 '<div class="nv-hero">'+(es?[['&gt; 100.000','Cajas trasladadas en el centro. Acumulado comunicado por GXO [4].'],['≈ 98 %','Precisión operativa en GXO mientras Digit realiza la tarea, según Agility [5].'],['Sin dato','Cajas distintas aceptadas en embalaje por hora programada.']]:[['&gt; 100,000','Totes moved at the site. Cumulative figure reported by GXO [4].'],['≈ 98%','Operational accuracy at GXO while Digit is on task, per Agility [5].'],['Unknown','Distinct totes accepted at packing per scheduled hour.']]).map(([a,b])=>'<div><strong>'+a+'</strong>'+b+'</div>').join('')+'</div>',
 p(l('En diciembre de 2023 GXO anunció el piloto. En junio de 2024 firmó un contrato plurianual de robótica como servicio. En octubre de 2026 confirmó uso comercial y anunció dos centros más para principios de 2027 [1, 4].','GXO announced a pilot in December 2023 and signed a multi-year robotics-as-a-service agreement in June 2024. In October 2026 it confirmed commercial use and announced plans for two further sites in early 2027 [1, 4].')),
 note(l('Decisión de compra','Buying decision'),l('¿Conviene contratar otro puesto? Antes de ampliarlo, compara el trabajo que recibe embalaje, el tiempo que esperan los robots móviles y lo que cuesta resolver cada incidencia.','Should the warehouse contract another station? Compare what packing receives, how long mobile robots wait and what it costs to resolve exceptions before expanding.')),
 cap(l('Revisión a 29 de diciembre de 2026. Las fuentes acreditan uso comercial. Faltan los registros de cada turno y la dotación actual.','Evidence reviewed through 29 December 2026. Commercial use is documented. Shift logs and current staffing remain unavailable.')));
 section(l('Recorrido de la caja','Tote flow'),l('Qué ocurre cuando se llena la cinta','What happens when the conveyor fills up'),
 intro(l('Un robot móvil autónomo trae una caja desde la zona de preparación de pedidos. Digit la descarga y la pasa a la cinta que abastece los puestos de embalaje [2].','An autonomous mobile robot (AMR) brings a tote from picking. Digit unloads it onto the conveyor serving the packing stations [2].')),
 '<figure class="nv-tries"><div>'+route(es)+'</div><figcaption>'+l('Agility describe dos rutas. Con espacio libre, la caja va a la cinta. Si se acumula trabajo, Digit puede dejarla a un lado y cargarla cuando haya sitio [2].','Agility describes two routes. If space is available, the tote goes straight to the belt. When work backs up, Digit can stage it to one side and reload it later [2].')+'</figcaption></figure>',
 list(es?[['Trabajo del puesto','Levantar, trasladar y depositar cada caja. Para comparar con el trabajo manual faltan tiempos, pesos, dotación anterior y tareas que asumió después el personal.'],['Configuración','Jonathan Hurst, cofundador de Agility, identifica a Digit 4 en GXO. GXO confirma el uso de Agility Arc, la plataforma en la nube para gestionar e integrar robots. Faltan las versiones por turno [4, 6].'],['Recuperación','Apartar la caja puede liberar al robot móvil. Queda por saber quién despeja la cinta, qué ocurre si la pila se llena y cuándo necesita ayuda Digit.']]:[['Station work','Lift, carry and place each tote. A manual comparison needs prior timings, loads, staffing and evidence of where staff time went afterwards.'],['Configuration','Agility co-founder Jonathan Hurst identifies Digit 4 at GXO. GXO confirms Agility Arc, the cloud platform for fleet management and integration. Per-shift versions remain unknown [4, 6].'],['Recovery','Staging may release the mobile robot. Who clears the conveyor, what happens when the stack fills and when Digit needs help remain open questions.']]),
 cap(l('Esquema funcional basado en el relato del fabricante. Las distancias y los tiempos se desconocen.','Functional diagram based on the supplier account. Distances and timings are unknown.')));
 section(l('Lectura de las cifras','Reading the figures'),l('Qué mide cada cifra','What each figure measures'),
 intro(l('El volumen acumulado, la precisión durante una tarea y el tiempo de operación tienen alcances distintos. Para calcular la producción por hora hacen falta registros del mismo puesto y periodo.','Cumulative volume, accuracy during a task and operating time have different scopes. An hourly rate requires records for the same station and period.')),
 cards(es?[['Nov. 2025','Agility anuncia más de 100.000 cajas en Flowery Branch [3].'],['Oct. 2026','GXO vuelve a citar ese umbral [4]. El incremento queda abierto.'],['Nov. 2026','Agility fecha el hito en noviembre de 2025 y comunica la precisión [5].']]:[['Nov 2025','Agility reports over 100,000 totes at Flowery Branch [3].'],['Oct 2026','GXO repeats that threshold [4]. The increase is unknown.'],['Nov 2026','Agility dates the milestone to November 2025 and reports accuracy [5].']]),
 list(es?[['Un mismo hito','Sumar las dos menciones duplicaría la evidencia. Tampoco sabemos si el contador distingue movimientos de entregas únicas.'],['≈ 98 %','Agility limita la cifra al trabajo activo en GXO. Faltan la definición de acierto, la unidad de recuento, los reintentos y el periodo. Aplicar ese porcentaje a las 100.000 cajas para calcular fallos exigiría conocer la muestra común [5].'],['Más de 65.000 h','El comunicado incluye varios programas comerciales y de clientes. Dividir las cajas de Georgia por esas horas mezclaría poblaciones. Incluso con poblaciones iguales, dos límites inferiores no determinan el cociente [4].']]:[['One milestone','Adding the two mentions would count the evidence twice. It is also unclear whether the counter distinguishes moves from unique deliveries.'],['≈ 98%','Agility limits this figure to active work at GXO. The success rule, counting unit, retries and time window are missing. Applying it to 100,000 totes to estimate failures would require a shared sample [5].'],['Over 65,000 h','The release covers multiple commercial operations and customer programs. Dividing Georgia volume by those hours mixes populations. Even for matching populations, two lower bounds cannot identify a ratio [4].']]),
 cap(l('Sin el número de intentos ni el desglose por turno, falta base para calcular un intervalo de confianza.','Without an attempt count and shift breakdown, a confidence interval is unsupported.')));
 section(l('Propuesta de medición','Proposed measurement'),l('Dónde poner el contador','Where to put the counter'),
 intro(l('Registra la primera recepción válida en embalaje. Identifica cada viaje con un código de encargo y otro de caja. Así, una caja reutilizada puede completar varios viajes sin que una recolocación genere una entrega extra.','Record the first valid receipt at packing. Pair a job ID with a tote ID. A reusable tote can complete several trips without an extra placement generating an extra delivery.')),
 note(l('Producción del puesto','Station output'),l('Entregas distintas aceptadas durante el turno ÷ horas programadas del puesto. Incluye las paradas. Si no hubo horas programadas, deja el indicador sin calcular.','Distinct deliveries accepted during the shift ÷ scheduled station hours. Include stops. Leave the rate undefined if no hours were scheduled.')),
 list(es?[['Conciliación','Pendientes al inicio más encargos admitidos deben igualar aceptados, cancelados y pendientes al cierre. Desglosa las cajas de la pila y las que siguen en la cinta. Explica las diferencias antes de comparar.'],['Primer intento','De los encargos elegibles que entran en el turno, sigue cada uno hasta su resolución. Separa éxito directo, reintento, ayuda y rechazo. Conserva los pendientes y mide aparte los que llegan a tiempo.'],['Trabajo humano','Suma los minutos activos de cada persona, incluida la ayuda remota, por cada 100 encargos elegibles de la misma cohorte. Para cada parada mide también el tiempo transcurrido hasta la primera recepción válida.']]:[['Balance','Opening backlog plus admitted jobs must equal accepted, cancelled and outstanding jobs. Break out staged and in-transit totes. Resolve discrepancies before comparing shifts.'],['First attempt','Follow each eligible job admitted during a shift to resolution. Distinguish direct success, retry, help and rejection. Keep unresolved jobs visible and track on-time receipt separately.'],['Human work','Sum active minutes for each person, including remote support, per 100 eligible jobs in the same cohort. For each stop, also measure elapsed time until the next valid receipt.']]),
 cap(l('Protocolo de whyhumanoid. GXO no ha facilitado estos registros en las fuentes revisadas.','Proposed by whyhumanoid. These logs are missing from the reviewed GXO reports.')));
 section(l('Comparación y costes','Comparison and costs'),l('Cuánto vale liberar al robot móvil','What is it worth to free the mobile robot?'),
 intro(l('Si embalaje ya trabaja al límite, apartar cajas puede reducir la espera de los robots móviles sin aumentar las entregas. Para valorar el cambio hay que observar qué ocurre con los demás pedidos.','If packing is already at capacity, staging can cut mobile robot waits while deliveries stay flat. The value depends on what happens to other orders.')),
 cards(es?[['Puesto actual','Medir carga física, personal y tiempos de espera.'],['Digit','Medir paradas, viajes extra y apoyo del personal.'],['Transferencia fija','Evaluar si caben un elevador y un tramo de rodillos.']]:[['Current station','Measure lifting demands, staffing and wait times.'],['Digit','Log stops, extra trips and staff support.'],['Fixed transfer','Check whether a lift and roller section would fit.']]),
 list(es?[['Comparación','Empareja turnos por demanda, pesos, distancias, personal y capacidad de embalaje. Compara la mediana y el percentil 95 de espera por llegada. Comprueba los pedidos a tiempo y la cola al cierre.'],['Coste por entrega','Suma la cuota del servicio, integración prorrateada, energía, espacio de espera, apoyo, daños y mantenimiento fuera de contrato. Divide por entregas correctas y puntuales. Usa el mismo periodo y evita duplicar gastos incluidos en la cuota.'],['Sensibilidad','Repite con turnos punta y valle. El tiempo liberado tiene valor comprobable si mejora otro trabajo o evita recursos. Faltan tarifas locales, turnos y costes de recuperación para estimar ahorro [4].']]:[['Comparison','Match shifts by demand, weight, distances, staffing and packing capacity. Compare median and 95th percentile wait per arrival. Check on-time orders and closing backlog.'],['Cost per delivery','Add the service fee, allocated integration, power, staging space, support, damage and maintenance outside the contract. Divide by correct, on-time receipts. Match periods and avoid costs already in the fee.'],['Sensitivity','Repeat for peak and quiet shifts. Released time has demonstrable value if other work improves or resources are avoided. Local fees, shift data and recovery costs are missing [4].']]),
 cap(l('Alternativas propuestas. No consta una comparación de las tres en este centro.','Proposed alternatives. A three-way comparison at this site is undocumented.')));
 section(l('Seguridad y datos','Safety and data'),l('Quién puede reanudar el trabajo','Who can restart the station?'),
 intro(l('La pila crea una segunda zona de entrega. Una evaluación local debe cubrir también el momento en que alguien entra a recuperar una caja. Las comprobaciones siguientes son propuestas para el responsable del centro.','The stack creates a second drop zone. A local assessment should include the moment a person enters to retrieve a tote. These are proposed checks for the site owner.')),
 list(es?[['Zona y carga','Evaluar caídas del humanoide, vuelco de la pila, atrapamiento en la cinta y cruces con robots móviles. Validar límites de peso y altura y el comportamiento sin espacio libre.'],['Parada y rescate','Un equipo cualificado debe validar la parada coordinada de los equipos, el aislamiento de energías antes de intervenir y el rearme autorizado con la zona despejada. Registrar responsable y tiempo de cada intervención.'],['Red y acceso','Comprobar el estado seguro ante pérdida de conexión con Arc y la conciliación de órdenes al volver. Exigir cuentas individuales, permisos mínimos, autorización temporal para soporte, registro de accesos y reversión de actualizaciones.'],['Privacidad','Inventariar imágenes, identificadores y destinos. Limitar conservación y acceso. Para el análisis usar códigos de trabajo sin nombres de empleados ni datos de compradores.'],['Otro país','Verificar disponibilidad y soporte locales, normas de maquinaria, prevención laboral y transferencias de datos antes de replicar la instalación.']]:[['Zone and load','Assess robot falls, stack collapse, conveyor pinch points and mobile robot crossings. Validate weight and height limits and behavior when staging space runs out.'],['Stop and rescue','Qualified staff should validate coordinated stops, energy isolation before intervention and authorized restart with a clear zone. Record ownership and duration for every intervention.'],['Network and access','Verify safe behavior if Arc disconnects and reconcile jobs on reconnection. Require individual accounts, least privilege, time-limited support access, audit logs and rollback for updates.'],['Privacy','Inventory images, identifiers and destinations. Limit retention and access. Use job codes without employee names or customer information for analysis.'],['New markets','Verify local availability, support, machinery rules, workplace requirements and data transfers before replicating the installation.']]),
 cap(l('Las fuentes no permiten certificar estas protecciones ni calcular una tasa de incidentes.','The sources cannot establish these safeguards or an incident rate.')));
 section(l('Aceptación','Acceptance'),l('Cuándo ampliar el despliegue','When to expand'),
 list(es?[['Antes','Operaciones y prevención deben acordar por escrito los turnos, la muestra, el coste máximo, la mejora mínima y los límites de daños, retrasos y ayuda.'],['Ensayo','Alternar métodos en bloques comparables. Incluir saturación y recuperaciones controladas. Comparar por turno, publicar las exclusiones y revisar las discrepancias con embalaje.'],['Decisión','Ampliar si se acredita la mejora pactada sin rebasar límites ni acumular atrasos. Ante riesgo grave, parar y revalidar. Ampliar la muestra si el resultado es incierto.']]:[['Before','Operations and safety leads should agree in writing on shifts, sample size, maximum cost, minimum gain and limits for damage, delays and assistance.'],['Trial','Alternate methods in comparable blocks. Include congestion and controlled recoveries. Compare by shift, disclose exclusions and check discrepancies with packing.'],['Decision','Expand if the agreed gain holds within limits without growing the backlog. Stop and revalidate on serious hazards. Extend sampling if inconclusive.']]),
 '<h3>'+l('Fuentes y alcance','Sources and scope')+'</h3>',
  '<div>'+sources.map(([pub,d,u,a,b],i)=>cap('['+(i+1)+'] <a href="'+u+'">'+pub+'</a> · '+l(a,b)+' · '+d)).join('')+'</div>',
 cap(l('Estados Unidos. Statesville y Lebanon son planes para 2027 [4, 7]. La cobertura de prensa no añade una medición independiente.','US sites. Statesville and Lebanon are plans for 2027 [4, 7]. Press coverage adds no independent measurement.')+' <a href="https://whyhumanoid.com'+record+'">'+l('Ficha del caso','Case record')+'</a>'),
 note(l('Dato decisivo','Decisive evidence'),l('En turnos comparables, ¿cuántas cajas acepta embalaje por hora programada y cuánta ayuda requiere cada cien encargos?','On matched shifts, how many totes does packing accept per scheduled hour, and how much help is needed per hundred jobs?')));
  const pdf=pdfPath(lang);
  const controls='<nav class="nv-actions" aria-label="'+l('Recursos del caso','Case resources')+'"><a lang="'+other+'" hreflang="'+other+'" href="'+casePaths[other]+'">'+l('Read in English','Leer en español')+'</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a><a href="/'+csvFile+'" download>'+l('Datos CSV','CSV data')+'</a><a href="#dg-7">'+l('Fuentes','Sources')+'</a></nav>';
  const body='<article class="nv" lang="'+lang+'">'+controls+sec.join('\n')+'<div class="nv-back"><a href="'+paths[lang]+'">'+l('Informes de despliegue','Deployment reports')+' →</a></div></article>';
  return {title:title+' · whyhumanoid',description,body};
}
