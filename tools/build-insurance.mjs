import {readFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const {date,records,rates,models}=JSON.parse(readFileSync(new URL('tools/insurance-records.json',root),'utf8'));
const out=new URL('insurance/index.html',root);
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const valid=s=>{const u=new URL(s);assert.equal(u.protocol,'https:');assert(!u.username&&!u.password&&!/mail\.google|docs\.google|localhost|127\.0\.0\.1/.test(u.hostname));return esc(s)};
const link=(s,label)=>`<a href="${valid(s)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const idset=new Set(records.map(r=>r.id));
assert.equal(records.length,idset.size);
for(const r of records){
 assert(/^[a-z0-9-]+$/.test(r.id)&&r.risks.length&&r.scope&&r.gap&&r.checked<=date);
 assert(!/gmail|@|\b[0-9a-f]{16}\b|private\/|integrarobot/i.test(JSON.stringify(r)));
 assert.equal(Boolean(r.cost),!['Unknown','Bundled'].includes(r.pricing));
 if(r.validUntil)assert(r.validUntil>=date,'Recheck expired listing '+r.id);
}
assert(models.every(m=>idset.has(m[4])));
const count=k=>new Set(records.map(r=>r[k])).size;
const priceCount=records.filter(r=>r.cost).length;
const label=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const field=(k,v)=>`<div><dt>${k}</dt><dd>${esc(v||'Not disclosed')}</dd></div>`;
const cost=r=>r.cost|| (r.pricing==='Bundled'?'Included in bundle':'Not disclosed');
const options=(k,title)=>`<label>${title}<select id="${k}"><option value="">All ${title.toLowerCase()}</option>${[...new Set(records.flatMap(r=>r[k]))].sort().map(v=>`<option>${esc(v)}</option>`).join('')}</select></label>`;
const logo='<a class="brand" href="https://whyhumanoid.com/"><img width="35" height="35" alt="" src="../assets/whyhumanoid-logo.svg">Why Humanoid?</a>';
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Robot insurance | Coverage, costs and claims | whyhumanoid</title>
<meta name="description" content="Explore robot insurance prices, liability limits and claims from humanoid rentals and factory equipment to home robots, farm machinery and drones.">
<link rel="canonical" href="https://whyhumanoid.com/insurance/">
<link rel="icon" href="../assets/whyhumanoid-logo.svg">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&amp;family=Instrument+Serif:ital@0;1&amp;family=JetBrains+Mono:wght@400;500&amp;display=swap">
<link rel="stylesheet" href="insurance.css"><script defer src="insurance.js"></script></head>
<body><a class="skip" href="#directory">Skip to evidence</a><header>${logo}<nav><a href="https://whyhumanoid.com/research/">Research</a><a href="https://whyhumanoid.com/companies/">Companies</a><a href="#method">Method</a></nav></header>
<main><div class="hero"><div><div class="eyebrow">Market research &nbsp; / &nbsp; ${label(date)}</div>
<h1>Robot <em>insurance</em></h1><p>Who pays when a robot falls, breaks down or injures someone? Explore published prices, policy terms and real claims by robot and market.</p></div>
<aside><span class="eyebrow">Claim on record &nbsp; / &nbsp; China</span>
<h2>A collision, a fall and a damaged camera</h2><p>PICC reported paying a rental robot claim after a collision. Would the same policy pay if the robot lost balance on its own?</p><a href="#qingtianzu" data-open="qingtianzu">Read the case →</a></aside></div>
<div class="stats">${[[records.length,'Evidence records'],[count('category'),'Robot categories'],[new Set(records.map(r=>r.market).filter(m=>!['Multiple markets','Project specific'].includes(m))).size,'Named markets'],[priceCount,'Records with cost data']].map(([n,l])=>`<div><strong>${n}</strong> ${l}</div>`).join('')}</div>
<nav class="tabs" aria-label="Research sections"><a href="#directory">Coverage explorer</a><a href="#prices">Prices</a><a href="#adoption">Popular robots</a><a href="#tests">Coverage gaps</a></nav>
<section id="directory"><div class="line"><h2>Coverage explorer</h2><button id="clear" class="js">Reset filters</button></div>
<p>Choose a record to see the source and what remains uncertain. Select up to three to compare. Prices stay in their original currency and period.</p>
<div class="filters js"><label>Search<input type="search" placeholder="G1, insurer, claim…" id="search"></label>${options('category','Categories')}${options('market','Markets')}${options('risks','Risks')}${options('type','Evidence types')}</div>
<div class="line mini js"><span id="result" aria-live="polite"></span><label><input id="priced" type="checkbox"> Only with cost data</label><label><input id="plans" type="checkbox" checked> Include service plans</label><button id="resetpicks" hidden>Clear selection</button><button id="compare" disabled>Compare (0)</button></div>
<div id="empty" hidden>No matches. Try another market or reset the filters.</div>
<div class="head grid"><span></span><span>Robot / company</span><span>Market</span><span>Evidence &amp; risks</span><span>Insurance or plan cost</span><span></span></div>
${records.map(r=>`<article id="${r.id}" data-cat="${esc(r.category)}" data-market="${esc(r.market)}" data-risk="${esc(r.risks.join('|'))}" data-kind="${esc(r.type)}" data-priced="${Number(!!r.cost)}" data-search="${esc([r.robot,r.company,r.scope,r.gap,r.category,r.market,...r.risks,r.source].join(' '))}">
<input type="checkbox" class="pick js" aria-label="Compare ${esc(r.robot+' '+r.company)}">
<details><summary class="grid"><span></span><span><b>${esc(r.robot)}</b><small>${esc(r.company)}</small></span><span>${esc(r.market)}</span><span>${esc(r.type)}<small>${esc(r.risks.join(' · '))}</small></span><span class="${r.cost?'value':''}">${esc(cost(r))}<small>${r.cost?esc(r.pricing):r.pricing==='Bundled'?'Premium undisclosed':'No separate price'}</small></span><span class="mark"></span></summary>
<div class="body"><dl>${field('Robot',r.robot)}${field('Provider or operator',r.company)}${field('Market',r.market)}${field('Evidence',r.type)}${field('Cost',cost(r))}${field('Price basis',r.pricing)}${field('Limit or repair share',r.limit)}${field('Deductible or user share',r.excess)}${field('What the source says',r.scope)}${field('What to verify',r.gap)}</dl>
<div class="line">${link(r.source,'Source · '+new URL(r.source).hostname.replace(/^www\\./,''))}<small>Checked ${label(r.checked)}${r.validUntil?' · Offer dated through '+label(r.validUntil):''}</small><a class="perma" href="#${r.id}">Record link</a></div></div></details></article>`).join('\n')}
</section>
<section id="prices"><span class="eyebrow">Price evidence</span><h2>What does cover cost?</h2>
<p>A price is only comparable when the robot, use, insured risks and time period match. The examples below include reported spending and package fees as well as advertised rates.</p>
<div class="scroll"><table><thead><tr><th>Market &amp; robot</th><th>Cost</th><th>Basis</th><th>Limit or share</th></tr></thead><tbody>${records.filter(r=>r.cost).map(r=>`<tr><td><a data-open="${r.id}" href="#${r.id}">${esc(r.company)}</a><small>${esc(r.market+' · '+r.robot)}</small></td><td>${esc(r.cost)}</td><td>${esc(r.pricing)}</td><td>${esc(r.limit||'Not disclosed')}</td></tr>`).join('')}</tbody></table></div>
<h3>One machine, two different premiums</h3><p>Selected HanseMerkur annual rates in Germany, including insurance tax. The last column refers to theft or total loss for private use. The commercial deductible for those losses is 10%.</p>
<div class="scroll"><table><thead><tr><th>Husqvarna model</th><th>Private</th><th>Commercial</th><th>Private deductible</th></tr></thead><tbody>${rates.map(([model,a,b,d])=>`<tr><td>${esc(model)}</td><td>€${a.toFixed(2)}</td><td>€${b.toFixed(2)}</td><td>${d}%</td></tr>`).join('')}</tbody></table></div>
${link(records.find(r=>r.id==='automower').source,'HanseMerkur tariff and conditions')}</section>
<section id="adoption"><span class="eyebrow">Sales and deployment evidence</span><h2>Popular robots and their protection</h2><p>Manufacturers publish different measures of scale. These examples do not form a worldwide sales ranking. A related policy for the same category does not demonstrate that a particular unit is insured.</p>
<div class="adopt">${models.map(([name,metric,basis,desc,id,url])=>`<div><h3>${esc(name)}</h3><div><b>${esc(metric)}</b><small>${esc(basis)}</small>${link(url,'Scale source')}</div><div>${esc(desc)} <a href="#${id}" data-open="${id}">Related record →</a></div></div>`).join('')}</div></section>
<section id="tests"><span class="eyebrow">Three tests for a policy</span><h2>What would the owner still pay?</h2>
<div class="tests"><div><h3>A fall without impact</h3><p>Ask whether a balance failure during authorised use counts as accidental damage. Request the settlement for the robot separately from injuries to a visitor.</p><a href="#qingtianzu" data-open="qingtianzu">Rental claim →</a></div>
<div><h3>A missed booking</h3><p>A repair payment may leave the owner paying for a substitute robot and transport. Check the waiting period, daily cap and whether lost income is included.</p><a href="#lease" data-open="lease">Maintenance terms →</a></div>
<div><h3>A change of operator</h3><p>Check which party is insured while loading, crossing a border or handing controls to a client. Ask if autonomous operation changes the terms.</p><a href="#toneart" data-open="toneart">Event conditions →</a></div></div></section>
<section id="method"><h2>Method and independence</h2><p>This is a selected international sample of public evidence, not an exhaustive register. One record describes one product, tier, case or offer. Several can involve the same insurer or robot. Named markets refer to the examples, not worldwide availability.</p>
<p>We distinguish policy wording, product descriptions, broker examples, operator statements, reported purchases, rental bundles and repair plans. Risk labels describe the subjects documented. Equipment means the robot is named as an asset, with perils still to check. Missing information is neither an exclusion nor a zero cost.</p>
<p>We count a cost record only when a source gives a price or an approximate amount for insurance or a protection plan. The six mower examples are part of one tariff. Rental fees, coverage limits and deductibles are separate. A publication date or review date does not guarantee current availability.</p>
<p>whyhumanoid is exploring a future insurance offering. It does not sell insurance on this page or rank offers. Sources are linked for research. No private correspondence is published. Verify the policy wording with an authorised professional.</p>
<a href="https://whyhumanoid.com/method/">Research methodology ↗</a></section>
</main><footer>${logo}<a href="#directory">Back to explorer ↑</a></footer>
<dialog id="comparison" aria-labelledby="compareTitle"><div class="line"><h2 id="compareTitle">Compare evidence</h2><button id="close">Close ×</button></div><p>Compare the same risks and time periods. Read limits separately from the price paid.</p><div class="scroll" id="matrix"></div><button id="unpick">Clear selection</button></dialog></body></html>\n`;
if(process.argv.includes('--check'))assert.equal(readFileSync(out,'utf8'),html);
else writeFileSync(out,html);
console.log(records.length,'records,',priceCount,'with costs');
