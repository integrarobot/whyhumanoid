import { taskData, taskDiagram, taskFile, taskFiles, taskIndex, taskStyleFile, validateTasks } from './task-view.mjs';
// Public graphics and daily report regression tests. Imported by test-robot-scope.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publicCases } from '../../server/src/public/cases.js';
import { documentRows, evidenceChart, graphicFiles, groups, humanoidCases, mini, overview } from './view.mjs';
import { studies } from './unitree.mjs';
import { renderCasePage } from '../deployments-view.mjs';
import { fieldNotes } from './field-notes.mjs';
import { pilots } from './pilot-notes.mjs';
import { pilotData, pilotFile, pilotIndex, pilotStudy } from './pilot-view.mjs';
import { fieldFile, fieldStudy, possibleFailures, reviewIndex } from './field-view.mjs';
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

test('December field reviews resolve to public cases and preserve the source records and the Unitree series',()=>{
  const charts=graphicFiles(humans,'test');
  const data=JSON.parse(charts.get(fieldFile));
  const index=overview(humans);
  assert.equal(data.items.length,Object.keys(fieldNotes).length);
  assert.equal(new Set(data.items.map(s=>s.url)).size,data.items.length);
  assert(index.includes('id="field-reviews"')&&index.includes('id="unitree"'));
  for(const [slug,d] of Object.entries(fieldNotes)){
    const c=humans.find(c=>c.slug===slug);
    assert(c,slug);
    assert(!studies[slug]);
    assert(d.refs.length>=2&&d.next&&d.safety&&d.reading);
    assert(index.includes('/deployments/'+slug+'/#evidence-chart'));
    const output=evidenceChart(c);
    const page=renderCasePage(c,{company:()=>null,robots:()=>[]},{graphic:output});
    assert.match(page,/<h2>Public summary<\/h2><p class="caveat">[^<]*not facts verified by whyhumanoid\./);
    assert.equal(page.includes('The most advanced stage is displayed below'),!!c.status.tie);
    assert.equal((output.match(/class="fr-chart"/g)||[]).length,1);
    assert(output.includes(d.title)&&output.includes('class="ev-sources"'));
    assert(d.refs.every(r=>r.url.startsWith('https://')&&output.includes(r.url)));
    if(d.related)assert(humans.some(x=>x.slug===d.related[0]));
    assert(data.items.some(r=>r.url==='https://whyhumanoid.com/deployments/'+slug+'/#evidence-chart'&&r.title===d.title));
    assert(!output.includes('NaN'));
  }
  assert.equal(reviewIndex([]),'');
  assert.equal(fieldStudy('unrelated-case'),'');
  assert.equal(JSON.parse(graphicFiles([],'test').get(fieldFile)).items.length,0);
  assert.equal(JSON.parse(charts.get('assets/deployment-graphics/unitree.json')).items.length,Object.keys(studies).length);
});
test('Conditional rounding is bounded by the integers on each side, without manufacturing a failure count',()=>{
  const c=fieldNotes['agibot-longcheer-nanchang-2026'].chart;
  const matches=[];
  for(let n=0;n<=c.tasks;n++)if(Math.round((c.tasks-n)*10000/c.tasks)===c.reported*100)matches.push(n);
  assert.deepEqual(matches,[4,5,6,7,8,9]);
  assert.deepEqual(possibleFailures(c),{low:4,high:9});
  assert.deepEqual(possibleFailures({tasks:20000,reported:100,decimals:2}),{low:0,high:1});
  assert.throws(()=>possibleFailures({...c,tasks:0}));
  assert.match(fieldStudy('agibot-longcheer-nanchang-2026'),/actual count is unknown/);
});
test('Different scopes keep different units, unknown results and original estimates',()=>{
  const dallas=fieldStudy('moxi-medical-city-dallas');
  assert(['833 h','1,667 h','2,500 h','Denton','illustrative'].every(s=>dallas.includes(s)));
  const w=fieldStudy('voyah-xiaolan-wuhan-golden-factory-2026');
  assert(w.includes('40+ s')&&w.includes('87 s')&&w.includes('known defects'));
  assert.equal((fieldStudy('mitsubishi-estate-tokyo-agibot-hq-cargo-poc').match(/aria-label="Reported"/g)||[]).length,4);
  assert.equal((fieldStudy('jrwest-multifunctional-railway-machinery').match(/class="fr-open"/g)||[]).length,2);
  assert.equal((fieldStudy('agility-digit-gxo-spanx').match(/&gt;100,000 totes/g)||[]).length,2);
  assert.match(fieldStudy('diligent-moxi-chla'),/neither a local handover date/);
});

test('Pilot reviews resolve to public evidence, preserve history and keep editorial checks separate',()=>{
  const all=JSON.parse(graphicFiles(humans,'test').get(pilotFile));
  const index=pilotIndex(humans);
  assert.equal(all.items.length,53);
  assert.equal(new Set(all.items.map(d=>d.url)).size,all.items.length);
  const entries=index.split('<div class="pt-groups">')[1];
  assert.equal((entries.match(/#evidence-chart"/g)||[]).length,all.items.length);
  assert.equal((index.match(/<i><\/i>/g)||[]).length,all.items.length);
  assert.deepEqual(['task','context','other'].map(kind=>all.items.filter(s=>s.measure.kind===kind).length),[11,6,36]);
  for(const s of all.items){
    const row=s.chart.rows[s.measure.exampleRow-1];
    if(s.measure.kind==='other')assert.equal(row,undefined);
    else assert(row && !row.variant && /[0-9]/.test(row.value));
  }
  assert(overview(humans).includes('href="#pilot-reviews"'));
  for(const [slug,d] of Object.entries(pilots)){
    const c=humans.find(c=>c.slug===slug);
    assert(c&&!studies[slug]&&!fieldNotes[slug],slug);
    const output=evidenceChart(c), link='/deployments/'+slug+'/#evidence-chart';
    const page=renderCasePage(c,{company:()=>null,robots:()=>[]},{graphic:output});
    assert.match(page,/<h2>Public summary<\/h2><p class="caveat">[^<]*not facts verified by whyhumanoid\./);
    assert.equal((output.match(/class="fr-chart"/g)||[]).length,1);
    assert.equal((output.match(/class="ev-doc"/g)||[]).length,c.sources.length);
    assert(!/NaN|undefined|<script/.test(output));
    assert(index.includes(link)&&d.next&&d.gap&&d.safety&&d.limit&&d.finding);
    assert(d.refs.length>0&&d.chart.rows.length>=2);
    assert.equal(new Set(d.refs.map(r=>r.url)).size,d.refs.length);
    for(const row of d.chart.rows){
      assert(Number.isInteger(row.ref)&&row.ref>0&&d.refs[row.ref-1]?.label);
      if(row.variant==='gap'||row.variant==='plan')assert(!Object.hasOwn(row,'amount'));
      if(d.chart.type==='percent'&&row.amount!=null)assert.equal(row.value,row.amount+'%');
      if(d.chart.type==='bars')assert.equal(row.value,String(row.amount));
    }
    const item=all.items.find(r=>r.url==='https://whyhumanoid.com'+link);
    assert.deepEqual(item.chart,d.chart);
    for(const ref of item.refs)assert.equal(new URL(ref.url).protocol,'https:');
    for(const [other] of d.related||[])assert(pilots[other]?.related?.some(([id])=>id===slug));
    assert.equal(item.related.length,d.related?.length||0);
  }
  assert.equal(pilotStudy('unknown-slug'),'');
  assert.equal(pilotIndex([]),'');
  assert.deepEqual(JSON.parse(pilotData([])).items,[]);
  const subset=humans.filter(c=>c.slug==='humanoid-ford-cologne-2026');
  const data=pilotData(subset.map(c=>({...c,notes:'restricted_payload',claim_text:'restricted_payload'})));
  assert.equal(JSON.parse(data).items.length,1);
  assert(!data.includes('restricted_payload'));
});
test('Pilot graphics preserve distinct denominators and separate planned from observed results',()=>{
  const x=pilots['agibot-g2-xuhui-retail-trial-2026'].chart;
  assert.equal(sum(x.rows.map(r=>r.amount)),1730);
  assert.equal(x.robotTest.passed,4);
  assert.equal(x.robotTest.tested,6);
  const ford=pilots['humanoid-ford-cologne-2026'];
  const [target,reported]=ford.chart.rows;
  assert.equal(target.variant,'target');
  assert.equal(100*(reported.amount-target.amount)/target.amount,66);
  assert(ford.limit.includes('60%')&&ford.limit.includes('66%'));
  assert.match(ford.finding,/one hour of uninterrupted operation/);
  assert.match(ford.limit,/six weeks.*first discussion.*demonstration/);
  assert(ford.refs.some(r=>r.label.includes('Euronews')));
  const leak=pilots['ubtech-walker-s1-audi-faw-changchun-2025'];
  const vision=leak.chart.rows.find(r=>r.value==='<70 ms');
  assert.equal(vision.label,'Visual recognition');
  assert.match(leak.refs[vision.ref-1].url,/^https:\/\/www\.audi-faw-nev\.com\.cn\//);
  const thresholds=Object.values(pilots).filter(s=>s.chart.type==='threshold');
  assert.equal(thresholds.length,2);
  for(const c of thresholds){
    assert(c.chart.rows.some(r=>r.variant==='target'));
    assert(c.chart.rows.some(r=>r.variant==='gap'));
    assert(!c.chart.rows.some(r=>Object.hasOwn(r,'amount')));
  }
  assert.match(pilots['bd-atlas-hmgma-rmac-2026'].limit,/overlap/);
});

const taskFixture=slug=>({[slug]:{title:'Move <totes>',question:'How many arrive?',safety:'Who restarts it?',
  steps:[['Pick','Lift a tote',1],['Carry','Walk to the belt',2],['Check','Count correct arrivals',0]],
  refs:[['Publisher & Co','A "report"','https://example.com/a?x=1&y=2','2026-05-04'],['Trade paper','Site visit','https://example.com/b',null]]}});
test('Task diagrams separate cited steps from proposed checks and escape their input',()=>{
  const c=humans[0], data=validateTasks(taskFixture(c.slug)), html=taskDiagram(c.slug,data);
  assert.equal((html.match(/tk-node tk-sourced/g)||[]).length,2);
  assert.equal((html.match(/tk-node tk-proposed/g)||[]).length,1);
  const proposed=html.slice(html.indexOf('tk-node tk-proposed')).split('</li>')[0];
  assert(proposed.includes('Proposed check')&&proposed.includes('No result is claimed')&&!proposed.includes('<a '));
  assert(html.includes('Move &lt;totes&gt;')&&html.includes('https://example.com/a?x=1&amp;y=2'));
  assert(html.includes('datetime="2026-05-04"')&&html.includes('Undated'));
  assert(!/<script|undefined|null/.test(html));
  assert(taskIndex(humans,data).includes('/deployments/'+c.slug+'/#task-diagram'));
  const files=new Map(taskFiles(humans,'test',data)), out=JSON.parse(files.get(taskFile));
  assert.deepEqual(out.items[0].steps.map(s=>[s.basis,s.reference]),[['cited_source',1],['cited_source',2],['proposed_check',null]]);
  assert.equal(out.items[0].refs[1].date,null);
  assert(files.get(taskStyleFile).includes('.tk-proposed'));
  assert.equal(taskDiagram('constructor',data)+taskIndex([],data),'');
});
test('Task data rejects missing references, unsafe links and incomplete sequences',()=>{
  const broken=change=>{const data=taskFixture('x');change(data.x);return ()=>validateTasks(data);};
  for(const change of [d=>d.steps[0][2]=3,d=>d.steps[0][2]=-1,d=>d.steps[0][2]='1',d=>d.steps.pop(),d=>d.steps.push(d.steps[0],d.steps[0]),
    d=>d.refs[0][2]='javascript:alert(1)',d=>d.refs[0][2]='https://user:pass@example.com/',d=>d.refs=[],d=>d.safety=' '])
    assert.throws(broken(change),/Task diagram x/);
});
test('Every humanoid case without an earlier study has a task diagram above its source chart',()=>{
  const slugs=Object.keys(taskData);
  for(const slug of slugs)assert(!pilots[slug]&&!studies[slug]&&!fieldNotes[slug]&&humans.some(c=>c.slug===slug),'Not a public humanoid case: '+slug);
  const missing=humans.filter(c=>!studies[c.slug]&&!fieldNotes[c.slug]&&!pilots[c.slug]&&!taskData[c.slug]).map(c=>c.slug);
  assert.deepEqual(missing,[]);
  for(const slug of slugs){
    const html=evidenceChart(humans.find(c=>c.slug===slug));
    assert(html.indexOf('id="task-diagram"')>0&&html.indexOf('id="task-diagram"')<html.indexOf('class="ev-sources"'),slug);
  }
  assert.equal(JSON.parse(graphicFiles(humans,'test').get(taskFile)).items.length,slugs.length);
});
test('Editorial inferences are distinguished from publisher claims in both formats',()=>{
  const item=JSON.parse(graphicFiles(humans,'test').get(taskFile)).items.find(i=>i.steps.some(s=>s.label==='Scope and limits'));
  assert(item);
  assert.equal(item.steps.find(s=>s.label==='Scope and limits').basis,'editorial_interpretation');
  assert(taskDiagram(new URL(item.url).pathname.split('/')[2]).includes('Our reading'));
});

test('Deployment story marks, sector links and evidence match the public cases and their chart destinations', () => {
  const page = read('deployments/index.html');
  const story = page.split('id="deployment-story"')[1].split('</section>')[0];
  const dated = cases.filter(c => c.status.dated);
  const op = dated.filter(c => c.status.key === 'op');
  assert.equal((story.match(/<i title=/g) || []).length, cases.length);
  for (const [status,count] of Object.entries(cases.reduce((out,c) => {
    const key = c.status.dated ? c.status.key : 'undated';
    out[key] = (out[key] || 0) + 1;
    return out;
  }, {}))) {
    const row = story.split('class="ds-lab" href="?status=' + status + '#cases"')[1].split('</li>')[0];
    assert.equal((row.match(/<i title=/g) || []).length, count);
  }
  for (const [,value,operating,total] of story.matchAll(/class="ds-lab" href="\?sector=([^#]+)#cases"[^]*?<b>(\d+)<\/b> in operation of <b>(\d+)<\/b>/g)) {
    const key = decodeURIComponent(value);
    assert.equal(+total, cases.filter(c => c.sectors.includes(key)).length);
    assert.equal(+operating, op.filter(c => c.sectors.includes(key)).length);
  }
  assert(story.includes('href="?status=op&amp;review=customer_confirmed#cases"'));
  const directory = page.split('id="dcs"')[1];
  const slugs = [...directory.matchAll(/href="\/deployments\/([^/]+)\/#evidence-chart"/g)].map(m => m[1]);
  assert.deepEqual(slugs.sort(), humans.filter(c => c.sources.length).map(c => c.slug).sort());
  assert(!read('assets/deployments.js').includes('navigator.language'));
});

import './outcomes.test.mjs';
