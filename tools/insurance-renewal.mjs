import assert from 'node:assert/strict';

export function checkIreland(d,refs){
  const {online:o,switching:s,annual:a}=d.motor.ireland;
  assert.equal(o.source,'iequotes');
  assert.equal(s.source,o.source);
  assert.equal(a.source,'iencid');
  assert(refs.has(o.source)&&refs.has(a.source));
  assert.deepEqual([o.month,o.insurers,o.marketShareAbovePct,o.profiles.length],['2026-06',8,90,16]);
  o.profiles.forEach(({profile,lowEur,medianEur,highEur,valueEur,carYear,annualKm},i)=>{
    assert.equal(profile,i+1);
    assert([lowEur,medianEur,highEur].every(Number.isFinite));
    assert(lowEur>0 && lowEur<=medianEur && medianEur<=highEur && highEur<=5000);
    assert([valueEur,carYear,annualKm].every(v=>Number.isSafeInteger(v)&&v>0));
    assert(carYear<=2026);
  });
  assert.deepEqual(o.pair,[1,10]);
  assert.equal(o.additionalPenaltyPoints,6);
  for(const k of ['valueEur','carYear','annualKm'])assert.equal(o.profiles[0][k],o.profiles[9][k]);
  const q=o.profiles[13];
  assert.deepEqual([q.lowEur,q.medianEur,q.highEur],[834.28,1377.26,4909.37]);
  assert.deepEqual([s.surveySize,s.switchedPct],[127,9]);
  assert.deepEqual([a.year,a.premiumsSamplePct,a.claimsSamplePct,a.incomeSamplePct],[2025,97,94,94]);
  const f=a.income,c=a.claims,b=a.distribution;
  const total=f.earnedEurM+f.investmentEurM+f.otherIncomeEurM;
  const pbt=total+f.underwritingEurM+f.reinsuranceEurM+f.otherExpensesEurM+f.ifrs17EurM;
  assert.equal(f.beforeInterestTaxEurM,pbt);
  assert.equal(f.afterTaxEurM,pbt+f.interestTaxEurM);
  assert.equal(Math.round(100*f.afterTaxEurM/total),c.afterTaxPct);
  assert.equal(Math.round(100*pbt/total),c.beforeInterestTaxPct);
  assert(Math.abs(Object.values(a.underwritingCosts).reduce((x,y)=>x+y,0)-f.underwritingEurM)<=1);
  assert.equal(Math.round(-100*f.underwritingEurM/f.earnedEurM),c.grossCombinedPct);
  assert.deepEqual([c.lossRatioPct,c.currentGrossPct,c.currentNetPct],[67,99.1,99.1]);
  assert.equal(b.directPct+b.relatedPct+b.thirdPartyPct,100);
  assert.equal(b.thirdPartySalesPct+b.thirdPartyServicesPct,b.thirdPartyTotalPct);
  assert.equal(a.profit.length,10);
  a.profit.forEach((v,i)=>{
    assert.equal(v.year,2016+i);
    assert(Math.abs(v.currentEurM+v.priorEurM-v.operatingEurM)<0.101);
    assert([v.currentEurM,v.priorEurM,v.operatingEurM].every(n=>Number.isFinite(n)&&n>=-60&&n<=200));
  });
  assert.equal(Math.round(a.profit.at(-1).operatingEurM),f.afterTaxEurM);
}

// All three views render in the static page and use the same public model inputs.
export function irelandPanels({d,table,details,refs,cell}){
  const {number:n,pct,diff,channel,economics,inputs,ageSensitivity,
    ageLabel,agePrice,ageTotal,priceThreshold,floorText}=globalThis.whyhumanoidMarket;
  const {online:o,switching:s,annual:a}=d.motor.ireland;
  const f=a.income,c=a.claims,b=a.distribution;
  const price=v=>'€'+n(v,2);
  const median=v=>'€'+n(v,Math.round(v*1000)%10?3:2);
  const [one,ten]=o.pair.map(id=>o.profiles[id-1]),q=o.profiles[13];
  const ranges=o.profiles.map(r=>`<div class="mr-series" data-profile="${r.profile}">
    <span>P${r.profile}</span>
    <svg viewBox="0 0 5000 14" preserveAspectRatio="none" aria-hidden="true" focusable="false" class="mr-bar">
      <rect width="5000" y="6" height="2" class="mr-track"/>
      <rect x="${r.lowEur}" y="3" width="${(r.highEur-r.lowEur).toFixed(2)}" height="8" class="mr-second"/>
      <line x1="${r.medianEur}" x2="${r.medianEur}" y1="0" y2="14"/>
    </svg>
    <b>€${n(r.medianEur)}</b></div>`).join('');
  const quotes=`<div id="motor-quotes" class="mr-halves mr-notes mr-focus">
    <div><h4>How far apart can quotes for one driver be?</h4>
    <p class="mr-deck">For profile 14, the highest quote was <b>${n(q.highEur/q.lowEur,2)} times</b> the lowest. Online offers ran from ${price(q.lowEur)} to ${price(q.highEur)}. The median was ${price(q.medianEur)}.</p>
    <p>In June 2026 the Central Bank of Ireland tested ${o.profiles.length} profiles with ${o.insurers} insurers covering over ${o.marketShareAbovePct}% of the private motor market. These are new business quotes. Some insurers provided no online price for some profiles. Policy terms can differ.</p>
    <p>Profiles 1 and 10 describe the same €${n(one.valueEur)} car, ${n(one.annualKm)} km a year and matching driver details, except for ${o.additionalPenaltyPoints} penalty points in profile 10. The median rose from ${price(one.medianEur)} to ${price(ten.medianEur)}, ${pct(diff(one.medianEur,ten.medianEur))} higher. The mix of insurers quoting may differ, so this gap cannot establish a surcharge.</p>
    <div class="mr-call"><h4>Test one fleet on equal terms</h4>
    <p>Ask each insurer to price the same robot, use, incident history, limits and deductible. Track declines and referrals alongside the offers. Compare the premium finally paid with the original quote.</p>
    <a href="#risk-fall">Check the rental case →</a></div>
    ${refs(o.source)}</div>
    <figure class="mr-panel mr-ranges"><figcaption>Ireland · online offers by profile <small>June 2026 · range and median in euros</small></figcaption>
     <div class="mr-series mr-axis"><small>ID</small><small><span>€0</span><span>€5,000</span></small><small>Median</small></div>
     ${ranges}
     <small>Each line spans the offers received. A vertical mark and the rounded number show the median. All lines share the same scale.</small>
    </figure></div>
    ${details('Check the 16 profiles and the separate renewal survey',`${table('Central Bank of Ireland · online quotes in euros',['Profile','Car year','Car value','Km / year','Lowest','Median','Highest'],
      o.profiles.map(r=>['P'+r.profile,r.carYear,'€'+n(r.valueEur),n(r.annualKm),price(r.lowEur),median(r.medianEur),price(r.highEur)]))}
      <p>Some medians fall between two cents. Vehicle data give context. The source also specifies driver, address area and cover. Comparing different profiles cannot isolate the price effect of the car.</p>
      <p>In a separate survey of ${s.surveySize} policyholders from June to August 2026, ${s.switchedPct}% reported changing insurer at renewal. We have no equivalent evidence for robot fleets. Our scenarios assume no specific renewal rate.</p>`)}`;
  const last=a.profit.at(-1),earlier=a.profit.find(v=>v.year===2023);
  const bar=(v,y,cls)=>`<rect x="${Math.min(0,v)}" y="${y}" height="6" width="${Math.abs(v)}" class="${cls}"/>`;
  const million=v=>(v<0?'−':'')+'€'+n(Math.abs(v),1)+'m';
  const earnings=a.profit.map(v=>`<div class="mr-series" data-year="${v.year}"><span>${v.year}</span>
    <svg class="mr-bar" viewBox="-60 0 200 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    ${bar(v.currentEurM,0,'mr-fill')}${bar(v.priorEurM,9,'mr-second')}<line x1="0" x2="0" y1="0" y2="15"/></svg>
    <b>${million(v.operatingEurM)}</b></div>`).join('');
  const total=f.earnedEurM+f.investmentEurM+f.otherIncomeEurM;
  const profit=`<div id="motor-reserves" class="mr-halves mr-notes mr-focus">
    <div><h4>How much profit comes from older claims?</h4>
    <p class="mr-deck">In 2025, reserve releases on earlier claims contributed <b>${million(last.priorEurM)} of ${million(last.operatingEurM)}</b> in Irish private motor operating profit. That is ${pct(last.priorEurM/last.operatingEurM*100)} of the total.</p>
    <p>Insurers set money aside for claims that can take years to settle. If the estimated cost falls, they can release reserves. If it rises, they add to them. In 2023 the current year showed a ${million(-earlier.currentEurM)} loss. Prior years added ${million(earlier.priorEurM)}, bringing the result to ${million(earlier.operatingEurM)}.</p>
    <p>The 2025 gross combined ratio was about ${c.grossCombinedPct}%. Counting only current-year claims, it was ${pct(c.currentGrossPct)}. A new robot programme starts without older claims to reassess. Ask for claims by incident year, the amount paid and the expected amount still to pay.</p>
    <p>Keep this history even if the fleet changes insurer. A settlement this year can belong to a machine that left service years ago.</p>
    ${refs(a.source)}<a href="#incidents">Check the dates of robot incidents →</a></div>
    <figure class="mr-panel mr-reserves"><figcaption>Ireland · where profit came from <small>Private motor · € million · after tax</small></figcaption>
    <div class="mr-legend"><span>Current year</span><span>Prior reserves</span></div>
    <div class="mr-series mr-axis"><small>Year</small><small><span>−€60m</span><span>+€140m</span></small><small>Total</small></div>
    ${earnings}<small>The marker is zero. Bars to the left reduce profit. The number combines both components, subject to rounding.</small>
    </figure></div>
    ${details('Check the profit series and reconcile the 2025 accounts',`${table('Operating result · NCID table 8',['Year','Current year','Prior reserves','After tax'],
      a.profit.map(r=>[r.year,million(r.currentEurM),million(r.priorEurM),million(r.operatingEurM)]))}
    <p>The average written premium was €${c.writtenPerPolicyEur} per policy. Ultimate claims averaged €${c.claimsPerPolicyEur}. The reported ${c.lossRatioPct}% loss ratio uses earned premium, so dividing these two per-policy amounts gives a different result. Market coverage was ${a.premiumsSamplePct}% for premiums, ${a.claimsSamplePct}% for claims and generally ${a.incomeSamplePct}% for accounts.</p>
    ${table('NCID tables 3 and 4 · reported figures, rounded',['Income and costs','€ million'],[
      ['Gross earned premium / insurance revenue',n(f.earnedEurM)],['Investment income',f.investmentEurM],['Other earnings',f.otherIncomeEurM],['Total income',n(total)],
      ['Gross underwriting expenses',n(f.underwritingEurM)],['Reinsurance impact',f.reinsuranceEurM],['Other expenses',f.otherExpensesEurM],['IFRS 17 adjustment',f.ifrs17EurM],
      ['Before interest and tax',f.beforeInterestTaxEurM],['Interest and tax',f.interestTaxEurM],['After tax',f.afterTaxEurM]])}
    <p>Profit before interest and tax was ${c.beforeInterestTaxPct}% of total income. After tax it was ${c.afterTaxPct}%. The accounts round to whole millions, while the reserve table keeps one decimal. The net combined ratio was ${c.netCombinedPct}% across all years of claims and ${pct(c.currentNetPct)} for the current year alone.</p>`)}`;
  const salesOnly=economics({...channel,fee:b.thirdPartySalesPct}),combined=economics({...channel,fee:b.thirdPartyTotalPct});
  const fees=`<div class="mr-call mr-focus" id="mk-commission">
    <h4>Which services earn the fee?</h4>
    <p>In Ireland in 2025 third parties distributed ${b.thirdPartyPct}% of private motor gross earned premiums. Direct channels accounted for ${b.directPct}% and related companies for ${b.relatedPct}%. On the third-party portion, sales commissions averaged ${b.thirdPartySalesPct}% of earned premium. Other services added ${b.thirdPartyServicesPct}%.</p>
    <p>Apply those percentages only as a test to ${n(salesOnly.bound)} robots at $${n(channel.price)}. At ${b.thirdPartySalesPct}% the distributor receives ${agePrice(salesOnly.fee)} and loses ${agePrice(-salesOnly.contribution)} after the example costs. At ${b.thirdPartyTotalPct}% the loss falls to ${agePrice(-combined.contribution)}. A robot partner would need to agree the work, compensation and cost of each service separately.</p>
    ${refs(a.source)}</div>`;
  const v=ageSensitivity(inputs(d,1),2035);
  const low=v.results[1];
  const ages=`<div id="market-renewal" class="mr-halves mr-notes mr-focus">
    <div><h4>What if older humanoids cost less to insure?</h4>
    <p>Our working case for 2035 puts the same $${n(v.newPriceUsd)} annual premium on every covered humanoid. Cut the price on earlier shipments by 10% and the total falls by <b>$${n(-low.changeUsd/1e6,1)}m</b>. The humanoid share drops below half.</p>
    <p>Equipment can lose value while repair costs or liability exposure rise. We vary only the annual price on older humanoids. Shipments, working life, deductions for overlap and the share insured stay fixed. All ages have the same assumed take-up.</p>
    <p>“Older” means shipped before the selected year. Some machines may buy cover for the first time. We would need contract records to measure renewals. The <a href="#age-pricing">Japanese mower tariffs</a> illustrate why age matters. We do not apply those rates to humanoids.</p>
    <div class="mr-refs"><a class="js" href="#market-model">Change the case or year ↑</a><a href="#market-data">Download all cases →</a></div>
    </div>
    <figure class="mr-panel" id="mk-age-results">
    <figcaption class="mr-line"><b>${cell('age-name','Working · 2035')}</b><span class="mr-key">2025 USD</span></figcaption>
    <p>Humanoids with paid cover by shipment year, rounded<br>${cell('age-new',n(v.newPaid))} new · ${cell('age-older',n(v.olderPaid))} older</p>
    ${v.results.map(row=>{
      const id='age-'+row.factorPct;
      return `<div class="mr-result">
      <div class="mr-line"><b>${row.factorPct===100?'Same price':row.factorPct===90?'10% lower':'10% higher'} · ${cell(id+'-price',agePrice(row.priceUsd))}</b>
      <span>${cell(id+'-total',ageTotal(row.totalUsd))} &nbsp;<small>${cell(id+'-share',ageLabel(row.sharePct))}</small></span></div>
      <svg class="mr-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect width="100" height="8" class="mr-track"/><rect data-width="${id}" width="${row.sharePct??0}" height="8" class="mr-fill"/><line x1="50" x2="50" y1="0" y2="8"/></svg></div>`}).join('')}
    <p aria-live="polite">${cell('age-threshold',priceThreshold(v))}</p>
    <small>Older unit price · annualised premium for all five segments at year-end · humanoid share from 0 to 100%. The marker is 50%. This test runs separately from the time-on-cover estimate.</small>
    </figure></div>`;
  return {ages,quotes,profit,fees,floor:`<p id="mk-fee-floor">${floorText(channel)}</p>`};
}
