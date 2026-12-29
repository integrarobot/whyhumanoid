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
    const [path,id]=url.split('#');
    const page=path?read(path.slice(1)+'index.html'):profile;
    if(id)assert.ok(page.includes('id="'+id+'"'),url);
  }
  const components=read('components/index.html');
  for(const family of ['structural_part','actuator'])assert.ok(components.includes('?fam='+family+'#catalogue'));
});
