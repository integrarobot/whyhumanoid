import assert from 'node:assert/strict';

// Each release reports the share of lightning cases involving a mower. No fleet denominator.
const shares = [
  [2015,14,'about','lightning damage cases in the insurer review','folksam-2022'],
  [2017,25,'one quarter','reported lightning damage in houses','folksam-2018'],
  [2019,38,'reported','lightning damage cases in the insurer review','folksam-2022'],
  [2020,39.3,'reported','lightning cases among homeowners','folksam-2021'],
  [2021,44,'over','lightning damage cases in the insurer review','folksam-2022']
];
const tiers = [['Mellan',40000,1800],['Stor',80000,900]];
const amount = n=>n.toLocaleString('en-GB');
const annualReview = 'folksam-2022';
const exampleBill = 3000;

export function repairSplit(eligible, deductible) {
  assert([eligible,deductible].every(x=>Number.isSafeInteger(x)&&x>=0));
  const owner = Math.min(eligible,deductible);
  return {owner, payment:eligible-owner};
}

export function householdExample({record, sources, src, recordLink}) {
  const ifHome=record['if-sweden-mower'], folk=record['folksam-mower'];
  for(const entry of [ifHome,folk]){
    assert(entry.market==='Sweden' && entry.category==='Lawn care');
    assert(entry.cost===null && entry.pricing==='Bundled','A household premium cannot serve as a mower price');
  }
  for(const [tier,limit,excess] of tiers){
    assert(folk.limit.includes(tier+' SEK '+amount(limit)));
    assert(folk.excess.includes(tier+' SEK '+amount(excess)));
    assert(exampleBill<limit);
  }
  const csv=['insurer,market,year,peril,item,share_pct,qualifier,denominator,source_url'];
  for(const [year,value,qualifier,base,ref] of shares){
    assert(value>0 && value<100 && sources[ref].url.startsWith('https://nyhetsrum.folksam.se/'));
    const row=['Folksam','Sweden',year,'lightning','robotic lawn mower',value,qualifier,base,sources[ref].url];
    assert(row.every(cell=>!/^[=+@-]|[,"\n\r]/.test(cell)));
    csv.push(row.join(','));
  }
  const bars=shares.filter(row=>row[4]===annualReview).map(([year,value,qualifier])=>{
    const prefix=qualifier==='about'?'≈':qualifier==='over'?'&gt;':'';
    return `<li><span>${year}</span><svg aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none"><rect width="100" height="8" fill="var(--edge)"/><rect width="${value}" height="8" fill="var(--amber)"/></svg><strong>${prefix}${value}%</strong></li>`;
  }).join('');
  const bills=tiers.map(([name,,excess])=>{
    const {owner,payment}=repairSplit(exampleBill,excess);
    return `<tr><th scope="row">${name}</th><td>${amount(owner)}</td><td>${amount(payment)}</td></tr>`;
  }).join('');
  const html=`<div class="unit-log" id="mower-cover">
<span class="eyebrow">Sweden · household cover</span>
<h3>What does a mower add to a home policy?</h3>
<p>A mower can be insured without a separate premium. To measure that extra cost, compare two quotes for the same home with the same limits and deductible, changing only the mower cover. Neither insurer publishes that comparison here.</p>
<div class="two">
<div>
<h4>Which claims involve a mower?</h4>
<p>Folksam recorded which lightning damage cases involved a robotic mower. Each bar spans 0 to 100% of those cases.</p>
<ul class="mower-bars">${bars}</ul>
<p>Mowers featured in more than 44% of cases in 2021. Estimating the annual risk for one mower would require a count of the insured machines and time on cover. Folksam gives no share of payments.</p>
<div class="refs">${src(annualReview)} <a href="./mower-claims.csv" download>Five observations · CSV ↓</a></div>
</div>
<div>
<h4>Who pays for a repair?</h4>
<p>Suppose Folksam values an eligible household repair at SEK ${amount(exampleBill)} before the deductible. This example uses the two published deductibles.</p>
<table class="mower-split" aria-label="Illustrative split of the repair in SEK"><thead><tr><th scope="col">Tier</th><th scope="col">Owner</th><th scope="col">Insurer</th></tr></thead><tbody>${bills}</tbody></table>
<p>The owner pays SEK ${amount(tiers[0][2]-tiers[1][2])} less with Stor for this repair. Estimating the saving over a year also requires the extra premium and the likelihood of a covered repair.</p>
<div class="refs">${recordLink(folk.id)} ${src('folksam-claims')}</div>
</div></div>
<div class="related"><span class="kicker">When cover applies</span>${recordLink(ifHome.id)} ${src('if-terms')}</div>
<p>The Swedish insurer If includes lightning damage in basic house cover. Its guide says theft of an unlocked mower requires Villa Extra or Stor.</p>
<p>In Norway, If received theft reports for 25 to 30 mowers in summer 2021. The most expensive one cost nearly NOK 30,000 new. The insurer gave no payment amount. ${src('if-loss')}</p>
<details><summary>What is included in the CSV?<span class="mark"></span></summary>
<p>Folksam’s July 2022 review supplied the three chart values. The bar for 2021 stops at the stated threshold. Two earlier releases separately reported one quarter of lightning damage in houses in 2017 and 39.3% of homeowners’ lightning cases in 2020. The CSV keeps each source and population distinct. These observations stay outside our count of individual incidents.</p>
<div class="refs">${src('folksam-2018')} ${src('folksam-2021')}</div></details>
<p><a href="#market-evidence">See how the market model treats household robots →</a></p>
</div>`;
  return {html,csv:csv.join('\n')+'\n'};
}
