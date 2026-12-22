// Why Humanoid? Daily signup (2 Dec 2026): double opt-in. A request stores a pending consent record and emails a
// one-time confirmation link; the click confirms it and only then is the address added to the provider's sending list
// (server/src/newsletter/provider.js). Nothing here sends the briefing itself, creates broadcasts or imports contacts.
//
// Privacy: consent records live only in D1 (migration 0009). The token is stored as its SHA-256 only and travels in
// the link's #fragment, so it never reaches server logs or referrers. Counters reuse the expiring usage_counters table
// under their own "newsletter:" namespace, with hashed keys only. Answers never reveal whether an address is already
// pending or confirmed.
import { HttpError, privateJson, readJson, readText, requireJson, requireSiteOrigin } from '../http.js';
import { normaliseEmail } from '../auth.js';
import { randomToken, sha256Hex } from '../crypto.js';
import { SUPPORT_EMAIL } from '../support.js';
import {
  CHECK_INBOX_PATH, CONFIRM_PATH, CONFIRM_TTL_SECONDS, CONSENT_TEXT_SHA256, CONSENT_VERSION, NEWSLETTER_LIST,
} from './consent.js';

// The service-wide daily cap of signup emails (confirmation links and the already-confirmed note). Configurable with
// NEWSLETTER_CONFIRMATION_DAILY_CAP; the default leaves room in the provider's free daily transactional quota for the
// sign-in links that share it. The provider enforces the real quota: this cap is a safety margin, not a promise of
// free capacity.
export const DEFAULT_CONFIRMATION_DAILY_CAP = 40;
export const NEWSLETTER_LIMITS = Object.freeze({
  perIp: 10, // signup requests per network per hour
  perAddress: 3, // confirmation emails to one address per day, from all networks (silent when reached)
  confirmPerIp: 30, // confirmation attempts per network per hour
});
const HOUR = 3600;
const DAY = 24 * HOUR;
const BODY_LIMIT = 2_048;
const TOKEN_RE = /^nl_[A-Za-z0-9_-]{43}$/;

async function bump(db, key, now, windowSeconds) {
  const slot = Math.floor(now / windowSeconds);
  const expires = (slot + 1) * windowSeconds;
  const row = await db.prepare(`INSERT INTO usage_counters (credential, window, count, expires_at) VALUES (?, ?, 1, ?)
    ON CONFLICT (credential, window) DO UPDATE SET count = count + 1 RETURNING count`)
    .bind(key, `newsletter:${windowSeconds}:${slot}`, expires).first();
  return { count: Number(row.count), retryAfter: expires - now };
}
// Window-specific fingerprints: the stored key changes every window and holds no IP or address in clear.
const hashed = async (now, kind, value, windowSeconds) => `newsletter:${kind}:${await sha256Hex(`${windowSeconds}:${Math.floor(now / windowSeconds)}:${kind}:${value}`)}`;
const limited = (retryAfter) => Object.assign(new HttpError(429, 'newsletter_rate_limited'), { retryAfter });
const limitsOf = (config) => ({
  ...NEWSLETTER_LIMITS,
  global: config.newsletterConfirmationDailyCap ?? DEFAULT_CONFIRMATION_DAILY_CAP,
  ...(config.newsletterLimits ?? {}),
});

// Retention of requests that were never confirmed: once the link has expired, the pending row and the consent events
// of that request (and of earlier unconfirmed requests for the same address and list) are deleted together. Events of
// a confirmed subscription are kept as proof of consent while the subscription exists; a deletion request removes
// them. Bounded per run; the row is deleted first and only events up to its own request time go with it, so a new
// request made meanwhile keeps its events.
export async function purgeExpiredPending(db, now, limit = 200) {
  const { results } = await db.prepare(`SELECT email, list, requested_at FROM newsletter_subscribers
      WHERE status = 'pending' AND token_expires_at < ? ORDER BY token_expires_at LIMIT ?`).bind(now, limit).all();
  let deleted = 0;
  for (const r of results) {
    const gone = await db.prepare("DELETE FROM newsletter_subscribers WHERE email = ? AND list = ? AND status = 'pending' AND token_expires_at < ?")
      .bind(r.email, r.list, now).run();
    if (!gone.meta.changes) continue;
    await db.prepare('DELETE FROM newsletter_consent_events WHERE email_sha256 = ? AND list = ? AND at <= ?')
      .bind(await sha256Hex(r.email), r.list, r.requested_at).run();
    deleted += 1;
  }
  return deleted;
}

async function cleanup(db, now) {
  await db.prepare('DELETE FROM usage_counters WHERE window LIKE ? AND expires_at < ?').bind('newsletter:%', now).run();
  await purgeExpiredPending(db, now);
}

async function event(db, email, list, kind, now, consentVersion = null) {
  await db.prepare('INSERT INTO newsletter_consent_events (email_sha256, list, event, consent_version, at) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256Hex(email), list, kind, consentVersion, now).run();
}

// ---- origin checks ----
// A no-JavaScript form post from the site's own page: under the site's Referrer-Policy: no-referrer, browsers send
// Origin: null for a form navigation, so a same-origin post is recognised by Sec-Fetch-Site (set by the browser, not
// by page scripts) on a request addressed to an allowed origin. Every other case needs an allowed Origin.
function requireFormOrigin(request, allowedOrigins) {
  const origin = request.headers.get('origin');
  if (origin && allowedOrigins.includes(origin)) return;
  const sameSite = request.headers.get('sec-fetch-site') === 'same-origin';
  if ((!origin || origin === 'null') && sameSite && allowedOrigins.includes(new URL(request.url).origin)) return;
  throw new HttpError(403, 'origin_not_allowed');
}

const FORM_MESSAGES = {
  invalid_email: 'The email address does not look valid. Go back, check it and try again.',
  consent_required: 'Please tick the consent box to subscribe. Go back and try again.',
  consent_outdated: 'The signup form has changed since you opened it. Go back, reload the page and try again.',
  newsletter_rate_limited: 'There have been too many signup requests from your network. Please try again later.',
  newsletter_unavailable: 'Signup is not available at the moment. Please try again later.',
  newsletter_delivery_failed: 'We could not send the confirmation email. Please try again later.',
};
// The no-JavaScript fallback answers an error with a short static page: fixed text only, nothing from the request.
function formError(status, code) {
  const message = FORM_MESSAGES[code] ?? 'We could not take your signup. Please try again later.';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Signup not completed · Why Humanoid?</title></head><body><main><h1>Signup not completed</h1><p>${message}</p><p><a href="/news/#daily-signup">Back to Why Humanoid? Daily</a></p><p>Help: ${SUPPORT_EMAIL}</p></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });
}

async function readSignup(request) {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type === 'application/json') {
    const body = await readJson(request, BODY_LIMIT);
    return { form: false, email: body.email, consent: body.consent === true, consentVersion: body.consent_version, website: body.website };
  }
  if (type === 'application/x-www-form-urlencoded') {
    const params = new URLSearchParams(await readText(request, BODY_LIMIT));
    return { form: true, email: params.get('email'), consent: params.get('consent') === 'yes', consentVersion: params.get('consent_version'), website: params.get('website') };
  }
  throw new HttpError(415, 'json_required');
}

const guideUrl = 'https://whyhumanoid.com/assets/humanoid-robots-the-opportunity.pdf';
const guideLink = 'Download Humanoid Robots: The Opportunity (PDF)\n' + guideUrl;
async function welcome(mailer, email, key, log) {
  if (!mailer?.configured) return;
  const message = {
    to: email, subject: 'Your free guide from whyhumanoid',
    text: `Thanks for confirming your subscription to whyhumanoid Daily.\n\n${guideLink}\n\nJavier Martín explores how to work, start a business or invest in robotics and physical AI. This is the November 2026 edition.\n\nYou can unsubscribe in any briefing. For help, contact ${SUPPORT_EMAIL}.`,
    idempotencyKey: 'daily-guide-' + key,
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    try { await mailer.send(message); return; }
    catch {
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  log.error?.('newsletter guide delivery failed');
}

const confirmationEmail = (link) => ({
  subject: 'Confirm your Why Humanoid? Daily subscription',
  text:
    'Please confirm that you want to receive Why Humanoid? Daily, the weekday email briefing on humanoid robots and physical AI.\n\n' +
    `Confirm your subscription to receive your free PDF guide:\n${link}\n\n` +
    'The link works once and expires in 48 hours. If you did not ask for this, ignore this email: the address will not be added to the list.\n\n' +
    'Every briefing includes a link to unsubscribe. How we handle your data: https://whyhumanoid.com/privacy/\n\n' +
    `Help: ${SUPPORT_EMAIL}`,
});
const alreadyConfirmedEmail = () => ({
  subject: 'Your Why Humanoid? Daily subscription',
  text:
    'Someone, probably you, asked to subscribe this address to Why Humanoid? Daily. This address has already confirmed its subscription, so nothing has changed and no action is needed.\n\n' +
    `${guideLink}\n\nIf you unsubscribed earlier and want to receive the briefing again, write to ${SUPPORT_EMAIL}.`,
});

// POST /v1/newsletter/subscribe: JSON from the page's script, or a form post (no JavaScript) answered with 303.
export async function subscribeNewsletter(request, { db, config, mailer, now }) {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const isForm = type === 'application/x-www-form-urlencoded';
  const accepted = () => (isForm
    ? new Response(null, { status: 303, headers: { location: CHECK_INBOX_PATH, 'cache-control': 'private, no-store' } })
    : privateJson(202, { ok: true, status: 'check_inbox' }));
  try {
    if (isForm) requireFormOrigin(request, config.allowedOrigins);
    else { requireSiteOrigin(request, config.allowedOrigins); requireJson(request); }
    const input = await readSignup(request);
    // Bots filling this visually hidden field get the usual answer and nothing else.
    if (input.website) return accepted();
    if (!input.consent) throw new HttpError(400, 'consent_required');
    if (input.consentVersion !== CONSENT_VERSION) throw new HttpError(400, 'consent_outdated');
    const email = normaliseEmail(input.email);
    if (!mailer?.configured) throw new HttpError(503, 'newsletter_unavailable');
    const limits = limitsOf(config);
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const network = await bump(db, await hashed(now, 'ip', ip, HOUR), now, HOUR);
    if (network.count > limits.perIp) throw limited(network.retryAfter);
    // Silent per-address cap: the same answer, no new token, so an earlier link to that address keeps working.
    const address = await bump(db, await hashed(now, 'address', email, DAY), now, DAY);
    if (address.count > limits.perAddress) return accepted();
    const all = await bump(db, 'newsletter:global', now, DAY);
    if (all.count > limits.global) throw limited(all.retryAfter);
    await cleanup(db, now);

    const list = NEWSLETTER_LIST;
    const token = randomToken('nl_', 32);
    const source = isForm ? 'news_page_form' : 'news_page';
    // A confirmed row is never downgraded: the update applies to pending rows only.
    const written = await db.prepare(`INSERT INTO newsletter_subscribers
        (email, list, status, consent_version, consent_text_sha256, source, requested_at, token_sha256, token_expires_at, provider_status, updated_at)
        VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, 'not_synced', ?)
      ON CONFLICT (email, list) DO UPDATE SET consent_version = excluded.consent_version, consent_text_sha256 = excluded.consent_text_sha256,
        source = excluded.source, requested_at = excluded.requested_at, token_sha256 = excluded.token_sha256,
        token_expires_at = excluded.token_expires_at, updated_at = excluded.updated_at
      WHERE newsletter_subscribers.status = 'pending'`)
      .bind(email, list, CONSENT_VERSION, CONSENT_TEXT_SHA256, source, now, await sha256Hex(token), now + CONFIRM_TTL_SECONDS, now)
      .run();
    let message;
    if (written.meta.changes > 0) {
      await event(db, email, list, 'requested', now, CONSENT_VERSION);
      message = confirmationEmail(`${config.siteOrigin ?? 'https://whyhumanoid.com'}${CONFIRM_PATH}#t=${token}`);
    } else {
      message = alreadyConfirmedEmail();
    }
    try {
      await mailer.send({ to: email, ...message });
    } catch {
      throw new HttpError(502, 'newsletter_delivery_failed');
    }
    return accepted();
  } catch (error) {
    if (isForm && error instanceof HttpError) return formError(error.status, error.code);
    throw error;
  }
}

const CONFIRMED = {
  list_not_connected: { delivery: 'list_not_connected', message: 'Your subscription is confirmed and recorded. The sending list is not connected yet; you will be added to it before the first issue is sent.' },
  list_pending: { delivery: 'list_pending', message: `Your subscription is confirmed and recorded. We are now adding your address to the sending list. If you unsubscribed from our emails before, that choice stays as it is; write to ${SUPPORT_EMAIL} to change it.` },
};

const SYNC_EVENTS = {
  synced: 'provider_synced',
  provider_unsubscribed: 'provider_unsubscribed',
  sync_failed: 'provider_sync_failed',
  create_unconfirmed: 'provider_create_unconfirmed',
  topic_unconfirmed: 'provider_topic_unconfirmed',
  provider_topic_not_opted_in: 'provider_topic_not_opted_in',
  not_configured: 'provider_not_configured',
};
// Final states: the sync never calls the provider again for them. provider_topic_not_opted_in needs fresh consent.
const FINAL = ['synced', 'provider_unsubscribed', 'provider_topic_not_opted_in'];
// Long enough for the whole path (at most three provider calls of 8 seconds each, plus D1), short enough that an
// abandoned lease only delays the bounded retry.
export const LEASE_SECONDS = 120;

// The per-address writer lease (migration 0009, newsletter_provider_leases): one atomic upsert that succeeds only when
// no unexpired lease exists. Returns the owner token, or null when another writer of this service holds the address.
async function takeLease(db, emailKey, now) {
  const owner = randomToken('lease_', 16);
  const row = await db.prepare(`INSERT INTO newsletter_provider_leases (email_sha256, owner, expires_at) VALUES (?, ?, ?)
      ON CONFLICT (email_sha256) DO UPDATE SET owner = excluded.owner, expires_at = excluded.expires_at
      WHERE newsletter_provider_leases.expires_at < ? RETURNING owner`)
    .bind(emailKey, owner, now + LEASE_SECONDS, now).first();
  return row?.owner === owner ? owner : null;
}
const releaseLease = (db, emailKey, owner) => db.prepare('DELETE FROM newsletter_provider_leases WHERE email_sha256 = ? AND owner = ?').bind(emailKey, owner).run();

// Adds one confirmed subscriber at the provider and records the outcome (an event only when the state changes). This
// confirmed-subscriber sync is the only code that may create a provider contact; no other tool creates, upserts or
// re-imports contacts.
//
// Rules (POST /contacts is an upsert; a lost answer may hide an applied write):
// - Everything runs under the per-address lease; a busy address is left for the bounded retry. Under the lease the
//   row is read again, so a writer that waited does not repeat finished work.
// - Before a create or a topic opt-in (the writes that can subscribe someone), the row is marked durably in D1
//   (provider_write_attempted_at and create_unconfirmed or topic_unconfirmed). Only a clear success then counts.
// - A row with that mark is never written to the provider again: retries only read the contact (global flag) and its
//   topics. Topic opt_in: synced. Anything else (opt_out, absent, unknown, or the contact gone): the final
//   provider_topic_not_opted_in, which needs fresh consent and is never reactivated automatically.
// - Create only right after an explicit 404 on the first attempt; a contact with the global opt-out is only read.
// - The segment add is not a consent write (broadcasts go to the topic's opted-in contacts), so it runs before the
//   mark and a failure there leaves the row retryable as sync_failed.
export async function syncSubscriber({ db, provider, email, list, now }) {
  const read = () => db.prepare("SELECT provider_status, provider_write_attempted_at, provider_contact_id FROM newsletter_subscribers WHERE email = ? AND list = ? AND status = 'confirmed'").bind(email, list).first();
  const record = async (status, previous, { error = null, contactId = null } = {}) => {
    await db.prepare(`UPDATE newsletter_subscribers SET provider_status = ?, provider_contact_id = COALESCE(?, provider_contact_id),
        provider_checked_at = ?, provider_error = ?, updated_at = ? WHERE email = ? AND list = ? AND status = 'confirmed'`)
      .bind(status, typeof contactId === 'string' ? contactId.slice(0, 128) : null, now, error ? String(error).slice(0, 40) : null, now, email, list).run();
    if (status !== previous) await event(db, email, list, SYNC_EVENTS[status], now);
    return status;
  };
  // The durable mark, written before the provider call it protects.
  const mark = (state, contactId = null) => db.prepare(`UPDATE newsletter_subscribers SET provider_write_attempted_at = ?, provider_status = ?,
      provider_contact_id = COALESCE(?, provider_contact_id), provider_checked_at = ?, updated_at = ? WHERE email = ? AND list = ? AND status = 'confirmed'`)
    .bind(now, state, contactId, now, now, email, list).run();

  if (!provider?.configured) {
    const row = await read();
    if (!row) return 'not_configured';
    if (FINAL.includes(row.provider_status) || row.provider_write_attempted_at) return row.provider_status;
    return record('not_configured', row.provider_status);
  }
  const emailKey = await sha256Hex(email);
  const owner = await takeLease(db, emailKey, now);
  if (!owner) return 'busy';
  try {
    const row = await read();
    if (!row) return 'not_configured';
    const previous = row.provider_status;
    if (FINAL.includes(previous)) return previous;
    const found = await provider.lookup(email);

    if (row.provider_write_attempted_at) {
      // Reconcile by reading only.
      if (found.status === 'error') return record(previous, previous, { error: found.error });
      if (found.status === 'absent') return record('provider_topic_not_opted_in', previous);
      if (found.contact.unsubscribed) return record('provider_unsubscribed', previous, { contactId: found.contact.id });
      const topic = await provider.readTopic(found.contact.id);
      if (topic.status === 'error') return record(previous, previous, { error: topic.error, contactId: found.contact.id });
      return record(topic.status === 'opt_in' ? 'synced' : 'provider_topic_not_opted_in', previous, { contactId: found.contact.id });
    }

    if (found.status === 'error') return record('sync_failed', previous, { error: found.error });
    if (found.status === 'absent') {
      await mark('create_unconfirmed');
      const created = await provider.create(email);
      if (created.status === 'created') return record('synced', previous, { contactId: created.contactId });
      return record('create_unconfirmed', previous, { error: created.error ?? 'unknown' });
    }
    const { id, unsubscribed } = found.contact;
    // A global opt-out is only read: no POST or PATCH, ever.
    if (unsubscribed) return record('provider_unsubscribed', previous, { contactId: id });
    const segment = await provider.addToSegment(id);
    if (!segment.ok) return record('sync_failed', previous, { error: segment.error, contactId: id });
    await mark('topic_unconfirmed', id);
    const topic = await provider.optInTopic(id);
    if (topic.status === 'applied') return record('synced', previous, { contactId: id });
    return record('topic_unconfirmed', previous, { error: topic.error ?? 'unknown', contactId: id });
  } catch {
    // An unexpected failure leaves whatever mark was written; the next attempt reads before it writes.
    const row = await read().catch(() => null);
    if (row && !row.provider_write_attempted_at && !FINAL.includes(row.provider_status)) await record('sync_failed', row.provider_status, { error: 'exception' });
    return 'sync_failed';
  } finally {
    await releaseLease(db, emailKey, owner);
  }
}

// POST /v1/newsletter/confirm {token}: the one-time link's token, posted by the confirmation page. It answers as soon
// as the atomic D1 confirmation is done; the provider sync runs in the background (waitUntil), and the scheduled
// retry is the safety net. A confirmed token is kept as a hash until its original expiry, so posting it again (a lost
// answer, a second click) gets a generic already_confirmed instead of a false "invalid or expired".
export async function confirmNewsletter(request, { db, config, mailer, provider, now, waitUntil = null, log = console }) {
  requireSiteOrigin(request, config.allowedOrigins);
  requireJson(request);
  const body = await readJson(request, BODY_LIMIT);
  const limits = limitsOf(config);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const attempts = await bump(db, await hashed(now, 'confirm-ip', ip, HOUR), now, HOUR);
  if (attempts.count > limits.confirmPerIp) throw limited(attempts.retryAfter);
  const token = typeof body.token === 'string' ? body.token : '';
  const invalid = () => privateJson(400, { error: 'link_invalid_or_expired' });
  if (!TOKEN_RE.test(token)) return invalid();
  const tokenHash = await sha256Hex(token);
  // Atomic: one confirmation per token, only before expiry, only from pending. The live token is cleared in the same
  // step and kept only as the confirmed token's hash with the same expiry.
  const row = await db.prepare(`UPDATE newsletter_subscribers SET status = 'confirmed', confirmed_at = ?,
      confirmed_token_sha256 = token_sha256, confirmed_token_expires_at = token_expires_at,
      token_sha256 = NULL, token_expires_at = NULL, updated_at = ?
      WHERE token_sha256 = ? AND token_expires_at >= ? AND status = 'pending' RETURNING email, list, consent_version`)
    .bind(now, now, tokenHash, now).first();
  if (!row) {
    const done = await db.prepare("SELECT 1 AS ok FROM newsletter_subscribers WHERE confirmed_token_sha256 = ? AND confirmed_token_expires_at >= ? AND status = 'confirmed'")
      .bind(tokenHash, now).first();
    if (done) return privateJson(200, { ok: true, status: 'already_confirmed', message: 'This subscription is already confirmed. No further action is needed.' });
    return invalid();
  }
  // Only the winner of the atomic pending-to-confirmed transition sends the guide.
  const delivery = welcome(mailer, row.email, tokenHash, log);
  if (waitUntil) waitUntil(delivery);
  else await delivery;
  await event(db, row.email, row.list, 'confirmed', now, row.consent_version);
  if (!provider?.configured) {
    await syncSubscriber({ db, provider, email: row.email, list: row.list, now });
    return privateJson(200, { ok: true, status: 'confirmed', ...CONFIRMED.list_not_connected });
  }
  const job = syncSubscriber({ db, provider, email: row.email, list: row.list, now }).catch((e) => log.error?.('newsletter sync failed', e?.name));
  if (waitUntil) waitUntil(job);
  else await job;
  return privateJson(200, { ok: true, status: 'confirmed', ...CONFIRMED.list_pending });
}

// The scheduled retry (only on the dedicated newsletter cron, server/src/worker.js): deletes expired unconfirmed
// requests with their events and stale leases, forgets expired confirmed-token hashes, then a bounded batch of
// confirmed rows not yet on the provider's list. Rows with a write mark are only read. Never sends an email, never
// touches an address that unsubscribed at the provider, skips addresses another writer holds, and does nothing at the
// provider without a configured provider.
export const RETRY_STATES = ['not_synced', 'sync_failed', 'create_unconfirmed', 'topic_unconfirmed', 'not_configured'];
export async function retryNewsletterSync({ db, provider, now, limit = 25, minAgeSeconds = 600 }) {
  const purged = await purgeExpiredPending(db, now);
  await db.prepare('DELETE FROM newsletter_provider_leases WHERE expires_at < ?').bind(now).run();
  await db.prepare('UPDATE newsletter_subscribers SET confirmed_token_sha256 = NULL, confirmed_token_expires_at = NULL WHERE confirmed_token_expires_at < ?').bind(now).run();
  if (!provider?.configured) return { attempted: 0, synced: 0, busy: 0, purged };
  const { results } = await db.prepare(`SELECT email, list FROM newsletter_subscribers
      WHERE status = 'confirmed' AND provider_status IN (${RETRY_STATES.map(() => '?').join(', ')})
        AND (provider_checked_at IS NULL OR provider_checked_at <= ?)
      ORDER BY COALESCE(provider_checked_at, 0), email LIMIT ?`)
    .bind(...RETRY_STATES, now - minAgeSeconds, limit).all();
  let synced = 0;
  let busy = 0;
  for (const r of results) {
    const status = await syncSubscriber({ db, provider, email: r.email, list: r.list, now });
    if (status === 'synced') synced += 1;
    if (status === 'busy') busy += 1;
  }
  return { attempted: results.length, synced, busy, purged };
}
