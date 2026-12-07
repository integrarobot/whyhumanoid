// First-party OAuth for remote MCP clients. Public clients use S256 PKCE, exact registered redirects and a
// resource-bound token. The owner's browser session selects one project and separate, revocable capabilities.
import { HttpError, json, privateJson, readJson, readText } from '../../http.js';
import { newId, randomToken, sha256Hex, base64url } from '../../crypto.js';
import { findCase, listCases } from '../service.js';
import { revokeConnectionStatements } from './credentials.js';
import { requirePlanner } from '../export.js';

export const OAUTH_SCHEMA = [
 ['mcp_oauth_clients', 'id TEXT PRIMARY KEY, name TEXT NOT NULL, redirects_json TEXT NOT NULL, created_at INTEGER NOT NULL'],
 ['mcp_oauth_authorizations', 'id TEXT PRIMARY KEY, client_id TEXT NOT NULL, redirect_uri TEXT NOT NULL, challenge TEXT NOT NULL, state TEXT NOT NULL, scope TEXT NOT NULL, resource TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, account_id TEXT, case_id TEXT, code_hash TEXT UNIQUE, code_expires_at INTEGER, issued_hash TEXT, consented_at INTEGER'],
 ['mcp_oauth_tokens', 'access_hash TEXT PRIMARY KEY REFERENCES credentials(token_hash), client_id TEXT NOT NULL, resource TEXT NOT NULL, scope TEXT NOT NULL, case_id TEXT, grant_id TEXT, refresh_hash TEXT NOT NULL UNIQUE, refresh_expires_at INTEGER NOT NULL, spent_at INTEGER, replacement_hash TEXT, meter_id TEXT NOT NULL'],
].map(([name,columns])=>({type:'table',name,sql:`CREATE TABLE IF NOT EXISTS ${name} ( ${columns} )`}));
// watchlists:read and watchlists:write (WH-WATCHLISTS-20261207): the account's own watchlists, never a Planner case;
// unchecked by default on the consent screen, so a connection gets them only when the owner ticks them.
const SCOPES = ['catalogue:read','planner:read','planner:write','planner:media','planner:request','watchlists:read','watchlists:write'];
const bad = (code='invalid_request',status=400)=>{throw new HttpError(status,code);};
const enabled = config=>{if(!config?.plannerIntakeEnabled)bad('oauth_unavailable',503);};
export function oauthUrls(config) {
 const resource=config.mcpOAuthResource || (config.importEnvironment==='test'?'https://whyhumanoid-premium-test.javier-198.workers.dev/mcp/planner':'https://whyhumanoid-premium.javier-198.workers.dev/mcp/planner');
 const issuer=new URL(resource).origin;
 return {resource,issuer,metadata:issuer+'/.well-known/oauth-protected-resource/mcp/planner',base:issuer+'/v1/mcp-oauth',app:config.appUrl};
}
function scopes(raw) {
 if(typeof raw!=='string'||raw.length>200)bad('invalid_scope');
 const values=[...new Set(raw.trim().split(/\s+/).filter(Boolean))];
 if(!values.length||values.some(s=>!SCOPES.includes(s)))bad('invalid_scope');
 if(values.some(s=>s.startsWith('planner:')&&s!=='planner:read')&&!values.includes('planner:read'))bad('invalid_scope');
 return values;
}
function redirect(raw) {
 try{const u=new URL(raw);if(u.username||u.password||u.hash||raw.length>2000||!(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))))bad('invalid_redirect_uri');return raw;}catch{bad('invalid_redirect_uri');}
}
async function budget(db,request,kind,now,limit) {
 const slot=Math.floor(now/3600),ip=request.headers.get('cf-connecting-ip')||'unknown';
 for(const [key,max] of [[`oauth:${kind}:${await sha256Hex(slot+':'+ip)}`,limit],[`oauth:${kind}:global`,limit*100]]){
  const r=await db.prepare('INSERT INTO usage_counters(credential,window,count,expires_at) VALUES(?,?,1,?) ON CONFLICT(credential,window) DO UPDATE SET count=count+1 RETURNING count').bind(key,'oauth:'+slot,(slot+1)*3600).first();
  if(r.count>max)throw Object.assign(new HttpError(429,'oauth_rate_limited'),{retryAfter:(slot+1)*3600-now});
 }
}
async function form(request) {
 if((request.headers.get('content-type')||'').split(';')[0]!=='application/x-www-form-urlencoded')bad('form_required',415);
 const p=new URLSearchParams(await readText(request,10000)),b={};for(const [k,v]of p){if(k in b)bad();b[k]=v;}return b;
}
async function pending(db,id,now) {
 const r=await db.prepare('SELECT a.*,c.name,c.redirects_json FROM mcp_oauth_authorizations a JOIN mcp_oauth_clients c ON c.id=a.client_id WHERE a.id=? AND a.expires_at>? AND a.consented_at IS NULL').bind(id,now).first();if(!r)bad('authorization_expired',410);return r;
}
export async function oauthAccount(request,db,config,account,now) {
 const token=/^Bearer\s+(who_\S+)$/i.exec(request.headers.get('authorization')||'');if(!token)return account;
 if(!config?.plannerIntakeEnabled||!account)return null;
 const row=await db.prepare('SELECT * FROM mcp_oauth_tokens WHERE access_hash=? AND spent_at IS NULL').bind(account.tokenHash).first();
 if(!row||new URL(request.url).pathname!==new URL(row.resource).pathname||new URL(request.url).origin!==new URL(row.resource).origin||row.resource!==oauthUrls(config).resource)return null;
 if(row.case_id&&!await db.prepare('SELECT 1 FROM planner_grants WHERE id=? AND revoked_at IS NULL').bind(row.grant_id).first())return null;
 return {...account,oauthScopes:row.scope.split(' '),oauthCase:row.case_id,oauthMeter:row.meter_id};
}
export function oauthRoutes({db,config,requireSession}) {
 const path=p=>new RegExp('^/v1/mcp-oauth/'+p+'$');
 const routes=[
 ['GET',/^\/\.well-known\/oauth-protected-resource(?:\/mcp(?:\/planner)?)?$/,async()=>{enabled(config);const u=oauthUrls(config);return json(200,{resource:u.resource,authorization_servers:[u.issuer],scopes_supported:SCOPES,bearer_methods_supported:['header'],resource_documentation:'https://whyhumanoid.com/agents/#planner'});}],
 ['GET',/^\/\.well-known\/oauth-authorization-server$/,async()=>{enabled(config);const u=oauthUrls(config);return json(200,{issuer:u.issuer,authorization_endpoint:new URL('/v1/mcp-oauth/authorize',u.app).href,token_endpoint:u.base+'/token',registration_endpoint:u.base+'/register',revocation_endpoint:u.base+'/revoke',response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],token_endpoint_auth_methods_supported:['none'],code_challenge_methods_supported:['S256'],scopes_supported:SCOPES,authorization_response_iss_parameter_supported:true});}],
 ['POST',path('register'),async(r,n)=>{
  enabled(config);await budget(db,r,'register',n,30);const b=await readJson(r,12000);
  if(b.token_endpoint_auth_method&&b.token_endpoint_auth_method!=='none'||b.grant_types&&(!Array.isArray(b.grant_types)||b.grant_types.some(x=>!['authorization_code','refresh_token'].includes(x)))||b.response_types&&JSON.stringify(b.response_types)!=='["code"]')bad('invalid_client_metadata');
  if(!Array.isArray(b.redirect_uris)||!b.redirect_uris.length||b.redirect_uris.length>4)bad('invalid_redirect_uri');
  const redirects=[...new Set(b.redirect_uris.map(redirect))],id=newId('moc'),name=typeof b.client_name==='string'?b.client_name.trim().slice(0,100):'Remote MCP client';
  const count=await db.prepare('SELECT COUNT(*) AS n FROM mcp_oauth_clients').first();if(count.n>=20000)bad('registration_capacity',503);
  await db.prepare('INSERT INTO mcp_oauth_clients(id,name,redirects_json,created_at) VALUES(?,?,?,?)').bind(id,name||'Remote MCP client',JSON.stringify(redirects),n).run();
  return json(201,{client_id:id,client_name:name,client_id_issued_at:n,redirect_uris:redirects,token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],response_types:['code']});
 }],
 ['GET',path('authorize'),async(r,n,_m,url)=>{
  enabled(config);await budget(db,r,'authorize',n,100);const b={};for(const [k,v]of url.searchParams){if(k in b)bad();b[k]=v;}
  const c=await db.prepare('SELECT * FROM mcp_oauth_clients WHERE id=?').bind(b.client_id||'').first();
  if(!c||!JSON.parse(c.redirects_json).includes(b.redirect_uri))bad('invalid_redirect_uri');
  const s=scopes(b.scope||SCOPES.join(' '));if(b.response_type!=='code'||b.code_challenge_method!=='S256'||!/^[A-Za-z0-9_-]{43}$/.test(b.code_challenge||'')||(b.state||'').length>1000||b.resource!==oauthUrls(config).resource)bad();
  await db.prepare('DELETE FROM mcp_oauth_authorizations WHERE expires_at<?').bind(n-86400).run();
  if((await db.prepare('SELECT COUNT(*) AS n FROM mcp_oauth_authorizations').first()).n>=10000)bad('authorization_capacity',503);
  const id=newId('moa');await db.prepare('INSERT INTO mcp_oauth_authorizations(id,client_id,redirect_uri,challenge,state,scope,resource,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,c.id,b.redirect_uri,b.code_challenge,b.state||'',s.join(' '),b.resource,n,n+900).run();
  return new Response(null,{status:302,headers:{location:oauthUrls(config).app+'#oauth/'+id,'cache-control':'no-store','referrer-policy':'no-referrer'}});
 }],
 ['GET',path('consent/(moa_[A-Za-z0-9_-]+)'),async(r,n,m)=>{
  enabled(config);const account=await requireSession(r,n),a=await pending(db,m[1],n);
  const list=a.scope.includes('planner:')?await listCases(db,account.accountId,n,{config}):[];
  return privateJson(200,{client_name:a.name,redirect_host:new URL(a.redirect_uri).host,scopes:a.scope.split(' '),cases:list.filter(c=>!c.archived&&c.planner==='active').map(c=>({id:c.id,name:c.name,client:c.client||''}))});
 }],
 ['POST',path('consent/(moa_[A-Za-z0-9_-]+)'),async(r,n,m)=>{
  enabled(config);const account=await requireSession(r,n),a=await pending(db,m[1],n),b=await readJson(r,4000);
  const target=new URL(a.redirect_uri);if(a.state)target.searchParams.set('state',a.state);target.searchParams.set('iss',oauthUrls(config).issuer);
  if(b.allow===false){await db.prepare('UPDATE mcp_oauth_authorizations SET consented_at=? WHERE id=? AND consented_at IS NULL').bind(n,a.id).run();target.searchParams.set('error','access_denied');return privateJson(200,{redirect:target.href});}
  if(b.allow!==true||!Array.isArray(b.scopes))bad();const s=scopes(b.scopes.join(' '));if(s.some(x=>!a.scope.split(' ').includes(x)))bad('invalid_scope');
  let caseId=null;if(s.some(x=>x.startsWith('planner:'))){const row=await findCase(db,b.case_id,account.accountId);if(row.archived_at)bad('case_archived',409);await requirePlanner(db,row,n,config);caseId=row.id;}
  const code=randomToken('mcode_');const result=await db.prepare('UPDATE mcp_oauth_authorizations SET consented_at=?,account_id=?,case_id=?,scope=?,code_hash=?,code_expires_at=? WHERE id=? AND consented_at IS NULL AND expires_at>?').bind(n,account.accountId,caseId,s.join(' '),await sha256Hex(code),n+300,a.id,n).run();
  if(!result.meta.changes)bad('authorization_expired',410);target.searchParams.set('code',code);return privateJson(200,{redirect:target.href});
 }],
 ['POST',path('token'),async(r,n)=>{
  enabled(config);await budget(db,r,'token',n,600);const b=await form(r);let source,claim,guard;
  const token=randomToken('who_'),hash=await sha256Hex(token),refresh=randomToken('whr_'),refreshHash=await sha256Hex(refresh),gid=newId('pg');
  if(b.grant_type==='authorization_code'){
   if(!/^[A-Za-z0-9._~-]{43,128}$/.test(b.code_verifier||''))bad('invalid_grant');
   source=await db.prepare('SELECT * FROM mcp_oauth_authorizations WHERE code_hash=? AND issued_hash IS NULL AND code_expires_at>?').bind(await sha256Hex(b.code||''),n).first();
   const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(b.code_verifier))));
   if(!source||source.client_id!==b.client_id||source.redirect_uri!==b.redirect_uri||source.challenge!==challenge||source.resource!==b.resource||b.resource!==oauthUrls(config).resource)bad('invalid_grant');
   source.meter_id=newId('oauth');guard='EXISTS(SELECT 1 FROM mcp_oauth_authorizations WHERE issued_hash=?)';claim=db.prepare('UPDATE mcp_oauth_authorizations SET issued_hash=? WHERE id=? AND issued_hash IS NULL AND code_expires_at>?').bind(hash,source.id,n);
  }else if(b.grant_type==='refresh_token'){
   source=await db.prepare('SELECT t.*,c.account_id,c.revoked_at FROM mcp_oauth_tokens t JOIN credentials c ON c.token_hash=t.access_hash WHERE t.refresh_hash=? AND t.spent_at IS NULL AND t.refresh_expires_at>? AND c.revoked_at IS NULL').bind(await sha256Hex(b.refresh_token||''),n).first();
   if(!source||source.client_id!==b.client_id||source.resource!==b.resource||b.resource!==oauthUrls(config).resource)bad('invalid_grant');
   if(source.case_id){const g=await db.prepare('SELECT 1 FROM planner_grants WHERE id=? AND revoked_at IS NULL').bind(source.grant_id).first();if(!g)bad('invalid_grant');const current=(await db.prepare('SELECT scope FROM planner_agent_scopes WHERE grant_id=?').bind(source.grant_id).all()).results.map(x=>'planner:'+x.scope);source.scope=source.scope.split(' ').filter(x=>!['planner:write','planner:media','planner:request'].includes(x)||current.includes(x)).join(' ');}
   guard='EXISTS(SELECT 1 FROM mcp_oauth_tokens WHERE replacement_hash=?)';
   claim=db.prepare('UPDATE mcp_oauth_tokens SET spent_at=?,replacement_hash=? WHERE access_hash=? AND spent_at IS NULL AND EXISTS(SELECT 1 FROM credentials WHERE token_hash=access_hash AND revoked_at IS NULL) AND (grant_id IS NULL OR EXISTS(SELECT 1 FROM planner_grants WHERE id=grant_id AND revoked_at IS NULL))').bind(n,hash,source.access_hash);
  }else bad('unsupported_grant_type');
  if(source.case_id){const row=await findCase(db,source.case_id,source.account_id);if(row.archived_at)bad('invalid_grant');await requirePlanner(db,row,n,config);}
  // D1 batch serializes the one-time claim and issuance. Every mutation is conditional on this exchange's
  // fresh marker, so a replay or a concurrent credential/grant revocation cannot create another token.
  const statements=[claim,db.prepare(`INSERT INTO credentials(token_hash,account_id,kind,label,created_at,expires_at) SELECT ?,?,'api_key',?,?,? WHERE ${guard}`).bind(hash,source.account_id,'OAuth MCP connection',n,n+3600,hash)];
  if(source.case_id){
   statements.push(db.prepare(`INSERT INTO planner_grants(id,case_id,account_id,credential_id,scope,created_at) SELECT ?,?,?,?,'planner:read',? WHERE ${guard}`).bind(gid,source.case_id,source.account_id,hash,n,hash));
   for(const s of source.scope.split(' ').filter(x=>['planner:write','planner:media','planner:request'].includes(x))) {
    const prior=source.access_hash?' AND EXISTS(SELECT 1 FROM planner_agent_scopes WHERE grant_id=? AND scope=?)':'';
    statements.push(db.prepare(`INSERT INTO planner_agent_scopes(grant_id,scope) SELECT ?,? WHERE ${guard}${prior}`).bind(gid,s.slice(8),hash,...(source.access_hash?[source.grant_id,s.slice(8)]:[])));
   }
  }
  if(source.access_hash){statements.push(db.prepare(`UPDATE credentials SET revoked_at=? WHERE token_hash=? AND ${guard}`).bind(n,source.access_hash,hash));if(source.grant_id)statements.push(db.prepare(`UPDATE planner_grants SET revoked_at=? WHERE id=? AND ${guard}`).bind(n,source.grant_id,hash));}
  statements.push(db.prepare(`INSERT INTO mcp_oauth_tokens(access_hash,client_id,resource,scope,case_id,grant_id,refresh_hash,refresh_expires_at,meter_id) SELECT ?,?,?,?,?,?,?,?,? WHERE ${guard}`).bind(hash,source.client_id,source.resource,source.scope,source.case_id,source.case_id?gid:null,refreshHash,source.refresh_expires_at||n+30*86400,source.meter_id,hash));
  const results=await db.batch(statements);if(!results[0].meta.changes)bad('invalid_grant');
  return json(200,{access_token:token,token_type:'Bearer',expires_in:3600,scope:source.scope,refresh_token:refresh});
 }],
 ['POST',path('revoke'),async(r,n)=>{
  enabled(config);await budget(db,r,'token',n,600);const b=await form(r),h=await sha256Hex(b.token||'');const row=await db.prepare('SELECT * FROM mcp_oauth_tokens WHERE client_id=? AND (access_hash=? OR refresh_hash=?)').bind(b.client_id||'',h,h).first();
  if(row&&!row.spent_at)await db.batch(revokeConnectionStatements(db,row.meter_id,n));return json(200,{});
 }],
 ];return routes;
}
