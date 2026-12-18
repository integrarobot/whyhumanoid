import { diagnosticTransferOnly } from '../orders/services.js';
// Custom report orders (25 Nov 2026). The order exists on the server before checkout, bound to one signed-in account
// and one service; payment is accepted only from a verified Stripe Checkout Session that matches the stored order
// (session id, account, service, mode, amount and currency, paid). The questionnaire is private to the account; the
// final submit is atomic and fixes submitted_at and due_at once. Every email goes through the durable outbox.

import { PAID_ES_FIELDS, PAID_ES_VERSION } from './intake-es.js';
const isPaidEs = o => o.service === DIVERSIFICATION_ID && o.form_version === PAID_ES_VERSION && !o.request_id;
const formUrl = (base,id) => new URL('/es/diversificacion-industrial/solicitud/#pedido='+encodeURIComponent(id),base).href;
const optionsFor = (o,final) => isPaidEs(o) ? {final,fields:PAID_ES_FIELDS} : {final};
import { releasePdf } from '../planner/release.js';
import { requireScopeAcceptance } from '../reports/automation.js';
import { HttpError } from '../http.js';
import { newId } from '../crypto.js';
import { DIVERSIFICATION_ID, DIVERSIFICATION_PAYMENT_CLOSED, INVESTMENT_THESIS_ID, REPORT_SERVICES_BY_ID, REPORTS_LIVE_OPEN, checkReportPrice, diversificationPaymentOpen, deliveryPeriod, reportDeliveryHours, cardPrice } from './services.js';
import { QUESTIONNAIRE_VERSION, progress, validateAnswers } from './questionnaire.js';
import { SUPPORT_EMAIL } from '../support.js';
import { paidStatements } from '../planner/diagnostic.js';

const OPEN_STATUSES = ['awaiting_questionnaire'];
// Checkout Sessions of a report expire 2 hours after the order is created (Stripe allows 30 minutes to 24 hours). An
// unpaid order is reused while at least 15 minutes remain, and replaced only once its session has certainly expired.
export const CHECKOUT_TTL = 2 * 3600;
const MIN_TIME_TO_PAY = 15 * 60;
const EXPIRY_MARGIN = 10 * 60;
const MAX_ANSWERS_BYTES = 120_000;

// Report checkout state for a service: 'ready' or the reason it is closed. Never falls back to another price.
// Fulfilment and recovery must work before anyone can pay (Codex review, 25 Nov 2026): email delivery, signed webhooks,
// an operator notification address and an operator who can open the queue.
export function reportCheckoutState({ config, gateway, mailer, service, purchaseEs = false }) {
  if (diagnosticTransferOnly(config, service)) return 'diagnostic_bank_transfer_only';
  if (service === 'component-manufacturing-study' && (purchaseEs ? !config.diversificationEsPrice : config.diversificationReady !== true)) return 'diversification_not_ready';
  if (!config.reportsCheckoutEnabled) return 'reports_checkout_disabled';
  if (service === DIVERSIFICATION_ID && !purchaseEs && !diversificationPaymentOpen()) return DIVERSIFICATION_PAYMENT_CLOSED;
  if (service === INVESTMENT_THESIS_ID && !config.investmentThesisCheckoutEnabled) return 'investment_thesis_checkout_disabled';
  if (!mailer?.configured) return 'email_not_configured';
  if (!gateway.webhookConfigured) return 'webhook_not_configured';
  if (!config.operatorNotifyEmail) return 'operator_notify_not_configured';
  if (!(config.operatorEmails?.length || config.adminToken)) return 'operator_queue_not_configured';
  if (gateway.mode === 'unconfigured') return 'checkout_not_configured';
  if (gateway.mode !== config.stripeMode) return 'stripe_mode_mismatch';
  if (gateway.mode === 'live' && (!config.allowLiveCheckout || !REPORTS_LIVE_OPEN)) return 'reports_live_closed';
  return 'ready';
}
const priceIdFor = (config, service) => config.reportPriceIds?.[service] ?? null;

const fmtUtc = (t) => new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const fmtMadrid = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', dateStyle: 'long', timeStyle: 'short' }).format(new Date(t * 1000)) + ' (Madrid time)';

// What the customer sees of an order. Answers only for the owner, through private responses.
export function publicOrder(row, { withAnswers = false } = {}) {
  const service = REPORT_SERVICES_BY_ID.get(row.service);
  const draft = row.draft_json ? JSON.parse(row.draft_json) : {};
  const submitted = row.submitted_json ? JSON.parse(row.submitted_json) : null;
  return {
    id: row.id,
    request_id: row.request_id ?? null,
    deadline_trigger: row.request_id || isPaidEs(row) ? 'payment' : 'questionnaire',
    service: row.service,
    service_name: service?.name ?? row.service,
    status: row.status,
    amount: row.amount,
    currency: row.currency.toUpperCase(),
    created_at: row.created_at,
    paid_at: row.paid_at,
    draft_saved_at: row.draft_saved_at,
    submitted_at: row.submitted_at,
    due_at: row.due_at,
    delivery_hours: reportDeliveryHours(row.service, row.currency),
    due_utc: row.due_at ? fmtUtc(row.due_at) : null,
    due_madrid: row.due_at ? fmtMadrid(row.due_at) : null,
    delivered_at: row.delivered_at,
    progress: progress(row.service, submitted ?? draft, isPaidEs(row) ? PAID_ES_FIELDS : undefined),
    ...(withAnswers ? { form_version: row.form_version, answers: submitted ?? draft, submitted: Boolean(submitted) } : {}),
  };
}

async function ownOrder(db, accountId, orderId) {
  const row = await db.prepare('SELECT * FROM report_orders WHERE id = ?').bind(orderId).first();
  // Another account's order answers exactly like a missing one.
  if (!row || row.account_id !== accountId) throw new HttpError(404, 'order_not_found');
  return row;
}

export async function listOrders(db, accountId) {
  const { results } = await db.prepare('SELECT * FROM report_orders WHERE account_id = ? ORDER BY created_at DESC LIMIT 50').bind(accountId).all();
  return results.map((r) => publicOrder(r));
}

export async function getOrder(db, accountId, orderId) {
  return publicOrder(await ownOrder(db, accountId, orderId), { withAnswers: true });
}

// Creates (or reuses) the order and its Checkout Session. The amount, currency and return addresses come from the
// server; the client sends only the service id.
export async function startReportCheckout({ db, config, gateway, mailer, account, service, requestId = null, purchaseEs = false, billingEs, now, appUrl, notify }) {
  if (!REPORT_SERVICES_BY_ID.has(service)) throw new HttpError(400, 'unknown_service');
  let approvedRequest = null;
  const direct = purchaseEs && service === DIVERSIFICATION_ID && !requestId;
  if (direct && (billingEs?.company !== true || typeof billingEs.postcode !== 'string' ||
      !/^(?:0[1-9]|[12]\d|3[0-46-79]|4\d|50)\d{3}$/.test(billingEs.postcode))) throw new HttpError(400, 'outside_es_business_area');
  if (!requestId && diagnosticTransferOnly(config, service)) throw new HttpError(409, 'diagnostic_bank_transfer_only');
  const legacyOnly = !direct && service !== INVESTMENT_THESIS_ID && !requestId;
  if (!direct && service !== INVESTMENT_THESIS_ID) {
    if (requestId) {
      approvedRequest = await db.prepare('SELECT * FROM report_requests WHERE id = ?').bind(requestId).first();
      if (!approvedRequest || approvedRequest.account_id !== account.accountId || approvedRequest.service !== service) throw new HttpError(404, 'request_not_found');
      if (approvedRequest.status === 'paid' && approvedRequest.order_id) return { order_id: approvedRequest.order_id, already_paid: true, url: `${appUrl}#reports/${approvedRequest.order_id}` };
      if(approvedRequest.reviewed_by?.startsWith('service:autonomous-diagnostic-')&&!config.reportAutomation?.enabled)throw new HttpError(503,'automation_unavailable');
      if(config.reportAutomation?.enabled) await requireScopeAcceptance(db,approvedRequest);
      if (approvedRequest.status !== 'approved' || !approvedRequest.approved_at || approvedRequest.approved_revision !== approvedRequest.revision) throw new HttpError(409, 'information_review_required');
    } else {
      const legacy = await db.prepare("SELECT id FROM report_orders WHERE account_id = ? AND service = ? AND status = 'pending_payment' AND request_id IS NULL").bind(account.accountId, service).first();
      if (!legacy) throw new HttpError(409, 'information_review_required');
    }
  }
  const state = reportCheckoutState({ config, gateway, mailer, service, purchaseEs: direct });
  if (state !== 'ready') throw new HttpError(503, state);
  const priceId = direct ? config.diversificationEsPrice : priceIdFor(config, service);
  if (!priceId) throw new HttpError(503, 'report_price_not_configured');
  let price;
  try { price = await gateway.retrievePrice(priceId); } catch { throw new HttpError(503, 'price_lookup_failed'); }
  if (checkReportPrice(price, { mode: gateway.mode, service }).length) throw new HttpError(503, 'price_mismatch');

  // One unpaid order per account and service, enforced by the database (unique index report_orders_one_pending,
  // migration 0005), so two tabs or a double click get the same order and the same Checkout Session (Stripe
  // idempotency key per order). Each session expires at a fixed time (CHECKOUT_TTL); an unpaid order whose session has
  // certainly expired is marked cancelled before a new one is made, so it can never be paid afterwards.
  const pending = () => db
    .prepare(`SELECT * FROM report_orders WHERE account_id = ? AND service = ? AND status = 'pending_payment' AND ${approvedRequest ? 'request_id = ?' : 'request_id IS NULL'} ORDER BY created_at LIMIT 1`)
    .bind(account.accountId, service, ...(approvedRequest ? [approvedRequest.id] : []))
    .first();
  let order = await pending();
  // An unpaid order created under earlier terms (the USD diversification price before 16 Dec 2026) is never sent to a
  // checkout in another currency or amount: its stored terms stay as they were and it cannot be paid at the new price.
  if (order && direct !== isPaidEs(order)) throw new HttpError(409, 'order_terms_changed');
  if (order && (order.currency !== price.currency || order.amount !== price.unit_amount)) throw new HttpError(409, 'order_terms_changed');
  if (order?.checkout_session_id) {
    // Ask Stripe what really happened to the stored session before reusing or replacing it (Codex review): a session
    // can be paid while its webhook is still on its way. Never assume unpaid.
    let live;
    try { live = await gateway.retrieveCheckoutSession(order.checkout_session_id); } catch { throw new HttpError(503, 'checkout_status_unknown_retry'); }
    if (live?.payment_status === 'paid') {
      // Paid: record it on the original order (with its emails) and send the buyer to its questionnaire. No new session.
      await applyReportSession({ db, config, session: live, now, notify });
      const paid = await db.prepare('SELECT id, status FROM report_orders WHERE id = ?').bind(order.id).first();
      if (paid?.status !== 'awaiting_questionnaire' && paid?.status !== 'awaiting_report') throw new HttpError(409, 'payment_needs_review');
      return { order_id: order.id, already_paid: true, url: `${appUrl}#reports/${order.id}` };
    }
    if (live?.status === 'complete') throw new HttpError(409, 'payment_processing'); // a delayed method: wait for Stripe
    if (live?.status === 'expired') {
      await db.prepare("UPDATE report_orders SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE id = ? AND status = 'pending_payment'").bind(now, now, order.id).run();
      order = null;
    } else if (now >= order.created_at + CHECKOUT_TTL - MIN_TIME_TO_PAY) {
      // Still open but about to expire: wait for it rather than risk two payable sessions.
      throw new HttpError(409, 'checkout_expiring_retry_shortly');
    }
  } else if (order && now >= order.created_at + CHECKOUT_TTL + EXPIRY_MARGIN) {
    // No session was ever created for this order (Stripe failed at creation), so nothing can have been paid.
    await db.prepare("UPDATE report_orders SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE id = ? AND status = 'pending_payment' AND checkout_session_id IS NULL").bind(now, now, order.id).run();
    order = null;
  }
  if (!order) {
    if (legacyOnly) throw new HttpError(409, 'information_review_required');
    const terms = cardPrice(service);
    await db
      .prepare(`INSERT OR IGNORE INTO report_orders (id, account_id, service, status, mode, price_id, amount, currency, created_at, updated_at, request_id, submitted_json, submitted_at, form_version)
                VALUES (?, ?, ?, 'pending_payment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(newId('ord'), account.accountId, service, gateway.mode, priceId, terms.unitAmount, terms.currency, now, now, approvedRequest?.id ?? null, approvedRequest?.submitted_json ?? null, approvedRequest?.submitted_at ?? null, direct ? PAID_ES_VERSION : approvedRequest?.form_version ?? null)
      .run();
    // Whoever inserted, every concurrent request now reads the same single unpaid order.
    order = await pending();
    if (!order) throw new HttpError(409, 'another_report_payment_pending');
  }
  if (order.checkout_session_id && order.checkout_url) return { order_id: order.id, url: order.checkout_url };
  let session;
  try {
    session = await gateway.createReportCheckoutSession({
      purchaseEs: isPaidEs(order),
      priceId: order.price_id,
      orderId: order.id,
      accountId: account.accountId,
      service,
      email: account.email,
      customerId: account.stripeCustomerId ?? null,
      expiresAt: order.created_at + CHECKOUT_TTL,
      successUrl: direct ? formUrl(appUrl,order.id) : `${appUrl}?report_checkout=success&order=${order.id}#reports`,
      cancelUrl: direct ? new URL('/es/diversificacion-industrial/',appUrl).href : `${appUrl}?report_checkout=cancelled&order=${order.id}#reports`,
      idempotencyKey: `report-checkout-${order.id}`,
    });
  } catch {
    // A concurrent request holding the same idempotency key, or Stripe unavailable: the stored session wins if any.
    const stored = await pending();
    if (stored?.id === order.id && stored.checkout_url) return { order_id: stored.id, url: stored.checkout_url };
    throw new HttpError(503, 'checkout_in_progress_retry');
  }
  await db.prepare('UPDATE report_orders SET checkout_session_id = ?, checkout_url = ?, updated_at = ? WHERE id = ? AND checkout_session_id IS NULL').bind(session.id, session.url, now, order.id).run();
  const saved = await db.prepare('SELECT checkout_url FROM report_orders WHERE id = ?').bind(order.id).first();
  return { order_id: order.id, url: saved?.checkout_url ?? session.url };
}

// A Checkout Session (from a signed webhook or retrieved server-side from Stripe) is checked against the stored order.
// Returns the outcome; changes the order only from pending_payment, once.
export async function applyReportSession({ db, config, session, now, notify, eventType = null }) {
  if (session?.mode !== 'payment') return 'ignored_mode';
  const orderId = session.metadata?.wh_order_id;
  if (!orderId) return 'unmapped';
  const order = await db.prepare('SELECT * FROM report_orders WHERE id = ?').bind(orderId).first();
  if (!order) return 'unmapped';
  const mismatch =
    order.checkout_session_id !== session.id ||
    (session.client_reference_id ?? session.metadata?.wh_account_id) !== order.account_id ||
    session.metadata?.wh_service !== order.service ||
    Boolean(session.livemode) !== (order.mode === 'live') ||
    (isPaidEs(order) ? (session.amount_subtotal !== order.amount ||
      session.total_details?.amount_tax !== 21000 || session.amount_total !== 121000)
      : session.amount_total !== order.amount) ||
    String(session.currency ?? '').toLowerCase() !== order.currency;
  if (mismatch) return 'order_mismatch';
  if (session.status === 'expired') {
    const r = await db.prepare("UPDATE report_orders SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE id = ? AND status = 'pending_payment'").bind(now, now, order.id).run();
    return r.meta.changes ? 'order_cancelled' : 'ignored_state';
  }
  if (eventType === 'checkout.session.async_payment_failed') {
    const r = await db.prepare("UPDATE report_orders SET status = 'payment_failed', updated_at = ? WHERE id = ? AND status = 'pending_payment'").bind(now, order.id).run();
    return r.meta.changes ? 'payment_failed' : 'ignored_state';
  }
  // Delayed payment methods complete the session unpaid first; the order waits for async_payment_succeeded.
  if (session.payment_status !== 'paid') return 'not_paid';
  const request = order.request_id ? await db.prepare('SELECT * FROM report_requests WHERE id = ?').bind(order.request_id).first() : null;
  if (order.request_id && (!request || !['approved','paid'].includes(request.status) || request.approved_revision !== request.revision || !request.approved_at)) return 'information_review_required';
  const paidAt = order.paid_at ?? now;
  const dueAt = request || isPaidEs(order) ? (order.due_at ?? paidAt + reportDeliveryHours(order.service, order.currency) * 3600) : null;
  // The state change and its emails are one transaction (D1 batch): if writing an email fails, the order stays unpaid
  // here, the webhook answers 500 and Stripe redelivers. An order already paid gets any missing email repaired.
  const account = await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(order.account_id).first();
  const results = await db.batch([
    db.prepare("UPDATE report_orders SET status = ?, paid_at = ?, payment_intent_id = ?, due_at = ?, updated_at = ? WHERE id = ? AND status IN ('pending_payment', 'payment_failed')")
      .bind(request ? 'awaiting_report' : 'awaiting_questionnaire', paidAt, typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null, dueAt, now, order.id),
    ...(request ? [db.prepare("UPDATE report_requests SET status='paid',order_id=?,updated_at=? WHERE id=? AND status='approved' AND EXISTS(SELECT 1 FROM report_orders WHERE id=? AND paid_at IS NOT NULL)").bind(order.id,now,request.id,order.id)] : []),
    ...paidMessages({...order,paid_at:paidAt,due_at:dueAt}, account.email, config).map((m) => outboxStatement(db, now, m, 'paid_at IS NOT NULL')),
    // Deployment Planner (2 Dec 2026): a request made from a case links its pending Planner right to this order, once.
    ...(request?.case_id ? paidStatements(db, order.id, now) : []),
  ]);
  const repaired = results.slice(1).some((x) => x?.meta?.changes);
  if (results[0].meta.changes || repaired) notify?.();
  return results[0].meta.changes ? 'order_paid' : repaired ? 'already_paid_repaired' : 'already_paid';
}

// The emails of each step, from the stored order (so a repair writes what the original step would have written).
function paidMessages(order, email, config) {
  const service = REPORT_SERVICES_BY_ID.get(order.service);
  const hours = reportDeliveryHours(order.service, order.currency);
  if (order.request_id) return [
    {orderId:order.id,kind:'customer_paid',to:email,subject:`Payment received: ${service.name} is in preparation`,body:`Your company information was approved before payment. Your report will be emailed by ${fmtUtc(order.due_at)} (${fmtMadrid(order.due_at)}), within ${deliveryPeriod(hours)} of confirmed payment.\n\nReview your order: ${config.appUrl}#reports/${order.id}\nQuestions: ${SUPPORT_EMAIL}`},
    ...(config.operatorNotifyEmail ? [{orderId:order.id,kind:'operator_paid',to:config.operatorNotifyEmail,subject:`[Why Humanoid?] Approved brief paid: ${order.id}`,body:`${service.name}: the reviewed information is paid and ready for work. Report due by ${fmtUtc(order.due_at)} (${fmtMadrid(order.due_at)}).\n\nQueue: ${config.appUrl}#ops/${order.id}`}]:[]),
  ];
  const amount = new Intl.NumberFormat('en-GB', { style: 'currency', currency: order.currency, minimumFractionDigits: 0 }).format(order.amount / 100);
  if (isPaidEs(order)) return [
    {orderId:order.id,kind:'customer_paid',to:email,subject:'Pago confirmado · Completa el cuestionario de tu empresa',
    body:`Hemos recibido el pago del informe de diversificación industrial. Abre el formulario privado con esta dirección de correo:\n\n${formUrl(config.appUrl,order.id)}\n\nCompleta los datos cuanto antes para que podamos preparar tu informe. El plazo de siete días empieza con el pago y termina el ${new Date(order.due_at*1000).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})} (hora de Madrid).\nPedido ${order.id}`},
    ...(config.operatorNotifyEmail ? [{orderId:order.id,kind:'operator_paid',to:config.operatorNotifyEmail,subject:'Diversificación pagada · '+order.id,body:'Pendiente de cuestionario. Entrega antes de '+fmtUtc(order.due_at)+'. '+config.appUrl+'#ops'}]:[])
  ];
  const brief = order.service === INVESTMENT_THESIS_ID ? 'for the company you want researched' : 'about your company';
  return [
    { orderId: order.id, kind: 'customer_paid', to: email,
      subject: `Payment received: your ${service.name} questionnaire is open`,
      body:
        `Thank you. Your payment for the ${service.name} (${amount}) has been received.\n\n` +
        `Next step: complete the private questionnaire ${brief}. Sign in with this email address at ${config.appUrl}#reports to open it. Your answers are saved as you go.\n\n` +
        `We will email your report within ${hours} hours of receiving your completed questionnaire. The ${hours} hours start when you submit it, not at payment.\n\n` +
        `Questions: ${SUPPORT_EMAIL}\nOrder reference: ${order.id}` },
    ...(config.operatorNotifyEmail ? [{ orderId: order.id, kind: 'operator_paid', to: config.operatorNotifyEmail,
      subject: `[Why Humanoid?] Paid order ${order.id}: ${service.name}`,
      body: `A ${service.name} order was paid (${order.mode} mode). The questionnaire is open; the ${hours}-hour clock starts when it is submitted.\n\nQueue: ${config.appUrl}#ops` }] : []),
  ];
}
function submittedMessages(order, email, config) {
  const service = REPORT_SERVICES_BY_ID.get(order.service);
  const [at, due] = [order.submitted_at, order.due_at];
  if(isPaidEs(order)) return [
    {orderId:order.id,kind:'customer_submitted',to:email,subject:'Cuestionario recibido · Informe de diversificación industrial',body:`Hemos recibido tu información. Te enviaremos el informe antes del ${new Date(due*1000).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})} (hora de Madrid).\n${formUrl(config.appUrl,order.id)}`},
    ...(config.operatorNotifyEmail ? [{orderId:order.id,kind:'operator_submitted',to:config.operatorNotifyEmail,subject:'Preparar informe · '+order.id,body:`Cuestionario recibido. Entrega antes de ${fmtUtc(due)}. ${config.appUrl}#ops/${order.id}`}]:[])
  ];
  return [
    { orderId: order.id, kind: 'customer_submitted', to: email,
      subject: `Questionnaire received: your ${service.name} is due by ${fmtUtc(due)}`,
      body:
        `We received your completed questionnaire on ${fmtUtc(at)}.\n\n` +
        `We will email your report (PDF) to this address by ${fmtUtc(due)} (${fmtMadrid(due)}).\n\n` +
        `You can review what you sent at ${config.appUrl}#reports. If something needs correcting, reply to ${SUPPORT_EMAIL}; the deadline stays as above.\n\nOrder reference: ${order.id}` },
    ...(config.operatorNotifyEmail ? [{ orderId: order.id, kind: 'operator_submitted', to: config.operatorNotifyEmail,
      subject: `[Why Humanoid?] Questionnaire submitted ${order.id}: due ${fmtUtc(due)}`,
      body: `${service.name} questionnaire submitted at ${fmtUtc(at)}. Report due by ${fmtUtc(due)} (${fmtMadrid(due)}).\n\nThe answers are in the queue (sign in as an operator): ${config.appUrl}#ops` }] : []),
  ];
}
// One outbox row, written only if the order is in the state the email belongs to (`condition`, SQL on report_orders),
// and only once per order and kind (UNIQUE (order_id, kind) with INSERT OR IGNORE).
function outboxStatement(db, now, m, condition, params = []) {
  return db
    .prepare(`INSERT OR IGNORE INTO notification_outbox (id, order_id, kind, to_email, subject, body, status, attempts, next_attempt_at, created_at)
              SELECT ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ? WHERE EXISTS (SELECT 1 FROM report_orders WHERE id = ? AND ${condition})`)
    .bind(newId('ntf'), m.orderId, m.kind, m.to, m.subject, m.body, now, now, m.orderId, ...params);
}

// Writes any missing email of the steps an order has passed (payment, submission), from its stored timestamps.
// Never changes the order. Returns true when something was missing.
export async function repairOrderNotifications({ db, config, order, now }) {
  const account = await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(order.account_id).first();
  const statements = [
    ...(order.paid_at ? paidMessages(order, account.email, config).map((m) => outboxStatement(db, now, m, 'paid_at IS NOT NULL')) : []),
    ...(order.submitted_at && !order.request_id ? submittedMessages(order, account.email, config).map((m) => outboxStatement(db, now, m, 'submitted_at IS NOT NULL')) : []),
  ];
  if (!statements.length) return false;
  return (await db.batch(statements)).some((x) => x?.meta?.changes);
}

// Server-side reconciliation for a delayed webhook: the owner asks, the server retrieves the session from Stripe.
export async function reconcileOrder({ db, config, gateway, accountId, orderId, now, notify }) {
  const order = await ownOrder(db, accountId, orderId);
  if (order.status !== 'pending_payment' || !order.checkout_session_id) {
    if (await repairOrderNotifications({ db, config, order, now })) notify?.();
    return publicOrder(order, { withAnswers: true });
  }
  let session;
  try { session = await gateway.retrieveCheckoutSession(order.checkout_session_id); } catch { throw new HttpError(503, 'stripe_unavailable'); }
  await applyReportSession({ db, config, session, now, notify });
  return getOrder(db, accountId, orderId);
}

export async function saveDraft({ db, accountId, orderId, answers, now }) {
  const order = await ownOrder(db, accountId, orderId);
  if (!OPEN_STATUSES.includes(order.status)) throw new HttpError(409, order.status === 'pending_payment' ? 'payment_not_confirmed' : 'questionnaire_closed');
  const result = validateAnswers(order.service, answers, optionsFor(order,false));
  if (result.error === 'unknown_service' || result.error === 'invalid_answers' && !result.answers) throw new HttpError(400, result.error);
  if (result.problems?.length) return { saved: false, problems: result.problems };
  const json = JSON.stringify(result.answers);
  if (json.length > MAX_ANSWERS_BYTES) throw new HttpError(413, 'answers_too_large');
  await db.prepare("UPDATE report_orders SET draft_json = ?, draft_saved_at = ?, updated_at = ? WHERE id = ? AND status = 'awaiting_questionnaire'").bind(json, now, now, orderId).run();
  return { saved: true, draft_saved_at: now, progress: progress(order.service, result.answers, isPaidEs(order) ? PAID_ES_FIELDS : undefined) };
}

// The final submit. Validates everything on the server, then one conditional UPDATE moves the order from
// awaiting_questionnaire to awaiting_report with the answer snapshot, the form version, submitted_at and due_at.
// A repeated submit finds the order already submitted and returns it unchanged: the deadline never moves.
export async function submitQuestionnaire({ db, config, accountId, orderId, answers, now, notify }) {
  const order = await ownOrder(db, accountId, orderId);
  if (order.request_id) throw new HttpError(409, 'use_company_request');
  if (order.submitted_at) {
    // Already submitted: nothing changes, but a missing confirmation or operator email is written now.
    if (await repairOrderNotifications({ db, config, order, now })) notify?.();
    return { submitted: true, already: true, order: publicOrder(order, { withAnswers: true }) };
  }
  if (order.status !== 'awaiting_questionnaire') throw new HttpError(409, order.status === 'pending_payment' ? 'payment_not_confirmed' : 'questionnaire_closed');
  const result = validateAnswers(order.service, answers, optionsFor(order,true));
  if (result.error) return { submitted: false, problems: result.problems ?? [{ field: null, problem: result.error }] };
  const json = JSON.stringify(result.answers);
  if (json.length > MAX_ANSWERS_BYTES) throw new HttpError(413, 'answers_too_large');
  const due = isPaidEs(order) ? order.due_at : now + reportDeliveryHours(order.service, order.currency) * 3600;
  const account = await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(accountId).first();
  // One transaction: the submission (answers, form version, submitted_at, due_at) and its two emails. The emails are
  // written only by the request whose submission won (submitted_at = this request's time).
  const results = await db.batch([
    db.prepare(`UPDATE report_orders SET status = 'awaiting_report', submitted_json = ?, form_version = ?, submitted_at = ?, due_at = ?, draft_json = ?, draft_saved_at = ?, updated_at = ?
                 WHERE id = ? AND status = 'awaiting_questionnaire' AND submitted_at IS NULL`)
      .bind(json, isPaidEs(order) ? PAID_ES_VERSION : QUESTIONNAIRE_VERSION, now, due, json, now, now, orderId),
    ...submittedMessages({ ...order, submitted_at: now, due_at: due }, account.email, config).map((m) => outboxStatement(db, now, m, 'submitted_at = ?', [now])),
  ]);
  const row = await db.prepare('SELECT * FROM report_orders WHERE id = ?').bind(orderId).first();
  if (!results[0].meta.changes) return { submitted: true, already: true, order: publicOrder(row, { withAnswers: true }) };
  notify?.();
  return { submitted: true, already: false, order: publicOrder(row, { withAnswers: true }) };
}

// ---- Outbox ---------------------------------------------------------------------------------------------------


const BACKOFF = [60, 300, 900, 3600, 3 * 3600, 6 * 3600, 12 * 3600];
// Sends due messages; a failure is retried with backoff and stays visible in the queue. Returns counts.
export async function deliverOutbox({ db, mailer, now, limit = 20, ids = null }) {
  if (!mailer?.configured) return { sent: 0, failed: 0, skipped: 'email_not_configured' };
  const { results } = ids
    ? await db.prepare(`SELECT * FROM notification_outbox WHERE status != 'sent' AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()
    : await db.prepare("SELECT * FROM notification_outbox WHERE status != 'sent' AND next_attempt_at <= ? ORDER BY next_attempt_at LIMIT ?").bind(now, limit).all();
  let sent = 0;
  let failed = 0;
  for (const m of results) {
    try {
      let attachments;
      if(m.kind==='planner_ready') {
        const release=await db.prepare("SELECT id,pdf_bytes FROM planner_releases WHERE order_id=? AND status='issued'").bind(m.order_id).first();
        if(!release)throw new Error('delivery_release_missing');
        const bytes=await releasePdf(db,release.id);
        if(!bytes||bytes.length!==release.pdf_bytes)throw new Error('delivery_pdf_missing');
        let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.slice(i,i+0x8000));
        attachments=[{filename:'why-humanoid-diagnostic.pdf',content:btoa(binary)}];
      }
      await mailer.send({ to: m.to_email, subject: m.subject, text: m.body, idempotencyKey: m.id, ...(attachments?{attachments}:{}) });
      await db.prepare("UPDATE notification_outbox SET status = 'sent', sent_at = ?, attempts = attempts + 1, last_error = NULL WHERE id = ? AND status != 'sent'").bind(now, m.id).run();
      sent += 1;
    } catch (error) {
      const wait = BACKOFF[Math.min(m.attempts, BACKOFF.length - 1)];
      await db.prepare("UPDATE notification_outbox SET status = 'failed', attempts = attempts + 1, next_attempt_at = ?, last_error = ? WHERE id = ? AND status != 'sent'").bind(now + wait, String(error?.message ?? error).slice(0, 300), m.id).run();
      failed += 1;
    }
  }
  return { sent, failed };
}

// ---- Operator queue ------------------------------------------------------------------------------------------

export async function operatorQueue(db, now) {
  // Every paid order, and unpaid ones from the last 7 days; work first (submitted, by deadline), then open questionnaires.
  const { results } = await db.prepare("SELECT * FROM report_orders WHERE status != 'pending_payment' OR created_at > ? ORDER BY CASE status WHEN 'awaiting_report' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'awaiting_questionnaire' THEN 2 ELSE 3 END, due_at, created_at DESC LIMIT 200").bind(now - 7 * 86400).all();
  const { results: outbox } = await db.prepare("SELECT id, order_id, kind, to_email, status, attempts, next_attempt_at, last_error, created_at, sent_at FROM notification_outbox ORDER BY created_at DESC LIMIT 200").all();
  const emails = new Map();
  for (const r of results) if (!emails.has(r.account_id)) emails.set(r.account_id, (await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(r.account_id).first())?.email);
  return {
    orders: results.map((r) => ({ ...publicOrder(r), mode: r.mode, account_email: emails.get(r.account_id), operator_note: r.operator_note, started_at: r.started_at, delivery_note: r.delivery_note })),
    outbox,
  };
}

export async function operatorOrder(db, orderId) {
  const row = await db.prepare('SELECT * FROM report_orders WHERE id = ?').bind(orderId).first();
  if (!row) throw new HttpError(404, 'order_not_found');
  const account = await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(row.account_id).first();
  const { results: outbox } = await db.prepare('SELECT id, kind, to_email, status, attempts, next_attempt_at, last_error, sent_at FROM notification_outbox WHERE order_id = ? ORDER BY created_at').bind(orderId).all();
  return { ...publicOrder(row, { withAnswers: true }), mode: row.mode, account_email: account?.email, operator_note: row.operator_note, started_at: row.started_at, delivery_note: row.delivery_note, outbox };
}

// The operator records the work state. "delivered" is a record that the PDF was emailed by the operator, with a note
// (for example the date and address it was sent to); the system does not send the PDF itself.
export async function operatorUpdate(db, orderId, { status, note }, now) {
  const row = await db.prepare('SELECT * FROM report_orders WHERE id = ?').bind(orderId).first();
  if (!row) throw new HttpError(404, 'order_not_found');
  const text = String(note ?? '').trim().slice(0, 2000) || null;
  if (status === 'in_progress') {
    if (row.status !== 'awaiting_report') throw new HttpError(409, 'not_awaiting_report');
    await db.prepare("UPDATE report_orders SET status = 'in_progress', started_at = ?, operator_note = COALESCE(?, operator_note), updated_at = ? WHERE id = ?").bind(now, text, now, orderId).run();
  } else if (status === 'delivered') {
    // The Robot integration diagnostic is delivered only as the PDF together with the populated Deployment Planner, in
    // one step of the release flow (server/src/planner/release.js); never by this PDF-only record.
    if (row.service === 'humanoid-adoption-assessment') throw Object.assign(new HttpError(409, 'use_planner_release'), { body: { path: `#ops/planner/${orderId}` } });
    if (!['awaiting_report', 'in_progress'].includes(row.status)) throw new HttpError(409, 'not_submitted');
    if (!text) throw new HttpError(400, 'delivery_note_required');
    await db.prepare("UPDATE report_orders SET status = 'delivered', delivered_at = ?, delivery_note = ?, updated_at = ? WHERE id = ?").bind(now, text, now, orderId).run();
  } else if (status === 'note') {
    await db.prepare('UPDATE report_orders SET operator_note = ?, updated_at = ? WHERE id = ?').bind(text, now, orderId).run();
  } else {
    throw new HttpError(400, 'invalid_status');
  }
  return operatorOrder(db, orderId);
}
