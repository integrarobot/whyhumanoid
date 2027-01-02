import {readFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {catalogueSearch, contentSearchHead} from './catalogue-search-view.mjs';
import {subseaExample} from './insurance-subsea.mjs';
import {buildResearch} from './insurance-research.mjs';
import {usageExample} from './insurance-usage.mjs';
import {ageExample} from './insurance-age.mjs';
import {buildMarket} from './insurance-market.mjs';
import {evidenceFiles} from './insurance-evidence.mjs';
const root=new URL('../',import.meta.url);
const {date,records,rates,models}=JSON.parse(readFileSync(new URL('tools/insurance-records.json',root),'utf8'));
const out=new URL('insurance/index.html',root);
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const valid=s=>{const u=new URL(s);assert.equal(u.protocol,'https:');assert(!u.username&&!u.password&&!/mail\.google|docs\.google|localhost|127\.0\.0\.1/.test(u.hostname));return esc(s)};
const link=(s,label)=>`<a href="${valid(s)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const idset=new Set(records.map(r=>r.id));
assert.equal(records.length,idset.size);
for(const r of records){
 assert(/^[a-z0-9-]+$/.test(r.id)&&Array.isArray(r.risks)&&r.risks.length&&r.scope&&r.gap&&r.checked<=date);
 assert(!/^https?:/i.test(r.scope)&&!/^https?:/i.test(r.gap));
 assert(!/gmail|@|\b[0-9a-f]{16}\b|private\/|integrarobot/i.test(JSON.stringify(r)));
 assert.equal(Boolean(r.cost),!['Unknown','Bundled'].includes(r.pricing));
 if('individualQuote' in r)assert(r.individualQuote===true && r.pricing==='Unknown');
 if(r.validUntil)assert(r.validUntil>=date,'Recheck expired listing '+r.id);
}
assert(models.every(m=>idset.has(m[4])));
const values=(r,k)=>k==='category'?[r.category,...(r.alsoCategories||[])]:r[k];
const count=k=>new Set(records.flatMap(r=>values(r,k))).size;
const priceCount=records.filter(r=>r.cost).length;
const label=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const field=(k,v)=>`<div><dt>${k}</dt><dd>${esc(v||'Not disclosed')}</dd></div>`;
const cost=r=>r.cost|| (r.pricing==='Bundled'?'Included in bundle':'Not disclosed');
const options=(k,title)=>`<label>${title}<select id="${k}"><option value="">All ${title.toLowerCase()}</option>${[...new Set(records.flatMap(r=>values(r,k)))].sort().map(v=>`<option>${esc(v)}</option>`).join('')}</select></label>`;
const logo='<a class="brand" href="https://whyhumanoid.com/"><img width="35" height="35" alt="" src="../assets/whyhumanoid-logo.svg">Why Humanoid?</a>';
const research=buildResearch({date,records,esc,link,label});
const study=JSON.parse(readFileSync(new URL('tools/insurance-research.json',root),'utf8'));
const age=ageExample({records,sources:study.sources,esc,link});
const exportsData=evidenceFiles({records,models},study);
const market=buildMarket({date,esc,link,label,records,exportsData,sources:study.sources});
const tabs=[['directory','Coverage'],['market-size','Market size'],['incidents','Claims &amp; incidents'],['history','Robot histories'],['risk','Risk review'],['benchmark','Cost comparison'],['prices','Prices'],['adoption','Popular robots'],['tests','Coverage gaps']];
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Robot insurance | Market size, claims, risk and costs | whyhumanoid</title>
<meta name="description" content="Explore robot insurance market scenarios for 2030 and 2035, motor insurance benchmarks, costs, claims, risk and robot histories. Download the data and test a fleet.">
<link rel="canonical" href="https://whyhumanoid.com/insurance/">
<link rel="stylesheet" href="market.css"><script defer src="market.js"></script>
<link rel="icon" href="../assets/whyhumanoid-logo.svg">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&amp;family=Instrument+Serif:ital@0;1&amp;family=JetBrains+Mono:wght@400;500&amp;display=swap">
<link rel="stylesheet" href="insurance.css"><link rel="stylesheet" href="research.css"><script defer src="insurance.js"></script><script defer src="research.js"></script><script defer src="usage.js"></script><script defer src="autonomy.js"></script>
${contentSearchHead}
</head>
<body><a class="skip" href="#directory">Skip to evidence</a><header>${logo}<nav><a href="https://whyhumanoid.com/research/">Research</a><a href="https://whyhumanoid.com/companies/">Companies</a><a href="#method">Method</a></nav></header>
${catalogueSearch()}
<main><div class="hero"><div><div class="eyebrow">Market research &nbsp; / &nbsp; ${label(date)}</div>
<h1>Robot <em>insurance</em></h1><p>Who pays when a robot falls, breaks down or injures someone? Compare published terms with real incidents and trace the history of the machines involved.</p><div class="hero-actions"><a class="mr-hero" href="#market-size">${market.summary}</a><a href="#motor-autonomy">Robotaxi renewals and claims →</a><a class="callout" href="#risk-fall">Review a G1 rental →</a><a href="#benchmark">Compare costs →</a><a href="#age-pricing">See age and renewal →</a><a href="#subsea-pricing">What paid hire changes →</a></div></div>
<aside><span class="eyebrow">Claim on record &nbsp; / &nbsp; China</span>
<h2>${research.amount}</h2><p>PICC paid for a damaged camera and parts after a rental robot collided and fell. Would a fall without a collision qualify?</p><div class="refs"><a href="#case-shanghai">Read the claim →</a><a href="#qingtianzu" data-open="qingtianzu">Coverage record →</a></div></aside></div>
<div class="stats">${[[records.length,'Coverage records'],[research.nClaims+research.nIncidents,'Claims &amp; incidents'],[research.nRecalls,'Recall notices'],[research.nHistories,'Robot histories']].map(([n,l])=>`<div><strong>${n}</strong> ${l}</div>`).join('')}</div>
<nav class="tabs" aria-label="Research sections">${tabs.map(([id,text])=>`<a href="#${id}">${text}</a>`).join("")}</nav>
<div class="jump js"><label>Explore<select id="quick-section" autocomplete="off">${tabs.map(([id,text])=>`<option value="${id}">${text}</option>`).join("")}</select></label><button id="jump-top">↑ Top</button></div>
<section id="directory"><div class="line"><h2>Coverage explorer</h2><button id="clear" class="js">Reset filters</button></div>
<p>Explore ${count("category")} categories across ${new Set(records.map(r=>r.market).filter(m=>!["Multiple markets","Project specific"].includes(m))).size} named markets. ${priceCount} records disclose a cost. <span class="js">Choose up to three to compare.</span> The market identifies the source of the evidence. Check the territory in the policy. The directory includes proposals and comparison examples. A product concept has no verified availability. <a href="./coverage.csv" download>All ${records.length} records · CSV ↓</a></p>
<div class="filters js"><label>Search<input type="search" placeholder="G1, insurer, claim…" id="search"></label>${options('category','Categories')}${options('market','Markets')}${options('risks','Risks')}${options('type','Evidence types')}</div>
<div class="line mini js"><span id="result" aria-live="polite"></span><label><input id="priced" type="checkbox"> Only with cost data</label><label><input id="plans" type="checkbox" checked> Include service plans</label><button id="resetpicks" hidden>Clear selection</button><button id="compare" disabled>Compare (0)</button></div>
<div id="empty" hidden>No matches. Try another market or reset the filters.</div>
<div class="head grid"><span></span><span>Robot / company</span><span>Market</span><span>Evidence &amp; risks</span><span>Cost and basis</span><span></span></div>
${records.map(r=>`<article id="${r.id}" data-cat="${esc(values(r,'category').join('|'))}" data-market="${esc(r.market)}" data-risk="${esc(r.risks.join('|'))}" data-kind="${esc(r.type)}" data-priced="${Number(!!r.cost)}" data-search="${esc([r.robot,r.company,r.scope,r.gap,...values(r,'category'),r.market,...r.risks,r.source].join(' '))}">
<input type="checkbox" class="pick js" aria-label="Compare ${esc(r.robot+' '+r.company)}">
<details><summary class="grid"><span></span><span><b>${esc(r.robot)}</b><small>${esc(r.company)}</small></span><span>${esc(r.market)}</span><span>${esc(r.type)}<small>${esc(r.risks.join(' · '))}</small></span><span class="${r.cost?'value':''}">${esc(cost(r))}<small>${r.cost?esc(r.pricing):r.pricing==='Bundled'?'Premium undisclosed':r.individualQuote?'Individually priced':r.type==='Product concept'?'In development':'Price basis unknown'}</small></span><span class="mark"></span></summary>
<div class="body"><dl>${field('Robot',r.robot)}${field('Provider or operator',r.company)}${field('Market',r.market)}${field('Evidence',r.type)}${field('Cost',cost(r))}${field('Price basis',r.pricing)}${field('Limit or repair share',r.limit)}${field('Deductible or user share',r.excess)}${field('What the source says',r.scope)}${field('What to verify',r.gap)}</dl>
<div class="line">${link(r.source,'Source · '+new URL(r.source).hostname.replace(/^www\\./,''))}<small>Checked ${label(r.checked)}${r.validUntil?' · Offer dated through '+label(r.validUntil):''}</small>${r.miimo?'<a href="#age-pricing">Age table →</a>':''}${r.type==='Product concept'?link(study.sources['oneb-terms'].url,'Draft status and limits'):''}<a class="perma" href="#${r.id}">Record link</a></div>${research.related(r.id)}</div></details></article>`).join('\n')}
</section>
${market.html}
${research.cases}
${research.history}
${research.riskView}
${research.benchmark}
<section id="prices"><span class="eyebrow">Price evidence</span><h2>What does cover cost?</h2>
<p>A price is only comparable when the robot, use, insured risks and time period match. The examples include premiums, service plans and charges to renters. <a href="#subsea-pricing">Compare underwater drone plans ↓</a> <a href="#drone-pricing">Compare drone rates and rental costs ↑</a> <a href="#usage-pricing">Annual or by use ↓</a> <a href="#rental-terms">Ownership and hire ↓</a> <a href="#age-pricing">See what changes with age ↓</a> <a href="#mower-cover">Compare home cover for a mower ↓</a>${research.hireCosts?' <a href="#rental-prices">See a G1 booking in Japan ↓</a>':''}${research.serviceRates?' <a href="#service-rates">Check a service robot rate ↓</a>':''}</p>
<div class="scroll"><table><thead><tr><th>Market &amp; robot</th><th>Cost</th><th>Basis</th><th>Limit or share</th></tr></thead><tbody>${records.filter(r=>r.cost).map(r=>`<tr><td><a data-open="${r.id}" href="#${r.id}">${esc(r.company)}</a><small>${esc(r.market+' · '+r.robot)}</small></td><td>${esc(r.cost)}</td><td>${esc(r.pricing)}</td><td>${esc(r.limit||'Not disclosed')}</td></tr>`).join('')}</tbody></table></div>
${subseaExample({records,sources:study.sources,link})}
${usageExample({records,sources:study.sources,esc,link})}
${research.hireCosts}
${research.serviceRates}
${age}
<h3>One machine, two different premiums</h3><p>Selected HanseMerkur annual rates in Germany, including insurance tax. The last column refers to theft or total loss for private use. The commercial deductible for those losses is 10%.</p>
<div class="scroll"><table><thead><tr><th>Husqvarna model</th><th>Private</th><th>Commercial</th><th>Private deductible</th></tr></thead><tbody>${rates.map(([model,a,b,d])=>`<tr><td>${esc(model)}</td><td>€${a.toFixed(2)}</td><td>€${b.toFixed(2)}</td><td>${d}%</td></tr>`).join('')}</tbody></table></div>
${link(records.find(r=>r.id==='automower').source,'HanseMerkur tariff and conditions')}
${research.household.html}</section>
<section id="adoption"><span class="eyebrow">Sales and deployment evidence</span><h2>Popular robots and their protection</h2><p>Manufacturers publish different measures of scale. These examples do not form a worldwide sales ranking. A related policy for the same category does not demonstrate that a particular unit is insured.</p>
<div class="adopt">${models.map(([name,metric,basis,desc,id,url])=>`<div><h3>${esc(name)}</h3><div><b>${esc(metric)}</b><small>${esc(basis)}</small>${link(url,'Scale source')}</div><div>${esc(desc)} <a href="#${id}" data-open="${id}">Related record →</a> ${name.startsWith("Unitree")?'<a href="#history-g1">G1 history →</a>':name.startsWith("Lely")?'<a href="#history-lely">Astronaut history →</a>':name.startsWith("Intuitive")?'<a href="#history-davinci">da Vinci history →</a>':name.startsWith("Husqvarna")?'<a href="#case-husqvarna">US recall →</a>':''}</div></div>`).join('')}</div></section>
<section id="tests"><span class="eyebrow">Three tests for a policy</span><h2>What would the owner still pay?</h2>
<p>Choose a <a href="#risk">risk scenario</a> to review the operating conditions and policy wording side by side. Then <a href="#benchmark">compare two possible outcomes</a>.</p><div class="tests"><div><h3>A fall without impact</h3><p>Ask whether a balance failure during authorised use counts as accidental damage. Request the settlement for the robot separately from injuries to a visitor.</p><a href="#qingtianzu" data-open="qingtianzu">Rental claim →</a></div>
<div><h3>A missed booking</h3><p>A repair payment may leave the owner paying for a substitute robot and transport. Check the waiting period, daily cap and whether lost income is included.</p><a href="#lease" data-open="lease">Maintenance terms →</a></div>
<div><h3>A change of operator</h3><p>Check which party is insured while loading, crossing a border or handing controls to a client. Ask if autonomous operation changes the terms.</p><a href="#toneart" data-open="toneart">Event conditions →</a></div></div>
<h2>Who pays when a robot stops?</h2>
<p>A collision, a software incident and an injury can all stop work. The trigger determines which bills a policy may pay. These programmes have different customers and territories.</p>
<div class="adopt">
<div><h3>Japan · physical damage</h3><div><a href="#tokio-ai" data-open="tokio-ai">Tokio Marine &amp; Nichido →</a><small>AI mobile robots, including humanoids</small></div><div>After covered physical damage, the operator may need a temporary worker or a rented robot. The insurer lists both costs. Its summary excludes losses caused directly or indirectly by cyber incidents. Ask separately about lost revenue.</div></div>
<div><h3>South Korea · cyber and liability</h3><div><a href="#hyundai-deeptech" data-open="hyundai-deeptech">Hyundai Marine &amp; Fire →</a><small>Delivery and charging pilots</small></div><div>Hyundai Motor and Kia used pilot data to analyse risk. The reported insurance package includes cyber investigation and recovery expenses. Verify whether the cost of a substitute machine is covered. ${link('https://www.hyundaimotorgroup.com/ko/news/CONT0000000000194062','Pilot announcement')}</div></div>
<div><h3>South Korea · injury on site</h3><div><a href="#lotte-marosol" data-open="lotte-marosol">Lotte and Marosol →</a><small>Restaurants and cafés</small></div><div>The package brings medical expenses on the premises and food liability together. A customer’s injury and the owner’s repair invoice remain separate questions. ${link('https://www.yna.co.kr/view/AKR20220506053500002','2022 launch report')}</div></div>
</div>
<p><a href="#market-field">Compare the wider evidence on robot insurance →</a></p></section>
<section id="method"><h2>Method and independence</h2>
<p>Our global review looks for policies, incidents, changes to robot histories and risk evidence every day. The date at the top is the latest substantive update. Records retain their own review dates.</p>
<p>We count an event once even if multiple sources report it. Check the evidence label. A court award may remain unpaid. A single year’s proceeds may cover only part of a claim. A settlement agreement and a confirmed payment are recorded separately. Aggregate recalls remain separate from individual incidents. Events and model histories can refer to the same equipment. Do not add these counts to estimate unique machines, losses or accident rates.</p>
<p>Chronologies identify their scope. An event date can differ from a report or recall date. A reference to a related product is context only. A deployment history cannot establish an insurance contract, a defect rate or a safety certification.</p>
<p>Scenarios are hypothetical. Exposure describes how often an activity occurs. It does not measure accident probability. The review flags gaps in controls or wording. The choice of questions is editorial. Only you enter and retain your worksheet data. There is no automatic upload of your entries or assessment of insurability.</p><p>This is a selected international sample of public evidence, not an exhaustive register. One record describes one product, tier, case or offer. Several can involve the same insurer or robot. Named markets refer to the examples, not worldwide availability.</p>
<p>We distinguish policy wording, product descriptions, broker examples, operator statements, reported purchases, rental bundles and repair plans. Risk labels describe the subjects documented. Equipment means the robot is named as an asset, with perils still to check. Missing information is neither an exclusion nor a zero cost.</p>
<p>A cost record requires a published amount or estimate for insurance, a protection plan or an itemised charge to a renter. A tariff covering several models counts once. The six mower examples are part of one tariff. We keep base hire, insurance limits and deductibles separate. A publication date or review date does not guarantee current availability.</p>
<p>whyhumanoid is exploring a future insurance offering. It does not sell insurance on this page or rank offers. Sources are linked for research. No private correspondence is published. Verify the policy wording with an authorised professional.</p>
<a href="https://whyhumanoid.com/method/">Research methodology ↗</a></section>
</main><footer>${logo}<a href="#directory">Back to explorer ↑</a></footer>
<dialog id="comparison" aria-labelledby="compareTitle"><div class="line"><h2 id="compareTitle">Compare evidence</h2><button id="close">Close ×</button></div><p>Compare the same risks and time periods. Read limits separately from the price paid.</p><div class="scroll" id="matrix"></div><button id="unpick">Clear selection</button></dialog></body></html>\n`;
for(const [target,body] of [[out,html],[new URL('insurance/mower-claims.csv',root),research.household.csv],...exportsData.map(x=>[new URL('insurance/'+x.file,root),x.csv])]){
  if(process.argv.includes('--check'))assert.equal(readFileSync(target,'utf8'),body);
  else writeFileSync(target,body);
}
console.log(records.length,'records,',priceCount,'with costs');
