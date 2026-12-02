// Why Humanoid? Daily (2 Dec 2026): the email provider's contact operations for confirmed subscribers. Sending,
// broadcasts and unsubscribes are the provider's (its unsubscribe link in every email); this module never sends an
// email. It exposes single calls only; the order, the D1 write marks and the lease are decided by syncSubscriber in
// server/src/newsletter/service.js.
//
// Resend Contacts adapter, verified against the official docs on 2 Dec 2026; Codex re-verifies with a controlled owner
// signup before production. Base https://api.resend.com, Authorization: Bearer NEWSLETTER_RESEND_API_KEY. Only the
// current /contacts, /segments and /topics endpoints, never the deprecated /audiences ones:
//   lookup        GET    /contacts/{email}                     { id, email, unsubscribed, ... }; 404 when there is none
//   create        POST   /contacts                             { email, unsubscribed: false, segments: [{ id }], topics: [{ id, subscription: 'opt_in' }] }
//   addToSegment  POST   /contacts/{contact_id}/segments/{segment_id}   (no body)
//   optInTopic    PATCH  /contacts/{contact_id}/topics         body is a top-level JSON array: [{ id, subscription: 'opt_in' }]
//   readTopic     GET    /contacts/{contact_id}/topics?limit=100   { data: [{ id, subscription: 'opt_in' | 'opt_out' }], has_more }
//
// POST /contacts IS AN UPSERT (Codex's live probe with a synthetic address, 2 Dec 2026): a duplicate create answers 201
// and resets an existing contact's global opt-out to unsubscribed: false, even when the field is left out. The API
// documents no create-only or conditional create. A topic PATCH whose answer is lost may still have been applied. The
// service therefore calls create only right after an explicit 404, under its D1 lease, and never writes again after a
// create or topic write that is not a clear success: those are reconciled by reading only. The real topics default to
// opt_out, so an absent topic reads the same as opt_out.
//
// Single-writer assumption: NEWSLETTER_RESEND_API_KEY is the only Contacts API writer on the account (the other keys
// only send). The D1 lease serialises this service's own writers; it is no provider-level atomic guarantee.
//
// Configuration (Worker environment only, never in Git): NEWSLETTER_RESEND_API_KEY (secret), NEWSLETTER_SEGMENT_ID and
// NEWSLETTER_TOPIC_ID. Without all three the provider is not configured and nothing is called. The key is never
// logged; failures are short codes only (http_503, timeout, network, bad_response), never a response body.

const BASE = 'https://api.resend.com';
const TIMEOUT_MS = 8_000;

// A write answer is a clear success, a clear rejection (4xx other than 408 and 429) or unknown (timeout, network, 408,
// 429, 5xx, or a success without the expected body). The service treats rejected and unknown alike after the write
// mark: only a clear success is trusted.
const writeOutcome = (r, okBody = () => true) => {
  if (r.error) return { status: 'unknown', error: r.error };
  if (r.ok) return okBody(r.data) ? { status: 'applied' } : { status: 'unknown', error: 'bad_response' };
  if (r.status >= 500 || r.status === 408 || r.status === 429) return { status: 'unknown', error: `http_${r.status}` };
  return { status: 'rejected', error: `http_${r.status}` };
};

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
  const contactPath = (id) => `/contacts/${encodeURIComponent(id)}`;

  return {
    configured: true,
    async lookup(email) {
      const r = await call('GET', contactPath(email));
      if (r.error) return { status: 'error', error: r.error };
      if (r.status === 404) return { status: 'absent' };
      if (!r.ok) return { status: 'error', error: `http_${r.status}` };
      if (typeof r.data?.id !== 'string' || !r.data.id || typeof r.data.unsubscribed !== 'boolean') return { status: 'error', error: 'bad_response' };
      return { status: 'found', contact: { id: r.data.id, unsubscribed: r.data.unsubscribed } };
    },
    async create(email) {
      const r = await call('POST', '/contacts', { email, unsubscribed: false, segments: [{ id: segmentId }], topics: optIn });
      const outcome = writeOutcome(r, (d) => typeof d?.id === 'string' && Boolean(d.id));
      return outcome.status === 'applied' ? { status: 'created', contactId: r.data.id } : outcome;
    },
    async addToSegment(contactId) {
      const r = await call('POST', `${contactPath(contactId)}/segments/${encodeURIComponent(segmentId)}`);
      if (r.error) return { ok: false, error: r.error };
      return r.ok ? { ok: true } : { ok: false, error: `http_${r.status}` };
    },
    async optInTopic(contactId) {
      return writeOutcome(await call('PATCH', `${contactPath(contactId)}/topics`, optIn));
    },
    async readTopic(contactId) {
      const r = await call('GET', `${contactPath(contactId)}/topics?limit=100`);
      if (r.error) return { status: 'error', error: r.error };
      if (!r.ok) return { status: 'error', error: `http_${r.status}` };
      if (!Array.isArray(r.data?.data)) return { status: 'error', error: 'bad_response' };
      const topic = r.data.data.find((t) => t?.id === topicId);
      // Absent, opt_out and anything unrecognised all count as not opted in (the topics default to opt_out).
      return { status: topic?.subscription === 'opt_in' ? 'opt_in' : 'not_opted_in' };
    },
  };
}

export const disabledNewsletterProvider = Object.freeze({ configured: false });

// Tests and local runs: a provider in memory with the same operations and Resend's create-is-upsert behaviour. contacts
// maps email -> { id, unsubscribed, segments: Set, topics: Map }. `fail` (a code such as 'http_503') makes every call
// fail until cleared, without applying anything.
export function createMemoryNewsletterProvider({ fail = null, segmentId = 'seg_memory', topicId = 'topic_memory' } = {}) {
  const contacts = new Map();
  const calls = [];
  let seq = 0;
  const byId = (id) => [...contacts.values()].find((c) => c.id === id);
  return {
    configured: true,
    contacts,
    calls,
    fail,
    segmentId,
    topicId,
    async lookup(email) {
      calls.push(['lookup', email]);
      if (this.fail) return { status: 'error', error: this.fail };
      const c = contacts.get(email);
      return c ? { status: 'found', contact: { id: c.id, unsubscribed: c.unsubscribed } } : { status: 'absent' };
    },
    async create(email) {
      calls.push(['create', email]);
      if (this.fail) return { status: 'unknown', error: this.fail };
      const c = contacts.get(email) ?? { id: `contact_fx_${++seq}`, segments: new Set(), topics: new Map() };
      c.unsubscribed = false; // the upsert, as at Resend
      c.segments.add(segmentId);
      c.topics.set(topicId, 'opt_in');
      contacts.set(email, c);
      return { status: 'created', contactId: c.id };
    },
    async addToSegment(id) {
      calls.push(['addToSegment', id]);
      if (this.fail) return { ok: false, error: this.fail };
      byId(id)?.segments.add(segmentId);
      return { ok: true };
    },
    async optInTopic(id) {
      calls.push(['optInTopic', id]);
      if (this.fail) return { status: 'unknown', error: this.fail };
      byId(id)?.topics.set(topicId, 'opt_in');
      return { status: 'applied' };
    },
    async readTopic(id) {
      calls.push(['readTopic', id]);
      if (this.fail) return { status: 'error', error: this.fail };
      return { status: byId(id)?.topics.get(topicId) === 'opt_in' ? 'opt_in' : 'not_opted_in' };
    },
  };
}
