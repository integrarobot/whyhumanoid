import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { loadNvidiaRobotics, renderNvidiaRobotics } from './nvidia-robotics-view.mjs';
import { componentsCore } from './export-components.mjs';
const root=new URL('../',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
test('NVIDIA map links exact public products and reviewed software profiles, preserving source and historical scope',()=>{
 const d=loadNvidiaRobotics(),hw=read('data/preview/hardware.json').rows,sw=read('data/software/atlas.json').profiles;
 for(const c of [...d.components,...d.alternatives]) assert(hw.some(x=>x.component_id===c.id),c.id);
 for(const r of d.resources) assert(sw.some(x=>x.id===r.slug),r.slug);
 assert.equal(d.editorial.coverage.length,new Set(d.editorial.coverage.map(x=>x.url)).size);
 assert(d.editorial.coverage.length>60);assert.equal(d.layers.length,5);
 const groot=sw.find(x=>x.id==='groot-2');assert(groot.facts.availability.some(x=>/December/.test(x.text)));assert(!groot.access_tags.includes('model-weights'));
 assert(hw.some(x=>x.component_id==='CMP-TAC-005'),'historical PX-6AX remains');assert(sw.some(x=>x.id==='groot'),'historical GR00T profile remains');
});
test('Compute location comes from a stated source metric; mixed vendors and unknowns stay distinct',()=>{
 const W=componentsCore(),hw=read('data/preview/hardware.json').rows,by=id=>hw.find(r=>r.component_id===id);
 assert.equal(W.computeLocation(by('CMP-CMU-003')),'on_robot');assert.equal(W.computeLocation(by('CMP-CMU-012')),'data_centre');assert.equal(W.computeLocation(by('CMP-CMU-013')),'data_centre');assert.equal(W.computeLocation(by('CMP-CMU-014')),'on_robot');assert.equal(W.computeLocation(by('CMP-CMU-018')),'industrial_edge');
 assert.equal(W.computeLocation({...by('CMP-CMU-012'),technical_specifications:''}),'not_recorded');assert.equal(W.computeLocation({...by('CMP-CMU-012'),technical_specifications:'compute_location | toString |  |  | https://example.com |  | 2026-12-07'}),'not_recorded');assert.equal(W.computeLocation(hw.find(x=>x.component_id==='CMP-TAC-001')),'');
});
test('Research is readable without scripts and all local links and source citations resolve',()=>{
 const html=renderNvidiaRobotics({companyByName:()=>null}),doc=new JSDOM(html).window.document;assert.equal(doc.querySelectorAll('script').length,0);assert.equal(doc.querySelectorAll('#nv-hardware tbody tr').length,8);
 for(const a of doc.querySelectorAll('a[href]')){const u=new URL(a.getAttribute('href'),'https://whyhumanoid.com/companies/nvidia/');if(u.origin!=='https://whyhumanoid.com')continue;if(u.pathname==='/companies/nvidia/'){assert(doc.getElementById(u.hash.slice(1)),u.href);continue;}const target=new URL(u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''),root);assert(existsSync(target),u.href);if(u.hash){const targetDoc=new JSDOM(readFileSync(target,'utf8')).window.document;assert(targetDoc.getElementById(decodeURIComponent(u.hash.slice(1))),u.href);}}
});
