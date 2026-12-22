// Public, independently written case study. Each row is a separate run reported by Bleu Robotics.
// Confidence limits are two-sided 95% Clopper-Pearson estimates. See test-deployment-report.mjs.
import { paths } from './offer.mjs';

export const casePaths = { en: paths.en + 'novares-sesena/', es: paths.es + 'novares-sesena/' };
export const sources = {
  "bleu": "https://bleu-robotics.com/blog/novares-packing-1-hour-trial",
  "novares": "https://www.novaresteam.com/poc-conducted-at-novares-sesena-plant-delivers-first-results/",
  "innov8": "https://robotics.innov8.fr/robot-humanoide-industriel-poc-reussi-chez-novares/",
  "unitree": "https://www.unitree.com/G1-D/",
  "obs": "https://lecafedugeek.fr/on-a-vu-un-robot-humanoide-travailler-dans-une-usine-automobile-voici-ce-quil-sait-faire/",
  "insst": "https://www.insst.es/el-instituto/noticias-insst/guia-rapida-compra-instalacion-y-puesta-en-servicio-de-un-robot-colaborativo-2024",
  "nist": "https://csrc.nist.gov/pubs/sp/800/82/r3/final",
  "stats": "https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm"
};
export const runs = [
  {visit:1, min:36, packed:90, parts:97, ci:[85.69515442,97.04948345], heat:'100'},
  {visit:1, min:65, packed:206, parts:207, ci:[97.33792003,99.98776992], heat:'≤80', grips:[207,213]},
  {visit:2, min:87, reported:97.7},
  {visit:2, min:36, reported:98.9},
  {visit:2, min:97, packed:252, parts:253, ci:[97.81756361,99.98999346], heat:'≤72', grips:[252,258]}
].map(r=>({...r, rate:r.reported ?? 100*r.packed/r.parts}));

export const pdfPath = lang => '/assets/novares-sesena/novares-g1-d-'+lang+'.pdf';
const csvPath = '/assets/novares-sesena/novares-g1-d.csv';
export function trialCsv(){
  const header = 'run,visit,duration_min,parts_packed,parts_received,packed_pct,ci95_low_pct,ci95_high_pct,successful_grasps,grasp_attempts,shoulder_c,temperature_relation,source';
  return [header,...runs.map((r,i)=>[i+1,r.visit,r.min,r.packed,r.parts,r.rate.toFixed(1),r.ci?.[0].toFixed(4),r.ci?.[1].toFixed(4),r.grips?.[0],r.grips?.[1],r.heat?.replace('≤',''),r.heat ? (r.heat.startsWith('≤')?'upper_bound':'peak') : '',sources.bleu].join(','))].join('\n')+'\n';
}
const format = (lang,num,d=1) => num.toFixed(d).replace('.',lang==='es'?',':'.');
const percent = (lang,num,d=1) => format(lang,num,d)+(lang==='es'?' %':'%');
export const studyTitle = {
  es:'Cómo medir la fiabilidad de un robot humanoide al embalar piezas',
  en:'How to measure humanoid robot reliability in packing tasks'
};
export function caseTeaser(lang,version) {
  const es=lang==='es';
  const file=pdfPath(lang);
  return `<aside class="nv-teaser" id="novares" aria-labelledby="novares-title">
    <div><p class="kicker">${es?'Caso en profundidad':'In-depth case study'} · Seseña, Toledo</p>
    <h2 id="novares-title">${studyTitle[lang]}</h2>
    <p>${es?'Los cinco ensayos del Unitree G1-D en Novares muestran cómo distinguir los aciertos de la pinza de las piezas que llegan a la caja y qué medir durante un turno completo.':'Five Unitree G1-D trials at Novares show how to distinguish successful grasps from parts that reach the bin and what to measure over a full shift.'}</p>
    <div class="svc-actions"><a class="svc-button" href="${casePaths[lang]}">${es?'Leer el caso de Novares':'Read the Novares case'} ↗</a><a href="${file}?v=${version(file.slice(1))}" download>${es?'Descargar PDF · 6 páginas':'Download PDF · 6 pages'}</a></div></div>
    <div class="nv-spark"><span>${es?'Piezas embaladas':'Parts packed'}</span>${runs.map(r=>`<div><span>${r.min} min</span><svg viewBox="0 0 120 12" aria-hidden="true"><path d="M0 6H120" stroke="#525457"/><path d="M108 0V12" stroke="#ffba5e"/><circle cx="${(r.rate-90)*12}" cy="6" r="3.5" fill="${r.rate>=99?'#f0a23b':'#eae6dd'}"/></svg><b>${percent(lang,r.rate)}</b></div>`).join('')}<small>${es?'Escala del 90 al 100 %. Marca en el 99 %.':'Scale 90 to 100%. Marker at 99%.'} · Bleu Robotics</small></div>
  </aside>`;
}

function trials(lang) {
  const es=lang==='es';
  const p=(n,d=1)=>percent(lang,n,d);
  const x=v=>1+(v-85)*16;
  const title=es?'Piezas que llegaron a la caja':'Parts that reached the bin';
  const rows=runs.map((r,i)=>{
    const ci=r.ci;
    const glyph=ci?`<path stroke="#dbd6cd" stroke-width="1.7" d="M${x(ci[0])} 10H${x(ci[1])}M${x(ci[0])} 5v10M${x(ci[1])} 5v10"/>`:'';
    const bounds=ci ? ci.map(v=>format(lang,v,2)).join(es?' a ':' to '):'';
    const missing=es?'Sin dato':'Unreported';
    return `<tr class="${i===2?'nv-break':''}"><th scope="row">${r.visit} · ${r.min} min</th>
      <td class="nv-plot"><svg aria-hidden="true" viewBox="0 0 246 20"><path stroke="#43474b" d="M1 0v20M81 0v20M161 0v20M241 0v20"/>${glyph}<path class="nv-guide" stroke="#ffba5e" stroke-width="1.4" stroke-dasharray="3 2" d="M225 0v20"/><circle cx="${x(r.rate)}" cy="10" r="4" fill="${ci?'#f0a23b':'#111316'}" stroke="${ci?'#f0a23b':'#eae6dd'}" stroke-width="1.5"/></svg></td>
      <td><b>${p(r.rate)}</b><small>${ci?r.packed+' / '+r.parts:missing}</small></td>
      <td>${bounds||missing}</td><td>${r.heat?r.heat+' °C':missing}</td></tr>`;
  }).join('');
  const tab=(v,checked)=>{
    const total=runs.filter(r=>r.rate>=v).length;
    const lower=runs.filter(r=>r.ci && r.ci[0]>=v).length;
    return `<input type="radio" name="nv-goal" id="nv-g${v}" value="${v}" ${checked?'checked':''}><label for="nv-g${v}">${p(v,0)} · ${v===99?(es?'Producción':'Production'):(es?'Prueba inicial':'Initial trial')}</label>
    <p class="nv-result">${es?`<strong>${total} de 5</strong> pruebas alcanzan el ${p(v,0)}. El límite inferior del intervalo llega a ese umbral en <strong>${lower} de 3</strong> ensayos con recuento. `:`<strong>${total} of 5</strong> runs reach ${p(v,0)}. The lower confidence bound reaches that target in <strong>${lower} of 3</strong> runs with counts. `}</p>`;
  };
  return `<div class="nv-trials">
    <fieldset><legend>${es?'Compara los dos objetivos que cita Bleu Robotics':'Compare the two targets reported by Bleu Robotics'}</legend>${tab(95,false)}${tab(99,true)}</fieldset>
    <table><caption>${title}</caption><thead><tr><th>${es?'Visita · Duración':'Visit · Time'}</th><th class="nv-plot"><span>85%</span><span>90%</span><span>95%</span><span>100%</span></th><th>${es?'Embaladas':'Packed'}</th><th>${es?'IC 95 % (en %)':'95% CI (in %)'}</th><th>${es?'Hombro':'Shoulder'}</th></tr></thead><tbody>${rows}</tbody></table>
  </div>`;
}

export function novaresArticle(lang,version) {
  const es=lang==='es', alt=es?'en':'es', l=(a,b)=>es?a:b;
  const pdf=pdfPath(lang);
  const title=studyTitle[lang];
  const description=l('Cinco ensayos del Unitree G1-D en Novares, Seseña, muestran cómo medir los agarres, los reintentos y las piezas embaladas al ritmo de la línea.','Five Unitree G1-D trials at Novares in Seseña show how to measure successful grasps, retries and parts packed at production line speed.');
  const link=(url,txt)=>`<a href="${url}">${txt}</a>`;
  const src=(id,txt,anchor='')=>link(sources[id]+anchor,txt);
  const cards=(items,cls='')=>`<div class="nv-cards ${cls}">${items.map(([h,p])=>`<div><h3>${h}</h3><p>${p}</p></div>`).join('')}</div>`;
  const note=(h,t)=>`<aside class="nv-note"><h3>${h}</h3><p>${t}</p></aside>`;
  const section=(i,tag,h,body)=>`<section class="nv-chapter" id="nv-${i}">
    <p class="nv-tag">0${i} &nbsp; / &nbsp; ${tag}</p>
    <h${i===1?1:2}>${h}</h${i===1?1:2}>${body}</section>`;
  const list=items=>`<dl class="nv-list">${items.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  const sections=[];
  const dots=Array.from({length:213},(_,i)=>{
    const x=6+(i%23)*13,y=6+Math.floor(i/23)*12;
    return i<207?`<circle cx="${x}" cy="${y}" r="3.4" fill="#c6c7bf"/>`:`<path stroke="#f0a23b" stroke-width="1.8" d="M${x-3} ${y-3}l6 6m-6 0l6 -6"/>`;
  }).join('');


  sections.push(section(1,l('Novares · Seseña, Toledo · Noviembre de 2026','Novares · Seseña, Spain · November 2026'),title,`
    <p class="nv-intro">${l('En una línea de embalaje conviene medir cuántos agarres acierta el robot y cuántas piezas llegan a la caja. En Novares, el Unitree G1-D pudo repetir algunos agarres antes de que avanzara la cinta.','On a packing line, measure both successful grasps and the number of parts that reach the bin. At Novares, the Unitree G1-D had time to retry some failed grasps before the belt moved on.')}</p>
    <div class="nv-hero"><div><strong>206 / 207</strong>${l('piezas embaladas en 65 minutos','parts packed in 65 minutes')}</div><div><strong>2 / 5</strong>${l('pruebas por encima del 99 %','runs above 99%')}</div><div><strong>97 min</strong>${l('duración del ensayo más largo','longest reported run')}</div></div>
    <p class="nv-caption">${l('Prueba de concepto en una línea en producción. Datos de Bleu Robotics. Análisis de whyhumanoid con fuentes públicas, revisado el 21 de diciembre de 2026.','Proof of concept on a live line. Data from Bleu Robotics. Public-source analysis by whyhumanoid, reviewed on 21 December 2026.')}</p>
    <h3>${l('Qué parte del proceso se midió','Which part of the process was measured')}</h3>
    ${cards([
      [l('01 · Extracción','01 · Extraction'),l('Un robot cartesiano ya instalado sacaba cuatro piezas de plástico por ciclo. Las dejaba en dos orientaciones, con pequeñas variaciones de posición.','An existing Cartesian robot removed four plastic parts per cycle and put them on the conveyor in two orientations, with small variations in position.')],
      [l('02 · Embalaje','02 · Packing'),l('El G1-D sobre ruedas permaneció fijo. Localizaba cada pieza con una cámara de profundidad RealSense D435if y la pasaba a una caja con una pinza Unitree Dex1. Esta es la tarea medida.','The wheeled G1-D stayed in place. It located each part with a RealSense D435if depth camera and transferred it to a bin with a Unitree Dex1 gripper. This is the measured task.')],
      [l('03 · Traslado','03 · Transport'),l('Un periodista vio otro G1-D llevar cajas unos diez metros hasta un palé. Era una demostración separada. El recuento de piezas acaba al llegar a la caja.','A reporter saw a second G1-D take bins about ten metres to a pallet in a separate demonstration. The part count ends at the bin.')]
    ],'nv-process')}
    <p>${l('La planta de Novares fabrica componentes para automoción. Según Bleu, sus 40 líneas de inyección cambian de referencia con los pedidos. El interés para la fábrica está en saber cuánto tardará en preparar el puesto para la siguiente pieza. Los cinco ensayos corresponden a una sola tarea.','Novares makes automotive components. According to Bleu, the parts made on the plant’s 40 moulding lines change with incoming orders. What matters to the plant is how quickly the station can handle the next part. The five runs cover one task.')}</p>
    ${note(l('La decisión que permiten tomar los datos','What decision does the evidence support?'),l('Probaría el sistema durante turnos completos con varias referencias antes de comprometer una compra en serie. Falta medir la continuidad del servicio, la calidad de salida y el coste por pieza aceptada.','Test the station over full shifts with multiple part types before committing to a wider purchase. Sustained availability, outgoing quality and cost per accepted part remain open questions.'))}
    <p class="nv-caption">${src('novares',l('Comunicado de la planta','Plant statement'))} · ${src('bleu',l('Configuración y esquema de la línea','Line layout and configuration'),'#moulding-line-and-operation')} · ${src('obs',l('Visita a los dos puestos','On-site account of both stations'))}</p>`));

  sections.push(section(2,l('Aprendizaje y recuperación','Teaching and recovery'),l('Tiempo de preparación y margen para reintentar','Setup time and opportunities to retry'),`
    <p class="nv-intro">${l('Un ingeniero guio los brazos del robot por control remoto con la cinta parada. Grabó seis ejemplos por orientación. Cuando llegó la prueba de 65 minutos, había cambiado incluso la disposición de las piezas.','An engineer remotely guided the arms with the belt stopped and recorded six examples per orientation. By the 65-minute run, even the arrangement of the parts had changed.')}</p>
    ${cards([
      ['≈ 6 min',l('Datos útiles de 12 demostraciones. La grabación con las pausas duró 11 min y 22 s.','Usable data from 12 demonstrations. The recording including pauses lasted 11 min 22 s.')],
      [l('Menos de 5 min','Under 5 min'),l('Entrenamiento inicial en un equipo de la planta con una RTX 5080.','Initial training on a workstation with an RTX 5080 at the plant.')],
      ['90 min',l('Desde el primer ejemplo hasta que el robot embaló las primeras piezas.','From the first example to packing the first parts.')],
      [l('Menos de 36 h','Under 36 h'),l('Desde la llegada a planta hasta completar la prueba con un 99,5 % de piezas embaladas.','From arrival at the plant to completing the run with 99.5% of parts packed.')]
    ],'nv-clocks')}
    <p>${l('Durante la enseñanza había doce piezas a la vista en dos filas de seis. En el ensayo llegaron grupos de cuatro en dos filas de dos. Cambió el entorno visual. Sigue pendiente medir cuánto costaría enseñar una pieza de geometría distinta.','The demonstrations showed twelve parts in two rows of six. The trial used groups of four in two rows of two. The visual arrangement changed. Teaching a part with a different shape still needs to be timed and costed.')}</p>
    <h3>${l('Éxito por intento y por pieza en 65 minutos','Success per attempt and per part over 65 minutes')}</h3>
    <div class="nv-tries"><figure><svg viewBox="0 0 300 120" aria-hidden="true">${dots}</svg><figcaption>${l('207 aciertos y 6 fallos, agrupados por resultado.','207 successes and 6 misses, grouped by outcome.')}</figcaption></figure>
      <div><p><strong>${percent(lang,100*207/213)}</strong> ${l('de los agarres. El robot acertó en 207 de 213 intentos.','of grasp attempts. The robot succeeded on 207 of 213 tries.')}</p>
      <p><strong>${percent(lang,runs[1].rate)}</strong> ${l('de las piezas. De las 207 recibidas, 206 llegaron a la caja.','of parts. Of 207 parts received, 206 reached the bin.')}</p></div></div>
    <p>${l('En cinco de los seis fallos quedó tiempo para volver a intentarlo. Una pieza puede requerir varios intentos. Sin un registro que vincule ambos, desconocemos cuántas piezas salieron bien a la primera.','Five of the six failed grasps left time for another try. One part can generate several attempts. Without a log linking them, we cannot calculate the share of parts packed on the first attempt.')}</p>
    <p class="nv-caption">${src('bleu',l('Vídeo 4 · Demostraciones','Video 4 · Teaching'),'#teaching-by-teleoperation')} · ${src('bleu',l('Vídeo 6 · Ensayo acelerado','Video 6 · Time-lapse'),'#results-of-a-1-hour-trial')}. ${l('Bleu sitúa la pérdida en el segundo 25 del vídeo, minuto 43 del ensayo. La grabación cubre los primeros 61 minutos.','Bleu locates the missed part at 00:25 in the video, minute 43 of the trial. The footage covers the first 61 minutes.')}</p>`));

  sections.push(section(3,l('Resultados · Dos visitas','Results · Two visits'),l('Variación del rendimiento entre ensayos','How performance varied across trials'),`
    <p class="nv-intro">${l('La primera prueba terminó con una parada por temperatura. Nueve días después, en la segunda visita, el equipo volvió a trabajar con los mismos once ejemplos seleccionados y una postura de espera revisada.','Heat ended the first run. Nine days later, the team returned with the same eleven selected examples and a revised waiting posture.')}</p>
    ${trials(lang)}
    <p class="nv-caption">${l('Cada fila representa un ensayo. La línea horizontal muestra el intervalo de confianza exacto del 95 %. El círculo hueco indica que faltan los recuentos para calcularlo. La línea vertical marca el objetivo. El signo ≤ indica un límite superior de temperatura.','Each row represents one trial. The horizontal line shows the exact 95% confidence interval. Open dots indicate missing counts, so the interval cannot be calculated. The vertical line marks the target. Values with ≤ are reported upper bounds for the shoulder.')}</p>
    ${list([
      [l('Primera visita','First visit'),l('A los 23 minutos el robot empezó a perder precisión. La articulación del hombro derecho llegó a 100 °C. El equipo detuvo el ensayo, bajó los brazos en espera, modificó ajustes y retiró un mal ejemplo de agarre antes de volver a entrenarlo. Es imposible aislar el efecto de cada cambio.','Precision began to drift after 23 minutes. The right shoulder joint reached 100 °C. The team stopped the run, lowered the waiting pose, adjusted settings and removed a poor grasp example before retraining. The effect of each change cannot be isolated.')],
      [l('Segunda visita','Second visit'),l('En 97 minutos logró 252 de 258 agarres y embaló 252 de 253 piezas. Según Bleu, una persona había dado la vuelta a la única pieza que escapó, una posición ausente en las demostraciones. La pieza permanece en el denominador.','In 97 minutes the robot made 252 successful grasps in 258 attempts and packed 252 of 253 parts. Bleu says a person had turned over the one missed part, a pose absent from training. It stays in the denominator.')]
    ])}
    <p>${l('El mejor resultado fue del 99,6 %. Su intervalo empieza en el 97,82 %. El rendimiento real podría ser inferior al 99 %. Sumar las pruebas ocultaría los cambios del sistema.','The best result was 99.6%. Its interval starts at 97.82%. A yield below 99% remains plausible. Pooling the runs would hide changes in the system.')}</p>
    <p class="nv-caption">${src('bleu',l('Ensayos de Bleu Robotics','Bleu Robotics trials'),'#first-trials')} · ${l('Cálculos de whyhumanoid. Método y supuestos en la sección 06.','Calculations by whyhumanoid. See section 06 for method and assumptions.')}</p>`));


  sections.push(section(4,l('Cadencia y coste','Timing and cost'),l('Cómo influye la velocidad de la línea','How line speed affects packing'),`
    <p class="nv-intro">${l('La máquina mueve la cinta por grupos de cuatro. Si el molde trabaja más deprisa, queda menos margen para localizar una pieza difícil y repetir un agarre.','The machine advances the belt in groups of four. A faster mould leaves less time to locate a difficult part and retry a grasp.')}</p>
    <figure class="nv-time">
      <figcaption>${l('Tiempo medio disponible por pieza dentro de cada ciclo de cuatro','Average time budget per part within a four-part cycle')}</figcaption>
      ${[74,50].map(sec=>`<div><span>${sec} s ÷ 4</span><svg aria-hidden="true" viewBox="0 0 300 18" preserveAspectRatio="none"><rect fill="#33373b" width="300" height="18"/><rect fill="${sec===74?'#f0a23b':'#d7d4ca'}" width="${300*sec/74}" height="18"/></svg><strong>${format(lang,sec/4)} s</strong></div>`).join('')}
      <p class="nv-caption">${l('74 s fue la mediana por ciclo en el ensayo de 65 minutos. En otras pruebas, Bleu registró ciclos de tan solo 50 s. Las barras muestran el tiempo medio disponible para cada pieza.','74 s was the median cycle time in the 65-minute run. Bleu observed cycles as short as 50 s in other trials. Bars show a theoretical time budget.')}</p>
    </figure>
    <p>${l('La diferencia equivale a seis segundos por pieza. El robot reparte el tiempo entre las cuatro, así que importa el orden de recogida. Dividir el ciclo por cuatro no mide la velocidad del brazo. Para saber por qué se pierde una pieza hacen falta los tiempos de llegada, agarre, reintento y avance de cinta.','The difference is six seconds per part. The robot shares time across all four parts, so pick order matters. Dividing the cycle by four cannot measure arm speed. To explain a loss, record arrival, grasp, retry and belt movement times.')}</p>
    <h3>${l('Alternativas para el mismo puesto','Alternatives for the same task')}</h3>
    ${list([
      [l('Puesto actual','Current workstation'),l('Medir el trabajo de la persona en todo el ciclo, incluido revisar, cambiar la caja, paletizar y resolver excepciones. Registrar qué tareas simultáneas realiza.','Time the operator’s full cycle, including inspection, bin changes, palletising and exceptions. Record other tasks performed at the same time.')],
      [l('Brazo fijo con visión','Fixed arm with vision'),l('Pedir una oferta para las mismas piezas y la misma calidad de salida. Medir el tiempo de ajuste y el coste de las pinzas al cambiar de referencia.','Request a quote for the same part mix and output quality. Measure changeover time and gripper costs when switching to another part.')],
      [l('G1-D sobre ruedas','Wheeled G1-D'),l('Comprobar el tiempo de enseñanza al cambiar de molde. Las ruedas permanecieron quietas al embalar. El ensayo aparte con un G1 con piernas duró 15 minutos y tuvo problemas de equilibrio sobre un palé.','Time the teaching process after a mould change. The wheels stayed still during packing. A separate 15-minute trial of a legged G1 faced balance problems on a pallet.')]
    ])}
    ${note(l('La unidad económica es la pieza aceptada','The economic unit is an accepted part'),l('Divide el coste anual de equipo e integración, operación, asistencia, cambios y rechazo entre las piezas aceptadas en ese año. Compara el mismo volumen y nivel de calidad. Faltan costes y horas evitables para calcular el retorno en Novares.','Divide annualised equipment and integration costs plus annual operations, support, changeover and reject costs by accepted parts in the same year. Compare equal volume and quality. Costs and avoidable labour hours at Novares remain unknown.'))}
    <p class="nv-caption">${src('bleu',l('Datos de ciclo y variantes del robot','Cycle data and robot variants'),'#moulding-line-and-operation')} · ${l('Cálculo y criterios de comparación de whyhumanoid.','Time budgets and comparison criteria by whyhumanoid.')}</p>`));

  sections.push(section(5,l('Propuesta de whyhumanoid','Proposed by whyhumanoid'),l('Cómo evaluar un turno completo','How to evaluate a full shift'),`
    <p class="nv-intro">${l('Antes de repetir la prueba, la planta y el integrador deberían acordar qué pieza cuenta como aceptada, qué puede hacer una persona y qué obliga a parar. Esta propuesta sirve para diseñar esa prueba.','Before a repeat trial, the plant and integrator should agree on what counts as an accepted part, what a person may do and when work must stop. This proposal is a starting point for that trial.')}</p>
    ${list([
      [l('01 · Fijar el alcance','01 · Define scope'),l('Anotar robot, versión del software, modelo entrenado, pinzas, postura y disposición de la cinta. Acordar por anticipado los turnos, referencias, velocidades y cambios de caja que se van a observar. Conservar también los turnos interrumpidos.','Record robot, software version, trained model, grippers, posture and conveyor layout. Agree in advance on shifts, part types, speeds and bin changes. Keep interrupted shifts in the record.')],
      [l('02 · Contar cada pieza','02 · Track every part'),l('Asignar un identificador por pieza y lote. La planta verifica que llega a la caja correcta, a tiempo y sin daños. Publicar por separado éxito al primer intento, éxito tras reintentos, asistencia y rechazo. Si interviene una persona, conservar la pieza y registrar la ayuda.','Assign a part and batch ID. Plant staff verify the correct bin, deadline and absence of damage. Report first-pass success, success after retries, assistance and rejects separately. If a person intervenes, retain the part in the count and log the help.')],
      [l('03 · Medir el servicio','03 · Measure service'),l('Registrar piezas aceptadas por hora programada, minutos de parada, intervenciones por mil piezas y tiempo de recuperación. Comparar por turno y referencia frente al puesto actual. Registrar por separado la retirada y el apilado de cajas.','Track accepted parts per scheduled hour, downtime, interventions per thousand parts and recovery time. Compare against the current station by shift and part type. Record bin removal and stacking separately.')],
      [l('04 · Proteger a las personas','04 · Protect people'),l('Revisar con personal competente los riesgos de atrapamiento, caída de piezas, calor y circulación junto al palé. Solicitar pruebas de parada segura, criterios térmicos del fabricante, responsable de rearme y registro de incidentes y exposición. Una temperatura interna por sí sola no acredita seguridad.','Have qualified staff assess trapping, dropped parts, thermal risks and traffic near the pallet. Ask for safe-stop evidence, manufacturer thermal criteria, restart authority and incident and exposure logs. Internal temperature alone cannot establish safety.')],
      [l('05 · Controlar el acceso','05 · Control access'),l('Documentar quién puede teleoperar, actualizar o cambiar la tarea, cómo se autorizan y registran esos cambios y cómo se recupera una versión aprobada. Aclarar si se guardan imágenes, quién accede y cuándo se borran. El entrenamiento local deja abiertas estas cuestiones.','Document who may teleoperate, update or change the task, how changes are authorised and logged, and how an approved version can be restored. Check whether images are kept, who can view them and when they are deleted. Local training leaves these questions open.')]
    ])}
    ${note(l('¿Cuándo ampliar la prueba?','When should the trial expand?'),l('Solo tras revisar conjuntamente rendimiento por referencia, tiempo de ayuda, coste y validación de seguridad. Si cambia una condición relevante, registra una nueva versión de la prueba.','Review yield by part type, assistance time, cost and safety validation together before expanding. Record a new trial version when a material condition changes.'))}
    <p class="nv-caption">${l('Referencias de prevención y seguridad industrial','Safety and operational technology references')} · ${src('insst','INSST')} · ${src('nist','NIST SP 800-82 Rev. 3')}</p>`));

  const refs=[
    ['Novares','novares',l('17 nov 2026 · La planta comunica 60 minutos y 200 ciclos en autonomía, un 99,5 % en manipulación de piezas y un 95 % en cajas. No asigna un recuento a cada porcentaje. Conservamos esas cifras por separado.','17 Nov 2026 · The plant reports 60 minutes and 200 autonomous cycles, 99.5% for part handling and 95% for box handling. It gives no count for each percentage. We keep these figures separate.')],
    ['Innov8 Robotics','innov8',l('16 nov 2026 · El integrador cita tres meses de preparación y once minutos de aprendizaje. Su definición no permite equiparar esos minutos al tiempo de cómputo que mide Bleu.','16 Nov 2026 · The integrator mentions three months of preparation and eleven minutes of learning. Its definition does not establish equivalence with the compute time measured by Bleu.')],
    ['Bleu Robotics','bleu',l('20 nov 2026 · El proveedor de software describe las dos visitas, la configuración, los vídeos y los cinco ensayos. Los gráficos parten de estos recuentos. El ensayo de 65 minutos no se suma a la hora del comunicado de Novares.','20 Nov 2026 · The software supplier describes both visits, configuration, videos and five runs. Its counts underpin the charts. We do not add the 65-minute trial to the hour reported by Novares.')],
    ['Le Café du Geek','obs',l('19 nov 2026 · Crónica de una visita a la planta. El periodista distingue dos robots. La observación de traslados de cajas no constituye una medición de la fiabilidad conjunta.','19 Nov 2026 · A site visit account describes two robots. Observing bin transfers does not establish combined reliability.')],
    ['Unitree','unitree',l('Ficha del fabricante para la familia G1-D. La configuración concreta de Seseña procede del informe del equipo que la utilizó.','Manufacturer information on the G1-D family. We use the trial team’s report to identify the configuration used at Seseña.')]
  ];
  sections.push(section(6,l('Método y fuentes','Method and sources'),l('Qué podemos verificar','What we can verify'),`
    <p class="nv-intro">${l('Novares definió el trabajo, Innov8 integró el sistema, Unitree fabricó el robot y Bleu Robotics desarrolló el software. Los participantes describen un mismo proyecto desde perspectivas distintas.','Novares defined the job, Innov8 integrated the system, Unitree built the robot and Bleu Robotics developed the software. The participants describe the same project from different perspectives.')}</p>
    ${list(refs.map(([name,id,info])=>[src(id,name+' ↗'),info]))}
    <h3>${l('Cómo leer los intervalos','How to read the intervals')}</h3>
    <p>${l('Dividimos piezas embaladas entre piezas recibidas y redondeamos al final. Para cada prueba con recuentos calculamos un intervalo binomial bilateral exacto de Clopper y Pearson al 95 %. Suponemos piezas independientes y una probabilidad estable durante la prueba. Las piezas agrupadas y el calentamiento pueden incumplir esos supuestos.','We divide parts packed by parts received and round only at the end. For each run with counts we compute a two-sided 95% exact Clopper-Pearson binomial interval. This assumes independent parts and a stable success probability within each run. Grouped arrivals and thermal drift can violate those assumptions.')}</p>
    <p>${l('El intervalo refleja la incertidumbre de la estimación. Por sí solo no permite anticipar el resultado del próximo turno. El contraste con los objetivos es un análisis de whyhumanoid. Las fuentes revisadas no acreditan un contrato de aceptación, una compra en serie ni operación continuada.','The interval expresses uncertainty about the proportion. It cannot predict the next shift. The threshold comparison is our own analysis. The reviewed sources do not establish an acceptance contract, a fleet purchase or sustained operation.')}</p>
    <p class="nv-caption">${src('stats',l('Método estadístico · NIST','Statistical method · NIST'))} · ${link('https://whyhumanoid.com'+csvPath,l('Descargar datos de los cinco ensayos (CSV)','Download all five runs (CSV)'))}</p>
    ${note(l('Datos necesarios para comprobar la continuidad','Evidence needed to assess sustained use'),l('Desde la segunda visita, ¿cuántos turnos completos ha trabajado el G1-D, con cuántas referencias y con cuántas intervenciones por cada mil piezas?','Since the second visit, how many full shifts has the G1-D worked, across how many part types and with how many interventions per thousand parts?'))}
    <p class="nv-caption">${l('Investigación editorial de whyhumanoid a partir de fuentes públicas. No implica relación comercial con las empresas citadas ni certifica la instalación.','Editorial research by whyhumanoid using public sources. Inclusion implies no commercial relationship with the companies mentioned. This study does not certify the installation.')}</p>`));
  const controls=`<nav class="nv-actions" aria-label="${l('Recursos del caso','Case resources')}">
    <a lang="${alt}" hreflang="${alt}" href="${casePaths[alt]}">${l('Read in English','Leer en español')}</a>
    <a href="${pdf}?v=${version(pdf.slice(1))}" download>${l('Descargar PDF · 6 páginas','Download PDF · 6 pages')}</a>
    <a href="${csvPath}" download>${l('Datos CSV','CSV data')}</a><a href="#nv-6">${l('Fuentes','Sources')}</a></nav>`;
  const body=`<article class="nv" lang="${lang}">${controls}${sections.join('\n')}
    <div class="nv-back"><a href="/deployments/unitree-novares-sesena-poc-2026/" hreflang="en">${l('Ficha de Novares en el catálogo (inglés)','Novares deployment record')}</a><a href="${paths[lang]}">${l('Cómo evaluar un despliegue en tu empresa','How to assess a deployment at your company')} →</a></div>
  </article>`;
  return {title:title+' · whyhumanoid',description,body};
}
