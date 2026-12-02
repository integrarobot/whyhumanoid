// Real-browser checks. Install Playwright separately; optionally expose it through NODE_PATH.
// node tools/verify-task-lab.mjs [--base https://whyhumanoid.com] [--out /tmp/receipt.json] [--shots /tmp/shots]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg=(n)=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:null;
const root=fileURLToPath(new URL('../',import.meta.url));
const shots=arg('--shots');if(shots)mkdirSync(shots,{recursive:true});
let base=arg('--base'),server;
if(!base){const policy=JSON.parse(readFileSync(join(root,'ops/security/csp-policy.json'))).simulators.policy;
  server=createServer((req,res)=>{let path=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname));if(existsSync(path)&&statSync(path).isDirectory())path=join(path,'index.html');if(!existsSync(path)){res.writeHead(404);return res.end();}const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary'}[extname(path)]??'application/octet-stream';res.writeHead(200,{'content-type':type,'content-security-policy':policy});res.end(readFileSync(path));});await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}`;}
const checks=[],errors=[];const check=(value,label)=>{checks.push({passed:!!value,label});if(!value)console.log(`FAIL ${label}`);};
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  for(const width of[320,390,768,1440]){const p=await browser.newPage({viewport:{width,height:900}});p.on('pageerror',e=>errors.push(e.message));await p.goto(`${base}/simulators/`);await p.waitForFunction(()=>document.querySelector('[data-task-lab]')?.taskLab?.scene);
    check(await p.locator('[data-task-engine]').count()===18,`${width}: 18 simulator buttons`);
    check(await p.locator('[data-task-model] option').count()===10,`${width}: Calvin plus nine humanoids`);
    check(await p.evaluate(()=>document.documentElement.scrollWidth===document.documentElement.clientWidth),`${width}: no horizontal page overflow`);
    check(await p.locator('#humanoid-view canvas').count()===0,`${width}: secondary WebGL context is deferred`);
    check(await p.evaluate(()=>document.querySelector('#robot-explorer').compareDocumentPosition(document.querySelector('#method'))&Node.DOCUMENT_POSITION_PRECEDING),`${width}: explorer follows explanations`);
    if(shots){await p.locator('[data-task-view]').scrollIntoViewIfNeeded();await p.screenshot({path:join(shots,`task-${width}.png`)});}await p.close();}
  const p=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});p.on('pageerror',e=>errors.push(e.message));await p.goto(`${base}/simulators/`);await p.waitForFunction(()=>document.querySelector('[data-task-lab]')?.taskLab?.scene);
  await p.locator('[data-task-run]').click();await p.waitForFunction(()=>document.querySelector('[data-task-lab]').dataset.taskState==='complete',null,{timeout:30000});check(await p.locator('[data-task-result]').getAttribute('data-passed')==='true','MuJoCo: suitcase succeeds');
  await p.locator('[data-task-test="pickup"]').click();await p.locator('[data-task-run]').click();await p.waitForFunction(()=>document.querySelector('[data-task-lab]').dataset.taskState==='complete',null,{timeout:30000});check(await p.locator('[data-task-result]').getAttribute('data-passed')==='true','MuJoCo: floor pickup succeeds');
  const download=p.waitForEvent('download');await p.locator('[data-task-export]').click();const d=await download;const exported=JSON.parse(readFileSync(await d.path()));check(exported.engine.id==='mujoco'&&exported.xml&&exported.frames.length>3000,'MuJoCo: export contains actual engine, scene and samples');
  await p.locator('[data-task-engine="pybullet"]').click();check(await p.locator('[data-task-native]').isVisible()&&await p.locator('[data-task-run]').isHidden(),'PyBullet: recording controls replace fresh execution');
  for(const id of['transport-default','transport-heavy-weak','pickup-default','pickup-heavy-weak']){await p.selectOption('[data-task-native-preset]',id);await p.locator('[data-task-native-load]').click();await p.waitForFunction(()=>document.querySelector('[data-task-lab]').taskLab.getRecord()?.engine.id==='pybullet');await p.locator('[data-task-pause]').click();await p.evaluate(()=>{const t=document.querySelector('[data-task-timeline]');t.value=t.max;t.dispatchEvent(new Event('input',{bubbles:true}));});check(await p.locator('[data-task-result]').getAttribute('data-passed')===String(id!=='pickup-heavy-weak'),`PyBullet: ${id} measured outcome`);}
  await p.locator('[data-task-engine="webots"]').click();check(await p.locator('[data-task-run]').isDisabled(),'Webots: no false native execution');await p.locator('[data-task-use-mujoco]').click();check(await p.locator('[data-task-engine="mujoco"]').getAttribute('aria-pressed')==='true','Switch to MuJoCo action works');
  await p.selectOption('[data-task-model]','unitree_h2');await p.waitForFunction(()=>document.querySelector('[data-task-model-state]').textContent.includes('Geometry:'));check(await p.locator('[data-task-model-state]').textContent().then(t=>t.includes('Unitree')),'H2: model loads inside task scene with attribution');
  await p.goto(`${base}/simulators/#humanoid`);await p.waitForFunction(()=>document.querySelector('#humanoid-view canvas'));check(await p.locator('.secondary-labs').evaluate(e=>e.open),'Legacy anchor reveals deferred experiments');await p.locator('#humanoid-run').click();await p.waitForFunction(()=>parseFloat(document.querySelector('#humanoid-time').textContent)>0);check(true,'Legacy MuJoCo experiment still executes');await p.close();
  check(errors.length===0,'No uncaught JavaScript errors');
}finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
const result={checkedAt:new Date().toISOString(),base,checks,errors,passed:checks.every(x=>x.passed)};if(arg('--out'))writeFileSync(arg('--out'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,checks:checks.length,failed:checks.filter(x=>!x.passed),errors}));if(!result.passed)process.exitCode=1;
