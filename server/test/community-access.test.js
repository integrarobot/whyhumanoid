import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup, signIn, T0, sendWebhook, subscriptionEvent } from './helpers.js';
import { giftEnd, parseCommunityEmails } from '../src/community/access.js';
import { COMMUNITY_SCHEMA_SQL } from '../src/community/schema.js';
import { ownerWithCase } from './planner-fixtures.js';
import { configFromEnv } from '../src/worker.js';
const EMAIL = 'member@example.com', ORIGIN = { origin: 'https://whyhumanoid.com' };
async function member(options = {}) { const ctx = await setup({ adminToken: 'community-fixture-admin', ...options }); ctx.config.communityAccessEmails = [EMAIL]; const user = await signIn(ctx, EMAIL); return { ctx, user }; }
const gift = async (ctx, user) => (await ctx.call('GET', '/v1/community', { token: user.session })).json();
const activate = (ctx, user, body = {}) => ctx.call('POST', '/v1/community/activate', { token: user.session, headers: ORIGIN, body });
const me = async (ctx, user) => (await (await ctx.call('GET', '/v1/me', { token: user.session })).json()).access;
const ts = (v) => Date.parse(v) / 1000;

test('private exact emails, no domains/wildcards; no configuration grants nobody', () => {
  assert.deepEqual(parseCommunityEmails(' Member@Example.com; member@example.com\nsecond@example.com,*@example.com,@example.com,example.com'), [EMAIL, 'second@example.com']);
  assert.deepEqual(configFromEnv({}).communityAccessEmails, []);
  assert.deepEqual(configFromEnv({ COMMUNITY_ACCESS_EMAILS: ' MEMBER@example.com ' }).communityAccessEmails, [EMAIL]);
});
test('12 UTC calendar months, including leap day and exact end boundary', () => {
  for (const [a,b] of [['2028-02-29T12:34:56Z','2029-02-28T12:34:56Z'],['2027-03-01T00:00:00Z','2028-03-01T00:00:00Z'],['2026-12-31T23:59:59Z','2027-12-31T23:59:59Z']]) assert.equal(giftEnd(ts(a)), ts(b));
});
test('shared-link login uses only the fixed community return; no eligibility lookup before email proof', async () => {
  const ctx = await setup();
  for (const return_to of ['community','https://evil.example.com','//evil.example.com','/community/?email=x']) {
    const r=await ctx.call('POST','/v1/auth/magic-link',{headers:ORIGIN,body:{email:EMAIL,return_to}}); assert.equal(r.status,202);
    const url=/https:\/\/[^\s]+#login=\S+/.exec(ctx.mailer.outbox.at(-1).text)[0];
    assert.equal(new URL(url).pathname,return_to==='community'?'/community/':'/premium/');
  }
  assert.equal((await ctx.call('GET','/v1/community')).status,401);
  assert.equal((await ctx.call('POST','/v1/community/activate',{headers:ORIGIN,body:{}})).status,401);
});
test('verified new account claims once; concurrent/repeated claims never extend; no billing or newsletter events', async () => {
  const {ctx,user}=await member(); assert.equal((await gift(ctx,user)).status,'invited'); assert.equal((await me(ctx,user)).active,false);
  const sent=ctx.mailer.outbox.length;
  const rs=await Promise.all(Array.from({length:5},()=>activate(ctx,user))); for(const r of rs) assert.equal(r.status,200);
  const first=await gift(ctx,user); assert.equal(first.status,'active'); assert.equal(first.activated_at,T0); assert.equal(first.expires_at,giftEnd(T0));
  ctx.setNow(T0+86400); assert.equal((await activate(ctx,user)).status,200); assert.deepEqual(await gift(ctx,user),first);
  assert.equal(ctx.checkoutCalls.length,0); assert.equal(ctx.mailer.outbox.length,sent);
  for(const t of ['entitlements','report_orders','planner_entitlements','newsletter_subscribers']) {
    const exists=await ctx.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(t).first();
    if(exists) assert.equal((await ctx.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()).n,0,t);
  }
});
test('uninvited/similar email, cross-site, caller-supplied identity and API key cannot activate', async () => {
  const {ctx,user}=await member();
  for(const email of ['member+tag@example.com','member@example.com.evil.test']) { const other=await signIn(ctx,email); assert.equal((await activate(ctx,other)).status,403); }
  assert.equal((await ctx.call('POST','/v1/community/activate',{token:user.session,headers:{origin:'https://evil.example.com'},body:{}})).status,403);
  assert.equal((await activate(ctx,user,{email:'other@example.com'})).status,400);
  await activate(ctx,user); const k=await (await ctx.call('POST','/v1/api-keys',{token:user.session,body:{label:'fixture'}})).json();
  assert.equal((await ctx.call('POST','/v1/community/activate',{token:k.api_key,headers:ORIGIN,body:{}})).status,403);
});
test('expiry cannot be reset by a fresh login, claim or eligibility reimport; removal denies immediately', async () => {
  const {ctx,user}=await member(); await activate(ctx,user); const first=await gift(ctx,user);
  ctx.config.communityAccessEmails=[]; assert.equal((await me(ctx,user)).active,false); assert.equal((await activate(ctx,user)).status,403);
  ctx.config.communityAccessEmails=[EMAIL]; assert.deepEqual(await gift(ctx,user),first);
  ctx.setNow(first.expires_at-1); const fresh=await signIn(ctx,EMAIL); assert.equal((await me(ctx,fresh)).active,true);
  ctx.setNow(first.expires_at); assert.equal((await me(ctx,fresh)).active,false);
  assert.equal((await activate(ctx,fresh)).status,200); const expired=await gift(ctx,fresh); assert.equal(expired.status,'expired'); assert.equal(expired.expires_at,first.expires_at);
  await ctx.db.prepare('UPDATE community_grants SET revoked_at=? WHERE account_id=?').bind(T0+1,user.accountId).run();
  assert.equal((await activate(ctx,fresh)).status,200); assert.equal((await gift(ctx,fresh)).status,'revoked'); assert.equal((await me(ctx,fresh)).active,false);
});
test('same full data by cookie/API/MCP, ordinary account blocked, no operator or other-user Planner rights', async () => {
  const {ctx,user}=await member(); await activate(ctx,user);
  const cookie={cookie:'__Host-wh_session='+user.session,origin:'https://api.test'};
  const r=await ctx.call('GET','/v1/datasets/deployments?limit=1',{headers:cookie}); assert.equal(r.status,200); assert.match(r.headers.get('cache-control'),/private/); const rows=await r.json(); assert.ok(rows.rows.length);
  const key=await (await ctx.call('POST','/v1/api-keys',{token:user.session,body:{label:'fixture'}})).json();
  const keyed=await ctx.call('GET','/v1/datasets/deployments?limit=1',{token:key.api_key}); assert.deepEqual(await keyed.json(),rows);
  const client=new Client({name:'community-fixture',version:'1'});
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:async(url,init={})=>ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:{...Object.fromEntries(new Headers(init.headers).entries()),authorization:'Bearer '+key.api_key}})}));
  try { const result=await client.callTool({name:'get_rows',arguments:{table:'deployments',limit:1}}); assert.equal(result.isError,undefined); assert.ok(JSON.parse(result.content[0].text).rows.length); } finally { await client.close(); }
  const other=await signIn(ctx,'other@example.com'); assert.equal((await ctx.call('GET','/v1/datasets/container-handling',{token:other.session})).status,403); assert.equal((await ctx.call('GET','/v1/datasets/deployments',{token:other.session})).status,200,'Deployments is open since 22 Dec 2026');
  assert.equal((await ctx.call('GET','/v1/ops/orders',{token:user.session})).status,403);
  const otherCase = await ownerWithCase(ctx, 'other-case@example.com');
  assert.equal((await ctx.call('GET','/v1/planner/cases/' + otherCase.caseId,{token:user.session})).status,404);
  assert.equal((await activate(ctx,user)).status,200); const access=await me(ctx,user); assert.equal(access.source,'community'); assert.equal(access.auto_renews,false);
  const checkout=await ctx.call('POST','/v1/billing/checkout',{token:user.session,body:{}}); assert.equal(checkout.status,409); assert.equal((await checkout.json()).error,'community_access'); assert.equal(ctx.checkoutCalls.length,0);
});
test('existing paid subscription remains separate, active, renewable and unchanged; expired paid subscription can use gift', async () => {
  const {ctx,user}=await member();
  const event=subscriptionEvent({id:'evt_gift_paid',created:T0,accountId:user.accountId,periodEnd:T0+100000}); assert.equal((await sendWebhook(ctx,event)).status,200);
  const before=await ctx.db.prepare('SELECT * FROM entitlements WHERE account_id=?').bind(user.accountId).first();
  await activate(ctx,user); const access=await me(ctx,user); assert.equal(access.source,'subscription'); assert.equal(access.community.status,'active');
  assert.deepEqual(await ctx.db.prepare('SELECT * FROM entitlements WHERE account_id=?').bind(user.accountId).first(),before);
  ctx.setNow(T0+100001); const fresh=await signIn(ctx,EMAIL); const a=await me(ctx,fresh); assert.equal(a.source,'community'); assert.equal(a.subscription.active,false);
});
test('missing schema grants no access before activation; optional admin migration is strict/idempotent', async () => {
  const {ctx,user}=await member(); await ctx.db.prepare('DROP TABLE community_grants').run();
  assert.equal((await gift(ctx,user)).status,'invited'); assert.equal((await me(ctx,user)).active,false);
  ctx.config.internalAccessEmails=[EMAIL]; assert.equal((await me(ctx,user)).source,'internal'); ctx.config.internalAccessEmails=[];
  const schema=(body,headers={'x-admin-token':ctx.config.adminToken})=>ctx.call('POST','/v1/admin/schema/community-access',{body,headers});
  assert.equal((await schema({operation:'schema-0013'},{})).status,401);
  assert.equal((await schema({operation:'schema-0013',sql:'DROP TABLE accounts'})).status,400);
  assert.equal((await (await schema({operation:'schema-0013',dry_run:true})).json()).objects[0].status,'planned');
  assert.equal((await (await schema({operation:'schema-0013'})).json()).objects[0].status,'created');
  assert.equal((await (await schema({operation:'schema-0013'})).json()).objects[0].status,'existed');
  const sql=readFileSync(new URL('../migrations/0013_community_access.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'').replace(/\s+/g,' ').trim().replace(/;$/,'');
  assert.equal(sql,COMMUNITY_SCHEMA_SQL);
});

 test('first authenticated invited activation initializes only the fixed table, including concurrent claims', async () => {
  const {ctx,user}=await member(); await ctx.db.prepare('DROP TABLE community_grants').run();
  const other=await signIn(ctx,'not-invited@example.com'); assert.equal((await activate(ctx,other)).status,403);
  assert.equal(await ctx.db.prepare("SELECT name FROM sqlite_master WHERE name='community_grants'").first(),null);
  for(const r of await Promise.all([activate(ctx,user),activate(ctx,user)]))assert.equal(r.status,200);
  assert.equal((await gift(ctx,user)).active,true);
  assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM community_grants').first()).n,1);
 });
