// Real browser, native WASM engines and real workers. Playwright is installed separately.
// NODE_PATH=/path/to/node_modules node tools/verify-physical-lab.mjs [--base URL] [--out JSON] [--shots DIR]
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const arg=(n)=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:null;
const root=fileURLToPath(new URL('../',import.meta.url)),shots=arg('--shots');if(shots)mkdirSync(shots,{recursive:true});
let base=arg('--base'),server;
if(!base){const policy=JSON.parse(readFileSync(join(root,'ops/security/csp-policy.json'))).simulators.policy;
  server=createServer((req,res)=>{let path=join(root,decodeURIComponent(new URL(req.url,'http://local.invalid').pathname));if(existsSync(path)&&statSync(path).isDirectory())path=join(path,'index.html');if(!existsSync(path)){res.writeHead(404);res.end();return;}const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2'}[extname(path)]??'application/octet-stream';res.writeHead(200,{'content-type':type,'content-security-policy':policy});res.end(readFileSync(path));});await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}`;}
const checks=[],errors=[],runs=[];
function check(value,label){checks.push({passed:!!value,label});if(!value)console.log(`FAIL ${label}`);}
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ready=async(p)=>{await p.waitForFunction(()=>['ready','error','blocked'].includes(document.querySelector('[data-physical-lab]')?.dataset.phyState),null,{timeout:120000});const state=await p.locator('[data-physical-lab]').getAttribute('data-phy-state');if(state!=='ready')throw Error(await p.locator('[data-phy-error]').textContent()||await p.locator('[data-phy-availability]').textContent());};
try{
  const p=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`${base}/simulators/#task-lab`,{waitUntil:'domcontentloaded'});await ready(p);
  check(await p.locator('[data-phy-model] option').count()===11,'Calvin, the nine original model choices and the physical G1 research configuration are identified');
  check(await p.locator('[data-phy-engine]').count()===18,'All 18 catalogue choices show their execution status');
  check(await p.locator('[data-phy-view] canvas').count()===1,'Source geometry renders from the worker state');
  check(await p.locator('[data-task-lab]').evaluate(e=>e.closest('details')?.open===false),'Earlier guided demo is secondary and initially closed');
  for(const [engine,task] of [['mujoco','transport'],['mujoco','pickup'],['bullet','transport'],['bullet','pickup']]){
    await p.locator(`[data-phy-engine="${engine}"]`).click();await ready(p);
    await p.selectOption('[data-phy-task]',task);await ready(p);
    check(await p.locator('[data-phy-run]').isEnabled(),`${engine}/${task}: real task execution is available`);
    await p.locator('[data-phy-run]').click();await p.waitForFunction(()=>document.querySelector('[data-physical-lab]').dataset.phyState==='running',null,{timeout:120000});
    if(engine==='mujoco'&&task==='pickup'){
      await p.locator('[data-phy-pause]').click();await p.waitForFunction(()=>document.querySelector('[data-physical-lab]').dataset.phyState==='paused');
      const before=await p.evaluate(()=>document.querySelector('[data-physical-lab]').physicalLab.getCurrentFrame().time);
      await p.locator('[data-phy-step]').click();await p.waitForFunction(t=>document.querySelector('[data-physical-lab]').physicalLab.getCurrentFrame().time>t+.049,before);
      check(true,'Pause and 50 ms step advance native physics');await p.locator('[data-phy-pause]').click();
    }
    await p.waitForFunction(()=>['complete','error'].includes(document.querySelector('[data-physical-lab]').dataset.phyState),null,{timeout:240000});
    const r=await p.evaluate(()=>{const r=document.querySelector('[data-physical-lab]').physicalLab.getRecord();return {configuration:r.configuration,metadata:r.metadata,engine:r.metadata.engine,outcome:r.outcome,first:r.frames[0],last:r.frames.at(-1),samples:r.measurements.length,frames:r.frames.length};});runs.push(r);
    check(r.engine.id===(engine==='bullet'?'bullet-ammo':engine),`${engine}/${task}: exported engine is the engine selected`);
    check(r.last.time>=Number(task==='pickup'?9.89:5.99)&&r.samples>200&&r.outcome?.fallAtS===null,`${engine}/${task}: a fresh integration reaches its full reviewed duration without a fall`);
    check(r.outcome?.torqueLimitViolations?.length===0,`${engine}/${task}: motor effort remains within source caps`);
    check(r.outcome?.passed===true,`${engine}/${task}: measured task criteria pass`);
    if(task==='pickup')check(r.outcome?.maximumHoldOver30cmS>2,`${engine}/${task}: physical pickup is sustained for more than two seconds`);
    if(engine==='bullet')check((task==='pickup'?r.outcome?.criteria?.gripConnectedAtEnd:r.outcome?.criteria?.handleConnectedAtEnd)===true,`${engine}/${task}: final physical coupling remains connected`);
    if(shots)await p.locator('[data-physical-lab]').screenshot({path:join(shots,`${engine}-${task}.png`)});
  }
  const download=p.waitForEvent('download');await p.locator('[data-phy-export]').click();const d=await download,exported=JSON.parse(readFileSync(await d.path()));check(exported.metadata.engine.id==='bullet-ammo'&&exported.outcome&&exported.frames.length>10,'Export includes the measured engine, source, conditions, outcome and replay states');
  await p.locator('[data-phy-timeline]').evaluate(e=>{e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));});check(await p.locator('[data-phy-time]').textContent()==='0.00 s','Measured timeline scrubs back to the initial state');
  await p.selectOption('[data-phy-model]','calvin');check(await p.locator('[data-phy-run]').isDisabled()&&await p.locator('[data-phy-probe]').isDisabled(),'Calvin without a dynamic source cannot run under another robot’s physics');
  await p.locator('[data-phy-engine="mujoco"]').click();await p.selectOption('[data-phy-model]','unitree_h2');await ready(p);check(await p.locator('[data-phy-run]').isEnabled()&&await p.locator('[data-phy-probe]').isEnabled(),'H2 exposes both its checked task controller and its separate dynamics probe');
  await p.locator('[data-phy-probe]').click();await p.waitForFunction(()=>document.querySelector('[data-physical-lab]').dataset.phyState==='complete',null,{timeout:60000});
  const h2=await p.evaluate(()=>document.querySelector('[data-physical-lab]').physicalLab.getRecord());check(Math.abs(h2.frames[0].robot.massKg-75.5874563)<1e-5,'H2 preserves its source mass, distinct from G1');check(h2.outcome.kind==='dynamics-probe'&&h2.outcome.passed===null,'The probe does not invent a task success result');check(h2.frames.some(f=>Math.hypot(...f.robot.basePosition.map((n,i)=>n-h2.frames[0].robot.basePosition[i]))>.001),'The free H2 base responds to gravity, motor torques and contact');
  await p.locator('[data-phy-engine="isaac-sim"]').click();check(await p.locator('[data-phy-run]').isDisabled()&&await p.locator('[data-phy-probe]').isDisabled(),'Isaac Sim with no connected runtime cannot silently execute MuJoCo');
  await p.goto(`${base}/simulators/?physical_engine=isaac-sim`,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelector('[data-physical-lab]').dataset.phyState==='blocked');check(await p.locator('[data-phy-engine="isaac-sim"]').getAttribute('aria-pressed')==='true'&&await p.locator('[data-phy-run]').isDisabled(),'An unavailable engine deep link keeps the selected engine and blocks execution');
  for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:900});check(await p.evaluate(()=>document.documentElement.scrollWidth===document.documentElement.clientWidth),`${width}: no horizontal page overflow`);if(shots)await p.locator('[data-physical-lab]').screenshot({path:join(shots,`layout-${width}.png`)});}
  check(await p.evaluate(()=>!!(document.querySelector('#robot-explorer').compareDocumentPosition(document.querySelector('#engines'))&Node.DOCUMENT_POSITION_PRECEDING)),'Robot model explorer follows the simulator explanations');
  await p.goto(`${base}/simulators/#humanoid`,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelector('#humanoid-view canvas'));check(await p.locator('#humanoid').evaluate(e=>e.closest('details').open),'The historical humanoid anchor opens its own deferred experiment');await p.locator('#humanoid-run').click();await p.waitForFunction(()=>parseFloat(document.querySelector('#humanoid-time').textContent)>0);check(true,'The separate historical MuJoCo experiment still executes');await p.close();
  const noGL=await browser.newPage();await noGL.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=function(){return null;};});await noGL.goto(`${base}/simulators/#task-lab`,{waitUntil:'domcontentloaded'});await noGL.waitForFunction(()=>document.querySelector('[data-physical-lab]').dataset.phyState==='error');check(await noGL.locator('[data-phy-error]').isVisible()&&await noGL.locator('[data-phy-run]').isDisabled(),'Missing WebGL shows an error and prevents false execution');await noGL.close();
  check(errors.length===0,'No uncaught JavaScript errors');
}catch(error){errors.push(error.stack??error.message);check(false,error.message);}finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
const result={checkedAt:new Date().toISOString(),base,checks,errors,runs,passed:checks.every(x=>x.passed)};if(arg('--out'))writeFileSync(arg('--out'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,checks:checks.length,failed:checks.filter(c=>!c.passed),errors}));if(!result.passed)process.exitCode=1;
