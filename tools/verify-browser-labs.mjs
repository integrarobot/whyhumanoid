import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, createReadStream, existsSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL("..",import.meta.url)).replace(/\/$/, "");
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const { chromium } = createRequire(join(repo, 'tools/package.json'))('playwright');
const policy = JSON.parse(readFileSync(join(repo, 'ops/security/csp-policy.json'))).simulators.policy;
const atlas = JSON.parse(readFileSync(join(repo, 'data/simulators/atlas.json')));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  let p = resolve(repo, '.' + decodeURIComponent(new URL(req.url, 'http://local.invalid').pathname));
  if (!p.startsWith(repo + '/') || !existsSync(p)) { res.writeHead(404).end(); return; }
  if (statSync(p).isDirectory()) p = join(p, 'index.html');
  res.writeHead(200, { 'content-type': mime[extname(p)] || 'application/octet-stream', 'content-security-policy': policy });
  createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = arg('--base') ?? `http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--enable-unsafe-swiftshader']});
import assert from 'node:assert/strict';
const results=[],errors=[];
try {
 for(const [slug,width,flat] of [['rapier',1280,false],['rapier',390,false],['rapier',320,true],['pythonrobotics',1280,false],['pythonrobotics',320,false],['pinocchio',1280,false],['pinocchio',390,false]]){
  const page=await browser.newPage({viewport:{width,height:900}});
  page.setDefaultTimeout(25000);
  if(!arg('--base'))await page.route('https://**',route=>route.abort());
  if(flat)await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(k,...a){return k.startsWith('webgl')?null:get.call(this,k,...a)};
  });
  const grip=slug==='rapier',arm=slug==='pinocchio';
  page.on('pageerror',err=>errors.push(err.stack));
  const path=atlas.simulators.find(s=>s.slug===slug).availability.path;
  await page.goto(base+'/simulators/'+slug+'/',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('[data-simulator-launch]').first().getAttribute('href'),path);
  await page.locator('[data-simulator-launch]').first().click();
  await page.waitForFunction(()=>document.querySelector('.bl-lab')?.simulatorController?.ready);
  const state=()=>page.evaluate(()=>{
    const root=document.querySelector('.bl-lab'),c=root.simulatorController,d=c.getRecord();
    return {engine:d.engine,running:c.running,held:d.held,lift:d.end,metres:d.metres,tau:d.frames.at(-1).tau,n:d.frames.length,
      timeline:Number(root.querySelector('[data-timeline]').value),width:document.documentElement.scrollWidth,
      camera:root.simulatorCamera.hint};
  });
  const action=k=>page.locator('[data-swb-action="'+k+'"]');
  const first=await state();
  assert.ok(first.width<=width+1);
  if(grip){assert.equal(first.n,721);assert.equal(first.held,true);assert.ok(first.lift>175);assert.equal(first.camera.includes('Side projection'),flat);}
  else if(arm)assert.ok(Math.abs(first.tau[0]+9.7119)<1e-8);else assert.equal(first.metres,18);
  await action('step').click();
  assert.equal((await state()).timeline,1);
  await action('play').click();
  await page.waitForFunction(()=>Number(document.querySelector('[data-timeline]').value)>2);
  if((await state()).running)await action('play').click();
  assert.equal((await state()).running,false);
  await page.locator('[data-preset="1"]').click();
  const second=await state();
  assert.ok(grip?!second.held&&second.lift<1:arm?second.tau[0]<-20:second.metres>21);
  const download=page.waitForEvent('download');await action('export').click();
  const data=JSON.parse(readFileSync(await (await download).path(),'utf8'));
  assert.equal(data.engine,first.engine);
  assert.ok(grip?data.params.friction===.08&&data.held===false:arm?data.params.mass===2:data.params.door===12&&data.metres>21);
  await page.locator('[data-preset="2"]').click();
  const third=await state();
  assert.ok(grip?!third.held:arm?third.tau[1]>3:third.metres===0&&third.n===1);
  await page.locator(grip?'[name=force]' :arm?'[name=elbow]':'[name=radius]').evaluate((el,v)=>{
    el.value=v;for(const e of ['input','change'])el.dispatchEvent(new Event(e,{bubbles:true}));
  },grip?25:arm?0:1);
  const adjusted=await state();
  assert.ok(grip?adjusted.held:arm?adjusted.tau[0]<-14:adjusted.metres===18);
  await page.locator('[data-timeline]').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input',{bubbles:true}))});
  assert.equal((await state()).timeline,adjusted.n-1);
  await page.getByRole('tab',{name:'Results'}).click();
  assert.ok((await page.locator('[data-history] p').count())>=3);
  assert.ok((await state()).width<=width+1);
  await action('fullscreen').click();await action('fullscreen').click();
  await action('reset').click();assert.equal((await state()).timeline,0);
  assert.equal((await state()).running,false);
  results.push({slug,width,flat,first,second,third,adjusted});
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checked:new Date().toISOString(),results,errors,passed:true},null,2));
}finally{await browser.close();server.close()}
