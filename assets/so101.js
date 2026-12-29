(() => {
  'use strict';
  const root=document.getElementById('build');
  if(!root) return;
  const $=id=>root.querySelector('#so-'+id);
  const links=[...root.querySelectorAll('a[href]')].map(a=>a.getAttribute('href'));
  const hf=links.find(s=>s.includes('huggingface.co')),repo=links.find(s=>s.includes('/tree/'));
  const families=[
    ['Base','Printed base','Locates the first motor and supports its housing. The upstream print guide suggests PLA+.', 'Could a local print shop hold the bore spacing? Request a dimensional report and a sample fit check.', 'structural_part',repo],
    ['Servo','Joint 1 · STS3215','Rotates the shoulder pan. This follower example uses the 7.4 V C001, 1/345 variant. The leader uses a different first-joint ratio (1/191).','Check the exact part code and output interface against the kit. A generic actuator listing cannot confirm interchangeability.','actuator',repo],
    ['Horns','Upper and lower horns','Transfer rotation at the joint. The upper horn takes one M3×6 mm screw. The lower horn needs none in this step.','Check whether both horns ship with the servo. Verify spline fit and runout before proposing a machined substitute.','actuator',hf],
    ['Holder','First motor holder','Retains the seated motor with two additional M2×6 mm screws. Confirm print revision against the assembly guide.','Compare additive production with tooling only after checking volume, orientation and hole alignment on a sample.','structural_part',hf],
    ['Screws','Two fastener sizes','Four M2×6 mm screws retain the motor and two retain the holder. One M3×6 mm screw secures the upper horn.','Ask the kit supplier to confirm included quantities, thread specifications and head clearance.','structural_part',hf]
  ];
  const bom=[['Printed base',1,0],['STS3215 · C001',1,1],['Drive horns',2,2],['First motor holder',1,3],['M2×6 mm',6,4],['M3×6 mm',1,4]];
  const steps=[
    ['Prepare base','Identify the printed base and the preconfigured follower servo, ID 1.',0,[0]],
    ['Fit horns','Fit both horns to the servo. Only the upper horn takes the M3×6 mm screw.',2,[1,2]],
    ['Seat servo','Place the first servo in the base and allocate four M2×6 mm screws.',1,[1]],
    ['Fit holder','Fit the first holder and allocate the last two M2×6 mm screws. Stop before the shoulder.',3,[3,4]]
  ];
  const questions=[
    ['How many M2×6 mm screws does this stage use?',['Four','Six'],1,'Four retain the motor and two retain the holder.'],
    ['At a fixed angle, what doubles when the radius doubles?',['Arc length','Rated payload'],0,'Arc length is proportional to radius. This model cannot estimate payload.']
  ];
  let count=0,run=null;
  const correct=new Set();
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b};
  const figures=[...root.querySelectorAll('.so-diagram [data-part]')];
  function inspect(i){
    const [,title,role,check,family,source]=families[i];
    root.querySelectorAll('[data-part]').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.part===i)));
    const qty=bom.filter(row=>row[2]===i).map(([item,n])=>n+' × '+item).join(' · ');
    $('info').innerHTML='<h3>'+title+'</h3><span class="so-tag">'+qty+'</span><p>'+role+'</p><p class="so-muted">'+check+'</p><a href="'+source+'">Source</a> · <a href="/components/?fam='+family+'#catalogue">Explore family</a>';
  }
  families.forEach(([label],i)=>{
    const b=button(label,()=>inspect(i));b.dataset.part=i;$('parts').append(b);
    const g=figures.find(el=>+el.dataset.part===i);g.setAttribute('tabindex','0');g.setAttribute('role','button');g.setAttribute('aria-label',label);
    g.onclick=b.onclick;g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();inspect(i)}};
  });
  const prices=bom.map(([name,qty])=>{
    const row=document.createElement('label'),desc=document.createElement('span'),p=document.createElement('input');
    desc.textContent=qty+' × '+name;
    Object.assign(p,{type:'number',min:'0',max:'1000000',step:'0.01',placeholder:'Unknown'});
    p.setAttribute('aria-label',name+' unit price');row.append(desc,'Per unit',p);$('list').append(row);return p;
  });
  const today=new Date().toISOString().slice(0,10);
  $('date').max=today;
  const num=e=>e.validity.valid&&e.value!==''?e.valueAsNumber:null;
  const round=n=>+n.toFixed(5);
  function estimate(){
    const currency=$('currency').value.toUpperCase(),date=$('date').value||null;
    const valid=/^[A-Z]{3}$/.test(currency);
    const rows=bom.map(([part,qty,i],j)=>({part,qty,unitPrice:num(prices[j]),source:families[i][5],role:families[i][2],supplierCheck:families[i][3],catalogue:'https://whyhumanoid.com/components/?fam='+families[i][4]+'#catalogue'}));
    const known=rows.filter(r=>r.unitPrice!==null);
    const subtotal=known.length?known.reduce((sum,r)=>sum+Math.round(r.unitPrice*100)*r.qty,0)/100:null;
    const mass=num($('mass')),rate=num($('rate'));
    const material=mass!==null&&rate!==null?round(mass*rate/1000):null;
    const problem=!valid?'Use a three-letter currency code.':prices.some(p=>!p.validity.valid)?'Check prices. Enter non-negative amounts with up to two decimals.':!$('date').validity.valid||known.length&&!date?'Provide a valid quote date up to today.':material===null?'Check mass and price in the filament estimate.':'';
    $('material').textContent=material===null||!valid?'Enter a valid mass, rate and currency.':mass+' g ÷ 1,000 × '+rate+' = '+currency+' '+material.toFixed(2)+' (assumption only)';
    $('total').textContent=problem||(subtotal===null?'Prices unknown · No subtotal':known.length+'/6 lines priced · '+(known.length===6?'Total ':'Partial subtotal ')+currency+' '+subtotal.toFixed(2)+' · '+date);
    return {problem,rows,subtotal,currency,date,unpriced:rows.length-known.length,assumedFilament:{massG:mass,pricePerKg:rate,estimate:material,includedInSubtotal:false}};
  }
  function ready(){
    const e=estimate(),ok=!!run&&correct.size===2&&!e.problem&&count===4;
    $('brief').disabled=$('json').disabled=!ok;
    $('ready').textContent=e.problem||(ok?'Ready for local review. No project will be created.':'Complete the build, run a turn and check both answers to export.');
  }
  function clear(){
    run=null;$('arc').setAttribute('d','');$('dot').setAttribute('cx',155);$('dot').setAttribute('cy',140);
    $('instant').textContent='';$('frame').disabled=true;
    $('output').textContent=count===4?'Run the turn to calculate an endpoint.':'Complete all four assembly steps first.';ready();
  }
  function assemble(n){
    count=n;
    $('shell').classList.toggle('installed',n>=1);
    $('drive').classList.toggle('loose',n===2);
    $('drive').classList.toggle('installed',n>=3);
    $('mount').classList.toggle('installed',n>=3);
    $('retain').classList.toggle('installed',n===4);
    $('progress').textContent=n+' / 4 assembled';
    $('flow').innerHTML=steps.map(([title],i)=>'<li '+(i===n?'aria-current="step"':i<n?'class="done"':'')+'>'+(i<n?'✓ ':'')+(i+1)+'. '+title+(i<3?' →':'')+'</li>').join('');
    const done=steps.slice(0,n).flatMap(s=>s[3]);
    figures.forEach(g=>g.classList.toggle('done',done.includes(+g.dataset.part)));
    $('guide').textContent=n<4?steps[n][1]:'Base complete. Review the parts or run a virtual turn below.';
    $('add').disabled=n===4;$('add').textContent=n===4?'Assembled':steps[n][0];
    $('undo').disabled=$('reset').disabled=!n;$('controls').disabled=n!==4;
    inspect(n===4?4:steps[n][2]);clear();
  }
  $('add').onclick=()=>assemble(count+1);$('undo').onclick=()=>assemble(count-1);
  $('reset').onclick=()=>{correct.clear();$('quiz').querySelectorAll('button').forEach(b=>b.removeAttribute('aria-pressed'));$('quiz').querySelectorAll('p').forEach(p=>p.textContent='');assemble(0)};
  [...prices,$('date'),$('currency'),$('mass'),$('rate')].forEach(el=>el.oninput=ready);
  $('angle').oninput=$('radius').oninput=clear;
  function point(r,a){const t=a*Math.PI/180;return {x:round(r*Math.cos(t)),y:round(r*Math.sin(t)),arc:round(r*Math.abs(t))}}
  function draw(){
    const {radiusMm:r,angleDeg:a}=run,u=+$('frame').value/100;
    const path=[];
    for(let i=0;i<=100;i++){
      const p=point(r,a*u*i/100),x=155+p.x*115/r,y=140-p.y*115/r;
      path.push((i?'L':'M')+x+' '+y);
      if(i===100){$('dot').setAttribute('cx',x);$('dot').setAttribute('cy',y);$('instant').textContent=round(a*u)+'° · ('+p.x.toFixed(2)+', '+p.y.toFixed(2)+') mm · scaled to radius'}
    }
    $('arc').setAttribute('d',path.join(' '));
  }
  $('frame').oninput=draw;
  $('test').onclick=()=>{
    clear();const r=num($('radius')),a=num($('angle'));
    if(r===null||a===null){$('output').textContent='Use whole numbers, 1–500 mm and −180° to 180°.';return}
    const p=point(r,a);run={radiusMm:r,angleDeg:a,endMm:p};
    $('frame').disabled=false;$('frame').value=100;draw();
    $('output').textContent='End ('+p.x.toFixed(2)+', '+p.y.toFixed(2)+') mm · Arc '+p.arc.toFixed(2)+' mm';ready();
  };
  questions.forEach(([q,options,key,why],i)=>{
    const group=document.createElement('fieldset'),hint=document.createElement('p');
    hint.setAttribute('role','status');group.innerHTML='<legend>'+q+'</legend>';
    const choices=document.createElement('div');choices.className='so-buttons';
    options.forEach((v,j)=>choices.append(button(v,()=>{
      [...choices.children].forEach((el,k)=>el.setAttribute('aria-pressed',String(k===j)));
      if(j===key)correct.add(i);else correct.delete(i);
      hint.textContent=(j===key?'Correct. ':'Try again. ')+why;ready();
    })));
    group.append(choices,hint);$('quiz').append(group);
  });
  function save(json){
    const e=estimate();if(!run||count!==4||correct.size!==2||e.problem)return;
    const scope='SO-101 follower · stage 1 through motor holder only · virtual assembly';
    const limits='Assumed planar radius, positive rotation counterclockwise from +X. No hardware test, reach, payload, compatibility or supplier validation. Prices entered locally, excluding freight and tax.';
    const data={version:1,scope,steps:steps.map(s=>s[0]),reference:'7.4 V C001 1/345, joint 1',limits,run,bom:e,checks:questions.map(([q,o,j])=>[q,o[j]]),links:[...new Set(links.filter(l=>!l.startsWith('#')).map(l=>new URL(l,'https://whyhumanoid.com/other-robots/so-arm101/').href))],sourcesChecked:'2026-12-29'};
    const lines=[scope,data.reference,limits,data.steps.join(' → '),$('output').textContent,'Radius '+run.radiusMm+' mm, turn '+run.angleDeg+' degrees. Arc = radius × absolute angle in radians.','',...e.rows.map(r=>r.qty+' × '+r.part+' | unit price '+(r.unitPrice??'unknown')+' | '+r.source+' | '+r.catalogue+'\n'+r.role+'\n'+r.supplierCheck),$('total').textContent,'Separate material estimate: '+$('material').textContent,'',...data.checks.map(v=>v.join(' ')),'Review print revision, measured fit and documented costs before specifying a pilot.','Sources checked '+data.sourcesChecked,...data.links];
    const url=URL.createObjectURL(new Blob([json?JSON.stringify(data,null,2):lines.join('\n')],{type:json?'application/json':'text/plain'}));
    const a=document.createElement('a');a.href=url;a.download='so101-base-study.'+(json?'json':'txt');a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  $('brief').onclick=()=>save(false);$('json').onclick=()=>save(true);assemble(0);
})();
