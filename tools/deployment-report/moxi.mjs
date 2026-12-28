// CHLA programme. Source thresholds are preserved throughout. No estimated robot-hours.
import { paths } from './offer.mjs';
export const casePaths={es:paths.es+'moxi-chla/',en:paths.en+'moxi-chla/'};
export const pdfPath=l=>'/assets/moxi-chla/moxi-'+l+'.pdf';
export const csvFile='assets/moxi-chla/moxi.csv';
export const record='/deployments/diligent-moxi-chla/';
export const studyTitle={"es":"Cómo medir el tiempo que ahorra un robot en un hospital","en":"How to measure the time a hospital robot saves"};
export const sources=[
  [
    "CHLA · FloSheet, p. 5",
    "2023",
    "https://www.chla.org/sites/default/files/2023-04/CHLA-FloSheet-Spring-2023.pdf",
    "Piloto, rutas y formación (primavera de 2023)",
    "Pilot routes and training (spring 2023)"
  ],
  [
    "Children’s Hospital Association",
    "2023-03-01",
    "https://www.childrenshospitals.org/news/childrens-hospitals-today/2023/03/health-care-robots-staffing-strategy-of-the-future",
    "Primer balance de actividad",
    "Early activity figures"
  ],
  [
    "CHLA",
    "2023-06-07",
    "https://www.chla.org/blog/hospital-news/moxi-robot-delivering-meds-and-stealing-hearts",
    "Farmacia y experiencia de enfermería",
    "Pharmacy and nursing experience"
  ],
  [
    "CHLA",
    "2025-04-25",
    "https://www.chla.org/blog/experts/care-innovation/internal-innovation-challenge-encourages-culture-hospital-ingenuity",
    "Seguimiento del personal",
    "Staff follow-up"
  ],
  [
    "Diligent Robotics",
    "2026-08-17",
    "https://www.diligentrobots.com/blog/diligent-robotics-a-serve-robotics-company-begins-rolling-out-moxi-20",
    "Balance de CHLA y anuncio de Moxi 2.0",
    "CHLA update and Moxi 2.0 rollout"
  ]
];
const rows=[
 [2,'deliveries','gt',1400,'deliveries','cumulative','first two and a half months'],
 [2,'transport_time','reported',900,'staff hours','cumulative','first two and a half months'],
 [3,'deliveries','gt',2500,'deliveries','cumulative','just over four months'],
 [3,'fleet','reported',2,'robots','snapshot','reported in use'],
 [3,'recent_activity','range','25 to 30','deliveries/day','recent','observation window unspecified'],
 [3,'time_per_delivery','range','20 to 30','staff minutes/delivery','estimate','pharmacy chief estimate'],
 [5,'deliveries','gt',40000,'deliveries','cumulative','supplies and medication since launch'],
 [5,'transport_time','gt',16000,'staff hours','cumulative','transport avoided according to CHLA'],
 [5,'fleet','reported',3,'robots','snapshot','expansion date unknown'],
 ...[['on_time','deliveries/requests'],['human_assistance','minutes/shift'],['robot_exposure','robot hours'],['net_staff_time','staff minutes/shift'],['cost','USD/accepted delivery'],['custody_events','events/requests'],['generation_split','deliveries by version']].map(([m,u])=>[5,m,'unknown','',u,'programme','not established in reviewed evidence'])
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
const fmt=(n,es)=>n.toLocaleString(es?'de-DE':'en-US');
function plot(es,metric){
 const max=metric==='fleet'?3:40000;
 return rows.filter(r=>r[1]===metric).map(([id,,rel,v])=>{
 const date={2:'Mar 23',3:'Jun 23',5:es?'Ago 26':'Aug 26'}[id];
 return '<div><span>'+date+'</span><svg aria-hidden="true" viewBox="0 0 400 20" preserveAspectRatio="none"><rect width="400" height="20" fill="#34383d"/><rect width="'+(v/max*400).toFixed(2)+'" height="20" fill="#f0a23b"/></svg><strong>'+(rel==='gt'?'&gt;':'')+fmt(v,es)+'</strong></div>';
 }).join('');
}
const bars=(es,m,t,b)=>'<figure class="nv-time"><figcaption>'+t+'</figcaption>'+plot(es,m)+cap(b)+'</figure>';
export function caseTeaser(lang,version){
 const es=lang==='es', l=(a,b)=>es?a:b,pdf=pdfPath(lang);
 return '<aside class="nv-teaser" id="moxi" aria-labelledby="moxi-title"><div><p class="kicker">Moxi · Children’s Hospital Los Angeles · 2026-12-23</p><h2 id="moxi-title">'+studyTitle[lang]+'</h2>'+
 p(l('El hospital amplió su flota de dos a tres robots. ¿Cómo saber cuántos viajes a la farmacia se ahorra el personal en cada turno?','The hospital expanded its fleet from two robots to three. How many trips to the pharmacy can staff skip on each shift?'))+
 '<div class="svc-actions"><a class="svc-button" href="'+casePaths[lang]+'">'+l('Leer el caso de Moxi','Read the Moxi case')+' ↗</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a></div></div>'+
 '<div class="nv-spark"><span>'+l('Entregas acumuladas','Cumulative deliveries')+'</span>'+plot(es,'deliveries')+'<small>'+l('Mínimos publicados por Children’s Hospital Association, CHLA y Diligent.','Lower bounds published by Children’s Hospital Association, CHLA and Diligent.')+'</small></div></aside>';
}
// Web supplement. Keep the dated CHLA study, its seven chapters and its data downloads intact.
function hospitalComparison(es){
 const link=(url,label)=>'<a href="'+url+'">'+label+'</a>';
 const neenah=link('https://thedacare.org/news-and-events/thedacare-deploys-robots-to-enhance-patient-experience-and-support-care-teams/','ThedaCare');
 const la=link(sources[2][2],'Children’s Hospital Los Angeles');
 const chicago=link('https://news.nm.org/moxi-the-robot-delivers-valentines-and-medications-to-staff-at-northwestern-memorial-hospital/','Northwestern Medicine');
 const rows=es?[
  ['Duración del reparto',neenah+' (Neenah, 5 de abril de 2024) comunicó más de 1.200 entregas en las primeras seis semanas y una flota de dos robots. Los 20 minutos de media incluyen la recogida, el trayecto y la entrega. El personal puede solicitar el envío desde una tableta.'],
  ['Tiempo del personal',la+' (7 de junio de 2023) comunicó más de 2.500 entregas en algo más de cuatro meses. La responsable de farmacia estimó que el personal recuperaba entre 20 y 30 minutos por entrega de medicamentos.'],
  ['Pasos evitados',chicago+' (Chicago, 14 de febrero de 2023) describió cómo el personal cargaba los compartimentos de Moxi. Desde diciembre de 2022, Moxi había hecho más de 800 recados en Northwestern Memorial Hospital, que disponía de cuatro robots. El hospital estimó que farmacia y laboratorio se habían ahorrado más de 400.000 pasos.']
 ]:[
  ['Delivery time',neenah+' (Neenah, 5 April 2024) reported more than 1,200 deliveries in the first six weeks and a fleet of two robots. The 20-minute average included pickup, travel and drop-off. Staff could request a delivery on a tablet.'],
  ['Staff time',la+' (7 June 2023) reported more than 2,500 deliveries in just over four months. The chief pharmacy officer estimated that staff recovered 20 to 30 minutes per medication delivery.'],
  ['Steps avoided',chicago+' (Chicago, 14 February 2023) described staff loading Moxi’s compartments. Moxi had run more than 800 errands since December 2022 at Northwestern Memorial Hospital, which reported a fleet of four. The hospital estimated that pharmacy and laboratory staff had avoided more than 400,000 steps.']
 ];
 return '<aside class="nv-chapter" id="hospital-integration" aria-labelledby="hospital-comparison">'+
  '<p class="nv-tag">'+(es?'Ampliación web · 28 de diciembre de 2026':'Web supplement · 28 December 2026')+'</p>'+
  '<h2 id="hospital-comparison">'+(es?'Si Moxi tarda 20 minutos, ¿cuánto tiempo gana el equipo?':'If Moxi takes 20 minutes, how much time does the team gain?')+'</h2>'+
  intro(es?'Depende de quién habría hecho el viaje y qué otras tareas habría resuelto por el camino. Tres hospitales que utilizaron Moxi midieron cosas distintas.':'It depends on who would have made the trip and what else they would have done along the way. Three hospitals that used Moxi measured different things.')+
  list(rows)+
  p(es?'Multiplicar las entregas de Neenah por 20 minutos daría una estimación del tiempo de reparto del robot. Para medir el ahorro del personal hay que comparar los minutos de trabajo por pedido con el procedimiento anterior. En ambos casos hay que incluir la preparación, la recepción y las incidencias.':'Multiplying the Neenah delivery count by 20 minutes would estimate the robot’s delivery time. To measure staff time saved, compare staff minutes per order with the previous routine. Count preparation, receipt and time spent resolving problems in both cases.')+
  note(es?'Qué pedir al proveedor o al integrador antes de un piloto':'What to ask a supplier or integrator before a pilot',
   es?'Acuerda con el equipo del hospital una prueba en la misma ruta de farmacia durante dos turnos comparables, uno con robot y otro sin él. Registra cada solicitud, quién abre la puerta si falla el acceso, los minutos de cada persona y las entregas a tiempo. Incluye los viajes que el personal tenga que terminar.':'Agree with the hospital team on two comparable shifts on the same pharmacy route, one with the robot and one without. Log every request, who opens the door if access fails, each person’s time and whether the delivery arrives on time. Include trips that staff have to finish.')+
  cap(es?'Los tres hospitales describen uso real en esas fechas. Estos datos no permiten saber qué integrador independiente intervino, si lo hubo, ni cuántas entregas siguen haciendo hoy.':'All three hospitals reported actual use at the time. These figures leave open which independent integrator, if any, took part and how many deliveries the robots make today.')+'</aside>';
}
export function moxiArticle(lang,version){
 const es=lang==='es',other=es?'en':'es',l=(a,b)=>es?a:b;
 const title=studyTitle[lang],description=l('Qué tiempo recupera el personal cuando Moxi transporta medicamentos en el Hospital Infantil de Los Ángeles y cómo medir la ayuda que necesita el robot.','What staff gain when Moxi transports medication at Children’s Hospital Los Angeles and how to measure the work staff still do on each shift.');
 const sec=[];
 const section=(tag,h,...blocks)=>{
  const i=sec.length+1,level=i===1?'h1':'h2';
  sec.push('<section class="nv-chapter" id="mx-'+i+'"><p class="nv-tag">0'+i+' &nbsp; / &nbsp; '+tag+'</p><'+level+'>'+h+'</'+level+'>'+blocks.join('')+'</section>');
 };
 section('Moxi · Children’s Hospital Los Angeles · 2026-12-23',title,
 intro(l('Danica Ryan, enfermera de la unidad de infusión, bajaba varias veces al día a buscar medicamentos. Cuando Moxi empezó a llevarlos, pudo pasar más tiempo en la planta con sus pacientes, según explicó al hospital [3].','Danica Ryan, an infusion nurse, used to go down to the pharmacy several times a day. Once Moxi brought medication to her unit, she could spend more time on the floor with patients, she told the hospital [3].')),
 bars(es,'deliveries',l('Entregas acumuladas comunicadas por el hospital','Cumulative deliveries reported by the hospital'),l('Las barras terminan en el mínimo publicado en cada fecha [2, 3, 5]. El símbolo > indica que el total fue mayor. Las fechas son de publicación y los periodos se solapan.','Bars end at the published lower bound [2, 3, 5]. The > sign means the actual count was higher. Dates refer to publication. The periods overlap.')),
 p(l('Children’s Hospital Los Angeles (CHLA) empezó a utilizar Moxi en diciembre de 2022. En agosto de 2026, Omkar Kulkarni, responsable de innovación del hospital, atribuyó al programa más de 40.000 entregas y más de 16.000 horas que el personal habría dedicado a transportar medicamentos y suministros [5].','Children’s Hospital Los Angeles (CHLA) started using Moxi in December 2022. In August 2026, hospital innovation chief Omkar Kulkarni credited the programme with over 40,000 deliveries and more than 16,000 hours staff would otherwise have spent transporting supplies and medication [5].')),
 note(l('Qué significa para otro hospital','What this means for another hospital'),l('CHLA documenta un servicio habitual. Para decidir si merece la pena ampliarlo a otra planta, conviene identificar los desplazamientos que realmente desaparecen y cuánto trabajo exige cada entrega en ambos extremos.','CHLA documents routine use. Before expanding to another ward, identify the trips staff can actually skip and measure the work each handoff requires at both ends.')),
 cap(l('Análisis de fuentes públicas a 23 de diciembre de 2026. Sin acceso a registros internos.','Public evidence reviewed through 23 December 2026. Internal logs were unavailable.')));
 section(l('Diseño del servicio','Service design'),l('Cómo elegir las primeras rutas','Choosing the first routes'),
 intro(l('Farmacia pidió a enfermería que identificara las unidades más alejadas. El hospital eligió el centro de infusión y Duque 5 para la prueba [1]. La distancia daba margen para ahorrar tiempo.','Pharmacy asked nursing leaders to identify the most distant units. They chose the Infusion Center and Duque 5 for the trial [1]. Long walks offered room to save time.')),
 cards(es?[['01 · Farmacia','Preparar el pedido, identificar el envío y dejar constancia de la salida.'],['02 · Recorrido','Moxi transporta la carga en un compartimento cerrado y puede pulsar el botón del ascensor.'],['03 · Destino','Identificar a quien recibe, confirmar la entrega y avisar si algo falla.']]:[['01 · Pharmacy','Prepare the order, identify the shipment and record dispatch.'],['02 · Journey','Moxi carries the load in a locked compartment and can press elevator buttons.'],['03 · Destination','Identify the recipient, confirm receipt and flag exceptions.']]),
 cap(l('El tramo central está descrito por CHLA. Los controles de salida y recepción son requisitos propuestos. Las fuentes no detallan quién carga o descarga cada envío.','CHLA describes the middle leg. Dispatch and receipt controls are proposed requirements. The sources do not specify who loads or unloads each shipment.')),
 list(es?[['Preparación','Enfermeras de varias unidades ayudaron a trazar rutas. El equipo de formación coordinó la instrucción y pidió a Diligent vídeos específicos para enfermería [1].'],['Durante el turno','Farmacia indicó que las entregas continuaban durante los descansos. El tiempo recuperado permitía atender nuevos pedidos y preparar medicamentos [2, 3].'],['Límites','La robotización del trayecto deja en manos del equipo clínico la preparación y la atención al paciente. Faltan los tiempos de carga, espera, asistencia remota y recuperación de envíos.']]:[['Setup','Nurses from multiple units helped map routes. Nursing educators coordinated training and requested nursing-specific videos from Diligent [1].'],['On shift','Pharmacy reported deliveries continued during breaks. Recovered time helped staff fill new orders and prepare medication [2, 3].'],['Limits','The robot handles transport. Clinical staff retain responsibility for preparation and patient care. Time spent loading, waiting, providing remote assistance and retrieving shipments remains unknown.']]),
 p(l('Una ruta corta con muchas interrupciones podría ser más valiosa que una larga que el personal recorre de todos modos. Para distinguirlas, registrar el motivo de cada viaje antes de automatizarlo.','A short route that interrupts staff frequently may be worth more than a long one they walk anyway. Record why each trip happens before automating it.')));
 section(l('Evidencia por periodo','Evidence by period'),l('Cómo cambia la interpretación al crecer la flota','How fleet growth changes the interpretation'),
 bars(es,'fleet',l('Robots en el hospital en los dos balances','Robot counts in two hospital updates'),l('Dos robots en junio de 2023 [3]. Tres según el balance de agosto de 2026 [5]. Se desconoce cuándo se incorporó el tercero.','Two in June 2023 [3]. Three by the August 2026 update [5]. The date of the third robot’s arrival is unknown.')),
 list(es?[['Marzo de 2023','La asociación de hospitales infantiles publicó más de 1.400 entregas y 900 horas de trabajo ahorradas en dos meses y medio [2]. El mismo artículo recoge un corte anterior de dos meses.'],['Junio de 2023','CHLA comunicó más de 2.500 entregas en algo más de cuatro meses. También mencionó entre 25 y 30 entregas diarias recientes, sin precisar durante cuántos días [3].'],['Abril de 2025','Una profesional del hospital describió a Moxi como parte habitual del trabajo. Este testimonio acredita continuidad de uso, sin aportar una serie de actividad [4].'],['Agosto de 2026','Diligent incluyó a CHLA en el anuncio de Moxi 2.0. El hospital dio resultados desde la llegada de Moxi. Sin fecha de cambio local ni viajes por versión, la contribución de 2.0 queda abierta [5].']]:[['March 2023','Children’s Hospital Association reported over 1,400 deliveries and 900 staff hours saved in two and a half months [2]. The same story includes an earlier two-month snapshot.'],['June 2023','CHLA reported over 2,500 deliveries in just over four months. It also described a recent pace of 25 to 30 deliveries a day without specifying the number of days [3].'],['April 2025','A hospital staff member described Moxi as part of routine work. This supports continued use but supplies no activity series [4].'],['August 2026','Diligent named CHLA in its Moxi 2.0 announcement. The hospital reported results since Moxi arrived. Without a local changeover date or trips by version, the contribution of 2.0 remains open [5].']]),
 note(l('Dos divisiones que inducen a error','Two misleading calculations'),l('Dividir todas las entregas entre los tres robots actuales atribuiría trabajo al tercero antes de su llegada. Dividir dos mínimos publicados tampoco permite conocer el promedio de minutos por entrega.','Dividing every delivery by the final fleet of three assigns work to the third robot before it arrived. Dividing two reported lower bounds cannot establish average minutes per delivery either.')));
 section(l('Tiempo y fiabilidad','Time and reliability'),l('Qué parte del desplazamiento desaparece','Which trips actually disappear?'),
 intro(l('La responsable de farmacia estimó que se recuperaban entre 20 y 30 minutos por entrega [2, 3]. Para aplicar esa estimación a otra planta habría que saber cuántas gestiones se hacían en cada viaje.','The pharmacy chief estimated a saving of 20 to 30 minutes per delivery [2, 3]. Applying that estimate elsewhere requires knowing how many errands staff combined on each trip.')),
 cards(es?[['Viaje exclusivo','Si desaparece el viaje entero, medir todos los minutos de desplazamiento evitados.'],['Viaje compartido','Si hay que bajar igualmente, contar solo el desvío que desaparece. Puede ser cero.'],['Viaje repetido','Si alguien termina el reparto, conservar la solicitud original y sumar su tiempo de intervención.']]:[['Dedicated trip','If the entire trip disappears, count all the walking time avoided.'],['Shared trip','If staff still have to go downstairs, count only the detour they avoid. This could be zero.'],['Recovery trip','If a person finishes the delivery, retain the original request and include their intervention time.']]),
 cap(l('Tres escenarios propuestos para evaluar otra unidad. CHLA no publica su frecuencia.','Three scenarios for a new ward evaluation. CHLA does not publish their frequency.')),
 list(es?[['Tiempo neto','Comparar minutos de personal por turno para resolver las mismas solicitudes con y sin robot. Incluir preparación, carga, espera que impide trabajar, recepción, incidencias y viajes manuales. Evitar contar dos veces el mismo minuto de una persona.'],['Fiabilidad','Dividir entregas correctas, íntegras, puntuales y confirmadas entre todas las solicitudes elegibles. Incluir las rechazadas, fallidas y desviadas a personal. Mostrar también cuántas terminaron sin ayuda imprevista.'],['Distribución','Separar rutas, turnos y urgencia. Registrar mediana y percentil 95 desde la solicitud hasta la recepción. Mostrar aparte las entregas sin confirmar y los retrasos críticos.']]:[['Net time','Compare staff minutes per shift to fulfil the same requests with and without a robot. Include preparation, loading, blocking waits, receipt, exceptions and manual trips. Count each person’s minute only once.'],['Reliability','Divide correct, intact, on-time and confirmed deliveries by all eligible requests. Include rejected, failed and manually reassigned work in the denominator. Report completions without unplanned help separately.'],['Distribution','Separate routes, shifts and urgency. Record the median and 95th percentile from request to receipt. Report unconfirmed deliveries and critical delays separately.']]),
 p(l('Sin el registro de solicitudes y tiempos por turno no se puede estimar una tasa de éxito ni su incertidumbre.','Without request and shift logs, the success rate and its uncertainty remain unknown.')));
 section(l('Economía y decisión','Economics and decision'),l('Cuándo compensa ampliar el servicio','When is expansion worth the cost?'),
 intro(l('Una hora recuperada puede servir para preparar pedidos pendientes. Para convertirla en ahorro de caja hay que identificar un gasto que el hospital haya dejado de pagar.','An hour of staff time might clear a queue of orders. To count cash savings, identify an expense the hospital actually stopped paying.')),
 list(es?[['Comparación','Usar el mismo volumen, plazo y mezcla de pedidos para comparar el servicio actual, una ronda humana agrupada y un reparto con Moxi. Incluir los pedidos que siguen requiriendo un mensajero.'],['Coste completo','Sumar por periodo la cuota o amortización, integración con puertas y ascensores, formación, soporte, energía, conectividad, mantenimiento y minutos de personal por función. Repartir los costes comunes con una regla acordada.'],['Unidad de compra','Dividir el coste total de cada opción entre sus entregas aceptadas en plazo. Los reintentos consumen recursos sin generar otra entrega. Comparar además las solicitudes pendientes al cierre.'],['Sensibilidad','Repetir el cálculo por turno con la demanda y el tiempo de asistencia observados en días tranquilos y de máxima carga. Si se ahorran viajes solo durante el día, estudiar una cobertura nocturna distinta.']]:[['Comparison','Use the same volume, deadlines and order mix to compare current service, a batched human round and Moxi delivery. Include requests that still need a courier.'],['Full cost','Add lease or depreciation, door and elevator integration, training, support, energy, connectivity, maintenance and staff minutes by role for each period. Agree how to allocate shared costs.'],['Purchase unit','Divide total cost for each option by deliveries accepted on time. Retries consume resources without creating another delivery. Compare outstanding requests at shift end as well.'],['Sensitivity','Repeat by shift using observed demand and assistance time on quiet and peak days. If only daytime trips disappear, evaluate a different overnight service.']]),
 note(l('Qué precio se puede justificar','What price can the service support?'),l('Para mantener el presupuesto, la cuota máxima sería el gasto evitable de la alternativa menos los demás costes nuevos durante el mismo periodo. CHLA no publica en estas fuentes su contrato, el coste por entrega ni el gasto evitado. El retorno sigue abierto.','To stay within budget, the maximum fee equals avoidable spending on the alternative less all other new costs over the same period. These sources give no CHLA contract price, cost per delivery or avoided expenditure. Return on investment remains unknown.')));
 section(l('Seguridad y datos','Safety and data'),l('Qué comprobar antes de transportar medicación','Checks before moving medication'),
 intro(l('CHLA describe un compartimento cerrado y un robot que se detiene o rodea obstáculos en los pasillos [1]. Para aceptar una ruta nueva proponemos pruebas con carga simulada y supervisión del hospital.','CHLA describes a locked compartment and a robot that stops or moves around obstacles in corridors [1]. For new routes we propose supervised hospital tests with dummy loads.')),
 list(es?[['Circulación','El responsable de seguridad comprueba pasos estrechos, puertas, ascensores y prioridad de camillas. Ensayar parada y reinicio autorizado con la ruta despejada. Registrar contactos, bloqueos y cuasiaccidentes por hora de exposición.'],['Custodia','Farmacia identifica origen, destino y persona autorizada. Probar envío equivocado, acceso denegado y recepción tardía. Si falta confirmación, inmovilizar la carga, avisar al responsable y activar el procedimiento de recuperación del hospital.'],['Continuidad','Simular batería baja, pérdida de red y ascensor indisponible. Verificar el estado seguro, la alarma al personal y el relevo manual dentro del plazo. Registrar toda intervención local o remota.'],['Ciberseguridad','Informática revisa cuentas individuales, mínimos permisos, segmentación de red y registro de accesos del proveedor. Acordar aprobación, prueba y reversión de actualizaciones y repetir la validación tras cada cambio relevante.'],['Privacidad','Inventariar imágenes, identificadores y telemetría, su destino y los plazos de borrado. Limitar el acceso remoto por sesión. Excluir datos de pacientes de la evaluación y exigir autorización independiente para reutilizar imágenes.']]:[['Movement','The safety lead checks narrow passages, doors, elevators and stretcher priority. Test stopping and authorised restart with the path clear. Log contacts, blockages and near misses per exposure hour.'],['Custody','Pharmacy identifies the sender, destination and authorised recipient. Test misrouting, denied access and late receipt. If confirmation is missing, secure the load, alert the owner and start hospital recovery procedures.'],['Continuity','Simulate low battery, lost connectivity and an unavailable elevator. Verify safe state, staff notification and manual takeover within the deadline. Log every local or remote intervention.'],['Cybersecurity','IT reviews individual accounts, least privilege, network segmentation and vendor access logs. Agree on update approval, testing and rollback. Revalidate after material changes.'],['Privacy','Inventory imagery, identifiers and telemetry, their destinations and deletion periods. Limit remote access by session. Keep patient data out of evaluation records and require separate authorisation to reuse images.']]),
 cap(l('Propuestas de evaluación de whyhumanoid. Se desconoce la configuración local de estos controles, la frecuencia de incidentes y qué datos salen del hospital.','Proposed evaluations by whyhumanoid. The local configuration of these controls, incident frequency and data leaving the hospital remain unknown.')));
 section(l('Protocolo propuesto','Proposed protocol'),l('Cómo decidir si se acepta una ruta','Accepting a new route'),
 list(es?[['Antes de empezar','Farmacia y enfermería fijan rutas, cargas permitidas, plazos por prioridad, mejora mínima de tiempo y coste máximo. Acordar la muestra por turnos según la variación inicial. Mantener el circuito habitual para urgencias excluidas.'],['Durante la prueba','Alternar por sorteo bloques de turnos comparables con y sin robot. Registrar cada solicitud elegible con un código anónimo, ruta, versión, espera, asistencia, resultado y excepción. Incluir noches y fines de semana.'],['Decisión','Ampliar solo si el ahorro supera el mínimo acordado, se mantienen puntualidad y calidad y se respeta el límite de coste. Estimar la incertidumbre por bloques de turnos. Si faltan datos, prolongar la evaluación. Ante una pérdida de custodia o un peligro grave, parar la ruta y revalidarla antes de volver.']]:[['Before launch','Pharmacy and nursing set routes, permitted loads, deadlines by priority, minimum time gain and cost ceiling. Size the shift sample from baseline variation. Keep excluded urgent requests on the usual pathway.'],['During testing','Randomly alternate comparable shift blocks with and without the robot. Record each eligible request with an anonymous code, route, version, wait, help, outcome and exception. Include nights and weekends.'],['Decision','Expand only if time savings exceed the agreed minimum, timeliness and quality hold and cost stays within budget. Estimate uncertainty by shift block. Extend an inconclusive trial. Stop and revalidate the route after any custody breach or serious hazard.']]),
 '<h3>'+l('Fuentes y alcance','Sources and scope')+'</h3>',
 '<div>'+sources.map(([pub,d,u,a,b],i)=>cap('['+(i+1)+'] <a href="'+u+'">'+pub+' · '+d+'</a> · '+l(a,b))).join('')+'</div>',
 cap(l('Las fuentes pueden recoger los mismos testimonios. El balance de 2026 procede del hospital y se publicó en una comunicación del fabricante.','Sources can repeat testimony. The hospital supplied the 2026 figures in a vendor announcement.')+' <a href="https://whyhumanoid.com'+record+'">'+l('Ficha del despliegue','Deployment record')+'</a>'),
 note(l('La pregunta para el siguiente turno','The next shift'),l('¿Cuántos minutos recuperó cada profesional después de contar esperas, ayuda y desplazamientos que siguió haciendo?','How many minutes did each staff member recover after accounting for waits, assistance and trips they still made?')));
  const pdf=pdfPath(lang);
  const controls='<nav class="nv-actions" aria-label="'+l('Recursos del caso','Case resources')+'"><a lang="'+other+'" hreflang="'+other+'" href="'+casePaths[other]+'">'+l('Read in English','Leer en español')+'</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a><a href="/'+csvFile+'" download>'+l('Datos CSV','CSV data')+'</a><a href="#mx-7">'+l('Fuentes','Sources')+'</a><a href="#hospital-integration">'+l('Comparar tres hospitales','Compare three hospitals')+'</a></nav>';
  const body='<article class="nv" lang="'+lang+'">'+controls+sec.join('\n')+hospitalComparison(es)+'<div class="nv-back"><a href="'+paths[lang]+'">'+l('Informes de despliegue','Deployment reports')+' →</a></div></article>';
  return {title:title+' · whyhumanoid',description,body};
}
