import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {explorerData,renderBenchmarkExplorer} from './benchmark-explorer-view.mjs';
const root=new URL('../',import.meta.url);
const read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const atlas=read('data/benchmarks/atlas.json'), identity=read('data/benchmarks/identity.json');
const fresh=()=>structuredClone(atlas);
test('cost joins the exact configuration, never the other Sol reasoning effort; missing stays missing',()=>{
 const m=explorerData(atlas,identity);
 assert.equal(m.performance.length,10);assert.equal(m.performance.filter(p=>p.cost).length,10);
 const sol=m.performance.filter(p=>p.score.model==='GPT-6.2 Sol');
 assert.equal(sol.find(p=>p.score.model_configuration.startsWith('xhigh')).cost.value,.98);
 assert.equal(sol.find(p=>p.score.model_configuration.startsWith('max')).cost.value,1.78);
 for(const p of m.performance.filter(p=>p.cost)){
  assert.equal(p.score.model_configuration,p.cost.model_configuration);
  assert.equal(p.score.n_evals,100);assert.equal(p.cost.n_evals,p.score.model==='GPT-6.2 Sol'&&p.score.model_configuration.startsWith('max')?null:110);
 }
 const a=fresh();const cost=a.results.find(r=>r.id.endsWith('gpt-6-2-sol-evaluation-telemetry-mean-cost'));
 cost.benchmark_version='Different protocol';
 assert.equal(explorerData(a,identity).performance.find(p=>p.score.id.endsWith('gpt-6-2-sol-index-score')).cost,null);
});
test('ambiguous telemetry is rejected rather than silently selecting a cost',()=>{
 const a=fresh();a.results.push({...a.results.find(r=>r.metric==='Mean model cost per evaluation episode'),id:'duplicate-cost'});
 assert.throws(()=>explorerData(a,identity),/Ambiguous telemetry/);
});
test('POLARIS pairs match task, policy, configuration, version, metric, embodiment and source exactly',()=>{
 const m=explorerData(atlas,identity);assert.equal(m.pairs.length,30);
 for(const p of m.pairs){
  for(const field of ['model','model_configuration','benchmark_version','embodiment','task_scope','metric','unit','source_url']) assert.equal(p.sim[field],p.real[field]);
  assert.equal(p.sim.environment,'Simulation');assert.equal(p.real.environment,'Real robot');
 }
 const a=fresh();const real=a.results.find(r=>r.benchmark_id==='bm-polaris'&&r.environment==='Real robot');
 real.source_url='https://example.com/other-evaluation';assert.equal(explorerData(a,identity).pairs.length,29);
});
test('coverage counts only explicitly mapped checkpoints and keeps all grades in mixed cells',()=>{
 const m=explorerData(atlas,identity);assert.equal(m.models.reduce((n,x)=>n+x.rows.length,0),identity.counts.results_resolved);
 const linked=new Set(m.models.flatMap(x=>x.rows.map(r=>r.id)));
 for(const r of identity.results.filter(r=>!r.checkpoint_id))assert.equal(linked.has(r.id),false);
 const html=renderBenchmarkExplorer(atlas,identity);
 assert.match(html,/not zero performance/);assert.match(html,/proposed, under review/);
 const changed=structuredClone(identity);const x=changed.results.find(r=>r.checkpoint_id);x.grade='E1';
 const cell=explorerData(atlas,changed).models.find(m=>m.checkpoints.some(c=>c.id===x.checkpoint_id));
 assert.ok(cell.rows.some(r=>r.id===x.id));
 assert.match(renderBenchmarkExplorer(atlas,changed),/E1/);
});
test('charts and every source link work without JavaScript; all previous sections remain below',()=>{
 const html=readFileSync(new URL('benchmarks/index.html',root),'utf8');const dom=new JSDOM(html,{url:'https://whyhumanoid.com/benchmarks/'});const d=dom.window.document;
 const explorer=d.querySelector('#physical-ai-explorer');assert.ok(explorer);
 assert.equal(d.querySelector('main h2').textContent,'Choose what to test for your robotics project');
 assert.equal(d.querySelectorAll('h1').length,1);
 const order=['benchmark-index','benchmark-analysis','robot-performance','physical-ai-explorer','evidence-expansion','evidence-grades','benchmark-details','observations','resources'].map(id=>html.indexOf(`id="${id}"`));assert.ok(order.every((pos,i)=>pos>=0&&(i===0||pos>order[i-1])));
 assert.equal(d.querySelectorAll('.cov .tile').length,atlas.benchmarks.length);assert.equal(d.querySelector('.atlas-counts dd').textContent,String(atlas.counts.resources_with_results));
 assert.equal(d.querySelectorAll('.robot-success rect').length,16);
 for(const id of ['evidence-grades','industrial-gaps','results','landscape','compare','observations','resources','atlas-method'])assert.ok(html.indexOf(`id="${id}"`)>html.indexOf('id="physical-ai-explorer"'));
 assert.equal(explorer.querySelectorAll('#performance-cost svg[aria-labelledby^="bex-cost"] circle').length,10);
 assert.equal(explorer.querySelectorAll('#simulation-real svg circle').length,30);
 const documents=new Map();
 for(const a of explorer.querySelectorAll('a[href]')){
  const u=new URL(a.getAttribute('href'),dom.window.location.href);
  if(u.pathname==='/benchmarks/'&&u.hash)assert.ok(d.getElementById(u.hash.slice(1)),u.href);
  else if(u.origin===dom.window.location.origin){
   const path=u.pathname.endsWith('/')?u.pathname.slice(1)+'index.html':u.pathname.slice(1);
   assert.ok(existsSync(new URL(path,root)),path);
   if(u.hash){if(!documents.has(path))documents.set(path,new JSDOM(readFileSync(new URL(path,root),'utf8')));const target=documents.get(path).window.document;assert.ok(target.getElementById(u.hash.slice(1)),u.href);}
  }
 }
 for(const target of documents.values())target.window.close();
 assert.ok(explorer.querySelector('[data-bex-filter]').hidden);
 dom.window.close();
});
test('task highlights do not drop pairs or fetch data; coverage links reveal the selected model passport',()=>{
 const dom=new JSDOM(readFileSync(new URL('benchmarks/index.html',root),'utf8'),{url:'https://whyhumanoid.com/benchmarks/#model-md_pi05',runScripts:'outside-only'});
 const w=dom.window;w.fetch=()=>{throw Error('No data requests allowed')};w.eval(readFileSync(new URL('assets/benchmark-explorer.js',root),'utf8'));
 assert.equal(w.document.querySelector('[data-bex-filter]').hidden,false);
 const select=w.document.querySelector('#bex-task');select.value='0';select.dispatchEvent(new w.Event('change'));
 assert.equal(w.document.querySelectorAll('[data-bex-task]').length,30);assert.equal(w.document.querySelectorAll('.bex-dim').length,25);
 select.value='all';select.dispatchEvent(new w.Event('change'));assert.equal(w.document.querySelectorAll('.bex-dim').length,0);
 const model=w.document.querySelector('#model-md_pi05');assert.ok(model?.open);dom.window.close();
});
test('new comparator loads on request, preserves scope warnings and can recover a failed fetch',async()=>{
 const dom=new JSDOM(readFileSync(new URL('benchmarks/index.html',root),'utf8'),{url:'https://whyhumanoid.com/benchmarks/',runScripts:'outside-only'}),w=dom.window;let calls=0;
 w.fetch=async()=>{calls++;return calls===1?{ok:false}:{ok:true,json:async()=>structuredClone(atlas)}};
 w.eval(readFileSync(new URL('assets/benchmark-evidence-core.js',root),'utf8'));w.eval(readFileSync(new URL('assets/benchmark-evidence.js',root),'utf8'));
 assert.equal(calls,0);const button=w.document.querySelector('[data-bev-load]');button.click();await new Promise(r=>setTimeout(r,0));assert.equal(calls,1);assert.equal(button.disabled,false);assert.equal(w.document.querySelector('[data-bev-controls]').hidden,true);
 button.click();await new Promise(r=>setTimeout(r,0));assert.equal(calls,2);assert.equal(w.document.querySelector('[data-bev-controls]').hidden,false);assert.match(w.document.querySelector('[data-bev-output]').textContent,/Same recorded comparison group/);
 const selector=w.document.querySelector('[data-bev-benchmark]');selector.value='bm-fraunhofer-humanoid';selector.dispatchEvent(new w.Event('change'));assert.match(w.document.querySelector('[data-bev-output]').textContent,/Different evaluation scopes/);assert.match(w.document.querySelector('[data-bev-output]').textContent,/Standing still/);dom.window.close();
});
