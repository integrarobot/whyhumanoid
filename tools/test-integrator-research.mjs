import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pendingResearch, renderResearch } from './integrator-research.mjs';

const empty = { providers:[],projects:[] };
test('research remains separate and promoted records disappear by stable ID',()=>{
  const {projects,providers} = pendingResearch(empty);
  assert.ok(projects.length && providers.length);
  const atlas = {providers:[providers[0]],projects:[{dossier:{evidence_id:projects[0].id}}]};
  const next = pendingResearch(atlas);
  assert.deepEqual(next.projects,projects.slice(1));
  assert.deepEqual(next.providers,providers.slice(1));
  assert.equal(atlas.projects.length,1);
});
test('research validates links, attribution, uniqueness and stages',()=>{
  const [p] = pendingResearch(empty).projects;
  for (const change of [{stage:'verified'},{result:undefined}, {sources:[]},{team:[]},{sources:['javascript:alert(1)']},{link:'/private/'}]) {
    assert.throws(()=>pendingResearch(empty,{projects:[{...p,...change}],providers:[]}));
  }
  assert.throws(()=>pendingResearch(empty,{projects:[p,p],providers:[]}));
});
test('static research includes sources, cautions and no review aggregates',()=>{
  const html = renderResearch(empty);
  assert.match(html,/Sources ·/);
  assert.match(html,/outside the directory totals/);
  assert.match(html,/Existing deployment record/);
  assert.doesNotMatch(html,/before publication|recheck the|AggregateRating|reviewRating|@|\b(?:dep|rec)_/i);
});
