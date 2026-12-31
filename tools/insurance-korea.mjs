import assert from 'node:assert/strict';

export function checkKorea(d,ids){
  const k=d.motor.korea, a=d.observations.drones.korea;
  assert.deepEqual([a.source,k.source,k.comparison],['krkiri','krfss25','krfss24']);
  for(const id of [a.source,k.source,k.comparison])assert(ids.has(id));
  assert.equal(k.annual.length,10);
  assert.equal(k.distribution.length,5);
  assert.equal(k.firms.length,12);
  assert.equal(new Set(k.firms.map(f=>f.label)).size,k.firms.length);
  const sum=(rows,key)=>rows.reduce((s,row)=>s+row[key],0);
  k.annual.forEach((v,i)=>{
    assert.equal(v.year,2016+i);
    assert(Number.isSafeInteger(v.directKrwM)&&v.directKrwM>0);
    assert(Number.isSafeInteger(v.underwritingKrwM));
    assert(Math.abs(v.lossPct+v.expensePct-v.combinedPct)<0.001);
    assert(v.lossPct>0&&v.expensePct>0&&v.combinedPct<=115);
    assert.equal(v.combinedPct>100,v.underwritingKrwM<0);
    if(v.year>=2024)assert.equal(v.investmentKrwM+v.underwritingKrwM,v.totalKrwM);
    if(v.year>=2023){
      const parts=k.firms.map(f=>{
        assert(/^[A-Za-z]+$/.test(f.label)&&f.annual.length===3);
        const row=f.annual[v.year-2023];
        assert(row.year===v.year&&row.directKrwM>0&&row.lossPct>0&&Number.isSafeInteger(row.underwritingKrwM));
        return row;
      });
      for(const field of ['directKrwM','underwritingKrwM'])assert.equal(sum(parts,field),v[field]);
    }
  });
  k.distribution.forEach((v,i)=>{
    assert.equal(v.year,2021+i);
    assert.equal(v.platformPct===null,v.year<2024);
    assert(Math.abs(v.inPersonPct+v.phonePct+v.onlinePct+(v.platformPct??0)-100)<0.001);
    assert(v.fourLargestPct<=100&&v.fourLargestPct>0);
  });
  assert.equal(k.annual.at(-2).totalKrwM,589100);
  assert.equal(k.annual.at(-1).totalKrwM,95100);
  assert(k.firms.every(f=>f.annual.at(-1).underwritingKrwM<0));
  assert.deepEqual(a.annual.map(y=>y.year),[2022,2023,2024]);
  assert.deepEqual(a.products.map(t=>t.product),['Drone liability','Agricultural machinery']);
  const end=a.annual.at(-1);
  assert.equal(a.reports.year,end.year);
  assert.equal(a.reports.accidentReports,25);
  for(const key of ['contracts','premiumKrwM','paidKrwM']){
    assert([...a.annual,...a.products].every(y=>Number.isSafeInteger(y[key])&&y[key]>0));
    assert.equal(sum(a.products,key),end[key]);
  }
  for(const v of a.products){
    assert(v.year===end.year&&!('payments' in v));
    assert(Math.abs(v.paidKrwM/end.paidKrwM*100-v.reportedPaidPct)<0.1);
  }
  assert.deepEqual(a.annual.map(v=>v.payments),[158,255,424]);
}

export function koreaPanels({d,table,details,refs,link}){
  const {number:n,pct,diff}=globalThis.whyhumanoidMarket;
  const k=d.motor.korea,a=d.observations.drones.korea;
  const first=a.annual[0],end=a.annual.at(-1),[liability,farm]=a.products;
  const earlier=k.annual.at(-2),last=k.annual.at(-1),sales=k.distribution.at(-1);
  const signed=x=>(x<0?'−':'')+n(Math.abs(x)/1000,1);
  const unit=t=>t.premiumKrwM*1e6/t.contracts;
  const split=[['Contracts','contracts'],['Premium','premiumKrwM'],['Amount paid','paidKrwM']];
  const share=key=>100*farm[key]/end[key];
  const bars=split.map(([label,key])=>`<div class="mr-result" data-kr-mix="${key}">
    <div class="mr-line"><b>${label}</b><span>${pct(share(key),0)} farm</span></div>
    <svg class="mr-bar" viewBox="0 0 100 8" preserveAspectRatio="none" focusable="false" aria-hidden="true">
      <rect width="100" height="8" class="mr-second"/><rect width="${share(key)}" height="8" class="mr-fill"/>
    </svg></div>`).join('');
  const markets=`<div id="korea-drones" class="mr-halves mr-notes mr-focus">
    <div><h4>What do insured drones tell us about scale?</h4>
    <p class="mr-deck">In South Korea in ${end.year}, two drone insurance lines generated about <b>₩${n(1000*end.premiumKrwM/earlier.directKrwM,2)} per ₩1,000</b> of motor premium.</p>
    <p>The Korea Insurance Research Institute (KIRI) estimates ₩${n(end.premiumKrwM)}m in drone premiums. The financial supervisor reports ₩${n(earlier.directKrwM/1000,1)}bn in direct motor premiums. The comparison uses the same year and currency. It is a scale check. The drone series covers two products and sits outside our five robot segments.</p>
    <p>From ${first.year} to ${end.year}, contracts grew ${pct(diff(first.contracts,end.contracts))} and premiums grew ${pct(diff(first.premiumKrwM,end.premiumKrwM))}. Premium per contract fell ${pct(-diff(unit(first),unit(end)))} overall. That average can move when the mix of products changes.</p>
    ${refs(a.source,k.source)}
    <div class="mr-links"><a href="#korea-motor">Follow a decade of motor results ↓</a></div></div>
    <div><figure><figcaption>Farm cover accounts for most of the money paid out</figcaption>
    <p>South Korea · ${end.year} · Share within each measure</p>
    ${bars}
    <small>Amber shows drone cover under agricultural machinery insurance. Grey shows drone liability. The bars use published amounts. Labels round to whole percentages.</small></figure>
    <p>For farm cover the average premium was ₩${n(unit(farm))} per contract. For liability it was ₩${n(unit(liability))}. The policies protect against different losses. A contract count does not tell us how many individual aircraft were insured.</p>
    <p>KIRI counts ${end.payments} insurance payments and ${a.reports.accidentReports} accidents reported to regional aviation authorities in ${end.year}. The two systems serve different purposes. We cannot match a payment to an incident or estimate the share of unreported accidents.</p></div>
    </div>
    <p class="mr-note"><b>Who pays the premium?</b> For spraying drones in South Korea, <a href="#kr-nh-agri">Gyeongju</a> lists 70% support. ${link('https://agri.paju.go.kr/user/board/BD_board.view.do?bbsCd=2001&q_ctgCd=1018&seq=20260105160121013','Paju’s January 2026 notice')} lists 65% while funding lasts. On an illustrative ₩1m of fully eligible premium, that leaves ₩300,000 or ₩350,000 for the buyer. Local eligibility and budgets matter. Both calculations assume the same gross premium. Neither is a quote or a payment.</p>
    ${details('Check premiums and payments in won',`
      ${table('South Korea · Two drone products combined · Money in KRW million',['Year','Contracts','Premium','Payments','Amount paid','₩ per contract'],a.annual.map(v=>[v.year,n(v.contracts),n(v.premiumKrwM),n(v.payments),n(v.paidKrwM),n(unit(v))]))}
      ${table('South Korea · 2024 breakdown of the same totals · KRW million',['Cover','Contracts','Premium','Amount paid','Share of paid amount'],a.products.map(v=>[v.product,n(v.contracts),n(v.premiumKrwM),n(v.paidKrwM),pct(v.reportedPaidPct)]))}
      <p>KIRI, printed page 13, tables 4 and 5. KIRI gives the farm share of payments as ${pct(farm.reportedPaidPct)}. Dividing the published amounts in millions gives ${pct(share('paidKrwM'),2)}. The table keeps the source percentage. The last column of the annual table divides total premium by contracts.</p>
      <p>The paid amounts can include payments on older losses. A loss ratio also needs outstanding claims and the premium earned for the same period. Neither series gives us the cost per hour of flight.</p>`)}`;

  const bad=k.annual.filter(y=>y.underwritingKrwM<0).length;
  const chart=k.annual.map(y=>`<div class="mr-series" data-kr-year="${y.year}">
    <span>${y.year}</span><svg class="mr-bar" viewBox="0 0 115 16" preserveAspectRatio="none" focusable="false" aria-hidden="true">
      <rect width="115" height="16" class="mr-track"/>
      <rect width="${y.lossPct}" height="16" class="mr-fill"/>
      <rect x="${y.lossPct}" width="${y.expensePct}" height="16" class="mr-second"/>
      <line x1="100" x2="100" y1="-2" y2="18"/>
    </svg><b>${pct(y.combinedPct)}</b></div>`).join('');
  const margins=`<div id="korea-motor" class="mr-halves mr-notes mr-focus">
    <div><h4>Who earns money when underwriting loses?</h4>
    <p class="mr-deck">South Korean motor insurers lost <b>₩${signed(-last.underwritingKrwM)}bn</b> on underwriting in ${last.year}. Investment income of ₩${signed(last.investmentKrwM)}bn took the overall result to a profit of ₩${signed(last.totalKrwM)}bn.</p>
    <p>The market reported underwriting losses in ${bad} of these ${k.annual.length} years. Between ${earlier.year} and ${last.year}, direct premiums fell ${pct(-diff(earlier.directKrwM,last.directKrwM))}. Claims cost rose from ${pct(earlier.lossPct)} to ${pct(last.lossPct)} of earned premium. The expense ratio barely changed.</p>
    <p>The four largest groups held ${pct(sales.fourLargestPct)} of direct premiums. Online sales accounted for ${pct(sales.onlinePct)} of the market, while the separate platform channel accounted for ${pct(sales.platformPct)}. A distributor needs to cover its own costs from agreed fees.</p>
    <div class="mr-links"><a href="#market-economics">Test the distribution margin ↓</a><a href="#korea-drones">Compare with drones ↑</a></div>
    ${refs(k.source,k.comparison)}</div>
    <div><figure><figcaption>Motor costs per ₩100 of earned premium</figcaption>
    <p>South Korea · Combined ratio · Provisional release</p>
    ${chart}
    <small>Claims in amber, expenses in grey. The white mark at 100% is the underwriting break-even point. The scale runs from 0% to 115%. Investment income is separate.</small></figure></div>
    </div>
    ${details('Check the ten years and the investment result',`
      ${table('FSS · Motor underwriting, 2016 to 2025 · KRW billion',['Year','Direct premium','Claims','Expenses','Combined','Underwriting'],k.annual.map(v=>[v.year,signed(v.directKrwM),pct(v.lossPct),pct(v.expensePct),pct(v.combinedPct),signed(v.underwritingKrwM)]))}
      ${table('FSS · Underwriting plus investment · KRW billion',['Year','Underwriting','Investment','Total'],[earlier,last].map(v=>[v.year,signed(v.underwritingKrwM),signed(v.investmentKrwM),signed(v.totalKrwM)]))}
      <p>The Financial Supervisory Service (FSS) divides incurred losses and expenses by earned premium after reinsurance adjustments. Applying that ratio to gross written premiums would mix different amounts.</p>
      <p>For 2024, page 3 of the earlier release gives ₩598.1bn. Its own components sum to ₩${signed(earlier.totalKrwM)}bn. We use that sum because both releases report it on page 1. The 2025 release is provisional.</p>`)}
    ${details('Compare distribution and individual insurers',`
      ${table('FSS · Share of motor premium by channel and share held by the four largest insurers',['Year','In person','Phone','Online','Platform','Top four'],k.distribution.map(v=>[v.year,pct(v.inPersonPct),pct(v.phonePct),pct(v.onlinePct),v.platformPct===null?'Unlisted':pct(v.platformPct),pct(v.fourLargestPct)]))}
      ${table('FSS · 2025 direct premiums and claims ratios, with three years of underwriting results · KRW billion',['Company','Premium 2025','Claims 2025','Result 2023','Result 2024','Result 2025'],k.firms.map(f=>[f.label,signed(f.annual.at(-1).directKrwM),pct(f.annual.at(-1).lossPct),...f.annual.map(v=>signed(v.underwritingKrwM))]))}
      <p>All ${k.firms.length} reporting rows show an underwriting loss for ${last.year}. Carrot covers January to September before its October merger with Hanwha. Yebyeol, formerly MG, is a preliminary close. The top four share cuts across channels. The FSS lists platforms separately from 2024. The <a href="#market-data">motor CSV</a> includes every company and year from page 6.</p>`)}
    <p class="mr-note"><b>For a robot fleet</b>, separate equipment damage from third-party liability. Compare the premium earned, repair bills, payments to others, outstanding claims and service costs for each use. A rental operator with a low premium may still face a large deductible or a long wait for parts.</p>`;
  return {markets,margins};
}
