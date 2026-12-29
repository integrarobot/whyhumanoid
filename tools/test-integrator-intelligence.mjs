import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { intelligenceProfile, validateIntelligence, signals, searchTerms } from './integrator-intelligence.mjs';
const input = JSON.parse(readFileSync(new URL('./integrator-intelligence.json', import.meta.url)));
const atlas = JSON.parse(readFileSync(new URL('../data/integrators/atlas.json', import.meta.url)));
const ids = new Set(atlas.providers.map(x=>x.id));
const all = Object.values(input.providers);
test('People have distinct public profiles and customer experiences have source context',()=>{
  validateIntelligence(input, ids);
  const links = all.flatMap(x=>x.people.map(p=>p.linkedin).filter(Boolean));
  assert.equal(links.length,new Set(links).size);
  assert.match(searchTerms('int_bravo'),/Vilarasau/i);
  assert.match(signals('int_asylon_robotics'),/operator testimonial/);
  const shared = ['int_bleu','int_innov8'].map(id=>input.providers[id].accounts.find(x=>x.author==='Novares'));
  assert.equal(new Set(shared.map(x=>x.context)).size,1);
});
test('Unknown evidence and hosted accounts do not generate ratings',()=>{
  assert.match(intelligenceProfile('int_unknown'),/not been documented/);
  assert.match(intelligenceProfile('int_robotlab'),/Provider-selected testimonial/);
  for (const id of ids) assert.doesNotMatch(intelligenceProfile(id),/★|aggregateRating|mailto:|ReviewRating/i);
});
test('Reject private contact fields, invented ratings, unsafe URLs and duplicate accounts',()=>{
  for (const change of [
    d=>d.int_bravo.people.find(p=>p.category==='team').linkedin='https://www.linkedin.com/in/example',
    d=>d.int_bravo.people[0].email='private',
    d=>d.int_bravo.people[0].name='person@example.org',
    d=>d.int_bravo.people[0].linkedin='https://invalid.example/in/a',
    d=>d.int_bravo.briefs[0].source='javascript:alert(1)',
    d=>d.int_robotlab.accounts[0].stars=5,
    d=>d.int_robotlab.accounts.push(d.int_robotlab.accounts[0]),
    d=>d.int_robotlab.accounts[0].kind='verified',
    d=>d.int_robotlab.accounts[0].date='3000-01-01',
    d=>d.int_unknown={people:[],briefs:[],accounts:[]}
  ]) {
    const copy=structuredClone(input);
    change(copy.providers);
    assert.throws(()=>validateIntelligence(copy,ids));
  }
});
