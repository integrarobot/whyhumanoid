#!/usr/bin/env node
// Run relative to the repository. No messages are sent. External player requests are intercepted.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { readPolicy } from './check-csp.mjs';
import { assemble, NEO, DATA, FEED, ROBOT } from './neo/model.mjs';

const origin = 'https://whyhumanoid.com', policy = readPolicy(), d = assemble(origin);
const publicSite = process.argv.includes('--live'), screenshots = process.env.NEO_SCREENSHOTS;
const prefix = publicSite ? 'live' : 'local', summary = [];
const types = { '.js':'application/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.webp':'image/webp','.xml':'application/rss+xml','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const browser = await chromium.launch({headless:true});
const save = async (page, file) => {
  if (!screenshots) return;
  await mkdir(screenshots,{recursive:true});
  await page.screenshot({path:resolve(screenshots, prefix+'-'+file+'.png'),animations:'disabled'});
};
try {
  const page = await browser.newPage({ viewport:{width:1440,height:940}, reducedMotion:'reduce' });
  page.setDefaultTimeout(7500);
  const errors = [], providers = [], submissions = [], badAssets = [];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',res=>{if(res.status()>=400 && res.url().startsWith(origin)) badAssets.push([res.status(),res.url()]);});
  await page.addInitScript(()=>window.addEventListener('securitypolicyviolation',ev=>{
    if (ev.disposition === 'enforce') (window.blockedContent??=[]).push([ev.effectiveDirective,ev.blockedURI]);
  }));
  await page.route('**/*',async route=>{
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (path === '/v1/contact' && req.method() === 'OPTIONS') return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'POST','access-control-allow-headers':'content-type'}});
    if (path === '/v1/contact' && req.method() === 'POST') {
      submissions.push(req.postDataJSON());
      return route.fulfill({status:200,json:{ok:true},headers:{'access-control-allow-origin':origin}});
    }
    if (!['GET','HEAD'].includes(req.method())) return route.abort();
    if (/youtube|ytimg|instagram|twitter|(^|\.)x\.com$|googlevideo/.test(url.hostname)) {
      providers.push({url:req.url(),referer:req.headers().referer});
      return route.fulfill({status:200,contentType:'text/html',body:'<p>Test player</p>'});
    }
    if (['fonts.gstatic.com','fonts.googleapis.com'].includes(url.hostname)) return route.continue();
    if (url.origin !== origin || path.startsWith('/cdn-cgi/')) return route.fulfill({status:200,contentType:'application/javascript',body:''});
    if (publicSite) return route.continue();
    const file = (path.endsWith('/') ? path + 'index.html' : path).slice(1);
    if (!/^(?:neo|assets|data)\//.test(file) || !/^[a-zA-Z0-9._/-]+$/.test(file) || file.includes('..')) return route.fulfill({status:204});
    try {
      const body=await readFile(new URL('../'+file,import.meta.url));
      return route.fulfill({body,status:200,contentType:(types[extname(file)]||'application/octet-stream')+(file.endsWith('.html')?';charset=utf-8':''),
        headers:{...policy.response_headers,[policy.header]:policy.neo.policy}});
    } catch {return route.fulfill({status:404});}
  });
  const result = await page.goto(origin+NEO,{waitUntil:'domcontentloaded'});
  assert.equal(result.status(),200);
  assert.equal(await result.headerValue('content-security-policy'),policy.neo.policy);
  await page.locator('#neo-months').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const count = async (selector,n)=>assert.equal(await page.locator(selector).count(),n,selector);
  const click = selector=>page.locator(selector).first().click();
  await count('[data-photo]',d.media.images.length);
  await count('.neo-receipt',d.evidence.recipient_report_count);
  for (const r of d.evidence.recipient_reports) {
    for(const k of r.sources) await count('#'+r.id+' a[href="'+d.sources[k].url+'"]',1);
  }
  await count('li[data-platform]',d.media.placements);
  await count('iframe',0);
  assert.equal(new URL(await page.locator('link[rel=canonical]').getAttribute('href')).pathname,NEO);
  await count('a[href="'+DATA+'"]',1);await count('a[href="'+FEED+'"]',1);
  await count('a[href="'+ROBOT+'"]',2);
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.neo a[href^="#"]')].map(a=>a.hash).filter(h=>!document.getElementById(h.slice(1)))),[]);
  for (const width of [1440,1280,1024,980,820,768,741,740,660,520,431,430,412,390,375,360,320]) {
    const height=width>=740?940:850;
    await page.setViewportSize({width,height});
    await page.evaluate(()=>window.scrollTo(0,0));
    const metrics=await page.evaluate(()=>{
      const pos=sel=>document.querySelector(sel).getBoundingClientRect();
      const collision=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
      const image=pos('.neo-portrait img'),credit=pos('.neo-portrait .neo-credit');
      const clipped=[...document.querySelectorAll('.neo article, .neo button, .neo select, .neo h1, .neo h2, .neo summary, .neo-chapters a')].filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+3).map(el=>el.outerHTML.slice(0,80));
      return {overflow:document.documentElement.scrollWidth-innerWidth,clipped,
        overlap:[...document.querySelectorAll('.neo-intro > *')].some(el=>{
          const rect=el.getBoundingClientRect();
          return collision(rect,credit)||collision(rect,image);
        }),
        top:pos('.neo-chapters').top};
    });
    summary.push([width,metrics]);
    if ([1440,741,740,520,430,390,320].includes(width)) await save(page,'top-'+width);
    assert.ok(metrics.overflow<2,JSON.stringify(summary.at(-1)));
    assert.ok(!metrics.overlap,JSON.stringify(summary.at(-1)));
    assert.ok(!metrics.clipped.length,JSON.stringify(summary.at(-1)));
  }
  for(const width of [1440,390]) {
    await page.setViewportSize({width,height:width===1440?940:850});
    for(const id of ['homes','gallery','films','dar-sleeper','lab','december-demo','buyer','reports']){
      await page.locator('#'+id).evaluate(el=>el.scrollIntoView());
      await save(page,id+'-'+width);
    }
    for (const [id,phrase] of [['neo-cooking','restricts cooking'],['neo-data-sharing','opt-out'],['neo-safe-use','moisture']]) {
      const part=page.locator('#'+id);
      await part.locator('summary').click();
      assert.ok(await part.locator('p:visible').filter({hasText:phrase}).count(),id);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<2));
      await part.evaluate(el=>el.scrollIntoView());
      await save(page,id+'-'+width);
      await part.locator('summary').click();
    }
    await page.locator('#neo-battery').evaluate(el=>el.scrollIntoView());
    await save(page,'battery-'+width);
    await click('[data-generation="beta"]');await count('[data-photo]:visible',4);
    await click('[data-photo]:visible a');await count('#neo-lightbox[open]',1);
    const before=await page.locator('#neo-big').getAttribute('src');
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await page.locator('#neo-big').getAttribute('src'),before);
    await page.locator('#neo-big').evaluate(img=>img.decode());
    await save(page,'lightbox-'+width);
    await click('[data-prev]');assert.equal(await page.locator('#neo-big').getAttribute('src'),before);
    await page.keyboard.press('Escape');
    await click('[data-generation="all"]');await click('[data-more-photos]');await count('[data-photo]:visible',12);
    await click('[data-generation="all"]');
    for (const p of ['YouTube','Instagram','X']) {
      await click('[data-channel="'+p+'"]');
      await count('[data-platform]:visible:not([data-platform="'+p+'"])',0);
      assert.ok(await page.locator('[data-platform]:visible').count());
    }
    await click('[data-staff-year="2024"]');await count('[data-staff]:visible',3);
    await click('[data-staff-year="all"]');await page.locator('#neo-staff-q').fill('painting');
    await count('[data-staff]:visible',2);await page.locator('#neo-staff-q').fill('');
    await click('[data-more-staff]');await count('[data-staff]:visible',16);
    await click('#neo-reset');await page.locator('#neo-q').fill('zz_no_results');
    await count('[data-platform]:visible',0);await count('#neo-no-films:visible',1);await click('#neo-reset');
    await page.locator('#neo-year').selectOption('2024');await page.locator('#neo-topic').selectOption('Beta');
    await count('[data-platform]:visible',d.media.videos.filter(v=>v.topic==='Beta'&&v.published.startsWith('2024')).length);
    await click('#neo-reset');await click('[data-more-videos]');await count('[data-platform]:visible',21);
    await click('#neo-reset');
    assert.equal(providers.length, width===1440?0:1);
    await click('#watch-guide summary');
    await page.locator('#watch-guide').evaluate(el=>el.scrollIntoView());
    await count('#watch-guide [data-film]:visible',d.media.viewing_guide.length);
    await save(page,'guide-'+width);
    await click('#watch-guide summary');
    assert.equal(providers.length, width===1440?0:1);
    await click('.neo-watch [data-film]');
    await page.locator('#neo-screen iframe').waitFor();
    await page.waitForFunction(()=>document.querySelector('#neo-screen iframe')?.getAttribute('src')?.startsWith('https://www.youtube-nocookie.com/embed/'));
    await page.frameLocator('#neo-screen iframe').locator('p').waitFor();
    assert.equal(providers.at(-1).referer,origin+'/');
    await click('#neo-player [data-close]');await page.locator('#neo-screen iframe').waitFor({state:'detached'});
    await page.locator('#neo-months').focus();await page.keyboard.press('End');
    assert.match(await page.locator('#neo-cost').textContent(),/29,940/);
    await click('#neo-template');await click('#neo-template');
    assert.equal((await page.locator('#contact-form textarea').inputValue()).split('Control mode').length,2);
  }
  await page.locator('[name=name]').fill('Editorial fixture');
  await page.locator('[name=email]').fill('test@example.invalid');
  await click('#contact-submit');
  await page.locator('#contact-status[data-state=success]').waitFor();
  assert.equal(submissions.length,1);assert.match(submissions[0].subject,/NEO/);
  assert.equal(providers.length,2);
  // Iterate over every original YouTube ID using the intercepted player above.
  const youtube = d.media.videos.filter(v=>v.platform==='YouTube');
  for (const clip of youtube) {
    await page.goto(origin+NEO+'#clip-youtube-'+clip.id);
    await click('#clip-youtube-'+clip.id+' [data-film]');
    await page.frameLocator('#neo-screen iframe').locator('p').waitFor();
    assert.equal(new URL(providers.at(-1).url).pathname,'/embed/'+clip.id);
    assert.equal(providers.at(-1).referer,origin+'/');
    assert.equal(await page.locator('#neo-original').getAttribute('href'),clip.url);
    await page.keyboard.press('Escape');
    await page.locator('#neo-screen iframe').waitFor({state:'detached'});
  }
  assert.equal(providers.length,2+youtube.length);
  await page.goto(origin+NEO+'#photo-beta-still-03');
  await page.locator('#photo-beta-still-03:visible').waitFor();
  await page.goto(origin+NEO+'#clip-youtube-20GHG-R9eFI');
  await page.locator('#clip-youtube-20GHG-R9eFI:visible').waitFor();
  await page.goto(origin+NEO+'#dar-1904226390922420639');
  await page.locator('#dar-1904226390922420639:visible').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.blockedContent||[]),[]);
  assert.deepEqual(badAssets,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({prefix,summary,providers,submissions:submissions.length,errors,badAssets}));
} finally { await browser.close(); }
