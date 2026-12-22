import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateTechnicalRadar } from './technical-radar-view.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const data = JSON.parse(read('data/robots/technical-radar.json'));
const opts = {knownPaths: Object.values(JSON.parse(read('data/pages.json')).robots), today: new Date().toISOString().slice(0,10)};
test('reviewed profiles resolve to real models, scoped references and anchors', () => {
  const {profiles} = validateTechnicalRadar(data, opts);
  assert.ok(profiles.length);
  const index = read('humanoids/index.html');
  for (const p of profiles) {
    const html = read(p.path.slice(1)+'index.html');
    for (const id of ['technical-radar','hardware','deployment-records']) assert.equal(html.split('id="'+id+'"').length,2);
    assert.ok(index.includes(p.path + '#technical-radar'));
    const anchors = [...index.matchAll(/href="([^"]+)#(radar-[\w-]+)"/g)].filter(m => m[1] === p.path);
    assert.equal(anchors.length,p.checks.length);
    for(const [, , id] of anchors) assert.equal(html.split('id="'+id+'"').length,2);
    assert.equal(html.split('class="tr-check"').length-1,p.checks.length);
  }
});
test('rejects invalid or ambiguous evidence', () => {
  for (const [k,v] of [['checked','2026-02-29'],['checked','2999-01-01'],['url','http://example.org'],['url','https://docs.google.com/'],['fact','<html>'],['kind','installed'],['kind',['operator']],['locator',''],['private','secret']]) {
    const d = structuredClone(data);
    d.profiles[0].checks[0][k] = v;
    assert.throws(()=>validateTechnicalRadar(d,opts));
  }
  for(const mutate of [d=>d.profiles.push(d.profiles[0]),d=>d.profiles[0].checks.push(d.profiles[0].checks[0]),d=>d.profiles[0].path='/humanoids/missing/']) {
    const d=structuredClone(data); mutate(d); assert.throws(()=>validateTechnicalRadar(d,opts));
  }
});
