import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { setup, sendWebhook, subscriptionEvent } from '../server/test/helpers.js';
import { prepareInvitations } from './community-invitations.mjs';
const html = readFileSync(new URL('../community/index.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../assets/community.js', import.meta.url), 'utf8');
const until = async (fn) => { for (let i=0;i<200;i++) { if(fn()) return; await new Promise((r)=>setTimeout(r,5)); } assert.fail('Timed out waiting for the UI'); };
async function open(ctx, url='https://whyhumanoid.com/community/', session='') {
  const dom=new JSDOM(html,{url,runScripts:'outside-only'}), w=dom.window;
  let cookie=session ? '__Host-wh_session='+session : '';
  const calls=[];
  w.fetch=async(path,init={})=>{
    const u=new URL(path,w.location.href), h=new Headers(init.headers);
    if(cookie) h.set('cookie',cookie);
    if(init.method==='POST') h.set('origin',u.origin);
    calls.push(u.pathname);
    const response=await ctx.app(new Request(u,{...init,headers:h}));
    const set=response.headers.get('set-cookie');
    if(set) cookie=/__Host-wh_session=([^;]*)/.exec(set)?.[1] ? '__Host-wh_session='+/__Host-wh_session=([^;]*)/.exec(set)[1] : '';
    return response;
  };
  w.eval(script);
  await until(()=>w.document.getElementById('community').getAttribute('aria-busy')==='false');
  return {dom,w,doc:w.document,calls};
}
const el=(b,id)=>b.doc.getElementById('community-'+id);
async function requestLink(b,ctx,email='member@example.com') {
  el(b,'email').value=email; el(b,'login').dispatchEvent(new b.w.Event('submit',{bubbles:true,cancelable:true}));
  await until(()=>ctx.mailer.outbox.length>0 && el(b,'status').textContent.includes('Check your inbox'));
  return /https:\/\/[^\s]+#login=\S+/.exec(ctx.mailer.outbox.at(-1).text)[0];
}

test('one shared page completes actual passwordless server flow, activates once and shows dates; no public secrets or automatic redemption',async()=>{
  const ctx=await setup(); ctx.config.communityAccessEmails=['member@example.com'];
  const start=await open(ctx); assert.equal(el(start,'login').hidden,false);
  const link=await requestLink(start,ctx); assert.equal(new URL(link).pathname,'/community/');
  const b=await open(ctx,link); assert.equal(b.w.location.hash,''); assert.equal(el(b,'confirm').hidden,false);
  assert.ok(!b.calls.includes('/v1/auth/redeem'),'opening a mail-scanner link does not consume it');
  el(b,'confirm').click(); await until(()=>!el(b,'activate').hidden);
  assert.match(el(b,'account').textContent,/member@example.com/);
  el(b,'activate').click(); await until(()=>!el(b,'open').hidden);
  assert.match(el(b,'status').textContent,/active from.*until.*ends automatically/);
  assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM community_grants').first()).n,1);
  assert.equal(ctx.checkoutCalls.length,0); assert.equal(ctx.mailer.outbox.length,1);
  el(b,'signout').click(); await until(()=>!el(b,'login').hidden); assert.equal(el(b,'account').hidden,true);
  assert.match(html,/name="robots" content="noindex"/); assert.ok(!html.includes('member@example.com')); assert.ok(!script.includes('COMMUNITY_ACCESS_EMAILS'));
  start.dom.window.close(); b.dom.window.close();
});
test('forwarded link does not grant another email; invalid login token can request a fresh link',async()=>{
  const ctx=await setup(); ctx.config.communityAccessEmails=['member@example.com'];
  const start=await open(ctx), link=await requestLink(start,ctx,'other@example.com'); const b=await open(ctx,link);
  el(b,'confirm').click(); await until(()=>el(b,'status').textContent.includes('not on the invitation list'));
  assert.equal(el(b,'activate').hidden,true); assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM community_grants').first()).n,0);
  const bad=await open(ctx,'https://whyhumanoid.com/community/#login=whl_invalid'); el(bad,'confirm').click(); await until(()=>!el(bad,'login').hidden);
  assert.match(el(bad,'status').textContent,/expired or was already used/);
  for(const x of [start,b,bad])x.dom.window.close();
});
test('paid subscriber is warned before gift activation that the separate paid renewal stays unchanged',async()=>{
  const ctx=await setup(); ctx.config.communityAccessEmails=['member@example.com']; const start=await open(ctx),link=await requestLink(start,ctx); const b=await open(ctx,link);
  el(b,'confirm').click(); await until(()=>!el(b,'activate').hidden);
  const a=await ctx.db.prepare('SELECT id FROM accounts WHERE email=?').bind('member@example.com').first();
  await sendWebhook(ctx,subscriptionEvent({accountId:a.id}));
  const session=(await ctx.db.prepare("SELECT token_hash FROM credentials WHERE account_id=?").bind(a.id).first()); assert.ok(session);
  el(b,'activate').click(); await until(()=>!el(b,'open').hidden);
  assert.match(el(b,'status').textContent,/separate paid subscription that renews/);
  assert.match(el(b,'status').textContent,/does not change or cancel/);
  start.dom.window.close();b.dom.window.close();
});
test('private enrolment preparation validates, normalizes, deduplicates and never echoes addresses in its summary',()=>{
  const a=prepareInvitations(' Member@Example.com \nmember@example.com\nsecond@example.com\n');
  assert.equal(a.summary.eligible_count,2); assert.equal(a.summary.duplicates_removed,1); assert.ok(!JSON.stringify(a.summary).includes('@'));
  assert.equal(a.summary.sha256,prepareInvitations('["second@example.com", "member@example.com"]').summary.sha256);
  for(const input of ['*@example.com','@example.com','member@example.com;second@example.com','[1]','["good@example.com", "bad"]']) assert.throws(()=>prepareInvitations(input));
});
