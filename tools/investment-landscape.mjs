import { glossary } from './investor-glossary.mjs';
import { readExposure, exposureIndex, roleLabel, STAGE_GROUPS } from './humanoid-exposure.mjs';
import { candidates } from './investment-watch.mjs';

const esc = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const exposure = readExposure();
const ix = exposureIndex(exposure);
const areas = [
 ['Robot intelligence','Can a trained policy handle a new task without another engineering project?','Generalisation could spread training costs over more robots. Frequent retraining would favour specialists. Compare success on unseen tasks at the same intervention rate.','alphabet nvidia tesla','software'],
 ['Training data','Who can reuse demonstrations across customers?','A rare failure can teach more than another hour of routine video. Ask who owns reuse rights and how many operator hours a new skill needs.','alphabet tesla deere-and-co','datasets'],
 ['Simulation','How much training survives contact with the real world?','Running trials in parallel can save hardware time. Poor friction or contact models move that cost back to the lab. Compare physical trials per released skill.','nvidia siemens','simulators'],
 ['Sensing and touch','Can the robot detect a slipping part before it falls?','Better feedback could reduce scrap. Calibration time and skin replacement can erase that benefit. Track rejected parts and sensor life per shift.','cognex keyence keli-sensing-technology','components'],
 ['Actuators and motion','Which joints last under repeated loads?','A cheaper gearbox can cost more if it stops the line. Compare delivered torque, replacements and downtime under the same duty cycle.','harmonic-drive-systems nabtesco nidec schaeffler','components/actuation-supply-chain'],
 ['Energy and batteries','How many productive hours fit into a shift?','More capacity adds mass. Swapping packs can extend uptime but requires spare inventory. Measure accepted tasks per charge including swap time.','tesla infineon-technologies','components/battery-supply-chain'],
 ['Materials and supply chains','Can a second supplier qualify a magnet?','A scarce grade can command a premium until a motor redesign reduces demand. Check qualified output, customer concentration and committed volumes.','mp-materials lynas-rare-earths-limited','components/actuation-supply-chain'],
 ['Manufacturing','How many finished robots pass inspection first time?','A larger factory only spreads fixed costs if orders convert into accepted units. Compare deliveries, yield, warranty expense and inventory.','agility-robotics ubtech jabil hon-hai-precision-industry','humanoids'],
 ['Deployment and integration','Does a second site cost less to launch?','A reusable workflow can improve service margins. Site-specific engineering can absorb them. Track time to acceptance, repeat orders and support hours.','gxo siemens rockwell-automation','integrators']
];
const questions = [
 ['Will actuators become interchangeable?','Standard interfaces let buyers switch suppliers.','Qualification and fatigue testing can lock in a design.','Look for a second qualified source and falling prices at comparable torque and life.',[4,6]],
 ['Who keeps the margin on each robot?','A manufacturer can own software upgrades and customer support.','A scarce sensor or reducer may give a supplier pricing power.','Compare component prices and gross profit per delivered unit as volume grows.',[3,4,7]],
 ['Can private data sustain an advantage?','Exclusive failure records could lower intervention rates.','Simulation and transferable models could narrow the gap.','Compare learning curves on new sites with and without proprietary demonstrations.',[0,1,2]],
 ['Can operating robots beat selling them?','High utilisation spreads asset cost across more paid tasks.','The operator carries downtime, repairs and financing risk.','Test contribution per accepted task across a renewal cycle, including human assistance.',[7,8]],
 ['Who could benefit from sourcing outside China?','Buyers may pay for a qualified regional alternative.','New plants may struggle with utilisation or depend on imported inputs.','Trace processing and magnet production through to signed offtake and actual deliveries.',[4,5,6]]
];
const slug = path => path?.split('/')[2];
const themes = i => questions.flatMap(([title,,,,ids]) => ids.some(j=>areas[j][3].split(' ').includes(slug(i.path))) ? [title] : []);
export const themeTags = i => i ? themes(i).join('|') : '';
export const themeOptions = questions.map(([q])=>q);
export function roles(i){
 const rels=ix.of(i.x.key);
 return [...new Set(rels.length ? rels.flatMap(r=>[roleLabel(r.role),STAGE_GROUPS[r.stage_group],r.economic_scope?'Economic figure disclosed':'No figure in source']) : ['No reviewed relationship'])];
}
const detail=(title,body)=>`<details><summary>${esc(title)}</summary>${body}</details>`;
export function landscape(items, cases){
 const bySlug=new Map(items.map(i=>[slug(i.path),i]));
 const links=(names,theses=false)=>[...new Set(names.split(' '))].map(s=>bySlug.get(s)).filter(i=>i&&(!theses||i.theses.length)).map(i=>`<a href="${esc(i.path)}${theses?'#theses':''}">${esc(i.r.name)}${theses?' ('+i.theses.length+')':''}</a>`).join(' · ');
 const routes=areas.map(([name,q,body,names,path])=>detail(name,`<p><b>${q}</b> ${body}</p><p>${links(names)}</p><a href="/${path}/">Explore ${path.split('/').pop().replaceAll('-',' ')} →</a>`)).join('');
 const tests=questions.map(([q,yes,no,test,ids])=>{
   const names=ids.map(j=>areas[j][3]).join(' ');
   return detail(q,`<p>${yes} ${no}</p><p><b>What to check</b> · ${test}</p><p>Companies to investigate · ${links(names)}</p><p>Publisher research · ${links(names,true)||'No matching thesis yet'}</p>`);
 }).join('');
 const cards=items.filter(i=>ix.of(i.x.key).length).map(i=>detail(i.r.name,ix.of(i.x.key).map(r=>`<p><a href="${i.path}#humanoid-exposure-${r.id}">${esc(roleLabel(r.role))} · ${esc(r.counterparty)}</a><br>${esc(STAGE_GROUPS[r.stage_group])} · ${esc(ix.src.get(r.sources[0]).date || 'Undated')}<br>${esc(r.economic_scope || 'No amount disclosed in the cited source.')} ${esc(r.limits||'')}</p>`).join(''))).join('');
 return `<div class="inv-guide">
 <h2 id="landscape">Where does the value come from?</h2>
 <p>Start with a task. A robot maker can sell a machine, a supplier can earn money on each joint and an operator can save money on each accepted task. Each claim needs different evidence.</p>
 <nav class="jump" aria-label="Research routes"><a href="#technology">Technology &amp; bottlenecks</a><a href="#exposure">Humanoid exposure</a><a href="#hypotheses">Sector hypotheses</a><a href="#emerging">Emerging opportunities</a><a href="#investor-glossary">Investor glossary</a><a href="#desk">All companies ↓</a></nav>
 <h3 id="technology">Technology &amp; bottlenecks</h3><p>Choose a problem to see what could change the economics. Company examples are starting points for research. Check each supplier relationship separately.</p>
 <div class="ig-grid">${routes}</div>
 <h3 id="exposure">Humanoid exposure</h3><p>${exposure.relationships.length} reported relationships across ${Object.keys(exposure.securities).length} of ${items.length} listings. A missing review leaves exposure unknown. Figures refer to individual relationships. A single company can have both disclosed and undisclosed amounts. Use the <a href="#inv-role">role and evidence filter</a> to narrow the directory.</p>
 <div class="ig-grid">${cards}</div>
 ${detail('Deployment records by listed company',`<p>Public case records include other robot types and pilots. Open a case to check the parties and status. Only exact matches to organisation or manufacturer names are shown. A mention alone establishes neither sales nor savings.</p>${cases}<p><a href="/deployments/#economics">Model the cost per accepted task</a></p>`)}
 <h3 id="hypotheses">Five sector hypotheses</h3><p>These are research questions. The <a href="#inv-theme">thesis filter</a> groups publications by relevant company, regardless of whether the author addresses the question.</p>${tests}
 <h3 id="emerging">Emerging opportunities</h3><p>Research leads outside this comparison table at the December 2026 review. Follow the source and test the open question before attributing any humanoid revenue.</p>${candidates()}
 ${glossary()}</div>`;
}
