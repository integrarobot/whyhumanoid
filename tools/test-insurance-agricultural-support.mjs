import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');

test('local farm support stays distinct from a quoted or paid premium',()=>{
  const {records}=JSON.parse(read('tools/insurance-records.json'));
  const all=records.filter(r=>r.id==='kr-nh-agri');
  assert.equal(all.length,1);
  const x=all[0];
  assert.equal(x.category,'Drone');
  assert.deepEqual(x.alsoCategories,['Agriculture']);
  assert.equal(x.pricing,'Unknown');
  assert.equal(x.cost,null);
  assert.equal(x.limit,null);
  assert.equal(x.excess,null);
  assert.equal(new URL(x.source).hostname,'www.gyeongju.go.kr');
  assert.match(x.gap,/70% premium support/);
  const csv=read('insurance/coverage.csv').split('\n').filter(r=>r.startsWith('"kr-nh-agri"'));
  assert.equal(csv.length,1);
  assert(csv[0].includes(x.source));
  const html=read('insurance/index.html');
  for(const s of ['href="#kr-nh-agri"','agri.paju.go.kr','65% while funding lasts','₩300,000 or ₩350,000'])assert(html.includes(s),s);
});
