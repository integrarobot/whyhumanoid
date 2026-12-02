// Why Humanoid? Daily (2 Dec 2026): adds a confirmed subscriber to the sending list at the email provider. Only called
// after a double opt-in confirmation. Sending, broadcasts and unsubscribes are the provider's (its unsubscribe link in
// every email); this module never sends an email and never re-subscribes an address that unsubscribed.
//
// Resend Contacts adapter, verified against the official docs on 2 Dec 2026; Codex re-verifies with a controlled owner
// signup before production. Base https://api.resend.com, Authorization: Bearer NEWSLETTER_RESEND_API_KEY. Only the
// current /contacts, /segments and /topics endpoints, never the deprecated /audiences ones:
//   GET    /contacts/{email}                       lookup: { id, email, unsubscribed, ... }; 404 when there is none
//   POST   /contacts                               { email, unsubscribed: false, segments: [{ id }], topics: [{ id, subscription: 'opt_in' }] }
//   POST   /contacts/{contact_id}/segments/{segment_id}   adds an existing contact to the segment (no body)
//   PATCH  /contacts/{contact_id}/topics          body is a top-level JSON array: [{ id, subscription: 'opt_in' }]
//
// POST /contacts IS AN UPSERT (Codex's live probe with a synthetic address, 2 Dec 2026): a duplicate create answers 201,
// and it resets an existing contact's global opt-out to unsubscribed: false even when the field is left out. The API
// documents no create-only or conditional create. So, in this adapter:
// - every attempt starts with a GET; POST /contacts is sent only right after an explicit 404 from that GET, never as an
//   upsert, a retry or a fallback after any other answer (a non-404 GET error is sync_failed and nothing is written);
// - an existing contact keeps its global flag: with unsubscribed: true it is only read (provider_unsubscribed, no POST
//   or PATCH); otherwise only the scoped steps run (segment, then this list's topic), never touching other topics;
// - a POST whose outcome is unknown (timeout, network error, 5xx) is create_unconfirmed: the next attempt starts with a
//   GET and reconciles, never re-POSTs blindly;
// - the caller (server/src/newsletter/service.js) holds a D1 lease on the address for the whole GET, create and
//   segment and topic path, so our own writers cannot race. That lease serialises this service only: it is no
//   provider-level guarantee, and it cannot stop another integration or the dashboard creating the contact between our
//   GET and POST. Single-writer assumption: NEWSLETTER_RESEND_API_KEY is the only Contacts API writer on the account;
//   the account's other keys only send.
// The real topics default to opt_out, so the confirmed opt-in always sets subscription 'opt_in' explicitly.
//
// Configuration (Worker environment only, never in Git): NEWSLETTER_RESEND_API_KEY (secret), NEWSLETTER_SEGMENT_ID and
// NEWSLETTER_TOPIC_ID. Without all three the provider is not configured and nothing is called. The key is never
// logged; failures are stored as short codes only (http_503, timeout, network, bad_response), never a response body.

const BASE = 'https://api.resend.com';
const TIMEOUT_MS = 8_000;

const failed = (error) => ({ status: 'sync_failed', error });

export function createResendContactsProvider({ apiKey, segmentId, topicId, fetchImpl = fetch, timeoutMs = TIMEOUT_MS }) {
  if (!apiKey || !segmentId || !topicId) return disabledNewsletterProvider;
  const call = async (method, path, body) => {
    let response;
    try {
      response = await fetchImpl(`${BASE}${path}`, {
        method,
        headers: { authorization: `Bearer ${apiKey}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      return { error: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network' };
    }
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    return { status: response.status, ok: response.ok, data };
  };
  const optIn = [{ id: topicId, subscription: 'opt_in' }];

  return {
    configured: true,
    async sync(email) {
      const found = await call('GET', `/contacts/${encodeURIComponent(email)}`);
      if (found.error) return failed(found.error);
      if (found.status === 404) {
        // Explicit 404 only, under the caller's lease. The POST upserts, so its outcome must be known: an unknown
        // outcome is reconciled by the next attempt's GET, never by another POST.
        const created = await call('POST', '/contacts', {
          email,
          unsubscribed: false,
          segments: [{ id: segmentId }],
          topics: optIn,
        });
        if (created.error) return { status: 'create_unconfirmed', error: created.error };
        if (created.status >= 500) return { status: 'create_unconfirmed', error: `http_${created.status}` };
        if (!created.ok) return failed(`http_${created.status}`);
        if (typeof created.data?.id !== 'string' || !created.data.id) return { status: 'create_unconfirmed', error: 'bad_response' };
        return { status: 'synced', contactId: created.data.id };
      }
      if (!found.ok) return failed(`http_${found.status}`);
      const contact = found.data;
      if (typeof contact?.id !== 'string' || !contact.id || typeof contact.unsubscribed !== 'boolean') return failed('bad_response');
      // Someone who unsubscribed at the provider stays unsubscribed: this contact is never modified.
      if (contact.unsubscribed === true) return { status: 'provider_unsubscribed', contactId: contact.id };
      const id = encodeURIComponent(contact.id);
      const segment = await call('POST', `/contacts/${id}/segments/${encodeURIComponent(segmentId)}`);
      if (segment.error) return failed(segment.error);
      if (!segment.ok) return failed(`http_${segment.status}`);
      // The topic opt-in follows this list's fresh, confirmed consent for this topic only; the body is the bare array.
      const topics = await call('PATCH', `/contacts/${id}/topics`, optIn);
      if (topics.error) return failed(topics.error);
      if (!topics.ok) return failed(`http_${topics.status}`);
      return { status: 'synced', contactId: contact.id };
    },
  };
}

export const disabledNewsletterProvider = Object.freeze({
  configured: false,
  async sync() { return { status: 'not_configured' }; },
});

// Tests and local runs: a provider in memory with the same outcomes. contacts maps email -> { id, unsubscribed }.
export function createMemoryNewsletterProvider({ fail = null } = {}) {
  const contacts = new Map();
  const calls = [];
  let seq = 0;
  return {
    configured: true,
    contacts,
    calls,
    fail, // null, or a code such as 'http_503': every sync fails with it until cleared
    async sync(email) {
      calls.push(email);
      if (this.fail) return failed(this.fail);
      const existing = contacts.get(email);
      if (existing?.unsubscribed) return { status: 'provider_unsubscribed', contactId: existing.id };
      if (existing) { existing.segment = true; existing.topic = 'opt_in'; return { status: 'synced', contactId: existing.id }; }
      seq += 1;
      const contact = { id: `contact_fx_${seq}`, unsubscribed: false, segment: true, topic: 'opt_in' };
      contacts.set(email, contact);
      return { status: 'synced', contactId: contact.id };
    },
  };
}
