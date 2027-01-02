import assert from 'node:assert/strict';
import {rentalClaimsSection} from './insurance-rental-claims.mjs';
import {mowerSection} from './insurance-mower-limits.mjs';
import {householdExample} from './insurance-households.mjs';
import {readFileSync} from 'node:fs';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const present = value => typeof value === 'string' && value.trim().length > 0;
const day = value => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const unique = items => {
  assert(Array.isArray(items) && items.every(id => slug.test(id)) && new Set(items).size === items.length, 'Invalid or duplicate identifiers');
  return new Set(items);
};
const fields = (item, keys) => assert.deepEqual(Object.keys(item).sort(), keys.split(' ').sort(), item.id || 'Research fields');

// Public editorial data only. Project files, addresses and free-form contact fields never enter this build.
export function validateResearch(data, records, date) {
  fields(data, 'sources events histories scenarios profiles g1Notes');
  assert(day(date));
  const {sources, events, histories, scenarios, profiles} = data;
  assert(!/@|mail\.google|docs\.google|integrarobot|file:|private\//i.test(JSON.stringify(data)));
  // Government reports can have long hexadecimal document IDs in the source URL.
  assert(!/[0-9a-f]{24}/i.test(JSON.stringify(data,(key,value)=>key==='url'?undefined:value)));
  const sourceIds = unique(Object.keys(sources));
  const [eventIds, historyIds, risks, profileIds, coverage] =
    [events,histories,scenarios,profiles,records].map(rows => unique(rows.map(x => x.id)));
  const reviewed = r => assert(day(r.checked) && r.checked <= date, 'Invalid review date');
  const refs = (keys, known, required=false) => {
    unique(keys);
    assert((!required || keys.length) && keys.every(id => known.has(id)), 'Check references '+keys);
  };
  const requireText = (r, keys) => keys.split(' ').forEach(k => assert(present(r[k]),r.id+' needs '+k));
  for (const {name,url,checked} of Object.values(sources)) {
    const u = new URL(url);
    assert(present(name) && u.protocol === 'https:' && !u.username && !u.password);
    assert(!/localhost|127\.0\.0\.1|[?&](?:token|key|auth|signature)=/i.test(url));
    reviewed({checked});
  }
  for(const s of Object.values(sources)) fields(s,'name url checked');
  for(const e of events) {
    fields(e,'id kind market robot title use occurred reported impact evidence settlement repair retained downtime question refs risk record checked'+(e.ruling?' ruling':''));
    reviewed(e);
    requireText(e,'market robot title use impact evidence question');
    assert(['Incident','Paid claim','Settlement','Recall','Court decision','Insurance proceeds'].includes(e.kind));
    if(e.kind==='Insurance proceeds') assert(e.reported && !e.settlement && e.record, 'Proceeds without a total need a dated source and a linked record');
    if(e.ruling){
      fields(e.ruling,'date currency claimed awarded deductible'+(e.ruling.collection?' collection':''));
      const {date:decided,currency,claimed,awarded,deductible}=e.ruling;
      assert(['Court decision','Paid claim','Settlement'].includes(e.kind) && day(decided) && decided<=e.checked);
      assert((!e.occurred || e.occurred<=decided) && (!e.reported || decided<=e.reported));
      assert(/^[A-Z]{3}$/.test(currency));
      for(const value of [claimed,awarded,deductible])assert(value===null || (Number.isFinite(value) && value>=0));
      // A paid insurance claim by itself never establishes collection from the party held liable.
      if(e.ruling.collection) {
        const c=e.ruling.collection;
        fields(c,'date ref note');
        assert(e.kind==='Paid claim' && e.settlement && day(c.date) && decided<=c.date && c.date<=e.checked);
        assert(present(c.note) && e.refs.includes(c.ref) && sourceIds.has(c.ref),'Collection needs a dated source in the case record');
      }
    }
    if(e.kind==='Court decision') assert(e.ruling && e.reported && !e.settlement && !e.reported.startsWith('FY '), 'A court order needs its own date and cannot be counted as a payment');
    if(e.occurred !== null) assert(day(e.occurred) && e.occurred<=e.checked);
    if(e.reported !== null) {
      if(/^FY \d{4}$/.test(e.reported)) assert(e.reported.slice(3)<=e.checked.slice(0,4));
      else assert(day(e.reported) && e.reported <= e.checked && (!e.occurred || e.occurred <= e.reported));
    }
    assert(['Paid claim','Settlement'].includes(e.kind) === (e.settlement !== null), 'Amount needs a settlement or paid claim');
    if(e.settlement) {
      fields(e.settlement,'currency amount scope note');
      const {amount,currency,scope,note}=e.settlement;
      assert(Number.isFinite(amount) && amount>0 && /^[A-Z]{3}$/.test(currency));
      assert(present(scope) && present(note) && e.reported);
    }
    for (const key of ['repair','retained','downtime']) assert(e[key]===null || present(e[key]));
    if(e.kind==='Recall') assert(e.occurred === null && e.reported && !e.record);
    assert(e.record === null || coverage.has(e.record));
    assert(risks.has(e.risk));
    refs(e.refs,sourceIds,true);
  }
  for(const row of records){
    if(row.alsoCategories){
      const categories=[row.category,...row.alsoCategories];
      assert(Array.isArray(row.alsoCategories) && categories.every(v=>present(v)&&!v.includes('|')) && new Set(categories).size===categories.length);
    }
    if(row.illustration){
      const f=row.illustration;
      fields(f,'units annualTotal liabilityLimit highExcessBps lowExcessBps');
      assert(row.id==='juzhibao' && row.market==='China' && row.category==='Mobile robot' && !row.rental);
      assert(row.pricing==='Illustrative premium' && row.type==='Platform estimate' && !/G1|humanoid/i.test(row.robot));
      assert(Object.values(f).every(n=>Number.isSafeInteger(n) && n>0));
      assert(f.highExcessBps<f.lowExcessBps && f.lowExcessBps<=10000);
      assert.equal(f.units*f.liabilityLimit*f.highExcessBps,10000*f.annualTotal,'Check illustration against its published fleet total');
      assert.equal(row.cost,'CNY '+(f.annualTotal/f.units).toLocaleString('en-GB')+' / robot / year');
      assert.equal(row.source,data.sources['jzb-products'].url);
    }
    const ex=row.rental;
    if(!ex)continue;
    fields(ex,'operator hire delivery attendance fee tax listedTotal withTax');
    assert(row.market==='Japan' && /\bG1\b/.test(row.robot) && row.type==='Rental tariff' && present(ex.operator));
    assert(['included','excluded'].includes(ex.tax));
    assert([ex.hire,ex.delivery,ex.attendance,ex.fee].every(n=>Number.isSafeInteger(n)&&n>=0) && ex.fee>0);
    const total=ex.hire+ex.delivery+ex.attendance+ex.fee;
    assert.equal(row.cost,'JPY '+ex.fee.toLocaleString('en-GB')+' / booking');
    assert.equal(row.pricing,ex.tax==='included'?'Renter fee · tax included':'Renter fee · before tax');
    assert(ex.listedTotal===null || ex.listedTotal===total,'Hire total must include each line exactly once');
    assert(ex.withTax===null || (Number.isSafeInteger(ex.withTax) && (ex.tax==='included' ? ex.withTax===total : ex.withTax>=total)));
  }
  for(const h of histories) {
    fields(h,'id robot scope use note steps events records risk checked');
    reviewed(h);
    requireText(h,'robot use note');
    assert(['Model family','Deployment','Fleet','Single unit'].includes(h.scope));
    assert(h.steps.length>=2 && risks.has(h.risk));
    for(const step of h.steps){
      fields(step,'when entry ref');
      assert(present(step.when) && present(step.entry) && sourceIds.has(step.ref));
    }
    refs(h.events,eventIds);
    refs(h.records,coverage);
  }
  for(const s of scenarios) {
    fields(s,'id title exposure example impact question control contrast events records refs checked consequence');
    reviewed(s);
    requireText(s,'title exposure example impact question control contrast consequence');
    refs(s.events,eventIds);
    refs(s.records,coverage,true);
    refs(s.refs,sourceIds);
    assert(profiles.some(p=>p.risks.includes(s.id)), 'Unreachable scenario');
  }
  for(const p of profiles) {
    fields(p,'id title focus risks');
    requireText(p,'title focus');
    refs(p.risks,risks,true);
  }
  for(const [key, notes] of Object.entries(data.g1Notes)) {
    assert(risks.has(key));
    for(const [id,note] of Object.entries(notes)) {
      assert(records.some(row=>row.id===id && /\bG1\b/.test(row.robot)) && present(note));
    }
  }
  assert(profileIds.has('hire') && historyIds.has('g1') && risks.has('fall') && eventIds.has('shanghai'));
  assert(events.find(e=>e.id==='shanghai').record==='qingtianzu');
}

export function buildResearch({date, records, esc, link, label}) {
  const data=JSON.parse(readFileSync(new URL('insurance-research.json',import.meta.url),'utf8'));
  validateResearch(data,records,date);
  const {sources, events, histories, scenarios, profiles}=data;
  const byId = rows => Object.fromEntries(rows.map(row=>[row.id,row]));
  const record=byId(records), incident=byId(events), risk=byId(scenarios);
  const src = id => link(sources[id].url,sources[id].name);
  const references = ids => `<div class="refs">${ids.map(src).join(' ')}</div>`;
  const recordLink = id => `<a href="#${id}" data-open="${id}">${esc(record[id].company)} · ${esc(record[id].market)} →</a>`;
  const caseLink = id => `<a href="#case-${id}">${esc(incident[id].robot)} · ${esc(incident[id].kind)} →</a>`;
  const riskLink = id => `<a href="#risk-${id}">Test this risk · ${esc(risk[id].title)} →</a>`;
  const historyLink = h => `<a href="#history-${h.id}">${esc(h.robot)} history →</a>`;
  const group = (title,items) => items.length ? `<div class="related"><span class="kicker">${title}</span>${items.join(' ')}</div>` : '';
  const family=records.filter(r=>/\bG1\b/.test(r.robot));
  const related = id => group('Explore further',[
    ...(['dji-liability','dji-hull','shimonoseki','kyoei-hull','kyoei-liability','haiyan','xag-pingan','mapfre-drone'].includes(id)?['<a href="#drone-pricing">Drone prices and claims history →</a>']:[]),
    ...(['roboready','heliguy-hire','aerial-hire','jp-net-repair','jp-net-liability','dpa-licence-cover','julc-liability','julc-hull','dji-liability','dji-hull'].includes(id)?['<a href="#paid-hire">Business use and rental prices →</a>']:[]),
    ...(['pony-renewal','eve-auto','zmp-robot','uber-avip','us-av-tests','zego-av','beijing-av','waymo-europe'].includes(id)?['<a href="#motor-autonomy">Renewals, claims and billing →</a>']:[]),
    ...(id==='serve-product'?['<a href="#motor-robots">Contract and fleet activity →</a>']:[]),
    ...(id==='qingtianzu'?['<a href="#rental-claim-stages">Claim timing and return to service →</a>']:[]),
    ...(['ee-ergo','ee-seesam','ee-pzu'].includes(id)?['<a href="#mower-limits">Compare policy limits and loss costs →</a>']:[]),
    ...(['if-sweden-mower','folksam-mower','automower','donau-garden-mower','hdi-garden-mower'].includes(id)?['<a href="#mower-cover">Home cover and repair costs →</a>']:[]),
    ...(['rov-japan-included','rov-japan-liability','rov-japan-hull','jp-rov-rental','theseus-cable'].includes(id)?['<a href="#subsea-pricing">Underwater drones · rates and retrieval →</a>']:[]),
    ...(record[id].illustration?['<a href="#service-rates">See the rate calculation →</a>']:[]),
    ...(record[id].rental?['<a href="#rental-prices">G1 charges per booking →</a>']:[]),
    ...events.filter(e=>e.record===id).map(e=>caseLink(e.id)),
    ...histories.filter(h=>h.records.includes(id)||(h.id==='g1' && family.includes(record[id]))).map(historyLink),
    ...scenarios.filter(s=>s.records.includes(id)).map(s=>riskLink(s.id))
  ]);
  const options = (rows,key) => [...new Set(rows.map(r=>r[key]))].sort().map(v=>`<option>${esc(v)}</option>`).join('');
  const evidenceLabels = new Map([['Court decision','Court order only'],['Insurance proceeds','Proceeds, total unknown']]);
  const evidenceOptions = [...new Set(events.map(e=>e.kind))].sort().map(v=>`<option value="${esc(v)}">${esc(evidenceLabels.get(v) || v)}</option>`).join('');
  const nClaims=events.filter(e=>e.settlement).length;
  const nProceeds=events.filter(e=>e.kind==='Insurance proceeds').length;
  const nRecalls=events.filter(e=>e.kind==='Recall').length;
  const nIncidents=events.length-nClaims-nRecalls;
  const nDecisions=events.filter(e=>e.kind==='Court decision').length;
  const money = s => s.currency+' '+s.amount.toLocaleString('en-GB',{maximumFractionDigits:2});
  const fact = (title,value) => `<div><dt>${title}</dt><dd>${esc(value??'Not reported')}</dd></div>`;
  const stamp = d => d ? (d.startsWith('FY ') ? d : label(d)) : 'Date not given';
  const eventCard = e => {
    const amount=e.settlement;
    const legal = e.ruling;
    const sum = n=>n===null ? null : money({currency:legal.currency,amount:n});
    const notice=e.kind==='Recall';
    const when=e.occurred ? stamp(e.occurred) : e.reported ? (notice?'Notice · ':e.kind==='Court decision'?'Published · ':'Report · ')+stamp(e.reported) : 'Date not given';
    return `<details class="case" id="case-${e.id}" data-kind="${esc(e.kind)}" data-ruling="${!!legal}" data-market="${esc(e.market)}" data-risk="${e.risk}">
<summary><span class="badge${amount?' confirmed':''}">${esc(e.kind)}</span><span><b>${esc(e.title)}</b><small>${esc(e.robot)} · ${esc(e.market)}</small></span><span class="when">${esc(when)}<small>${esc(e.use)}</small></span><span class="value">${amount?money(amount):notice?'Safety notice':e.kind==='Insurance proceeds'?'Total unknown':'Payment unknown'}<small>${amount?esc(amount.scope):esc(risk[e.risk].exposure)}</small></span><span class="mark"></span></summary>
<div class="case-body"><div class="two"><div><span class="kicker">${notice?'Scope of notice':'Reported impact'}</span><p>${esc(e.impact)}</p></div><div><span class="kicker">${notice?'Published remedy':'What the record shows'}</span><p>${esc(e.evidence)}</p></div></div>
${legal?`<dl class="facts">${fact('Judgment',stamp(legal.date))}${fact('Amount claimed',sum(legal.claimed))}${fact('Policy deductible',sum(legal.deductible))}${fact('Amount awarded',sum(legal.awarded))}${fact('Award collected?',legal.collection?stamp(legal.collection.date)+' · '+legal.collection.note:'Unverified')}</dl>`:''}
${amount?`<div class="highlight"><b>${esc(e.kind)} · ${money(amount)}</b><p>${esc(amount.note)}</p></div>`:''}
${notice?'<p>Consult the issuing authority for affected units and current instructions. Report counts describe this notice only. Insurance outcomes are unknown.</p>':
`<dl class="facts">${legal&&!e.occurred?'':fact('Event date',stamp(e.occurred))}${fact(e.kind==='Court decision'?'Published':'Report or accounts',stamp(e.reported))}${fact('Robot repair bill',e.repair)}${fact('Retained loss',e.retained)}${fact('Time out of service',e.downtime)}</dl>`}
<p class="ask">${esc(e.question)}</p>
<div class="refs">${riskLink(e.risk)} ${e.record?recordLink(e.record):''} ${histories.filter(h=>h.events.includes(e.id)).map(historyLink).join(' ')}</div>
${references(e.refs)}
<div class="line"><small>Checked ${label(e.checked)}</small><a href="#claim-file">Evidence checklist →</a><a class="perma" href="#case-${e.id}">Case link</a></div></div></details>`;
  };
  const claimStages=[
    ['Incident and notice','Keep the date, site, task, sequence of events and insurer contact record. Check notice deadlines in the policy.'],
    ['Machine and operating mode','Match the unit to its schedule. Record the firmware version, operator role, last service, safety checks and recent changes.'],
    ['Evidence of the event','Identify available photographs, sensor and control logs and independent reports. Record their source and time range. Keep originals in an authorised location.'],
    ['Custody and third parties','Identify the responsible parties at dispatch, unloading, setup and handover. Keep the hire terms and any third-party claim separate from the repair bill.'],
    ['Repair and replacement','Separate the initial estimate, inspection findings, warranty decision, parts, recovery costs and final invoice. Check any salvage deduction.'],
    ['Interruption and return','Record unavailable hours, replacement dates, cancelled work and actual return to service. Separate recovered bookings from lost income.'],
    ['Decision and deductions','Keep the written decision and check which limit, deductible or depreciation applied. Record unresolved items and review dates.'],
    ['Payment and recovery','Reconcile dated transfers with the settlement. Separate a court award from money received and identify any later recovery for the same loss.']
  ];
  const claimSheet=`<div id="claim-file" class="unit-log"><span class="eyebrow">Private worksheet · one incident</span><h3>What evidence is still missing?</h3>
<p>Check which records you already hold. Follow your insurer’s notification process and deadlines independently. This checklist stays in this tab until reset or reload. It does not notify an insurer or collect files.</p>
<div class="line js"><span id="claim-progress" role="status"></span><button class="reset" id="claim-reset">Reset checklist</button></div>
<ol class="claim-steps">${claimStages.map(([title,desc],i)=>`<li><div><b>${i+1}. ${esc(title)}</b><p>${esc(desc)}</p></div><label class="js"><span class="kicker">Evidence held</span><select autocomplete="off" aria-label="${esc(title)}"><option value="open">To check</option><option value="missing">Missing</option><option value="held">On file</option><option value="na">Not applicable</option></select></label></li>`).join('')}</ol>
<div class="actions"><button id="save-claim" class="primary js">Download checklist (.txt)</button><a href="#log">Log a milestone →</a><a href="#benchmark">Compare the cost →</a></div>
<p class="ask">A rental claim in Shanghai included photos and a repair estimate. In Nantes, the point of handover mattered. The ROBO保 platform also lists control logs and service evidence. The list is an editorial guide. Requirements vary by policy.</p>
<div class="refs">${caseLink('shanghai')} ${caseLink('nantes')} ${src('robo-bao-underwriting')}</div></div>`;
  const cases=`<section id="incidents"><div class="line"><h2>Claims &amp; incidents</h2><button class="js reset" id="case-reset">Reset filters</button></div>
<p>Find out what was damaged, what was paid and how long recovery took. A site settlement can include buildings, inventory and lost trading income. <a href="#rental-claim-stages">Follow a rental claim ↓</a> · <a href="#claim-file">Check the evidence for one incident ↓</a></p>
<div class="case-counts"><div><strong>${nClaims+nProceeds}</strong> Payments or settlements</div><div><strong>${nDecisions}</strong> Court ${nDecisions===1?'order':'orders'} only</div><div><strong>${nIncidents-nDecisions-nProceeds}</strong> Other incidents</div><div><strong>${nRecalls}</strong> Recall notices</div></div>
<div class="case-tools js"><label>Search<input type="search" id="case-query" placeholder="Robot or event" autocomplete="off"></label>
<label>Evidence<select id="case-type"><option value="">All evidence</option><option value="all-paid">Payments &amp; settlements</option><option value="money">Payment or settlement total known</option><option value="justice">All court decisions</option>${evidenceOptions}</select></label>
<label>Location<select id="case-place"><option value="">All locations</option>${options(events,'market')}</select></label>
<label>Risk<select id="case-risk"><option value="">All risks</option>${scenarios.filter(s=>events.some(e=>e.risk===s.id)).map(s=>`<option value="${s.id}">${esc(s.title)}</option>`).join('')}</select></label></div>
<div class="line"><small>A claim and a later court order for the same loss count once, under payments. An order alone does not establish payment. Each recall counts once. These records cannot establish a failure rate.</small><span class="kicker js" role="status" id="case-count"></span></div>
<div class="case-rows">${events.map(eventCard).join('\n')}</div><p id="case-empty" hidden>No results. Try a broader search.</p>${rentalClaimsSection({incident,references,caseLink,riskLink})}${claimSheet}</section>`;
  const history=`<section id="history"><div class="line"><h2>Robot histories</h2><a href="#log">Build a private log ↓</a></div>
<p>Trace a machine from a trial to an operating site, a repair or retirement. The label tells you whether the evidence follows one unit, a deployment, a fleet or a model family.</p>
<div class="reader"><nav aria-label="Robot histories" class="side">${histories.map(h=>`<a href="#history-${h.id}">${esc(h.robot)}<small>${esc(h.scope)} · ${esc(h.use)}</small></a>`).join('')}</nav>
<div class="panels">${histories.map(h=>`<div class="history-panel" id="history-${h.id}"><span class="eyebrow">${esc(h.scope)} · ${esc(h.use)}</span><h3>${esc(h.robot)}</h3>
<ol class="timeline">${h.steps.map(t=>`<li><b>${esc(t.when)}</b><p>${esc(t.entry)}</p>${src(t.ref)}</li>`).join('')}</ol>
<p class="highlight">${esc(h.note)}</p>${group('Incident records',h.events.map(caseLink))}${group('Coverage context · verify the actual unit',h.records.map(recordLink))}
<div class="line">${riskLink(h.risk)}<small>Checked ${label(h.checked)}</small></div></div>`).join('\n')}</div></div>
<div class="unit-log" id="log"><span class="eyebrow">Private worksheet</span><h3>Keep a record for one robot</h3>
<p>Log a change, repair or incident as it happens. Keep serial numbers, policy documents and personal data out of this worksheet. Each entry stays in this tab until reset or reload. Save a copy if you need it later.</p>
<noscript><p>In your own records, keep the date, event, version, operating hours, downtime, evidence and return-to-service status for each unit.</p></noscript>
<div class="js"><div class="entries"><label>Robot or model<input id="log-model" type="text" maxlength="70" autocomplete="off" placeholder="e.g. G1 EDU"></label>
<label>Date<input id="log-date" type="date" min="1900-01-01" autocomplete="off"></label>
<label>Event<select id="log-event">${['Commissioned','Maintenance','Software update','Safety check','Change of operator','Incident','Recall notice','Claim filed','Repair estimate','Claim decision','Settlement','Payment received','Repair','Repair invoice','Return to service','Ownership transfer','Retired'].map(t=>`<option>${t}</option>`).join('')}</select></label>
<label>Software version<input id="log-version" type="text" maxlength="36" autocomplete="off" placeholder="Optional"></label>
<label>Meter hours<input id="log-hours" type="number" step="0.1" min="0" max="1000000" placeholder="If known" autocomplete="off"></label>
<label>Downtime in hours<input id="log-stop" type="number" step="0.1" min="0" max="1000000" placeholder="If known" autocomplete="off"></label>
<label>Evidence<select id="log-proof">${['Pending','Operator log','Telemetry','Service record','Manufacturer notice','Invoice','Written claim decision','Return authorisation'].map(t=>`<option>${t}</option>`).join('')}</select></label>
<button class="primary" id="add-log">Add entry</button></div>
<p class="feedback" role="status" id="log-message"></p><ol id="my-history"></ol>
<div class="line"><button id="save-log" disabled>Save history (.json)</button><label class="file">Reopen saved history<input id="read-log" type="file" accept=".json,application/json"></label><button class="reset" id="clear-log" disabled>Clear log</button></div>
<small>Reopen a file exported here to continue the same log. Check your file before sharing it. This page sends no entries to whyhumanoid.</small></div></div></section>`;
  const selector = (id,kind,title,good) => `<label>${title}<select class="assessment" data-scenario="${id}" data-step="${kind}" autocomplete="off"><option value="open">To verify</option><option value="verified">${good}</option><option value="gap">Gap identified</option><option value="skip">Not applicable</option></select></label>`;
  const priced=records.find(r=>r.id==='juzhibao');
  const serviceRates=priced?.illustration?(()=>{
    const {units,liabilityLimit,annualTotal,highExcessBps,lowExcessBps}=priced.illustration;
    const cny=n=>'CNY '+n.toLocaleString('en-GB');
    return `<div class="unit-log" id="service-rates"><span class="eyebrow">Mainland China · low-speed service robots</span>
<h3>What does a percentage rate mean?</h3>
<p>The 具智保 platform shows an illustrative third-party liability premium of <b>${cny(annualTotal)}</b> a year for ${units} robots. The table below applies its two published rates to the same ${cny(liabilityLimit)} limit. The rates relate to low-speed service robots such as cleaning, inspection and delivery units.</p>
<div class="two options">${[[highExcessBps,'Higher excess','Published example'],[lowExcessBps,'Lower excess','Calculated illustration']].map(([rate,tier,label])=>`<div><span class="kicker">${label}</span><h4>${tier} · ${(rate/100).toFixed(2)}%</h4><p>${cny(liabilityLimit)} × ${(rate/100).toFixed(2)}%</p><b>${cny(rate*liabilityLimit/10000)} per robot per year</b></div>`).join('')}</div>
<p>${esc(priced.excess)} Equipment damage is optional. The estimates leave the actual premium and issuing carrier open. Humanoid pricing requires a separate source.</p>
<div class="refs">${src('jzb-products')} ${src('jzb-faq')} ${src('jzb-about')} ${recordLink(priced.id)}</div></div>`;
  })():'';
  const hireExamples=records.filter(r=>r.rental);
  const yen=n=>'JPY '+n.toLocaleString('en-GB');
  const bookingCard = r => {
    const ex=r.rental, sum=ex.hire+ex.delivery+ex.attendance+ex.fee;
    const basis=ex.tax==='included'?'Tax included':'Before tax';
    const part=(title,n)=>`<div><dt>${title}</dt><dd>${yen(n)}</dd></div>`;
    return `<div class="hire-example" data-provider="${r.id}"><div class="line"><b>${esc(ex.operator)}</b><span class="kicker">${basis}</span></div>
<dl>${part('Basic hire',ex.hire)}${part('Packing and shipping',ex.delivery)}${part('First-day staff',ex.attendance)}${part('Protection charge',ex.fee)}</dl>
<div class="line hire-total"><span>${ex.listedTotal===null?'Calculated subtotal':'Published total'}</span><b>${yen(sum)}</b></div>
<small>${ex.withTax!==null ? yen(ex.withTax)+' including tax, as published.' : 'Sum of the listed charges. Travel or additional staff can cost extra.'}</small>
<div class="refs">${link(r.source,'Rate card')} ${recordLink(r.id)}</div></div>`;
  };
  const hireCosts=hireExamples.length?`<div id="rental-prices"><span class="eyebrow">Japan · Unitree G1 Basic · 2 days, 1 night</span><h3>What does a renter actually pay?</h3>
<p>Each provider separates protection from hire. ClearAI includes it in the displayed total. ROBO RENTA lists it as an extra. Both amounts below count it once. Staffing and terms differ.</p>
<div class="two options">${hireExamples.map(bookingCard).join('')}</div>
<p class="highlight"><b>What to check before comparing</b><br>ClearAI states that a renter pays no excess for breakage during normal use. Ask whether an unassisted fall qualifies. ROBO RENTA says the terms depend on the machine, venue and activity. Neither price reveals the premium the operator pays its insurer.</p>
<div class="refs">${src('clearai-bundle')} ${src('clearai-r1')} ${src('clearai-go2')} ${src('clearai-as2w')} <a href="#risk-fall">Review a fall →</a></div>
</div>`:'';
  const g1View=`<div id="g1-view" class="js">
<div class="line"><div><span class="eyebrow">Unitree G1 &amp; G1 EDU</span><h3>Who would pay?</h3></div>
<label>Evidence market<select id="g1-market" autocomplete="off"><option value="">All markets</option>${options(family,'market').replace('<option>Spain','<option selected>Spain')}</select></label></div>
<small>${family.length} records · ${new Set(family.map(r=>r.market).filter(m=>!['Multiple markets','Project specific'].includes(m))).size} named markets${family.some(r=>r.market==='Multiple markets')?' plus multi-market sources':''}. Verify the territory in the policy.</small>
<div class="line"><span id="g1-count" class="kicker" role="status"></span><button id="g1-all" class="reset">Show all markets</button></div>
${family.map(r=>`<details data-country="${esc(r.market)}" ${Object.entries(data.g1Notes).filter(([,n])=>n[r.id]).map(([id,n])=>`data-note-${id}="${esc(n[r.id])}"`).join(' ')}>
<summary><span><b>${esc(r.company)}</b><small>${esc(r.market+' · '+r.type)}</small></span><span class="reading"></span><span class="mark"></span></summary>
<div><small>${esc(r.robot)} · ${r.cost?esc(r.cost+' · '+r.pricing)+' · ':''}${esc(r.limit||'Limit not disclosed')} · ${esc(r.excess||'Deductible not disclosed')}</small><p>${esc(r.scope)}</p><p>${esc(r.gap)}</p><div class="refs">${link(r.source,'Original source')} ${recordLink(r.id)}</div></div></details>`).join('')}
<div class="refs">${hireCosts?'<a href="#rental-prices">Japanese G1 fees →</a>':''}<a href="#history-g1">G1 history →</a><a href="#benchmark">Model the retained loss →</a></div></div>`;
  const riskCards = scenarios.map(s=>`<div class="risk-panel" id="risk-${s.id}" data-title="${esc(s.title)}">
<span class="eyebrow">${esc(s.exposure)}</span><h3>${esc(s.title)}</h3><p class="situation"><b>Hypothetical case</b> · ${esc(s.example)}</p>
<p class="consequence">${esc(s.impact)}</p>
<div class="exposure js"><label>Exposure during use<select class="frequency" data-scenario="${s.id}" autocomplete="off"><option value="open">Unknown</option><option value="routine">Routine</option><option value="occasional">Occasional</option><option value="none">Not exposed</option></select></label><div><span class="kicker">Potential consequence</span><b>${esc(s.consequence)}</b><small class="priority" role="status"></small></div></div>
<div class="check-pair"><div><span class="kicker">For the operator</span><p class="control">${esc(s.control)}</p>${selector(s.id,'control','Operating control','Documented')}</div>
<div><span class="kicker">For the insurer</span><p class="question">${esc(s.question)}</p>${selector(s.id,'wording','Policy wording','Confirmed in writing')}</div></div>
<div class="g1-slot"></div><div class="highlight"><b>What the evidence tells us</b><p>${esc(s.contrast)}</p></div>
${group('Related cases',s.events.map(caseLink))}
<div class="policy-evidence"><span class="kicker">Compare public descriptions</span>${s.records.map(id=>`<div>${recordLink(id)}<small>${esc(record[id].type)} · ${esc(record[id].robot)}</small><p>${esc(record[id].scope)}</p><p><b>Check</b> · ${esc(record[id].gap)}</p>${link(record[id].source,'Original source')}</div>`).join('')}</div>
${references(s.refs)}<div class="line"><small>Checked ${label(s.checked)}</small><a href="#risk-${s.id}">Scenario link</a></div></div>`).join('\n');
  const riskView=`<section id="risk"><div class="line"><h2>Risk review</h2><a href="#benchmark">Compare the cost of a loss →</a></div>
<p>Explore a possible loss, document the controls and identify the clauses still missing. Your answers describe the evidence you have. They cannot establish whether a robot is safe or a claim would be paid.</p>
<div class="profile js"><label>Use case<select id="profile" autocomplete="off"><option value="all" data-ids="${scenarios.map(x=>x.id).join(' ')}" data-focus="Work through all scenarios. Mark any that do not apply to your deployment.">All scenarios</option>${profiles.map(p=>`<option value="${p.id}" data-ids="${p.risks.join(' ')}" data-focus="${esc(p.focus)}"${p.id==='hire'?' selected':''}>${esc(p.title)}</option>`).join('')}</select></label><p id="use-focus"></p></div>
<div class="statusline js"><div><span role="status" id="risk-status"></span><small>Answers stay in this tab and are separate for each use case.</small></div><div class="actions"><button id="jump-g1" class="primary">G1 coverage ↓</button><button id="save-risk">Save review (.txt)</button><button class="reset" id="clear-risk">Reset use case</button></div></div>
${g1View}<div class="reader"><nav aria-label="Loss scenarios" id="risk-menu" class="side">${scenarios.map(s=>`<a href="#risk-${s.id}">${esc(s.title)}<small class="js"></small></a>`).join('')}</nav><div class="panels">${riskCards}</div></div>
<p>For a real deployment, ask qualified safety and insurance professionals to review the site, local rules and complete policy. These examples come from different markets. Inclusion here does not establish a match for the selected use.</p></section>`;
  const number = (id,title,opts='') => `<label>${title}<input type="number" min="0" step="0.01" max="1000000000" autocomplete="off" placeholder="Unknown" id="${id}" ${opts}></label>`;
  const benchmark=`<section id="benchmark"><h2>Robot Insurance Benchmark</h2>
<p>Compare two sets of terms for the same unit, use, country and year. See a claim-free year alongside a year with one loss. Start with a published example or enter your own figures privately.</p>
<div class="js" id="cost-tool"><div class="line"><div class="actions"><button class="primary" id="sample-cost">Try the Pepper example</button><button class="reset" id="reset-cost">Clear figures</button></div>
<label>Currency<select id="currency" autocomplete="off">${['EUR','GBP','USD','JPY','CNY','KRW','AUD','CAD','CHF','INR','BRL','MXN','AED','SGD','ZAR'].map(code=>`<option>${code}</option>`).join('')}</select></label></div>
<p id="sample-note" class="highlight" hidden></p>
<h3>One loss</h3><p>Use one currency throughout. Enter zero only for an amount known to be zero. Subtract avoided costs and work restored by a substitute.</p>
<div class="entries">${number('repair','Repair invoice')}${number('extra','Transport & substitute')}${number('days','Unrecovered days')}${number('margin','Lost margin per day')}</div>
<div class="two options">${['A','B'].map(k=>`<div><h3>Option ${k}</h3><div class="entries">${number('annual-'+k,'Annual premium or fee') }${number('paid-'+k,'Payment after deductions')}</div></div>`).join('')}</div>
<small>Use the net payment from the terms or a written example. If the insurer already deducted the excess, do not subtract it again. Leave an unknown payment blank.</small>
<div id="cost-status" role="status"></div><div class="scroll"><table class="cost-result"><thead><tr><th>One year</th><th>Option A</th><th>Option B</th></tr></thead><tbody>${[['free','No loss'],['gross','Loss before payment'],['own','Loss retained'],['total','Annual cost with one loss']].map(([key,title])=>`<tr><th scope="row">${title}</th><td id="${key}-A"></td><td id="${key}-B"></td></tr>`).join('')}</tbody></table></div>
<div class="line"><button id="save-cost" disabled>Save figures (.txt)</button><a href="#prices">Browse public costs →</a></div></div>
<h3>How the comparison works</h3><p>Retained loss equals repair, extra expense and lost margin less the net payment. Add the annual fee once. This illustration excludes third-party injury, financing and tax adjustments. It is not expected annual cost. There is no assumed claim frequency.</p>
<p>For a qualifying ¥300,000 accident repair under the Japanese Pepper packages, Pack 90 leaves ¥150,000 and Pack 100 leaves ¥0. This example uses 12 monthly fees and excludes the common required basic plan. Check eligibility and exclusions before comparing.</p>
<div class="refs">${recordLink('pepper90')} ${recordLink('pepper100')} ${link(record.pepper90.source,'SoftBank terms')}</div>
<div class="participate"><span class="eyebrow">Voluntary operator study</span><h3>What happened after a real claim?</h3>
<p>We are gathering comparable experience by model, use, country and period. The calculator stays in your browser. We have no comparable operator sample to publish yet.</p><p>To ask about participating, send only a short expression of interest. We will explain the research and use of data before requesting details. Do not send policies, claim files, serial numbers or personal information about anyone involved.</p><a href="https://whyhumanoid.com/contact/">Ask about the study →</a></div></section>`;
  const household=householdExample({record,sources,src,recordLink});
  household.html+=mowerSection({src,recordLink});
  return {cases,history,riskView,benchmark,related,hireCosts,serviceRates,household,nClaims,nRecalls,nIncidents,nHistories:histories.length,amount:money(incident.shanghai.settlement)};
}
