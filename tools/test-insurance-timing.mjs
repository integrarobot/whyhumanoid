import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../insurance/market.js';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const d=JSON.parse(read('tools/insurance-market.json'));
const {periodRows,periodChange,periodShare,inputs,estimate,csv,usd,pct}=globalThis.whyhumanoidMarket;
const working=inputs(d,1);
const same=(a,b)=>assert(Math.abs(a-b)<Math.max(.00001,Math.abs(b)*1e-12),a+' differs from '+b);
const checkData=rows=>{
  for(const {first,second,share,total,humanoids} of rows){
    for(const n of [first,second,total,humanoids])assert(Number.isFinite(n)&&n>=0);
    assert(first+second<=100+1e-9);
    if(!total)assert.equal(share,null);
    else same(share,100*humanoids/total);
  }
};

test('the timing study preserves the original 12 tables and publishes a dated version of the model',()=>{
  const data=readFileSync(new URL('../insurance/robot-insurance-data-2026-12-30-v5.zip',import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex'),'54306b0aa6a69eb8f4196f1abd68fc143c074b88fd15a304f56a307e97f0af1d');
  assert.equal(data.readUInt16LE(data.length-12),14);
  assert(data.includes(Buffer.from('README.md')));
  if(d.version===5)assert.match(read('insurance/index.html'),/id="mk-archive" href="\.\/robot-insurance-data-\d{4}-\d\d-\d\d-v5(?:-r\d+)?\.zip"/);
});

test('the model export contains every time profile, custom inputs and its reference to car exposure',()=>{
  const m=globalThis.whyhumanoidMarket;
  const custom=working.map(r=>r.id==='humanoid'?{...r,price:0}:r);
  const study=m.exportsFor(d,custom,m.example,m.channel);
  const time=study.timeOnCover;
  assert.equal(time.source,'naictime');
  assert(d.sources.some(r=>r.id===time.source&&r.url.includes('content.naic.org/')));
  assert.deepEqual(time.cases.map(p=>p.name),[...d.cases,'Custom']);
  for(const [i,scenario] of time.cases.entries()){
    const groups=i===3?custom:inputs(d,i);
    assert.deepEqual(scenario.periods.map(p=>p.year),[2031,2032,2033,2034,2035]);
    for(const period of scenario.periods){
      same(period.startUsd,estimate(groups,period.year-1).premium);
      assert.equal(period.results.length,4);
      for(const row of period.results){
        same(Object.values(row.segmentUsd).reduce((a,b)=>a+b,0),row.totalUsd);
        same(row.humanoidUsd,row.segmentUsd.humanoid);
        same(row.humanoidSharePct,100*row.humanoidUsd/row.totalUsd);
        if(i===3)assert.equal(row.humanoidUsd,0);
      }
    }
  }
  const old=structuredClone(d);
  delete old.motor.timeExample;
  assert(!('timeOnCover' in m.exportsFor(old,custom,m.example,m.channel)));
});

test('a calendar estimate requires two year-ends and a valid time window',()=>{
  assert.equal(periodRows(working,2030),null);
  for(const invalid of [2029,2036,2032.5,'2034',NaN])assert.throws(()=>periodRows(working,invalid),RangeError);
});

test('three ways to spread the change agree with a month-by-month exposure calculation',()=>{
  for(let i=0;i<d.cases.length;i++){
    const groups=inputs(d,i);
    const snapshot=JSON.stringify(groups);
    for(let y=2031;y<=2035;y++){
      const rows=periodRows(groups,y);
      checkData(rows);
      const open=estimate(groups,y-1),close=estimate(groups,y);
      assert.deepEqual(rows.map(r=>r.id),['close','early','even','late']);
      same(rows[0].total,close.premium);
      for(const row of rows.slice(1)){
        const [start,months]=({early:[0,3],even:[0,12],late:[9,3]})[row.id];
        let annual=0;
        for(const [idx,last] of close.rows.entries()){
          const initial=open.rows[idx];
          assert.equal(initial.price,last.price);
          let exposure=0;
          for(let month=0;month<12;month++){
            const t=Math.min(1,Math.max(0,(month+.5-start)/months));
            exposure+=(initial.paid*(1-t)+last.paid*t)/12;
          }
          same(row.rows[idx].premium,exposure*last.price);
          annual+=exposure*last.price;
        }
        same(row.total,annual);
      }
    }
    assert.equal(JSON.stringify(groups),snapshot);
  }
});

test('the 2035 example crosses 50% only at some dates and respects the initial assumptions',()=>{
  const results=periodRows(working,2035);
  const [end,early,even,late]=results;
  assert.deepEqual(results.map(r=>Math.round(r.total/1e6)),[1547,1505,1380,1255]);
  assert.deepEqual(results.map(r=>pct(r.share)),['51.3%','50.8%','49.1%','47.0%']);
  assert(early.share>50&&even.share<50&&late.share<50);
  assert.equal(usd(end.total-even.total),'$167m');
  assert.equal(usd(even.humanoids),'$677m');
  assert.match(periodChange(results),/less/);
  const page=read('insurance/index.html');
  for(const token of ['id="market-timing"','href="#market-timing"','time covered in 2035','annualised_usd_2025','7/8','1/8'])assert(page.includes(token),token);
  for(const row of results){
    assert(page.includes('data-rx="time-'+row.id+'-amount">'+usd(row.total)+'</span>'));
    assert(page.includes('data-rx="time-'+row.id+'-share">'+periodShare(row)+'</span>'));
  }
  assert(page.includes(periodChange(results)));
});

test('a shrinking fleet can earn more during a year than its closing rate',()=>{
  const shrinking=working.map(r=>({...r,take30:100,take35:0}));
  const rows=periodRows(shrinking,2035);
  checkData(rows);
  assert.equal(rows[0].total,0);
  assert.equal(periodShare(rows[0]),'No premium');
  assert(rows[1].total<rows[2].total&&rows[2].total<rows[3].total);
  assert.equal(rows[3].first+rows[3].second,100);
  assert.match(periodChange(rows),/more/);
  const empty=periodRows(working.map(r=>({...r,price:0})),2035);
  checkData(empty);
  assert(empty.every(r=>!r.first&&!r.second&&r.share===null));
  assert.match(periodChange(empty),/matches/);
});

test('the original scenario CSV reproduces the calendar result including a custom case',()=>{
  const own=working.map(r=>({...r,price:r.price/2,take35:35.4}));
  const rows=csv(d,own).trim().split('\r\n').slice(1).map(s=>s.split(','));
  const paid=(name,y,id)=>Number(rows.find(r=>r[0]===name&&Number(r[1])===y&&r[2]===id).at(-1));
  for(const [i,name] of [...d.cases,'Custom'].entries()){
    const source=i===3?own:inputs(d,i);
    for(let y=2031;y<=2035;y++)for(const r of periodRows(source,y)){
      for(const group of r.rows){
        const prev=paid(name,y-1,group.id);
        same(group.premium,prev+r.weight*(paid(name,y,group.id)-prev));
      }
    }
  }
});
