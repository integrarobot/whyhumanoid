import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {checkMarket} from './insurance-market.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const d=JSON.parse(read('tools/insurance-market.json'));
const day=JSON.parse(read('tools/insurance-records.json')).date;
const {inputs,ageSensitivity,ageLabel,priceThreshold,channelFloor,floorText,channel,economics,
  motorCsv,exportsFor,example,estimate,years}=globalThis.whyhumanoidMarket;
const work=inputs(d,1);
const near=(x,y)=>assert(Math.abs(x-y)<Math.max(1e-6,Math.abs(y)*1e-11),x+' vs '+y);
const ie=d.motor.ireland;
const page=read('insurance/index.html').toString('utf8');

test('pricing differences use matched Irish consumer profiles, without imputing a quote count',()=>{
  checkMarket(d,day);
  const a=ie.online.profiles;
  assert.equal(a.length,16);
  near(a[9].medianEur/a[0].medianEur,620.55/442.165);
  assert.equal((a[13].highEur/a[13].lowEur).toFixed(2),'5.88');
  assert.match(page,/40\.3% higher/);
  assert.match(page,/online price for some profiles/);
  assert.equal(a.filter(q=>q.highEur>3000).length,3);
  assert(Object.keys(a[0]).every(k=>!['Applicant','Location','insurers','quotes'].includes(k)));
  assert.equal(ie.switching.surveySize,127);
  assert.equal(ie.switching.switchedPct,9);
});
test('Irish accounts give earned loss ratios, signed prior reserves and separate fee denominators',()=>{
  const {profit:p,claims:c,income:i,distribution:b}=ie.annual;
  assert.deepEqual(p[7],{year:2023,currentEurM:-18.2,priorEurM:123.2,operatingEurM:105});
  assert.equal((p[9].priorEurM/p[9].operatingEurM*100).toFixed(1),'55.7');
  assert.equal(c.lossRatioPct,67);
  assert.notEqual(Math.round(c.claimsPerPolicyEur/c.writtenPerPolicyEur*100),c.lossRatioPct);
  assert.equal(c.currentGrossPct,99.1);
  assert.equal(i.afterTaxEurM,89);
  assert.deepEqual([b.thirdPartyPct,b.thirdPartySalesPct,b.thirdPartyServicesPct],[48,10,2]);
  const csv=motorCsv(d).trim().split('\r\n');
  assert.equal(csv.filter(x=>x.startsWith('"iequotes",')).length,101);
  assert.equal(csv.filter(x=>x.startsWith('"iencid",')).length,63);
  assert(csv.some(x=>x.includes('"pct_third_party_earned",10')));
  assert(csv.some(x=>x.includes('"online_profile_1","median","EUR_quoted",442.165')));
  assert(csv.some(x=>x.includes('"prior_reserves","EUR_m",-49.8')));
});
test('validation rejects a broken quote range, changed basis, duplicated year and lost source',()=>{
  for(const fn of [
    v=>v.online.profiles[2].highEur=200,
    v=>v.online.profiles[9].valueEur=10,
    v=>v.online.source='sigma26',
    v=>v.annual.claims.currentGrossPct=93,
    v=>v.annual.distribution.thirdPartyTotalPct=10,
    v=>v.annual.profit[6].year=2023,
    v=>v.annual.profit[0].priorEurM=49.8,
    v=>v.annual.income.afterTaxEurM=500]){
    const copy=structuredClone(d);
    fn(copy.motor.ireland);
    assert.throws(()=>checkMarket(copy,day));
  }
});
test('earlier shipment prices move the 2035 majority without changing volumes',()=>{
  const a=ageSensitivity(work,2035);
  near(a.newPaid,441000);
  near(a.olderPaid,779459.889399);
  near(a.parityPriceUsd,599.47668833);
  near(a.parityPriceUsd*a.olderPaid+a.newUsd,a.othersUsd);
  near(a.results[1].totalUsd,1496552068.48296);
  near(a.results[1].changeUsd,-50664892.810947);
  assert.equal(ageLabel(a.results[1].sharePct),'49.6% humanoid');
  assert.equal(ageLabel(a.results[0].sharePct),'51.3% humanoid');
  assert.equal(ageLabel(a.results[2].sharePct),'52.8% humanoid');
  assert.match(priceThreshold(a),/7\.8% below/);
});
test('all case rows reconcile to independent year-end estimates, including a distinct custom case',()=>{
  const own=structuredClone(work);
  own[1].price=702.15;own[1].kept=23.5;own[1].life=3;own[2].take30=55;
  const full=exportsFor(d,own,example,channel);
  let observations=0;
  full.ageSensitivity.cases.forEach((g,i)=>{
    const groups=i===3?own:inputs(d,i);
    assert.deepEqual(g.annual.map(y=>y.year),years);
    for(const a of g.annual){
      const base=estimate(groups,a.year),h=base.rows[1];
      near(a.newPaid+a.olderPaid,h.paid);
      for(const row of a.results){
        const change=(h.paid-h.flow*h.kept*h.take/10000)*h.price*(row.factorPct/100-1);
        near(row.changeUsd,change);
        near(row.totalUsd,base.premium+change);
        near(row.sharePct,100*(h.premium+change)/(base.premium+change));
        observations++;
      }
    }
  });
  assert.equal(observations,72);
  assert.equal(full.custom.inputs[1].price,702.15);
  assert.equal(estimate(work,2035).premium,full.presets[1].annual.at(-1).premium);
});
test('zero prices, an empty market and a one-year life have explicit boundary results',()=>{
  const g=structuredClone(work);g[1].life=1;
  let a=ageSensitivity(g,2030);
  assert.equal(a.olderPaid,0);assert.equal(a.parityPriceUsd,null);
  assert(a.results.every(r=>r.changeUsd===0));
  g[1].life=6;
  g.forEach(x=>{x.price=0});
  a=ageSensitivity(g,2035);
  assert.equal(ageLabel(a.results[0].sharePct),'No premium');
  assert.equal(a.parityPriceUsd,null);
  g[1].price=650;
  a=ageSensitivity(g,2035);
  assert.equal(a.parityPriceUsd,null);
  assert.equal(a.results[0].sharePct,100);
  g[0].price=1;
  assert.match(priceThreshold(ageSensitivity(g,2035)),/alone exceed/);
  g[1].price=0;
  assert(ageSensitivity(g,2035).parityPriceUsd>0);
  assert.doesNotMatch(priceThreshold(ageSensitivity(g,2035)),/NaN|Infinity|undefined/);
});
test('minimum fee at fixed volume differs from minimum units at a fixed fee',()=>{
  const floor=channelFloor(channel);
  assert.equal(floor.cost,85000);
  near(floor.feePct,100*85000/650000);
  assert.match(floorText(channel),/13\.1%/);
  const low=economics({...channel,fee:10}),high=economics(channel);
  assert.deepEqual([low.contribution,low.minBound,high.contribution,high.minBound],[-20000,1667,-7000,1163]);
  assert.equal(channelFloor({...channel,price:0}).feePct,null);
  assert.match(floorText({...channel,price:1}),/fall short/);
  assert.match(floorText({...channel,conversion:0}),/no premium/);
});
test('dated version 6 archive is a fixed snapshot with an accessible text alternative for each chart',()=>{
  const name='robot-insurance-data-2026-12-31-v6.zip',data=read('insurance/'+name);
  assert.equal(createHash('sha256').update(data).digest('hex'),'54af8e19706171d40e240dd2f9e8973dc5e6b56b4f989b8006d9d4a7d8c50251');
  assert.equal(data.readUInt16LE(data.length-12),15);
  if(page.includes('href="./'+name+'"'))assert(page.includes('31 Dec 2026 · Model 6 · 141 KB · 13 CSV files'));
  for(const id of ['motor-quotes','motor-reserves','market-renewal']){
    assert(page.includes('href="#'+id+'"')&&page.includes('id="'+id+'"'));
  }
  assert(page.includes('online quotes in euros'));
  assert(page.includes('NCID table 8'));
  assert(page.includes('data-rx="age-90-total"'));
});
