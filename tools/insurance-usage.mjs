import assert from 'node:assert/strict';
import '../insurance/usage.js';

const {explain,fields,defaults,usd,days}=globalThis.whyhumanoidUsage;

// Quoted alternatives and billing rules. No conversion between currencies or product types.
export function usageRows(){
  const mower=(key,id,kind,rate,excess,note,ref)=>[key,id,'France','Mower',kind,'EUR','year',rate,null,excess,note,ref];
  const drone=(limit,period,value,basis)=>['us-'+limit+'m-'+period,'skywatch','United States','Drone',basis,
    'USD',period,value,limit*1e6,null,'Liability example. Check flight, location and user. No assumption of hull insurance.','us-skywatch-hour'];
  const fact=(key,id,country,type,kind,unit,value,note,ref)=>[key,id,country,type,kind,null,unit,value,null,null,note,ref];
  return [
    mower('fr-home','fr-automower','Published premium',92,288,'Private Husqvarna below EUR 4600 incl. tax. Natural catastrophe exception.','fr-robot-priv'),
    mower('fr-own','fr-automower-pro','Published premium',92,288,'Tracked, bought outright for own grounds. Up to five. Annual basis read with FAQ.','fr-robot-pro'),
    mower('fr-hire','fr-automower-pro','Published premium',116,288,'Tracked, landscaper, municipal or rented. Up to five. Different eligibility.','fr-robot-pro'),
    mower('fr-other','fr-other-mower','Starting premium',92,288,'Other makes, private. EUR 600 excess for specified theft or vandalism without forced entry.','fr-robot-other'),
    drone(1,'hour',14,'Stated average'),drone(1,'month',62,'Starting price'),drone(1,'year',750,'Starting price'),
    drone(2,'hour',25,'Stated average'),drone(2,'month',108,'Example'),drone(2,'year',1131,'Starting price'),
    fact('us-block', 'skywatch','United States','Drone','Available blocks','hours',null,
      '1, 2, 4 or 8 hours. Hourly excludes hull. Monthly commercial hull is optional.','us-skywatch-terms'),
    fact('gb-day',null,'United Kingdom','Car','Daily billing cap','miles per day',150,
      'By Miles. Fixed cost and mileage charge. Unplugging the tracker can trigger the daily maximum.','uk-bymiles-availability'),
    fact('us-day',null,'United States','Car','Missing readings','miles per day',40,
      'Milewise. Daily rate plus mileage. Default Mileage Use applies if mileage is not received.','us-allstate-day'),
    fact('es-flex',null,'Spain','Car','Historical portfolio','policies',743,
      'Spanish 2025 transfer file. FLEX renewals stopped on 1 February 2025. No inference about the cause.','es-hello-pliego'),
    fact('fr-season','fr-pool-lease','France','Pool cleaner','Lease term','hire months per year',4,
      'Five-year arrangement. The renter bears transit risk. No proof of the purchased insurance.','fr-interco')
  ];
}

export function usageFile(records,sources,make){
  const rows=usageRows();
  const byId=new Map(records.map(r=>[r.id,r]));
  assert.equal(new Set(rows.map(a=>a[0])).size,rows.length);
  const links={'fr-home':['fr-robot-huscg'],'fr-own':['fr-robot-faq','fr-robot-huscg'],
    'fr-hire':['fr-robot-faq'],'fr-other':['fr-robot-cg'],'es-flex':['es-hello-boe']};
  const verified=rows.map(([key,id,market,robot,kind,ccy,unit,value,limit,excess,note,ref])=>{
    const article=byId.get(id);
    assert(!id||article?.market===market,key);
    assert(!ccy||Number.isSafeInteger(value)&&value>0);
    if(robot==='Mower'){
      assert.equal(article.source,sources[ref].url);
      assert(article.cost.includes('€'+value) && article.excess.includes('€'+excess),key);
    }
    if(robot==='Drone')assert(article.source===sources['us-skywatch-hour'].url);
    const more=(links[key]||[]).map(k=>sources[k].url).join(' | ');
    return [key,id,market,robot,kind,ccy,unit,value,limit,excess,note,sources[ref].checked,sources[ref].url,more];
  });
  return make('usage-prices.csv','Use, time and price',
    ['example_id','record_id','market','subject','basis','currency','unit','value','liability_limit',
     'general_excess','conditions','reviewed','source_url','related_urls'],verified);
}

export function usageExample({records,sources,esc,link}){
  const idset=new Set(records.map(r=>r.id));
  const open=(id,label)=>{
    assert(idset.has(id));
    return `<a data-open="${id}" href="#${id}">${esc(label)}</a>`;
  };
  const src=id=>link(sources[id].url,sources[id].name);
  const rows=usageRows();
  const val=k=>rows.find(r=>r[0]===k)[7];
  const own=val('fr-own'),hire=val('fr-hire');
  const gap=((hire/own-1)*100).toFixed(1);
  const result=explain(defaults);
  const names=['Flat annual price · USD','Annual base · USD','Each charged day · USD','Logged days','Days without logs'];
  const inputs=fields.map((k,i)=>`<label>${names[i]}<input id="usage-${k}" required type="number" step="${i<3?'0.01':'1'}" min="${i===0?'0.01':'0'}" max="${i<2?1000000:i===2?10000:365}" value="${defaults[k]/(i<3?100:1)}" aria-describedby="usage-rule"></label>`).join('');
  const bars=['flat','low','high'].map((k,i)=>{
    const label=[`Flat price`,days(defaults.logged),days(defaults.logged+defaults.unknown)][i];
    const note=['Full year',usd(defaults.base)+' + '+defaults.logged+' × '+usd(defaults.day),'Counting '+days(defaults.unknown)+' without logs'][i];
    return `<li><div><span id="usage-${k}-label">${label}</span> <b id="usage-${k}-amount">${usd(result[k])}</b></div>
      <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="8" fill="var(--edge)"></rect><rect id="usage-${k}-bar" width="${result.widths[i]}" height="8" fill="${i===0?'var(--ink)':'var(--amber)'}"></rect></svg>
      <small id="usage-${k}-note">${note}</small></li>`;
  }).join('');
  const rates=[1,2].map(n=>{
    const get=term=>val('us-'+n+'m-'+term);
    return `<tr><th scope="row">$${n}m</th><td>~${usd(100*get('hour'))}</td><td>${n===1?'From ':''}${usd(100*get('month'))}</td><td>From ${usd(100*get('year'))}</td></tr>`;
  }).join('');
  return `<div id="usage-pricing" class="unit-log">
    <span class="eyebrow">Annual or by use · hypothetical robot</span>
    <h3>How many days make an annual policy cheaper?</h3>
    <p>A hire company needs protection between jobs. Compare one flat price with a year of storage and transport plus a charge for each operating day. Assume both cover the same risks, limits, deductibles and dates.</p>
    <div class="usage-grid"><div>
      <h4>One robot over 365 days</h4>
      <p class="usage-context">Illustration in US dollars. These inputs are independent of the market forecast. A day without a reading could be idle or active.</p>
      <div class="js usage-controls">${inputs}</div>
      <p class="js" id="usage-rule">Use separate counts for logged days and days without logs. Annual prices up to $1m, daily price up to $10,000. The base and day rate may be zero.</p>
      <noscript>Here the flat annual price is $650. The alternative costs $250 plus $5 per day with 60 confirmed days and 30 unverified days.</noscript>
      <div class="js refs"><button type="button" id="usage-reset">Reset</button><button type="button" id="usage-save" title="One row for every possible number of charged days">My 366 prices · CSV ↓</button></div>
    </div><div class="usage-out">
      <p role="alert" id="usage-bad"></p>
      <div id="usage-result">
        <h4 id="usage-headline">${result.headline}</h4>
        <ol class="usage-bars" aria-label="Annual cost for three billing assumptions">${bars}</ol>
        <div role="status" aria-atomic="true"><p id="usage-detail">${result.detail}</p><p id="usage-crossover">${result.crossover}</p></div>
      </div>
    </div></div>
    <p>The lower bill counts only logged use. The upper bill counts every unverified day too. Billing and eligibility for a claim are separate questions. Confirm what happens during an outage and when the operator can correct the record.</p>
    <div class="refs"><a href="#risk-missing-log">When the robot goes offline →</a><a href="#risk-handover">Check the gaps in a hire →</a><a href="./usage-prices.csv" download>Published examples · CSV ↓</a></div>
    <h4>How motor insurers handle the meter</h4>
    <div class="usage-refs">
      <div><b>UK · ${val('gb-day')} miles</b><p>By Miles charges for parked cover plus mileage. The daily charge has a mileage cap. Unplugging the tracker can trigger the maximum charge and put the policy at risk.</p>${src('uk-bymiles-availability')}</div>
      <div><b>US · ${val('us-day')} miles</b><p>Allstate’s Milewise deducts a daily charge even on idle days. Its FAQ describes a default mileage charge when the device does not report. This is a fallback, not a daily cap.</p>${src('us-allstate-day')}</div>
    </div>
    <p><b>Spain · a discontinued product.</b> Hello Insurance stopped renewing its day-based FLEX policies on 1 February 2025. The 2025 transfer document recorded ${val('es-flex')} remaining policies. The later order authorised the portfolio transfer to Ges. The documents do not establish why FLEX closed or how profitable it was.</p>
    <div class="refs">${src('es-hello-pliego')} ${src('es-hello-boe')}</div>
    <h4>What a shorter policy can leave out</h4>
    <p>${open('skywatch','SkyWatch’s US drone guide')} illustrates liability rates at two limits. Hourly plans run for 1, 2, 4 or 8 hours and exclude hull damage. Commercial monthly plans can add hull protection. Indoor and event conditions also differ.</p>
    <div class="scroll" tabindex="0" role="region" aria-label="US drone insurance by duration"><table><thead><tr><th>Liability</th><th>Hourly average</th><th>Month</th><th>Year</th></tr></thead><tbody>${rates}</tbody></table></div>
    <p>Six separate one-hour flights at the $2m example average would cost ${usd(6*100*val('us-2m-hour'))}. The monthly example is ${usd(100*val('us-2m-month'))}. The guide mixes averages and starting prices. Get quotes for the same flight profile and cover before inferring savings.</p>
    <div class="refs">${src('us-skywatch-hour')} ${src('us-skywatch-terms')} <a href="#market-timing">Compare time on cover →</a></div>
  </div>
  <div id="rental-terms" class="unit-log">
    <span class="eyebrow">France · professional mowers</span>
    <h3>What changes when the robot is rented?</h3>
    <p>For up to five geolocated Husqvarna mowers, the ${open('fr-automower-pro','MMA agency Robot Assur')} lists two prices including the levy. The gap is <b>€${hire-own} per unit, or ${gap}%</b>. Rental status, buyer and use can all change between these groups.</p>
    <ul class="usage-couplet">${[[own,'Business buys outright for its own grounds'],[hire,'Rented mower, landscaper or local authority']].map(([value,label])=>`<li><span>${label}</span><svg aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none"><rect width="100" height="6" fill="var(--edge)"></rect><rect width="${Number((100*value/hire).toFixed(3))}" height="6" fill="var(--amber)"></rect></svg><strong>€${value}</strong></li>`).join('')}</ul>
    <p>For five eligible machines that is €${5*own} versus €${5*hire} a year before any change in terms. The agent describes a €6,000 ceiling, €288 excess and five years of replacement value. Confirm the current schedule and how the ceiling applies across a fleet.</p>
    <div class="refs">${src('fr-robot-pro')} ${src('fr-robot-faq')} ${src('fr-robot-huscg')}</div>
    <h4>Check the schedule before estimating a payment</h4>
    <p>Page 3 of the general Automower wording shows indexed amounts using an October 2014 reference. Page 20 describes one highest applicable excess when a single incident affects several machines. Ask which current terms and endorsements apply to the equipment involved.</p>
    <p>For private users, ${open('fr-automower','Husqvarna cover')} at €92 and ${open('fr-other-mower','other makes')} from €92 differ on replacement value and theft. The other-makes wording describes a recovery subscription that can affect the theft excess. A fitted tracker alone need not settle that question.</p>
    <div class="refs">${src('fr-robot-cg')} <a href="#age-pricing">Compare age bands →</a></div>
    <h4>A lease can transfer responsibility to the renter</h4>
    <p>For a ${open('fr-pool-lease','pool robot in Gueugnon')}, the renter bears transit risk. At commissioning the agreement assigns insurance to the site or, failing that, the renter. The four months of rental each year do not tell us who covers the other eight. Ask where the robot is kept and who has custody.</p>
    <div class="refs">${src('fr-interco')} <a href="#history-gueugnon">Follow the lease →</a> <a href="#risk-handover">Review a handover →</a></div>
  </div>`;
}
