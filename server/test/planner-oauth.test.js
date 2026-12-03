import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setup,sendWebhook,subscriptionEvent} from './helpers.js';
import {ownerWithCase,FIXTURES,getCase} from './planner-fixtures.js';
import {auth} from '@modelcontextprotocol/sdk/client/auth.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const resource='https://api.test/mcp/planner',prefix='/v1/mcp-oauth';
const challenge=v=>createHash('sha256').update(v).digest('base64url');
async function fixture(scope='planner:read planner:write planner:media planner:request'){
 const ctx=await setup({plannerIntakeEnabled:true,mcpOAuthResource:resource});const o=await ownerWithCase(ctx,'oauth-integrator@example.com',FIXTURES.healthcare);await sendWebhook(ctx,subscriptionEvent({accountId:o.accountId}));
 const call=async(method,path,body,token)=>ctx.call(method,path,{body,token});
 const registered=await call('POST',prefix+'/register',{client_name:'Synthetic MCP client',redirect_uris:['https://client.example.com/callback'],token_endpoint_auth_method:'none'});assert.equal(registered.status,201);const client=await registered.json();
 const verifier='a'.repeat(50),params={client_id:client.client_id,redirect_uri:client.redirect_uris[0],response_type:'code',scope,resource,state:'test-state',code_challenge:challenge(verifier),code_challenge_method:'S256'};
 const begin=await call('GET',prefix+'/authorize?'+new URLSearchParams(params));assert.equal(begin.status,302,await begin.clone().text());const id=begin.headers.get('location').split('#oauth/')[1];
 const form=(suffix,b)=>ctx.call('POST',prefix+suffix,{body:new URLSearchParams(b).toString(),headers:{'content-type':'application/x-www-form-urlencoded'}});
 const consent=async(over={})=>{const r=await call('POST',prefix+'/consent/'+id,{allow:true,case_id:o.caseId,scopes:scope.split(' '),...over},o.session);assert.equal(r.status,200,await r.clone().text());return new URL((await r.json()).redirect);};
 const exchange=code=>form('/token',{grant_type:'authorization_code',client_id:client.client_id,redirect_uri:params.redirect_uri,code,code_verifier:verifier,resource});
 return {ctx,o,client,params,id,call,form,consent,exchange};
}
async function connected(f,token){const client=new Client({name:'oauth-fixture',version:'1'});await client.connect(new StreamableHTTPClientTransport(new URL(resource),{fetch:(url,init={})=>f.ctx.call(init.method||'GET',new URL(url).pathname,{body:init.body,headers:{...Object.fromEntries(new Headers(init.headers)),authorization:'Bearer '+token}})}));return client;}
test('OAuth discovery, one-project consent and real MCP edit retain private boundaries',async()=>{
 const f=await fixture();const {ctx,o}=f;
 const unauthorized=await ctx.call('POST','/mcp/planner',{body:{}});assert.equal(unauthorized.status,401);assert.match(unauthorized.headers.get('www-authenticate'),/oauth-protected-resource\/mcp\/planner/);
 const metadata=await(await ctx.call('GET','/.well-known/oauth-authorization-server')).json();assert.deepEqual(metadata.code_challenge_methods_supported,['S256']);
 const denied=await ctx.call('GET',prefix+'/consent/'+f.id);assert.equal(denied.status,401);
 const view=await(await f.call('GET',prefix+'/consent/'+f.id,undefined,o.session)).json();assert.ok(view.cases.some(c=>c.id===o.caseId));
 const redirect=await f.consent();assert.equal(redirect.searchParams.get('state'),'test-state');
 const issued=await f.exchange(redirect.searchParams.get('code'));assert.equal(issued.status,200,await issued.clone().text());const tokens=await issued.json();
 assert.equal((await f.exchange(redirect.searchParams.get('code'))).status,400,'code cannot be replayed');
 assert.equal((await ctx.call('GET','/v1/me',{token:tokens.access_token})).status,401,'audience excludes unrelated APIs');
 assert.equal((await ctx.call('POST','/mcp',{token:tokens.access_token,body:{}})).status,401,'catalogue endpoint is a different resource');
 const client=await connected(f,tokens.access_token);const tools=(await client.listTools()).tools.map(t=>t.name);assert.ok(tools.includes('edit_deployment_plan'));assert.ok(tools.includes('request_deployment_report'));
 const categories=await client.callTool({name:'list_categories',arguments:{}});assert.equal(JSON.parse(categories.content[0].text).scope,'public','project consent does not inherit premium catalogue scope');
 const current=(await getCase(ctx,o)).body;const saved=await client.callTool({name:'edit_deployment_plan',arguments:{case_id:o.caseId,changes_json:JSON.stringify({revision:current.case.revision,operation_id:'oauth_edit_0001',source_note:'Synthetic authorised project',context:{project_lead:'OAuth lead'}})}});assert.equal(saved.isError,undefined);
 const other=await ownerWithCase(ctx,'oauth-integrator@example.com',FIXTURES.noRobots);
 // Even granting the token another case in the store cannot broaden its OAuth consent.
 const h=createHash('sha256').update(tokens.access_token).digest('hex');await ctx.db.prepare("INSERT INTO planner_grants(id,case_id,account_id,credential_id,scope,created_at) VALUES('pg_extra',?,?,?,'planner:read',?)").bind(other.caseId,o.accountId,h,ctx.now()).run();
 const forbidden=await client.callTool({name:'edit_deployment_plan',arguments:{case_id:other.caseId,changes_json:'{}'}});assert.equal(forbidden.isError,true);
 await client.close();
});
test('OAuth PKCE, redirect, resource, consent and registration errors never mint credentials',async()=>{
 const f=await fixture();const code=(await f.consent()).searchParams.get('code');const normal={grant_type:'authorization_code',client_id:f.client.client_id,redirect_uri:f.params.redirect_uri,code,code_verifier:'a'.repeat(50),resource};
 for(const change of [{code_verifier:'b'.repeat(50)},{resource:'https://evil.example.com/mcp'},{redirect_uri:'https://evil.example.com/callback'},{client_id:'moc_wrong'}])assert.equal((await f.form('/token',{...normal,...change})).status,400);
 assert.equal((await f.form('/token',normal)).status,200,'failed validations never consume a valid code');
 for(const url of ['http://evil.example.com/cb','https://user:pass@client.example.com/cb','https://client.example.com/cb#fragment'])assert.equal((await f.call('POST',prefix+'/register',{redirect_uris:[url]})).status,400);
 const foreign=await ownerWithCase(f.ctx,'other-oauth@example.com',FIXTURES.noRobots);
 const next=await fixture();assert.equal((await next.call('POST',prefix+'/consent/'+next.id,{allow:true,case_id:foreign.caseId,scopes:['planner:read']},next.o.session)).status,404);
 const denied=await fixture('planner:read');const redirect=await denied.consent({allow:false});assert.equal(redirect.searchParams.get('error'),'access_denied');assert.equal(redirect.searchParams.has('code'),false);
});
test('OAuth refresh rotates credentials, retains quotas and stops on owner revocation or flag off',async()=>{
 const f=await fixture();const t=await(await f.exchange((await f.consent()).searchParams.get('code'))).json();
 const refresh=token=>f.form('/token',{grant_type:'refresh_token',client_id:f.client.client_id,resource,refresh_token:token});
 const r=await refresh(t.refresh_token);assert.equal(r.status,200,await r.clone().text());const next=await r.json();assert.notEqual(next.access_token,t.access_token);
 assert.equal((await refresh(t.refresh_token)).status,400);assert.equal((await f.ctx.call('POST','/mcp/planner',{token:t.access_token,body:{}})).status,401);
 const rows=(await f.ctx.db.prepare('SELECT meter_id FROM mcp_oauth_tokens').all()).results;assert.equal(new Set(rows.map(r=>r.meter_id)).size,1,'refresh does not reset request budget');
 const hash=createHash('sha256').update(next.access_token).digest('hex');const grant=await f.ctx.db.prepare('SELECT id FROM planner_grants WHERE credential_id=?').bind(hash).first();
 await f.ctx.call('POST',`/v1/planner/cases/${f.o.caseId}/grants/${grant.id}/revoke`,{token:f.o.session,body:{}});
 assert.equal((await refresh(next.refresh_token)).status,400);assert.equal((await f.ctx.call('POST','/mcp/planner',{token:next.access_token,body:{}})).status,401);
 const g=await fixture();const token=await(await g.exchange((await g.consent()).searchParams.get('code'))).json();g.ctx.config.plannerIntakeEnabled=false;
 assert.equal((await g.ctx.call('POST','/mcp/planner',{token:token.access_token,body:{}})).status,401);
 assert.equal((await g.ctx.call('GET','/.well-known/oauth-authorization-server')).status,503);
});

test('official MCP SDK discovers OAuth, registers, authorizes with PKCE and refreshes without custom state',async()=>{
 const ctx=await setup({plannerIntakeEnabled:true,mcpOAuthResource:resource});const o=await ownerWithCase(ctx,'sdk-oauth@example.com',FIXTURES.healthcare);await sendWebhook(ctx,subscriptionEvent({accountId:o.accountId}));
 let info,tokens,verifier,authorization;
 const provider={redirectUrl:'https://sdk-client.example.com/callback',clientMetadata:{client_name:'Official SDK fixture',redirect_uris:['https://sdk-client.example.com/callback'],token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],response_types:['code']},clientInformation:()=>info,saveClientInformation:x=>{info=x;},tokens:()=>tokens,saveTokens:x=>{tokens=x;},codeVerifier:()=>verifier,saveCodeVerifier:x=>{verifier=x;},redirectToAuthorization:x=>{authorization=x;}};
 const fetchFn=(url,init={})=>ctx.call(init.method||'GET',new URL(url).pathname+new URL(url).search,{body:init.body instanceof URLSearchParams?init.body.toString():init.body,headers:Object.fromEntries(new Headers(init.headers))});
 assert.equal(await auth(provider,{serverUrl:resource,fetchFn}),'REDIRECT');assert.ok(info.client_id);assert.equal(authorization.searchParams.has('state'),false,'PKCE-only SDK clients need no custom state hook');
 const begun=await fetchFn(authorization);assert.equal(begun.status,302,await begun.clone().text());const id=begun.headers.get('location').split('#oauth/')[1];
 const consent=await ctx.call('POST',prefix+'/consent/'+id,{token:o.session,body:{allow:true,case_id:o.caseId,scopes:['planner:read','planner:write','planner:media','planner:request']}});assert.equal(consent.status,200,await consent.clone().text());const code=new URL((await consent.json()).redirect).searchParams.get('code');
 assert.equal(await auth(provider,{serverUrl:resource,fetchFn,authorizationCode:code}),'AUTHORIZED');assert.ok(tokens.access_token&&tokens.refresh_token);
 const old=tokens.access_token;assert.equal(await auth(provider,{serverUrl:resource,fetchFn}),'AUTHORIZED');assert.notEqual(tokens.access_token,old);
 const client=await connected({ctx},tokens.access_token);assert.ok((await client.listTools()).tools.some(t=>t.name==='edit_deployment_plan'));await client.close();
});

test('OAuth refresh preserves draft retry identity and an in-progress media reservation',async()=>{
 const f=await fixture();let tokens=await(await f.exchange((await f.consent()).searchParams.get('code'))).json();let client=await connected(f,tokens.access_token);
 const call=async(name,args)=>{const r=await client.callTool({name,arguments:{case_id:f.o.caseId,...args}});assert.equal(Boolean(r.isError),false,JSON.stringify(r));return JSON.parse(r.content[0].text);};
 const current=(await getCase(f.ctx,f.o)).body;
 const changes_json=JSON.stringify({revision:current.case.revision,operation_id:'oauth_resume_draft',source_note:'Synthetic retry before refresh',context:{project_lead:'Resumable OAuth connection'}});await call('edit_deployment_plan',{changes_json});
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTioAAAAASUVORK5CYII=','base64');
 const reserve={operation_id:'oauth_resume_media',filename:'synthetic.png',mime:'image/png',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),task_ref:current.items.find(i=>i.kind==='task').id,source_note:'Synthetic authorised photo'};
 const first=await call('begin_deployment_media',reserve);await client.close();
 const refreshed=await f.form('/token',{grant_type:'refresh_token',client_id:f.client.client_id,resource,refresh_token:tokens.refresh_token});assert.equal(refreshed.status,200);tokens=await refreshed.json();client=await connected(f,tokens.access_token);
 assert.equal((await call('edit_deployment_plan',{changes_json})).replayed,true,'the same draft retry is still the same actor');
 const resumed=await call('begin_deployment_media',reserve);assert.equal(resumed.media_id,first.media_id);assert.equal(resumed.replayed,true);
 await call('upload_deployment_media_chunk',{media_id:first.media_id,seq:0,data_base64:bytes.toString('base64')});
 const revision=(await getCase(f.ctx,f.o)).body.case.revision;assert.equal((await call('complete_deployment_media',{media_id:first.media_id,revision})).saved,true);await client.close();
});

test('owner revocation from a stale key or grant view stops every renewed credential in the connection',async()=>{
 for(const through of ['key','grant']){
  const f=await fixture();const t=await(await f.exchange((await f.consent()).searchParams.get('code'))).json(),oldHash=createHash('sha256').update(t.access_token).digest('hex');
  const original=await f.ctx.db.prepare('SELECT id FROM planner_grants WHERE credential_id=?').bind(oldHash).first();
  const r=await f.form('/token',{grant_type:'refresh_token',client_id:f.client.client_id,resource,refresh_token:t.refresh_token});assert.equal(r.status,200);const renewed=await r.json();
  const path=through==='key'?'/v1/api-keys/'+oldHash.slice(0,12)+'/revoke':`/v1/planner/cases/${f.o.caseId}/grants/${original.id}/revoke`;
  assert.equal((await f.ctx.call('POST',path,{token:f.o.session,body:{}})).status,200,'a stale owner control still revokes the connection');
  assert.equal((await f.ctx.call('POST','/mcp/planner',{token:renewed.access_token,body:{}})).status,401);
  assert.equal((await f.form('/token',{grant_type:'refresh_token',client_id:f.client.client_id,resource,refresh_token:renewed.refresh_token})).status,400);
 }
});
test('owner disconnection remains effective while the intake feature is temporarily disabled',async()=>{
 const f=await fixture();const first=await(await f.exchange((await f.consent()).searchParams.get('code'))).json();const renewed=await(await f.form('/token',{grant_type:'refresh_token',client_id:f.client.client_id,resource,refresh_token:first.refresh_token})).json();
 f.ctx.config.plannerIntakeEnabled=false;
 const id=createHash('sha256').update(first.access_token).digest('hex').slice(0,12);assert.equal((await f.ctx.call('POST','/v1/api-keys/'+id+'/revoke',{token:f.o.session,body:{}})).status,200);
 f.ctx.config.plannerIntakeEnabled=true;assert.equal((await f.ctx.call('POST','/mcp/planner',{token:renewed.access_token,body:{}})).status,401);
});
