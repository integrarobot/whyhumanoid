import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { casePaths, runs, trialCsv, pdfPath, sources } from './deployment-report/novares.mjs';
import { paths, order } from './deployment-report/offer.mjs';
import * as xuhui from './deployment-report/xuhui.mjs';
import { createHash } from 'node:crypto';
import { series, seriesBlock, publicationOrder, infographicFile, checkInfographics } from './deployment-report/series.mjs';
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
    const target = lang === 'es' ? 'https://estudios.integrarobot.com/despliegue-de-robots/#solicitar' : order;
    assert.ok(page.includes('href="'+target+'"'));
    assert.equal((page.match(/id="deployment-enquiry"/g)||[]).length,lang==='en'?1:0);
    assert.ok(page.includes('id="enquiry"'));
    assert.match(page,lang==='es'?/mismo correo/:/same confirmed email/);
    if(REPORTS_LIVE_OPEN) assert.equal(order,'#enquiry');
    assert.doesNotMatch(page,/component-manufacturing-study|diversificacion-industrial|industrial-cases/);
    assert.ok(page.includes(lang==='es'?'1.000 € + IVA':'EUR 1,000 plus VAT'));
    assert.ok(page.includes('7 '+(lang==='es'?'días':'days')));
    assert.ok(page.includes(lang==='es'?'transferencia bancaria':'bank transfer'));
    assert.match(page,lang==='es'?/consulta inicial no tiene coste/:/initial enquiry carries no charge/);
    if(lang==='es') assert.doesNotMatch(page,/Península|Baleares/);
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

test('Novares keeps each trial distinct and publishes exact intervals only for disclosed counts',()=>{
  assert.deepEqual(runs.map(r=>[r.visit,r.min,r.packed ?? null,r.parts ?? null,+r.rate.toFixed(1)]),[
    [1,36,90,97,92.8],[1,65,206,207,99.5],[2,87,null,null,97.7],[2,36,null,null,98.9],[2,97,252,253,99.6]
  ]);
  assert.equal(read('assets/novares-sesena/novares-g1-d.csv'),trialCsv());
  assert.deepEqual([95,99].map(t=>runs.filter(r=>r.rate>=t).length),[4,2]);
  assert.deepEqual([95,99].map(t=>runs.filter(r=>r.ci?.[0]>=t).length),[2,0]);
  for(const {parts:n,packed:k,ci} of runs){
    if(n===undefined){assert.equal(ci,undefined); continue;}
    // P(at most j failures) evaluated at the endpoints of the exact 95% interval.
    function cdf(j,pct){
      const p=pct/100;
      let mass=p**n, total=mass;
      for(let f=1;f<=j;f++){mass*=(n-f+1)/f*(1-p)/p;total+=mass;}
      return total;
    }
    assert.ok(Math.abs(cdf(n-k,ci[0])-.025)<1e-7);
    assert.ok(Math.abs(cdf(n-k-1,ci[1])-.975)<1e-7);
  }
});
for(const [lang,path] of Object.entries(casePaths)){
  test('Novares study '+lang+' is linked from the offer with complete public evidence and downloads',()=>{
    const page=read(path.slice(1)+'index.html'), offer=read(paths[lang].slice(1)+'index.html');
    const other=lang==='es'?'en':'es', pdf=pdfPath(lang);
    assert.ok(offer.includes('href="'+path+'"'));
    assert.ok(page.includes('<html lang="'+lang+'">'));
    assert.ok(page.includes('rel="canonical" href="https://whyhumanoid.com'+path+'"'));
    assert.ok(page.includes('hreflang="'+other+'" href="https://whyhumanoid.com'+casePaths[other]+'"'));
    assert.ok(page.includes('href="'+casePaths[other]+'"'));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    assert.equal((page.match(/class="nv-chapter"/g)||[]).length,6);
    for(const html of [offer,page]) assert.ok(html.includes('href="'+pdf+'?v='));
    assert.ok(readFileSync(new URL(pdf.slice(1),root)).subarray(0,5).toString()==='%PDF-');
    const headline=page.match(/<h1>([^<]+)<\/h1>/)?.[1];
    assert.match(headline,lang==='es'?/fiabilidad.*embalar piezas/:/reliability.*packing tasks/);
    assert.ok(page.includes('<title>'+headline+' · whyhumanoid</title>'));
    assert.ok(page.includes('property="og:title" content="'+headline+' · whyhumanoid"'));
    const record=series.find(s=>s.key==='novares');
    assert.ok(seriesBlock(lang,()=>1,[record]).body.includes('<h2 id="novares-title">'+headline+'</h2>'));
    assert.ok(offer.includes('href="'+path+'">'+headline+'</a> · Novares · Seseña'));
    assert.ok(page.includes('href="/assets/novares-sesena/novares-g1-d.csv"'));
    for(const url of Object.values(sources)) assert.ok(page.includes('href="'+url+'"'),url);
    assert.ok(page.includes(lang==='en'?'97.34 to 99.99':'97,34 a 99,99'));
  });
}

test('Xuhui keeps assessment, activity totals and unreported measures distinct',()=>{
  const csv=read(xuhui.csvFile);
  assert.equal(csv,xuhui.trialCsv());
  const rows=csv.trim().split('\n').slice(1).map(s=>s.slice(1,-1).split('","'));
  const scope=s=>rows.filter(r=>r[3]===s);
  assert.ok(rows.every(r=>r.length===12 && r[7] && r[8] && r[11].startsWith('https://')));
  assert.equal(scope('role').length,6);
  assert.equal(scope('role').filter(r=>r[6]==='pass').length,4);
  const counts=scope('fleet').map(r=>Number(r[6]));
  assert.deepEqual(counts,[683,369,277,147,128,126,1730]);
  assert.equal(counts.pop(),1730);
  assert.equal(counts.reduce((a,b)=>a+b,0),1730);
  assert.deepEqual(scope('derived')[0].slice(6,10),['39.5','percent of activities','porcentaje de actividades','1730']);
  assert.deepEqual(scope('undisclosed').map(r=>r[6]),['','','']);
});
for(const [lang,path] of Object.entries(xuhui.casePaths)){
  test('Xuhui '+lang+' is accessible in the dated series with all links and its own documents',()=>{
    const page=read(path.slice(1)+'index.html'), offer=read(paths[lang].slice(1)+'index.html');
    const other=lang==='es'?'en':'es', pdf=xuhui.pdfPath(lang);
    const pair=publicationOrder(series.filter(e=>['novares','xuhui'].includes(e.key)).reverse());
    const featured=seriesBlock(lang,()=>1,pair);
    assert.deepEqual(pair.map(e=>e.key),['xuhui','novares']);
    assert.equal(featured.jump[0],'#xuhui');
    assert.match(featured.body,/id="case-archive".*id="novares"/s);
    assert.ok(featured.body.includes('href="'+casePaths[lang]+'"'));
    const headline=page.match(/<h1>([^<]+)<\/h1>/)?.[1];
    assert.match(headline,lang==='es'?/autonomía.*tiendas/:/autonomy.*retail/);
    assert.ok(page.includes('<title>'+headline+' · whyhumanoid</title>'));
    assert.ok(page.includes('property="og:title" content="'+headline+' · whyhumanoid"'));
    assert.ok(featured.body.includes('<h2 id="xuhui-title">'+headline+'</h2>'));
    assert.equal((page.match(/class="nv-chapter"/g)||[]).length,7);
    assert.ok(page.includes('<html lang="'+lang+'">'));
    assert.ok(page.includes('rel="canonical" href="https://whyhumanoid.com'+path+'"'));
    assert.ok(page.includes('hreflang="'+other+'" href="https://whyhumanoid.com'+xuhui.casePaths[other]+'"'));
    assert.ok(page.includes('href="'+xuhui.casePaths[other]+'"'));
    assert.ok(offer.includes('href="'+path+'"'));
    for(const html of [offer,page]) assert.ok(html.includes('href="'+pdf+'?v='));
    assert.equal(readFileSync(new URL(pdf.slice(1),root)).subarray(0,5).toString(),'%PDF-');
    assert.ok(page.includes('href="/'+xuhui.csvFile+'"'));
    assert.ok(page.includes('href="https://whyhumanoid.com'+xuhui.record+'"'));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    for(const [,,url] of xuhui.sources) assert.ok(page.includes('href="'+url+'"'),url);
    assert.ok(page.includes(lang==='en'?'39.5%':'39,5 %'));
  });
}

test('every study offers both distinct language infographics in either edition',()=>{
  const readImage=file=>readFileSync(new URL(file,root));
  checkInfographics(series,readImage);
  const fixture=readImage(infographicFile(series[0],'es'));
  assert.throws(()=>checkInfographics(series,()=>fixture),/Identical/);
  assert.throws(()=>checkInfographics(series,()=>fixture.subarray(0,32)),/Invalid PNG/);
  const hashes=new Set();
  for(const entry of series){
    for(const l of ['es','en']){
      const file=infographicFile(entry,l);
      const digest=createHash('sha256').update(readImage(file)).digest('hex');
      assert.ok(!hashes.has(digest),file);
      hashes.add(digest);
      for(const path of Object.values(entry.paths)){
        const html=read(path.slice(1)+'index.html');
        const href='href="/'+file+'?v='+digest.slice(0,10)+'"';
        assert.equal(html.split(href).length,2,path+' '+l);
        assert.ok(html.includes(href+' download="whyhumanoid-'+entry.key+'-'+l+'.png" type="image/png" hreflang="'+l+'"'));
      }
    }
  }
});

test('CHLA preserves cumulative lower bounds and keeps unknown operating measures blank',()=>{
  const entry=series.find(s=>s.key==='moxi');
  const csv=read(entry.file);
  assert.equal(csv,entry.csv());
  assert.equal(csv.split('\n').filter(r=>r.includes('"deliveries","gt"')).length,3);
  assert.ok(csv.includes('"deliveries","gt","40000"'));
  assert.ok(csv.includes('"transport_time","gt","16000"'));
  for(const key of ['on_time','net_staff_time','generation_split','human_assistance','cost'])
    assert.ok(csv.includes('"'+key+'","unknown",""'));
  for(const lang of ['en','es']){
    const path=entry.paths[lang],page=read(path.slice(1)+'index.html');
    assert.ok(page.includes('<h1>'+entry.title[lang]+'</h1>'));
    assert.equal(page.split('<section class="nv-chapter"').length,8);
    assert.equal(page.split('href="#hospital-integration"').length,2);
    const supplement=page.split('<aside class="nv-chapter" id="hospital-integration"');
    assert.equal(supplement.length,2);
    const comparison=supplement[1].split('</aside>')[0];
    for(const host of ['thedacare.org','www.chla.org','news.nm.org'])
      assert.ok(comparison.includes('href="https://'+host+'/'));
    for(const text of (lang==='en'?['400,000 steps','previous routine','December 2022']:['400.000 pasos','procedimiento anterior','diciembre de 2022']))
      assert.ok(comparison.includes(text));
    assert.ok(comparison.includes(lang==='en'?'20-minute average':'20 minutos de media'));
    assert.ok(comparison.includes(lang==='en'?'20 to 30 minutes':'20 y 30 minutos'));
    assert.ok(page.includes('href="'+entry.paths[lang==='es'?'en':'es']+'"'));
    assert.ok(page.includes('href="/'+entry.file+'"'));
    assert.ok(page.includes('href="'+entry.pdf(lang)+'?v='));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    const dated=series.filter(s=>s.date<=entry.date);
    const featured=seriesBlock(lang,()=>1,dated);
    assert.equal(featured.jump[0],'#moxi');
    for(const s of dated)assert.ok(featured.body.includes('href="'+s.paths[lang]+'"'));
  }
});

test('Audi FAW keeps the vision time bound separate from inspection results and teaching examples',()=>{
  const entry=series.find(s=>s.key==='audi');
  const csv=read(entry.file);
  assert.equal(csv,entry.csv());
  assert.ok(csv.includes('"recognition_time","lt","70","ms","vision only"'));
  assert.ok(csv.includes('"recognition_time_seconds","lt","0.07","s","vision only"'));
  assert.equal(csv.split('"example"').length-1,2);
  for(const key of ['complete_cycle','vehicles_tested','missed_leaks','false_alarms','assistance','worker_exposure','cost','routine_use'])
    assert.ok(csv.includes('"'+key+'","unknown",""'));
  for(const lang of ['en','es']){
    const path=entry.paths[lang],page=read(path.slice(1)+'index.html');
    assert.ok(page.includes('<h1>'+entry.title[lang]+'</h1>'));
    assert.equal(page.split('class="nv-chapter"').length,8);
    assert.ok(page.includes('href="'+entry.paths[lang==='es'?'en':'es']+'"'));
    assert.ok(page.includes('href="/'+entry.file+'"'));
    assert.ok(page.includes('href="'+entry.pdf(lang)+'?v='));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    const dated=series.filter(s=>s.date<=entry.date);
    const featured=seriesBlock(lang,()=>1,dated);
    assert.equal(featured.jump[0],'#audi');
    for(const s of dated)assert.ok(featured.body.includes('href="'+s.paths[lang]+'"'));
  }
});

test('GXO keeps site volume separate from group hours and active-task accuracy',()=>{
  const entry=series.find(s=>s.key==='digit');
  const csv=read(entry.file);
  assert.equal(csv,entry.csv());
  assert.equal(csv.split('"totes_moved","gt","100000","totes","Flowery Branch"').length-1,2);
  assert.ok(csv.includes('"operational_accuracy","approx","98","%","GXO while on task"'));
  assert.ok(csv.includes('"operating_hours","gt","65000","hours","commercial operations and customer programs"'));
  assert.ok(csv.includes('"expansion_sites","planned","2"'));
  for(const key of ['distinct_acceptances','scheduled_station_time','output','recovery','assistance','cost'])
    assert.ok(csv.includes('"'+key+'","unknown",""'));
  for(const lang of ['en','es']){
    const path=entry.paths[lang],page=read(path.slice(1)+'index.html');
    assert.ok(page.includes('<h1>'+entry.title[lang]+'</h1>'));
    assert.equal(page.split('class="nv-chapter"').length,8);
    assert.ok(page.includes('href="'+entry.paths[lang==='es'?'en':'es']+'"'));
    assert.ok(page.includes('href="/'+entry.file+'"'));
    assert.ok(page.includes('href="'+entry.pdf(lang)+'?v='));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    const dated=series.filter(s=>s.date<=entry.date);
    const featured=seriesBlock(lang,()=>1,dated);
    assert.equal(featured.jump[0],'#digit');
    for(const s of dated)assert.ok(featured.body.includes('href="'+s.paths[lang]+'"'));
  }
});

test('Helix home evaluation preserves both sets of counts and the baseline discrepancy',()=>{
  const entry=series.find(s=>s.key==='helix');
  const csv=read(entry.file);
  assert.equal(csv,entry.csv());
  for(const [arm,passes] of [['Index',94+87+56],['control',16+12+7]]){
    assert.ok(csv.includes('"pooled","'+arm+'","complete","'+passes+'","trials","420"'));
    assert.ok(csv.includes('"pooled","'+arm+'","not_passed","'+(420-passes)+'","trials","420"'));
  }
  assert.ok(csv.includes('"control","reported_prose","9"'));
  assert.ok(csv.includes('"control","reported_chart","8"'));
  assert.ok(csv.includes('"difference","48.0952"'));
  for(const key of ['human_assistance','net_time_saved','safety_stops','cost'])
    assert.ok(csv.includes('"'+key+'",""'));
  for(const lang of ['en','es']){
    const path=entry.paths[lang],page=read(path.slice(1)+'index.html');
    assert.ok(page.includes('<h1>'+entry.title[lang]+'</h1>'));
    assert.equal(page.split('class="nv-chapter"').length,8);
    assert.ok(page.includes('href="'+entry.paths[lang==='es'?'en':'es']+'"'));
    assert.ok(page.includes('href="/'+entry.file+'"'));
    assert.ok(page.includes('href="'+entry.pdf(lang)+'?v='));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    const dated=series.filter(s=>s.date<=entry.date);
    const featured=seriesBlock(lang,()=>1,dated);
    assert.equal(featured.jump[0],'#helix');
    for(const s of dated)assert.ok(featured.body.includes('href="'+s.paths[lang]+'"'));
  }
});

test('Pepper trial keeps proposed functions and office outcomes separate from hospital evidence',()=>{
  const entry=series.find(s=>s.key==='pepper');
  const csv=read(entry.file);
  assert.equal(csv,entry.csv());
  assert.ok(csv.includes('"office_only","calculated","completion_rate","93.48"'));
  for(const key of ['temperature_measurement','mask_check','wayfinding'])
    assert.ok(csv.includes('"hospital","proposed","'+key+'",""'));
  for(const key of ['arrivals','staff_work','help_wait_p90','comprehension','incidents','cost'])
    assert.ok(csv.includes('"hospital","unknown","'+key+'",""'));
  for(const lang of ['en','es']){
    const path=entry.paths[lang],page=read(path.slice(1)+'index.html');
    const plot=page.split('<figure class="nv-tries">')[1].split('</figure>')[0];
    assert.equal(plot.split('<circle cx=').length-1,46);
    assert.equal(plot.split('fill="#f0a23b"').length-1,43);
    assert.equal(plot.split('fill="none"').length-1,3);
    assert.ok(page.includes('href="/'+entry.file+'"'));
    assert.ok(page.includes('href="'+entry.pdf(lang)+'?v='));
    assert.ok(page.includes('<h1>'+entry.title[lang]+'</h1>'));
    assert.equal(page.split('class="nv-chapter"').length,8);
    assert.ok(page.includes('href="'+entry.paths[lang==='es'?'en':'es']+'"'));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    const dated=series.filter(s=>s.date<=entry.date);
    const featured=seriesBlock(lang,()=>1,dated);
    assert.equal(featured.jump[0],'#pepper');
    for(const s of dated)assert.ok(featured.body.includes('href="'+s.paths[lang]+'"'));
  }
});

test('BMW separates the Figure 02 loading budget, shift targets and measured pilot totals',()=>{
  const entry=series.find(s=>s.key==='bmw');
  const csv=read(entry.file);
  assert.equal(csv,entry.csv());
  assert.ok(csv.includes('"operator","parts_moved",">","90000"'));
  assert.ok(csv.includes('"target","correct_cycles",">","99"'));
  assert.ok(csv.includes('"target","human_pauses_or_resets","=","0"'));
  assert.ok(csv.includes('"requirement","cycle_time","=","84"'));
  assert.ok(csv.includes('"requirement","loading_time","=","37"'));
  assert.ok(csv.includes('"derived","other_time_budget","=","'+(84-37)+'"'));
  for(const key of ['actual_interventions','actual_cycle_p90','shifts_meeting_all_targets','cost'])
    assert.ok(csv.includes('"unknown","'+key+'","",""'));
  for(const lang of ['en','es']){
    const path=entry.paths[lang],page=read(path.slice(1)+'index.html');
    assert.ok(page.includes('href="/'+entry.file+'"'));
    assert.ok(page.includes('href="'+entry.pdf(lang)+'?v='));
    assert.ok(page.includes('<h1>'+entry.title[lang]+'</h1>'));
    assert.equal(page.split('class="nv-chapter"').length,8);
    assert.ok(page.includes('href="'+entry.paths[lang==='es'?'en':'es']+'"'));
    assert.ok(read('sitemap.xml').includes('<loc>https://whyhumanoid.com'+path+'</loc>'));
    const dated=series.filter(s=>s.date<=entry.date);
    const featured=seriesBlock(lang,()=>1,dated);
    assert.equal(featured.jump[0],'#bmw');
    for(const s of dated)assert.ok(featured.body.includes('href="'+s.paths[lang]+'"'));
  }
});
