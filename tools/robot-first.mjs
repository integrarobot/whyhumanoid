import {renderFieldCases} from './field-cases.mjs';
import {readFileSync} from 'node:fs';
import {previewGraph} from './relations.mjs';
import {robotDisplayName} from './robot-presentation.mjs';
const read = f=>JSON.parse(readFileSync(new URL('../'+f,import.meta.url)));
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const unique = a=>[...new Set(a)];
const unknown = /^(\s*|n\/a|not (disclosed|published|verified|known|available|recorded)|unknown|-)$/i;
const stage = rows=>{
  const has = x=>rows.some(r=>r.operational_status===x);
  if(has('operational'))return 'operation';
  if(has('pilot')||has('testing'))return 'pilot';
  if(has('planned'))return 'plan';
  return 'other';
};
function caseEvidence(cases){
  const operation=cases.filter(x=>x.status==='operation').length;
  const customer=cases.filter(x=>x.rows.some(r=>r.verification_status==='customer_confirmed'&&r.organization_role==='customer_operator')).length;
  const vendors=cases.filter(x=>x.status!=='operation'&&x.rows.some(r=>r.operational_status==='vendor_claimed_operational')).length;
  const countries=unique(cases.flatMap(x=>x.rows.map(r=>r.country)).filter(x=>x&&!unknown.test(x)));
  return {operation,customer,vendors,countries,trial:cases.filter(c=>c.status==='pilot').length};
}
const byCaseCount=(a,b)=>b.cases.length-a.cases.length||b.evidence.operation-a.evidence.operation||b.evidence.customer-a.evidence.customer||a.id-b.id;
const catalogue = new WeakMap();
export function robotIndex(model){
  if(catalogue.has(model))return catalogue.get(model);
  const links=new Map(previewGraph().graph.records.map(x=>[x.record_id,x]));
  const scope=new Map(read('data/deployments/robot-scope.json').entries.map(e=>[e.entry_id,e]));
  const classed=new Set(read('tools/catalogue-classification.json').records.map(x=>x.id));
  const parts=read('data/components/robot-relations.json').relations;
  const offers=read('data/commercial-offers/atlas.json').offers;
  const robots=model.robots.map(rb=>{
    const cases=[],family_cases=[];
    for(const c of model.cases){
      const linked=c.public_records.filter(r=>links.get(r.record_id)?.robot===rb.id);
      const direct=linked.filter(r=>links.get(r.record_id).level==='model');
      const rows=direct.length?direct:linked;
      if(!rows.length)continue;
      const mixed=(scope.get(c.id)?.other_robots_cases??[]).filter(o=>o.humanoid_coexistence==='documented');
      (direct.length?cases:family_cases).push({id:c.id,path:'/deployments/'+c.slug+'/',status:stage(rows),rows,mixed});
    }
    const integrators=model.integrators.providers.filter(p=>p.links.robots.some(x=>x.id===rb.id)).map(p=>p.display_name||p.name);
    const evidence=caseEvidence(cases);
    const components=parts.filter(p=>Number(p.robot_model_id)===rb.id);
    const terms=offers.filter(o=>o.model_refs.some(x=>x.kind==='humanoid'&&x.id===rb.id&&x.scope==='exact_model')).map(o=>({id:o.offer_id,mode:o.modality_label,url:o.enquiry_url,status:o.offer_status}));
    return {id:rb.id,name:robotDisplayName(rb.name),lab:rb.lab,path:rb.path,identified:!classed.has(rb.id),cases,family_cases,integrators,evidence,components,terms};
  }).sort(byCaseCount);
  const result={version:1,snapshot:model.depSnapshot,method:'One deployment ID per model. The strongest reported stage in model-linked records is historical. Operation excludes supplier-only operational claims. Pilot includes tests. Family-only evidence stays separate. Integrators name the platform. No certification or endorsement is implied.',robots};
  catalogue.set(model,result);return result;
}
const priceText=r=>{
  const s=r['Price / availability']||'';
  if(/robot.as.a.service/i.test(s))return 'RaaS · by enquiry';
  if(/no verified current retail price/i.test(s))return 'Price unverified';
  // Never strip a payment interval, seller qualification, target or deposit from an amount.
  const reviewed={
    1:['USD 20,000 purchase','USD 20,000 or USD 499/month'],
    35:['114,629.28 EUR','Listing · 114,629.28 EUR'],
    91:['EUR 35,823.14','Listing · EUR 35,823.14'],
    138:['USD 13.5K for G1 base','Base · USD 13.5K'],
    139:['USD 29,900 for H2','Base · USD 29,900'],
    142:['EUR 124,182.12','Listing · EUR 124,182.12'],
    151:['Basic from CNY 180,000','Basic from CNY 180,000'],
    215:['USD 30,000 base model','Base · USD 30,000 (2025)'],
    245:['EUR 114,629.28','Listing · EUR 114,629.28']
  }[r.id];
  if(reviewed&&s.includes(reviewed[0])&&(r.id!==1||s.includes('USD 499/month')))return reviewed[1];
  if(/placeholder|no public price|lease is a target|does not name/i.test(s))return 'No confirmed price';
  const listing=s.match(/Robots Europa \(retailer\) lists ((?:EUR|GBP) [\d,.]+)/);
  if(listing)return 'Listing · '+listing[1];
  if(/(?:USD|EUR|CNY|GBP|JPY|US\$|€|\$)\s?[0-9]/.test(s))return 'See price & terms ↗';
  if(/contact|enquiry|quote/i.test(s))return 'By enquiry';
  return 'Price undisclosed';
};
function photo(rb,priority=false){
  const i=rb.present?.image;
  return i?`<img src="${esc(rb.id===35&&i.fallback?i.fallback:i.src)}" loading="${priority?'eager':'lazy'}" decoding="async" width="${i.width}" height="${i.height}" alt="${esc(i.alt)}" title="${esc(i.credit)}">`:'<span class="rf-missing">Photo unavailable</span>';
}
// The catalogue stores Digit 5. The public cases name Digit without a generation.
// Keep the original model and its precise evidence in the API and on its profile.
const isDigit = p => p.id===6 && p.lab==='Agility' && p.name==='Digit 5' && p.family_cases.length>0;
function storefrontEntry(p){
  if(!isDigit(p))return p;
  const cases=[...p.cases,...p.family_cases];
  return {...p,name:'Digit',family:true,modelCount:p.cases.length,cases,evidence:caseEvidence(cases)};
}
export function storefront(model){
  const list=robotIndex(model).robots.filter(r=>r.identified).map(storefrontEntry).sort(byCaseCount);
  const cards=list.map((p,i)=>{
    const rb=model.robotById.get(p.id),n=p.cases.length,e=p.evidence;
    const count=p.family_cases.length;
    const target=p.family?'#rf-family':'#field-cases';
    const price=p.family?'RaaS · price undisclosed':priceText(rb.record);
    const description=p.family?'GXO contracted Digit as a service. The image shows Digit 5.':rb.record['Price / availability'];
    return `<article class="rf-card" data-model="${p.family?p.modelCount:n}" data-count="${n}" data-operating="${e.operation}" data-customer="${e.customer}">
<a class="rf-open" href="${p.path}${p.family?target:''}"><span class="rf-photo">${photo(rb,i<3)}</span>
<span class="rf-maker">${p.family?'Agility Robotics':esc(p.lab)}</span><strong class="rf-name">${esc(p.name)}</strong>
<span class="rf-price" title="${esc(description)}">${esc(price)}</span></a>
<a class="rf-stat" href="${p.path}${target}"><b>${n}</b> ${p.family?'family ':''}deployment ${n===1?'case':'cases'} <span aria-hidden="true">↗</span></a>
<div class="rf-meter" aria-hidden="true">${Array.from({length:Math.max(1,list[0].cases.length)},(_,k)=>`<i class="${k<e.operation?'in-use':k<n?'logged':''}"></i>`).join('')}</div>
<dl>${[['Reported in operation',e.operation],['Pilots & tests',e.trial],['Integrators naming it',p.integrators.length]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
${p.family?`<small><a href="${p.path}#rf-spec">Digit 5 pictured</a> · All generations counted</small>`:count?`<a href="${p.path}#rf-family">${count} more at family level</a>`:e.vendors?`<small>${e.vendors} with supplier claims of operation</small>`:''}</article>`;
  }).join('');
  return `<section class="rf-store" id="robot-index"><div class="rf-toolbar"><h2>${list.length} humanoids</h2><a href="/humanoids/#compare">Compare models ↗</a><label hidden id="rf-filter">Show <select><option value="all">Most deployment cases first</option><option value="operating">Reported in operation</option><option value="customer">With customer confirmation</option><option value="model">With model evidence</option></select></label></div>
<p class="rf-caption">Cases include plans and trials. Green marks reported operation. Digit is shown as a family. Other counts refer to individual models. <a href="#rf-method">How to read this</a></p>
<div class="rf-grid">${cards}</div><button hidden class="rf-more" type="button">Show more models</button><span class="rf-tally" role="status"></span>
<details id="rf-method"><summary>How to read these numbers</summary><p>${esc(robotIndex(model).method)} The Digit card counts each case once across generations. Its profile separates family evidence from records specific to Digit 5. Counts describe catalogue coverage. Zero means no matching evidence here. A case may span several sites or units. A supplier claim alone does not establish operation. Ties use operation, then customer reports, then catalogue ID. Prices are indications only. Check the version, seller, date and conditions on the profile.</p></details></section>`;
}

export const serviceLinks = `<div class="rf-services"><a href="/robot-deployment-report/">Request a deployment report ↗</a><a href="/industrial-diversification/">Request a diversification report ↗</a><a href="/planner/">Planner</a></div>`;
const fact=(k,v)=>`<div><dt>${esc(k)}</dt><dd>${esc(v||'Not documented')}</dd></div>`;
const groups=[
  ['Body & movement',['Platform / mobility','Walk (km/h)','Run (km/h)']],
  ['Actuation & manipulation',['DoF / grippers','Payload/carry (kg)']],
  ['Perception & intelligence',['Sensors / compute','Software','Autonomy / supervision','Voice']],
  ['Energy & charging',['Battery / charging','Power (hours)']]
];
export function profileIntro(rb,p,shortcut,ceLine=''){
  const r=rb.record,e=p.evidence;
  return `<nav class="rf-nav"><a href="#rf-spec">Specifications</a>${isDigit(p)?`<a href="#rf-family">Digit family (${p.family_cases.length+p.cases.length})</a>`:''}<a href="#field-cases">${isDigit(p)?'Digit 5 cases':'Deployments'} (${p.cases.length})</a><a href="#regulations">Regulations</a><a href="#rf-operate">Buying & support</a><a href="#rf-links">Ecosystem</a><a href="#company">Manufacturer</a><a href="#sources-checks">Sources</a></nav>
<section id="rf-spec"><div class="rf-lead"><div><a href="${rb.maker?.path||'#company'}" class="rf-maker">${esc(r.Country)} · Manufacturer ↗</a>
<h1 class="robot-title">${esc(p.name)} <em>by ${esc(p.lab)}</em></h1>${shortcut}
<p class="rf-price">${esc(r['Price / availability']||'No price or commercial terms documented.')}</p>
${ceLine}
<dl class="rf-specs">${[['Height','Height (cm)','cm'],['Mass','Weight (kg)','kg'],['Payload','Payload/carry (kg)','kg'],['Runtime','Power (hours)','h']].map(([l,k,u])=>fact(l+' · '+u,r[k])).join('')}</dl>
<a href="/humanoids/?compare=${rb.path.split('/')[2]}&amp;from=${rb.path.split('/')[2]}#compare">Compare models ↗</a> · <a href="#verification">Evidence by attribute</a> · <a href="#company">Company data</a></div>
<div class="rf-portrait">${photo(rb,true)}<small>${esc(rb.present?.image?.credit)}</small></div></div>
<div class="rf-parts">${groups.map(([label,keys])=>`<details><summary>${label}</summary><dl>${keys.map(k=>fact(k,r[k])).join('')}</dl></details>`).join('')}</div>
${serviceLinks}</section>
<div class="rf-kpis">${[['Model cases',p.cases.length],['Reported operation',e.operation],['Customer evidence',e.customer],['Integrators naming it',p.integrators.length]].map(([l,v])=>`<span><b>${v}</b>${l}</span>`).join('')}</div>
<p class="rf-caption">These counts reflect the available sources. A customer can confirm a trial without confirming production.${e.vendors?` Supplier claims of operation in ${e.vendors} additional ${e.vendors===1?"case":"cases"} are shown separately in the evidence.`:''}</p>`;
}
export function profileAfter(rb,p){
  const all=[...p.cases,...p.family_cases], mixed=all.flatMap(x=>x.mixed);
  const family=isDigit(p)?renderFieldCases({name:'Digit', cases:all, familyOf:p.name, modelCount:p.cases.length}):p.family_cases.length?`<section id="rf-family"><h2>Family evidence · ${p.family_cases.length}</h2><p>These cases concern the product line or another configuration. They do not establish use of this version.</p><ul>${p.family_cases.map(c=>`<li><a href="${c.path}">${esc(c.rows[0].organization_name)} · ${esc(c.rows[0].robot_model)}</a> · ${esc(c.rows[0].task_category?.replaceAll('_',' '))}</li>`).join('')}</ul></section>`:'';
  const terms=p.terms.map(x=>`<a href="/offers/#${esc(x.id)}">${esc(x.mode)} · ${esc(x.status)}</a>`);
  const rels=p.components.map(c=>`<li>${esc(c.component_name||c.transmission_mechanism||c.joint_or_subsystem)} · ${esc(c.configuration_kind?.replaceAll('_',' '))} · <a href="${esc(c.sources[0].url)}">Evidence</a></li>`);
  return `<p class="rf-caption">We review published sources and ask operators, integrators and manufacturers to confirm the task, results and limits. <a href="/deployments/document-a-deployment/">Submit evidence or correct a case ↗</a></p>${family}${mixed.length?`<h3>Working alongside other robots</h3>${mixed.map(m=>`<a href="${esc(m.path)}">${esc(m.title)}</a>`).join(' · ')}`:''}
<section id="rf-operate"><h2>Buying and operating ${esc(p.name)}</h2>
<p>${esc(rb.record['Price / availability']||'Model-specific terms have not been documented.')}</p>
<p>${terms.join(' · ')||'Confirm purchase, rental or RaaS availability for this configuration and territory.'} <a href="/offers/">Compare commercial offers ↗</a></p>
<div class="rf-parts">${[
  ['Repairs & downtime','Who provides on-site repairs, spares and a replacement unit? Request the warranty, response times and cost per hour of downtime.'],
  ['Insurance & liability','Which tasks, sites and modes of control are covered? Check exclusions, property damage and responsibility for incidents.'],
  ['Cybersecurity & data','Who can connect remotely? Ask for the update policy, access logs, camera retention, incident response and offline behaviour.'],
  ['Regulation & safety','Request the declaration for the exact version, market and intended use. Verify the installed task, stopping behaviour and recovery separately.']
].map(([l,q])=>`<details><summary>${l}</summary><p>${q}</p><a href="/deployments/safety/">Safety & standards</a></details>`).join('')}</div>
<p class="rf-caption">See <a href="#regulations">CE evidence for this model</a>. Check <a href="#sources-checks">model sources</a> before relying on any term.</p></section>
<section id="rf-links"><h2>Explore the ecosystem</h2>
${p.integrators.length?`<p>Providers naming ${esc(p.name)} · ${esc(p.integrators.join(' · '))}. Confirm their scope for your site.</p>`:''}
${rels.length?`<ul>${rels.join('')}</ul>`:''}
<p>Browse the complete directories. A directory link does not establish compatibility.</p>
<nav class="rf-nav">${['deployments','integrators','components','software','datasets','benchmarks','simulators','investment','research'].map(x=>`<a href="/${x}/">${x[0].toUpperCase()+x.slice(1)} ↗</a>`).join('')}</nav>${serviceLinks}</section>`;
}
