#!/usr/bin/env node
// Development browser run: local app/API, fictional inspection provider and cases.
// No real identity, model call, source write, supplier message or payment.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {setup} from '../server/test/helpers.js';
import {ownerWithCase,getCase} from '../server/test/planner-fixtures.js';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const out=process.argv.includes('--out')?resolve(process.argv[process.argv.indexOf('--out')+1]):join(tmpdir(),'integrator-selection-browser');mkdirSync(out,{recursive:true});
const email='selection-browser-development@example.com',ctx=await setup({plannerIntakeEnabled:true,internalAccessEmails:[email]}),owner=await ownerWithCase(ctx,email);
const uri='https://example.com/fictional-inspection';
const fictional={atlas:{snapshot:'2026-12-01',vocab:{territories:[{id:'france',label:'France'},{id:'spain',label:'Spain'}],platforms:[]},providers:[{id:'int_development',name:'Fictional inspection provider',display_name:'Fictional inspection provider',status:'humanoid',url:uri,sources:[uri],tags:{roles:['integration']},fields:{humanoid_platforms:'Not established',reviewed_at:'2026-12-01',limitations:'Fictional software-development example only.'},capabilities:[{id:'cap_development',task:'Inspection',tasks:['inspection'],task_status:'offered',service_territory:'France: explicit service offer',territories:['france'],statement:'Inspection software integration offered.',support:'Maintenance offered; contractual response not established',evidence_stage:'offered',source:{url:uri,locator:'Services'},checked_at:'2026-12-01'}]}]},evidence:{projects:[],exported_at:'2026-12-01'}};
const results=[],errors=[];const check=(v,text)=>{assert.ok(v,text);results.push(text);};
const policies=JSON.parse(readFileSync(join(root,'ops/security/csp-policy.json')));
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,base),chunks=[];for await(const c of req)chunks.push(c);
 if(u.pathname.startsWith('/v1/')){const r=await ctx.app(new Request(u,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}));res.writeHead(r.status,{...Object.fromEntries([...r.headers].filter(([k])=>k!=='set-cookie')),...(r.headers.getSetCookie().length?{'set-cookie':r.headers.getSetCookie()}:{})});res.end(Buffer.from(await r.arrayBuffer()));return;}
 let p=resolve(root,'.'+decodeURIComponent(u.pathname));if(!p.startsWith(root)){res.writeHead(404);res.end();return;}if(existsSync(p)&&statSync(p).isDirectory())p=join(p,'index.html');
 if(!existsSync(p)||!statSync(p).isFile()){res.writeHead(404);res.end();return;}
 const type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'}[extname(p)]||'application/octet-stream';res.writeHead(200,{'content-type':type,'content-security-policy':(u.pathname.startsWith('/app/')?policies.planner.policy:policies.general).replace('; upgrade-insecure-requests','')});res.end(readFileSync(p));
}catch(e){res.writeHead(500);res.end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://localhost:${server.address().port}`;ctx.config.allowedOrigins.push(base);ctx.config.appUrl=base+'/app/';
const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{});
const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
async function login(p,email){await ctx.app(new Request(base+'/v1/auth/magic-link',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({email})}));const token=/#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];await p.goto(base+'/app/#login='+token);await p.locator('#confirm-login-btn').click();await p.locator('#who').waitFor({state:'visible'});}
async function useKnowledge(p){await p.route('**/data/integrators/atlas.json',r=>r.fulfill({json:fictional.atlas}));await p.route('**/data/integrators/evidence.json',r=>r.fulfill({json:fictional.evidence}));}
async function prepare(p,kg='2'){const tool=p.locator('.is-tool');await tool.getByLabel('Task',{exact:true}).selectOption('inspection');await tool.getByLabel('Country or recorded service territory').fill('France');await tool.getByLabel('Handled load, kg (blank if unknown)').fill(kg);await tool.getByLabel('Operating environment',{exact:true}).selectOption('indoor');await tool.getByRole('button',{name:'Prepare a proposal',exact:true}).click();await tool.getByRole('heading',{name:'1 candidate for review',exact:true}).waitFor();return tool;}
try{
 await login(page,email);await useKnowledge(page);
 await page.goto(base+'/integrators/#integrator-selection');let tool=page.locator('.is-tool');const beforeImport=JSON.stringify((await getCase(ctx,owner)).body.items);
 await tool.getByLabel('Open a downloaded proposal',{exact:true}).setInputFiles({name:'corrupt.json',mimeType:'application/json',buffer:Buffer.from('{')});
 await tool.getByText('Proposal not opened:',{exact:false}).waitFor();check(JSON.stringify((await getCase(ctx,owner)).body.items)===beforeImport,'corrupt downloaded state is rejected without a native write');
 await tool.getByLabel('Open a downloaded proposal',{exact:true}).setInputFiles({name:'unsupported.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({contract_version:'unsupported'}))});
 await tool.getByText('Proposal not opened: This proposal version is not supported.',{exact:true}).waitFor();check(true,'unsupported saved state cannot supply catalogue evidence');
 tool=await prepare(page);
 check(await page.getByRole('link',{name:'Choose an integrator',exact:true}).isVisible(),'new selector is alongside the existing decision method');
 check(await tool.getByText('Fictional inspection provider',{exact:true}).isVisible(),'source-matched candidate rendered');
 check((await tool.innerText()).includes('Provider offering; delivery not established'),'offer attribution visible');
 for(const width of [1440,390,320]){await page.setViewportSize({width,height:1000});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`public page has no overflow at ${width}px`);await tool.screenshot({path:join(out,`public-selector-${width}.png`)});}
 await page.setViewportSize({width:1440,height:1000});await tool.getByRole('button',{name:'Continue in Planner',exact:true}).click();
 await page.getByText('An integrator comparison is ready in this browser session.',{exact:false}).waitFor();
 await page.locator(`a[href="#planner/${owner.caseId}/options"]`).click();await page.locator('#pl-integrator-selection .is-tool, #pl-integrator-selection.is-tool').waitFor();tool=page.locator('#pl-integrator-selection');await tool.getByRole('heading',{name:'1 candidate for review',exact:true}).waitFor();
 check((await getCase(ctx,owner)).body.items.filter(i=>i.kind==='option').length===0,'browser transfer does not write before confirmation');
 await tool.getByRole('checkbox').check();await tool.getByRole('button',{name:'Save proposal to this Planner case',exact:true}).click();await tool.getByRole('heading',{name:'Saved integrator proposals',exact:true}).waitFor();
 check((await getCase(ctx,owner)).body.items.filter(i=>i.kind==='option').length===2,'confirmation saves the review and evidence as native candidate options');
 await tool.getByRole('button',{name:'Reopen and check current evidence',exact:true}).click();await tool.getByRole('checkbox').check();await tool.getByRole('button',{name:'Save proposal to this Planner case',exact:true}).click();
 await tool.getByText('This proposal is already saved in this case. No duplicate was created.',{exact:true}).waitFor();
 check((await getCase(ctx,owner)).body.items.filter(i=>i.kind==='option').length===2,'repeat confirmation reconciles the saved signature');
 // Drop an acknowledgement after the real local API commits the draft.
 let acknowledgeCommit;const didCommit=new Promise(r=>acknowledgeCommit=r);
 tool=await prepare(page,'3');await page.route(`**/v1/planner/cases/${owner.caseId}/intake/draft`,async r=>{const response=await r.fetch();assert.equal(response.status(),200);acknowledgeCommit();await r.abort('failed');},{times:1});
 await tool.getByRole('checkbox').check();await tool.getByRole('button',{name:'Save proposal to this Planner case',exact:true}).click();
 await didCommit;check((await getCase(ctx,owner)).body.items.filter(i=>i.kind==='option').length===4,'interrupted acknowledgement occurs after the local transaction committed');
 await page.reload();tool=page.locator('#pl-integrator-selection');await tool.getByRole('heading',{name:'Saved integrator proposals',exact:true}).waitFor();
 tool=await prepare(page,'3');await tool.getByRole('checkbox').check();await tool.getByRole('button',{name:'Save proposal to this Planner case',exact:true}).click();await tool.getByText('This proposal is already saved in this case. No duplicate was created.',{exact:true}).waitFor();
 check((await getCase(ctx,owner)).body.items.filter(i=>i.kind==='option').length===4,'lost acknowledgement is reconciled after reload without another draft');
 // A fresh browser context has no transfer or pending local state.
 const fresh=await browser.newContext({storageState:await context.storageState(),viewport:{width:390,height:900}}),p2=await fresh.newPage();await useKnowledge(p2);await p2.goto(`${base}/app/#planner/${owner.caseId}/options`);await p2.getByRole('heading',{name:'Saved integrator proposals',exact:true}).waitFor();check(await p2.getByRole('button',{name:'Reopen and check current evidence',exact:true}).count()===2,'saved proposals reopen in another browser context');
 fictional.atlas.providers[0].capabilities[0].statement='Revised source scope for this fictional development case.';await p2.reload();await p2.getByRole('button',{name:'Reopen and check current evidence',exact:true}).first().click();await p2.getByText('Evidence or selection changed.',{exact:false}).waitFor();check(true,'changed source snapshot requires a fresh review');
 for(const width of [1440,390,320]){await p2.setViewportSize({width,height:1000});check(await p2.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Planner selector has no overflow at ${width}px`);await p2.locator('#pl-integrator-selection').screenshot({path:join(out,`planner-selector-${width}.png`)});}
 await p2.goto(base+'/app/#planner/case_notaccessible/options');await p2.getByRole('heading',{name:'Case not found',exact:true}).waitFor();check(await p2.locator('#pl-integrator-selection').count()===0,'inaccessible case exposes no selector or private draft');
 await fresh.close();
 // Reuse the ordinary new-case form; no second case system or auto-save.
 await page.goto(base+'/integrators/#integrator-selection');tool=await prepare(page);await tool.getByRole('button',{name:'Continue in Planner',exact:true}).click();await page.locator('#pl-new').waitFor();await page.locator('#pl-new input[name=name]').fill('Fictional new selection case');await page.locator('#pl-new button[type=submit]').click();await page.locator('#pl-integrator-selection').getByRole('heading',{name:'1 candidate for review',exact:true}).waitFor();check(!page.url().includes(owner.caseId),'a new case uses the existing create-case flow');
 check(errors.length===0,'no browser JavaScript errors');
 writeFileSync(join(out,'verification.json'),JSON.stringify({scope:'Fictional local software development run, not real installation or accepted pilot',checks:results,errors},null,2)+'\n');
 console.log(JSON.stringify({passed:results.length,out,errors}));
}catch(e){writeFileSync(join(out,'failure.json'),JSON.stringify({checks:results,errors,error:String(e),url:page.url(),status:await page.locator('.is-status').allTextContents(),options:(await getCase(ctx,owner)).body.items.filter(i=>i.kind==='option').length,overflow:await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,20).map(e=>({tag:e.tagName,class:e.className,text:e.textContent.slice(0,100),right:e.getBoundingClientRect().right})))},null,2));await page.screenshot({path:join(out,'failure.png'),fullPage:true});throw e;}finally{await browser.close();await new Promise(r=>server.close(r));await ctx.db.close?.();}
