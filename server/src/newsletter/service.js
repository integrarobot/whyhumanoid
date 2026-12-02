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

export const NEWSLETTER_LIMITS = Object.freeze({
  perIp: 10, // signup requests per network per hour
  perAddress: 3, // confirmation emails to one address per day, from all networks (silent when reached)
  global: 1000, // signup emails per day for the whole service (caps sending cost)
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
const limitsOf = (config) => ({ ...NEWSLETTER_LIMITS, ...(config.newsletterLimits ?? {}) });

async function cleanup(db, now) {
  await db.prepare('DELETE FROM usage_counters WHERE window LIKE ? AND expires_at < ?').bind('newsletter:%', now).run();
  // Lazy deletion of stale requests: an expired pending row is never confirmed and is not kept.
  await db.prepare("DELETE FROM newsletter_subscribers WHERE status = 'pending' AND token_expires_at < ?").bind(now).run();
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

const confirmationEmail = (link) => ({
  subject: 'Confirm your Why Humanoid? Daily subscription',
  text:
    'Please confirm that you want to receive Why Humanoid? Daily, the weekday email briefing on humanoid robots and physical AI.\n\n' +
    `Confirm your subscription:\n${link}\n\n` +
    'The link works once and expires in 48 hours. If you did not ask for this, ignore this email: the address will not be added to the list.\n\n' +
    'Every briefing includes a link to unsubscribe. How we handle your data: https://whyhumanoid.com/privacy/\n\n' +
    `Help: ${SUPPORT_EMAIL}`,
});
const alreadyConfirmedEmail = () => ({
  subject: 'Your Why Humanoid? Daily subscription',
  text:
    'Someone, probably you, asked to subscribe this address to Why Humanoid? Daily. This address has already confirmed its subscription, so nothing has changed and no action is needed.\n\n' +
    `If you unsubscribed earlier and want to receive the briefing again, write to ${SUPPORT_EMAIL}.`,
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

const RETRY = { delivery: 'retry_pending', message: 'Your subscription is confirmed and recorded. We could not add you to the sending list just now and will try again.' };
const DELIVERY = {
  synced: { delivery: 'list_connected', message: 'Your subscription is confirmed. You will receive Why Humanoid? Daily from its first issue.' },
  not_configured: { delivery: 'list_not_connected', message: 'Your subscription is confirmed and recorded. The sending list is not connected yet; you will be added to it before the first issue is sent.' },
  sync_failed: RETRY,
  create_unconfirmed: RETRY,
  busy: RETRY,
  provider_unsubscribed: { delivery: 'unsubscribed_at_provider', message: `Your confirmation is recorded, but this address unsubscribed from our emails earlier, so we have left that choice unchanged. To receive the briefing again, write to ${SUPPORT_EMAIL}.` },
};

const SYNC_EVENTS = { synced: 'provider_synced', provider_unsubscribed: 'provider_unsubscribed', sync_failed: 'provider_sync_failed', create_unconfirmed: 'provider_create_unconfirmed', not_configured: 'provider_not_configured' };
// Long enough for the whole path (at most four provider calls of 8 seconds each), short enough that an abandoned lease
// only delays the bounded retry.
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
// confirmed-subscriber sync is the only code that may create a provider contact. The lease covers the whole provider
// path, so two of our writers never interleave a lookup and an (upserting) create for the same address; a busy
// address is left untouched for the bounded retry. Under the lease the row is read again, so a writer that waited
// does not repeat work another writer finished.
export async function syncSubscriber({ db, provider, email, list, now }) {
  const read = () => db.prepare("SELECT provider_status FROM newsletter_subscribers WHERE email = ? AND list = ? AND status = 'confirmed'").bind(email, list).first();
  const record = async (result, previous) => {
    const error = ['sync_failed', 'create_unconfirmed'].includes(result.status) ? String(result.error ?? 'unknown').slice(0, 40) : null;
    await db.prepare(`UPDATE newsletter_subscribers SET provider_status = ?, provider_contact_id = COALESCE(?, provider_contact_id),
        provider_checked_at = ?, provider_error = ?, updated_at = ? WHERE email = ? AND list = ? AND status = 'confirmed'`)
      .bind(result.status, typeof result.contactId === 'string' ? result.contactId.slice(0, 128) : null, now, error, now, email, list).run();
    if (result.status !== previous) await event(db, email, list, SYNC_EVENTS[result.status], now);
    return result.status;
  };
  if (!provider?.configured) {
    const row = await read();
    return row ? record({ status: 'not_configured' }, row.provider_status) : 'not_configured';
  }
  const emailKey = await sha256Hex(email);
  const owner = await takeLease(db, emailKey, now);
  if (!owner) return 'busy';
  try {
    const row = await read();
    if (!row) return 'not_configured';
    if (['synced', 'provider_unsubscribed'].includes(row.provider_status)) return row.provider_status;
    let result;
    try {
      result = await provider.sync(email);
    } catch {
      result = { status: 'sync_failed', error: 'exception' };
    }
    if (!SYNC_EVENTS[result?.status] || result.status === 'not_configured') result = { status: 'sync_failed', error: 'bad_result' };
    return await record(result, row.provider_status);
  } finally {
    await releaseLease(db, emailKey, owner);
  }
}

// POST /v1/newsletter/confirm {token}: the one-time link's token, posted by the confirmation page.
export async function confirmNewsletter(request, { db, config, provider, now }) {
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
  // Atomic: one confirmation per token, only before expiry, only from pending; the token is cleared in the same step.
  const row = await db.prepare(`UPDATE newsletter_subscribers SET status = 'confirmed', confirmed_at = ?, token_sha256 = NULL,
      token_expires_at = NULL, updated_at = ?
      WHERE token_sha256 = ? AND token_expires_at >= ? AND status = 'pending' RETURNING email, list, consent_version`)
    .bind(now, now, await sha256Hex(token), now).first();
  if (!row) return invalid();
  await event(db, row.email, row.list, 'confirmed', now, row.consent_version);
  const status = await syncSubscriber({ db, provider, email: row.email, list: row.list, now });
  return privateJson(200, { ok: true, status: 'confirmed', ...DELIVERY[status] });
}

// Scheduled retry (Worker scheduled()): a bounded batch of confirmed rows not yet on the provider's list, including
// creates whose outcome is unknown (each attempt starts with a lookup). Never sends an email, never touches an address
// that unsubscribed at the provider, skips addresses another writer holds, and does nothing without a provider.
export async function retryNewsletterSync({ db, provider, now, limit = 25, minAgeSeconds = 900 }) {
  await db.prepare("DELETE FROM newsletter_subscribers WHERE status = 'pending' AND token_expires_at < ?").bind(now).run();
  await db.prepare('DELETE FROM newsletter_provider_leases WHERE expires_at < ?').bind(now).run();
  if (!provider?.configured) return { attempted: 0, synced: 0, busy: 0 };
  const { results } = await db.prepare(`SELECT email, list, provider_status FROM newsletter_subscribers
      WHERE status = 'confirmed' AND provider_status IN ('not_synced', 'sync_failed', 'create_unconfirmed', 'not_configured')
        AND (provider_checked_at IS NULL OR provider_checked_at <= ?)
      ORDER BY COALESCE(provider_checked_at, 0), email LIMIT ?`)
    .bind(now - minAgeSeconds, limit).all();
  let synced = 0;
  let busy = 0;
  for (const r of results) {
    const status = await syncSubscriber({ db, provider, email: r.email, list: r.list, now });
    if (status === 'synced') synced += 1;
    if (status === 'busy') busy += 1;
  }
  return { attempted: results.length, synced, busy };
}

