// Real local browser/API with synthetic media and a scripted model. No paid calls, real mail or client data.
// NODE_PATH=<directory containing playwright> node tools/verify-planner-vision.mjs [--shots <private directory>]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { setup } from '../server/test/helpers.js';
import { ownerWithCase } from '../server/test/planner-fixtures.js';
import { createApp } from '../server/src/app.js';
import { createScriptedProvider, mockAnswer } from '../server/src/planner/assistant/provider.js';
import { ASSISTANT_DEFAULTS } from '../server/src/planner/assistant/budget.js';
import { verifyOpenCV } from './planner-opencv-checks.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const appCsp=JSON.parse(readFileSync(root+'ops/security/csp-policy.json','utf8')).planner.policy.replace('; upgrade-insecure-requests','');
const dir=process.argv.includes('--shots')?process.argv[process.argv.indexOf('--shots')+1]:'/private/tmp/planner-vision-browser';mkdirSync(dir,{recursive:true});
const email='vision@example.com',ctx=await setup({internalAccessEmails:[email],plannerVisionEnabled:true});
const o=await ownerWithCase(ctx,email),free=await ownerWithCase(ctx,'free-vision@example.com');
let analysisScript=()=>mockAnswer({summary:'A synthetic workpiece is visible.',observations:[{title:'Workpiece presentation',statement:'A part is visible on the work surface.',type:'visible_action',frame_indices:[0],limitations:'Selected frame only. Force and cycle time are unknown.'}],missing_measurements:['Mass and required precision.']});
const provider=createScriptedProvider((...args)=>analysisScript(...args));
let app;
const server=createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,base),chunks=[];for await(const c of req)chunks.push(c);
 if(url.pathname.startsWith('/v1/')){const r=await app(new Request(url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}));res.writeHead(r.status,{...Object.fromEntries([...r.headers].filter(([k])=>k!=='set-cookie')),...(r.headers.getSetCookie().length?{'set-cookie':r.headers.getSetCookie()}:{})});res.end(Buffer.from(await r.arrayBuffer()));return;}
 const file=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!['index.html','premium.js','assets/planner-opencv.js','assets/planner-opencv-worker.js','assets/vendor/opencv/4.13.0/opencv.js','assets/vendor/opencv/4.13.0/opencv.wasm'].includes(file)){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.wasm')?'application/wasm':'text/html; charset=utf-8','content-security-policy':appCsp});res.end(readFileSync(root+(file.startsWith('assets/')?'':'server/public/')+file));
 }catch(e){res.writeHead(500);res.end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://localhost:${server.address().port}`;
app=createApp({db:ctx.db,config:{...ctx.config,premiumUrl:base+'/',appUrl:base+'/',allowedOrigins:[base],plannerVisionEnabled:true,plannerAssistant:{...ASSISTANT_DEFAULTS,enabled:true}},gateway:ctx.gateway,mailer:ctx.mailer,clock:()=>ctx.now(),log:{error(){}},assistantProvider:provider});
const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH} : {}),errors=[],checks=[];
const check=(v,label)=>{assert.ok(v,label);checks.push(label);};
async function login(email){const context=await browser.newContext({viewport:{width:1440,height:1000}});await context.addInitScript(()=>{window.visionPolicyErrors=[];addEventListener('securitypolicyviolation',e=>visionPolicyErrors.push(e.effectiveDirective));});const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await app(new Request(base+'/v1/auth/magic-link',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({email})}));const token=/#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];await page.goto(base+'/#login='+token);await page.locator('#confirm-login-btn').click();await page.waitForFunction(()=>!document.getElementById('who').hidden);return page;}
async function go(page,id=o.caseId){await page.goto(`${base}/#planner/${id}/evidence`);await page.locator('#pv-work:not([hidden]),.pl-locked').waitFor();}
async function fillSource(page){await page.locator('#pv-file').setInputFiles(root+'server/test/fixtures/operation-synthetic.jpg');await page.locator('#pv-match').filter({hasText:'ready'}).waitFor();await page.locator('#pv-source [name=task_ref]').selectOption(o.tasks[0].id);await page.locator('#pv-source [name=source_context]').fill('Synthetic station, representative sample not established.');await page.locator('#pv-source [name=sampling]').fill('One synthetic image; no continuous timing evidence.');await page.locator('#pv-source button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#pv-source button[type=submit]').disabled);}
try{
 const page=await login(email);await go(page);check(provider.calls.length===0,'Opening the lab makes no model call');
 await fillSource(page);check(provider.calls.length===0,'Local file selection and registration do not call the model');
 await page.locator('#pv-capture').click();check(await page.locator('#pv-frames img').count()===1,'Captures and previews one local frame');
 await page.locator('#pv-analysis button').click();check(provider.calls.length===0,'Browser consent is required before sharing');
 await page.locator('#pv-analysis [name=consent]').check();await page.locator('#pv-analysis button').click();await page.locator('[data-pv-proposal]').waitFor();
 check(provider.calls.length===1,'Explicit analysis sends exactly one bounded model request');
 check((await ctx.db.prepare("SELECT COUNT(*) AS n FROM planner_vision_records WHERE kind='observation'").first()).n===0,'Analysis does not save observations');
 await page.locator('[data-pv-proposal]').click();await page.locator('#pv-records article').waitFor();
 check((await page.locator('#pv-records').textContent()).includes('AI interpretation'),'Provenance is visible in saved evidence');
 await page.locator('[data-pv-note]').fill('Checked against the source; action only, not a measured cycle.');await page.locator('[data-pv-review][data-status=reviewed]').click();await page.waitForFunction(()=>document.querySelector('#pv-records').textContent.includes('reviewed'));
 await page.locator('#pv-sim button').click();await page.locator('#pv-results h4').waitFor();check((await page.locator('#pv-results').textContent()).includes('Not estimable'),'Image-only evidence abstains from timing and capacity');
 await page.screenshot({path:dir+'/desktop.png',fullPage:true});
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No page overflow at ${width}px`);if(width===390)await page.screenshot({path:dir+'/mobile.png',fullPage:true});}
 // Generate a playable synthetic video locally and exercise the real decoder and cycle workflow.
 const bytes=await page.evaluate(async()=>{
   const canvas=document.createElement('canvas');canvas.width=384;canvas.height=216;const g=canvas.getContext('2d');
   const stream=canvas.captureStream(12),recorder=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks=[];
   const done=new Promise(resolve=>{recorder.ondataavailable=e=>chunks.push(e.data);recorder.onstop=resolve;});recorder.start();
   for(let i=0;i<20;i++){g.fillStyle='#182322';g.fillRect(0,0,384,216);g.fillStyle='#57cba5';g.fillRect(20+i*10,90,35,35);await new Promise(r=>setTimeout(r,80));}
   recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());return [...new Uint8Array(await new Blob(chunks,{type:'video/webm'}).arrayBuffer())];
 });
 writeFileSync(dir+'/synthetic.webm',Buffer.from(bytes));
 await page.setViewportSize({width:1280,height:1000});await page.locator('#pv-source-details summary').click();await page.locator('#pv-existing').selectOption('');
 await page.locator('#pv-file').setInputFiles(dir+'/synthetic.webm');await page.locator('#pv-match').filter({hasText:'ready'}).waitFor();
 await page.locator('#pv-source [name=task_ref]').selectOption(o.tasks[0].id);await page.locator('#pv-source [name=source_context]').fill('Synthetic video decoder test.');await page.locator('#pv-source [name=sampling]').fill('Synthetic short recording, not representative of a shift.');await page.locator('#pv-source button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#pv-source button[type=submit]').disabled);
 check(await page.locator('#pv-player video').count()===1,'Real local video decoding, including browser-recorded WebM');
 await page.locator('summary').filter({hasText:'Record a manual observation'}).click();
 for(const [a,b]of [[.1,.7],[.7,1.3]]){
   for(const [name,value]of Object.entries({title:'Synthetic accepted cycle',start_s:String(a),end_s:String(b),statement:'Complete synthetic operation visible.',limitations:'Generated media for software verification only.',review_note:'Same start event to next start, accepted synthetic output.'}))await page.locator(`#pv-manual [name=${name}]`).fill(value);
   await page.locator('#pv-manual [name=type]').selectOption('cycle');await page.locator('#pv-manual [name=complete]').check();await page.locator('#pv-manual button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#pv-manual [name=title]').value==='');
 }
 for(const [name,value]of Object.entries({robot_cycle_s:'10',intervention_s_per_cycle:'2',availability:'0.8',accepted_fraction:'0.9',hours:'8',demand:'1000',assumptions:'Hypothetical performance, to test in a pilot.'}))await page.locator(`#pv-sim [name=${name}]`).fill(value);
 await page.locator('#pv-sim button').click();await page.locator('#pv-results h4').filter({hasText:'Hypothetical capacity'}).waitFor();check((await page.locator('#pv-results').textContent()).includes('2 reviewed cycle'),'Manual complete video cycles form a separate observed baseline');
 await page.locator('#pv-save-sim').click();await page.locator('#pv-save-sim:disabled').waitFor();check(await page.locator('#pv-snapshots details').count()===1,'A dated capacity snapshot is saved and visible');
 const download=page.waitForEvent('download');await page.locator('#pv-export').click();const dl=await download;await dl.saveAs(dir+'/evidence-handoff.json');check(JSON.parse(readFileSync(dir+'/evidence-handoff.json','utf8')).records.some(r=>r.kind==='scenario'),'Private export includes evidence and capacity snapshot');
 await page.screenshot({path:dir+'/video-desktop.png',fullPage:true});await page.locator('#pv').scrollIntoViewIfNeeded();await page.screenshot({path:dir+'/preview.png'});check((await page.evaluate(()=>window.visionPolicyErrors)).length===0,'Local image/video and scripts work under the prepared app CSP');
 // Reloading forgets the local file while retaining the private source and reviewed record.
 await page.reload();await page.locator('#pv-existing option').nth(1).waitFor({state:'attached'});await page.locator('#pv-existing').selectOption({label:'operation-synthetic.jpg'});check(await page.locator('#pv-player img').count()===0,'Original media is not retained by the server');
 await page.locator('#pv-file').setInputFiles({name:'wrong.jpg',mimeType:'image/jpeg',buffer:Buffer.from('wrong source')});await page.locator('#pv-live').filter({hasText:'does not match'}).waitFor();check(await page.locator('#pv-player img').count()===0,'A different file cannot impersonate the registered source');
 await page.locator('#pv-file').setInputFiles(root+'server/test/fixtures/operation-synthetic.jpg');await page.locator('#pv-match').filter({hasText:'matches'}).waitFor();check(true,'Matching original can be reopened after reload');
 // A response which arrives after leaving the case must not populate a different view.
 let release;analysisScript=()=>new Promise(r=>release=r);await page.locator('#pv-capture').click();await page.locator('#pv-analysis [name=consent]').check();await page.locator('#pv-analysis button').click();await page.waitForFunction(()=>document.querySelector('#pv-live').textContent.includes('Analyzing'));
 while(provider.calls.length<2)await page.waitForTimeout(20);
 await page.locator('a[href="#planner"]').first().click();await page.locator('#pl-new').waitFor();release?.(mockAnswer({summary:'Late answer',observations:[],missing_measurements:[]}));await page.waitForTimeout(100);check(!(await page.locator('#db-panel').textContent()).includes('Late answer'),'Leaving a case discards late visual analysis');
 const fp=await login('free-vision@example.com');await go(fp,free.caseId);check(await fp.locator('.pl-locked').count()===1,'Free accounts see the established premium gate');check(await fp.locator('#pv-file').count()===0,'Locked accounts receive no evidence upload controls');
 await verifyOpenCV(page,{root,dir,check,go});
 check(errors.length===0,'No browser script errors');
 writeFileSync(dir+'/results.json',JSON.stringify({checks,errors,model_calls:provider.calls.length,synthetic:true},null,2));console.log(JSON.stringify({passed:checks.length,errors,shots:dir}));
}catch(e){writeFileSync(dir+'/failure.txt',String(e.stack));console.error(e);process.exitCode=1;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
