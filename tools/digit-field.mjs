import { digitStyles } from './field-styles.mjs';
import { fromCase } from './model-field.mjs';
import { casePath } from './deployments-view.mjs';
import { createHash } from 'node:crypto';
function fingerprint(c) {
  return createHash('sha256').update(JSON.stringify([c.public_records,c.organisations,c.countries,c.tasks,c.robots,c.status,c.review,c.sources])).digest('hex');
}
// Reviewed evidence snapshot. Refresh only after reading the new evidence.
const reviewed = new Map([
  [
    "agility-digit-gxo-spanx",
    "8365fd752a2998c5442aae63799f512141895a103d94e6c30093fd2c0182f1c4"
  ],
  [
    "agility-digit-schaeffler-cheraw",
    "f674f1313f1b1533a9b7717238db6f341e0d1e7069af9eeb346ae21edcfc93f6"
  ],
  [
    "agility-digit-tmmc",
    "ade96ab563bddad75182b1b18ee3c52401821717d9167c0f4fa14fe994bbacbc"
  ],
  [
    "agility-digit-amazon-rd",
    "4152f53371560776716d86ee888ef33fb959174ef3ac8aebcb4a218b176b11b5"
  ],
  [
    "agility-digit-gxo-statesville-2027",
    "902e4dc1836ffdaadf42a62d7a27255ea439cc38dcadd79fb9e72557e3100940"
  ],
  [
    "agility-digit-gxo-lebanon-2027",
    "97b58bdd37b58d89867767fcdaaa81c6abcde4a02b5f32f013f7379154b00c65"
  ],
  [
    "agility-digit-mercadolibre-sanantonio",
    "b896d103477fdd43f41ef78407a0ff8d27236adbec9712d99991a5bec65b5be4"
  ],
  [
    "agility-digit-agco-hesston",
    "0810b47ece6d5d537e63919dcb566bbbef4a8bfc93888ac26517d7fec0c45773"
  ],
  [
    "agility-digit-asylon-robins-afb",
    "c55352c53ca800f14fc3ffd9533dff15a765345a950a1641bf606d28daef9f72"
  ],
  [
    "agility-digit-ford-last-mile",
    "a457e8d0d4419709ba535f53ad06d1d412329dddfea7b8dd8332aab9991d6834"
  ]
]);
const ag = 'https://www.agilityrobotics.com/content/';
const expansion = 'https://gxo.com/news_article/gxo-and-agility-robotics-expand-partnership-to-accelerate-deployment-of-humanoids-in-u-s-operations/';
const sources = {
 GXO: expansion, Footage:'https://www.agilityrobotics.com/videos/digits-first-day-of-work-at-gxo',
 Schaeffler:'https://www.schaeffler.com/remotemedien/media/_shared_media/08_media_library/01_publications/schaeffler_2/magazine/downloads_12/schaeffler_tomorrow_2025_01_en.pdf#page=64',
 AGM:'https://www.schaeffler.com/remotemedien/media/_shared_media_rwd/08_investor_relations/annual_general_meetings/2026_agm/2026_schaeffler_agm_report_klaus_rosenfeld_en.pdf#page=13',
 Toyota:ag+'agility-robotics-announces-commercial-agreement-with-toyota-motor-manufacturing-canada',
 AMS:'https://www.automotivemanufacturingsolutions.com/automation/toyota-canada-signs-humanoid-robot-deal-with-agility/2611551',
 Agreement:ag+'mercado-libre-and-agility-robotics-announce-commercial-agreement',
 July:ag+'agility-opens-new-fremont-facility-to-accelerate-physical-ai-development',
 June:ag+'agility-robotics-to-go-public-through-merger-with-churchill-capital-corp-xi',
 TechCrunch:'https://techcrunch.com/2024/04/04/agility-robotics-lays-off-some-staff-amid-commercialization-focus/',
 Amazon:'https://www.aboutamazon.com/news/operations/amazon-introduces-new-robotics-solutions',
 AGCO:'https://investors.agcocorp.com/node/27196',
 Asylon:'https://asylonrobotics.com/company/news/asylon-air-force-contract-agility-humanoid-aircraft-inspections/',
 Ford:'https://media.ford.com/content/dam/fordmedia/North%20America/US/2020/06/24/Ford-Full-2020-Sustainability-Report.pdf#page=51',
 CES:ag+'digit-attends-ces-2020', Research:ag+'agility-robotics-and-ford-motor-company-announce-partnership',
 NN:'https://occ2-www.nn.de/wirtschaft/mit-video-so-lauft-das-training-in-der-roboter-schule-von-schaeffler-in-erlangen-1.15210860',
 Agility:ag+'agility-unveils-digit-5-humanoid-robot-built-for-cooperatively-safe-work-at-scale',
 Update:ag+'agility-robotics-highlights-growing-commercial-momentum-and-advances-in-physical-ai'
};
// Reviewed context is keyed by permanent case slug. The public graph owns membership and counts.
const notes = new Map([
  ['agility-digit-gxo-spanx', ['GXO / SPANX','Flowery Branch, Georgia','Transfer warehouse totes','Mobile robot → Digit → conveyor','A 2023 pilot led to a multiyear service agreement in June 2024. GXO confirms more than 100,000 tote moves at this site. Agility reports about 98% on-task accuracy for Digit 4 specifically at Flowery Branch.','The cumulative count gives no hourly rate. The accuracy figure does not tell us how often people stepped in.','GXO Agility Footage']],
  ['agility-digit-schaeffler-cheraw', ['Schaeffler','Cheraw, South Carolina','Feed an industrial washer','Bearing components → Digit → washer','Schaeffler describes loading and unloading a washer from early 2025. Its 2026 shareholder report also describes transporting heavy components.','The two descriptions may cover parts of one workflow. No separate throughput figures establish two production lines.','Schaeffler AGM']],
  ['agility-digit-tmmc', ['Toyota Motor Manufacturing Canada','Ontario, Canada','Load and unload a tugger','Parts containers ↔ Digit ↔ automated tugger','Toyota signed a service agreement after a pilot. Automotive Manufacturing Solutions places three trial robots in Woodstock and reports a plan for seven. Agility later names Toyota among Digit 4 users.','The operator has not confirmed seven units in service in the sources reviewed.','Toyota AMS Agility']],
  ['agility-digit-mercadolibre-sanantonio', ['Mercado Libre','San Antonio, Texas · agreement','Support order fulfilment','Warehouse task still undisclosed','The December 2025 agreement names San Antonio. Agility listed Mercado Libre as commercially deployed in June 2026 and active in July. Its July announcement names no warehouse.','The site of actual use, task and number of robots remain open. Potential expansion in Latin America is exploratory.','Agreement June July']],
  ['agility-digit-amazon-rd', ['Amazon','South of Seattle, Washington','Return empty totes','Inventory removed → empty tote → reuse','In October 2023 Amazon announced plans to test Digit for empty tote returns. TechCrunch reported in April 2024 that the pilots had ended.','The announcement does not establish routine use in fulfilment centres.','Amazon TechCrunch']],
  ['agility-digit-gxo-statesville-2027', ['GXO','Statesville, North Carolina','Handle goods for e-commerce','Digit 4 → planned Digit 5 transition','GXO announced this site in October 2026. Work is expected to start in early 2027 with Digit 4.','The exact handoff and commissioning date remain open. The Georgia tote count belongs to Flowery Branch.','GXO']],
  ['agility-digit-gxo-lebanon-2027', ['GXO','Lebanon, Tennessee','Handle goods for e-commerce','Digit 4 → planned Digit 5 transition','The second site in the October expansion has its own planned start in early 2027. Migration depends on Digit 5 availability.','No site-specific robot count or operating result has been confirmed.','GXO']],
  ['agility-digit-agco-hesston', ['AGCO','Hesston, Kansas','Sort and stack parts','Parts sorting → stacking → tote storage','AGCO plans to pilot Digit in 2027. The proposed work includes positioning totes for storage in its agricultural machinery plant.','The pilot has yet to establish payloads, cycle times and accepted placements.','AGCO']],
  ['agility-digit-asylon-robins-afb', ['Asylon / U.S. Air Force','Robins Air Force Base, Georgia','Inspect aircraft','Ground and aerial systems + Digit','Asylon won an 18-month integration contract announced in December 2026. The project would add Digit to an inspection system that uses other robots.','The contract does not establish inspection accuracy, aircraft clearance or routine service.','Asylon']],
  ['agility-digit-ford-last-mile', ['Ford Motor Company','Research partnership · 2019–20','Explore last-mile delivery','Vehicle → Digit → doorstep','Ford and Agility proposed a vehicle-to-door handoff in 2019. Ford subsequently confirmed acquiring the first two robots for delivery and warehousing research. The partners explored sharing route information with the vehicle.','Two research units do not establish a delivery service. Public route performance and pedestrian safeguards remain undocumented here.','Research Ford CES']],
]);
const research = ['Schaeffler','Frauenaurach, Germany','Train robots to handle containers','Training hall · separate from Cheraw','Local reporting identifies Digit at Schaeffler’s training facility near Erlangen. Reports describe picking up and setting down containers.','This is press evidence of training. A factory launch and the use of Digit at other Schaeffler plants remain unconfirmed.','NN'];
const links = keys => keys.split(' ').map(k=>`<a href="${sources[k]}">${({NN:'Nürnberger Nachrichten',CES:'Agility at CES',Research:'2019 partnership',July:'July update',AGM:'2026 AGM',Toyota:'Toyota agreement',Footage:'Watch the handoff',Update:'December update'})[k]||k} ↗</a>`).join(' ');
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const labels = {
  customer:'Operator confirmed', vendor:'Agility reports use', trial:'Research or trials',
  planned:'Future projects', other:'Other reports of use', unresolved:'Use unconfirmed',
  paused:'Paused', ended:'Completed or ended'
};
function category(c, row) {
  if (row.phase==='ended'||row.phase==='paused') return row.phase;
  if (row.phase==='ann') return 'planned';
  if (row.phase==='pilot') return 'trial';
  if (row.phase==='op' && c.review.key==='customer_confirmed') return 'customer';
  if (c.review.key==='vendor_reported' && (row.phase==='op'||c.status.detail==='Operation claimed by the vendor, unconfirmed')) return 'vendor';
  if (row.phase==='op') return 'other';
  return 'unresolved';
}
function detail(item, index) {
  const {c,row,phase,note} = item;
  const [org,site,task,flow,claim,limit,refs] = note ?? [row.org,row.place,row.task,'',row.finding,row.note,''];
  const changed = note && c && reviewed.get(c.slug)!==fingerprint(c);
  const currentOrg=c?row.org:org;
  const currentPlace=c?(changed?c.countries.join(', '):row.place)||'Site unspecified':site;
  const currentTask=c?(changed?c.tasks.join(', ')||'Task unspecified':row.task):task;
  const curated = refs ? refs.split(' ') : [];
  const seen = new Set(curated.map(k=>sources[k]));
  const extraSources = (c?.sources ?? []).filter(s=>/^https?:\/\//.test(s.url) && !seen.has(s.url) && seen.add(s.url));
  const evidence = c ? `<p><b>${esc(row.review)}</b></p><small>${c.records} evidence record${c.records===1?'':'s'} · ${esc(row.version)}</small>` : '';
  return `<details${index===0?' open':''}><summary><span><b>${esc(currentOrg)}</b><small>${esc(currentPlace)}</small></span><span>${esc(currentTask)}<small class="df-status">${esc(labels[phase])}</small></span></summary>
<div class="df-inner">${evidence}
${note?`<small>Editorial context · 21 Dec 2026${changed?" · Earlier assessment, catalogue evidence has changed":""}</small><p>${esc(org)} · ${esc(site)} · ${esc(task)}</p>`:""}
${flow?`<strong>${esc(flow)}</strong>`:""}
${claim?`<p>${esc(claim)}</p>`:''}
${limit?`<p><b>Evidence limit.</b> ${esc(limit)}</p>`:''}
${!note&&row.question?`<p><b>What to check.</b> ${esc(row.question)}</p>`:''}
<div class="df-links">${c?`<a aria-label="View case for ${esc(currentOrg)}, ${esc(currentPlace)}" href="${esc(casePath(c))}">View case →</a>`:''}
${refs?links(refs):''}
${extraSources.map(s=>`<a href="${esc(s.url)}">${esc(s.publisher||s.title)} ${esc(s.date)} ↗</a>`).join(' ')}</div></div></details>`;
}
export function digitField(rb,model) {
  const order=[...notes.keys()];
  const items=rb.cases.map(c=>{
    const row=fromCase(c,model.caseLinks.robots(c).find(x=>x.path===rb.path)?.family);
    const note=notes.get(c.slug);
    return {c,row,note,phase:category(c,row),rank:note?order.indexOf(c.slug):order.length};
  }).sort((a,b)=>a.rank-b.rank);
  const organisations=new Set(rb.cases.flatMap(c=>c.organisations.map(o=>o.id||o.name).filter(Boolean)));
  const records=rb.cases.reduce((n,c)=>n+c.records,0);
  const groups=Object.entries(labels).map(([k,label])=>[label,items.filter(x=>x.phase===k).length]).filter(([,n])=>n);
  const versions=new Map();
  for(const {c,row,note} of items) {
    const key=[...new Set(c.robots.filter(r=>/^Digit\b/i.test(r.model)).map(r=>r.version).filter(Boolean))].join(' / ') || 'Generation unspecified in the record';
    if(!versions.has(key))versions.set(key,[]);
    versions.get(key).push(`<a href="${esc(casePath(c))}">${esc(row.org)}${' · '+esc((note && reviewed.get(c.slug)!==fingerprint(c)?c.countries.join(', '):row.place)||c.slug)}</a>`);
  }
  return `<section class="df" id="digit-field">
${digitStyles}
<style>
#digit-field .df-grid{display:flex;flex-wrap:wrap}
#digit-field .df-grid div{flex:1 1 155px}
#digit-field .df-inner small{margin-top:5px}
@media(max-width:680px){#digit-field .df-grid div{flex-basis:40%}}
</style>
<div class="df-meta">Digit family · Catalogue snapshot · ${esc(model.depSnapshot.slice(0,10))}</div>
<h2>Where does Digit work?</h2>
<p>These cases cover the Digit family. A reference to Digit alone does not establish use of Digit 5.</p>
<div class="df-grid">${groups.map(([label,n])=>`<div><b>${n}</b>${label}</div>`).join('')}</div>
<small>${items.length} catalogue case${items.length===1?'':'s'} across ${organisations.size} organisation${organisations.size===1?'':'s'} · ${records} evidence record${records===1?'':'s'}. Each case counts once, even when several sources describe it.</small>
<h3>What each site does</h3>
<p>Open a case to see the workflow, supporting sources and remaining questions.</p>
${items.map(detail).join('')}
${items.some(({c,row})=>/frauenaurach/i.test(c.slug+' '+row.place))?'':'<h3>Research outside the catalogue count</h3>'+detail({note:research,phase:'trial'},1)}
<h3>Which generation did the work?</h3>
<p>Models and versions named in the catalogue include planned upgrades. Check the stage of each case before comparing results.</p>
${[...versions].map(([version,sites])=>`<p><b>${esc(version)}</b> · ${sites.join(' / ')}</p>`).join('')}
<small>Editorial assessment · 21 Dec 2026</small>
<p>At that review, GXO and Schaeffler documented production work in the US. None of the reviewed cases confirmed Digit 5 in production.</p>
<div class="df-gen"><div><b>Early Digit · 2020</b>Ford acquired two research robots to explore logistics and delivery. ${links('Ford')}</div><div><b>Digit 4 · Field use</b>Agility names GXO, Schaeffler and Toyota. The Amazon pilots ended. ${links('Agility TechCrunch')}</div><div><b>Digit 5 · Planned</b>Early access is planned for the first half of 2027. GXO intends to upgrade two sites when the robot becomes available. ${links('Agility GXO')}</div></div>
<p>At the time, Agility also reported three unnamed paid manufacturing programmes and eight facility agreements signed in 2026. These totals may overlap with named projects, so they are excluded from the count. ${links('Update')}</p>
</section>`;
}
