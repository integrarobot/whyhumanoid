// Figure 02 in the 2025 body shop pilot. Keep reported volumes separate from engineering requirements.
import { paths } from './offer.mjs';
export const casePaths={es:paths.es+'figure-spartanburg/',en:paths.en+'figure-spartanburg/'};
export const pdfPath=l=>'/assets/figure-spartanburg/bmw-'+l+'.pdf';
export const csvFile='assets/figure-spartanburg/bmw.csv';
export const record='/deployments/figure-bmw-spartanburg-2025/';
export const studyTitle={"es":"Cómo medir si un humanoide sigue el ritmo de la línea","en":"How to tell if a humanoid keeps up with the line"};
export const sources=[
  [
    "BMW Group",
    "2026-02-27",
    "https://newsroom.bmwgroup.com/global/bmw-group-to-deploy-humanoid-robots-in-production-in-germany-for-the-first-time",
    "Balance del piloto",
    "Pilot results"
  ],
  [
    "Figure",
    "2025-11-19",
    "https://www.figure.ai/news/production-at-bmw",
    "Requisitos y retirada",
    "Targets and retirement"
  ],
  [
    "BMW Group",
    "2026-06-25",
    "https://newsroom.bmwgroup.com/global/bmw-group-advances-the-use-of-physical-ai-in-production-with-figure-03-project-in-spartanburg",
    "Periodos de actividad",
    "Reporting periods"
  ],
  [
    "Figure",
    "2026-06-30",
    "https://www.figure.ai/news/f-03-at-bmw",
    "Otra tarea en la nave 52",
    "Separate Hall 52 task"
  ],
  [
    "BMW Group",
    "2026-09-21",
    "https://www.bmwgroup.com/en/news/general/2026/humanoid-robot-in-leipzig.html",
    "Protecciones en Spartanburg",
    "Spartanburg safeguards"
  ],
  [
    "ASSEMBLY",
    "2025-11-25",
    "https://www.assemblymag.com/articles/99678-humanoid-robots-complete-trial-project-at-bmw-assembly-plant",
    "Unidades y turnos",
    "Units and shifts"
  ],
  [
    "NIST",
    "2023-09",
    "https://csrc.nist.gov/pubs/sp/800/82/r3/final",
    "SP 800-82r3, seguridad industrial",
    "SP 800-82r3, OT security"
  ],
  [
    "OSHA",
    "2027-01-01",
    "https://www.osha.gov/otm/section-4-safety-hazards/chapter-4",
    "OTM IV.4 §VIII, consulta",
    "OTM IV.4 §VIII, accessed"
  ]
];
const cycle=84,load=37;
const rows=[
 [0,'operator','parts_moved','>',90000,'components','Total handled. Accepted quantity unknown'],
 [0,'operator','production_supported','>',30000,'X3 vehicles','Contribution to production'],
 [0,'operator','runtime','approximately',1250,'hours','Pilot total. No per-unit split'],
 [0,'operator','production_support','within',10,'months','Production support window'],
 [0,'operator','scheduled_shift','=',10,'hours','Monday through Friday. Not uptime'],
 [1,'vendor','deployment','=',11,'months','Deployment window'],
 [1,'vendor','daily_runtime_period','=',6,'months','Hardware review window'],
 [1,'vendor','runtime','at_least',1250,'hours','1250+ in the vendor account. Do not add to operator hours'],
 [1,'requirement','cycle_time','=',cycle,'seconds/cycle','Full cycle includes loading'],
 [1,'requirement','loading_time','=',load,'seconds/cycle','After the fixture door opens'],
 [1,'derived','other_time_budget','=',cycle-load,'seconds/cycle','84 minus 37. Not measured welding time'],
 [1,'definition','parts_per_load','=',3,'components/cycle','All three must be placed correctly'],
 [1,'target','correct_cycles','>',99,'percent/shift','All three parts correctly placed'],
 [1,'target','human_pauses_or_resets','=',0,'events/shift','Goal only'],
 [1,'vendor','leading_hardware_issue','reported','forearm','subsystem','No count or recovery time'],
 [5,'trade_press','robots','reported',2,'units','No independent per-unit log'],
 ...[['first_pass_rate','percent/shift'],['actual_cycle_p90','seconds/cycle'],['actual_interventions','events/shift'],['shifts_meeting_all_targets','shifts'],['recovery_time','minutes'],['accepted_loads','loads/scheduled hour'],['cost','currency/accepted load']].map(([m,u])=>[1,'unknown',m,'','',u,'Not quantified by shift in reviewed reports']),
 [3,'separate_demo','Figure_03','reported','sequencing','task','Hall 52 in 2026. Excluded from pilot metrics']
];
export function trialCsv(){
 return [['deployment_url','publisher','published','evidence','measure','operator','value','unit','scope','source_url'],
 ...rows.map(([i,...r])=>[i===3?'':'https://whyhumanoid.com'+record,sources[i][0],sources[i][1],...r,sources[i][2]])]
 .map(a=>a.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
}
const p=t=>'<p>'+t+'</p>',intro=t=>'<p class="nv-intro">'+t+'</p>',cap=t=>'<p class="nv-caption">'+t+'</p>';
const list=rs=>'<dl class="nv-list">'+rs.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>';
const note=(t,b)=>'<div class="nv-note"><h3>'+t+'</h3>'+p(b)+'</div>';

const flow=rs=>'<div class="nv-hero">'+rs.map(([a,b])=>'<div><strong>'+a+'</strong>'+b+'</div>').join('')+'</div>';

function timing(es,compact=false){
 return [[es?'Carga':compact?'Load&nbsp;':'Load',load,'#f0a23b'],[es?'Resto':'Other',cycle-load,'#eae6dd']].map(([name,value,color])=>
 '<div><span>'+name+'</span><svg aria-hidden="true" viewBox="0 0 84 9" preserveAspectRatio="none"><rect width="84" height="9" fill="#404448"/><rect width="'+value+'" height="9" fill="'+color+'"/></svg><strong>'+value+' s</strong></div>').join('');
}
export function caseTeaser(lang,version){
 const es=lang==='es', l=(a,b)=>es?a:b,pdf=pdfPath(lang);
 return '<aside class="nv-teaser" id="bmw" aria-labelledby="bmw-title"><div><p class="kicker">BMW · 2027-01-01</p><h2 id="bmw-title">'+studyTitle[lang]+'</h2>'+
 p(l('Figure 02 tenía que colocar tres piezas de chapa antes de la soldadura. ¿Qué tendría que registrar la planta para evaluar cada turno?','Figure 02 had to load three sheet-metal parts before welding. What would the plant need to record to evaluate each shift?'))+
 '<div class="svc-actions"><a class="svc-button" href="'+casePaths[lang]+'">'+l('Leer el caso de BMW','Read the BMW study')+' ↗</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a></div></div>'+
 '<div class="nv-spark"><span>'+l('Tiempo previsto · 84 s','Cycle budget · 84 s')+'</span>'+timing(es,true)+
 '<small>'+l('Requisito de Figure. El resto se calcula por diferencia.','Figure requirement. Other time is calculated by subtraction.')+'</small></div></aside>';
}
export function bmwArticle(lang,version){
 const es=lang==='es',other=es?'en':'es',l=(a,b)=>es?a:b;
 const title=studyTitle[lang],description=l('Qué hizo Figure 02 en la fábrica de BMW en Spartanburg en 2025 y cómo validar la carga de chapa antes de la soldadura.','What Figure 02 did at BMW Spartanburg in 2025 and how to assess sheet-metal loading before welding.');
 const sec=[];
 const section=(tag,h,...blocks)=>{
  const i=sec.length+1,level=i===1?'h1':'h2';
  sec.push('<section class="nv-chapter" id="bm-'+i+'"><p class="nv-tag">0'+i+' &nbsp; / &nbsp; '+tag+'</p><'+level+'>'+h+'</'+level+'>'+blocks.join('')+'</section>');
 };




 section(l('BMW · Spartanburg · 1 ene 2027','BMW · Spartanburg · 1 Jan 2027'),title,
 intro(l('En 2025, BMW probó Figure 02 en la línea de carrocerías de Spartanburg, en Carolina del Sur. Una carga correcta exigía colocar tres piezas de chapa. Si una quedaba mal, el ciclo completo fallaba la prueba de colocación [1, 2].','In 2025 BMW tested Figure 02 on the body shop line in Spartanburg, South Carolina. A correct load required three sheet-metal parts in position. One misplaced part failed the placement test for that entire cycle [1, 2].')),
 flow(es?[['&gt;90.000','Componentes movidos.'],['≈1.250 h','Tiempo de funcionamiento.'],['&gt;30.000','BMW X3 en cuya producción participó.']]:[['&gt;90,000','Components moved.'],['≈1,250 h','Operating time.'],['&gt;30,000','BMW X3s whose production the robot supported.']]),
 cap(l('Balance del operador [1]. Las horas son aproximadas. Las piezas y los vehículos son dos recuentos distintos con límites inferiores.','Operator totals [1]. Hours are approximate. Component and vehicle counts are distinct measures reported as lower bounds.')),
 p(l('El piloto llegó a trabajar en turnos de diez horas de lunes a viernes. BMW da el proyecto por concluido. Figure comunicó el regreso del equipo a su sede al retirar el modelo [1, 2, 3].','The pilot reached ten-hour shifts from Monday to Friday. BMW describes the project as completed. Figure reported the return of the equipment to headquarters as it retired the model [1, 2, 3].')),
 note(l('Decisión de compra','Purchase decision'),l('La experiencia justifica ensayar esta tarea en otra línea. Para dimensionar una compra falta conocer cuántas cargas se aceptan a tiempo por hora programada y qué ayuda necesitan.','This experience supports testing the task on another line. Sizing a purchase requires knowing how many loads pass on time per scheduled hour and how much help they need.')));
 section(l('Reparto del trabajo','Division of work'),l('Dónde termina la tarea del humanoide','Where the humanoid’s job ends'),
 intro(l('Antes, una persona recogía las piezas de un estante o contenedor y las situaba en el útil que las sujeta para soldar. Figure 02 asumió la carga. Los robots industriales de seis ejes soldaban las piezas y las pasaban a la línea principal [2].','An operator would pick parts from racks or bins and place them in a fixture that holds them for welding. Figure 02 took on loading. Six-axis industrial robots welded the parts and fed them to the main line [2].')),
 flow(es?[['01','Recoger la chapa en la zona de suministro.'],['02','Colocar las tres piezas en el útil de soldadura.'],['03','Otros robots sueldan y transfieren el conjunto.']]:[['01','Pick sheet metal from the supply area.'],['02','Position all three parts in the weld fixture.'],['03','Other robots weld and transfer the assembly.']]),
 list(es?[['Integración','BMW eligió un taller muy automatizado. Los vehículos de transporte ya abastecían gran parte de la línea. El humanoide se conectó mediante interfaces normalizadas al sistema de robótica de BMW [1, 5].'],['Precisión','Figure describe una maniobra de colocación de dos segundos con una tolerancia de cinco milímetros. Ese tiempo se refiere a la maniobra, no a toda la carga [2].'],['Apoyo','La puesta en marcha implicó a producción, logística, seguridad e informática. Se desconoce la dedicación posterior por turno a calibración, reposición, vigilancia y recuperación [1, 2].']]:[['Integration','BMW chose a highly automated shop. Transport robots already supplied much of the line. Standard interfaces connected the humanoid to BMW’s robotics system [1, 5].'],['Precision','Figure describes a two-second placement move with a five-millimetre tolerance. That interval covers one motion within the longer loading task [2].'],['Support','Commissioning involved production, logistics, safety and IT. Subsequent minutes per shift for calibration, replenishment, monitoring and recovery remain unknown [1, 2].']]),
 cap(l('El proceso describe responsabilidades. Las etapas no están dibujadas a escala temporal.','This diagram shows responsibilities. The steps are not scaled by duration.')));
 section(l('Requisitos publicados · Figure [2]','Published requirements · Figure [2]'),l('Dos relojes para un solo ciclo','Two clocks for one cycle'),
 intro(l('La apertura de la puerta del útil marca el inicio de la carga. Los 37 segundos previstos para cargar están dentro de los 84 del ciclo. Sumarlos contaría dos veces la misma fase.','Loading starts when the fixture door opens. The 37 seconds allowed for loading are part of the 84-second cycle. Adding them would count one phase twice.')),
 '<figure class="nv-time"><figcaption>'+l('Cada barra usa la misma escala de 84 segundos','Both bars use the same 84-second scale')+'</figcaption>'+timing(es)+'</figure>',
 cap(l('84 − 37 = 47 s. El resto del tiempo previsto no equivale por sí solo al tiempo de soldadura. Las barras representan requisitos, sin mediciones de duración real.','84 − 37 = 47 s. The remaining allowance does not establish how long welding took. The bars show requirements. Actual durations are unavailable.')),
 list(es?[['Colocación','El objetivo era superar el 99 % de ciclos con las tres piezas correctamente colocadas en cada turno. Falta precisar cómo contabilizó Figure los reintentos.'],['Intervención','El objetivo era que ninguna persona tuviese que pausar o reiniciar el robot durante el turno. Una corrección manual sin reinicio también consume trabajo y conviene registrarla aparte.']]:[['Placement','The goal was for more than 99% of cycles per shift to have all three parts correctly placed. Figure does not specify how retries were counted.'],['Intervention','The aim was zero human pauses or resets per shift. Manual corrections without a reset also require labour and deserve a separate count.']]),
 note(l('Qué dato pedir','Evidence to request'),l('Vincular en un mismo registro la apertura, la última pieza, la aceptación del útil y cualquier ayuda. Solo así se puede comprobar si el mismo ciclo fue correcto y puntual.','Link door opening, final placement, fixture acceptance and any assistance in one log. This shows whether the same cycle was both correct and on time.')));
 section(l('Ejemplo hipotético de whyhumanoid','Hypothetical example by whyhumanoid'),l('La media puede ocultar un turno fallido','A pooled rate can hide a missed shift target'),
 intro(l('Supongamos dos turnos con cien ciclos cada uno. El primero cumple el objetivo de colocación y el segundo se queda justo en el límite. Estas cifras son ilustrativas y ajenas al balance de BMW.','Consider two shifts of one hundred cycles each. The first clears the placement target and the second lands exactly on the threshold. This illustration uses invented counts, separate from BMW’s results.')),
 flow(es?[['100/100','Turno A. El 100 % supera el objetivo.'],['99/100','Turno B. El 99 % no lo supera.'],['99,5 %','Total. 199 aciertos en 200 ciclos.']]:[['100/100','Shift A. 100% clears the target.'],['99/100','Shift B. 99% misses the strict target.'],['99.5%','Pooled. 199 correct cycles out of 200.']]),
 p(l('Solo uno de los dos turnos supera el 99 %. Incluso en ese turno podría haberse necesitado un reinicio. Hay que cruzar las tres condiciones antes de declarar que se ha cumplido el compromiso.','Only one shift exceeds 99%. Even that shift might have needed a reset. Timing, placement and interventions must be checked together before declaring a pass.')),
 list(es?[['Ventanas distintas','BMW habla de diez meses de apoyo a producción. Figure describe once de despliegue y seis de funcionamiento diario en su revisión mecánica. El comunicado de junio recoge diez y once. Faltan fechas comunes para explicar la diferencia [1, 2, 3].'],['Unidades','ASSEMBLY cita dos robots [6]. No hay un desglose por equipo. Dividir los totales por dos, o las piezas movidas entre las horas publicadas, no da una tasa verificada de cargas aceptadas por robot.']]:[['Time windows','BMW reports ten months of production support. Figure describes an eleven-month deployment and six months of daily operation in its hardware review. The June release contains both ten and eleven. Aligned dates are missing [1, 2, 3].'],['Units','ASSEMBLY reports two robots [6]. There is no per-unit breakdown. Dividing totals by two or components moved by reported hours cannot establish accepted loads per robot.']]));

 section(l('Fiabilidad y coste','Reliability and cost'),l('Cuánto trabajo queda tras una parada','The work a stop leaves behind'),
 intro(l('Figure identifica el antebrazo como el punto de fallo de hardware más frecuente. Describe cambios en la electrónica de la muñeca del modelo siguiente. Faltan el número de fallos y los tiempos de reparación para cuantificar la mejora [2].','Figure identifies the forearm as the leading hardware failure point. It describes revised wrist electronics in the next model. Failure counts and repair times are missing, so the improvement cannot be quantified [2].')),
 list(es?[['Producción útil','Contar una sola vez cada carga aceptada a tiempo a la primera. Dividir por las horas programadas de la estación. Incluir en esas horas las esperas, la falta de material y las averías, con códigos de causa separados.'],['Recuperación','Medir desde la pérdida de producción hasta la siguiente carga válida. Registrar quién intervino en planta o a distancia, qué hizo y cuántos minutos dedicó. Distinguir retraso del puesto de parada efectiva de la línea.'],['Coste por carga','Sumar compra amortizada o alquiler, útil, integración, protecciones, personal, consumibles, energía, repuestos y pérdidas atribuibles sin duplicarlas. Dividir por las cargas aceptadas del mismo periodo.']]:[['Useful output','Count each on-time load accepted on the first attempt once. Divide by scheduled station hours. Keep waiting, material shortages and faults in those hours with separate cause codes.'],['Recovery','Measure from lost production to the next valid load. Record who intervened locally or remotely, what they did and their minutes. Distinguish a station delay from an actual line stoppage.'],['Cost per load','Include amortised purchase or rental, fixture, integration, safeguarding, labour, consumables, energy, spares and attributable losses without double-counting. Divide by accepted loads over the same period.']]),
 note(l('Alternativas','Alternatives'),l('Comparar el puesto manual y una solución fija con la misma mezcla de piezas, demanda y criterio de calidad. Sin costes ni horas de apoyo, el retorno económico queda abierto.','Compare the manual station and fixed automation at the same part mix, demand and quality standard. Costs and support hours are missing, leaving the financial return open.')));
 section(l('Seguridad y datos','Safety and data'),l('Qué verificar antes de volver a arrancar','What to verify before restarting'),
 intro(l('BMW menciona barreras y separaciones adicionales, además de mejoras de cobertura 5G [5]. No aporta aquí un registro de incidentes ni el detalle de las funciones de seguridad. Las comprobaciones siguientes son propuestas [7, 8].','BMW mentions additional barriers and partitions as well as improvements to 5G coverage [5]. The account gives neither incident logs nor detailed safety functions. The checks below are proposals [7, 8].')),
 list(es?[['Acceso','Evaluar golpes, cortes, caída del humanoide y atrapamiento en el útil. Personal competente debe validar resguardos, enclavamientos y aislamiento de energías antes de intervenir en la zona peligrosa.'],['Secuencia','Validar en condiciones controladas la respuesta ante una pieza desplazada, un fallo de comunicación y una apertura de protección. Exigir estado seguro y rearme autorizado sin movimiento inesperado.'],['Red industrial','Separar las redes de control y soporte. Limitar permisos y duración del acceso remoto. Registrar versiones y cambios. Probar actualizaciones y recuperación antes de habilitarlas en producción.'],['Privacidad','Identificar qué cámaras y registros captan personas, quién recibe los datos y cuándo se borran. Utilizar eventos de máquina sin identidad para calcular los tiempos cuando sea posible.']]:[['Access','Assess impacts, cuts, falls and fixture entrapment. Competent staff should validate guarding, interlocks and energy isolation before anyone enters a hazardous area to intervene.'],['Sequence','Check responses to a displaced part, lost communication and an opened guard in controlled conditions. Require a safe state and authorised reset without unexpected movement.'],['Control network','Separate control and support networks. Limit remote permissions and session duration. Log versions and changes. Test updates and recovery before production use.'],['Privacy','Identify which cameras and logs capture people, who receives data and when records are deleted. Use machine events without personal identifiers for timing where possible.']]),
 note(l('Criterio de parada','Stop rule'),l('Detener la prueba ante un fallo de protección, un acceso indebido o un movimiento inesperado. Investigar y volver a validar antes de reanudar. Registrar una parada de seguridad nunca debe penalizar al operario.','Stop for a safeguard failure, unauthorised access or unexpected movement. Investigate and revalidate before resuming. Never penalise an operator for recording a safety stop.')));
 section(l('Protocolo propuesto','Proposed protocol'),l('Cómo aceptar una prueba en otra fábrica','How to accept a trial at another plant'),
 list(es?[['Antes','Acordar referencias, variantes, límites de tiempo, tolerancias, coste máximo y proporción mínima de turnos válidos. Dimensionar la muestra con la variación histórica entre turnos.'],['Durante','Alternar turnos comparables por día, equipo y demanda. Vincular cada solicitud a su resultado, incluidos rechazos, reintentos y ciclos perdidos. Separar puesta en marcha y operación estable.'],['Decisión','Si se adoptan los objetivos de Figure, comprobar por turno tiempo, más del 99 % de colocaciones correctas y cero pausas o reinicios humanos. Exigir el mínimo de turnos acordado, coste admisible y seguridad validada. Si la incertidumbre entre turnos cambia la decisión, ampliar la muestra.']]:[['Before','Agree on baselines, variants, deadlines, tolerances, a cost ceiling and a minimum share of passing shifts. Size the trial using historical variation between shifts.'],['During','Alternate comparable shifts matched by day, team and demand. Link every request to its outcome, including rejects, retries and missed cycles. Separate commissioning from steady operation.'],['Decision','If adopting Figure’s targets, check timing, over 99% correct loads and zero human pauses or resets per shift. Require the agreed share of passing shifts, acceptable cost and validated safety. If between-shift uncertainty could change the decision, collect more shifts.']]),
 cap(l('En junio de 2026 Figure 03 demostró otra tarea, ordenar componentes en la nave 52 [3, 4]. Sus resultados corresponden a un proceso distinto.','In June 2026 Figure 03 demonstrated parts sequencing in Hall 52 [3, 4]. That work belongs to a different process.')+' <a href="https://whyhumanoid.com'+record+'">'+l('Ficha del piloto','Pilot record')+'</a>'),
 '<h3>'+l('Fuentes y alcance','Sources and scope')+'</h3>',
 '<div>'+sources.map(([pub,d,u,a,b],i)=>cap('['+(i+1)+'] <a href="'+u+'">'+pub+'</a> · '+l(a,b)+' · '+d)).join('')+'</div>');
  const pdf=pdfPath(lang);
  const controls='<nav class="nv-actions" aria-label="'+l('Recursos del caso','Case resources')+'"><a lang="'+other+'" hreflang="'+other+'" href="'+casePaths[other]+'">'+l('Read in English','Leer en español')+'</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a><a href="/'+csvFile+'" download>'+l('Datos CSV','CSV data')+'</a><a href="#bm-7">'+l('Fuentes','Sources')+'</a></nav>';
  const body='<article class="nv" lang="'+lang+'">'+controls+sec.join('\n')+'<div class="nv-back"><a href="'+paths[lang]+'">'+l('Informes de despliegue','Deployment reports')+' →</a></div></article>';
  return {title:title+' · whyhumanoid',description,body};
}
