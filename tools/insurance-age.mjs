import assert from 'node:assert/strict';

const labels=['Year 1','Year 2','Year 3','Used or year 4+'];
const compact=['Y1','Y2','Y3','4+'];
const fmt=x=>x.toLocaleString('en-GB');
const percent=value=>Number((100*value).toFixed(1))+'%';
const ids=['miimo-520','miimo-3000','miimo-2500','miimo-4000'];
const idset=new Set(ids);

// A blank means there is no separate amount in this schedule. Never treat it as a zero premium.
export function machines(records,sources){
  const indexed=new Map(records.map(r=>[r.id,r]));
  const included=indexed.get('miimo-included');
  assert(included?.pricing==='Bundled' && included.cost===null &&
    included.source===sources['miimo-plan'].url);
  assert(records.filter(r=>Object.hasOwn(r,'miimo')).every(r=>idset.has(r.id)));
  return ids.map((id,i)=>{
    const row=indexed.get(id);
    assert(row?.market==='Japan' && row.category==='Lawn care' && row.pricing==='Published rate');
    assert(row.source===sources['miimo-prices'].url && row.miimo?.length===4);
    for(const [band,pair] of row.miimo.entries()){
      if(i>=2 && band<2)assert.equal(pair,null,'No separate Live price in the first two years');
      else assert(Array.isArray(pair) && pair.length===2 &&
        pair.every(n=>Number.isSafeInteger(n) && n>0) && pair[1]<pair[0],id);
    }
    const sequence=k=>row.miimo.filter(Boolean).map(pair=>fmt(pair[k])).join(' / ');
    assert.equal(row.cost,'JPY '+sequence(1));
    assert.equal(row.limit,'Insured values · JPY '+sequence(0));
    return row;
  });
}

export function priceFile(records,sources,make){
  const rows=machines(records,sources).flatMap(r=>r.miimo.map((pair,i)=>[
    r.id,r.robot,labels[i],pair?'Optional price listed':'Purchase benefit only in this table',
    pair?.[0],pair?.[1],'JPY','Interval not stated','SJ25-08434',r.checked,r.source,sources['miimo-plan'].url
  ]));
  return make('mower-prices.csv','Mower age and value',
    ['record_id','model','age_or_status','price_status','insured_value','premium','currency',
      'billing_interval','sheet_id','reviewed','schedule_url','benefits_url'],rows);
}

export function mixExample(bands){
  assert(bands.length===4 && bands.every(pair=>Array.isArray(pair) && pair.length===2 &&
    pair.every(n=>Number.isSafeInteger(n) && n>0)));
  const first=bands[0],last=bands.at(-1),allNew=100*first[1];
  const mixed=bands.reduce((a,t)=>a+25*t[1],0);
  return {allNew,mixed,priceDrop:1-last[1]/first[1],sumDrop:1-last[0]/first[0],mixDrop:1-mixed/allNew};
}

export function ageExample({records,sources,esc,link}){
  const rows=machines(records,sources),bands=rows[0].miimo;
  const {allNew,mixed,priceDrop,sumDrop,mixDrop}=mixExample(bands);
  const related=(id,title)=>{
    assert(records.some(r=>r.id===id));
    return `<a href="#${id}" data-open="${id}">${esc(title)}</a>`;
  };
  const bars=k=>bands.map((pair,i)=>{
    const frac=pair[k]/bands[0][k],w=Number((100*frac).toFixed(4));
    assert(w>0 && w<=100);
    return `<li><span>${compact[i]}</span><svg aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none"><rect width="100" height="8" fill="var(--edge)"/><rect width="${w}" height="8" fill="var(--amber)"/></svg><strong>${percent(frac)}</strong></li>`;
  }).join('');
  const table=rows.map(r=>`<tr><th scope="row">${related(r.id,r.robot.replace(/^Honda (Grass )?Miimo /,''))}</th>${r.miimo.map(pair=>pair?`<td><b>${fmt(pair[1])}</b><small>${fmt(pair[0])} insured</small></td>`:'<td>Included<small>No separate price</small></td>').join('')}</tr>`).join('');
  return `<div class="unit-log" id="age-pricing">
    <span class="eyebrow">Japan · age and resale</span>
    <h3>What happens to premiums as robots age?</h3>
    <p>For Honda’s HRM520, the insured value falls by <b>${percent(sumDrop)}</b> between the first and last bands. The listed premium falls by <b>${percent(priceDrop)}</b>. Each chart shows the share of the year-one amount on a 0–100% scale. The last band includes used machines of any age.</p>
    <div class="two">
      <div><h4>Insured value · HRM520</h4><ul class="mower-bars">${bars(0)}</ul></div>
      <div><h4>Premium · HRM520</h4><ul class="mower-bars">${bars(1)}</ul></div>
    </div>
    <p><b>The same 100 machines, a different mix.</b> At the first-year price, 100 HRM520s add up to JPY ${fmt(allNew)}. With 25 in each band the total is JPY ${fmt(mixed)}, down ${percent(mixDrop)}. Both examples assume every machine buys the option. These are sums of listed prices. The sheet does not specify the billing interval.</p>
    <h4>Optional premium and insured value · JPY</h4>
    <p>Sompo Japan’s October 2025 schedule covers accidental damage, transport, theft, lightning and flood. The Live models have purchase benefits for two years. A blank tariff does not establish zero cost to the provider.</p>
    <div class="scroll" role="region" aria-label="Honda premium and insured value by age, in yen" tabindex="0"><table><thead><tr><th scope="col">Model</th>${labels.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div>
    <div class="refs">${link(sources['miimo-prices'].url,'Price sheet · SJ25-08434')} ${related('miimo-included','Purchase benefits')} <a href="#history-miimo">Model history →</a> <a href="./mower-prices.csv" download>16 model and age combinations · CSV ↓</a></div>
    <h4>Age can also change the claim</h4>
    <p>The ${related('air-fr-hull','French drone guide')} reduces replacement value by 10% at 13–24 months, 20% at 25–36 and 30% from month 37. In ${related('baloise-be','Belgium')}, Baloise’s July 2025 wording ties the reduction to technical obsolescence preventing repair or replacement. The schedule takes 2% of declared value per month from month 13, capped at 50%.</p>
    <p>Ask for three figures at renewal. What is the price, how much is insured and what would the owner receive after depreciation and the excess? The <a href="#market-model">market model</a> uses a constant annual price for each segment. Applying these contract-specific reductions worldwide would require data on ages, renewals and wording by market.</p>
    <div class="refs"><a href="#risk-renewal">Review a transfer →</a><a href="#risk-substitution">Check a replacement →</a><a href="#benchmark">Compare retained costs →</a></div>
  </div>`;
}
