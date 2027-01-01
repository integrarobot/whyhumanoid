import assert from 'node:assert/strict';

// Two independent policy lines. The first array contains JPY, the second
// contains hundredths of one per cent of replacement value, never a liability limit.
const plans = ['A','B','C','Rental B','Rental C'];
const tariffs = [
  [100_000_000, [7200,8400,10200,12000,14400]],
  [500_000_000, [10800,12600,15000,18000,21600]],
  [1_000_000_000, [14400,16800,20400,24000,28800]]
];
const hullBps = [610,850,1080,1190,1512];
const value = 300_000;
const searchLimit = value/10;
const fmt = v => v.toLocaleString('en-GB');
const percent = (n,base) => ((n/base-1)*100).toFixed(1)+'%';
const limitLabel = limit => limit===1e9 ? '1bn' : limit/1e6+'m';
const paidHire = i => i>=3;
const standard = i => paidHire(i) ? i-2 : i;
const roundTen = v => Math.round(v/10)*10;

export function subseaRows(){
 const liability=tariffs.flatMap(([cap,prices])=>plans.map((plan,i)=>({
    line:'Liability',plan,cap,amount:null,rate:null,search:null,
    premium:prices[i],basis:'Published annual tariff',ref:'jp-rov-rc',
    comparison:paidHire(i)?prices[standard(i)]:null
 })));
 const cost=hullBps.map(bp=>roundTen(value*bp/10000));
 const hull=plans.map((plan,i)=>({
    line:'Hull',plan,cap:null,amount:value,rate:hullBps[i]/100,search:searchLimit,
    premium:cost[i],basis:i===0?'Agent example at replacement value':'Calculated at same example value',
    ref:paidHire(i)?'jp-rov-rent':'jp-rov-hull',
    comparison:paidHire(i)?cost[standard(i)]:null
 }));
 return [...liability,...hull];
}

export function subseaFile(sources,make) {
 const rows=subseaRows();
 return make('subsea-prices.csv','Japanese underwater drone rates',
  ['line','plan','paid_hire','annual_premium_jpy','basis','liability_per_accident_jpy',
   'hull_sum_insured_jpy','annual_hull_rate_percent','search_cost_cap_jpy','deductible_jpy',
   'standard_counterpart_jpy','annual_difference_jpy','change_percent','discounts','period','territory',
   'eligible_start_from','eligible_start_through','coverage_id','price_source_url','terms_url','example_url'],
  rows.map(r=>{
    const rc=r.line==='Liability',cmp=r.comparison,abroad=r.plan.endsWith('C');
    return [r.line,r.plan,r.plan.startsWith('Rental')?'Yes':'No',r.premium,r.basis,r.cap,r.amount,r.rate,r.search,0,cmp,
      cmp?r.premium-cmp:null,cmp?Number(percent(r.premium,cmp).slice(0,-1)):null,
      'Before training discounts','One year per unit',abroad?'Japan plus eligible temporary overseas use':'Japan',
      '2026-06-10','2027-06-09',rc?'rov-japan-liability':'rov-japan-hull',sources[r.ref].url,
      sources[rc?'jp-rov-rc':'jp-rov-hull'].url,'https://whyhumanoid.com/insurance/#subsea-pricing'];
  }));
}

export function subseaExample({records,sources,link}){
 const rows=subseaRows();
 const record=id=>records.find(row=>row.id===id);
 assert.equal(record('rov-japan-liability').source,sources['jp-rov-rc'].url);
 assert.equal(record('rov-japan-hull').source,sources['jp-rov-hull'].url);
 assert.equal(record('rov-japan-included').source,sources['jp-rov-attached'].url);
 const src=(k,l)=>link(sources[k].url,l);
 const hull=rows.filter(r=>r.line==='Hull');
 const choice=tariffs.map(([limit],i)=>({id:'rov-'+i,label:'JPY '+limitLabel(limit),limit}));
 const bars=(subset,scale)=>subset.map(r=>`<div class="rov-row${r.comparison?' rov-hire':''}">
   <span>${r.plan}</span>
   <svg aria-hidden="true" focusable="false" width="100%" height="12" viewBox="0 0 1000 12" preserveAspectRatio="none">
    <rect width="1000" height="12" class="rov-track"/><rect width="${r.premium*1000/scale}" height="12" class="rov-fill"/>
   </svg>
   <b>${fmt(r.premium)}</b>
 </div>`).join('');
 const panel=(option,i)=>{
    const part=rows.filter(r=>r.cap===option.limit);
    const total=j=>part[j].premium+hull[j].premium;
    return `<div class="rov-option" id="${option.id}-data" role="group" aria-labelledby="${option.id}-label">
     <div class="rov-columns">
      <figure><figcaption>Liability <small>${option.label} combined injury and property limit per accident</small></figcaption>
       ${bars(part,30000)}<small>Annual premium · JPY 0 to 30,000</small>
       <p>Rental B costs <b>JPY ${fmt(part[3].premium-part[1].premium)} more</b> than B (${percent(part[3].premium,part[1].premium)}). For C the increase is ${percent(part[4].premium,part[2].premium)}.</p>
      </figure>
      <figure><figcaption>Damage to the robot <small>JPY ${fmt(value)} replacement value across all five plans</small></figcaption>
       ${bars(hull,50000)}<small>Annual cost illustration · JPY 0 to 50,000</small>
       <p>Rental B costs <b>JPY ${fmt(hull[3].premium-hull[1].premium)} more</b> than B. Both rental rates are ${percent(hull[3].premium,hull[1].premium)} higher than their standard counterparts.</p>
      </figure>
     </div>
     <div class="rov-result"><div><span class="eyebrow">Plan B · two lines</span><b>JPY ${fmt(total(1))}</b></div>
      <div><span class="eyebrow">Rental B · two lines</span><b>JPY ${fmt(total(3))}</b></div>
      <div><span class="eyebrow">Annual difference</span><b>+${fmt(total(3)-total(1))} JPY</b></div>
     </div>
     <p>The two-line example adds liability and hull for the same unit. At a ${option.label} liability limit, paid hire raises that sum by <b>${percent(total(3),total(1))}</b>. This is our arithmetic before any training discount. Each contract has its own eligibility rules.</p>
    </div>`;
 };
 const comparison=`<div class="scroll" tabindex="0" role="region" aria-label="All liability limits and hull rates"><table>
   <caption>One unit for one year · JPY before discounts</caption>
   <thead><tr><th scope="col">Plan</th>${choice.map(o=>`<th scope="col">Liability<br>${o.label}</th>`).join('')}<th scope="col">Hull rate</th><th scope="col">Hull at JPY 300,000</th></tr></thead>
   <tbody>${hull.map(r=>`<tr><th scope="row">${r.plan}</th>${rows.filter(v=>v.plan===r.plan&&v.cap).map(v=>`<td>${fmt(v.premium)}</td>`).join('')}<td>${r.rate}%</td><td>${fmt(r.premium)}</td></tr>`).join('')}</tbody></table></div>`;
 return `<div id="subsea-pricing" class="rov-study">
   <span class="eyebrow">Japan · underwater drones · commercial use</span>
   <h3>What changes when the owner rents it out?</h3>
   <p>Compare the same machine and liability limit. Mitsui Sumitomo Insurance offers separate prices through Aeroentry for paid hire. Choose a liability limit to see which part of the annual bill changes.</p>
   <fieldset><legend>Liability per accident</legend>
     ${choice.map((c,i)=>`<input type="radio" name="rov-cap" id="${c.id}" aria-controls="${c.id}-data"${i===0?' checked':''}><label for="${c.id}" id="${c.id}-label">${c.label}</label>`).join('')}
     <div class="rov-key"><span>Standard plans</span><span>Paid hire</span></div>
     <div class="rov-panels" aria-live="polite">${choice.map(panel).join('')}</div>
   </fieldset>
   <p><b>Why the difference matters.</b> Pricing every robot as owner-operated would miss the extra premium on paid hire in this example. The Japanese rates apply to underwater drones. Our <a href="#market-size">five-segment market model</a> excludes this class. For each segment, find the actual mix of uses before assigning a price.</p>
   <details class="rov-table"><summary>All 20 prices and the rules behind them <span class="mark"></span></summary>
    ${comparison}
    <p>Policy starts from 10 June 2026 through 9 June 2027. The tables show no current deductible. B and C extend liability to eligible business borrowers in Japan. Paid hire requires Rental B or Rental C. C adds temporary overseas use, subject to eligibility. The liability extension for overseas use requires a Japanese corporate applicant.</p>
    <p>We use the agent’s JPY 300,000 example. Multiply the replacement value by each hull rate and round to the nearest JPY 10. The agent publishes the rental percentages separately. The training discount excludes paid hire. A buyer’s <a href="#rov-japan-included" data-open="rov-japan-included">included first year</a> has different limits and an excess.</p>
   </details>
   <div class="refs">${src('jp-rov-rc','Liability · p. 5')} ${src('jp-rov-hull','Hull · pp. 2–4')} ${src('jp-rov-rent','Rental hull rates')} ${src('jp-rov-terms','Effective dates')} <a href="./subsea-prices.csv" download>20 prices · CSV ↓</a></div>
   <div class="rov-columns rov-loss">
    <div><span class="eyebrow">If retrieval fails</span><h4>The search and the missing robot</h4>
    <p>On the JPY ${fmt(value)} example, the 10% limit leaves <b>up to JPY ${fmt(searchLimit)}</b> for eligible search and recovery expenses. The wording excludes loss caused by inability to recover the vehicle during operation. It expressly preserves the search expense provision. Check the separate disappearance exclusion too.</p>
    <p>Separately, a <a href="#jp-rov-rental" data-open="jp-rov-rental">Japanese rental contract</a> can leave the customer owing the purchase price. There is no evidence this operator bought these policies.</p>
    <div class="refs">${src('space-rules','Space One · article 11')} ${src('space-cost','Rental FAQ')} <a href="#risk-mission-window">Test a failed search →</a></div></div>
    <div><span class="eyebrow">Arctic mission · historical terms</span><h4>How a search plan changed the terms</h4>
    <p>ISE describes an initial proposal asking for the full value of Theseus up front, with half returned after a claim-free mission. After design work, testing and recovery planning, the underwriter proposed <b>1% of capital cost, rising to 8% in total</b> if the vehicle was lost and unrecovered.</p>
    <p>The team found Theseus after two days. The account gives mission terms and no premium receipt. Several conditions changed together, so we cannot assign a saving to any one control.</p>
    <div class="refs">${src('rov-underwriting','Operator account · pp. 13–15')} <a href="#history-theseus">Trace Theseus →</a> <a href="#case-autosub-ice">A different loss under ice →</a></div></div>
   </div>
 </div>`;
}
