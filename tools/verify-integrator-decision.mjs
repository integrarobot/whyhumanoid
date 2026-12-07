// Headless local-file interception: no listening server, network submission or visible browser.
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {newWorksheet,newProvider,scopeKey,evaluateWorksheet} from '../assets/integrator-decision-core.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const f=JSON.parse(await readFile(resolve(root,'data/integrators/decision-framework.json'),'utf8'));
const browser=await chromium.launch({headless:true,...(process.env.WH_DECISION_BROWSER?{executablePath:process.env.WH_DECISION_BROWSER}:{})});
let checks=0;
const check=(condition,label)=>{assert.ok(condition,label);checks++;};
const errors=[];const requests=[];
async function open(options={}){
 const c=await browser.newContext(options);await c.route('**/*',async route=>{
  const u=new URL(route.request().url());requests.push({method:route.request().method(),url:u.href});
  if(u.origin!=='https://decision-preview.invalid'){await route.abort();return;}
  const p=resolve(root,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
  if(!p.startsWith(root+sep)){await route.abort();return;}
  try{const body=await readFile(p);await route.fulfill({status:200,body,contentType:({'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png'})[extname(p)]??'application/octet-stream'});}catch{await route.fulfill({status:404,body:'Not found'});}
 });const page=await c.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('https://decision-preview.invalid/integrators/');return {c,page};
}
function fixture(){const w=newWorksheet(f,'2026-12-07');for(const r of f.scope_fields)w.scope[r.id]=`Synthetic ${r.label}`;w.providers=[newProvider(f,'synthetic','Synthetic verification only')];const p=w.providers[0];for(const g of Object.values(p.gates))Object.assign(g,{state:'meets',reason:'Synthetic',evidence:[{kind:'contracted',source:'Private synthetic test',locator:'Test',observed_at:'2026-12-01',checked_at:'2026-12-07',claim:'Synthetic commitment',limitations:'Not a real supplier assessment'}]});p.reviewed_scope=scopeKey(w);return w;}
async function imported(page,w){await page.locator('#decision-import').setInputFiles({name:'synthetic.private.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(w))});await page.waitForFunction(()=>document.querySelector('#decision-message').textContent.startsWith('Worksheet opened'));}
try{
 const {c,page}=await open({viewport:{width:1280,height:900}});
 await page.locator('#integrator-decision-workspace').waitFor({state:'visible'});
 check(await page.locator('a[href="#decision-framework"]').count()===1,'section navigation');
 check(await page.locator('#decision-framework tbody tr').count()===8,'eight static criteria');
 check((await page.locator('#decision-outcome').textContent()).includes('No provider selected'),'empty state');
 const boxes=page.locator('.ip-cmp-in');await boxes.nth(0).check();await boxes.nth(1).check();await page.locator('#decision-use-selected').click();
 check(await page.locator('#decision-providers > section').count()===2,'two directory selections copied');
 check((await page.locator('#decision-outcome').textContent()).includes('Resolve before selection'),'directory does not imply suitability');
 const before=requests.length;await page.getByLabel('Task and variants',{exact:true}).fill('Private synthetic process');
 check(!page.url().includes('Private') && !page.url().includes('synthetic'),'private context not in URL');
 check(await page.evaluate(()=>localStorage.length===0&&sessionStorage.length===0),'no browser storage');
 await page.waitForTimeout(100);check(requests.length===before,'input does not issue requests');
 const w=fixture();await imported(page,w);const expected=evaluateWorksheet(w,f).providers[0].label;
 check((await page.locator('#decision-outcome').textContent()).includes(expected),'browser and Node decision parity');
 const downloadPromise=page.waitForEvent('download');await page.locator('#decision-download').click();const download=await downloadPromise;const saved=JSON.parse(await readFile(await download.path(),'utf8'));check(JSON.stringify(saved)===JSON.stringify(w),'download/import exact roundtrip');
 w.providers[0].gates.safety.state='does_not_meet';await imported(page,w);check((await page.locator('#decision-outcome').textContent()).includes('Not suitable for this scope'),'failed gate visible');
 w.providers[0].gates.safety.state='conflicting';await imported(page,w);check((await page.locator('#decision-outcome').textContent()).includes('Resolve before selection'),'conflicting gate visible');
 w.providers[0].gates.safety.state='meets';w.scope.stage='rollout';w.providers[0].reviewed_scope=scopeKey(w);await imported(page,w);check((await page.locator('#decision-outcome').textContent()).includes('Resolve before rollout'),'rollout acceptance gate');
 await page.getByLabel('Site, country and operating conditions',{exact:true}).fill('Changed scope');check((await page.locator('#decision-outcome').textContent()).includes('Review the current scope'),'scope change invalidation');
 w.providers[0].name='<img src=x onerror="window.__injected=true">';await imported(page,w);check(!await page.evaluate(()=>window.__injected)&&await page.locator('#decision-providers img').count()===0,'imported markup is inert');
 const bad=structuredClone(w);bad.providers[0].gates.safety.evidence[0].checked_at='2026-12-08';await page.locator('#decision-import').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await page.waitForFunction(()=>document.querySelector('#decision-message').textContent.startsWith('Worksheet not opened'));check((await page.locator('#decision-message').textContent()).includes('post-cut-off'),'post-cut-off evidence rejected');
 await imported(page,newWorksheet(f,'2026-12-07'));
 await page.locator('#decision-framework').scrollIntoViewIfNeeded();
 const output=process.env.WH_DECISION_SHOTS??resolve(tmpdir(),'integrator-decision-shots');await mkdir(output,{recursive:true});
 await page.locator('#decision-framework').screenshot({path:resolve(output,'matrix-desktop.png')});
 await c.close();
 for(const width of [320,390]){const {c,page}=await open({viewport:{width,height:844}});await page.locator('#integrator-decision-workspace').waitFor({state:'visible'});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no mobile page overflow at '+width);if(width===390)await page.locator('#decision-framework').screenshot({path:resolve(output,'matrix-mobile.png')});await c.close();}
 const nojs=await open({javaScriptEnabled:false,viewport:{width:1280,height:900}});check(await nojs.page.locator('#decision-framework tbody tr').count()===8,'full matrix without JavaScript');check(await nojs.page.getByRole('link',{name:'Decision method (JSON)'}).count()===1,'method download without JavaScript');await nojs.c.close();
 check(!errors.length,`no JavaScript errors: ${errors.join(', ')}`);
 check(requests.every(x=>x.method==='GET'),'no submitted requests');
 console.log(JSON.stringify({passed:checks,failed:0,private_data_submission:false,network:'All requests intercepted from local build; no external access'},null,2));
}finally{await browser.close();}
