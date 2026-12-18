import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupLegacyDiagnostic as setup,signIn,sendWebhook,OPERATOR_EMAIL,T0,operatorSignIn} from './helpers.js';
import {intakeQuestionnaireFor} from '../src/orders/questionnaire.js';
import { setDiversificationPaymentOpenForTests } from '../src/orders/services.js';
// The diversification payment gate is closed in code; these tests open it in memory to exercise the checks behind it.
// server/test/diversification-gate.test.js covers the closed gate.
setDiversificationPaymentOpenForTests(true);
const services=['humanoid-adoption-assessment','component-manufacturing-study'];
const full=service=>Object.fromEntries(intakeQuestionnaireFor(service).fields.filter(f=>f.required).map(f=>[f.id,f.kind==='ack'?true:f.kind==='select'?f.options[0][0]:f.kind==='tasks'?['Move containers, 8kg, 100 per hour, current failures unknown']:f.unknown?'Unknown':'Synthetic company information for '+f.id]));
async function request(ctx,service=services[0],email='requester@example.com') {
  const buyer=await signIn(ctx,email);
  const made=await ctx.call('POST','/v1/reports/requests',{token:buyer.session,body:{service}});
  assert.equal(made.status,200); const q=(await made.json()).request;
  return {...buyer,id:q.id,service,answers:full(service)};
}
const submit=(ctx,q,answers=q.answers)=>ctx.call('POST',`/v1/reports/requests/${q.id}/submit`,{token:q.session,body:{answers}});
const checkout=(ctx,q,extra={})=>ctx.call('POST','/v1/reports/orders',{token:q.session,body:{service:q.service,request_id:q.id,...extra}});
async function reviewer(ctx) {return (await operatorSignIn(ctx)).session;}
const review=(ctx,q,operator,body={})=>ctx.call('POST',`/v1/ops/requests/${q.id}/review`,{token:operator,body:{action:'approve',revision:1,sufficient:true,...body}});
const get=(ctx,q)=>ctx.call('GET',`/v1/reports/requests/${q.id}`,{token:q.session}).then(r=>r.json()).then(r=>r.request);
for(const service of services) test(`${service}: information, email, review, payment, fixed deadline`,async()=>{
  const ctx=await setup(),q=await request(ctx,service);
  assert.equal((await checkout(ctx,q)).status,409);
  assert.equal((await ctx.call('POST','/v1/reports/orders',{token:q.session,body:{service}})).status,409);
  assert.equal((await submit(ctx,q,{})).status,422);
  assert.equal((await submit(ctx,q)).status,200);
  assert.equal((await get(ctx,q)).status,'submitted');
  assert.equal(ctx.reportSessions.size,0);
  const mail=ctx.mailer.outbox.find(m=>m.to==='javier@integrarobot.com' && m.subject.includes(q.id));
  assert.ok(mail); assert.match(mail.text,/Synthetic company information/); assert.match(mail.text,/No payment or delivery deadline has started/);
  assert.equal((await review(ctx,q,q.session)).status,403);
  const operator=await reviewer(ctx);
  assert.equal((await review(ctx,q,operator,{sufficient:false})).status,400);
  assert.equal((await review(ctx,q,operator,{revision:2})).status,409);
  assert.equal((await review(ctx,q,operator)).status,200);
  assert.equal((await review(ctx,q,operator)).status,200);
  assert.equal(ctx.reportSessions.size,0,'approval sends a stable account link without an expiring Stripe session');
  assert.ok(ctx.mailer.outbox.some(m=>m.subject.startsWith('Payment link ready') && m.text.includes('#requests/'+q.id)));
  const approval=ctx.mailer.outbox.find(m=>m.subject.startsWith('Payment link ready'));
  assert.match(approval.text,service==='component-manufacturing-study'?/pay EUR 1,000 excluding applicable taxes\..*within 7 days of confirmed payment/s:/pay US\$1,000\..*within 24 hours of confirmed payment/s);
  const hours=service==='component-manufacturing-study'?7*24:24;
  assert.equal((await ctx.call('POST',`/v1/reports/requests/${q.id}/draft`,{token:q.session,body:{answers:{company_name:'changed'}}})).status,409);
  const created=await (await checkout(ctx,q)).json(); assert.ok(created.url); assert.equal(ctx.reportSessions.size,1);
  assert.equal((await (await checkout(ctx,q)).json()).order_id,created.order_id);
  const s=[...ctx.reportSessions.values()][0];
  const hook={id:'evt_reviewed_paid',object:'event',type:'checkout.session.completed',created:T0,livemode:false,data:{object:{...s,status:'complete',payment_status:'paid',payment_intent:'pi_intake_fixture'}}};
  ctx.setNow(T0+200);
  assert.equal((await (await sendWebhook(ctx,hook)).json()).outcome,'order_paid');
  const order=await (await ctx.call('GET','/v1/reports/orders/'+created.order_id,{token:q.session})).json();
  assert.equal(order.order.status,'awaiting_report'); assert.equal(order.order.request_id,q.id);
  assert.equal(order.order.due_at,T0+200+hours*3600);assert.equal(order.order.deadline_trigger,'payment');
  assert.deepEqual(order.order.answers,q.answers); assert.equal((await get(ctx,q)).status,'paid');
  ctx.setNow(T0+1000);await sendWebhook(ctx,{...hook,id:'evt_paid_repeat'});
  assert.equal((await ctx.db.prepare('SELECT due_at FROM report_orders WHERE id=?').bind(created.order_id).first()).due_at,T0+200+hours*3600);
  assert.equal((await (await checkout(ctx,q)).json()).already_paid,true);
  assert.equal((await ctx.call('POST',`/v1/reports/orders/${created.order_id}/submit`,{token:q.session,body:{answers:q.answers}})).status,409);
});
test('private drafts, schemas and resubmissions: ownership, immutable revisions, new review required',async()=>{
  const ctx=await setup(),q=await request(ctx),other=await signIn(ctx,'other@example.com'),operator=await reviewer(ctx);
  for(const path of [`/v1/reports/requests/${q.id}`,`/v1/ops/requests/${q.id}`]) assert.equal((await ctx.call('GET',path,{token:other.session})).status,path.includes('/ops/')?403:404);
  assert.equal((await ctx.call('POST','/v1/reports/requests',{body:{service:q.service}})).status,401);
  const draft=await ctx.call('POST',`/v1/reports/requests/${q.id}/draft`,{token:q.session,body:{answers:{company_name:'Saved example',status:'approved',reviewed_by:'buyer'}}}); assert.equal(draft.status,200);
  assert.deepEqual((await get(ctx,q)).answers,{company_name:'Saved example'});
  await submit(ctx,q); await submit(ctx,q); assert.equal((await get(ctx,q)).revision,1);
  assert.equal((await review(ctx,q,operator,{action:'needs_information',note:''})).status,400);
  assert.equal((await review(ctx,q,operator,{action:'needs_information',note:'Provide baseline period and task exceptions.'})).status,200);
  assert.equal((await checkout(ctx,q)).status,409);
  q.answers.company_name='Revised company'; await submit(ctx,q);
  assert.equal((await get(ctx,q)).revision,2);
  const history=await ctx.db.prepare('SELECT revision,answers_json FROM report_request_revisions WHERE request_id=? ORDER BY revision').bind(q.id).all();
  assert.equal(history.results.length,2);assert.notEqual(JSON.parse(history.results[0].answers_json).company_name,JSON.parse(history.results[1].answers_json).company_name);
  assert.equal((await review(ctx,q,operator)).status,409);
  assert.equal((await review(ctx,q,operator,{revision:2})).status,200);
  assert.equal((await checkout(ctx,{...q,session:other.session})).status,404);
  assert.equal((await checkout(ctx,q,{service:services[1]})).status,404);
  const schema=await (await ctx.call('GET','/v1/reports/questionnaire/'+q.service+'?intake=1')).json();
  assert.ok(schema.fields.some(f=>f.id==='simulation_and_tests'));assert.ok(schema.fields.every(f=>f.section));
  const queue=await (await ctx.call('GET','/v1/ops/orders',{token:operator})).json();assert.ok(queue.requests.some(r=>r.id===q.id));
});
test('an unsent operator email blocks approval; retry restores the reviewed flow',async()=>{
  const ctx=await setup(),q=await request(ctx),operator=await reviewer(ctx);
  const send=ctx.mailer.send;ctx.mailer.send=async message=>{if(message.to==='javier@integrarobot.com')throw Error('synthetic mail failure');return send(message);};
  await submit(ctx,q); assert.equal((await get(ctx,q)).status,'submitted');
  assert.equal((await review(ctx,q,operator)).status,409);
  const mail=await ctx.db.prepare("SELECT id,status FROM notification_outbox WHERE order_id=? AND kind='request_operator_v1'").bind(q.id).first(); assert.equal(mail.status,'failed');
  ctx.mailer.send=send;
  assert.equal((await ctx.call('POST','/v1/ops/outbox/retry',{token:operator,body:{ids:[mail.id]}})).status,200);
  assert.equal((await review(ctx,q,operator)).status,200);
});
test('rejected information cannot be paid; intake works without checkout readiness',async()=>{
  const ctx=await setup({reportsCheckoutEnabled:false}),q=await request(ctx),operator=await reviewer(ctx);
  await submit(ctx,q);assert.equal((await review(ctx,q,operator)).status,503);
  assert.equal((await review(ctx,q,operator,{action:'reject',note:'This question is outside the report scope.'})).status,200);
  assert.equal((await checkout(ctx,q)).status,409);assert.equal(ctx.reportSessions.size,0);
});
test('approved payment retries expire safely and concurrent clicks share a single order',async()=>{
 const ctx=await setup(),q=await request(ctx),operator=await reviewer(ctx);await submit(ctx,q);await review(ctx,q,operator);
 const starts=await Promise.all([checkout(ctx,q),checkout(ctx,q)]),bodies=await Promise.all(starts.map(r=>r.json()));
 assert.equal(bodies[0].order_id,bodies[1].order_id);assert.equal(ctx.reportSessions.size,1);
 const first=[...ctx.reportSessions.values()][0];ctx.reportSessions.set(first.id,{...first,status:'expired'});ctx.setNow(T0+3*3600);
 const next=await(await checkout(ctx,q)).json();assert.notEqual(next.order_id,bodies[0].order_id);assert.equal(ctx.reportSessions.size,2);
 assert.equal((await get(ctx,q)).status,'approved');
 const old=await ctx.db.prepare('SELECT status FROM report_orders WHERE id=?').bind(bodies[0].order_id).first();assert.equal(old.status,'cancelled');
});

test('component-manufacturing-study: approval is refused while the configured price is still USD, and no payment email is sent',async()=>{
  const ctx=await setup({diversificationPrice:{object:'price',active:true,type:'one_time',currency:'usd',unit_amount:100000,livemode:false}}),q=await request(ctx,'component-manufacturing-study');
  assert.equal((await submit(ctx,q)).status,200);
  const operator=await reviewer(ctx);
  const res=await review(ctx,q,operator);
  assert.equal(res.status,503); assert.equal((await res.json()).error,'price_mismatch');
  assert.equal((await get(ctx,q)).status,'submitted');
  assert.ok(!ctx.mailer.outbox.some(m=>m.subject.startsWith('Payment link ready')));
});

test('diversification stays closed without explicit readiness, even with a valid EUR price',async()=>{
  const {reportCheckoutState}=await import('../src/orders/orders.js');
  const service='component-manufacturing-study';
  assert.equal(reportCheckoutState({config:{reportsCheckoutEnabled:true},service}),'diversification_not_ready');
  assert.equal(reportCheckoutState({config:{reportsCheckoutEnabled:true,diversificationReady:false},service}),'diversification_not_ready');
});
