(() => {
  'use strict';
  const root=document.getElementById('build');
  if(!root) return;
  const $=id=>root.querySelector('#so-'+id);
  const links=[...root.querySelectorAll('a[href]')].map(a=>a.getAttribute('href'));
  // The five families are written in the page so they read without JavaScript; this script only reads them.
  const families=[...root.querySelectorAll('.so-family')].map(el=>{
    const k=key=>el.querySelector('[data-k="'+key+'"]').textContent.trim();
    const [source,catalogue]=[...el.querySelectorAll('p a')].map(a=>a.getAttribute('href'));
    return {el,label:el.querySelector('h3').textContent.replace(/^\d+\s+/,''),role:k('role'),depends:k('depends'),process:k('process'),capability:k('capability'),inspection:k('inspection'),source,catalogue};
  });
  const shortLabels=['Base','Servo','Horns','Holder','Screws'];
  const bom=[['Printed base',1,0],['STS3215 · 7.4 V · C001 · 1/345',1,1],['Drive horn',2,2],['First motor holder',1,3],['M2×6 mm screw',6,4],['M3×6 mm screw',1,4]];
  // Order follows the LeRobot SO-101 guide for motor 1: seat the motor, fit the holder, then the horns. Stop before the shoulder.
  const steps=[
    ['Prepare base','Identify the printed base and the follower servo, already set to ID 1.',0,[0]],
    ['Seat servo','Seat the servo in the base and fix it with four M2×6 mm screws.',1,[1]],
    ['Fit holder','Slide on the first motor holder and fix it with the last two M2×6 mm screws.',3,[3]],
    ['Fit horns','Fit both horns. Only the upper horn takes the M3×6 mm screw. Stop before the shoulder.',2,[2,4]]
  ];
  const questions=[
    ['How many M2×6 mm screws does this stage use?',['Four','Six'],1,'Four fix the servo to the base and two fix the holder.'],
    ['At a fixed angle, what doubles when the radius doubles?',['Arc length','Rated payload'],0,'Arc length is proportional to radius. This model cannot estimate payload.']
  ];
  let count=0,run=null;
  const correct=new Set();
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b};
  const figures=[...root.querySelectorAll('.so-diagram [data-part]')];
  function inspect(i){
    root.querySelectorAll('[data-part]').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.part===i)));
    families.forEach((f,j)=>{f.el.hidden=j!==i});
  }
  families.forEach((f,i)=>{
    const b=button(shortLabels[i],()=>inspect(i));b.dataset.part=i;$('parts').append(b);
    const g=figures.find(el=>+el.dataset.part===i);g.setAttribute('tabindex','0');g.setAttribute('role','button');g.setAttribute('aria-label','Inspect '+f.label);
    g.onclick=b.onclick;g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();inspect(i)}};
  });
  $('list').textContent='';
  const prices=bom.map(([name,qty])=>{
    const row=document.createElement('label'),desc=document.createElement('span'),p=document.createElement('input');
    desc.textContent=qty+' × '+name;
    Object.assign(p,{type:'number',min:'0',max:'1000000',step:'0.01',placeholder:'Unknown'});
    p.setAttribute('aria-label',name+' unit price');row.append(desc,'Per unit',p);$('list').append(row);return p;
  });
  const now=new Date(),today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  $('date').max=today;
  const num=e=>e.validity.valid&&e.value!==''?e.valueAsNumber:null;
  const blank=e=>e.value===''&&!e.validity.badInput;
  const round=n=>+n.toFixed(5);
  function estimate(){
    const currency=$('currency').value.trim().toUpperCase(),date=$('date').value||null;
    const valid=/^[A-Z]{3}$/.test(currency);
    const rows=bom.map(([part,qty,i],j)=>({part,qty,unitPrice:num(prices[j]),family:families[i].label,role:families[i].role,dependsOn:families[i].depends,materialAndProcess:families[i].process,capabilityQuestion:families[i].capability,inspectionQuestion:families[i].inspection,source:new URL(families[i].source,location.href).href,catalogue:new URL(families[i].catalogue,location.href).href}));
    const known=rows.filter(r=>r.unitPrice!==null);
    const subtotal=known.length?known.reduce((sum,r)=>sum+Math.round(r.unitPrice*100)*r.qty,0)/100:null;
    const m=$('mass'),k=$('rate'),mass=num(m),rate=num(k);
    const skipped=blank(m)&&blank(k);
    const material=mass!==null&&rate!==null&&valid?round(mass*rate/1000):null;
    const priceProblem=!valid?'Use a three-letter currency code, such as EUR.':prices.some(p=>!p.validity.valid)?'Check prices. Enter non-negative amounts with up to two decimals.':!$('date').validity.valid?'Use a valid quote date, no later than today.':known.length&&!date?'Add the quote date. Prices stay unknown until dated.':'';
    const materialProblem=skipped||material!==null||!valid?'':'Check the filament estimate: enter both mass (0.1 to 10,000 g) and price per kg, or leave both blank.';
    $('material').textContent=!valid?'Enter a valid currency first.':skipped?'Not estimated.':material===null?materialProblem:mass+' g ÷ 1,000 × '+rate+' '+currency+'/kg = '+currency+' '+material.toFixed(2)+' (assumption only, not in the subtotal)';
    $('total').textContent=priceProblem||(subtotal===null?'Prices unknown · No subtotal':known.length+'/6 lines priced · '+(known.length===6?'Total of entered prices ':'Partial subtotal ')+currency+' '+subtotal.toFixed(2)+' · quoted '+date+' · excludes freight and tax');
    return {problem:priceProblem||materialProblem,rows,subtotal,currency:valid?currency:null,quoteDate:date,unpriced:rows.length-known.length,assumedFilament:skipped?null:{massG:mass,pricePerKg:rate,estimate:material,includedInSubtotal:false}};
  }
  function ready(){
    const e=estimate(),ok=!!run&&correct.size===2&&!e.problem&&count===4;
    $('brief').disabled=$('json').disabled=!ok;
    $('ready').textContent=e.problem||(ok?'Ready to download. Nothing is sent or saved; no project will be created.':'Complete the build, run a turn and answer both questions correctly to export.');
  }
  function clear(){
    run=null;$('arc').setAttribute('d','');$('dot').setAttribute('cx',155);$('dot').setAttribute('cy',140);
    $('instant').textContent='';$('frame').disabled=true;
    $('output').textContent=count===4?'Run the turn to calculate an endpoint.':'Complete all four assembly steps first.';ready();
  }
  function assemble(n){
    count=n;
    $('shell').classList.toggle('installed',n>=1);
    $('drive').classList.toggle('loose',n===1);
    $('drive').classList.toggle('installed',n>=2);
    $('mount').classList.toggle('installed',n>=2);
    $('retain').classList.toggle('installed',n>=3);
    $('horns').classList.toggle('installed',n===4);
    $('progress').textContent=n+' / 4 assembled';
    $('flow').innerHTML=steps.map(([title],i)=>'<li '+(i===n?'aria-current="step"':i<n?'class="done"':'')+'>'+(i<n?'✓ ':'')+(i+1)+'. '+title+'</li>').join('');
    const done=steps.slice(0,n).flatMap(s=>s[3]);
    figures.forEach(g=>g.classList.toggle('done',done.includes(+g.dataset.part)));
    $('guide').textContent=n<4?'Next: '+steps[n][1]:'Base complete. Review the parts or run a virtual turn below.';
    $('add').disabled=n===4;$('add').textContent=n===4?'Assembled':(n+1)+'. '+steps[n][0];
    $('undo').disabled=$('reset').disabled=!n;$('controls').disabled=n!==4;
    inspect(n===4?4:steps[n][2]);clear();
  }
  $('add').onclick=()=>assemble(count+1);$('undo').onclick=()=>assemble(count-1);
  $('reset').onclick=()=>{correct.clear();$('quiz').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));$('quiz').querySelectorAll('p').forEach(p=>p.textContent='');assemble(0)};
  [...prices,$('date'),$('currency'),$('mass'),$('rate')].forEach(el=>el.oninput=ready);
  // Any change to the inputs invalidates the last result instead of leaving a stale value on screen.
  $('angle').oninput=$('radius').oninput=clear;
  function point(r,a){const t=a*Math.PI/180;return {x:round(r*Math.cos(t))||0,y:round(r*Math.sin(t))||0,arc:round(r*Math.abs(t))}}
  function draw(){
    const {radiusMm:r,angleDeg:a}=run,u=+$('frame').value/100;
    const path=[];
    for(let i=0;i<=100;i++){
      const p=point(r,a*u*i/100),x=155+p.x*115/r,y=140-p.y*115/r;
      path.push((i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2));
      if(i===100){$('dot').setAttribute('cx',x);$('dot').setAttribute('cy',y);$('instant').textContent=round(a*u)+'° · ('+p.x.toFixed(2)+', '+p.y.toFixed(2)+') mm · drawn to scale of the radius'}
    }
    $('arc').setAttribute('d',path.join(' '));
  }
  $('frame').oninput=draw;
  $('test').onclick=()=>{
    clear();const r=num($('radius')),a=num($('angle'));
    if(r===null||a===null){$('output').textContent='Use whole numbers: radius 1 to 500 mm, turn −180° to 180°.';return}
    const p=point(r,a);run={radiusMm:r,angleDeg:a,endMm:{x:p.x,y:p.y},arcMm:p.arc};
    $('frame').disabled=false;$('frame').value=100;draw();
    $('output').textContent='End ('+p.x.toFixed(2)+', '+p.y.toFixed(2)+') mm · Arc '+p.arc.toFixed(2)+' mm';ready();
  };
  questions.forEach(([q,options,key,why],i)=>{
    const group=document.createElement('fieldset'),legend=document.createElement('legend'),hint=document.createElement('p');
    legend.textContent=q;hint.setAttribute('role','status');
    const choices=document.createElement('div');choices.className='so-buttons';
    options.forEach((v,j)=>{const b=button(v,()=>{
      [...choices.children].forEach((el,k)=>el.setAttribute('aria-pressed',String(k===j)));
      if(j===key)correct.add(i);else correct.delete(i);
      hint.textContent=(j===key?'Correct. ':'Not quite. ')+why;ready();
    });b.setAttribute('aria-pressed','false');choices.append(b)});
    group.append(legend,choices,hint);$('quiz').append(group);
  });
  function save(json){
    const e=estimate();if(!run||count!==4||correct.size!==2||e.problem)return;
    const scope='SO-101 follower · stage 01, base through the first motor holder and horns, before the shoulder · virtual assembly';
    const limits='Assumed planar radius, positive rotation counterclockwise from +X. No hardware test, reach, payload, compatibility or supplier validation. Prices entered locally, excluding freight and tax.';
    const {problem,...bomData}=e;
    const data={version:2,kind:'so101-stage01-local-study',scope,steps:steps.map(s=>s[0]),reference:'Follower joint 1: STS3215, 7.4 V, C001, 1/345. The leader uses 1/191 at joint 1.',formula:'theta = degrees × π / 180; x = r cos theta; y = r sin theta; arc = r |theta|',limits,run,bom:bomData,checks:questions.map(([q,o,j])=>[q,o[j]]),links:[...new Set(links.filter(l=>!l.startsWith('#')).map(l=>new URL(l,'https://whyhumanoid.com/other-robots/so-arm101/').href))],sourcesChecked:'2026-12-29',createdLocally:new Date().toISOString()};
    const lines=[scope,data.reference,limits,data.steps.join(' → '),$('output').textContent,'Radius '+run.radiusMm+' mm, turn '+run.angleDeg+' degrees. '+data.formula,'',...e.rows.map(r=>r.qty+' × '+r.part+' | unit price '+(r.unitPrice??'unknown')+' | '+r.source+' | '+r.catalogue+'\nRole: '+r.role+'\nDepends on: '+r.dependsOn+'\nMaterial and process: '+r.materialAndProcess+'\nCapability question: '+r.capabilityQuestion+'\nInspection question: '+r.inspectionQuestion),'',$('total').textContent,'Separate material estimate: '+$('material').textContent,'',...data.checks.map(v=>v.join(' ')),'Review print revision, measured fit and dated quotes before specifying a pilot.','Sources checked '+data.sourcesChecked,...data.links];
    const url=URL.createObjectURL(new Blob([json?JSON.stringify(data,null,2):lines.join('\n')],{type:json?'application/json':'text/plain'}));
    const a=document.createElement('a');a.href=url;a.download='so101-base-study.'+(json?'json':'txt');root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  $('brief').onclick=()=>save(false);$('json').onclick=()=>save(true);assemble(0);
})();
