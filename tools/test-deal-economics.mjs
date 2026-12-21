import {test} from 'node:test';
import assert from 'node:assert/strict';
import calc from '../assets/deal-economics.js';
const x=Object.fromEntries(calc.fields.map(([k,,v])=>[k,v]));
test('A saving for the customer can still leave a provider loss',()=>{
 const r=calc.model(x);
 for(const [k,v] of Object.entries({saving:6000,result:-10000,licensed:2000,repeat:-5000,buyerBreak:200000,providerBreak:300000,min:.36,max:.344,cash:54500}))assert.ok(Math.abs(r[k]-v)<1e-7,k);
});
test('Demand, calendar, assistance, break-even and invalid cases',()=>{
 const run=p=>calc.model({...x,...p});
 assert.equal(run({months:6}).q,150000);
 assert.equal(run({demand:400000}).unmet,150000);
 assert.equal(run({assists:10,minutes:6}).hours,250);
 assert.equal(run({price:.1}).providerBreak,null);
 assert.equal(run({price:.6}).buyerBreak,null);
 for(const p of [{months:13},{hours:25},{life:0},{price:-1},{rate:NaN},{demand:0},{delay:11}])assert.throws(()=>run(p));
});
