import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const profile=read('other-robots/so-arm101/index.html');
const lesson=read('tools/so101-build.html').trim();
test('SO-101 has one lesson and two working entries',()=>{
  assert.equal(profile.split(lesson).length,2);
  assert.match(profile,/href="#build"/);
  assert.ok(read('other-robots/education/index.html').includes('href="/other-robots/so-arm101/#build"'));
  for(const name of ['so101.css','so101.js']){
    const hash=createHash('sha256').update(read('assets/'+name)).digest('hex').slice(0,10);
    assert.ok(profile.includes('/assets/'+name+'?v='+hash));
  }
  assert.equal(lesson.match(/data-part="/g).length,5);
  assert.doesNotMatch(lesson,/\.(glb|gltf|stl|step|obj)\b/i);
});
test('SO-101 links resolve in generated output',()=>{
  for(const [,url] of lesson.matchAll(/<a href="([/#][^"]*)"/g)){
    const [full,id]=url.split('#'),path=full.split('?')[0];
    const page=path?read(path.slice(1)+'index.html'):profile;
    if(id)assert.ok(page.includes('id="'+id+'"'),url);
  }
  const components=read('components/index.html');
  for(const family of ['structural_part','actuator'])assert.ok(components.includes('?fam='+family+'#catalogue'));
});
test('SO-101 families and steps read without JavaScript and follow the cited order',()=>{
  const families=[...lesson.matchAll(/<article class="so-family" id="so-family-(\d)"[\s\S]*?<\/article>/g)];
  assert.equal(families.length,5);
  for(const [block] of families){
    for(const k of ['qty','role','depends','process','capability','inspection'])assert.match(block,new RegExp('data-k="'+k+'"'),k);
    assert.match(block,/href="https:\/\/(github\.com\/TheRobotStudio\/SO-ARM100\/tree\/141aea7bcac2744d92998e30268c413202a56f96|huggingface\.co\/docs\/lerobot\/so101)"/);
  }
  assert.match(lesson,/C001 · 1\/345/);
  assert.match(lesson,/1\/191/);
  const order=[...lesson.match(/<ol id="so-flow">([\s\S]*?)<\/ol>/)[1].matchAll(/\d\. ([A-Z][a-z]+ [a-z]+)/g)].map(m=>m[1]);
  assert.deepEqual(order,['Prepare base','Fit horns','Seat servo','Fit holder']);
  assert.match(lesson,/2\. Fit horns: [^<]+upper horn with one M3×6 mm screw\. The lower horn takes none/);
  assert.match(lesson,/3\. Seat servo: [^<]+two from above and two from below/);
  assert.match(lesson,/4\. Fit holder: [^<]+one per side/);
  assert.match(lesson,/so101#joint-1/);
  assert.match(lesson,/excludes vendor servo and PCB geometry/);
  assert.match(lesson,/No supplier, part or process on this page has been validated/);
  assert.doesNotMatch(lesson,/<script|\son[a-z]+=/i,'no inline script or handler (CSP)');
});
