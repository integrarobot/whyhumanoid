#!/usr/bin/env node
// Local, fictional Planner preview. No production service, external mail, supplier, model or D1 connection.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {setup} from '../server/test/helpers.js';
import {ownerWithCase} from '../server/test/planner-fixtures.js';
import {createApp} from '../server/src/app.js';
import {createScriptedProvider,mockAnswer} from '../server/src/planner/assistant/provider.js';
import {ASSISTANT_DEFAULTS} from '../server/src/planner/assistant/budget.js';

const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2),serve=args.includes('--serve');
const dir=args.includes('--shots')?args[args.indexOf('--shots')+1]:'/private/tmp/whyhumanoid-current-process-preview';
mkdirSync(dir,{recursive:true});
const email='current-process@example.com',freeEmail='free-current-process@example.com';
const ctx=await setup({internalAccessEmails:[email],plannerVisionEnabled:true});
const owner=await ownerWithCase(ctx,email),free=await ownerWithCase(ctx,freeEmail);
const provider=createScriptedProvider(()=>mockAnswer({summary:'Unused fictional response.',observations:[],missing_measurements:[]}));
const csp=JSON.parse(readFileSync(root+'ops/security/csp-policy.json','utf8')).planner.policy.replace('; upgrade-insecure-requests','');
const files=new Set(['index.html','premium.js','assets/planner-current-process.js','assets/planner-opencv.js','assets/planner-opencv-worker.js','assets/vendor/opencv/4.13.0/opencv.js','assets/vendor/opencv/4.13.0/opencv.wasm']);
let app,base;
async function loginToken(address){
  await app(new Request(base+'/v1/auth/magic-link',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({email:address})}));
  return /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
}
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,base);
    if(url.pathname==='/__preview__/start'&&serve){
      const token=await loginToken(email);
      res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':csp});
      res.end(`<!doctype html><meta charset="utf-8"><title>Fictional current-process preview</title><h1>Fictional Planner preview</h1><p>Local test account and synthetic source only. No customer data or external email.</p><ol><li><a href="/?current-process=1#login=${encodeURIComponent(token)}">Sign in to the fictional local account and confirm</a></li><li><a href="/?current-process=1#planner/${owner.caseId}/evidence">Open Operation evidence and the current-process draft</a></li></ol><p>The draft only prepares source notes. It does not measure work or validate a robot.</p>`);return;
    }
    if(url.pathname.startsWith('/v1/')){
      const chunks=[];for await(const c of req)chunks.push(c);
      const r=await app(new Request(url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}));
      res.writeHead(r.status,{...Object.fromEntries([...r.headers].filter(([k])=>k!=='set-cookie')),...(r.headers.getSetCookie().length?{'set-cookie':r.headers.getSetCookie()}:{})});
      res.end(Buffer.from(await r.arrayBuffer()));return;
    }
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!files.has(file)){res.writeHead(404);res.end();return;}
    let bytes=readFileSync(root+(file.startsWith('assets/')?'':'server/public/')+file);
    if(file==='index.html'&&url.searchParams.get('current-process')==='1')bytes=Buffer.from(bytes.toString().replace('<meta charset="utf-8">','<meta charset="utf-8"><meta name="wh-preview" content="current-process">'));
    res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.wasm')?'application/wasm':'text/html; charset=utf-8','content-security-policy':csp,'cache-control':'no-store'});res.end(bytes);
  }catch(e){res.writeHead(500);res.end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://localhost:${server.address().port}`;
app=createApp({db:ctx.db,config:{...ctx.config,premiumUrl:base+'/',appUrl:base+'/',allowedOrigins:[base],plannerVisionEnabled:true,plannerAssistant:{...ASSISTANT_DEFAULTS,enabled:true}},gateway:ctx.gateway,mailer:ctx.mailer,clock:()=>ctx.now(),log:{error(){}},assistantProvider:provider});
const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{});
const checks=[],errors=[],external=[];
const check=(value,label)=>{assert.ok(value,label);checks.push(label);};
const evidenceCount=async()=>Number((await ctx.db.prepare("SELECT COUNT(*) AS n FROM planner_vision_records WHERE deleted_at IS NULL").first()).n);
async function login(address){
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{if(new URL(route.request().url()).origin!==base){external.push(route.request().url());return route.abort();}return route.continue();});
  await page.goto(base+'/?current-process=1#login='+await loginToken(address));
  await page.locator('#confirm-login-btn').click();await page.waitForFunction(()=>!document.getElementById('who').hidden);return page;
}
async function go(page,id=owner.caseId,preview=true){await page.goto(`${base}/${preview?'?current-process=1':''}#planner/${id}/evidence`);await page.locator('#pv-work:not([hidden]),.pl-locked').waitFor();}
try{
  const page=await login(email);await go(page);
  const host=page.locator('#pv-current-process');await host.waitFor();
  check(await page.locator('#pv-source #pv-current-process').count()===0,'Draft is outside the source form; original registration control is preserved');
  await host.getByRole('button',{name:'Replace draft with fictional example',exact:true}).click();
  check(await evidenceCount()===0&&provider.calls.length===0,'Loading the fictional example saves nothing and calls no model');
  await host.getByRole('button',{name:'Apply to unsaved source form',exact:true}).click();
  check(await page.locator('#pv-source [name=source_context]').inputValue()==='','Authorisation is required before applying');
  await host.locator('[name=authorised]').check();
  await host.getByRole('button',{name:'Apply to unsaved source form',exact:true}).click();
  const notes=await page.locator('#pv-source [name=source_context]').inputValue();
  const sampling=await page.locator('#pv-source [name=sampling]').inputValue();
  check(notes.includes('FICTIONAL EXAMPLE')&&notes.includes('Owner-reported / declared')&&notes.includes('Human help point'),'Normal run, exception, declared provenance and help point transfer explicitly');
  check(sampling.includes('criterion to check, not an accepted robot result')&&sampling.includes('still to be shown; not demonstrated'),'Human acceptance criterion stays separate from a robot result or pilot');
  check(sampling.includes('timing, rates, forces and robot performance'),'Unmeasured values remain explicit');
  check(await evidenceCount()===0&&provider.calls.length===0,'Applying only copies unsaved notes; no records or model calls');
  await host.locator('[name=help_point]').fill('Fictional modified help note.');
  await host.getByRole('button',{name:'Apply to unsaved source form',exact:true}).click();
  await host.getByRole('button',{name:'Cancel',exact:true}).click();
  check(await page.locator('#pv-source [name=source_context]').inputValue()===notes,'Cancelling replacement preserves existing unsaved source notes');
  await host.locator('[name=help_point]').fill('<b>literal plain text</b>');
  await host.getByText('Preview the two source notes (plain text)',{exact:true}).click();
  check((await host.locator('pre').first().textContent()).includes('<b>literal plain text</b>')&&await host.locator('pre b').count()===0,'Typed markup remains plain text');
  await host.locator('[name=help_point]').fill('When the part is outside the pickup position, a person repositions it.');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:1000});
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No horizontal overflow at ${width}px`);
    await host.evaluate(el=>window.scrollTo(0,el.getBoundingClientRect().top+scrollY-160));await page.screenshot({path:`${dir}/baseline-${width}.png`});
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('#pv-file').setInputFiles(root+'server/test/fixtures/operation-synthetic.jpg');
  await page.locator('#pv-match').filter({hasText:'ready'}).waitFor();
  await page.locator('#pv-source [name=task_ref]').selectOption(owner.tasks[0].id);
  check(await page.locator('#pv-source [name=source_context]').inputValue()===notes,'Choosing a local source preserves prepared baseline notes');
  await page.locator('#pv-source button[type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('#pv-source button[type=submit]').disabled);
  check(await evidenceCount()===1,'Only explicit existing source registration creates one local metadata record');
  const row=await ctx.db.prepare("SELECT kind,data_json FROM planner_vision_records WHERE deleted_at IS NULL").first();
  const data=JSON.parse(row.data_json);check(row.kind==='media'&&data.source_context===notes&&data.sampling===sampling,'Existing evidence record durably retains both source notes without new schema');
  check(Number((await ctx.db.prepare("SELECT COUNT(*) AS n FROM planner_vision_records WHERE kind='observation'").first()).n)===0,'No invented observation or accepted cycle is created');
  const download=page.waitForEvent('download');await page.locator('#pv-export').click();const dl=await download;await dl.saveAs(dir+'/fictional-evidence-handoff.json');
  check(JSON.parse(readFileSync(dir+'/fictional-evidence-handoff.json')).records.some(r=>r.kind==='media'&&r.data.sampling===sampling),'Existing evidence export carries the provenance, criterion and limits');
  await page.locator('#pv-source-details summary').first().click();
  await host.locator('[name=help_point]').fill('Updated fictional help note after source registration.');
  await host.getByRole('button',{name:'Apply to unsaved source form',exact:true}).click();
  await host.getByRole('button',{name:'Replace unsaved source text',exact:true}).click();
  check(await page.locator('#pv-source [name=source_context]').inputValue()===notes&&await evidenceCount()===1,'Saved source cannot be overwritten by the draft helper');
  await go(page,owner.caseId,false);check(await page.locator('#pv-current-process').count()===0,'Standard app entry has no prototype flag or baseline UI');
  const fp=await login(freeEmail);await go(fp,free.caseId);check(await fp.locator('.pl-locked').count()===1&&await fp.locator('#pv-current-process').count()===0,'Existing Planner access gate is preserved for a free account');
  check(provider.calls.length===0,'Entire baseline flow sends no model request');
  check(!external.some(u=>/dimenso/i.test(u)),'No Dimenso connection');check(errors.length===0,'No browser script errors');
  const result={passed:checks.length,checks,errors,model_calls:provider.calls.length,synthetic:true,local_only:true,production_write:false,preview_url:serve?base+'/__preview__/start':null};
  writeFileSync(dir+'/results.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(e){writeFileSync(dir+'/failure.txt',String(e.stack));console.error(e);process.exitCode=1;}
finally{
  await browser.close();
  if(!serve||process.exitCode){server.closeAllConnections();await new Promise(r=>server.close(r));}
  else console.log('Fictional local preview remains available at '+base+'/__preview__/start');
}
