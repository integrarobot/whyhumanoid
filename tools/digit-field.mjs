export const digitStyles = `<style>
.df{--edge:1px solid var(--line-2);font:16px/1.5 var(--f-sans);overflow-wrap:anywhere}
.df .df-meta,.df small{display:block;color:var(--bone-2);font:13px/1.5 var(--f-mono)}
.df .df-meta{color:var(--amber);text-transform:uppercase;letter-spacing:.07em}
.df h2,.df h3{margin:12px 0;font:normal clamp(27px,4vw,40px)/1.1 var(--f-serif);text-transform:none;letter-spacing:0;color:var(--bone)}
.df h3{font-size:27px;margin-top:30px}
.df .df-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line-2);border:var(--edge);margin:18px 0}
.df .df-grid div{background:var(--ink-1);padding:16px;font-size:14px}
.df .df-grid b{display:block;font:44px/1.15 var(--f-serif);color:var(--amber)}
.df details{border-top:var(--edge);padding:0;margin:0}
.df summary{display:grid;grid-template-columns:1fr 1fr 20px;align-items:center;gap:14px;cursor:pointer;padding:16px 4px;list-style:none}
.df summary::-webkit-details-marker{display:none}
.df summary:after{content:'+';color:var(--amber);font-size:22px}
.df details[open] summary:after{content:'−'}
.df summary:hover b,.df summary:focus-visible b,.df .df-status{color:var(--amber-hi)}
.df .df-inner{padding:18px;background:var(--ink-1);border-left:2px solid var(--amber);margin-bottom:16px}
.df strong{color:var(--neon)}
.df .df-links{display:flex;gap:12px 22px;flex-wrap:wrap;font-size:14px}
.df .df-gen{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:18px}
.df .df-gen div{border-top:var(--edge);padding-top:12px}
.df .df-gen b{display:block;color:var(--amber);margin-bottom:6px}
@media(max-width:680px){.df .df-grid{grid-template-columns:1fr 1fr}.df .df-gen{grid-template-columns:1fr}.df summary{grid-template-columns:1fr 20px;gap:6px}.df summary span{grid-column:1}.df summary:after{grid-column:2;grid-row:1/3}}
</style>`;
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
const labels=['Operator confirmed','Agility reports use','Research or trials','Future projects'];
const cases=[
[0,'GXO / SPANX','Flowery Branch, Georgia','Transfer warehouse totes','Mobile robot → Digit → conveyor','A 2023 pilot led to a multiyear service agreement in June 2024. GXO confirms more than 100,000 tote moves at this site. Agility reports about 98% on-task accuracy for Digit 4 specifically at Flowery Branch.','The cumulative count gives no hourly rate. The accuracy figure does not tell us how often people stepped in.','gxo-spanx','GXO Agility Footage'],
[0,'Schaeffler','Cheraw, South Carolina','Feed an industrial washer','Bearing components → Digit → washer','Schaeffler describes loading and unloading a washer from early 2025. Its 2026 shareholder report also describes transporting heavy components.','The two descriptions may cover parts of one workflow. No separate throughput figures establish two production lines.','schaeffler-cheraw','Schaeffler AGM'],
[1,'Toyota Motor Manufacturing Canada','Ontario, Canada','Load and unload a tugger','Parts containers ↔ Digit ↔ automated tugger','Toyota signed a service agreement after a pilot. Automotive Manufacturing Solutions places three trial robots in Woodstock and reports a plan for seven. Agility later names Toyota among Digit 4 users.','The operator has not confirmed seven units in service in the sources reviewed.','tmmc','Toyota AMS Agility'],
[1,'Mercado Libre','San Antonio, Texas · agreement','Support order fulfilment','Warehouse task still undisclosed','The December 2025 agreement names San Antonio. Agility listed Mercado Libre as commercially deployed in June 2026 and active in July. Its July announcement names no warehouse.','The site of actual use, task and number of robots remain open. Potential expansion in Latin America is exploratory.','mercadolibre-sanantonio','Agreement June July'],
[2,'Amazon','South of Seattle, Washington','Return empty totes · pilot ended','Inventory removed → empty tote → reuse','In October 2023 Amazon announced plans to test Digit for empty tote returns. TechCrunch reported in April 2024 that the pilots had ended.','The announcement does not establish routine use in fulfilment centres.','amazon-rd','Amazon TechCrunch'],
[3,'GXO','Statesville, North Carolina','Handle goods for e-commerce','Digit 4 → planned Digit 5 transition','GXO announced this site in October 2026. Work is expected to start in early 2027 with Digit 4.','The exact handoff and commissioning date remain open. The Georgia tote count belongs to Flowery Branch.','gxo-statesville-2027','GXO'],
[3,'GXO','Lebanon, Tennessee','Handle goods for e-commerce','Digit 4 → planned Digit 5 transition','The second site in the October expansion has its own planned start in early 2027. Migration depends on Digit 5 availability.','No site-specific robot count or operating result has been confirmed.','gxo-lebanon-2027','GXO'],
[3,'AGCO','Hesston, Kansas','Sort and stack parts','Parts sorting → stacking → tote storage','AGCO plans to pilot Digit in 2027. The proposed work includes positioning totes for storage in its agricultural machinery plant.','The pilot has yet to establish payloads, cycle times and accepted placements.','agco-hesston','AGCO'],
[3,'Asylon / U.S. Air Force','Robins Air Force Base, Georgia','Inspect aircraft','Ground and aerial systems + Digit','Asylon won an 18-month integration contract announced in December 2026. The project would add Digit to an inspection system that uses other robots.','The contract does not establish inspection accuracy, aircraft clearance or routine service.','asylon-robins-afb','Asylon']
];
const extra=[
[2,'Ford Motor Company','Research partnership · 2019–20','Explore last-mile delivery','Vehicle → Digit → doorstep','Ford and Agility proposed a vehicle-to-door handoff in 2019. Ford subsequently confirmed acquiring the first two robots for delivery and warehousing research. The partners explored sharing route information with the vehicle.','Two research units do not establish a delivery service. Public route performance and pedestrian safeguards remain undocumented here.','','Research Ford CES'],
[2,'Schaeffler','Frauenaurach, Germany','Train robots to handle containers','Training hall · separate from Cheraw','Local reporting identifies Digit at Schaeffler’s training facility near Erlangen. Reports describe picking up and setting down containers.','This is press evidence of training. A factory launch and the use of Digit at other Schaeffler plants remain unconfirmed.','','NN']
];
const links = keys => keys.split(' ').map(k=>`<a href="${sources[k]}">${({NN:'Nürnberger Nachrichten',CES:'Agility at CES',Research:'2019 partnership',July:'July update',AGM:'2026 AGM',Toyota:'Toyota agreement',Footage:'Watch the handoff',Update:'December update'})[k]||k} ↗</a>`).join(' ');
function row([phase,org,site,task,flow,claim,limit,slug,refs],i){
 return `<details${i===0?' open':''}><summary><span><b>${org}</b><small>${site}</small></span><span>${task}<small class="df-status">${labels[phase]}</small></span></summary><div class="df-inner"><strong>${flow}</strong><p>${claim}</p><p><b>Evidence limit.</b> ${limit}</p><div class="df-links">${slug?`<a aria-label="View case for ${org}, ${site}" href="/deployments/agility-digit-${slug}/">View case →</a>`:''}${links(refs)}</div></div></details>`;
}
export function digitField(){
 return `<section class="df" id="digit-field">
${digitStyles}
<div class="df-meta">Digit family · Field review · 21 Dec 2026</div>
<h2>Where does Digit work?</h2>
<p>GXO and Schaeffler document production work in the US. None of the cases below confirms Digit 5 in production.</p>
<div class="df-grid">${labels.map((l,i)=>`<div><b>${cases.filter(c=>c[0]===i).length}</b>${l}</div>`).join('')}</div>
<small>Nine catalogue cases across seven organisations. Each case counts once, even when several sources describe it.</small>
<h3>What each site does</h3>
<p>Open a case to see the workflow, supporting sources and remaining questions.</p>
${cases.map(row).join('')}
<h3>Research beyond the nine cases</h3>
${extra.map(c=>row(c,1)).join('')}
<h3>Which generation did the work?</h3>
<div class="df-gen"><div><b>Early Digit · 2020</b>Ford acquired two research robots to explore logistics and delivery. ${links('Ford')}</div><div><b>Digit 4 · Field use</b>Agility names GXO, Schaeffler and Toyota. The Amazon pilots ended. ${links('Agility TechCrunch')}</div><div><b>Digit 5 · Planned</b>Early access is planned for the first half of 2027. GXO intends to upgrade two sites when the robot becomes available. ${links('Agility GXO')}</div></div>
<p>Agility also reports three unnamed paid manufacturing programmes and eight facility agreements signed in 2026. These totals may overlap with named projects, so they are excluded from the count. ${links('Update')}</p>
</section>`;
}
