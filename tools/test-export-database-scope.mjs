import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fixtureWorkbook} from '../server/test/helpers.js';
import {DATASETS_BY_ID} from '../server/src/datasets.js';
import {build} from './export-database.mjs';

const snapshot='2026-12-18T00:00:00.000Z';
function fixture(t,change=()=>{}){
 const values=fixtureWorkbook({rowsPerTab:2});change(values);
 const dir=mkdtempSync(join(tmpdir(),'wh-preview-scope-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'synthetic.json');writeFileSync(file,JSON.stringify(values));return file;
}
const directories=['software','other-robots'];
const components=['hardware','component-software'];

test('independent directory previews equal the full import on a valid synthetic workbook',async t=>{
 const from=fixture(t),full=await build(from,snapshot),selected=await build(from,snapshot,[],directories);
 assert.deepEqual(Object.keys(selected.tabs),directories);
 for(const id of directories){
  assert.deepEqual(selected.tabs[id],full.tabs[id]);
  assert.deepEqual(selected.index.tabs.find(x=>x.id===id),full.index.tabs.find(x=>x.id===id));
 }
});

test('unrelated pending history does not block directory previews; a full export still rejects it',async t=>{
 const from=fixture(t,v=>{v['Deployment Updates']=[['invalid synthetic history header']];});
 const selected=await build(from,snapshot,[],directories);
 assert.deepEqual(Object.keys(selected.tabs),directories);
 assert(!('deployments' in selected.tabs));assert(!('deployment-updates' in selected.tabs));
 await assert.rejects(build(from,snapshot),/Deployment Updates/i);
});

test('the selected Software enrichment block is still validated',async t=>{
 const from=fixture(t,v=>{v.Software[0][7]='invalid synthetic enrichment header';});
 await assert.rejects(build(from,snapshot,[],['software']),/Software|enrichment|header/i);
});

test('the Components pair keeps the full import values and excludes unrelated tabs',async t=>{
 const from=fixture(t),full=await build(from,snapshot),selected=await build(from,snapshot,[],components);
 assert.deepEqual(Object.keys(selected.tabs),components);
 for(const id of components)assert.deepEqual(selected.tabs[id],full.tabs[id]);
 const brokenHistory=fixture(t,v=>{v['Deployment Updates']=[['invalid synthetic history header']];});
 const independent=await build(brokenHistory,snapshot,[],components);
 assert.deepEqual(independent.tabs.hardware,selected.tabs.hardware);
});

test('a duplicate selected product is still rejected',async t=>{
 const from=fixture(t,v=>{const c=DATASETS_BY_ID.get('hardware').headers.indexOf('Component ID');assert(c>=0);v.Components[2][c]=v.Components[1][c];});
 await assert.rejects(build(from,snapshot,[],components),/duplicate|used twice|repeated/i);
});

test('a paid, mixed, duplicate or incomplete Components scope cannot enter the independent path',async t=>{
 const from=fixture(t);
 for(const scope of [['deployments'],['software','deployments'],['software','software'],['hardware']])await assert.rejects(build(from,snapshot,[],scope),/Unsupported independent preview scope/);
});
