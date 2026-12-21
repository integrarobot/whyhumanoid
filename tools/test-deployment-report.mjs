import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { paths, order } from './deployment-report/offer.mjs';
import { REPORTS_LIVE_OPEN } from '../server/src/orders/services.js';

const root = new URL('../',import.meta.url);
const read = path => readFileSync(new URL(path,root),'utf8');
const cases = JSON.parse(read('tools/deployment-report/cases.json'));
test('one bilingual case per operator, with primary sources and matching assets',()=>{
  assert.equal(new Set(cases.map(c=>c.name)).size,10);
  assert.equal(cases.length,10);
  for(const c of cases){
    assert.equal(new URL(c.url).protocol,'https:');
    for(const lang of ['es','en']){
      assert.equal(c[lang].length,6);
      assert.ok(c[lang].every(s=>s.trim().length));
      assert.ok(existsSync(new URL('assets/deployment-cases/'+c.id+'-'+lang+'.pdf',root)));
    }
  }
});
test('the Deployments banner offers one study request and the Spanish link',()=>{
  const page=read('deployments/index.html');
  const banner=page.split('aria-label="Robot deployment report">')[1].split('</aside>')[0];
  assert.match(banner,/Which robot could work at your company/);
  assert.match(banner,/>Request a study</);
  assert.equal(banner.split('<a ').length - 1, 2);
  assert.doesNotMatch(banner,/EUR|VAT|bank transfer|7 days/);
  assert.ok(banner.includes('href="'+paths.en+order+'"'));
  assert.ok(banner.includes('href="'+paths.es+'"'));
  assert.doesNotMatch(page,/US\$1,000|#reports\?service=humanoid-adoption-assessment/);
});
for(const [lang,path] of Object.entries(paths)){
  test('deployment report '+lang+' has matching downloads, language links, sitemap and diagnostic route',()=>{
    const page = read(path.slice(1)+'index.html');
    assert.ok(page.includes('<html lang="'+lang+'">'));
    assert.ok(page.includes('href="'+paths[lang==='es'?'en':'es']+'"'));
    assert.ok(page.includes('href="'+order+'"'));
    if(REPORTS_LIVE_OPEN) assert.equal(order,'#enquiry');
    assert.doesNotMatch(page,/component-manufacturing-study|diversificacion-industrial|industrial-cases/);
    assert.ok(page.includes(lang==='es'?'1.000 € + IVA':'EUR 1,000 plus VAT'));
    assert.ok(page.includes('7 '+(lang==='es'?'días':'days')));
    assert.ok(page.includes(lang==='es'?'transferencia bancaria':'bank transfer'));
    assert.ok(page.includes(lang==='es'?'También puedes contratar':'You can also order'));
    assert.ok(page.includes('href="/contact/"'));
    assert.doesNotMatch(page,/1.000 USD|US\$1,000|24 (?:horas|hours)|#reports\?service=humanoid-adoption-assessment/);
    assert.equal((page.match(/class="dv-sheet"/g)||[]).length,10);
    const files = new Set([...page.matchAll(/(?:href|src)="\/(assets\/deployment-cases\/[^"?]+)/g)].map(m=>m[1]));
    assert.equal(files.size,26);
    for(const f of files) {
      assert.ok(f.endsWith('-'+lang+'.pdf')||f.endsWith('-'+lang+'.webp'));
      assert.ok(existsSync(new URL(f,root)),f);
    }
    for(const section of ['reports','deployments']) assert.ok(read(section+'/index.html').includes('href="'+path+'"'));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
  });
}
