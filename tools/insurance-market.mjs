import {lossPanel} from './insurance-exposure.mjs';
import {fleetExample} from './insurance-fleet.mjs';
import {checkKorea,koreaPanels} from './insurance-korea.mjs';
import {checkIreland,irelandPanels} from './insurance-renewal.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import '../insurance/market.js';
import {airExample,ukPrices,validateComparisons} from './insurance-air.mjs';
import {autonomyExample} from './insurance-autonomy.mjs';
import {deliveryExample} from './insurance-delivery.mjs';

const {periodRows,periodShare,periodChange,mixCases,sensitivity,twoFactor,growth,number:n,compact,usd,pct,diff,pure,motor,inputs,estimate,years,series,driver,
  example,stress,channel,economics,assumptions,lossFields,salesFields,covers}=globalThis.whyhumanoidMarket;
const data=JSON.parse(readFileSync(new URL('./insurance-market.json',import.meta.url),'utf8'));

// Each type of evidence keeps its own geography, year and denominator.
export function checkMarket(d,asOf){
  assert(d.date<='9999-12-31' && /^\d{4}-\d\d-\d\d$/.test(d.date) && d.date<=asOf);
  assert.equal(d.baseYear,2025);
  assert(!/gmail|@|[a-f0-9]{16}\b(?![-/])|private\/|integrarobot|mail\.google|docs\.google|<script|customer.?id/i.test(JSON.stringify(d).replace(/https:\/\/[^"]+/g,'')));
  assert.equal(d.cases.length,3);
  assert.deepEqual(d.cases,['Slow','Working','Expansion']);
  assert.deepEqual(d.segments.map(g=>g.id),['industrial','humanoid','logistics','consumer','surgery']);
  const refs=new Set(d.sources.map(s=>s.id));
  assert.equal(refs.size,d.sources.length);
  d.sources.forEach(s=>{
    const u=new URL(s.url);
    assert(u.protocol==='https:' && !u.username && !u.password && !/localhost|127\.0\.|mail\.google|docs\.google/i.test(u.hostname));
    assert(/^[a-z0-9]+$/.test(s.id) && s.label && s.scope);
  });
  for(const g of d.segments){
    assert(refs.has(g.source) && g.base>0 && Number.isInteger(g.base));
    assert(['sales','stock','shipments'].includes(g.metric));
    assert.equal(g.metric==='stock',!g.life);
    assert.equal(g.metric==='shipments',!!g.units);
    assert(g.cover && g.reason && g.take.length===3 && g.usd.length===3);
  }
  d.cases.forEach((name,i)=>{
    const groups=inputs(d,i);
    groups.forEach(g=>{
      for(const [k,[,min,max]] of Object.entries(assumptions)){
        if(k==='life' && g.metric==='stock')continue;
        if((k==='early'||k==='late') && g.metric==='shipments')continue;
        if(k.startsWith('units') && g.metric!=='shipments')continue;
        assert(Number.isFinite(g[k]) && g[k]>=min && g[k]<=max,k+' '+name);
      }
      if(g.life)assert(Number.isInteger(g.life));
    });
    for(const a of series(groups))assert(a.premium>0 && a.paid>0 && Number.isFinite(a.premium));
  });
  const {usProgramme:u,korea:k,ningbo:n}=d.observations;
  assert.equal(d.version,7);
  checkKorea(d,refs);
  checkIreland(d,refs);
  const worked=d.motor.timeExample;
  assert(refs.has(worked.source)&&worked.source==='naictime');
  assert.equal(worked.effective,'2008-10-01');
  assert.deepEqual([worked.cars,worked.contractMonths,worked.writtenUsd,worked.refundUsd],[2,6,600,200]);
  assert.deepEqual(worked.monthsCovered,[3,1]);
  assert.deepEqual(worked.earnedUsd,worked.monthsCovered.map(m=>worked.writtenUsd*m/worked.contractMonths));
  assert.equal(worked.earnedUsd.reduce((x,v)=>x+v,0)+worked.refundUsd,worked.writtenUsd);
  validateComparisons(d,refs);
  const {reported:p,route:t}=k;
  assert([p.source,t.source].every(id=>refs.has(id))&&p.source!==t.source);
  assert(/^\d{4}-\d{2}$/.test(p.insuredMonth)&&p.insuredMonth<p.published&&p.published<=asOf);
  assert(p.fromYear<Number(p.published.slice(0,4)));
  assert(Number.isInteger(p.insuredUnits)&&p.insuredUnits>0&&Number.isInteger(p.reports)&&p.reports>0);
  for(const counts of [p.locations,p.outcomes]){
    assert(Object.values(counts).every(v=>Number.isInteger(v)&&v>=0));
    assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),p.reports);
  }
  assert(t.product&&t.model&&t.condition&&t.certificate&&t.issued<=t.published&&t.published<=asOf);
  assert(t.issued>p.published,'Recheck the separation of the two sources');
  assert.equal(p.insuredMonth,'2026-09','Refresh the month in the editorial comparison');
  assert(u.sources.length===2 && [...u.sources,k.source,n.source].every(id=>refs.has(id)));
  assert(Number.isInteger(u.companies)&&u.companies>0&&u.fromYear<=u.comparison[0]&&u.toYear===u.comparison[1]);
  assert([u.limitsUsdM,u.premiumPerRevenueIndex,u.medianPolicyRateIndex].every(v=>v.length===2&&v.every(x=>Number.isFinite(x)&&x>0)));
  assert(u.premiumPerRevenueIndex[0]===100&&u.medianPolicyRateIndex[0]===100);
  assert(u.priceIndex.filter(r=>r.value===100&&r.label.includes('AMR')).length===1);
  assert(u.priceIndex.every(r=>r.label&&Number.isFinite(r.value)&&r.value>0&&(!('upper' in r)||(Number.isFinite(r.upper)&&r.upper>r.value))));
  assert([u.companiesEverReportingPct,u.publicInjuryLossDollarsPct,u.cyberLossDollarsPct,n.maxRatePct,n.subsidyCeilingPct].every(x=>Number.isFinite(x)&&x>0&&x<=100));
  assert(n.start<=n.end&&n.subsidyCapCny>0&&k.effectiveText<=asOf);
  const {world,spain,usWritten,usPaid,esMix2024}=d.motor;
  assert.equal(world.at(-1).year,d.baseYear);
  for(const w of world)assert(refs.has(w.source)&&w.commercial>0&&w.personal>0);
  for(const x of spain){
    assert(Math.abs(x.loss+x.acquisition+x.admin-x.combined)<0.021);
    assert(Math.abs(x.netTechnical+x.netFinancial-x.netAccount)<0.021);
  }
  for(const k of ['events','payouts'])assert(Math.abs(esMix2024.reduce((a,v)=>a+v[k],0)-100)<0.03);
  for(const r of usWritten){
    const c=[r.liability,r.collision,r.comprehensive];
    for(const v of c)assert(Math.abs(v.premium/v.carYears-v.average)<0.01);
    assert(Math.abs(c.reduce((a,v)=>a+v.premium,0)/r.liability.carYears-r.expenditure)<0.01);
  }
  for(const r of usPaid)for(const k of Object.keys(covers))assert(pure(r[k])>0);
}

// Average each marginal contribution across every possible order. Each path
// telescopes from the slow to the expansion scenario without a residual.
export function explainMix(d,year) {
  const plans=d.cases.map((_,i)=>inputs(d,i));
  const result=(...ids)=>mixCases(plans,year,...ids).premium;
  const from=result(0,0,0,0),to=result(2,2,2,2);
  const delta=to-from, contributions=[0,0,0,0];
  let paths=0;
  function walk(ids,last,moves){
    if(!moves.length){
      assert.equal(last,to);
      paths++;
      return;
    }
    for(const i of moves){
      const next=[...ids];
      next[i]=2;
      const after=result(...next);
      const left=moves.filter(k=>k!==i);
      // A prefix with n unassigned drivers occurs in n! complete orders.
      contributions[i]+=(after-last)*[1,1,2,6][left.length];
      walk(next,after,left);
    }
  }
  walk([0,0,0,0],from,[0,1,2,3]);
  assert.equal(paths,24);
  const amounts=contributions.map(v=>v/paths);
  assert(delta>0&&amounts.every(v=>Number.isFinite(v)&&v>=0));
  assert(Math.abs(amounts.reduce((x,v)=>x+v,0)-delta)<1e-4);
  const grid=plans.map((_,i)=>plans.map((__,j)=>result(i,i,j,j)));
  return {year,grid,delta,amounts,shares:amounts.map(v=>v*100/delta)};
}

export function buildMarket({date,esc:E,link,label,records,exportsData,sources:publicSources}){
  const d=data;
  checkMarket(d,date);
  const a=d.motor, last=a.world.at(-1), prices=d.prices, obs=d.observations;
  const {industrial2025:factory,davinci:dv}=obs;
  const mix=a.esMix2024;
  const es=a.spain.at(-1);
  const us=a.usWritten.at(-1);
  const older=a.usWritten[0];
  const usStart=a.usPaid.find(x=>x.year===2019), usEnd=a.usPaid.at(-1);
  const T=motor(d);
  const scenarios=d.cases.map((_,i)=>series(inputs(d,i)));
  const work=inputs(d,1), p0=scenarios[1][0], p1=scenarios[1].at(-1);
  const bridge=growth(work);
  const impact=driver(work,2035), h=p1.rows[1], ix=p1.rows[0];
  const shareGoal=T/1000, missingUsd=shareGoal-impact.withoutHumanoids;
  const atGoal=missingUsd/h.price, growthShare=(h.premium-p0.rows[1].premium)/(p1.premium-p0.premium);
  assert(missingUsd>0 && atGoal<h.counted && h.price>0 && h.id==='humanoid','Review scale comparison');
  const crossover=scenarios[1].find(p=>p.rows[1].premium>p.rows[0].premium)?.year;
  assert(crossover===2033,'Revisit editorial crossover after changing the reference assumptions');
  const total=n=>n.liability.premium+n.collision.premium+n.comprehensive.premium;
  const refs=(...ids)=>`<div class="mr-refs">${ids.map(id=>{
    const s=d.sources.find(x=>x.id===id);
    assert(s,id);return link(s.url,s.label);
  }).join('')}</div>`;
  const record=(id,desc)=>{assert(records.some(r=>r.id===id));return `<a href="#${id}">${E(desc)} →</a>`};
  const cell=(id,content)=>`<span data-rx="${id}">${content}</span>`;
  const table=(title,head,rows,cls='')=>`<div class="mr-scroll ${cls}" role="region" aria-label="${E(title)}" tabindex="0"><table role="table"><caption>${E(title)}</caption><thead><tr>${head.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${r[0]}</th>${r.slice(1).map((x,i)=>`<td data-col="${head[i+1]}"><div>${x}</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const details=(title,body,more='')=>`<details class="mr-more" ${more}><summary>${title}<span aria-hidden="true"></span></summary><div>${body}</div></details>`;
  const kpi=(title,big,note)=>`<div><span class="mr-key">${title}</span><strong>${big}</strong><small>${note}</small></div>`;
  const chapter=(id,idx,name,sub)=>`<div class="mr-heading" id="${id}"><div class="eyebrow">${idx} &nbsp; / &nbsp; ${name}</div><h3>${sub}</h3></div>`;
  const more=`<a class="mr-up" href="#market-size">Back to market outlook ↑</a>`;
  const field=(group,k,def,val)=>`<label>${def[0]}<input id="mk-${group}-${k}" data-${group}="${k}" type="number" step="${def[3]}" min="${def[1]}" max="${def[2]}" value="${val}" autocomplete="off"></label>`;
  const fields=(group,defs,vals)=>Object.entries(defs).map(([k,def])=>field(group,k,def,vals[k])).join('');
  const picks=(id,title,items,sel)=>`<label>${title}<select id="mk-${id}" autocomplete="off">${items.map(([v,t])=>`<option value="${v}"${v===sel?' selected':''}>${E(t)}</option>`).join('')}</select></label>`;
  const lineBar=(x,y=0,id='')=>`<svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false" class="mr-bar"><rect width="100" height="8" class="mr-track"/><rect ${id?'data-width="'+id+'"':''} width="${x}" height="8" class="mr-fill"/>${y?`<rect x="${x}" width="${y}" height="8" class="mr-second"/>`:''}</svg>`;
  const point=(g)=>g.map(v=>v.premium);
  const trend=()=>{
    const cap=Math.ceil(scenarios[2].at(-1).premium/2e9)*2e9;
    const px=i=>44+64*i;
    const py=v=>199-v*176/cap;
    const lines=scenarios.map((g,i)=>`<g class="mr-path-${i}"><polyline points="${point(g).map((v,j)=>px(j)+','+py(v)).join(' ')}"/>${g.map((r,j)=>`<circle cx="${px(j)}" cy="${py(r.premium)}" r="3"/>`).join('')}<text x="379" y="${py(g.at(-1).premium)+4}">${usd(g.at(-1).premium)}</text></g>`).join('');
    return `<figure class="mr-trend"><figcaption>Annualised premiums by scenario <small>USD at 2025 prices · five segments</small></figcaption><div class="mr-legend">${d.cases.map((v,i)=>`<span class="mr-path-${i}">${v}</span>`).join('')}</div>
    <svg role="img" aria-label="Premium scenarios for 2030 to 2035. The table directly below lists each value." viewBox="0 0 450 230">
    ${[0,1,2,3,4].map(t=>`<path d="M44 ${py(t*cap/4)}h320"/><text x="35" y="${py(t*cap/4)+4}" text-anchor="end">${t*cap/4e9}b</text>`).join('')}
    ${years.map((y,i)=>`<text x="${px(i)}" y="222" text-anchor="middle">${y}</text>`).join('')}${lines}</svg></figure>`;
  };
  const presets=table('Annualised premium scenarios · constant 2025 USD',['Year',...d.cases],years.map((y,k)=>[y,...scenarios.map(t=>usd(t[k].premium))]),'mr-short');
  const carTime=a.timeExample;
  const period=periodRows(work,2035);
  const mid=period.find(r=>r.id==='even');
  const end=period.find(r=>r.id==='close');
  const calendarTable=table('Steady change · premium for time covered, 2025 USD',['Year',...d.cases],
    years.slice(1).map(y=>[y,...d.cases.map((_,i)=>usd(periodRows(inputs(d,i),y).find(r=>r.id==='even').total))]),'mr-short');
  const korea=koreaPanels({d,table,details,refs,link});
  const extra=irelandPanels({d,table,details,refs,cell});
  const timeGraphic=`<div id="market-timing" class="mr-halves mr-notes mr-focus">
    <div><span class="eyebrow">Time on cover</span>
      <h4>How much premium belongs to the year?</h4>
      <p>Suppose a robot starts a $650 annual policy on 1 October. With risk spread evenly over 12 equal months, $162.50 relates to that calendar year. The full $650 counts towards the annual pace in December.</p>
      <p>In the working case for 2035, humanoids account for <b>${pct(end.share)}</b> at year-end. If the insured fleet grows steadily through the year, humanoids account for <b>${pct(mid.share)}</b> of premiums for time covered. A fast-growing segment has more machines at the end than it covered on average.</p>
      ${details('Reproduce the calculation from the CSV',`<p>For one case and segment, take two consecutive values of <b>annualised_usd_2025</b> from the <a href="#market-data">scenario CSV</a>. Call the first opening and the second closing. Use opening + (closing − opening) × the fraction of the year left after the average change.</p>
      <p>If all net change occurs evenly in the first quarter, use 7/8. If it occurs evenly across the year, use 1/2. For the last quarter, use 1/8. Sum across segments, then divide the humanoid amount by the total to obtain its share.</p>
      <p>We assume a constant annual price per segment, equal quarters and uniform risk per covered month. This approximates premiums earned. Reliable figures need actual start and end dates, cancellations, rate changes and exposure. Premiums written and cash received can follow different schedules.</p>
      <p>In a US motor insurance example, two cars share a six-month policy issued for $${n(carTime.writtenUsd)}. Coverage starts in October. Cancellation at the end of January leaves $${n(carTime.earnedUsd[0])} earned in the first year and $${n(carTime.earnedUsd[1])} in the next. The insurer refunds $${n(carTime.refundUsd)}.</p>
      ${refs(carTime.source)}
      ${calendarTable}<p>These three columns use the published cases. The model starts at the end of 2030, so we have no closing figure for 2029.</p>`)}
      <div class="mr-refs"><a class="js" href="#market-model">Change the case or year ↑</a><a href="#motor">Compare with motor →</a></div>
    </div>
    <div class="mr-panel">
     <p id="mk-time-empty" hidden>For 2030 we only have the year-end figure. Choose a year from 2031 to 2035 to compare two consecutive year-ends.</p>
     <figure id="mk-time-results">
      <figcaption class="mr-line"><b>${cell('time-name','Working · 2035')}</b><span class="mr-key">2025 USD</span></figcaption>
      <div class="mr-legend"><span>Humanoids</span><span>Other segments</span></div>
      ${period.map(r=>`<div class="mr-result" id="mk-time-${r.id}">
       <div class="mr-line"><b>${r.label}</b><span>${cell('time-'+r.id+'-amount',usd(r.total))} &nbsp;<small>${cell('time-'+r.id+'-share',periodShare(r))}</small></span></div>
       ${lineBar(r.first,r.second)}</div>`).join('')}
      <p aria-live="polite">${cell('time-change',periodChange(period))}</p>
      <small>The first bar assumes a full year at the closing fleet size. The next three put the same net change in the first quarter, across the year or in the last quarter. All bars start at zero.</small>
     </figure>
    </div>
  </div>`;
  const lead=`<div class="mr-intro">
    <div><span class="eyebrow">Global market outlook &nbsp; / &nbsp; ${label(d.date)}</span><h2>How big could robot insurance get?</h2>
    <p class="mr-deck">In our working case, a full year of cover for the year-end fleet would cost <b>${usd(p0.premium)} in 2030</b> and <b>${usd(p1.premium)} in 2035</b> across five segments. With steady growth, premiums for the <a href="#market-timing">time covered in 2035</a> would total <b>${usd(mid.total)}</b>.</p>
    <p>These are scenarios for cover with a distinct price. We found no audited worldwide total for this category. The most important unknown is how many owners will pay separately when a broader policy already covers their equipment.</p>
    <div class="mr-links"><a class="primary" href="#market-model">Change the assumptions →</a><a href="#motor">Study motor insurance ↓</a><a href="#motor-autonomy">Compare robotaxi renewals ↓</a><a href="#market-data">Data &amp; sources ↓</a></div></div>
    <div>${trend()}${details('See all six years of estimates',presets)}</div>
  </div>
  <div class="mr-kpis">
    ${kpi('2025 · motor worldwide',usd(T),'Swiss Re estimates, personal and commercial')}
    ${kpi('2035 · robots vs motor',pct(100*p1.premium/T,3),'Working case compared with the fixed 2025 benchmark')}
    ${kpi('2035 · without humanoids',usd(impact.withoutHumanoids),'Same assumptions for the other four groups')}
  </div>
  <p class="mr-note">The slow and expansion cases reach ${usd(scenarios[0].at(-1).premium)} and ${usd(scenarios[2].at(-1).premium)} in 2035. They combine different adoption, price and equipment lives. They carry no probability weights and set no statistical bounds.</p>
  <nav class="mr-contents" aria-label="Market analysis"><a href="#market-model">01 Model</a><a href="#market-timing">Time on cover</a><a href="#market-renewal">Older robots</a><a href="#market-sensitivity">Sensitivity</a><a href="#market-mix">Fleet &amp; take-up</a><a href="#market-evidence">02 Evidence</a><a href="#korea-drones">Drone premiums</a><a href="#market-field">Robot policies</a><a href="#motor">03 Motor</a><a href="#motor-robots">Delivery fleets</a><a href="#motor-autonomy">Robotaxi renewals</a><a href="#motor-quotes">Quote ranges</a><a href="#motor-loss">04 Claims</a><a href="#motor-margin">05 Margins</a><a href="#motor-reserves">Reserves</a><a href="#korea-motor">Underwriting cycle</a><a href="#market-economics">06 Fleet economics</a><a href="#market-data">07 Data &amp; sources</a></nav>`;
  const sourceTable=table('Year-end stock or annual sales · 2025 inputs',['Segment','Starting point','Measure','Source'],
    d.segments.map(g=>[E(g.label),n(g.base),g.metric==='stock'?'Active / installed':g.metric==='sales'?'Reported sales ≈':'Estimated shipments ≈',link(d.sources.find(r=>r.id===g.source).url,({industrial:'IFR',humanoid:'Omdia',consumer:'IFR',logistics:'IFR',surgery:'Intuitive'})[g.id])]));
  const assumptionsTables=d.segments.map((g,i)=>details(E(g.long)+' · assumptions by case',`<p>${E(g.cover)}</p><p>${E(g.reason)}</p>
    ${table(g.metric==='shipments'?'Annual shipments at three checkpoints':'Annual growth of '+(g.metric==='stock'?'active stock':'sales')+' in two periods',
    ['Case',...(g.units?['2026','2030','2035']:['2026–30','2031–35']),...(g.life?['Life']:[]),'Paid 2030','Paid 2035','USD / year'],
    d.cases.map((k,j)=>[k,...(g.units?g.units[j].map(v=>n(v)):g.growth[j].map(v=>v+'%')),...(g.life?[g.life[j]+' yr']:[]),g.take[j][0]+'%',g.take[j][1]+'%','$'+n(g.usd[j])]))}
    <p>Each case keeps ${g.kept}% of active stock before applying the paid share. The rest is excluded for possible overlap.</p>`)).join('');
  const ledger=table('How the selected year builds up · figures rounded',
    ['Segment','Active','Counted','Paying share','Paid units','USD / unit','Annualised'],
    p1.rows.map((r,i)=>[d.segments[i].label,...[['active',n(r.active)],['counted',n(r.counted)],['take',pct(r.take)],['paid',n(r.paid)],['price','$'+n(r.price)],['premium',usd(r.premium)]].map(([k,x])=>cell(r.id+'-'+k,x))]));
  const swing=sensitivity(d).slice(0,5);
  const reach=1.07*Math.max(...swing.flatMap(r=>r.amounts.map(v=>Math.abs(v-p1.premium))));
  const fieldLabel={units30:'2030 shipments',units35:'2035 shipments',price:'premium',take35:'paid share',early:'early growth',late:'late growth',life:'years in use'};
  const showValue=(k,v)=>k==='price'?usd(v):k.startsWith('units')?compact(v):k==='life'?v:v+'%';
  const pivot=100*ix.premium/(h.counted*h.price);
  const sensitivityView=`<div class="mr-halves mr-notes mr-focus" id="market-sensitivity"><div>
    <h4>What could overturn the result?</h4>
    <p>Move just one assumption between its slow and expansion settings. The largest swing comes from 2035 humanoid shipments. With every other input at the working level, this changes total premiums from ${usd(swing[0].amounts[0])} to ${usd(swing[0].amounts[2])}.</p>
    <p>Humanoids beat industrial robots in 2035 only if their paid share exceeds <b>${pct(pivot)}</b> at the working fleet sizes and prices. The working assumption is ${h.take}%. A renewal survey could change this conclusion even if shipment projections hold.</p>
    <small>Fixed comparison against the published working case. The five largest changes are ranked by the span between endpoints. The endpoints reflect chosen inputs. The changes have no probability weights and cannot be added together.</small>
    <div class="mr-refs"><a href="#market-thresholds">Compare nine price and uptake combinations ↓</a></div>
    </div><figure class="mr-panel mr-swing"><figcaption>One assumption at a time <small>2035 annual premiums · centre line at ${usd(p1.premium)}</small></figcaption>
    ${swing.map(r=>{
      const g=d.segments.find(v=>v.id===r.id),a=50*(p1.premium-r.amounts[0])/reach,b=50*(r.amounts[2]-p1.premium)/reach;
      return `<div class="mr-shift"><div class="mr-line"><b>${E(g.label)} · ${fieldLabel[r.field]}</b><span>${showValue(r.field,r.values[0])} to ${showValue(r.field,r.values[2])}</span></div>
        <div><span>${usd(r.amounts[0])}</span><svg class="mr-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect width="100" height="8" class="mr-track"/><rect x="${50-a}" width="${a}" height="8" class="mr-second"/><rect x="50" width="${b}" height="8" class="mr-fill"/><line x1="50" y1="0" x2="50" y2="8"/></svg><span>${usd(r.amounts[2])}</span></div></div>`;
    }).join('')}
    <small>Left and right labels are resulting market sizes. The bars show their distance from the same reference.</small></figure></div>`;
  const grid=twoFactor(d);
  const hm=d.segments.find(r=>r.id==='humanoid');
  const matrix=table('2035 · total annualised premiums, USD millions',['Paid share',...hm.usd.map(v=>'$'+n(v))],hm.take.map((pair,i)=>
    [pair[1]+'%',...grid.slice(i*3,i*3+3).map((cell,j)=>i===1&&j===1?'<strong>'+n(cell.allSegmentsUsd/1e6)+'</strong>':n(cell.allSegmentsUsd/1e6))]),'mr-short mr-matrix');
  const joint=`<div class="mr-halves mr-notes mr-focus" id="market-thresholds">
   <div><h4>What if adoption and price both fall?</h4>
    <p>Keep the working fleet, including ${compact(h.counted)} humanoids after allowing for overlap. If just ${grid[0].paidPct}% of those humanoids pay ${usd(grid[0].usdPerUnit)} a year, the total for all five segments falls to <b>${usd(grid[0].allSegmentsUsd)}</b>. At the same shipment volume, the result can still fall short of $1bn.</p>
    <p>At ${usd(h.price)} a year, each percentage point of humanoid take-up changes the total by ${usd(h.counted*h.price/100)}. The next fact to seek is the number of machines paying a distinct renewal premium out of all those still in service.</p>
   </div><div class="mr-panel"><h4>Two assumptions at a time</h4>
    ${matrix}<small>Rows show the share of counted humanoids with paid cover. Columns give the price per covered humanoid per year. The centre is the published working case. Other segments stay fixed. Your edits above do not change this table.</small></div></div>`;
  const earlyMix=explainMix(d,2030),lateMix=explainMix(d,2035);
  const combinedShare=x=>pct(x.shares[2]+x.shares[3]);
  const mixTable=x=>table(x.year+' · annualised premiums, USD millions',['Fleet',...d.cases],
    x.grid.map((row,i)=>[d.cases[i],...row.map((v,j)=>i===1&&j===1?'<strong>'+n(v/1e6)+'</strong>':n(v/1e6))]),'mr-short mr-matrix');
  const largeFleet=lateMix.grid[2][0],smallFleet=lateMix.grid[0][1];
  assert(smallFleet>largeFleet,'Revisit the order of the two fleet examples');
  const mixed=`<div class="mr-halves mr-notes mr-focus" id="market-mix">
   <div><h4>Can a smaller fleet generate more premium?</h4>
    <p>In 2035 the largest fleet generates <b>${usd(largeFleet)}</b> across all five segments if take-up and prices stay at their lowest settings. The smallest fleet generates <b>${usd(smallFleet)}</b> with take-up and prices at the middle settings.</p>
    <p>If a policy covers an extra robot at no extra charge, the insured fleet grows while the premium stays flat. Ask at renewal how many machines carried a separate charge and what each cost.</p>
    <figure class="mr-mix-gap"><figcaption>What separates Slow and Expansion? <small>Share of the ${usd(lateMix.delta)} difference in 2035</small></figcaption>
     ${['Installed base and sales growth','Years in service','Share paying separately','Annual price per paying robot'].map((name,i)=>`<div class="mr-result"><div class="mr-line"><b>${name}</b><span>${pct(lateMix.shares[i])}</span></div>${lineBar(lateMix.shares[i])}</div>`).join('')}
     <small>Paid share and price together explain ${combinedShare(lateMix)} of the gap in 2035 and ${combinedShare(earlyMix)} in 2030. The shares depend on the assumptions we chose.</small></figure>
   </div>
   <div class="mr-panel"><h4>Fleet size, take-up and price</h4>
    <p>Read down for fleet growth and service life. Read across for paid share and price. All five segments change together.</p>
    ${mixTable(lateMix)}
    <small>The diagonal reproduces the three published cases. Figures use fixed assumptions in 2025 dollars. Moving the controls above leaves this comparison unchanged.</small>
    ${details('See 2030 and check the calculation',`${mixTable(earlyMix)}
     <p>We start with Slow. We change one of four assumptions at a time until we reach Expansion. Each step adds the change in total premium. We average each contribution over all 24 possible orders, then divide by the gap between the two totals.</p>
     <p>Fleet growth includes shipment paths and net growth of installed machines. Service life applies only to segments based on sales or shipments. We hold overlap adjustments fixed. The percentages split a scenario difference. They carry no probability weights.</p>`)}
    <div class="mr-refs"><a href="#market-data">Download all 81 combinations per year ↓</a></div>
   </div></div>`;
  const model=`${chapter('market-model','01','Market model','From machines in use to premiums')}
    <p class="mr-deck">Count active machines once. Estimate the share with a separately priced policy or add-on. Multiply by the annual amount paid per covered unit.</p>
    <p>For a fleet with one policy, allocate its premium across the covered machines only once. A robot covered under general liability with no identifiable extra premium contributes zero here. A renter’s booking fee, a warranty and the insured limit also contribute zero.</p>
    <div class="mr-workbench">
      <div class="mr-panel mr-edit js">
        <div class="mr-line"><h4>Build your own case</h4><button type="button" class="reset" id="mk-reset">Reset all</button></div>
        <div class="mr-fields">
        ${picks('preset','Starting case',d.cases.map((t,i)=>[i,t]),1)}
        ${picks('year','Year',years.map(y=>[y,y]),2035)}
        </div>
        ${picks('segment','Edit one segment',d.segments.map((g,i)=>[i,g.long]),1)}
        <div class="mr-fast" aria-live="polite"><div>${cell('fast-year','2035')} total <b>${cell('fast-total',usd(p1.premium))}</b></div><div>Selected segment <b>${cell('fast-segment',usd(h.premium))}</b></div></div>
        <p id="mk-detail">${E(d.segments[1].cover)}</p>
        <div class="mr-fields">${Object.entries(assumptions).map(([k,def])=>field('param',k,def,work[1][k]??work[0][k])).join('')}</div>
        <small id="mk-unit-note">Enter shipments in units. Life determines the number of sales years still in use.</small>
        <p class="mr-status" id="mk-status" role="status"></p><small>Switching segments keeps edits. Changing the starting case replaces edits across all segments. Nothing is stored or sent.</small>
      </div>
      <div class="mr-breakdown">
        <div class="mr-line"><span class="eyebrow">${cell('case','Working')} · ${cell('year','2035')}</span><span class="mr-key">Annualised · 2025 USD</span></div>
        <div class="mr-grand" aria-live="polite">${cell('total',usd(p1.premium))}</div>
        <p>${cell('paying',n(p1.paid))} paid machines · ${cell('relative',pct(100*p1.premium/T,3))} of 2025 motor premiums</p>
        <figure><figcaption class="mr-key">Contribution by segment</figcaption>${p1.rows.map((r,i)=>`<div class="mr-result"><div class="mr-line"><b>${E(d.segments[i].label)}</b><span>${cell(r.id+'-amount',usd(r.premium))} <small>${cell(r.id+'-share',pct(r.premium*100/p1.premium))}</small></span></div>${lineBar(r.premium*100/p1.premium,0,r.id)}</div>`).join('')}</figure>
        <div class="mr-pair">
          ${kpi('Without humanoids',cell('without',usd(impact.withoutHumanoids)),'Remove this family entirely.')}
          ${kpi('Paid share +5 points',cell('lift','+'+usd(impact.plusFive)),'In every segment, capped at 100%.')}
          ${kpi('No overlap adjustment',cell('raw',usd(impact.noOverlap)),'Count every unit. May double count.')}
          ${kpi('Price falls 7% a year',cell('erosion',usd(impact.priceDrop)),'From 2030, with paid volumes unchanged.')}
        </div>
        <div class="mr-links js"><button id="mk-csv">Download scenarios · CSV</button><button id="mk-json">Inputs &amp; calculations · JSON</button></div>
        <p id="mk-cross" class="mr-note">Humanoid premiums first exceed industrial premiums in 2033 within this window.</p>
      </div>
    </div>
    ${timeGraphic}
    ${extra.ages}
    <h4 class="mr-sub">How much growth comes from more robots?</h4>
    <p>Keep the 2030 paid share and price for each segment. Move to the 2035 fleet, then apply the 2035 paid share. This assigns the interaction between volume and take-up to the second step. Change the segment inputs above to update this five-year comparison.</p>
    <div class="mr-bridge">
      ${kpi('2030 starting point',cell('bridge-start',usd(bridge.start)),'Annualised premiums')}
      ${kpi('1 · Fleet and mix',cell('bridge-stock','+'+usd(bridge.stock)),'Only active volumes change')}
      ${kpi('2 · Paid share',cell('bridge-take','+'+usd(bridge.adoption)),'Apply later uptake to that fleet')}
      ${kpi('2035 result',cell('bridge-end',usd(bridge.end)),cell('bridge-rate',pct(bridge.cagr))+' · annualised growth')}
    </div>
    ${ledger}
    <small>“Active” estimates the stock in use at year-end. “Counted” removes an assumed overlap. A machine can be insured in other ways and still be outside this measure. Calculations retain fractional weights until display.</small>
    ${details('Check the formulas, timing and exclusions',`<p><b>Stock.</b> Grow the 2025 installed base at the first annual rate for five years, then at the second rate. These net rates include retirements. The service life control applies only to sales and shipments.</p>
    <p><b>Flows.</b> Grow annual sales at the two rates. For humanoids, enter 2026, 2030 and 2035 shipments directly. Between checkpoints, interpolate geometrically as start × (end ÷ start) raised to the fraction of time elapsed. The 2025 estimate is a historical reference. Sum the last N yearly cohorts ending in the selected year, keeping each for N full years. No earlier units survive in this simplification. No rental fleet is added on top of sales.</p>
    <p><b>Premium.</b> For each group, multiply active stock by the retained fraction, the paid fraction and the annual unit price. Interpolate the paid fraction linearly from 2030 to 2035. Hold unit prices constant in real terms unless testing the separate price decline. This is a year-end annualised run rate. Actual written and earned premiums depend on inception dates, renewals, cancellations and policy terms.</p>
    <p><b>Boundary.</b> One incremental package per machine. We exclude general plant, home, motor, product liability, standalone cyber and malpractice policies, broker revenue and reinsurance. No worldwide figure is assigned to standalone drones, agricultural fleets, hospitality, inspection, many medical systems or other unmodelled groups. The result is neither a lower bound nor a measure of every policy exposed to robots.</p>
    <p><b>Why the scenarios differ.</b> Slow assumes short lives, self-insurance and broader policies. Working assumes separate cover is more common on commercial fleets than in homes. Expansion combines wider uptake with longer use and more expensive packages. These inputs can move in opposite directions. A cheap, widely distributed product could generate fewer dollars than the expansion case.</p>`)}
    ${assumptionsTables}
    ${sensitivityView}${joint}${mixed}
    <div class="mr-call">
    <h4>How many buyers would put robots at 0.1% of motor?</h4>
    <p>Hold the 2025 motor benchmark fixed. A tenth of one per cent comes to ${usd(shareGoal)} in annual premiums. In the 2035 working case the four other segments contribute ${usd(impact.withoutHumanoids)}. That leaves ${usd(missingUsd)} for humanoids.</p>
    <p>At the assumed $${n(h.price)} a year, reaching that target would take at least <b>${n(Math.ceil(atGoal))} paying humanoids</b>, or about ${pct(100*atGoal/h.counted,2)} of the ${compact(h.counted)} humanoids counted after removing possible overlap. The working case assumes ${pct(h.take)}. Humanoids account for ${pct(100*growthShare)} of its premium growth from 2030 to 2035.</p>
    <p>These fixed comparisons use the original working case. <a href="#market-model">Test a different price and paid share above</a>.</p>
    <h4 class="mr-sub">What would it take to reach 1% of motor?</h4>
    <p>One per cent of the 2025 motor benchmark is ${usd(T/100)} a year. At $650 per machine it takes ${compact(T/100/650)} paying machines. Even at 100% uptake across the working 2035 counted stock, keeping its segment prices, the model yields ${usd(impact.fullTake)}. Reaching the threshold would require more deployments, higher premiums or additional lines of cover.</p>
    <p>In the working case, humanoid premiums overtake industrial premiums in ${crossover}. That timing depends on the sales path and uptake. It is a useful milestone to test against actual renewals.</p></div>${more}`;
  const evidence=`${chapter('market-evidence','02','Evidence','Where the estimates come from')}
    <div class="mr-halves"><div>
    ${sourceTable}
    <p>IFR counted ${n(factory.installations)} new industrial installations in 2025. The operational stock was ${n(d.segments[0].base)}. Using just annual installations would miss millions of machines that might renew cover.</p>
    <p>Service figures draw on ${obs.service2025.suppliers} suppliers from a population of ${n(obs.service2025.universe)} identified by IFR. They are useful starting points, with incomplete coverage. We do not scale sales by the inverse sampling fraction.</p>
    </div><div>
    <h4>One mobile robot can appear twice</h4>
    <p>IFR may count a mobile platform under service robots and its arm under industrial robots. Some other machines enter both series. We keep the industrial category intact and discount possible duplication elsewhere. The sources do not resolve this overlap at the machine level.</p>
    <h4>What counts as a humanoid?</h4>
    <p>IFR reports roughly 7,000 full-size machines above 140 cm for professional and commercial use in 2025. Omdia estimates 15,000 shipments under a wider market definition. Adding them would double count. Neither measures paid policies.</p>
    <p>Omdia projects more than 700,000 shipments in 2030 and over 1.12m in 2031. A separate 2024 Goldman Sachs scenario put 2035 shipments at 1.4m. These forecasts use different dates and assumptions. Our editable paths are our own.</p></div></div>
    ${refs('ifr','ifrservice','ifr26summary','iftest','omdia','omdiaearly','gs','isrg10')}
    <h4 class="mr-sub">Five price assumptions and their limits</h4>
    <p>Public examples constrain the order of magnitude. An international tariff remains unverified. The working values below are hypotheses to replace when comparable paid-policy data become available.</p>
    ${table('Annual price checks · working assumptions in 2025 USD',['Segment','Assumed','What is public','What stays uncertain'],[
      ['Industrial','$200',`IFR’s $${factory.hardwareUsdBn}bn of market value divided by new installations implies about $${n(factory.hardwareUsdBn*1e9/factory.installations)} per new unit. The assumption is ${pct(100*ix.price*factory.installations/(factory.hardwareUsdBn*1e9),2)} of this proxy.`,'A sales mix cannot value the installed stock. The separate premium for a robot inside a plant is unknown.'],
      ['Humanoids','$650',`${record('wuhan','Wuhan purchase')} Two research machines. Nearly CNY 5,000 (about $${n(prices.wuhanCnyApprox/prices.yuanPerUsd)}) each for one year of damage cover up to CNY 500,000.`,'A reported purchase on two machines. It cannot establish the rate for event rental, liability or a different model.'],
      ['Logistics','$225',`${record('juzhibao','Service robot example')} CNY 1,600 (about $${n(prices.serviceExampleCny/prices.yuanPerUsd)}) per machine for a CNY 1m liability example.`,'Illustration for ten low-speed units. No paid premium established. A warehouse and a public delivery route differ.'],
      ['Consumer','$15',`${record('automower','German mower cover')} From €19.90 (about $${n(prices.mowerEurFrom*prices.usdPerEuro)}) per year for a specific model.`,'The assumption is below this outdoor example. Indoor device values may be lower. Their paid share is unknown.'],
      ['Surgery','$4,800',`Intuitive reports an average sales price near $1.60m for qualifying 2025 sales. The assumption is 0.30% of that reference. Annual service contracts of $95k–225k are excluded.`,'Equipment only. The selling price excludes operating leases and other items. Annual servicing is a separate expense.']
    ],'mr-prose')}
    <p class="mr-note"><b>What if nobody buys separate cover for home robots?</b> With all consumer protection bundled into other policies, the 2035 working total falls by ${usd(p1.rows[3].premium)} to ${usd(p1.premium-p1.rows[3].premium)}, with all other segments unchanged. <a href="#mower-cover">Compare two Swedish home policies and a repair bill →</a> <a href="#mower-limits">Test the cost of claims in Estonia →</a></p>
    <p class="mr-note"><b>Is an annual price the right basis?</b> <a href="#usage-pricing">Compare a flat price with charges per day</a>, then <a href="#rental-terms">check how a hired mower differs from an owned one</a>. A unit active for only part of the year can still need protection every day.</p>
    <p class="mr-note"><b>What changes at renewal?</b> The same number of machines can generate less premium as a fleet ages. In one <a href="#age-pricing">Japanese mower schedule</a>, a mix of four age bands costs less than insuring an equal number of new units. The example separates price, insured value and the amount payable after a loss.</p>
    <p class="mr-note">Why use fractions of equipment value? Tokio Marine &amp; Nichido illustrates annual machinery cover at about ${pct(100*prices.building.premiumYen/prices.building.sumYen,2)} of insured value for bundled building equipment and ${pct(100*prices.boiler.premiumYen/prices.boiler.sumYen,2)} for a boiler with accessories in Japan. The Wuhan premium is near 1% of its limit. The comparison gives scale only. The assets, cover and deductibles differ, and a liability limit is not a machine value.</p>
    <small>Indicative translations use the Federal Reserve’s 2025 averages of CNY ${prices.yuanPerUsd} per dollar and $${prices.usdPerEuro} per euro. Local observations retain their original terms. We make no claim that taxes or benefits match.</small>
    ${refs('wuhan2','juzhibao','automower','fed','tk','isrg10')}
    <div class="mr-halves mr-notes">
      <div><h4>Why drones stay separate</h4><p>China recorded ${n(obs.drones.chinaRegistered)} registered drones and about ${compact(obs.drones.chinaFlightHours)} flight hours in 2025. The FAA base tracks ${n(obs.drones.usPart107)} active US nonrecreational small aircraft, reaching ${n(obs.drones.usPart107Base2030)} in its 2030 forecast. They have different definitions.</p>
      <p>On the US base alone, every 10 percentage points of separately insured units at a hypothetical $250 a year would represent ${usd(obs.drones.usPart107*.1*250)} at 2025 volume. ${record('skywatch','Drone pricing')} A provider’s $750 annual starting example would triple the arithmetic. Neither is an average. These amounts are outside the five-segment result.</p>${refs('faa','caac25','skywatch')}</div>
      <div><h4>A second estimate with a different scope</h4><p>Meticulous Research estimates $0.3–0.6bn in 2026 gross written premiums and projects $4.14–8.27bn for 2036. Compounding its starting range at 30% for ten years reproduces the endpoints after rounding.</p>
      <p>That perimeter includes manufacturers’ product liability and robot-specific cyber policies, and focuses on humanoid and industrial machines. Our figures include consumer devices and a surgical proxy. The dates and measures differ. The external estimate is a comparison. It cannot validate the number of paying machines.</p>${refs('other')}</div>
    </div>
    ${airExample({sources:publicSources,drones:obs.drones,records,table,details,lineBar,link,n,pct,refs})}
    ${korea.markets}
    <h4 class="mr-sub">What would change the working case?</h4>
    <p>Track three numbers together for each market and use. How many machines are still operating, how many pay a separate premium and what did comparable customers actually pay after renewal? Then test incurred claims against robot-hours, repair bills and time out of service. A higher shipment total alone cannot establish growth in premiums.</p>${more}`;
  const u=obs.usProgramme, nb=obs.ningbo;
  const [capThen,capNow]=u.limitsUsdM;
  const [first,lastYear]=u.comparison;
  const ceiling=Math.max(...u.priceIndex.map(x=>x.upper??x.value));
  const indices=u.priceIndex.map(row=>{
   const tail=(row.upper??row.value)-row.value;
   return `<div class="mr-index-row"><span>${E(row.label)}</span><b>${row.value}${row.upper?' to '+row.upper:''}</b>${lineBar(100*row.value/ceiling,100*tail/ceiling)}</div>`;
  }).join('');
  const {reported:kr,route:cr}=obs.korea;
  const fieldEvidence=`<div id="market-field" class="mr-focus mr-field">
    <div class="eyebrow">Evidence from robotics</div><h3>Insurance limits rose as rates fell</h3>
    <div class="mr-halves"><div>
     <p>Koop’s US programme drew on records for ${n(u.companies)} robotics companies over policy years ${u.fromYear} to ${u.toYear}. Its sample includes applications, quotes, policies and claims. A company can enter the sample without buying a policy.</p>
     <p>From ${first} to ${lastYear}, aggregate liability limits rose from <b>$${capThen}m to $${capNow}m</b>. These figures measure cover available for losses. They tell us little about the premiums the insurer collected.</p>
     <p>Liability premium per dollar of revenue fell <b>${100-u.premiumPerRevenueIndex[1]}%</b>. The median policy rate fell ${100-u.medianPolicyRateIndex[1]}%. Neither tells us how the price per machine changed.</p>
     <p>For example, if revenue triples while premium and fleet size stay flat, premium per dollar of revenue falls by two thirds. Each robot still costs the same to insure. We keep the reported rate change outside the model.</p>
    </div><figure class="mr-panel mr-index"><figcaption>Relative price by application<small>Koop’s US sample · autonomous mobile robot = 100</small></figcaption>
     ${indices}<small>Index points. The last bar shows the reported range, from ${u.priceIndex.at(-1).value} to ${ceiling}. The values describe one programme. They cannot price a specific robot.</small>
    </figure></div>
    ${details('How to read the loss figures',`<p>Koop attributes ${u.cyberLossDollarsPct}% of loss dollars to cyber incidents and ${u.publicInjuryLossDollarsPct}% to cases involving injury to the public. The percentages describe amounts across this programme. A separate ${u.companiesEverReportingPct}% of companies had ever reported an incident. Without robot-years at risk, this gives no annual claim frequency per robot.</p><p>The public summaries do not provide the underlying files or enough detail to control for policy limits, applicant selection, revenue growth and changes in the mix of businesses. Both links describe the same study. ${record('koop','Programme record')}</p>`)}
    ${refs(...u.sources)}
    <div class="mr-halves mr-notes"><div>
     <h4>When the operator must buy cover</h4>
     <p>South Korea requires operators of safety-certified outdoor mobile robots to obtain liability insurance or mutual cover before operating them. The requirement concerns that defined group. It cannot establish how many warehouse robots or humanoids elsewhere buy a policy.</p>
     <p>Money Today reported <b>${kr.insuredUnits} insured robots</b> in September 2026. A separate count from the Korea Institute for Robot Industry Advancement covered ${kr.reports} incidents or malfunctions since ${kr.fromYear}. Dividing one by the other would mix a snapshot with several years of events. We lack insured robot-years and payments for the same fleet.</p>
     ${details('What to record at a pedestrian crossing',`<p>Of the ${kr.reports} reports, ${kr.locations.crosswalk} involved pedestrian crossings, ${kr.locations.sidewalk} involved sidewalks and ${kr.locations.sideStreetOrParking} involved side streets or parking areas. The same set included ${kr.outcomes.property} reports of property damage and ${kr.outcomes.injury} of injury. We cannot infer the risk per crossing without counting successful trips too.</p>
       <p>In a later certificate, KIRIA specifies remote approval before autonomous travel over an unsignalled crossing for ${E(cr.product)} (${E(cr.model)}). The certificate is a separate example of a control. It does not link that model to any of the reported events.</p>
       <p>For a comparable fleet, log crossings by type, approvals, interventions and losses. Match claim dates and payments to the same insured machines and period.</p>`)}
     <p>${record('korea-outdoor-liability','Historical group rate')} Confirm today’s premium and physical damage cover before estimating revenue.</p>${refs(obs.korea.source,kr.source,cr.source)}
    </div><div><h4>When someone else pays part of the premium</h4>
     <p>In China, Ningbo’s measures for 2025–27 explore insurance for humanoid deployments. They set a premium-rate ceiling of ${nb.maxRatePct}% for support and envisage subsidies of up to ${nb.subsidyCeilingPct}% of premium, capped at CNY ${n(nb.subsidyCapCny/1e6)} million.</p>
     <p>These are ceilings. For a hypothetical CNY 10,000 premium qualifying for the full percentage, a buyer would pay CNY ${n(10000*(1-nb.subsidyCeilingPct/100))} after support. The insurer would still receive CNY 10,000. We have no evidence here of a grant to an individual buyer.</p><p>${record('cpic-humanoid','Local product announcement')}</p>${refs(nb.source)}
    </div></div>
  </div>`;
  const worldBars=a.world.map(v=>`<div class="mr-series"><span>${v.year}</span>${lineBar(v.personal/10,v.commercial/10)}<b>$${n(v.personal+v.commercial)}bn</b></div>`).join('');
  const motorChapter=`${chapter('motor','03','Motor insurance','What a $995bn market can teach us')}
    <div class="mr-halves"><div><p class="mr-deck">Start with the vehicles on cover, then ask what else each buyer pays for. Liability is widespread. Fewer vehicles carry separate collision cover in the US data below.</p>
    <p>Swiss Re puts 2025 motor premiums at ${usd(T)}, including $${last.personal}bn of personal lines and $${last.commercial}bn of commercial lines. Motor alone accounts for ${pct(100*T/(a.nonLife2025Bn*1e9))} of its $4.772tn worldwide non-life total, which includes health.</p>
    <p>The sum of the two motor lines rose ${pct(diff(950,995))} in reported dollars from the previous edition. Swiss Re reports ${pct(a.realGrowth2025)} real growth in 2025 and forecasts ${a.realOutlook[0]}% and ${a.realOutlook[1]}% in 2026 and 2027. Currency, inflation and revisions make the measures different.</p></div>
    <figure class="mr-panel"><figcaption>Worldwide motor premiums <small>Nominal USD billion · reports published the following year</small></figcaption>
    <div class="mr-legend"><span>Personal</span><span>Commercial</span></div>${worldBars}
    <small>Common scale from $0 to $1tn. Values rounded by the source.</small>
    ${details('Check the split by year',table('Reported by line · USD billion',['Year','Personal','Commercial','Total'],a.world.map(v=>[v.year,v.personal,v.commercial,v.personal+v.commercial]),'mr-short'))}</figure></div>
    ${refs('sigma26','sigma25','sigma24','sigma23','methodsw')}
    <div class="mr-call"><h4>What transfers to robots?</h4>
    <p>Spain generally requires owners of qualifying motor vehicles normally based there to maintain liability insurance, subject to statutory definitions and exceptions. We do not assume that rule applies to a robot. A venue, lessor or factory may instead require proof of cover before access. Check each jurisdiction, intended use and contract.</p>
    <p>A vehicle identification number links use and claims to a vehicle. For robots, record the serial number alongside the controller, attachments, software release, operator and environment. Count both insured time and actual hours worked. A machine stored for ten months has a different exposure from one moving near visitors every day.</p>
    <p>Separate the owner’s use from paid hire, just as motor separates personal and commercial business. In a Japanese underwater drone tariff, liability on Plan B rises from JPY 8,400 to JPY 12,000 a year for paid hire at the same JPY 100m limit. This illustrates a rating factor outside the five modelled segments. <a href="#subsea-pricing">Change the limit and compare both premiums →</a></p>
    ${refs('motores')}<div class="mr-links"><a href="#history-g1">Inspect the G1 history →</a><a href="#risk-fall">Test a rental fall →</a></div></div>
    ${deliveryExample({sources:publicSources,records,table,details,lineBar,link,n,pct})}
    ${autonomyExample({sources:publicSources,table,details,lineBar,link})}
    ${extra.quotes}
    <div class="mr-halves"><div>
    <h4>US premium growth came mostly from spending per car-year</h4>
    <p>From 2020 to 2024, US private passenger liability car-years grew ${pct(diff(older.liability.carYears,us.liability.carYears))}. Average expenditure rose ${pct(diff(older.expenditure,us.expenditure))}. Multiplying those factors explains the ${pct(diff(total(older),total(us)))} rise in written premium across liability, collision and comprehensive cover.</p>
    <p>One written car-year means one car insured for a year, or two for six months each. In 2024 the NAIC recorded ${compact(us.liability.carYears)} liability car-years. Collision exposures amounted to ${pct(100*us.collision.carYears/us.liability.carYears)} of that base, comprehensive to ${pct(100*us.comprehensive.carYears/us.liability.carYears)}. These ratios compare exposures across coverages. Individual owners cannot be matched.</p>
    <p>Dividing the three premiums by liability car-years yields $${n(us.expenditure,2)} spent on average. Adding the three individual average premiums instead gives $${n(us.combined,2)}. The difference matters when only some robots buy damage cover.</p></div>
    <div>${table('US private passenger · NAIC written basis',['Year','Liability years','Spend / year','All three averages','Premiums'],a.usWritten.map(r=>[r.year,compact(r.liability.carYears),'$'+n(r.expenditure,2),'$'+n(r.combined,2),usd(total(r))]))}
    ${details('View the individual coverages',table('2024 US written exposures and premiums',['Coverage','Car-years','Written','Average'],['liability','collision','comprehensive'].map((k,i)=>[[ 'Liability','Collision','Comprehensive'][i],n(us[k].carYears),usd(us[k].premium),'$'+n(us[k].average,2)])))}
    ${refs('naicpdf')}</div></div>
    ${details('Competition and sales channels · the US filing data',`<p>The top five groups hold ${a.naic2025[0].top5}% of private passenger writings but ${a.naic2025[1].top5}% of commercial auto in the NAIC filing snapshot. Fleet business leaves room for many providers. Market share alone tells us little about service or margin.</p>
    ${table('2025 NAIC countrywide filings · direct business',['Book','Written','Earned','Loss ratio','With defence','Top five'],a.naic2025.map(v=>[v.line,usd(v.written),usd(v.earned),pct(v.loss,2),pct(v.withDefence,2),pct(v.top5,2)]))}
    <p>Written premiums reflect policies issued. Earned premiums reflect the risk period that has elapsed. The loss ratio divides incurred losses by earned premiums. Adding defence and cost containment expenses still omits other expenses. The filing perimeter includes US territories, Canada and other foreign business. It differs from the private passenger supplement above.</p>
    <p>Progressive wrote 42% of personal auto premiums through agencies and 58% directly in 2025. Its broader personal vehicle book, including special lines, reported these ratios against net premiums earned.</p>
    ${table('Progressive · personal vehicles, 2025',['Channel','Loss &amp; adjustment','Expenses','Combined'],a.progressive2025.map(r=>[r.channel,pct(r.vehicleLoss),pct(r.expenses),pct(r.combined)]))}
    <p>Both ratios include the Florida policyholder credit. Selection, acquisition costs and mix differ. Direct distribution need not be cheaper. A robot programme should measure acquisition and servicing costs separately for manufacturers, rentals and direct buyers.</p>${refs('naic','prog25')}`)}
    ${more}`;
  const claimsTable=table('US paid loss cost per earned car-year · nominal dollars',['Year',...Object.values(covers)],a.usPaid.map(v=>[v.year,...Object.keys(covers).map(k=>'$'+n(pure(v[k]),2))]));
  const claimChart=`<figure class="mr-panel mr-us"><figcaption>US private passenger claims <small>Paid loss cost per earned car-year · nominal USD</small></figcaption>
    <div class="js">${picks('cover','Coverage',Object.entries(covers),'collision')}</div>
    <div class="mr-line"><strong>${cell('cover','Collision')}</strong><span>2019 to 2024 · ${cell('move','+'+pct(diff(pure(usStart.collision),pure(usEnd.collision))))}</span></div>
    ${a.usPaid.map((v,i)=>`<div class="mr-series"><span>${v.year}</span>${lineBar(pure(v.collision)/2.5,0,'loss-'+i)}<b>${cell('loss-'+i,'$'+n(pure(v.collision),2))}</b></div>`).join('')}
    <small>Scale from $0 to $250 for all four series. Rounded input values.</small>
    <p id="mk-claim-details" aria-live="polite">2019 · 5.00 claims × $3,828 ÷ 100 = $191.40. In 2024 · 4.16 × $5,489 ÷ 100 = $228.34.</p>
    </figure>`;
  const claims=`${chapter('motor-loss','04','Claims economics','Fewer collisions, higher cost per car')}
    <div class="mr-halves"><div>
    <p class="mr-deck">Between 2019 and 2024 US collision frequency fell ${pct(-diff(usStart.collision[0],usEnd.collision[0]))}. The average paid claim rose ${pct(diff(usStart.collision[1],usEnd.collision[1]))}. Together they raised paid loss cost per insured car-year by ${pct(diff(pure(usStart.collision),pure(usEnd.collision)))}.</p>
    <p>Frequency counts paid claims per 100 earned car-years. Severity is the mean payment per claim. Multiplying the two and dividing by 100 gives an approximate paid cost per insured car-year. Insurers also need reserves for unsettled losses, operating expenses and a margin for capital.</p>
    <p>Consider a robot whose fall rate halves after a control update. If each repair now costs three times as much, damage cost per hour rises 50%. Separately track sensor prices, labour, transport, downtime and access to a replacement unit. Only include payments allowed under the policy.</p>
    <p>In the UK, the ABI reports £11.9bn paid on 2.5m motor claims in 2025, including nearly £7.5bn for vehicle damage. It cites sensors and repair complexity as cost pressures. Average cover in Q4 was £559, a different measure and time period.</p>
    ${refs('iii','abi')}</div>${claimChart}</div>
    ${ukPrices(a.uk2026,{table,refs,n,pct})}
    ${details('All four series, definitions and exclusions',`${claimsTable}
    <p>ISO paid data combine limits. Bodily injury omits Massachusetts and most no-fault states. Third-party property omits Massachusetts, Michigan and New Jersey. Both include loss adjustment expenses. Physical cover uses a $500 deductible and omits Massachusetts, Michigan and Puerto Rico. Comprehensive counts glass but omits wind and water.</p>
    <p>These are different exposure pools. Do not sum the series or divide this paid-only measure by average written expenditure to infer an industry loss ratio. Download the JSON for frequency and severity by year.</p>`)}
    ${lossPanel({sources:publicSources,table,details,link})}
    <div class="mr-halves mr-notes">
     <div><h4>The most common claim can be a small part of payments</h4>
      <p>Spanish motor insurers paid €10.189bn in 2024. Roadside assistance made up ${pct(mix[0].events,2)} of cases and ${pct(mix[0].payouts,2)} of payments. Bodily injury represented only ${pct(mix[4].events,2)} of cases but ${pct(mix[4].payouts,2)} of payouts. Average payments were €149 and €7,218 respectively.</p>
      <p>For a robot fleet, budget separately for frequent dispatches and infrequent high-cost injuries. A repair agreement can restore uptime. The operator must still establish who handles an injury claim and what limit applies.</p>${refs('unepdf')}</div>
     <figure><figcaption>Spain · mix of motor claims, 2024</figcaption><div class="mr-legend"><span>Share of cases</span><span>Share of payouts</span></div>
       ${mix.slice(0,5).map(v=>`<div class="mr-mix"><b>${E(v.cover)}</b><div>${lineBar(v.events*2)}${pct(v.events,2)}</div><div>${lineBar(v.payouts*2)}${pct(v.payouts,2)}</div></div>`).join('')}
       <small>Five most frequent covers · scale from 0 to 50%.</small></figure>
    </div>
    ${details('All eleven Spanish coverages',table('UNESPA 2024 · rounded shares',['Coverage','Cases','Payments','Average cost'],mix.map(r=>[r.cover,pct(r.events,2),pct(r.payouts,2),'€'+n(r.meanEur)])))}
    ${more}`;
  const ratioBars=a.spain.map(v=>`<div class="mr-series"><span>${v.year}</span><svg viewBox="0 0 110 9" preserveAspectRatio="none" aria-hidden="true" focusable="false" class="mr-bar"><rect width="110" height="9" class="mr-track"/><rect width="${v.loss}" height="9" class="mr-fill"/><rect x="${v.loss}" width="${v.combined-v.loss}" height="9" class="mr-second"/><line x1="100" y1="0" x2="100" y2="9"/></svg><b>${pct(v.combined,2)}</b></div>`).join('');
  const margin=`${chapter('motor-margin','05','Underwriting','Who keeps each dollar of premium?')}
    <div class="mr-halves"><div>
    <p class="mr-deck">In Spain, every €100 of gross earned motor premium in 2025 carried €${n(es.loss,2)} of claims and €${n(es.acquisition+es.admin,2)} of acquisition and administration. The combined ratio fell below 100% after two years above it.</p>
    <p>The sector recorded €${n(es.earnedEurM/1000,3)}bn in gross motor premiums. Liability accounted for ${pct(a.esLiabilityPct,2)}. The Q4 average of ${n(a.esInsuredQ42025)} insured vehicles is a snapshot, so we avoid using it as a full year of exposure.</p>
    <p>The claims ratio includes benefits and claim expenses of ${pct(es.benefitsHandling,2)} plus ${pct(es.reserveChange,2)} in reserve changes. Acquisition used ${pct(es.acquisition,2)} and administration ${pct(es.admin,2)}. The supervisor reports reinsurance cost separately at ${pct(es.reinsurance,2)}.</p></div>
    <figure class="mr-panel"><figcaption>Spain · gross combined ratio <small>Claims plus operating expenses per €100 earned</small></figcaption>
    <div class="mr-legend"><span>Claims</span><span>Acquisition + admin</span></div>${ratioBars}
    <small>Scale from 0 to 110%. The vertical marker is 100%. Above it, claims and these expenses exceed gross earned premiums.</small></figure></div>
    <p>The ${n(100-es.combined,2)}-point gap below 100% measures only part of the result. On a net basis the technical result was ${pct(es.netTechnical,2)}. A ${pct(es.netFinancial,2)} financial contribution brought the technical account to ${pct(es.netAccount,2)} after rounding. In 2024 investment income helped offset a negative technical result. A new programme should test its underwriting on its own.</p>
    ${details('Check five years of Spanish underwriting results',`${table('DGSFP · gross ratios on gross earned premiums',['Year','Earned €m','Claims','Acquisition','Admin','Combined','Reinsurance'],a.spain.map(r=>[r.year,n(r.earnedEurM),...[r.loss,r.acquisition,r.admin,r.combined,r.reinsurance].map(v=>pct(v,2))]))}
      ${table('DGSFP · net basis, separate denominator',['Year','Technical','Financial','Technical account'],a.spain.map(r=>[r.year,...[r.netTechnical,r.netFinancial,r.netAccount].map(v=>pct(v,2))]))}
      <small>Source components and totals are rounded independently. Gross and net ratios must stay on their respective bases.</small>`)}
    ${refs('espana','unefiva')}
    ${extra.profit}
    ${korea.margins}
    <div class="mr-halves mr-notes">
     <div><h4>China’s new energy vehicles show the cost of growth</h4>
      <p>In 2025 insurers covered 43.58m new energy vehicles in China. CNY 190bn of premiums came with a CNY 5.6bn underwriting loss. The reported CNY 159tn was the amount of protection. Treating it as revenue would overstate premiums by more than 800 times.</p>
      <p>The industry identified 143 model lines with loss ratios above 100% before operating expenses. For robots, separate models and versions as soon as credible exposure allows. The cost of the same impact can differ by sensor layout and repairability.</p>${refs('ia2')}</div>
     <div><h4>How one motor insurer improved its margin</h4>
      <p>PICC P&amp;C’s broader motor segment saw its loss ratio rise 1.8 points in 2025. Expenses fell 3.3 points, more than offsetting the increase. The company reported CNY 14.258bn in underwriting profit. This company book and the national new energy vehicle segment differ in scope and accounting.</p>
      ${table('PICC P&C · motor segment',['Year','Revenue CNY bn','Loss','Expenses','Combined'],a.picc.map(v=>[v.year,n(v.revenueCnyM/1000,3),pct(v.loss),pct(v.expenses),pct(v.combined)]))}
      ${refs('picc25')}</div></div>${more}`;
  const z=stress(example),sales=economics(channel);
  const eligible=economics({...channel,reachable:80});
  const economicsPanel=`${chapter('market-economics','06','Fleet economics','Would a robot programme make money?')}
    <p class="mr-deck">Start with a fleet where every machine has an operating log, a named operator and a repair history. Test the carrier’s risk separately from the distributor’s costs.</p>
    <p>Both examples are hypothetical. They use independent inputs and the same starting premium for illustration. The carrier’s expenses include distribution. Actual underwriting, regulated distribution and remuneration depend on the market and agreements. No product or price is offered here.</p>
    <div class="mr-halves mr-econ">
      <div class="mr-panel">
       <div class="mr-line"><h4>Insurer</h4><button id="mk-loss-reset" class="js reset">Reset losses</button></div>
       <p>Two types of claims, then a single additional loss across a fleet. Try a batch of failed parts or one severe injury.</p>
       <div class="mr-fields js">${fields('loss',lossFields,example)}</div>
       <p role="status" id="mk-loss-status" class="mr-status"></p>
       <div class="mr-pair" aria-live="polite">
         ${kpi('Claims per robot-year',cell('loss-cost',usd(z.losses)),'Expected damage plus liability')}
         ${kpi('Break-even premium',cell('loss-fair',usd(z.breakEven)),'Before the extra loss')}
         ${kpi('Combined ratio',cell('loss-cr',pct(z.combined)),'At the chosen annual price')}
         ${kpi('With the extra loss',cell('loss-shock',pct(z.stressed)),'One event in this portfolio')}
       </div>
       <p id="mk-stress">${usd(z.balance)} before the extra loss, ${usd(z.stressedBalance)} afterwards.</p>
       ${details('Check the insurance math',`<p>Damage claims per 100 insured robot-years × mean payment ÷ 100, plus the same calculation for liability. At the defaults, 8 × $3,000 ÷ 100 plus 0.2 × $50,000 ÷ 100 equals $340 per robot-year.</p>
       <p>Divide $340 by 70% to cover a 30% expense allowance. At $650 across 1,000 robot-years, a single additional $200,000 payment moves the combined ratio from 82.3% to 113.1%. Payments are after the policyholder’s deductible and within limits.</p><p>The stress test excludes taxes, investment income, reinsurance, reserves beyond assumed ultimate claim costs and a return on capital. It assigns no frequency to the extra event.</p>`)}
      </div>
      <div class="mr-panel">
       <div class="mr-line"><h4>Distribution partner</h4><button id="mk-sales-reset" class="js reset">Reset channel</button></div>
       <p>How many reachable fleets buy through this channel? Define the pool first. Include any eligibility losses once in the account count or conversion rate.</p>
       <div class="mr-fields js">${fields('sales',salesFields,channel)}</div>
       <p role="status" id="mk-sales-status" class="mr-status"></p>
       <div class="mr-pair" aria-live="polite">
         ${kpi('Paid units',cell('sales-units',n(sales.bound)),'Across participating accounts')}
         ${kpi('Premium placed',cell('sales-premium',usd(sales.premium)),'Premium received by the insurer')}
         ${kpi('Fee revenue',cell('sales-fee',usd(sales.fee)),'Before servicing and fixed costs')}
         ${kpi('After stated costs',cell('sales-net',usd(sales.contribution)),'Illustrative annual contribution')}
       </div>
       <p id="mk-break">At ${usd(sales.unit)} per unit after variable costs, ${n(sales.minBound)} paying units cover the fixed cost.</p>
       ${extra.floor}
       ${details('Check the channel math',`<p>In the example, 200 accounts × 20 robots × 25% conversion gives 1,000 covered units. The insurer receives $650,000 in premium. A hypothetical 12% fee generates $78,000 for the distributor.</p><p>Subtract $35 per covered unit and $50,000 of fixed annual costs. The shortfall is $7,000. The minimum scale depends on the fee and costs per renewal.</p><p>If only 80 of those 200 accounts need separate cover, and 25% of those 80 choose the distributor, enter 80 reachable accounts with 25% conversion. That yields ${n(eligible.bound)} paying units and a ${usd(-eligible.contribution)} shortfall. Entering all 200 with a 10% overall conversion rate gives the same answer. Applying both adjustments would count the loss twice.</p><p> These are illustrative inputs, independent of any actual agreement.</p>`)}
      </div>
    </div>
    ${extra.fees}
    ${fleetExample({sources:publicSources,table,details,link})}
    <div class="mr-call">
    <h4>First test for a new programme</h4>
    <p>Compare a supervised rental fleet at indoor events with mobile logistics fleets in controlled sites. Rentals expose gaps at transport, handover, public interaction and return. Logistics can offer more repeatable exposure and larger renewal pools. Ask which risk is already paid for and where a second policy would duplicate it.</p>
    <p>For each deployment, retain machine and software identity, operating hours, mode of control, visitor exposure, repairs, downtime and the split between the owner, customer and insurer. A shared defect can affect an entire fleet. Test a per-event aggregate as well as a per-unit limit. Public incident counts alone cannot determine a claim rate.</p>
    <div class="mr-links"><a href="#incidents">See documented incidents →</a><a href="#benchmark">Compare retained costs →</a><a href="#risk">Review controls →</a></div>
    </div>${more}`;
  const sources=`${chapter('market-data','07','Data and methods','Inspect the numbers')}
   <div class="mr-links"><a class="primary" id="mk-archive" href="./robot-insurance-data-2027-01-02-v7-r4.zip" download>Download all data · ZIP ↓</a><small>2 Jan 2027 · Model 7 · Revision 4 · 196 KB · 22 CSV files, the model in JSON and a reading guide</small></div>
   <p>Revision 4 compares <a href="#paid-hire">the price of paid hire under two Japanese schedules</a> and the tasks behind two UK motor decisions. Follow <a href="#history-orca-update">a software change before a loss</a> and <a href="#history-inspire-tasks">two incidents involving the same model</a>.</p>
   <div class="mr-links"><b>Third edition · 2 Jan 2027</b><a href="./robot-insurance-data-2027-01-02-v7-r3.zip" download>Rental claims and return to service · 189 KB · 22 CSV files · ZIP ↓</a></div>
   <p>Revision 3 follows <a href="#rental-claim-stages">the time from a hotline report to payment</a>. It distinguishes the reported service targets from repair time and shows why the fleet disclosures cannot tell us the share insured.</p>
   <div class="mr-links"><b>Second edition · 2 Jan 2027</b><a href="./robot-insurance-data-2027-01-02-v7-r2.zip" download>Home robots and rental cover · 186 KB · 21 CSV files · ZIP ↓</a></div>
   <p>Revision 2 adds <a href="#mower-limits">garden equipment limits and annual costs</a>, <a href="#history-lely-a4">the difference between a class settlement and an insurance payment</a> and <a href="#risk-policy-start">a check before a robot rental begins</a>.</p>
   <div class="mr-links"><b>First edition · 2 Jan 2027</b><a href="./robot-insurance-data-2027-01-02-v7.zip" download>Fleet renewals · 179 KB · 19 CSV files · ZIP ↓</a></div>
   <p>The first 2 January edition adds <a href="#motor-autonomy">renewal prices relative to a taxi, mileage discounts and liability comparisons</a>. Two tables keep the different units separate.</p>
   <div class="mr-links"><b>Previous edition · 1 Jan 2027</b><a href="./robot-insurance-data-2027-01-01-v7.zip" download>Robot rental and recovery · 170 KB<br>17 CSV files · ZIP ↓</a></div>
   <p>The 1 January evidence edition adds <a href="#subsea-pricing">20 annual prices and calculations</a>, rental terms and histories. The five-segment market model and its original inputs retain their 31 December 2026 date.</p>
   <p>The ZIP includes the original inputs and <a href="#uk-claims">five UK claims decisions</a>. In the model JSON, <b>timeOnCover</b> gives the <a href="#market-timing">calendar estimates</a> by segment and year. <b>ageSensitivity</b> gives the <a href="#market-renewal">older-unit price tests</a> and <b>distributionFloor</b> gives the fee needed to cover the stated costs. <span class="js">To keep your changes, download the scenario CSV or the full model before you reload the page.</span></p>
   <div class="mr-links" id="dec-31-editions"><b>Earlier editions · 31 Dec 2026</b><a href="./robot-insurance-data-2026-12-31-v7-r4.zip" title="Model 7 · Revision 4 · 155 KB · 16 CSV files" download>Revision 4 · 155 KB<br>16 CSV files · ZIP ↓</a><a href="./robot-insurance-data-2026-12-31-v7-r2.zip" title="Model 7 · Revision 2 · 151 KB · 14 CSV files" download>Revision 2 · 151 KB<br>14 CSV files · ZIP ↓</a><a href="./robot-insurance-data-2026-12-31-v7-r3.zip" title="Model 7 · Revision 3 · 153 KB · 15 CSV files" download>Revision 3 · 153 KB<br>15 CSV files · ZIP ↓</a></div>
   <p>Revision 2 covers motor and drone insurance in South Korea. Revision 3 adds rental fleet sizes. Revision 4 adds a table of paid claims per insured robot-year. All three include the same market model and a guide to that edition.</p>
   <h4 class="mr-sub">Individual downloads</h4>
   <p>Use the motor and robot CSVs to check observations by market, period and unit. Match each source ID to its link in the JSON. The <a href="#loss-exposure">robot-year examples</a> use hypothetical claims. For annual drone premiums, subsidies and charges per hire, see the drone price file. The use and price file compares billing periods, rental groups and missing readings. Its examples are separate from the five market assumptions. For South Korea the robot CSV includes drone contracts and amounts paid. The motor CSV contains ten years of underwriting results and twelve company rows for each of the last three years.</p>
   <p>The scenario CSV covers five segments at six year-ends. It includes the three published scenarios and your current case. The combinations CSV tests 81 sets of assumptions per year from 2030 to 2035. The JSON adds input data, definitions, cohort calculations, the humanoid price table and both local examples.</p>
   <div class="mr-links js"><button id="mk-motor-csv">Motor insurance data · CSV</button><button id="mk-evidence-csv">Robot evidence · CSV</button><button id="mk-download-csv">Scenario data · CSV</button><button id="mk-mix-csv">All combinations · CSV</button><button id="mk-download-json">Download full model · JSON</button></div>
   <p id="mk-export-note" class="mr-status" role="status"></p>
   <h4 class="mr-sub">Public evidence files</h4>
   <p>These CSV files cover the full directory, regardless of your filters. Each history has several entries. An event may appear in a history and several risk scenarios. Use the record IDs to follow the links. A blank amount means the figure is unknown or does not apply. Sales and installed fleets use different measures.</p>
   <div class="mr-refs" id="mk-evidence-files">${exportsData.map(x=>`<a href="./${E(x.file)}" download><span>${E(x.label)}</span> <span>${x.count} ↓</span></a>`).join(' ')} <a href="./mower-claims.csv" download><span>Mower claim shares</span> <span>5 ↓</span></a></div>
   <h4 class="mr-sub">Sources for the market model</h4>
   <p>We distinguish reported results, forecasts by other researchers and our own assumptions. Source dates differ by series. Research reviewed ${label(d.date)}. Unverified private terms and individual operator replies are excluded.</p>
   <div class="mr-sources">${d.sources.map(s=>`<div>${link(s.url,s.label)}<small>${E(s.scope)}</small></div>`).join('')}</div>
   ${more}`;
  return {summary:`${usd(p1.premium)} in 2035? Explore the model →`,
    html:`<section id="market-size" data-inputs="${E(JSON.stringify(d))}">${lead}${model}${evidence}${fieldEvidence}${motorChapter}${claims}${margin}${economicsPanel}${sources}</section>`};
}
