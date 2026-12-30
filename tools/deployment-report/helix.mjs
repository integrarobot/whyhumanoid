// Figure's in-home research trial. Preserve the source's prose and chart as separate observations.
import { paths } from './offer.mjs';
export const casePaths={es:paths.es+'helix-homes/',en:paths.en+'helix-homes/'};
export const pdfPath=l=>'/assets/helix-homes/helix-'+l+'.pdf';
export const csvFile='assets/helix-homes/helix.csv';
export const record='/deployments/figure-helix-home-eval-2026/';
export const studyTitle={"es":"Cómo medir si un robot termina las tareas de casa","en":"How to tell if a robot finishes a household chore"};
export const sources=[
  [
    "Figure",
    "2026-09-17",
    "https://www.figure.ai/news/helix-2-5-zero-shot-30-home-generalization",
    "Helix 2.5, gráfico 1, tabla 1 y apéndice",
    "Helix 2.5, Fig. 1, Table 1 and appendix"
  ],
  [
    "Humanoids Daily",
    "2026-09-17",
    "https://www.humanoidsdaily.com/news/figure-helix-2-5-30-unseen-homes",
    "Análisis de los recuentos",
    "Review of trial counts"
  ],
  [
    "Figure",
    "2026-08-25",
    "https://www.figure.ai/news/introducing-index",
    "Origen de los datos de Index",
    "Index training data"
  ],
  [
    "Figure",
    "2026-12-22",
    "https://www.figure.ai/news/introducing-the-loop-real-world-reinforcement-learning-at-fleet-scale",
    "The Loop, instalación interna",
    "The Loop, in-house facility"
  ],
  [
    "NIST",
    "2022-09",
    "https://csrc.nist.gov/pubs/ir/8425/final",
    "IR 8425, productos conectados de consumo",
    "IR 8425, consumer IoT products"
  ]
];
const tasks=[['bed','Cama','Bed',94,16],['towels','Toallas','Towels',87,12],['toys','Juguetes','Toys',56,7]];
const n=140,total=n*tasks.length;
const sum=k=>tasks.reduce((x,r)=>x+r[k],0);
const rows=[
 ['all','both','test_homes',30,'homes','','Table 1 and setup. No per-home results'],
 ...[3,4].flatMap(k=>{
   const arm=k===3?'Index':'control';
   return [...tasks.map(r=>[r[0],arm,'complete',r[k],'trials',n,'Figure 1. All required items']),
    ['pooled',arm,'complete',sum(k),'trials',total,'Figure 1. Same trials as individual rows'],
    ['pooled',arm,'not_passed',total-sum(k),'trials',total,'Calculated complement. Causes unknown'],
    ['pooled',arm,'rate',+(100*sum(k)/total).toFixed(4),'percent',total,'Calculated from Figure 1 counts']];
 }),
 ['pooled','control','reported_prose',9,'percent','','Original text differs from 35 of 420'],
 ['pooled','control','reported_chart',8,'percent',420,'Label rounded in Figure 1'],
 ['pooled','Index','reported_prose',56,'percent','','Rounded in text'],
 ['pooled','Index minus control','difference',+(100*(sum(3)-sum(4))/total).toFixed(4),'percentage points','','Calculated from counts. Equal weight per task'],
 ...[['human_assistance','person-minutes/job'],['safety_stops','events'],['cost','currency/accepted job'],['net_time_saved','person-minutes/week']].map(([m,u])=>['all','Index',m,'',u,'','Unknown in the published evaluation'])];
export function trialCsv(){
 return [['deployment_url','publisher','published','task','training','measure','value','unit','trial_denominator','scope','source_url'],
 ...rows.map(r=>['https://whyhumanoid.com'+record,sources[0][0],sources[0][1],...r,sources[0][2]])]
 .map(a=>a.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
}
const p=t=>'<p>'+t+'</p>',intro=t=>'<p class="nv-intro">'+t+'</p>',cap=t=>'<p class="nv-caption">'+t+'</p>';
const list=rs=>'<dl class="nv-list">'+rs.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>';
const note=(t,b)=>'<div class="nv-note"><h3>'+t+'</h3>'+p(b)+'</div>';
const cards=rs=>'<div class="nv-cards">'+rs.map(([a,b])=>'<div><h3>'+a+'</h3>'+p(b)+'</div>').join('')+'</div>';



function bars(es,k){
 return tasks.map(r=>'<div><span>'+r[es?1:2]+'</span><svg aria-hidden="true" viewBox="0 0 140 10" preserveAspectRatio="none"><rect width="140" height="10" fill="#474d54"/><rect width="'+r[k]+'" height="10" fill="'+(k===3?'#f0a23b':'#eae6dd')+'"/></svg><strong>'+r[k]+'</strong></div>').join('');
}
export function caseTeaser(lang,version){
 const es=lang==='es', l=(a,b)=>es?a:b,pdf=pdfPath(lang);
 return '<aside class="nv-teaser" id="helix" aria-labelledby="helix-title"><div><p class="kicker">Helix 2.5 · 2026-12-30</p><h2 id="helix-title">'+studyTitle[lang]+'</h2>'+
 p(l('En 30 viviendas, Figure probó si un humanoide era capaz de hacer la cama, doblar toallas y recoger juguetes. ¿Qué trabajo le quedaría a la familia?','Figure tested a humanoid on beds, towels and toys in 30 homes. How much work would a household still have to do?'))+
 '<div class="svc-actions"><a class="svc-button" href="'+casePaths[lang]+'">'+l('Leer el caso de Figure','Read the Figure study')+' ↗</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a></div></div>'+
 '<div class="nv-spark"><span>'+l('Éxitos en 140 intentos por tarea','Passes in 140 trials per task')+'</span>'+bars(es,3)+'<small>'+l('Con Index. Fuente original, gráfico 1 de Figure. Solo puntúa la tarea completa.','With Index. Source, Figure chart 1. Only complete tasks pass.')+'</small></div></aside>';
}
export function helixArticle(lang,version){
 const es=lang==='es',other=es?'en':'es',l=(a,b)=>es?a:b;
 const title=studyTitle[lang],description=l('Qué demuestran 420 intentos con Helix 2.5 en 30 casas y cómo evaluar el tiempo, la ayuda y los riesgos en el hogar.','What 420 trials with Helix 2.5 in 30 homes tell us and how to measure time, assistance and risks at home.');
 const sec=[];
 const section=(tag,h,...blocks)=>{
  const i=sec.length+1,level=i===1?'h1':'h2';
  sec.push('<section class="nv-chapter" id="hx-'+i+'"><p class="nv-tag">0'+i+' &nbsp; / &nbsp; '+tag+'</p><'+level+'>'+h+'</'+level+'>'+blocks.join('')+'</section>');
 };


 section(l('Figure · California · 30 dic 2026','Figure · California · 30 Dec 2026'),title,
 intro(l('Si el robot dobla las cuatro toallas y deja una fuera de la cesta, la prueba de Figure cuenta como fallida. Para la familia importa también cuánto le cuesta terminar el trabajo [1].','A robot can fold all four towels and fail Figure’s test by leaving one outside the basket. For a household, the time it takes to finish the job also matters [1].')),
 '<div class="nv-hero">'+(es?[['30','Viviendas de la bahía de San Francisco nuevas para el sistema.'],['237 / 420','Intentos completos con el modelo preentrenado con Index.'],['56,4 %','Proporción de intentos aprobados al juntar las tres tareas.']]:[['30','San Francisco Bay Area homes unfamiliar to the system.'],['237 / 420','Trials that passed with the model pretrained on Index.'],['56.4%','Share of trials that passed across the three tasks combined.']]).map(([a,b])=>'<div><strong>'+a+'</strong>'+b+'</div>').join('')+'</div>',
 p(l('Figure publicó el ensayo el 17 de septiembre de 2026. La empresa organizó y evaluó las pruebas. No se conoce el reparto de aciertos entre viviendas, el ahorro semanal de una familia ni la continuidad del uso [1, 2].','Figure published its own evaluation on 17 September 2026. The distribution of passes across homes, weekly household savings and sustained use remain unknown [1, 2].')),
 note(l('Decisión de compra','Buying decision'),l('Para elegir un robot, identifica la tarea que quieres delegar y pide una prueba repetida con tus objetos. Mide cuánto tiempo dedicas a preparar, supervisar y terminar cada encargo.','Choose the chore you would delegate and request repeated trials with your own belongings. Measure how long you spend preparing, supervising and finishing each job.')),
 cap(l('Evaluación doméstica del fabricante con Helix 2.5. No consta una instalación comercial en cada vivienda. Revisión a 30 de diciembre de 2026.','Manufacturer field test of Helix 2.5. Commercial installation in each home is unconfirmed. Reviewed through 30 December 2026.')));
 section(l('Condiciones del ensayo','Test conditions'),l('Qué tenía que hacer el robot','What the robot had to do'),
 intro(l('Una persona preparaba cada escena. Figure utilizó las camas, sofás y superficies de las casas. Antes de empezar, el equipo fijó qué debía conseguir el robot y cuándo detener el intento [1].','A person set up each scene. Figure used the homes’ own beds, sofas and folding surfaces. The team specified what counted as success and when to stop each attempt in advance [1].')),
 list(es?[['Hacer la cama','Colocar dos almohadas y llevar las dos esquinas del edredón al tercio superior de la cama, dejando el edredón extendido. Un minuto por almohada y por lado del edredón.'],['Doblar toallas','Recoger cuatro toallas, doblarlas y meterlas en la cesta. Tres minutos por toalla. El equipo valoró aparte la calidad de cada doblez.'],['Recoger juguetes','Buscar entre 13 y 15 objetos repartidos por el salón y meterlos todos en la cesta. Si se superaba un minuto con uno de ellos, terminaba el intento.']]:[['Make the bed','Place two pillows and bring both top corners of the comforter into the upper third of the bed, smoothing it out. One minute per pillow and per side of the comforter.'],['Fold towels','Pick up, fold and put all four towels in the basket. Three minutes per towel. Graders scored the quality of each fold separately.'],['Tidy up toys','Find all 13 to 15 items scattered around the living room and put them in the basket. Exceeding one minute on any item ended the trial.']]),
 note(l('Intervención humana','Human intervention'),l('Una intervención por seguridad abortaba el intento y contaba como fallo. El protocolo no detalla cuántas veces ocurrió. Los límites de tiempo tampoco indican la duración media.','A safety intervention ended the trial and counted as a failure. The protocol does not say how often that happened. Time limits do not establish average duration.')),
 cap(l('Reglas resumidas de la tabla 1 y el apéndice de Figure [1].','Rules summarized from Figure’s Table 1 and appendix [1].')));
 section(l('Comparación experimental','Experimental comparison'),l('Qué cambió con el entrenamiento previo','What pretraining changed'),
 intro(l('Index reúne grabaciones de actividades humanas. Figure comparó dos sistemas con la misma arquitectura, datos de cada tarea y evaluación. Uno partía del aprendizaje con Index y el otro empezaba desde cero [1, 3].','Index contains recordings of human activities. Figure held architecture, task data and evaluation fixed. One system started with Index pretraining and the control started from scratch [1, 3].')),
 '<figure class="nv-time"><figcaption>'+l('Con Index · aciertos de 140 por tarea','With Index · passes out of 140 per task')+'</figcaption>'+bars(es,3)+'</figure>',
 '<figure class="nv-time"><figcaption>'+l('Sin Index · aciertos de 140 por tarea','Without Index · passes out of 140 per task')+'</figcaption>'+bars(es,4)+'</figure>',
 p(l('Cada barra abarca 140 intentos. Con Index se completaron 94 + 87 + 56 = 237. En el control fueron 16 + 12 + 7 = 35. La diferencia es de 202 aciertos sobre 420 intentos por grupo, equivalente a 48,1 puntos porcentuales [1, 2].','Each bar covers 140 trials. With Index, 94 + 87 + 56 = 237 passed. For the control, 16 + 12 + 7 = 35 passed. The difference is 202 passes across 420 trials per group, or 48.1 percentage points [1, 2].')),
 cap(l('Discrepancia. El texto de Figure indica un 9 % para el control. El gráfico 1 muestra un 8 %. Aquí usamos los recuentos del gráfico, que dan 35 ÷ 420 = 8,33 %.','Discrepancy. Figure reports 9% for the control in its text and 8% in chart 1. We use the chart counts, which give 35 ÷ 420 = 8.33%.')));
 section(l('Fiabilidad','Reliability'),l('Qué significa un intento fallido','What a failed trial means'),
 intro(l('En 183 de los 420 intentos con Index faltó al menos un requisito. El resultado agrupa situaciones que pueden suponer cargas de trabajo muy distintas para quien vive en casa.','In 183 of the 420 Index trials at least one requirement went unmet. The result groups together outcomes that could leave very different amounts of work for a resident.')),
 cards(es?[['Cama','46 de 140 intentos sin aprobar.'],['Toallas','53 de 140 intentos sin aprobar.'],['Juguetes','84 de 140 intentos sin aprobar.']]:[['Bed','46 of 140 trials did not pass.'],['Towels','53 of 140 trials did not pass.'],['Toys','84 of 140 trials did not pass.']]),
 list(es?[['Trabajo restante','Dejar una toalla fuera de la cesta y no llegar a doblar ninguna producirían el mismo resultado. Son ejemplos. Se desconoce la frecuencia de cada causa.'],['Recuperación','El vídeo 6 muestra al humanoide cambiando de posición para corregir errores. Para valorar esa capacidad hace falta registrar por separado reintentos autónomos, instrucciones, control remoto y ayuda presencial [1].'],['Viviendas','Los 420 intentos se reparten entre 30 casas. Varias pruebas comparten entorno. Sin resultados por casa no se puede estimar bien la variación entre hogares ni tratar los intentos como 420 hogares independientes.']]:[['Work left','Leaving one towel outside the basket and never folding any would both fail. These are examples. The frequency of each cause is unknown.'],['Recovery','Video 6 shows the humanoid repositioning to correct errors. Assessing recovery requires separate logs of autonomous retries, prompts, remote control and hands-on help [1].'],['Homes','The 420 trials span 30 homes. Repeated trials share environments. Without per-home data we cannot reliably estimate variation across homes or treat trials as 420 independent households.']]),
 cap(l('Cada cifra de esta página se calcula restando los aciertos al número de intentos. El total combina las tareas con el mismo peso. Una familia puede hacerlas con otra frecuencia.','Subtract passes from trials to obtain each count. The pooled result gives all three chores equal weight. Household routines may differ.')));
 section(l('Tiempo y coste','Time and cost'),l('Cuánto tiempo recupera la familia','How much time a household gets back'),
 intro(l('Para comparar, pide a la misma persona que realice la tarea como de costumbre. En días alternos, prueba el robot con una carga equivalente y el mismo criterio de acabado. Incluye los intentos abandonados.','Ask the same person to do the chore as usual. On alternate days, test the robot on comparable loads with the same finish standard. Include abandoned attempts.')),
 note(l('Minutos recuperados por semana','Weekly minutes saved'),l('Tiempo activo habitual de la familia menos el tiempo que dedica con el robot a preparar, vigilar, intervenir, comprobar y terminar. Cuenta las aportaciones de cada persona y evita duplicar intervalos de una misma persona.','Subtract household time spent setting up, watching, intervening, checking and finishing with the robot from usual active time. Count each person’s contribution without overlapping their own intervals.')),
 list(es?[['Esperas','Anotar por separado la duración total, el tiempo de uso bloqueado de una habitación y los minutos de asistencia externa. Una espera puede impedir usar la cama sin ocupar a la persona.'],['Coste por tarea','Sumar alquiler o compra prorrateada, instalación, energía, mantenimiento, asistencia y daños del periodo. Dividir por tareas aceptadas sin ayuda. Si ninguna cumple, comunicar el gasto y cero tareas aceptadas.'],['Alternativas','Comparar el coste y el tiempo con el método habitual y una solución específica para la tarea prioritaria. Sin precio del servicio, tiempos humanos y uso semanal no se puede estimar el retorno.']]:[['Waiting','Log elapsed time, room unavailability and external support minutes separately. A bed can be unavailable even while its owner is free.'],['Cost per chore','Add rental or allocated purchase costs, setup, energy, upkeep, support and damage over the period. Divide by accepted unaided tasks. If none qualify, report spending and zero qualifying tasks.'],['Alternatives','Compare time and cost with usual practice and a dedicated aid for the priority chore. Service prices, human time and weekly use are missing, so payback remains unknown.']]),
 cap(l('Propuesta de whyhumanoid para un ensayo posterior.','Proposed by whyhumanoid for a follow-up trial.')));
 section(l('Pruebas previas','Before testing'),l('Seguridad y privacidad en casa','Safety and privacy at home'),
 intro(l('Una prueba en una habitación preparada no acredita que el robot pueda trabajar con niños, animales o visitas alrededor. Antes de probarlo en casa, el proveedor y el responsable del ensayo deberían documentar estas comprobaciones.','A staged room trial cannot establish safe operation around children, pets or visitors. The supplier and test lead should document the following checks before an in-home trial.')),
 list(es?[['Movimiento','Evaluar caídas, escaleras, atrapamientos y pérdida de equilibrio al tirar del edredón. Ensayar obstáculos con sustitutos inertes en una zona controlada. Mantener a terceros y animales fuera.'],['Parada','Validar la parada accesible, la respuesta ante pérdida de conexión y el reinicio autorizado con la zona despejada. Registrar casi accidentes, daños y rescates por hora de exposición.'],['Acceso remoto','Identificar a quien puede ver o controlar el robot. Exigir permiso temporal, señal visible, registro de sesión y revocación local. Comprobar actualizaciones y recuperación de una versión estable [5].'],['Datos del hogar','Acordar qué captan las cámaras, qué sale de la vivienda y cuándo se borra. Separar el permiso de uso del permiso para entrenar modelos. Probar el borrado y excluir espacios privados no autorizados.'],['Otros mercados','Antes de repetir la prueba, revisar requisitos locales, soporte, vivienda y objetos habituales. La muestra de California no establece disponibilidad comercial en otro país.']]:[['Movement','Assess falls, stairs, pinch points and loss of balance when pulling bedding. Use inert obstacles in a controlled area. Keep bystanders and animals out.'],['Stopping','Validate an accessible stop, response to disconnection and authorized restart in a clear area. Log near misses, damage and rescues per exposure hour.'],['Remote access','Identify who can see or control the robot. Require time-limited permission, a visible indicator, session logs and local revocation. Test updates and recovery to a stable version [5].'],['Household data','Agree on camera coverage, what leaves the home and when it is erased. Separate permission to operate from permission to train models. Test deletion and exclude unauthorized private spaces.'],['Other markets','Check local requirements, support, housing and everyday objects before replication. The California sample does not establish commercial availability elsewhere.']]),
 cap(l('Criterios propuestos. No se conoce el número de intervenciones por seguridad ni el tratamiento de imágenes en cada vivienda.','Proposed criteria. Safety intervention counts and image handling in individual homes remain unknown.')));
 section(l('Aceptación','Acceptance'),l('Cuándo dar por buena la prueba','When to accept a trial'),
 list(es?[['Antes','Elegir la tarea prioritaria y fijar por escrito el mínimo de encargos completos sin ayuda, minutos de ahorro, coste máximo y límites de riesgo. Acordar cómo se evaluará la calidad.'],['Ensayo','Registrar versión, objetos, días y ayuda por hogar. Repetir con distintas cargas. Revisar resultados por tarea y por vivienda, incluyendo abortos y causas de exclusión.'],['Decisión','Aceptar solo si se cumplen los criterios acordados. Ante peligro grave o acceso no autorizado, parar y revalidar. Ampliar la muestra si el resultado es incierto.']]:[['Before','Choose the priority chore. Agree in writing on minimum unaided completion, time savings, cost ceiling and risk limits. Define acceptable quality.'],['Trial','Log version, objects, days and assistance per home. Repeat across different loads. Review results by task and home, including aborted runs and reasons for exclusions.'],['Decision','Accept only if agreed conditions hold. Stop and revalidate after a serious hazard or unauthorized access. Extend sampling if results remain uncertain.']]),
 '<h3>'+l('Fuentes y alcance','Sources and scope')+'</h3>',
  '<div>'+sources.map(([pub,d,u,a,b],i)=>cap('['+(i+1)+'] <a href="'+u+'">'+pub+'</a> · '+l(a,b)+' · '+d)).join('')+'</div>',
 cap(l('Figure ajustó cada tarea fuera de las casas evaluadas y mantuvo una versión fija por tarea [1]. The Loop [4] es otra prueba en una instalación interna. No amplía la muestra de hogares.','Figure trained each task elsewhere and kept one fixed version per task [1]. The Loop [4] is a separate internal facility and adds no homes to this sample.')+' <a href="https://whyhumanoid.com'+record+'">'+l('Ficha del caso','Case record')+'</a>'),
 note(l('La pregunta para la familia','The household question'),l('Después de contar los días malos, ¿cuántos minutos te ahorra el robot cada semana?','Once the bad days are included, how many minutes does the robot save you each week?')));
  const pdf=pdfPath(lang);
  const controls='<nav class="nv-actions" aria-label="'+l('Recursos del caso','Case resources')+'"><a lang="'+other+'" hreflang="'+other+'" href="'+casePaths[other]+'">'+l('Read in English','Leer en español')+'</a><a href="'+pdf+'?v='+version(pdf.slice(1))+'" download>'+l('Descargar PDF · 7 páginas','Download PDF · 7 pages')+'</a><a href="/'+csvFile+'" download>'+l('Datos CSV','CSV data')+'</a><a href="#hx-7">'+l('Fuentes','Sources')+'</a></nav>';
  const body='<article class="nv" lang="'+lang+'">'+controls+sec.join('\n')+'<div class="nv-back"><a href="'+paths[lang]+'">'+l('Informes de despliegue','Deployment reports')+' →</a></div></article>';
  return {title:title+' · whyhumanoid',description,body};
}
