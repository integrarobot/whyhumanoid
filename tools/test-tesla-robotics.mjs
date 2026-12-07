import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { loadTeslaRobotics, validateTeslaRobotics, renderTeslaRobotics, teslaCompany } from './tesla-robotics-view.mjs';
const root = new URL('../',import.meta.url);
test('Tesla research rejects unresolved citations, duplicate coverage, unsafe URLs and invalid dates',()=>{
 const original=loadTeslaRobotics();
 for(const mutate of [d=>d.layers[0].source_ids=['missing'],d=>d.sources[0].url='javascript:alert(1)',d=>d.editorial.coverage.push(d.editorial.coverage[0]),d=>d.reviewed_at='2026-02-31',d=>d.editorial.milestones[0].url='https://www.integrarobot.com/p/missing',d=>d.sources[0].locator='/Users/private/notes']){
  const d=structuredClone(original);mutate(d);assert.throws(()=>validateTeslaRobotics(d));
 }
 assert(teslaCompany({path:'/companies/tesla/'}));assert(!teslaCompany({path:'/companies/nvidia/'}));
});
test('Every research citation and cross-link resolves without JavaScript; IDs are unique',()=>{
 const doc=new JSDOM(renderTeslaRobotics()).window.document;
 assert.equal(doc.querySelectorAll('script').length,0);
 const ids=[...doc.querySelectorAll('[id]')].map(e=>e.id);assert.equal(ids.length,new Set(ids).size);
 for(const a of doc.querySelectorAll('a[href]')){
  const u=new URL(a.getAttribute('href'),'https://whyhumanoid.com/companies/tesla/');
  if(u.origin!=='https://whyhumanoid.com')continue;
  if(u.pathname==='/companies/tesla/'&&doc.getElementById(u.hash.slice(1)))continue;
  const target=new URL(u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''),root);assert(existsSync(target),u.href);
  if(u.hash){const targetDoc=new JSDOM(readFileSync(target,'utf8')).window.document;assert(targetDoc.getElementById(decodeURIComponent(u.hash.slice(1))),u.href);}
 }
});
test('Public Tesla page preserves existing catalogue sections and source attribution',()=>{
 const doc=new JSDOM(readFileSync(new URL('companies/tesla/index.html',root),'utf8')).window.document;
 for(const id of ['robotics-research','ts-versions','ts-tasks','manufacturing','deployment-records'])assert(doc.getElementById(id),id);
 assert.equal(doc.querySelectorAll('.nv-stack article').length,5);
 assert.equal(doc.querySelectorAll('.nv-sources>li').length,16);
 assert.equal(doc.querySelectorAll('.nv-reading li').length,34);
 assert.equal(doc.querySelectorAll('#ts-versions tbody tr').length,5);
 assert(doc.querySelector('#ts-tasks').textContent.includes('teleoperated'));
 assert(doc.querySelector('#ts-status').textContent.includes('Early Ramp'));
 assert(doc.querySelector('#ts-limits').textContent.includes('editorial source'));
 assert(doc.querySelector('link[rel=canonical]').href==='https://whyhumanoid.com/companies/tesla/');
});
