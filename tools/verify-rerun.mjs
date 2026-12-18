import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, createReadStream, existsSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL("..",import.meta.url)).replace(/\/$/, "");
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const { chromium } = createRequire(join(repo, 'tools/package.json'))('playwright');
const policy = JSON.parse(readFileSync(join(repo, 'ops/security/csp-policy.json'))).simulators.policy;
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
const assert = (ok, message) => {if(!ok) throw Error(message)};
const reports=[];
try {
for (const width of [1280,390]) {
  const page = await browser.newPage({viewport:{width,height:820}});
  await page.route('https://static.cloudflareinsights.com/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
  const failures=[],files=[];
  page.on('pageerror', err => failures.push(err.message));
  page.on('response', r => {if(r.url().includes('/rerun/') || r.url().endsWith('.gz') || r.url().endsWith('.rrd')) files.push([new URL(r.url()).pathname,r.status()])});
  page.on('console', m=> {if(m.type()==='error')console.error(m.text().slice(0,200))});
  await page.goto(base + '/simulators/rerun/#viewer', {waitUntil:'domcontentloaded'});
  await page.locator('#rr-open').waitFor();
  assert(!files.some(([p])=>p.endsWith('.gz')||p.endsWith('grips.rrd')||p.endsWith('/index.js')), 'unexpected load');
  await page.locator('#rr-open').click();
  await page.waitForFunction(()=>!document.querySelector('#rr-controls').hidden || !document.querySelector('#rr-open').disabled,null,{timeout:60000});
  const message = () => page.locator('#rr-status').textContent();
  assert(await page.locator('#rr-controls').isVisible(), await message()+JSON.stringify({failures,files}));
  await page.locator('#viewer').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const hashes=[];
  for(const s of [0,1.5,3]){
    await page.locator('[data-rr-seek="'+s+'"]').click();
    await page.waitForTimeout(550);
    assert((await message()).includes(s.toFixed(1)+' s'), await message());
    const pixels = await page.locator('#rr-stage canvas').screenshot();
    hashes.push((await import('node:crypto')).createHash('sha256').update(pixels).digest('hex'));
  }
  assert(new Set(hashes).size===3, 'timeline did not animate');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'width');
  if (arg('--output')) await page.screenshot({path:arg('--output')+'-'+width+'.png'});
  await page.locator('#rr-play').click();
  await page.waitForTimeout(500);
  await page.locator('#rr-close').click();
  assert(!await page.locator('#rr-stage canvas').count() && !failures.length,JSON.stringify(failures));
  for (const suffix of ['grips.rrd','re_viewer_bg.wasm.gz'])assert(files.some(([p,status])=>p.endsWith(suffix)&&[200,206].includes(status)),suffix);
  // The production CDN returns 416 on suffix probes larger than these small files.
  const samplesFetched = new Set();
  page.on('request', req => {
    if (!req.url().includes('/lerobot/datasets/')) return;
    if (req.headers().range) failures.push('Unexpected partial request for ' + req.url());
    if (req.url().endsWith('.parquet')) samplesFetched.add(req.url());
  });
  await page.goto(base+"/simulators/lerobot/#episodes",{waitUntil:"domcontentloaded"});
  await page.locator("#lr-display").waitFor({timeout:20000});
  await page.locator(`#episodes [data-frame="90"]`).click();
  assert(samplesFetched.size===2,'Expected two full Parquet downloads');
  const heights=await page.locator("#lr-trials strong").allTextContents();
  assert(heights.join(",")==="179.53 mm,-0.07 mm",heights.join(","));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),"reader overflow");
  if (arg("--output")) await page.screenshot({path:arg("--output")+"-episodes-"+width+".png"});
  await page.locator("#lr-play").click();
  await page.waitForFunction(()=>{const n=document.querySelector("#lr-frame").valueAsNumber;return n>0&&n<90});
  await page.locator("#lr-play").click();
  await page.locator("#episodes [data-frame]:first-child").click();
  assert((await page.locator("#lr-goal").innerText())==="0.00 mm" && !failures.length,JSON.stringify(failures));
  const samples=[];
  for(const [slug,filename] of [['openmodelica','GripResponse.mo'],['differentialequations-jl','grip-response.jl']]){
    await page.goto(base+'/simulators/'+slug+'/#response',{waitUntil:'domcontentloaded'});
    await page.locator('#response-lab').waitFor();
    const result=()=>page.locator('#response-result').innerText();
    assert((await result()).includes('8.647 N'),await result());
    await page.locator('#delay').press('Home');
    assert((await result()).includes('0.952 N'),await result());
    const waiting=page.waitForEvent('download');
    await page.locator('#response-save').click();
    const download=await waiting;
    assert(download.suggestedFilename()===filename,filename);
    const content=readFileSync(await download.path(),'utf8');
    assert(content.includes('0.010')&&content===await page.locator('#response-code').textContent(),filename);
    await page.locator('#response-reset').click();
    assert((await result()).includes('8.647 N'),await result());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'response overflow');
    if(arg('--output')&&width===390) {
      await page.screenshot({path:arg('--output')+'-'+slug+'-390.png'});
      const { writeFileSync }=await import('node:fs');
      writeFileSync(arg('--output')+'-'+filename,await page.locator('#response-code').textContent());
    }
    samples.push(filename);
  }
  assert(!failures.length, JSON.stringify(failures));
  reports.push({width,files,hashes,heights,samples,failures});
  await page.close();
}
console.log(JSON.stringify(reports,null,2));
}finally{await browser.close();server.close()}
