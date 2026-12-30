import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { assemble, checkReports, clipURL, rss, DATA, ROBOT } from './neo/model.mjs';
import { htmlProblems, readPolicy } from './check-csp.mjs';
const read = f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const site='https://whyhumanoid.com';
const record=JSON.parse(read('tools/neo/record.json'));
const d=assemble(site);
const html=read('neo/index.html');
const doc=new JSDOM(html).window.document;
const list=sel=>[...doc.querySelectorAll(sel)];
const reviewed='2026-12-30';

test('NEO uses exactly the reviewed sources and stable identifiers, leaving unknown quantities explicit',()=>{
  assert.deepEqual(JSON.parse(read(DATA.slice(1))),d);
  assert.equal(d.robot.canonical,site+ROBOT);
  assert.ok(d.media.images.length>=36);
  assert.ok(d.media.videos.length>=81);
  assert.ok(d.staff_archive.videos.length>=38);
  assert.equal(d.evidence.recipient_report_count,d.evidence.recipient_reports.length);
  assert.equal(d.evidence.reviewed_homes,new Set(d.evidence.owner_reports.map(r=>r.case_key)).size);
  assert.equal(d.evidence.report_count,d.evidence.owner_reports.length);
  if (d.updated===reviewed) {
    assert.equal(d.evidence.recipient_report_count,1);
    assert.equal(d.evidence.reviewed_homes,0);
    assert.equal(d.rollout.units_delivered,null);
    assert.equal(d.rollout.households_served,null);
    assert.equal(d.rollout.public_delivery_date,null);
    assert.equal(d.specifications.hand_dof.v4,null);
    assert.equal(d.software.expert_mode_in_core,false);
    assert.equal(d.media.posts,78);
    assert.equal(d.staff_archive.videos.length,38);
    assert.equal(d.staff_archive.videos.reduce((sum,item)=>sum+item.seconds,0),1153);
    assert.equal(doc.querySelector('#watch-guide summary span').textContent,'8:04');
    assert.deepEqual(['YouTube','Instagram','X'].map(p=>d.media.videos.filter(v=>v.platform===p).length),[23,39,19]);
    assert.equal(d.media.videos.filter(v=>v.collaboration).length,6);
    assert.equal(d.media.videos.filter(v=>v.slide).length,7);
    assert.equal(d.lab.tasks.length*d.lab.attempts_per_task,240);
    assert.equal(d.commercial.subscription_per_month*36,17964);
  }
  assert.ok(read('llms.txt').includes(DATA));
  for (const f of ['humanoids/index.html',ROBOT.slice(1)+'index.html','companies/1x/index.html','robots/1x-neo-home-robot-1.md','sitemap.xml']) {
    assert.ok(read(f).includes('/neo/'),f);
  }
});
test('all references are present without scripts, with visible credits and no eager player requests',()=>{
  assert.equal(list('#neo iframe').length,0);
  assert.deepEqual(htmlProblems(html,readPolicy(),'neo/index.html').problems,[]);
  assert.equal(list('#neo [src]').some(el=>!el.getAttribute('src').startsWith('/assets/')),false);
  assert.equal(list('[data-photo]').length,d.media.images.length);
  assert.equal(list('[data-platform]').length,d.media.placements);
  assert.equal(list('[data-staff]').length,d.staff_archive.videos.length);
  assert.deepEqual(list('#watch-guide [data-film]').map(el=>el.dataset.film),d.media.viewing_guide.map(g=>g.id));
  assert.equal(list('#neo [data-film]').every(el=>el.href.startsWith('https://www.youtube.com/watch?v=')),true);
  assert.equal(list('a[href^="#"]').every(el=>!!doc.getElementById(el.hash.slice(1))),true);
  const links=new Set(list('a').map(el=>el.href));
  for(const v of [...d.media.videos,...d.staff_archive.videos,...Object.values(d.sources)]) assert.ok(links.has(v.url),v.url);
  for(const el of list('[data-photo],.neo-generations figure,.neo-portrait,#neo-lightbox')) {
    assert.ok(el.querySelector('.neo-credit')?.textContent==='Courtesy of 1X');
  }
  const ids=list('[id]').map(el=>el.id);
  assert.equal(new Set(ids).size,ids.length);
  const xml=new JSDOM(rss(d),{contentType:'text/xml'}).window.document;
  assert.equal(xml.querySelectorAll('item').length,d.changes.length);
  assert.equal(read('neo/feed.xml'),rss(d));
  assert.ok(list('form#contact-form').length===1);
});
test('a recipient’s disclosure travels with the original and cannot turn a handover into a task',()=>{
  const first=d.evidence.recipient_reports.find(r=>r.id==='receipt-carlton');
  if (d.updated===reviewed) {
    assert.equal(first.relationship,'connected');
    assert.equal(first.programme,'Friends & Family');
    assert.deepEqual([first.observed,first.acquisition,first.home_use,first.control],[null,null,null,'unknown']);
    assert.equal(d.evidence.report_count,0);
    assert.ok(doc.querySelector('.neo-hero a[href="#receipt-carlton"]'));
    assert.ok(doc.querySelector('#dar-'+first.related_staff_post_id+' a[href="#receipt-carlton"]'));
    assert.deepEqual(first.sources, ['carlton','carltonfollowup','carltonreply']);
    assert.deepEqual(first.control_claim, {mode:'autonomous',source:'carltonreply',scope:'original_post',independently_verified:false});
    assert.equal(d.sources[first.control_claim.source].url, 'https://x.com/willdepue/status/2137983158066754046');
    assert.match(doc.getElementById(first.id).textContent, /recipient described the action in this clip as autonomous\. We could not verify/);
    assert.match(doc.getElementById(first.id).textContent, /Control mode unverified/);
    for(const k of first.sources){
      assert.ok(doc.querySelector('#receipt-carlton a[href="'+d.sources[k].url+'"]'));
      assert.ok(rss(d).includes(d.sources[k].url));
    }
  }
  for(const r of d.evidence.recipient_reports){
    assert.ok(doc.getElementById(r.id));
    assert.ok(r.sources.every(k=>doc.querySelector('#'+r.id+' a[href="'+d.sources[k].url+'"]')));
  }
  if (!first) return;
  for (const diff of [{home_use:true},{control:'autonomous'},{observed:'2026-12-31'},{sources:[]},{relationship:'independent'},
    {summary:'user@example.org'},{address:'private'},{sources:['update']},{sources:['carlton','carlton']},{related_staff_post_id:'missing'}]) {
    const copy=structuredClone(record);
    Object.assign(copy.evidence.recipient_reports.find(r=>r.id===first.id),diff);
    assert.throws(()=>assemble(site,copy));
  }
  if(first.control_claim) for(const diff of [{mode:'unknown'},{independently_verified:true},{source:'carlton'},
    {scope:'all_tasks'},{source:'update'},{source:'missing'},{private_contact:'private'}]){
    const copy=structuredClone(record);
    Object.assign(copy.evidence.recipient_reports.find(r=>r.id===first.id).control_claim,diff);
    assert.throws(()=>assemble(site,copy));
  }
  for(const url of ['https://x.com/alias/status/'+first.related_staff_post_id,'https://twitter.com/i/status/2137970838481883642',
    'https://x.com/1x_tech/status/2137983082892329470','https://bit.ly/fixture']) {
    const copy=structuredClone(record);
    copy.sources.carltonfollowup.url=url;
    assert.throws(()=>assemble(site,copy),/duplicate|company and staff|original permalink/);
  }
  const copy=structuredClone(record);
  copy.evidence.recipient_reports.push({...first,id:'receipt-again'});
  assert.throws(()=>assemble(site,copy),/duplicate/);
});
test('the buyer FAQ attributes both pack figures and keeps live-correction consent unresolved',()=>{
  const {specifications:spec,product_faq:faq}=d;
  const pack=spec.battery_comparison;
  assert.equal(pack.faq_kWh*1000,pack.faq_Wh);
  assert.equal(Math.abs(spec.battery_Wh-pack.faq_Wh),pack.difference_Wh);
  assert.equal(pack.delivered_unit_Wh,null);
  assert.equal(faq.independently_verified,false);
  assert.equal(faq.opt_out_covers_live_corrections,null);
  assert.equal(d.software.companion.training_opt_out,null);
  if(d.updated===reviewed){
    assert.deepEqual([spec.battery_Wh,pack.faq_Wh,pack.difference_Wh],[842,750,92]);
    assert.match(doc.getElementById('software').textContent,/842 Wh.*0\.75 kWh \(750 Wh\).*92 Wh/);
    assert.match(doc.getElementById('neo-cooking').textContent,/initially restricts cooking/);
    assert.match(doc.getElementById('neo-data-sharing').textContent,/opt-out/);
    assert.match(doc.getElementById('neo-safe-use').textContent,/moisture/);
    assert.ok(doc.querySelector('#neo-cooking a[href="'+d.sources.cook.url+'"]'));
    assert.equal(faq.autonomy_default_claimed,true);
    assert.equal(faq.improvement_sharing_opt_out_claimed,true);
  }
  for(const diff of [{faq_Wh:842},{faq_kWh:750},{difference_Wh:0},{delivered_unit_Wh:842},{status:'verified'}]){
    const copy=structuredClone(record);
    Object.assign(copy.specifications.battery_comparison,diff);
    assert.throws(()=>assemble(site,copy));
  }
  for(const diff of [{whole_robot_waterproof:true},{cooking_initially_restricted:false},
    {independently_verified:true},{data_for_requests:'user@example.org'},{sources:['order']},
    {additional_subscription_required_after_purchase:true},{opt_out_covers_live_corrections:true}]){
    const copy=structuredClone(record);
    Object.assign(copy.product_faq,diff);
    assert.throws(()=>assemble(site,copy));
  }
});
test('maker footage stays separate from counted attempts, measured outcomes and households',()=>{
  const demo = d.evidence.maker_demo;
  const pane = doc.getElementById(demo.id);
  assert.ok(pane && !pane.closest('#reports'));
  assert.ok(demo.sources.every(k=>pane.querySelector('a[href="'+d.sources[k].url+'"]')));
  assert.equal(demo.rows*demo.columns,24);
  for (const diff of [{attempts:24},{success_rate:100},{control:'autonomous'},{households:1},{panels:25},
    {source:'unknown'},{published:'2025-12-29'},{address:'private'},{interventions:0}]) {
    const copy=structuredClone(record);
    Object.assign(copy.evidence.maker_demo,diff);
    assert.throws(()=>assemble(site,copy));
  }
  for(const diff of [{retention_days:0.5},{training_opt_out:true},{response_seconds_claimed:[2,0.9]}]){
    const copy=structuredClone(record);
    Object.assign(copy.software.companion,diff);
    assert.throws(()=>assemble(site,copy));
  }
});
test('rejects private input, invented counts, dangerous URLs and duplicated clips',()=>{
  for (const mutate of [
    x=>x.evidence.private_notes='private',x=>x.evidence.owner_reports.push({alias:'fixture'}),
    x=>x.rollout.units_delivered='unknown',x=>x.rollout.households_served=-1,
    x=>x.timeline[0].sources=['notfound'],x=>x.sources.update.url='javascript:alert(0)',
    x=>x.sources.update.url='https://example.com/?token=fixture',x=>x.commercial.customer_email='private',
    x=>x.lab.tasks[0].percent=103,x=>x.changes.push(x.changes[0]),
  ]) {const x=structuredClone(record);mutate(x);assert.throws(()=>assemble(site,x));}
  assert.throws(()=>assemble(site,record,[d.media.videos[0],d.media.videos[0]].map(({url,collaboration,...v})=>v)),/duplicate/);
  assert.throws(()=>clipURL({platform:'YouTube',author:'1X-tech',id:'invalid.com/',seconds:42}));
  assert.throws(()=>clipURL({platform:'X',author:'radbackwards',id:'2138077281293861191'}));
});
test('repeat reports count one home and attempts remain separate from interventions',()=>{
  const base={id:'obs-first',case_key:'home-xyz987',observed:'2026-12-28',published:'2026-12-29',reviewed,
    url:'https://example.com/post-a',task:'Laundry',control:'unknown',version:null,evidence:'owner_account',
    relationship:'undisclosed',result:'An edited clip shows the last step.',attempts:null,completed:null,
    interventions:null,elapsed_minutes:null,human_minutes:null};
  const follow={...base,id:'obs-later',url:'https://example.com/post-b',attempts:5,completed:3,control:'assisted',interventions:2};
  assert.equal(checkReports([base,follow],reviewed),1);
  assert.equal(checkReports([base,{...follow,case_key:'home-xyz986'}],reviewed),2);
  for(const diff of [{attempts:0},{attempts:2,completed:3},{observed:'2026-12-31'},{email:'hidden'},{control:'autonomous',interventions:1},{result:'name@example.com'},
    {url:'https://x.com/1x_tech/status/1'},{url:'https://x.com/radbackwards/status/1'},{url:'https://www.1x.tech/neo'}]) {
    assert.throws(()=>checkReports([{...base,...diff}],reviewed));
  }
  assert.throws(()=>checkReports([base,{...follow,url:base.url}],reviewed));
});
test('the same social post cannot become independent evidence through a different URL',()=>{
  const base={id:'obs-identity',case_key:'home-xyz987',observed:'2026-12-28',published:'2026-12-29',reviewed,
    task:'Laundry',control:'unknown',version:null,evidence:'owner_account',relationship:'undisclosed',
    result:'One attempt on camera.',attempts:1,completed:1,interventions:null,elapsed_minutes:null,human_minutes:null};
  const source=(platform)=>d.media.videos.find(v=>v.platform===platform).id;
  for (const url of [
    'https://youtu.be/'+source('YouTube'),
    'https://www.youtube.com/shorts/'+source('YouTube'),
    'https://www.instagram.com/p/'+source('Instagram')+'/',
    'https://twitter.com/i/status/'+source('X'),
    'https://x.com/alias/status/'+d.staff_archive.videos[0].id,
    'https://x.com/alias/status/2137581615216046219',
    ...(d.sources.carlton?['https://twitter.com/i/status/2137970838481883642']:[]),
    'https://x.com/BerntBornich/status/1111111111111111111',
    'https://x.com/_sam_sinha_/status/1111111111111111111',
    'https://x.com/alias/status/2137976286127571141',
    'https://blog.1x.tech/posts/1', 'https://t.co/short', 'https://example.org/a%40b'
  ]) {
    const copy=structuredClone(record);
    copy.evidence.owner_reports.push({...base,url});
    assert.throws(()=>assemble(site,copy),/duplicate|company and staff|original permalink/);
  }
  const link='https://www.youtube.com/watch?v=AbC123a_1-2';
  assert.throws(()=>checkReports([{...base,url:link,control:'autonomous'}],reviewed),/zero interventions/);
  assert.throws(()=>checkReports([{...base,url:link},{...base,id:'obs-two',url:'https://youtu.be/AbC123a_1-2'}],reviewed),/duplicate/);
  assert.equal(checkReports([{...base,url:link,control:'autonomous',interventions:0}],reviewed),1);
});
