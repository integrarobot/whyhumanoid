import assert from 'node:assert/strict';
import '../insurance/market.js';

const {economics,channel,number:n,usd}=globalThis.whyhumanoidMarket;

// The observation fixes only the unit count used for a stress test. No policy is inferred.
export const fleetExamples=Object.freeze([
  [4,'Dallas','2026-04-04','Robots reported at one event rental company. Models and insurance schedule not established.','dallas-fleet'],
  [5,'Hangzhou','2025-04-30','G1-U2 units purchased by a rental venture. Purchase count, not confirmed active stock.','pedaily-hire'],
  [7,'Wuhan','2026-04-21','Humanoids reported by one owner. Five robot dogs excluded.','jinan-rental'],
  [11,'Beijing','2026-04-21','Humanoids reported by one rental business. Eight robot dogs excluded.','jinan-rental'],
  [20,'Dallas','2026-04-04','Year-end ambition at the same Dallas company. Also the calculator default. Not verified as achieved.','dallas-fleet']
]);

export function accountSizes(sources){
  assert.deepEqual(channel,{reachable:200,size:20,conversion:25,price:650,fee:12,service:35,fixed:50000});
  return fleetExamples.map(([size,place,date,scope,key])=>{
    assert(sources[key]?.url?.startsWith('https://') && sources[key].checked>=date);
    const v=economics({...channel,size});
    const wins=Math.ceil(v.minBound/size),reach=Math.ceil(100*wins/channel.conversion);
    const cost=channel.fixed+channel.service*v.bound;
    assert(v.contribution===v.fee-cost && v.contribution<=0);
    return {size,place,date,scope,key,url:sources[key].url,...v,cost,wins,reach};
  });
}
export function fleetFile(sources,make){
  const v=channel;
  return make('fleet-size.csv','Fleet sizes and distribution costs',
    ['source_place','publication_date','reported_number','what_was_counted','source_url','illustrative_units_per_account','reachable_accounts','conversion_pct','price_usd_per_unit_year','fee_pct','service_usd_per_unit_year','fixed_usd_year','covered_units','premium_usd','fee_income_usd','distribution_cost_usd','shortfall_usd','unit_contribution_usd','minimum_paying_units','minimum_whole_accounts','required_reachable_accounts'],
    accountSizes(sources).map(x=>[x.place,x.date,x.size,x.scope,x.url,x.size,v.reachable,v.conversion,v.price,v.fee,v.service,v.fixed,x.bound,x.premium,x.fee,x.cost,-x.contribution,x.unit,x.minBound,x.wins,x.reach]));
}
export function fleetExample({sources,table,details,link}){
  const rows=accountSizes(sources),first=rows[0],last=rows.at(-1),v=channel;
  const bars=rows.map(r=>`<div class="mr-result" data-fleet-size="${r.size}">
    <div class="mr-line"><b>${r.size} robots per account</b><span>${n(r.reach)} prospects</span></div>
    <svg class="mr-bar" viewBox="0 0 100 8" preserveAspectRatio="none" focusable="false" aria-hidden="true">
      <rect width="100" height="8" class="mr-second"/><rect width="${100*r.reach/first.reach}" height="8" class="mr-fill"/>
    </svg></div>`).join('');
  const math=table('Annual distribution at the original 200 prospects',
    ['Robots per account','Covered units','Premium','Fee income','Costs','Shortfall','Accounts needed to break even'],
    rows.map(r=>[n(r.size),n(r.bound),'$'+n(r.premium),'$'+n(r.fee),'$'+n(r.cost),'$'+n(-r.contribution),n(r.wins)]));
  const evidence=table('What the reports actually counted',
    ['Location','Count','Meaning and limits','Source'],
    rows.map(r=>[r.place,n(r.size),r.scope,link(r.url,sources[r.key].name)]));
  return `<div id="fleet-size" class="mr-halves mr-notes mr-focus">
    <div><h4>How many fleet owners would you need?</h4>
    <p class="mr-deck">At four robots per account, a distributor would need <b>${n(first.reach)} eligible prospects</b>. At twenty, it would need ${n(last.reach)}.</p>
    <p>In April 2026, ${link(first.url,'CBS Texas')} reported four robots at a Dallas rental business and a goal of twenty by year-end. The ${link(sources['dallas-staff'].url,'operator')} describes staffed bookings. Neither source tells us how many machines share a policy.</p>
    <p>In China, two interviews reported seven and eleven humanoids, separately from robot dogs. A different venture bought five G1-U2 units. These examples test the assumed account size. They do not form an industry average.</p>
    <div class="mr-links"><a href="#case-jinan-fair">A dispute after a fall in Jinan →</a><a href="#history-g1">G1 history →</a></div>
    </div>
    <div><h4>Eligible prospects needed to cover costs</h4>
    <p>Fixed illustration at ${v.conversion}% conversion. Each customer insures every machine in one contract.</p>
    ${bars}
    <p>Each unit earns ${usd(first.unit)} after service costs. Covering ${usd(v.fixed)} a year takes ${n(first.minBound)} units. Round up to whole customers, then divide by the conversion rate and round up again.</p></div>
  </div>
  ${details('Check the break-even arithmetic and the original reports',`<p>This comparison holds the defaults constant when you edit the calculator. It assumes ${usd(v.price)} per unit per year, a ${v.fee}% fee and ${usd(v.service)} in annual service costs per robot. The shortfall is the distributor’s annual cost less fee income. Extra costs per account would increase it.</p>${math}
   <p>These are dated reports of ownership, purchases or plans. They are separate from the hypothetical costs above. The two Dallas counts refer to the same company. Never add them together.</p>${evidence}
   <div class="mr-links"><a href="./fleet-size.csv" download>Fleet examples and assumptions · CSV ↓</a></div>`,'id="fleet-calculations"')}`;
}
