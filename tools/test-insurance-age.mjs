import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {machines,mixExample,priceFile} from './insurance-age.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const {records}=JSON.parse(read('./insurance-records.json'));
const {sources,events,histories}=JSON.parse(read('./insurance-research.json'));
const page=read('../insurance/index.html');

test('SJ25-08434 keeps each published price with its sum and leaves the four Live benefits unpriced',()=>{
  const models=machines(records,sources);
  assert.deepEqual(models.map(r=>r.miimo),[
    [[548000,8870],[438000,7090],[351000,5680],[274000,5000]],
    [[644000,10420],[515000,8330],[412000,6670],[322000,5210]],
    [null,null,[364000,5890],[284000,5000]],
    [null,null,[435000,7040],[340000,5500]]
  ]);
  const rows=priceFile(records,sources,(_name,_label,_columns,values)=>values);
  assert.equal(rows.length,16);
  assert.equal(rows.filter(row=>row[4]===undefined && row[5]===undefined).length,4);
  assert.equal(rows.filter(row=>row[4]>row[5] && row[5]>0).length,12);
  for(const row of rows){
    assert.deepEqual(row.slice(6,9),['JPY','Interval not stated','SJ25-08434']);
    assert.deepEqual(row.slice(-2),[sources['miimo-prices'].url,sources['miimo-plan'].url]);
  }
  for(const [id,band,change] of [['miimo-520',0,[548000,8871]],['miimo-4000',1,[340000,0]]]){
    const edited=structuredClone(records);
    edited.find(r=>r.id===id).miimo[band]=change;
    assert.throws(()=>machines(edited,sources));
  }
});

test('the 100-machine example compares the same count and uses year one for every bar',()=>{
  const result=mixExample(records.find(r=>r.id==='miimo-520').miimo);
  assert.deepEqual([result.allNew,result.mixed],[887000,666000]);
  assert.deepEqual([result.priceDrop,result.sumDrop,result.mixDrop].map(x=>(100*x).toFixed(1)),['43.6','50.0','24.9']);
  const block=page.split('id="age-pricing"')[1].split('</table>')[0];
  const bars=[...block.matchAll(/<strong>([0-9.]+%)<\/strong>/g)].map(m=>m[1]);
  assert.deepEqual(bars,['100%','79.9%','64.1%','50%','100%','79.9%','64%','56.4%']);
  for(const term of ['887,000','666,000','43.6%','24.9%','billing interval'])assert(block.includes(term));
  for(const link of ['#age-pricing','#risk-renewal','#risk-substitution','./mower-prices.csv'])assert(page.includes('href="'+link+'"'));
});

test('unconfirmed designs and reported losses stay separate from policies and claim payments',()=>{
  for(const id of ['oneb-humanoid','oneb-cobot','oneb-industrial']){
    const row=records.find(r=>r.id===id);
    assert.deepEqual([row.type,row.pricing,row.cost],['Product concept','Unknown',null]);
  }
  assert(page.includes('href="'+sources['oneb-terms'].url+'"'));
  for(const id of ['barongarook','xiangyin-lotus','dairy-boards','pool-theft']){
    const item=events.find(e=>e.id===id);
    assert.deepEqual([item.kind,item.settlement],['Incident',null]);
  }
  const fleet=histories.find(h=>h.id==='ocado');
  for(const event of ['andover','erith'])assert(fleet.events.includes(event));
});

test('the two Ostangler forms distinguish a listed robot from an insured electrical loss',()=>{
  const [fair,plus]=['oab-fair','oab-plus'].map(id=>records.find(row=>row.id===id));
  for (const row of [fair,plus]){
    assert.equal(row.pricing,'Unknown');
    assert.equal(row.cost,null);
    assert.equal(row.source,sources[row.id].url);
    assert(row.source.endsWith('.pdf#page=22'));
    assert(row.scope.includes('overvoltage, overcurrent and short-circuit'));
    assert(page.includes('href="#'+row.id+'"'));
  }
  assert.notEqual(fair.source,plus.source);
  assert(fair.scope.includes('excludes'));
  assert(plus.scope.includes('includes') && plus.scope.includes('another insurance contract'));
  assert(plus.limit.includes('per event'));
  assert(page.includes('id="risk-surge"'));
  const other=events.find(e=>e.id==='dairy-boards');
  assert(![fair.id,plus.id].includes(other.record));
  assert.equal(other.settlement,null);
});

test('the 31 Dec 2026 edition preserves 13 CSV files, the model and the reading guide',()=>{
  const name='robot-insurance-data-2026-12-31-v5.zip';
  const data=readFileSync(new URL('../insurance/'+name,import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex'),'f2e3764eccff5b222556f3e77288a3bdcd75720534d66e27884b96d9a32953ed');
  assert.equal(data.readUInt32LE(data.length-22),0x06054b50);
  assert.equal(data.readUInt16LE(data.length-12),15);
  for(const member of ['README.md','mower-prices.csv','whyhumanoid-robot-insurance-market-2026-12-30.json'])assert(data.includes(Buffer.from(member)));
  if(page.includes('href="./'+name+'"'))assert(page.includes('31 Dec 2026 · Model 5 · 132 KB · 13 CSV files'));
});
