// One hospital trial. The office study tests a comparison method in a different population.
import { paths } from './offer.mjs';
export const casePaths={es:paths.es+'pepper-brussels/',en:paths.en+'pepper-brussels/'};
export const pdfPath=l=>'/assets/pepper-brussels/pepper-'+l+'.pdf';
export const csvFile='assets/pepper-brussels/pepper.csv';
export const record='/deployments/pepper-uz-brussel/';
export const studyTitle={"es":"Cómo saber si hace falta un robot en recepción","en":"How to tell if a reception desk needs a robot"};
export const sources=[
  [
    "UZ Brussel",
    "2020-05-26",
    "https://uz-brussel.prezly.com/uz-brussel-test-sociale-robot-uit-in-de-strijd-tegen-covid-19",
    "Prueba y financiación",
    "Trial and funding"
  ],
  [
    "Vrije Universiteit Brussel",
    "2020-05-27",
    "https://www.vub.be/nl/nieuws/uz-brussel-test-sociale-robot-uit-in-de-strijd-tegen-covid-1",
    "Programación y supervisión",
    "Programming and supervision"
  ],
  [
    "CEDIMED Brussels",
    "2025-08-27",
    "https://cedimed.brussels/en/news/Robot2025",
    "Otro robot en urgencias",
    "Separate emergency department robot"
  ],
  [
    "Wolter et al.",
    "2020",
    "https://research.vu.nl/ws/portalfiles/portal/130176742/Wolter2020_Chapter_AStudyOnAutomatedReceptionistsInARealWorldScenario.pdf",
    "Recepción en una empresa",
    "Corporate reception study"
  ],
  [
    "NIST",
    "2020-05",
    "https://csrc.nist.gov/pubs/ir/8259/a/final",
    "IR 8259A, seguridad de dispositivos",
    "IR 8259A, device security"
  ]
];
const visitors=46,completed=43;
const rows=[
 [0,'hospital','reported','pepper_units',1,'robots','Trial launch in May 2020'],
 [0,'hospital','reported','spoken_languages',2,'languages','Dutch and French'],
 [1,'hospital','reported','message_channels', 'speech, gestures, chest display','modalities','Contactless reminders before registration'],
 [0,'hospital','planned','supervision','close','human oversight','Introductory period. No staffing figure'],
 ...['temperature_measurement','mask_check','wayfinding'].map(m=>[0,'hospital','proposed',m,'','capability','Possible expansion only']),
 ...[['arrivals','people'],['repeat_explanations','events'],['staff_work','person-minutes/100 arrivals'],['help_wait_p90','minutes'],['comprehension','percent of respondents'],['incidents','events'],['cost','EUR/100 arrivals']].map(([m,u])=>[0,'hospital','unknown',m,'',u,'Not quantified by UZ Brussel in its announcement']),
 [2,'separate_emergency_trial','context','developer','Deduco','organisation','Not Pepper reception follow-up'],
 [3,'office_only','reported','participants',visitors,'people','Wolter et al. section 4. Both setups combined'],
 [3,'office_only','reported','completed',completed,'people','Wolter et al. section 4. Both setups combined'],
 [3,'office_only','calculated','completion_rate',+(100*completed/visitors).toFixed(2),'percent','43 divided by 46 times 100. Not hospital data'],
 [4,'device_guidance','reference','baseline','NIST IR 8259A','document','Design reference only. Compliance unknown']
];
export function trialCsv(){
 return [['deployment_url','publisher','published','setting','status','measure','value','unit','scope','source_url'],
 ...rows.map(([i,...r])=>[r[0]==='hospital'?'https://whyhumanoid.com'+record:'',sources[i][0],sources[i][1],...r,sources[i][2]])]
 .map(a=>a.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
}
const p=t=>'<p>'+t+'</p>',intro=t=>'<p class="nv-intro">'+t+'</p>',cap=t=>'<p class="nv-caption">'+t+'</p>';
const list=rs=>'<dl class="nv-list">'+rs.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>';
const note=(t,b)=>'<div class="nv-note"><h3>'+t+'</h3>'+p(b)+'</div>';

const flow=rs=>'<div class="nv-hero">'+rs.map(([a,b])=>'<div><strong>'+a+'</strong>'+b+'</div>').join('')+'</div>';
function dots(){
 return '<svg viewBox="0 0 300 150" aria-hidden="true">'+Array.from({length:visitors},(_,i)=>
  '<circle cx="'+(15+i%10*30)+'" cy="'+(15+30*Math.floor(i/10))+'" r="10" fill="'+(i<completed?'#f0a23b':'none')+'" stroke="'+(i<completed?'#f0a23b':'#eae6dd')+'" stroke-width="2"/>').join('')+'</svg>';
}
export function caseTeaser(lang,version){
 const es=lang==='es', l=(a,b)=>es?a:b,pdf=pdfPath(lang);
 return '<aside class="nv-teaser" id="pepper" aria-labelledby="pepper-title"><div><p class="kicker">Pepper · 2026-12-31</p><h2 id="pepper-title">'+studyTitle[lang]+'</h2>'+
 p(l('El UZ Brussel probó un humanoide bilingüe. ¿Cómo averiguar si deja más tiempo para atender a quien necesita ayuda?','UZ Brussel tested a bilingual humanoid. How could a buyer tell if it freed up time for people who needed help?'))+
 '<div class="svc-actions"><a class="svc-button" href="'+casePaths[lang]+'">'+l('Leer el caso de Pepper','Read the Pepper study')+' ↗</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a></div></div>'+
 '<div class="nv-spark"><span>'+l('Tres opciones para comparar','Three options to compare')+'</span>'+
 [l('Recepción habitual','Usual reception'),l('Pantalla con audio','Screen with audio'),l('Humanoide','Humanoid')].map((x,i)=>'<div><strong>0'+(i+1)+'</strong><span>'+x+'</span></div>').join('')+
 '<small>'+l('Propuesta de whyhumanoid. En las tres se mantiene el acceso directo al personal.','Proposed by whyhumanoid. All three keep staff directly accessible.')+'</small></div></aside>';
}
export function pepperArticle(lang,version){
 const es=lang==='es',other=es?'en':'es',l=(a,b)=>es?a:b;
 const title=studyTitle[lang],description=l('Qué probó el UZ Brussel con Pepper en 2020 y cómo comparar la espera, la comprensión y el trabajo con una pantalla o un humanoide.','What UZ Brussel tested with Pepper in 2020 and how to compare waiting times, understanding and staff workload with a screen or a humanoid.');
 const sec=[];
 const section=(tag,h,...blocks)=>{
  const i=sec.length+1,level=i===1?'h1':'h2';
  sec.push('<section class="nv-chapter" id="pp-'+i+'"><p class="nv-tag">0'+i+' &nbsp; / &nbsp; '+tag+'</p><'+level+'>'+h+'</'+level+'>'+blocks.join('')+'</section>');
 };



 section(l('UZ Brussel · Bélgica · 31 dic 2026','UZ Brussel · Belgium · 31 Dec 2026'),title,
 intro(l('En mayo de 2020, Pepper daba indicaciones antes de que el paciente llegase al mostrador. En el pecho llevaba una pantalla. ¿Cuánto cambiaría el resultado si solo dejásemos la pantalla y el audio?','In May 2020, Pepper gave reminders before outpatients reached the desk. A screen sat on its chest. How much would change if the hospital kept just the screen and audio?')),
 flow(es?[['1','Humanoide facilitado por BruBotics.'],['2','Idiomas, neerlandés y francés.'],['2020','Prueba anunciada el 26 de mayo.']]:[['1','Humanoid supplied by BruBotics.'],['2','Languages, Dutch and French.'],['2020','Trial announced on 26 May.']]),
 p(l('Al reanudar las consultas no urgentes, el hospital universitario de Bruselas quería recordar las medidas frente a la COVID-19. El personal repetía las explicaciones. El objetivo era que pudiese dedicar más tiempo a las personas que necesitaban ayuda [1].','As non-urgent appointments resumed, the university hospital in Brussels needed to repeat COVID-19 precautions. Reception staff handled that work. The hospital wanted them to spend more time with people who needed help [1].')),
 note(l('Qué permite decidir la prueba','What the trial supports'),l('Hay base para ensayar el reparto del trabajo en una recepción. Faltan datos de espera, comprensión y coste que justifiquen comprar más unidades. No hemos podido verificar el uso habitual posterior.','The evidence supports testing how to divide reception work. A purchase decision still needs waiting time, understanding and cost data. We could not verify subsequent routine use.')),
 cap(l('Fecha de revisión, 31 de diciembre de 2026. El año de la prueba es 2020. Los gráficos de evaluación que siguen son propuestas de whyhumanoid.','Reviewed on 31 December 2026. The hospital trial dates to 2020. The proposed evaluation diagrams are by whyhumanoid.')));
 section(l('Proceso · Fuentes 1 y 2','Workflow · Sources 1 and 2'),l('Qué parte del trabajo asumía Pepper','Where Pepper fitted into the visit'),
 intro(l('Los ingenieros de BruBotics, de la Vrije Universiteit Brussel, programaron el Pepper de SoftBank Robotics para dirigirse a quienes se acercaban. El registro seguía en el mostrador.','BruBotics engineers at Vrije Universiteit Brussel programmed the SoftBank Robotics Pepper to address people as they approached. Registration stayed at the desk.')),
 flow(es?[['01','Llegada de la persona que acude a consulta.'],['02','Saludo, explicación oral, gestos y dibujos.'],['03','Registro y atención personal en el mostrador.']]:[['01','An outpatient arrives for an appointment.'],['02','Greeting, spoken reminder, gestures and pictures.'],['03','Registration and personal support at the desk.']]),
 list(es?[['Accesibilidad','El hospital pensó en quienes oían con dificultad. Podían seguir el mensaje en la pantalla sin tocarla. Falta saber quién pudo leerlo y entenderlo a tiempo.'],['Supervisión','El equipo preveía vigilar de cerca al robot al principio. Se desconocen los minutos de vigilancia, la selección de idioma, las intervenciones y la versión exacta del sistema.'],['Ampliaciones','Medir la temperatura, comprobar el uso de mascarilla y orientar hasta la consulta eran posibilidades futuras. El anuncio no acredita que Pepper las ejecutase.']]:[['Access','The hospital offered text and pictures for people who had trouble hearing. No touch was required. We do not know who could read and understand the message in time.'],['Supervision','Staff planned close oversight at launch. Supervision time, language selection, interventions and the exact system version remain unknown.'],['Expansion','Taking temperatures, checking masks and giving directions were possible next steps. The announcement does not establish that Pepper performed them.']]),
 cap(l('El hospital y la universidad describen la misma prueba. Sus comunicados comparten texto y no son evaluaciones independientes.','The hospital and university describe one trial. Their statements share wording and do not provide independent evaluations.')));
 section(l('Diseño de la comparación','Comparison design'),l('Cómo aislar el efecto del robot','How to isolate the robot’s contribution'),
 intro(l('Comparar solo la recepción habitual con Pepper mezclaría dos cambios. Se añade un recordatorio antes del mostrador y se le da forma humana. Una tercera opción ayuda a separarlos.','Comparing usual care with Pepper changes two things at once. A reminder appears before the desk and a humanoid delivers it. A third option helps separate those effects.')),
 flow(es?[['A','El equipo da la explicación habitual.'],['B','Una pantalla da el mismo mensaje con audio e imágenes.'],['C','Pepper añade presencia física, saludo gestual y movimiento.']]:[['A','Staff give their usual explanation.'],['B','A screen plays the same audio and shows the pictures.'],['C','Pepper adds a physical presence, gestures and movement.']]),
 list(es?[['B frente a A','Mide qué cambia al adelantar la explicación con una pantalla. En los tres grupos se puede pedir ayuda sin utilizar ningún dispositivo.'],['C frente a B','Mantener el idioma, volumen, ubicación, contenido, duración y momento de inicio. Si cambia también la detección de llegadas, documentarlo como otra diferencia.'],['Turnos','Sortear las opciones dentro de franjas comparables por día, afluencia y dotación. Repetir durante varias semanas y separar el periodo inicial para detectar si el interés decae.']]:[['B versus A','Tests what an earlier screen reminder changes. Keep direct access to staff in all three groups, even for people who skip the device.'],['C versus B','Match language, volume, location, content, length and start time. If arrival detection differs too, record it as an additional difference.'],['Shifts','Randomise conditions within blocks matched by weekday, traffic and staffing. Repeat over several weeks and report the initial period separately to check whether interest fades.']]),
 note(l('A quién contar','Who counts'),l('Incluir todas las llegadas elegibles del turno asignado, incluso si el robot se avería. Medir solo a quienes se detienen favorecería a la opción más llamativa.','Include all eligible arrivals in the assigned shift, even during outages. Counting only those who stop would favour whichever device attracts more attention.')));
 section(l('Contraste externo · Fuente 4','External evidence · Source 4'),l('Qué se puede aprender de otra recepción','What another reception desk can teach us'),
 intro(l('Wolter y sus colegas compararon un asistente en Pepper con el mismo asistente en una pantalla inteligente. Los participantes acudían a una entrevista de trabajo. El estudio se publicó en 2020.','Wolter and colleagues compared the same assistant on Pepper and a smart display. The participants were arriving for job interviews. The study appeared in 2020.')),
 '<figure class="nv-tries"><div>'+dots()+'<figcaption>'+l('Un círculo por participante. Los 43 rellenos completaron la interacción y los 3 huecos no.','Each circle is one participant. The 43 filled circles represent completions and the 3 open circles represent non-completions.')+'</figcaption></div><div>'+p('<strong>'+l('43 de 46 en la empresa','43 of 46 at the company')+'</strong>')+p(l('El 93,5 % combina los dos dispositivos. Se calcula dividiendo 43 entre 46. No es una tasa de éxito de Pepper ni del hospital.','Dividing 43 by 46 gives 93.5% across both devices. This figure cannot be attributed to Pepper alone or to the hospital.'))+'</div></figure>',
 p(l('Los autores informan de 25 participantes con Pepper y 18 con la pantalla. Suman 43. Sin el reparto inicial de los 46 entre las dos opciones, esos recuentos no permiten calcular qué dispositivo tuvo mayor tasa de finalización.','The authors list 25 participants for Pepper and 18 for the display. These counts sum to 43. Without the initial split of all 46 between devices, those counts cannot establish which device had the higher completion rate.')),
 note(l('Aplicación al hospital','Implication for the hospital'),l('Anotar por separado cuántas personas llegan, cuántas se detienen y cuántas comprenden el mensaje en cada opción. Conservar los abandonos y sus motivos cuando se conozcan.','Record arrivals, stops and understanding separately for each option. Keep the people who leave in the counts and record reasons when known.')),
 cap(l('Fuente [4], método y resultados, pp. 343 y 348. La comparación sirve para diseñar la prueba. Las poblaciones y tareas son distintas.','Source [4], methods and results, pp. 343 and 348. The comparison informs study design. The populations and tasks differ.')));

 section(l('Tiempo y coste','Time and cost'),l('Medir la espera de quien pide ayuda','Measure the wait for personal help'),
 intro(l('Una explicación menos en el mostrador puede liberar tiempo o trasladar el trabajo a quien vigila el robot. Para distinguirlo hay que sumar el tiempo de todas las personas que intervienen.','One fewer explanation at the desk may free up time or shift the work to someone watching the robot. Count time across the whole team to tell the difference.')),
 list(es?[['Trabajo','Sumar los minutos de explicación, ayuda, supervisión y recuperación sin contar dos veces a la misma persona en el mismo minuto. Multiplicar por 100 y dividir por las llegadas elegibles.'],['Espera','Cronometrar desde que alguien pide ayuda hasta que empieza a recibirla. Publicar la mediana y el percentil 90, que indica lo que esperó como máximo el 90 % de los atendidos. Contar aparte a quienes se fueron sin atención.'],['Comprensión','Invitar a una muestra sistemática de llegadas a explicar el siguiente paso en su idioma. Publicar aciertos, respuestas y rechazos por grupo. Evitar que el personal que lo explica valore la respuesta.'],['Coste','Por cada 100 llegadas, sumar personal, compra amortizada o alquiler, instalación, soporte, energía y mantenimiento del periodo, prorrateados con el mismo denominador. Comparar el coste adicional de C frente a B.']]:[['Workload','Add minutes spent explaining, helping, monitoring and recovering from faults. Count each staff member at most once per minute. Multiply by 100 and divide by eligible arrivals.'],['Waiting','Time each request until help begins. Report the median and the 90th percentile, the wait within which 90% of those served got help. Separately count people who left without help.'],['Understanding','Invite a systematic sample of arrivals to explain the next step in their language. Report correct answers, responses and refusals by group. Use an assessor other than the person giving instructions.'],['Cost','Allocate labour, amortised purchase or rental, setup, support, energy and maintenance over the same period per 100 arrivals. Compare the extra cost of C against B.']]),
 note(l('Datos que faltan','Missing inputs'),l('La UZ Brussel Foundation financió la prueba [1]. Faltan importes, horas y volumen atendido. Un minuto disponible para ayudar a otra persona solo supone ahorro de caja si baja el gasto.','UZ Brussel Foundation funded the trial [1]. Spend, staff hours and traffic are unknown. A minute freed for another visitor only translates into cash savings if expenditure falls.')));
 section(l('Protección y continuidad','Protection and continuity'),l('Mantener el acceso a una persona','Keep staff within reach'),
 intro(l('Antes de abrir la prueba al público, ensayar los fallos con el equipo del hospital. Estas son verificaciones propuestas. Las fuentes no detallan los controles implantados en Bruselas.','Before involving the public, rehearse failures with hospital staff. These are proposed checks. The sources do not detail the controls installed in Brussels.')),
 list(es?[['Paso libre','Probar el recorrido con sillas de ruedas, bastones y acompañantes, incluso con cola. Mantener las salidas despejadas y a las personas fuera del alcance de los brazos. Probar la parada y el reinicio bajo control local.'],['Mensaje','Asignar un responsable a cada traducción y fecha de vigencia. Simular una desconexión y una instrucción caducada. Retirar el mensaje dudoso y pasar al equipo de recepción.'],['Datos','Inventariar cámaras, micrófonos, registros, accesos externos y destinos de red. Para contar llegadas bastan recuentos anónimos. Desactivar la grabación innecesaria y verificar el borrado antes de abrir.'],['Red','Separar el equipo de los sistemas clínicos. Restringir interfaces y cuentas de soporte, registrar los cambios, verificar las actualizaciones y ensayar la vuelta a la versión aprobada [5].']]:[['Clear route','Check access with wheelchairs, canes and companions, including when a queue forms. Keep exits clear and people outside arm reach. Test stopping and locally controlled restart.'],['Message','Assign an owner and expiry date to each translation. Rehearse a lost connection and expired guidance. Suppress uncertain instructions and hand over to reception.'],['Data','Inventory cameras, microphones, logs, remote access and network destinations. Anonymous counts suffice for arrivals. Turn off unnecessary recording and verify deletion before opening.'],['Network','Separate devices from clinical systems. Restrict interfaces and support accounts, log changes, verify updates and practise returning to the approved version [5].']]),
 note(l('Cuándo parar','When to stop'),l('Suspender la prueba si se bloquea el paso, falla la parada, se difunde una instrucción incorrecta o se detecta una transferencia de datos sin autorizar. Documentar la causa y repetir la comprobación antes de volver a operar.','Suspend the trial if access is blocked, stopping fails, instructions are wrong or data leaves without approval. Document the cause and repeat the check before resuming.')));
 section(l('Decisión de compra','Purchase decision'),l('Qué justificaría elegir el humanoide','What would justify choosing the humanoid'),
 intro(l('Acordar antes de medir cuánto debe bajar la espera para que merezca la pena pagar más. Mantener el servicio habitual hasta disponer de una comparación válida.','Agree in advance how much waiting time must fall to justify paying more. Keep the usual service in place until the comparison is reliable.')),
 list(es?[['Antes','Fijar la reducción mínima del percentil 90 frente a A y B y los límites de comprensión, abandonos y coste. Estimar con turnos previos cuántos harán falta.'],['Análisis','Comparar por turno y por idioma. Estimar la incertidumbre remuestreando turnos completos dentro de cada franja, si hay suficientes. Publicar fallos, abandonos y días atípicos.'],['Aceptar','Exigir que la mejora supere el mínimo incluso en el extremo desfavorable del intervalo acordado, sin rebasar los límites de comprensión, abandonos o coste ni dejar riesgos críticos abiertos. Con datos insuficientes, ampliar la medición.']]:[['Before','Specify the minimum drop in 90th percentile wait versus A and B, and limits for understanding, departures and cost. Estimate the number of shifts needed from previous shifts.'],['Analysis','Compare by shift and language. If there are enough shifts, estimate uncertainty by resampling whole shifts within matched blocks. Report failures, departures and unusual days.'],['Accept','Require the improvement to exceed the minimum even at the less favourable end of the agreed interval. Stay within limits on understanding, departures and cost, with no critical risks unresolved. Collect more observations if evidence is inconclusive.']]),
 '<h3>'+l('Fuentes y alcance','Sources and scope')+'</h3>',
 '<div>'+sources.map(([pub,d,u,a,b],i)=>cap('['+(i+1)+'] <a href="'+u+'">'+pub+'</a> · '+l(a,b)+' · '+d)).join('')+'</div>',
 cap(l('En 2025, urgencias probó un robot de Deduco con niños [3]. Es otro proyecto. El documento del NIST [5] orienta las comprobaciones y no certifica el equipo.','In 2025, the emergency department tested a Deduco robot with children [3]. This was a separate project. NIST guidance [5] informs the checks and does not certify the equipment.')+' <a href="https://whyhumanoid.com'+record+'">'+l('Ficha del caso','Case record')+'</a>'));
  const pdf=pdfPath(lang);
  const controls='<nav class="nv-actions" aria-label="'+l('Recursos del caso','Case resources')+'"><a lang="'+other+'" hreflang="'+other+'" href="'+casePaths[other]+'">'+l('Read in English','Leer en español')+'</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a><a href="/'+csvFile+'" download>'+l('Datos CSV','CSV data')+'</a><a href="#pp-7">'+l('Fuentes','Sources')+'</a></nav>';
  const body='<article class="nv" lang="'+lang+'">'+controls+sec.join('\n')+'<div class="nv-back"><a href="'+paths[lang]+'">'+l('Informes de despliegue','Deployment reports')+' →</a></div></article>';
  return {title:title+' · whyhumanoid',description,body};
}
