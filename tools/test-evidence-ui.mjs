import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {makeEngine,contract} from '../server/src/evidence/engine.js';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const snapshot=JSON.parse(read('server/test/fixtures/evidence/snapshot.json'));
const cases=JSON.parse(read('server/test/fixtures/evidence/regression.json'));
test('web: twelve question forms call the shared engine; results and references render accessibly',async()=>{
 const engine=await makeEngine(snapshot), calls=[];
 const dom=new JSDOM(read('evidence/index.html'),{url:'https://whyhumanoid.com/evidence/',runScripts:'outside-only'});
 const {window:w}=dom;w.structuredClone=structuredClone;
 w.fetch=async(url,init)=>{
  if(url.endsWith('/contract')) return {ok:true,json:async()=>({contract,catalogue:snapshot.catalogue,case_choices:[{deployment_id:cases[1].request.filters.deployment_id,organization_names:['GXO Logistics']}],values:Object.fromEntries(contract.filter_fields.map(f=>[f,[...new Set(snapshot.evidence.map(r=>r[f]))]]))})};
  assert.ok(url.endsWith('/v1/evidence/query'));const request=JSON.parse(init.body);calls.push(request);return{ok:true,json:async()=>engine.execute(request)};
 };
 w.eval(read('assets/evidence.js'));
 const tick=()=>new Promise(r=>setImmediate(r));await tick();
 const select=w.document.querySelector('select'),form=w.document.querySelector('#evidence-form'),out=w.document.querySelector('#evidence-answer');
 assert.equal(select.options.length,12);assert.equal(out.getAttribute('aria-live'),'polite');
 for(const [i,c] of cases.entries()){
  select.selectedIndex=i;select.dispatchEvent(new w.Event('change'));form.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();
  assert.equal(out.dataset.status,c.status,c.id);assert.equal(w.document.querySelector('#evidence-form button').disabled,false);
  assert.deepEqual(engine.execute(calls[i]).rows,c.rows,c.id);assert.deepEqual(engine.execute(calls[i]).reason_codes,c.reason_codes,c.id);
  assert.ok(out.textContent.includes(engine.execute(calls[i]).explanation));
  if([9,10].includes(i)){assert.ok(out.textContent.includes('Recorded catalogue notes'));assert.ok(out.querySelector('dl'));}
 }
 assert.equal(calls.length,12);assert.equal(calls[6].filters.operational_status,'planned');assert.deepEqual(calls[7].dimensions,['country']);assert.equal(calls[5].published_on_or_before,'2023-12-31');
 dom.window.close();
});
test('web: server failures do not show a stale favourable result',async()=>{
 const dom=new JSDOM(read('evidence/index.html'),{runScripts:'outside-only'});dom.window.fetch=async()=>({ok:false});dom.window.eval(read('assets/evidence.js'));await new Promise(r=>setImmediate(r));assert.match(dom.window.document.querySelector('#evidence-answer').textContent,/unavailable/);assert.equal(dom.window.document.querySelector('#evidence-form button').disabled,true);dom.window.close();
});
