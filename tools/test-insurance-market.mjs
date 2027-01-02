import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkMarket,explainMix} from './insurance-market.mjs';

const read = file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const d=JSON.parse(read('tools/insurance-market.json'));
const asOf=JSON.parse(read('tools/insurance-records.json')).date;
const {mixCases,mixCsv,inputs,series,volume,line,estimate,motor,driver,stress,economics,example,channel,
  pure,sensitivity,csv,motorCsv,exportsFor,growth}=globalThis.whyhumanoidMarket;
const close=(v,n,eps=1e-6)=>assert(Math.abs(v-n)<eps,`${v} differs from ${n}`);
const working=inputs(d,1);
const [industrial,humanoid,logistics,consumer,medical]=working;
const atEnd=estimate(working,2035);

test('both sides of the comparison have dated, attributable units',()=>{
  checkMarket(d,asOf);
  assert.equal(motor(d),995e9);
  assert.equal(d.motor.world.at(-1).year,2025);
  assert.equal(d.motor.realGrowth2025,2.4);
  assert.equal(d.motor.nonLife2025Bn,4772);
  assert.equal(d.motor.usWritten.at(-1).liability.carYears,238174969);
  assert.equal(d.motor.usWritten.at(-1).expenditure,1431.63);
  close(pure(d.motor.usPaid[4].collision),191.4);
  close(pure(d.motor.usPaid.at(-1).collision),228.3424);
  for(const x of d.motor.usPaid)for(const k of ['collision','bodily','property','comprehensive'])assert(pure(x[k])<=250);
  assert.deepEqual(d.motor.spain.map(x=>x.combined),[92.61,97.29,100.61,100.25,97.03]);
  assert.equal(d.motor.spain.at(-1).earnedEurM,13794);
  assert.equal(d.motor.esMix2024.find(x=>x.cover==='Third-party injury').payouts,33.45);
});

test('eligibility is applied once at either the account or conversion stage',()=>{
  const eligible=economics({...channel,reachable:80});
  assert.deepEqual(eligible,economics({...channel,conversion:10}));
  assert.equal(eligible.bound,400);
  assert.equal(eligible.contribution,-32800);
  assert(read('insurance/index.html').includes('400 paying units and a $32.8k shortfall'));
});

test('outdoor robots separate the insured snapshot, cumulative reports and later certification',()=>{
  const {reported:r,route:t}=d.observations.korea;
  const csv=globalThis.whyhumanoidMarket.evidenceCsv(d);
  assert.equal(r.insuredUnits,357);
  assert.equal(r.reports,16);
  assert.equal(r.locations.crosswalk,10);
  assert.equal(r.outcomes.injury,1);
  assert.equal(t.model,'NB015R3-F');
  assert.equal(csv.split('\r\n').filter(x=>x.startsWith('"krreported",')).length,7);
  assert(csv.includes(t.model)&&csv.includes(t.certificate)&&csv.includes(r.insuredMonth));
  const html=read('insurance/index.html');
  assert(html.includes('357 insured robots')&&html.includes('16 incidents or malfunctions since 2024'));
  const copy=structuredClone(d);
  copy.observations.korea.reported.insuredUnits=500;
  assert.equal(mixCsv(copy),mixCsv(d));
});

test('fleet size, life, take-up and price can vary independently without changing a published preset',()=>{
  const plans=d.cases.map((_,i)=>inputs(d,i)),before=structuredClone(plans);
  for(const year of [2030,2035]){
    const split=explainMix(d,year);
    for(let i=0;i<plans.length;i++){
      const expected=estimate(plans[i],year);
      assert.deepEqual(mixCases(plans,year,i,i,i,i),expected);
      close(split.grid[i][i],expected.premium);
    }
    const test=mixCases(plans,year,1,2,0,1);
    test.rows.forEach((g,i)=>{
      const comparator=estimate(plans[0],year).rows[i];
      close(g.take,comparator.take);
      close(g.price,plans[1][i].price);
      assert.equal(g.cohorts.length,plans[2][i].life||1);
      if(!plans[2][i].life)close(g.active,estimate(plans[1],year).rows[i].active);
    });
  }
  assert.deepEqual(plans,before);
});

test('each driver receives its average marginal change over every order',()=>{
  const plans=d.cases.map((_,i)=>inputs(d,i));
  for(let year=2030;year<=2035;year++){
    const {amounts,delta,shares}=explainMix(d,year);
    close(delta,estimate(plans[2],year).premium-estimate(plans[0],year).premium);
    close(amounts.reduce((x,a)=>x+a,0),delta,1e-4);
    close(shares.reduce((x,a)=>x+a,0),100);
    // Independent subset weights for 0, 1, 2 and 3 other inputs changed.
    for(let k=0;k<4;k++){
      let total=0;
      for(let bits=0;bits<16;bits++){
        if((bits>>k)&1)continue;
        const ix=amounts.map((_,i)=>((bits>>i)&1)*2);
        const count=ix.filter(Boolean).length;
        const start=mixCases(plans,year,...ix).premium;
        ix[k]=2;
        total+=(mixCases(plans,year,...ix).premium-start)/[4,12,12,4][count];
      }
      close(total,amounts[k],1e-4);
    }
  }
  const end=explainMix(d,2035);
  close(end.grid[2][0]/1e6,530.03,0.005);
  close(end.grid[0][1]/1e6,624.47,0.005);
  close(end.shares[2]+end.shares[3],62.91,0.005);
});

test('combinations CSV contains every segment and reconciles every year without rounding inputs',()=>{
  const raw=mixCsv(d);
  assert(!/NaN|undefined|Infinity|@|<|=/.test(raw));
  const [header,...lines]=raw.trim().split('\r\n');
  assert.equal(header.split(',').length,11);
  assert.equal(lines.length,486);
  const keys=new Set();
  for(const row of lines){
    const values=row.split(',');
    const [y,...tags]=values.slice(0,5);
    assert(+y>=2030&&+y<=2035&&tags.every(t=>d.cases.includes(t)));
    keys.add(values.slice(0,5).join(','));
    const amounts=values.slice(5).map(Number);
    assert.equal(amounts.length,6);
    assert(amounts.every(n=>n>0));
    close(amounts.slice(0,5).reduce((x,a)=>x+a,0),amounts.at(-1),0.000004);
    if(tags.every(t=>t===tags[0]))close(amounts.at(-1),estimate(inputs(d,d.cases.indexOf(tags[0])),+y).premium,0.000001);
  }
  assert.equal(keys.size,486);
  const html=read('insurance/index.html');
  for(const id of ['market-mix','mk-mix-csv'])assert(html.includes('id="'+id+'"'));
  for(const fact of ['$530m','$624m','62.9%','77.9%','24 possible orders'])assert(html.includes(fact));
});

test('published two-factor experiment holds the working fleet constant',()=>{
  const {twoFactor}=globalThis.whyhumanoidMarket;
  const grid=twoFactor(d);
  assert.equal(grid.length,9);
  const h=atEnd.rows.find(r=>r.id==='humanoid');
  const rest=atEnd.premium-h.premium;
  close(grid[4].allSegmentsUsd,atEnd.premium);
  assert.equal(Math.round(grid[0].allSegmentsUsd/1e6),876);
  assert.equal(Math.round(grid[8].allSegmentsUsd/1e6),2341);
  for(const z of grid){
    close(z.allSegmentsUsd-z.humanoidUsd,rest);
    close(z.humanoidUsd,h.counted*(z.paidPct/100)*z.usdPerUnit);
  }
  const edited=structuredClone(working);
  edited[1].price=2;
  const obj=exportsFor(d,edited,example,channel);
  assert.deepEqual(obj.twoFactor2035.rows,grid);
  assert.notEqual(obj.custom.annual.at(-1).premium,grid[4].allSegmentsUsd);
});

test('robot evidence keeps its own denominator and remains separate from the scenarios',()=>{
  const {evidenceCsv}=globalThis.whyhumanoidMarket;
  const u=d.observations.usProgramme;
  const raw=evidenceCsv(d);
  const rows=raw.trim().split('\r\n');
  assert.equal(rows.length,56);
  assert.equal(rows.filter(r=>!r.startsWith('"krkiri",')).length,35);
  assert.match(raw,/AMR = 100/);
  assert.match(raw,/Article 24-3/);
  assert.match(raw,/2000000/);
  assert.match(raw,/percent of loss dollars/);
  assert(!/NaN|undefined|Infinity/.test(raw));
  assert.equal(u.companies,392);
  assert.equal(u.premiumPerRevenueIndex[1],31);
  assert.equal(u.priceIndex.at(-1).upper,700);
  assert.equal(u.limitsUsdM[1]/u.limitsUsdM[0],7.15);
  for(const mutate of [
    x=>x.observations.usProgramme.priceIndex[5].upper=300,
    x=>x.observations.ningbo.subsidyCeilingPct=120,
    x=>x.observations.korea.source='missing',
    x=>x.observations.korea.route.source='missing',
    x=>x.observations.korea.reported.insuredUnits=0,
    x=>x.observations.korea.reported.locations.crosswalk=11,
    x=>x.observations.korea.reported.outcomes.injury=2,
    x=>x.observations.korea.route.issued='2026-09-11',
    x=>x.observations.usProgramme.priceIndex[2].value=60
  ]){
    const altered=structuredClone(d);
    mutate(altered);
    assert.throws(()=>checkMarket(altered,asOf));
  }
  const copy=structuredClone(d);
  copy.observations.usProgramme.premiumPerRevenueIndex[1]=99;
  assert.deepEqual(estimate(inputs(copy,1),2035),atEnd);
  const page=read('insurance/index.html');
  for(const anchor of ['market-field','market-thresholds','mk-evidence-csv'])assert(page.includes('id="'+anchor+'"'));
});
test('rejects duplicate or unsafe evidence, incoherent ratios and impossible assumptions',()=>{
  for(const change of [
    x=>x.sources.push(x.sources[0]),
    x=>x.sources[0].url='http://example.org',
    x=>x.sources[0].url='https://mail.google.com/unpublished',
    x=>x.segments[0].kept=101,
    x=>x.segments[1].life[0]=6.5,
    x=>x.segments[1].units[0][2]=0,
    x=>x.segments[3].take[0][1]=150,
    x=>x.segments[2].usd[0]=-1,
    x=>x.motor.usWritten[1].expenditure=1,
    x=>x.motor.spain[0].combined=150
  ]){
    const c=structuredClone(d);
    change(c);assert.throws(()=>checkMarket(c,asOf));
  }
});
test('growth on active stock is net, with separate annual changes after 2030',()=>{
  close(volume(industrial,2030),5079078*1.07**5);
  close(volume(industrial,2035),5079078*1.07**5*1.06**5);
  close(volume(medical,2035),11106*1.10**5*1.07**5);
  assert.equal(line(industrial,2035).cohorts.length,1);
  assert.equal(line(industrial,2035).flow,null);
  assert.throws(()=>line(industrial,2029));
  assert.throws(()=>volume(industrial,2036));
});
test('flows count surviving cohorts and retire old machines without adding rental fleets',()=>{
  assert.equal(volume(humanoid,2025),15000);
  assert.equal(volume(humanoid,2026),60000);
  close(volume(humanoid,2028),Math.sqrt(60000*350000));
  close(volume(humanoid,2030),350000);
  close(volume(humanoid,2035),1400000);
  assert.equal(line(humanoid,2035).cohorts.length,4);
  assert.equal(line(logistics,2030).cohorts.length,5);
  close(line({...consumer,life:1},2030).active,34200000*1.05**5);
  const six=line({...logistics,life:6,early:0},2030);
  close(six.active,6*117500);close(six.counted,six.active*0.9);
  close(line(humanoid,2032).take,36);
  close(line(humanoid,2035).paid,1220459.8893992);
});
test('each scenario reconciles across sectors, the growth calculation and sensitivity cases',()=>{
  const ends=[[49158197,104931372],[436937868,1547216961],[1825910597,7763619424]];
  for(let i=0;i<3;i++){
    const g=inputs(d,i),s=series(g),b=growth(g);
    assert.equal(s.length,6);
    close(b.start,ends[i][0],0.5);
    close(b.end,ends[i][1],0.5);
    close(b.start+b.stock+b.adoption,b.end,1e-5);
    for(const a of s){
      close(a.premium,a.rows.reduce((v,r)=>v+r.price*r.paid,0));
      for(const row of a.rows)assert(row.paid<=row.counted && row.counted<=row.active);
    }
    const z=driver(g,2035);
    close(z.withoutHumanoids+s.at(-1).rows[1].premium,b.end,1e-5);
    assert(z.noOverlap>=b.end && z.fullTake>=b.end);
    close(z.priceDrop,b.end*0.93**5);
  }
  close(growth(working).afterStock,978822721.84984,1e-4);
  close(driver(working,2035).plusFive,348672266.63489,1e-4);
});
test('single-factor swings vary one assumption and leave the centre fixed',()=>{
  const changes=sensitivity(d);
  assert.deepEqual(changes.slice(0,3).map(v=>v.field),['units35','take35','price']);
  assert.equal(changes[0].id,'humanoid');
  assert.deepEqual(changes[0].values,[250000,1400000,4000000]);
  for(const s of changes){
    close(s.amounts[1],atEnd.premium);
    assert(s.amounts[0]<=s.amounts[1] && s.amounts[1]<=s.amounts[2]);
  }
});
test('zero uptake, no overlap retained and 100% uptake are safe',()=>{
  const off=working.map(g=>({...g,take30:0,take35:0}));
  assert.equal(estimate(off,2035).premium,0);
  assert.equal(growth(off).cagr,null);
  assert.equal(estimate(working.map(g=>({...g,kept:0})),2035).paid,0);
  assert.equal(driver(working.map(g=>({...g,take35:100})),2035).plusFive,0);
  assert.equal(estimate(off.map(g=>({...g,take35:100})),2035).premium,driver(working,2035).fullTake);
});
test('correlated loss hits the portfolio once, with separate distributor economics',()=>{
  const z=stress(example);assert.equal(z.losses,340);
  close(z.breakEven,340/.70);close(z.combined,535000/6500);
  close(z.stressed,735000/6500);
  assert.equal(z.stressedBalance,-85000);
  const r=economics(channel);assert.equal(r.fee,78000);
  assert.equal(r.minBound,1163);assert.equal(r.contribution,-7000);
  assert.equal(economics({...channel,fee:0}).minBound,null);
  assert.equal(stress({...example,shock:0}).stressed,z.combined);
});
test('downloads preserve scope, inputs, motor years and all 120 segment results',()=>{
  const custom=structuredClone(working);custom[1].price=0;
  const out=exportsFor(d,custom,example,channel);
  close(out.custom.annual.at(-1).premium,driver(working,2035).withoutHumanoids);
  assert.equal(out.presets[1].annual.at(-1).premium,atEnd.premium);
  assert.equal(out.custom.inputs[1].price,0);
  const lines=csv(d,custom).trim().split('\r\n');
  assert.equal(lines.length,121);
  for(const row of lines)assert.equal(row.split(',').length,11);
  const evidence=motorCsv(d);
  assert(evidence.includes('228.3424'));
  assert(evidence.includes('1431.63'));
  assert(!/NaN|undefined|Infinity/.test(evidence+' '+lines.join(' ')));
});
test('public section has unique routes, offline evidence, native controls and no remote execution',()=>{
  const html=read('insurance/index.html');
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ['market','market-size','market-evidence','market-model','motor','motor-margin','motor-loss','market-economics','market-data'])assert(ids.includes(id));
  assert.match(html,/<select id="market">/);
  assert.match(html,/<section id="market-size" data-inputs=/);
  assert.match(html,/\$1\.55bn in 2035/);
  assert.match(html,/\$437m in 2030/);
  assert.match(html,/\$995bn/);
  const js=read('insurance/market.js');
  assert(!/\b(fetch|sendBeacon|XMLHttpRequest|localStorage|sessionStorage|document\.cookie|innerHTML|eval|WebSocket)\b/.test(js));
  const search=/<form id="wh-catalogue-search" role="search" action="\/app\/" method="get" aria-label="Search every category">[\s\S]*?<\/form>/;
  const bodyOnly=html.replace(search,'');
  assert(!/<(?:form|iframe)\b|\bon(?:click|input|change|load)=/i.test(bodyOnly));
  assert(!/<form\b/i.test(html.slice(html.indexOf('<main>'))));
});
