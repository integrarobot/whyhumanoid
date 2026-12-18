// Diversification payment gate (Codex review of 653168d0, 17 Dec 2026). The package can be requested and reviewed for
// sufficiency, but no approval email with a payment link and no checkout exist until a reviewed code change opens
// payment, even with a correct one-time EUR 1,000 price exclusive of tax. The other reports are unaffected.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { setup, signIn, operatorSignIn, T0 } from './helpers.js';
import { intakeQuestionnaireFor } from '../src/orders/questionnaire.js';
import { DIVERSIFICATION_PAYMENT_OPEN, checkReportPrice, diversificationPaymentOpen } from '../src/orders/services.js';
import { reportCheckoutState } from '../src/orders/orders.js';

const DV = 'component-manufacturing-study';
const IA = 'humanoid-adoption-assessment';
const full = (service) => Object.fromEntries(intakeQuestionnaireFor(service).fields.filter((f) => f.required).map((f) => [f.id,
  f.kind === 'ack' ? true : f.kind === 'select' ? f.options[0][0] : f.kind === 'multi' ? [f.options[0][0]] : f.kind === 'tasks' ? ['Move containers, 8kg, 100 per hour, current failures unknown'] : f.kind === 'url' ? 'https://example.com' : 'Synthetic company information']));

test('the gate is closed in code and nothing in the server can open it', () => {
  assert.equal(DIVERSIFICATION_PAYMENT_OPEN, false);
  assert.equal(diversificationPaymentOpen(), false);
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
  const callers = walk(new URL('../src', import.meta.url).pathname).filter((f) => f.endsWith('.js'))
    .filter((f) => /setDiversificationPaymentOpenForTests\s*\(/.test(readFileSync(f, 'utf8').replace(/export function setDiversificationPaymentOpenForTests\s*\(/, '')));
  assert.deepEqual(callers, []);
});

test('a ready Stripe configuration cannot open card checkout for either company report', async () => {
  const ctx = await setup();
  const deps = { config: ctx.config, gateway: ctx.gateway, mailer: ctx.mailer };
  assert.equal(reportCheckoutState({ ...deps, service: IA }), 'diagnostic_bank_transfer_only');
  const {session:token} = await signIn(ctx);
  for (const [route,status] of [['requests',409],['orders',409]]) {
    const res = await ctx.call('POST','/v1/reports/'+route,{token,body:{service:IA}});
    assert.equal(res.status,status);
    assert.equal((await res.json()).error,'diagnostic_bank_transfer_only');
  }
  for(const table of ['report_requests','report_orders']) assert.equal((await ctx.db.prepare('SELECT count(*) AS n FROM '+table).first()).n,0);
  assert.equal(reportCheckoutState({ ...deps, service: DV }), 'diversification_payment_closed');
  const services = await (await ctx.call('GET', '/v1/reports/services')).json();
  const dv = services.services.find((s) => s.id === DV);
  assert.equal(dv.checkout_available, false);
});

test('a tax-inclusive or unspecified EUR price never matches the diversification terms', () => {
  const base = { active: true, type: 'one_time', currency: 'eur', unit_amount: 100000, livemode: false };
  assert.deepEqual(checkReportPrice({ ...base, tax_behavior: 'exclusive' }, { mode: 'test', service: DV }), []);
  assert.ok(checkReportPrice({ ...base, tax_behavior: 'inclusive' }, { mode: 'test', service: DV }).some((p) => /tax_behavior/.test(p)));
  assert.ok(checkReportPrice({ ...base, tax_behavior: 'unspecified' }, { mode: 'test', service: DV }).some((p) => /tax_behavior/.test(p)));
  assert.ok(checkReportPrice(base, { mode: 'test', service: DV }).some((p) => /tax_behavior/.test(p)));
});

test('no direct bypass: request, review and checkout all stop before any payment link or Stripe session', async () => {
  const ctx = await setup();
  const buyer = await signIn(ctx, 'requester@example.com');
  const made = await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: DV } });
  assert.equal(made.status, 200);
  const id = (await made.json()).request.id;
  assert.equal((await ctx.call('POST', `/v1/reports/requests/${id}/submit`, { token: buyer.session, body: { answers: full(DV) } })).status, 200);
  const operator = (await operatorSignIn(ctx)).session;
  const approve = await ctx.call('POST', `/v1/ops/requests/${id}/review`, { token: operator, body: { action: 'approve', revision: 1, sufficient: true } });
  assert.equal(approve.status, 503);
  assert.equal((await approve.json()).error, 'report_payment_unavailable');
  const row = await ctx.db.prepare('SELECT status FROM report_requests WHERE id=?').bind(id).first();
  assert.equal(row.status, 'submitted', 'the request stays awaiting review');
  assert.ok(!ctx.mailer.outbox.some((m) => m.subject.startsWith('Payment link ready')));
  // Checkout straight away, with and without the request, and with a request forced to approved in the database.
  for (const body of [{ service: DV }, { service: DV, request_id: id }]) {
    const res = await ctx.call('POST', '/v1/reports/orders', { token: buyer.session, body });
    assert.ok([409, 503].includes(res.status));
  }
  await ctx.db.prepare("UPDATE report_requests SET status='approved', approved_at=?, approved_revision=revision WHERE id=?").bind(T0, id).run();
  const forced = await ctx.call('POST', '/v1/reports/orders', { token: buyer.session, body: { service: DV, request_id: id } });
  assert.equal(forced.status, 503);
  assert.equal((await forced.json()).error, 'diversification_payment_closed');
  // A legacy unpaid order without a request is not sent to checkout either, and stays as stored.
  const account = await ctx.db.prepare('SELECT id FROM accounts WHERE email=?').bind('requester@example.com').first();
  await ctx.db.prepare("INSERT INTO report_orders(id,account_id,service,status,mode,price_id,amount,currency,created_at,updated_at) VALUES('ord_dv_legacy',?,?,'pending_payment','test','price_x',100000,'usd',?,?)").bind(account.id, DV, T0, T0).run();
  const legacy = await ctx.call('POST', '/v1/reports/orders', { token: buyer.session, body: { service: DV } });
  assert.equal(legacy.status, 503);
  const kept = await ctx.db.prepare('SELECT status, amount, currency FROM report_orders WHERE id=?').bind('ord_dv_legacy').first();
  assert.deepEqual({ ...kept }, { status: 'pending_payment', amount: 100000, currency: 'usd' });
  assert.equal(ctx.reportSessions.size, 0, 'no Stripe Checkout Session was created');
});
