// Real Chromium + canonical API/SQLite. Synthetic companies, generated PNG/WebM; no external mail, models or payment.
// NODE_PATH=/path/to/tooling/node_modules node tools/verify-planner-intake.mjs --shots <private-dir>
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync,mkdirSync,writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const serverRequire=createRequire(new URL('../server/package.json',import.meta.url));
const {Client}=serverRequire('@modelcontextprotocol/sdk/client/index.js');
const {StreamableHTTPClientTransport}=serverRequire('@modelcontextprotocol/sdk/client/streamableHttp.js');
import { setup,sendWebhook,subscriptionEvent } from '../server/test/helpers.js';
import { FIXTURES,ownerWithCase } from '../server/test/planner-fixtures.js';
import { createApp } from '../server/src/app.js';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=process.argv.includes('--shots')?process.argv[process.argv.indexOf('--shots')+1]:'/private/tmp/planner-intake-browser';mkdirSync(dir,{recursive:true});
const ctx=await setup({plannerIntakeEnabled:true});
const o=await ownerWithCase(ctx,'integration-browser@example.com',FIXTURES.healthcare);
await sendWebhook(ctx,subscriptionEvent({accountId:o.accountId}));
let app;
const server=createServer(async(req,res)=>{
 try{
 const chunks=[];for await(const b of req)chunks.push(b);
 const url=new URL(req.url,base);
 if((url.pathname.startsWith('/v1/') || url.pathname.startsWith('/mcp') || url.pathname.startsWith('/.well-known/oauth-'))){const r=await app(new Request(url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}));res.writeHead(r.status,{...Object.fromEntries([...r.headers].filter(([k])=>k!=='set-cookie')),...(r.headers.getSetCookie().length?{'set-cookie':r.headers.getSetCookie()}:{})});res.end(Buffer.from(await r.arrayBuffer()));return;}
 const f=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!['index.html','premium.js'].includes(f)){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});res.end(readFileSync(root+'server/public/'+f));
 }catch(e){res.writeHead(500);res.end(e.message);}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://localhost:${server.address().port}`;
ctx.config.allowedOrigins=[base];ctx.config.appUrl=base+'/';ctx.config.mcpOAuthResource=base+'/mcp/planner';
app=createApp({db:ctx.db,config:ctx.config,gateway:ctx.gateway,mailer:ctx.mailer,clock:()=>ctx.now(),log:{error(){}},fetchPublic:async()=>new Response('not found',{status:404})});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});const page=await browser.newPage({viewport:{width:1280,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));const checks=[];const check=(ok,name)=>{assert.ok(ok,name);checks.push(name);console.log('PASS '+name);};
page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(15000);
try{
 await app(new Request(base+'/v1/auth/magic-link',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({email:'integration-browser@example.com'})}));
 const token=/#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];await page.goto(base+'/#login='+token);await page.locator('#confirm-login-btn').click();await page.waitForFunction(()=>!document.querySelector('#who').hidden);
 ctx.config.plannerIntakeEnabled=false;
 await page.goto(base+'/#planner');await page.locator('#pl-new').waitFor();
 check(await page.locator('#pl-new [name=planning_role]').count()===0,'New client fields wait for the backend capability');
 const creating=page.waitForRequest(r=>r.method()==='POST'&&r.url()===base+'/v1/planner/cases');
 await page.locator('#pl-new [name=name]').fill('Compatible project during rollout');await page.locator('#pl-new button').click();
 const legacyBody=(await creating).postDataJSON();await page.waitForURL('**/#planner/case_*/context');
 check(legacyBody.context===undefined,'Project creation keeps the legacy contract before activation');
 ctx.config.plannerIntakeEnabled=true;await page.reload();
 await page.goto(base+'/#planner');await page.locator('#pl-new').waitFor();
 await page.locator('#pl-new [name=name]').fill('Inspection for client Example B');await page.locator('#pl-new [name=client]').fill('Example Client B');await page.locator('#pl-new [name=planning_role]').selectOption('integrator');await page.locator('#pl-new [name=planning_organisation]').fill('Example Integration');await page.locator('#pl-new button').click();await page.locator('#q-planning_role').waitFor();
 check(await page.locator('#q-company_name').inputValue()==='Example Client B','Create project for a client with integrator identity');
 check(await page.locator('#q-planning_organisation').inputValue()==='Example Integration','Integrator and deployment client remain distinct');
 const clientProject=/#planner\/(case_[A-Za-z0-9_-]+)/.exec(page.url())[1];
 const current=await(await ctx.call('GET',`/v1/planner/cases/${clientProject}`,{token:o.session})).json();
 await ctx.call('POST',`/v1/planner/cases/${clientProject}/intake/draft`,{token:o.session,body:{revision:current.case.revision,operation_id:'browser_external_refresh',source_note:'Synthetic external preparation',context:{project_lead:'Externally prepared brief'}}});
 await page.locator('#pl-refresh-agent').click();await page.waitForFunction(()=>document.querySelector('#q-project_lead')?.value==='Externally prepared brief');
 check(true,'Open form refreshes the externally prepared canonical project');
 // Browser OAuth consent, real MCP client and the same project viewed by its owner.
 const formPost = async (path, body) => app(new Request(base+path,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body)}));
 const registered=await(await app(new Request(base+'/v1/mcp-oauth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({client_name:'Synthetic browser agent',redirect_uris:[base+'/oauth-callback']})}))).json();
 const verifier='q'.repeat(50),challenge=createHash('sha256').update(verifier).digest('base64url');
 const authParams={client_id:registered.client_id,redirect_uri:base+'/oauth-callback',response_type:'code',resource:ctx.config.mcpOAuthResource,scope:'planner:read planner:write planner:media planner:request',state:'browser-test',code_challenge:challenge,code_challenge_method:'S256'};
 const auth=await app(new Request(base+'/v1/mcp-oauth/authorize?'+new URLSearchParams(authParams)));
 await page.route(base+'/oauth-callback?**',route=>route.fulfill({status:200,contentType:'text/html',body:'<p>Agent connected</p>'}));
 await page.locator('#signout').click();await page.waitForFunction(()=>document.querySelector('#who').hidden);
 await page.goto(auth.headers.get('location'));await page.waitForFunction(()=>document.querySelector('#db-panel')?.textContent.includes('Sign in above'));check(true,'OAuth consent requires the owner to sign in');
 await page.locator('#email').fill('integration-browser@example.com');await page.locator('#signin-form button').click();
 await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('Check your email'));
 const oauthLogin=/#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];await page.goto(base+'/?oauth-signin=1#login='+oauthLogin);await page.locator('#confirm-login-btn').click();await page.locator('#oauth-consent').waitFor();
 check(page.url().includes('#oauth/'),'Magic-link sign-in returns to the pending OAuth consent');
 check(await page.locator('#oauth-consent [name=scope]:checked').count()===1,'OAuth defaults to project read access; write, media and request need selection');
 await page.locator('#oauth-consent [name=case_id]').selectOption(o.caseId);
 for(const scope of ['planner:write','planner:media','planner:request']) await page.locator(`#oauth-consent [value="${scope}"]`).check();
 await page.setViewportSize({width:390,height:844});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'OAuth project consent fits mobile width');
 await page.screenshot({path:dir+'/oauth-consent.png',fullPage:true});
 await page.locator('#oauth-consent [type=submit]').click();await page.waitForURL('**/oauth-callback?**');
 const callback=new URL(page.url());check(callback.searchParams.get('state')==='browser-test','Browser OAuth returns the exact state to the registered callback');
 const exchange=await formPost('/v1/mcp-oauth/token',{grant_type:'authorization_code',client_id:registered.client_id,redirect_uri:base+'/oauth-callback',resource:ctx.config.mcpOAuthResource,code:callback.searchParams.get('code'),code_verifier:verifier});assert.equal(exchange.status,200,await exchange.clone().text());const oauth=await exchange.json();
 const agent=new Client({name:'browser-planning-agent',version:'1'});await agent.connect(new StreamableHTTPClientTransport(new URL(ctx.config.mcpOAuthResource),{requestInit:{headers:{authorization:'Bearer '+oauth.access_token}}}));
 const agentTool=async(name,args)=>{const r=await agent.callTool({name,arguments:{case_id:o.caseId,...args}});assert.equal(Boolean(r.isError),false,JSON.stringify(r));return JSON.parse(r.content[0].text);};
 const beforeAgent=await(await ctx.call('GET',`/v1/planner/cases/${o.caseId}`,{token:o.session})).json();
 await agentTool('edit_deployment_plan',{changes_json:JSON.stringify({revision:beforeAgent.case.revision,operation_id:'browser_oauth_edit',source_note:'Synthetic user-authorised browser test',context:{project_lead:'OAuth browser lead'}})});
 check(true,'OAuth MCP client fills the selected client project');
 await page.goto(base+`/#planner/${o.caseId}/context`);await page.locator('#pl-media-form').waitFor();
 check(await page.locator('#q-project_lead').inputValue()==='OAuth browser lead','Owner sees the form filled by the connected agent');

 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;const g=c.getContext('2d');g.fillStyle='#146';g.fillRect(0,0,64,64);return c.toDataURL('image/png').split(',')[1];});
 writeFileSync(dir+'/synthetic.png',Buffer.from(png,'base64'));
 const video=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=128;c.height=72;const g=c.getContext('2d'),stream=c.captureStream(10),r=new MediaRecorder(stream,{mimeType:'video/webm'}),parts=[];const done=new Promise(resolve=>{r.ondataavailable=e=>parts.push(e.data);r.onstop=resolve;});r.start();for(let i=0;i<8;i++){g.fillStyle='#123';g.fillRect(0,0,128,72);g.fillStyle='#5c9';g.fillRect(i*10,20,20,20);await new Promise(r=>setTimeout(r,90));}r.stop();await done;stream.getTracks().forEach(t=>t.stop());return [...new Uint8Array(await new Blob(parts,{type:'video/webm'}).arrayBuffer())];});
 writeFileSync(dir+'/synthetic.webm',Buffer.from(video));
 for(const name of ['synthetic.png','synthetic.webm']){
  const original=readFileSync(dir+'/'+name),info=await agentTool('begin_deployment_media',{operation_id:'oauth_'+name.replace('.','_'),filename:'agent-'+name,mime:name.endsWith('png')?'image/png':'video/webm',bytes:original.length,sha256:createHash('sha256').update(original).digest('hex'),task_ref:beforeAgent.items.find(i=>i.kind==='task').id,source_note:'Synthetic original provided by the test user'});
  for(let offset=0,seq=0;offset<original.length;offset+=info.chunk_bytes,seq++)await agentTool('upload_deployment_media_chunk',{media_id:info.media_id,seq,data_base64:original.subarray(offset,offset+info.chunk_bytes).toString('base64')});
  const state=await(await ctx.call('GET',`/v1/planner/cases/${o.caseId}`,{token:o.session})).json();await agentTool('complete_deployment_media',{media_id:info.media_id,revision:state.case.revision});
  check(true,'OAuth agent uploads original '+name);
  await page.reload();await page.locator('#pl-media-form').waitFor();
  await page.locator('#pl-media-form [name=media_file]').setInputFiles(dir+'/'+name);await page.locator('#pl-media-form [name=source_note]').fill('Synthetic software test, generated today; no industrial measurement.');await page.locator('#pl-media-form [name=consent]').check();await page.locator('#pl-media-form button').click();await page.waitForFunction(name=>document.querySelector('#pl-media-panel')?.textContent.includes(name)&&document.querySelector('#pl-media-form button')?.disabled===false,name);
  check(true,'Browser uploads original '+name);
 }
 const stored=(await(await ctx.call('GET',`/v1/planner/cases/${o.caseId}`,{token:o.session})).json()).media;
 check(stored.length===4,'Browser and agent originals persist in the canonical project');
 for(const m of stored){const response=await ctx.call('GET',`/v1/planner/cases/${o.caseId}/intake/media/${m.id}`,{token:o.session});const original=readFileSync(dir+'/'+m.filename.replace(/^agent-/,''));check(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex')===createHash('sha256').update(original).digest('hex'),'Stored bytes match '+m.filename);}
 await page.reload();await page.locator('#pl-media-panel').waitFor();check((await page.locator('#pl-media-panel').textContent()).includes('synthetic.webm'),'Attachments survive a page reload');
 await page.screenshot({path:dir+'/desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No mobile horizontal overflow');await page.screenshot({path:dir+'/mobile.png',fullPage:true});
 await ctx.call('POST','/v1/api-keys',{token:o.session,body:{label:'Synthetic browser connector'}});
 await page.goto(base+`/#planner/${o.caseId}/export`);await page.locator('#pl-grant').waitFor();
 for(const name of ['write','media','request'])await page.locator(`#pl-grant [name=${name}]`).check();
 await page.locator('#pl-grant button').click();await page.waitForFunction(()=>['write','media','request'].every(s=>document.querySelector('#pl-grants .ord-list')?.textContent.includes(s)));
 check(true,'Owner grants draft, media and report request permissions through the UI');
 check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Agent access controls fit mobile width');
 await page.goto(base+`/#planner/${o.caseId}/diagnostic`);await page.locator('#pl-diag-start').click();await page.locator('#pl-diag-submit').waitFor();await page.locator('#pl-diag-submit input[type=checkbox]').check();await page.locator('#pl-diag-submit button').click();await page.waitForFunction(()=>document.querySelector('#db-panel')?.textContent.includes('submitted'));
 const agentReadiness=await agentTool('prepare_deployment_report',{});check(agentReadiness.request?.status==='submitted','Connected OAuth agent sees the submitted report request');await agent.close();
 const request=await ctx.db.prepare('SELECT * FROM report_requests WHERE case_id=?').bind(o.caseId).first();check(request.status==='submitted','UI submits the report request with the same project');
 const frozen=await ctx.db.prepare('SELECT * FROM report_request_revisions WHERE request_id=? AND revision=?').bind(request.id,request.revision).first();check(Object.values(frozen).some(v=>typeof v==='string'&&v.includes('synthetic.png')&&v.includes('synthetic.webm')),'Submitted revision freezes photo and video references');
 check((await ctx.db.prepare('SELECT COUNT(*) AS n FROM report_orders').first()).n===0,'Report request creates no order or charge');
 check(errors.length===0,'No browser script errors');await page.screenshot({path:dir+'/requested.png',fullPage:true});
 writeFileSync(dir+'/result.json',JSON.stringify({passed:checks.length,checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
}catch(e){console.error(JSON.stringify({errors,url:page.url(),panel:await page.locator('#db-panel').textContent()},null,2));await page.screenshot({path:dir+'/failure.png',fullPage:true});throw e;}finally{await browser.close();await new Promise(r=>server.close(r));}
