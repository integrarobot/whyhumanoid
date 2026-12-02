// Actual UI + worker + WASM checks for all five source-model task controllers.
// NODE_PATH=/path/to/node_modules node tools/verify-source-task-controllers.mjs [--base URL] [--out JSON]
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright'),arg=n=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:null;
const root=fileURLToPath(new URL('../',import.meta.url)),shots=arg('--shots');if(shots)mkdirSync(shots,{recursive:true});let base=arg('--base'),server;
if(!base){const policy=JSON.parse(readFileSync(join(root,'ops/security/csp-policy.json'))).simulators.policy;
  server=createServer((req,res)=>{let path=join(root,decodeURIComponent(new URL(req.url,'http://local.invalid').pathname));if(existsSync(path)&&statSync(path).isDirectory())path=join(path,'index.html');if(!existsSync(path)){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm'}[extname(path)]??'application/octet-stream','content-security-policy':policy});res.end(readFileSync(path));});await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}`;}
const checks=[],errors=[],runs=[],check=(v,label)=>{checks.push({passed:!!v,label});if(!v)console.log(`FAIL ${label}`);};
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  for(const model of ['unitree_h2','unitree_h1_2','unitree_r1','limx_luna','bxi_elf2'].filter(id=>!arg('--model')||id===arg('--model'))){
    const p=await browser.newPage({viewport:{width:1440,height:1000}});p.on('pageerror',e=>errors.push(`${model}: ${e.message}`));
    for(const task of ['transport','pickup']){
      await p.goto(`${base}/simulators/?physical_model=${model}&physical_task=${task}`,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>['ready','error','blocked'].includes(document.querySelector('[data-physical-lab]')?.dataset.phyState),null,{timeout:120000});
      if(!(await p.locator('[data-phy-run]').isEnabled()))throw Error(`${model}/${task}: ${await p.locator('[data-phy-error]').textContent()} ${await p.locator('[data-phy-availability]').textContent()}`);
      await p.locator('[data-phy-run]').click();await p.waitForFunction(()=>['complete','error'].includes(document.querySelector('[data-physical-lab]')?.dataset.phyState),null,{timeout:240000});
      const r=await p.evaluate(()=>{const lab=document.querySelector('[data-physical-lab]').physicalLab,r=lab.getRecord();return{configuration:r.configuration,engine:r.metadata.engine,outcome:r.outcome,first:r.frames[0],last:r.frames.at(-1),samples:r.measurements.length,controller:r.metadata.controller,scope:r.metadata.scope,error:document.querySelector('[data-phy-error]').textContent};});runs.push(r);
      const key=`${model}/${task}`;check(r.engine.id==='mujoco',`${key}: selected engine executes`);check(r.outcome?.passed===true,`${key}: physical task passes`);check(r.last.time>=r.outcome?.scheduledDurationSeconds-.01,`${key}: complete physical duration`);check(r.outcome?.torqueLimitViolations?.length===0,`${key}: source effort caps`);check(r.samples>300,`${key}: measured live samples`);
      if(task==='pickup'){
        check(r.outcome?.maximumApproachTravelM>.15&&r.outcome?.maximumHoldOver30cmS>2,`${key}: walking approach and sustained lift are both measured`);
        check(Math.abs(r.first.object.massKg-(model==='unitree_r1'?.2:.6))<1e-8,`${key}: model-specific checked payload is loaded`);
      }
      console.log(`${key}: ${r.outcome?.passed?'passed':'FAILED'} at ${r.last.time.toFixed(2)} s`);
      if(shots)await p.locator('[data-physical-lab]').screenshot({path:join(shots,`${model}-${task}.png`)});
    }
    if(model==='unitree_r1'){
      await p.locator('[data-phy-input="mass"]').evaluate(el=>{el.value='5';el.dispatchEvent(new Event('input',{bubbles:true}));});
      await p.locator('[data-phy-input="gripForce"]').evaluate(el=>{el.value='20';el.dispatchEvent(new Event('input',{bubbles:true}));});
      check(await p.locator('[data-phy-run]').isDisabled(),'R1: edited conditions require a fresh physical world');
      await p.locator('[data-phy-apply]').click();await p.waitForFunction(()=>['ready','error'].includes(document.querySelector('[data-physical-lab]').dataset.phyState),null,{timeout:120000});await p.locator('[data-phy-run]').click();await p.waitForFunction(()=>['complete','error'].includes(document.querySelector('[data-physical-lab]').dataset.phyState),null,{timeout:240000});
      const heavy=await p.evaluate(()=>{const r=document.querySelector('[data-physical-lab]').physicalLab.getRecord();return{configuration:r.configuration,outcome:r.outcome,last:r.frames.at(-1)};});runs.push(heavy);
      check(heavy.outcome?.passed===false&&!heavy.last.graspEngaged,'R1: a 5 kg object with a 20 N ideal grip produces a measured failed pickup');
    }await p.close();
  }
  check(errors.length===0,'No uncaught browser errors');
}catch(error){errors.push(error.stack??error.message);check(false,error.message);}finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
const result={checkedAt:new Date().toISOString(),base,checks,errors,runs,passed:checks.every(x=>x.passed)};if(arg('--out'))writeFileSync(arg('--out'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,checks:checks.length,failed:checks.filter(c=>!c.passed),errors}));if(!result.passed)process.exitCode=1;
