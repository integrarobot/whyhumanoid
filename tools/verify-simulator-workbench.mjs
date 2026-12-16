import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFileSync,createReadStream,existsSync,statSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
const repo=fileURLToPath(new URL('../',import.meta.url)).replace(/\/$/,'');
const arg=name=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:null;
const out=arg('--out')||join(tmpdir(),'whyhumanoid-workbench-check');
const {chromium}=createRequire(join(repo,'tools/package.json'))('playwright');
const policy=JSON.parse(readFileSync(join(repo,'ops/security/csp-policy.json'))).simulators.policy;
const server=createServer((req,res)=>{let p=resolve(repo,'.'+new URL(req.url,'http://local.invalid').pathname);if(!p.startsWith(repo+'/')||!existsSync(p)){res.writeHead(404).end();return;}if(statSync(p).isDirectory())p=join(p,'index.html');const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}[extname(p)]||'application/octet-stream';res.writeHead(200,{'content-type':mime,'content-security-policy':policy});createReadStream(p).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=process.argv.includes('--base')?process.argv[process.argv.indexOf('--base')+1]:`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({args:process.platform==='darwin'&&!process.argv.includes('--software')?['--use-angle=metal']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const errors=[],checks=[],panels=[];mkdirSync(out+'/checks-shots',{recursive:true});
let page;
function check(value,label,detail){checks.push({passed:!!value,label,detail});console.log(value?'PASS':'FAIL',label,detail?JSON.stringify(detail):'');}
async function open(path){if(page)await page.close();page=await browser.newPage({viewport:{width:1280,height:720},acceptDownloads:true});page.setDefaultTimeout(15000);page.on('pageerror',e=>{errors.push({path,message:e.message});console.log('APP ERROR',path,e.message);});await page.route('https://static.cloudflareinsights.com/**',r=>r.fulfill({status:200,body:'',headers:{'access-control-allow-origin':'*'}}));await page.goto(base+path,{waitUntil:'domcontentloaded'});}
async function inspect(id,{run=true}={}){
 const shell=page.locator(`[data-sim-workbench="${id}"]`);await shell.waitFor();await shell.scrollIntoViewIfNeeded();
 const action=name=>shell.locator(`[data-swb-action="${name}"]`);
 await page.waitForTimeout(300);
 const bounds=await shell.evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,overflow:document.documentElement.scrollWidth>innerWidth,transport:[...el.querySelectorAll('.swb-transport button')].every(b=>{const r=b.getBoundingClientRect(),s=el.getBoundingClientRect();return r.left>=s.left&&r.right<=s.right&&r.bottom<=s.bottom;})}));check(bounds.transport&&!bounds.overflow,`${id}: playback controls stay inside workspace`,bounds);
 const tabs=await shell.locator('[role=tab]').count();
 for(let i=0;i<tabs;i++){
  const tab=shell.locator('[role=tab]').nth(i);await tab.click();const info=await shell.locator('[role=tabpanel]:not([hidden])').evaluate(el=>({id:el.id,scroll:el.scrollHeight,client:el.clientHeight,controls:[...el.querySelectorAll('input,select,button')].filter(n=>n.getClientRects().length&&!n.disabled).map(n=>({id:n.id||Object.keys(n.dataset).join(','),top:n.getBoundingClientRect().top-el.getBoundingClientRect().top,bottom:n.getBoundingClientRect().bottom-el.getBoundingClientRect().top}))}));panels.push({lab:id,...info});if(!['metrics','files','info','joints'].some(name=>info.id.endsWith('-'+name)))check(info.controls.every(c=>c.bottom<=info.client),`${id}: ${info.id} controls need no panel scroll`,info.controls.filter(c=>c.bottom>info.client));
 }
 await shell.locator('[role=tab]').first().click();
 const cameraBefore=await shell.evaluate(el=>el.simulatorWorkbench.getState().camera);
 if(cameraBefore){
  const scene=shell.locator('.swb-scene');const b=await scene.boundingBox();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.45);await page.mouse.down();await page.mouse.move(b.x+b.width*.5+45,b.y+b.height*.45+15,{steps:5});await page.mouse.up();await page.mouse.wheel(0,-120);await page.waitForTimeout(150);
  const after=await shell.evaluate(el=>el.simulatorWorkbench.getState().camera);check(JSON.stringify(cameraBefore)!==JSON.stringify(after),`${id}: mouse changes the view`);await action('fit').click();
 }
 if(run){
  // Reachy's stored trajectory ends about 1 s after Run at 1x on a slow runner, so reading running and then pressing Pause can land after the end and start a new run. Play it at 0.25x so Pause is tested while it is still playing; same assertions, same trajectory.
  if(id==='reachy')await shell.locator('select[aria-label="Playback speed"]').selectOption('0.25');
  await action('play').waitFor({state:'visible'});await page.waitForFunction(el=>!el.disabled,await action('play').elementHandle(),{timeout:90000});await action('play').click();if(id==='physical')await page.waitForFunction(()=>['running','complete','error'].includes(document.querySelector('[data-physical-lab]').dataset.phyState),null,{timeout:60000});await page.waitForTimeout(500);
  const state=await shell.evaluate(el=>el.simulatorWorkbench.getState());if(state.running){await action('play').click();await page.waitForTimeout(220);check(!await shell.evaluate(el=>el.simulatorWorkbench.getState().running),`${id}: pause stops playback`);}else check(id==='forecast'||id==='uaibot',`${id}: run finishes or enters running state`,state);
  if(await action('step').isEnabled()){await action('step').click();await page.waitForTimeout(250);check(!await shell.evaluate(el=>el.simulatorWorkbench.getState().running),`${id}: step leaves playback paused`);}
  if(await action('export').isEnabled()){const event=page.waitForEvent('download');await action('export').click();const d=await event;const data=readFileSync(await d.path());let record;try{record=JSON.parse(data);}catch{}check(!!record&&data.length>10,`${id}: exports a real JSON record`,{bytes:data.length});}
  if(await action('reset').isEnabled()){await action('reset').click();await page.waitForTimeout(300);check(!await shell.evaluate(el=>el.simulatorWorkbench.getState().running),`${id}: reset leaves playback stopped`);}
 }
 if(id==='g1'){
 await action('fullscreen').click();await page.waitForFunction(()=>Boolean(document.querySelector('.swb-expanded')),null,{timeout:5000});check(await shell.evaluate(el=>document.fullscreenElement===el||el.classList.contains('swb-expanded')),'G1: full screen opens');await page.keyboard.press('Escape');await page.waitForTimeout(150);if(await shell.evaluate(el=>document.fullscreenElement===el||el.classList.contains('swb-expanded')))await action('fullscreen').click();
 await shell.locator('.swb-view').focus();await page.keyboard.press('Space');await page.waitForTimeout(150);await page.keyboard.press('Space');check(!await shell.evaluate(el=>el.simulatorWorkbench.getState().running),'G1: viewer-scoped keyboard playback');
 }
 // Software WebGL on shared CI runners can take longer to capture two live canvases.
 await page.screenshot({path:`${out}/checks-shots/${id}.png`,timeout:60000,animations:'disabled'});
}
try{
 await open('/simulators/');await page.waitForFunction(()=>document.querySelector('[data-wc-play]')?.disabled===false,null,{timeout:90000});for(const [width,height]of [[1280,720],[1366,768],[1440,900],[1464,856]]){await page.setViewportSize({width,height});await page.evaluate(()=>window.scrollTo(0,0));await page.waitForFunction(({height})=>{const r=document.querySelector('[data-sim-workbench=g1]')?.getBoundingClientRect();return r&&r.width>0&&r.top>=0&&r.bottom<=height;},{height},{timeout:10000});const box=await page.locator('[data-sim-workbench=g1]').boundingBox();check(box.y+box.height<=height&&box.y>=0,`${width}×${height}: G1 fits at 100%`,box);}
 await page.setViewportSize({width:1280,height:720});await inspect('g1');await page.waitForFunction(()=>document.querySelector('[data-locomotion-lab]')?.dataset.state==='ready',null,{timeout:90000});await inspect('asimov');
 for(const [name,id] of [['bambot','bambot'],['reachy','reachy'],['uaibot','uaibot'],['native','native'],['rwm-lite','forecast'],['palletizing-flow','palletizing']]){try{await open(`/simulators/labs/${name}/`);await page.waitForFunction(id=>{const e=document.querySelector(`[data-sim-workbench="${id}"]`);if(!e)return false;const v=e.querySelector('.swb-view');return Boolean((v.simulatorController||v.querySelector('canvas')?.simulatorController)?.ready);},id,{timeout:90000});await inspect(id);}catch(e){errors.push({lab:id,message:e.stack});console.log('ERROR',id,e.message);}}
 await open('/simulators/');
 for(const [id,root,ready] of [['physical','[data-physical-lab]','physicalLab'],['guided','[data-task-lab]','taskLab']]){try{await page.locator(root).evaluate(el=>{el.closest('details').open=true;});await page.waitForFunction(({root,ready})=>Boolean(document.querySelector(root)?.[ready]),{root,ready},{timeout:45000});await page.evaluate(async({root,ready})=>{await document.querySelector(root)[ready].ready;},{root,ready});await inspect(id,{run:true});}catch(e){errors.push({lab:id,message:e.stack});console.log('ERROR',id,e.message);}}
 await page.locator('#humanoid').evaluate(el=>{el.closest('details').open=true;});await page.waitForFunction(()=>Boolean(document.getElementById('humanoid-view').simulatorController),null,{timeout:45000});for(const id of ['calvin','ramp','newton']){try{await inspect(id);}catch(e){errors.push({lab:id,message:e.stack});console.log('ERROR',id,e.message);}}
}catch(e){errors.push({message:e.stack});console.log(e.stack);}finally{await browser.close();await new Promise(r=>server.close(r));}
const result={checkedAt:new Date().toISOString(),base,checks,panels,errors,passed:!errors.length&&checks.every(c=>c.passed)};writeFileSync(out+'/all-labs.json',JSON.stringify(result,null,2));console.log(JSON.stringify({passed:result.passed,checks:checks.length,failed:checks.filter(c=>!c.passed),errors},null,2));process.exitCode=result.passed?0:1;
