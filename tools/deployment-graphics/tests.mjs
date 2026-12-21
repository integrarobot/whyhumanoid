// Public graphics and daily report regression tests. Imported by test-robot-scope.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publicCases } from '../../server/src/public/cases.js';
import { documentRows, evidenceChart, graphicFiles, groups, humanoidCases, mini, overview } from './view.mjs';
import { studies } from './unitree.mjs';
import { series, publicationOrder, edition, seriesBlock } from '../deployment-report/series.mjs';

const read = file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
const scope=JSON.parse(read('data/deployments/robot-scope.json'));
const preview=JSON.parse(read('data/preview/deployments.json'));
const cases=publicCases(preview.rows), humans=humanoidCases(cases,scope);
const sum=list=>list.reduce((a,b)=>a+b,0);

test('Charts count distinct cases, preserve the original source precision and reconcile every record',()=>{
  assert.equal(new Set(humans.map(c=>c.id)).size,humans.length);
  assert.equal(humans.length,scope.entries.filter(e=>e.deployment_case&&e.scopes.includes('humanoid')).length);
  for(const c of humans){
    const rows=documentRows(c);
    assert.equal(rows.length,c.sources.length);
    assert.equal(sum(rows.map(r=>r.count)),c.records,c.slug);
    const chart=evidenceChart(c);
    assert(!chart.includes('undefined'));
    assert.equal((chart.match(/class="ev-doc"/g)||[]).length,rows.length);
    for(const r of rows)for(const d of r.dates)assert(chart.includes(d));
  }
  const g=groups(humans);
  for(const bins of [g.phase,g.breadth])assert.equal(sum(bins.map(b=>b[1])),humans.length);
  assert.equal(g.phase.find(([l])=>l.startsWith('Conflicting'))?.[1]??0,humans.filter(c=>c.status.tie).length);
  assert(!humans.some(c=>/networkrail-eric-essex|dimensional-unitree-sf-data/.test(c.slug)));
});
test('Field notes are keyed to a documented humanoid case, keep sister sites distinct and do not infer missing counts',()=>{
  for(const [slug,study] of Object.entries(studies)){
    const c=humans.find(c=>c.slug===slug);
    assert(c,slug);
    assert(c.robots.some(r=>/Unitree/i.test(r.manufacturer)),slug);
    assert(c.sources.some(s=>study.refs.some(ref=>s.url===ref.url||s.url?.replace('www.','')===ref.url)),slug);
    const chart=evidenceChart(c);
    assert(chart.includes(study.question));
    assert(study.safety&&study.next&&study.limit);
    assert(mini(c).includes('/deployments/'+slug+'/#evidence-chart'));
    for(const ref of study.refs)assert.equal(new URL(ref.url).protocol,'https:');
  }
  const data=JSON.parse(graphicFiles(humans,'test').get('assets/deployment-graphics/unitree.json'));
  assert.equal(data.items.length,Object.keys(studies).length);
  assert.equal(new Set(data.items.filter(s=>s.kind==='pair').map(s=>s.url)).size,2);
  const runs=data.items.find(s=>s.kind==='trials').figure.runs;
  assert.equal(runs.length,5);
  assert.equal(runs.filter(r=>r.received===null&&r.exact_95_pct===null).length,2);
  assert.equal(runs.filter(r=>r.percent>=99).length,2);
  assert.equal(runs.filter(r=>r.exact_95_pct?.[0]>=99).length,0);
  assert.match(data.items.find(s=>s.kind==='range').figure.meaning,/workload/i);
  assert.match(data.items.find(s=>s.kind==='reach').figure.meaning,/campaign/i);
});
test('The public chart, strip and exports accept public input only, escape labels and preserve undated sources',()=>{
  const candidate=structuredClone(humans[0].public_records[0]);
  const privateText='never_include_this';
  Object.assign(candidate,{source_title:'<bad>',source_publisher:'=SUM(3,4)<test>',publication_date:null,metrics:privateText,claim_text:privateText,notes:privateText});
  const c=publicCases([candidate])[0], rows=documentRows(c);
  assert.deepEqual(rows[0].dates,['Undated']);
  const html=evidenceChart(c)+mini(c,true)+overview([c]);
  const csv=graphicFiles([c],'test').get('assets/deployment-graphics/humanoid-evidence.csv');
  assert(!html.includes('<test>'));
  assert(html.includes('&lt;test&gt;')&&csv.includes("'=SUM"));
  assert(!(html+csv).includes(privateText));
});
test('A later bilingual report takes the lead, archives the original URLs and rejects duplicate or incomplete entries',()=>{
  const original=series.at(-1),v=()=> 'example';
  const next={...original,key:'fixture-only',date:'2099-01-02',file:'assets/fixture-only/data.csv',
    paths:{es:'/es/despliegue-de-robots/fixture-only/',en:'/robot-deployment-report/fixture-only/'},
    pdf:l=>'/assets/fixture-only/report-'+l+'.pdf',
    teaser:l=>'<aside id="fixture-only"><a href="'+next.paths[l]+'">Test</a><a href="'+next.pdf(l)+'?v=example">PDF</a></aside>'};
  const list=publicationOrder([original,next]);
  assert.equal(list[0],next);
  assert.throws(()=>publicationOrder([original,original]));
  assert.throws(()=>publicationOrder([original,{...next,file:original.file}]));
  assert.throws(()=>publicationOrder([original,{...next,paths:original.paths}]));
  assert.throws(()=>publicationOrder([original,{...next,pdf:()=>next.pdf('es')}]));
  for(const l of ['en','es']){
    const block=seriesBlock(l,v,list);
    assert.equal(block.jump[0],'#fixture-only');
    assert(block.body.includes(original.paths[l])&&block.body.includes(original.pdf(l)));
    assert.throws(()=>edition(next,l,v));
    assert(!seriesBlock(l,v).body.includes('fixture-only'));
    for(const entry of series)assert(edition(entry,l,v).body.includes(entry.paths[l==='es'?'en':'es']));
  }
});
