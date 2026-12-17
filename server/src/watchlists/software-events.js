// Reviewed software, interface and capability events as a watchlist source (WH-AGENTS P2, ops/watchlists/README.md).
//
// data/software/decision-events.json is append-only. Each event is one reviewed revision (r1, r2...) of what is known
// about one exact software profile id of the published Software atlas: the prior claim, the new claim, their public
// sources, what is still missing, the decisions it affects and the next check.
// - baseline: already in the catalogue when tracking began. History; it never has a publication receipt.
// - product_update: new material. Without a receipt it is history marked as not yet published; it counts as new only once
//   sealed after a verified Pages publication. No time is ever filled in from a source, review or build date.
// An event whose profile is not in the published atlas is withheld until the profile is published.
import { HttpError } from '../http.js';
import { readPublicSoftware } from '../catalogue/software-public.js';
import { fingerprint } from '../benchmarks/events.js';
import { shapeProblems } from '../benchmarks/shape.js';
import { sourceInterval, sourcePeriods } from '../deployments/history.js';
import { ACTIONS, DECISIONS, IMPACT_NOTE, SITE, impactView } from './impact.js';

export const SOFTWARE_EVENTS_PATH = '/data/software/decision-events.json';
export const SOFTWARE_EVENTS_CONTRACT = 'software-decision-events/1';
const MAX_BYTES = 1024 * 1024;
const TIMEOUT_MS = 15_000;

export const CHANGE_KINDS = Object.freeze({
  version: 'Version change',
  capability: 'Capability change',
  interface: 'Interface change',
  availability: 'Availability change',
  correction: 'Correction',
  withdrawal: 'Withdrawn or discontinued',
});
const CLAIM_KINDS = Object.freeze({ documented: 'Documented by the source', 'provider-claim': 'Provider claim', 'research-demo': 'Demonstration', 'not-verified': 'Not verified' });

const CLAIM = { obj: { text: 'str', kind: { enum: Object.keys(CLAIM_KINDS) }, source_ids: { list: 'str' } } };
const SPEC = { obj: {
  contract: { equals: SOFTWARE_EVENTS_CONTRACT },
  note: 'str',
  events: { max: 5000, list: { obj: {
    event_id: 'str', profile_id: 'str', revision: 'int', supersedes_event_id: 'str?',
    origin: { enum: ['baseline', 'product_update'] },
    change_kind: { enum: Object.keys(CHANGE_KINDS) },
    version_scope: 'str',
    prior_claim: { nullable: CLAIM },
    new_claim: CLAIM,
    sources: { list: { obj: { id: 'str', url: 'https', title: 'str', publisher: 'str', published: 'pubDate?', checked_at: 'day', locator: 'str' } } },
    missing_evidence: { list: 'str' },
    impact: { list: { obj: { decision: { enum: Object.keys(DECISIONS) }, action: { enum: Object.keys(ACTIONS) }, reason: 'str' } } },
    next_check: { obj: { on: 'day?', trigger: 'str' } },
    reviewed_at: 'day',
    first_published_at: 'iso?',
    receipt: { nullable: { obj: { pages_run: 'digits', commit: 'hex40', kind: { equals: 'github_pages_publication' } } } },
  } } },
} };

const PROFILE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const eventIdOf = (profile, revision) => `se_${profile}_r${revision}`;

export function softwareEventsProblems(file) {
  const problems = shapeProblems(file, SPEC);
  if (problems.length) return problems;
  const last = new Map();
  for (const e of file.events) {
    const bad = (why) => problems.push(`${e.event_id}: ${why}`);
    const prev = last.get(e.profile_id) ?? null;
    if (!PROFILE.test(e.profile_id) || e.profile_id.length > 80) bad('profile_id is not a software profile id');
    if (e.event_id !== eventIdOf(e.profile_id, e.revision)) bad('event_id must be se_<profile_id>_r<revision>');
    if (e.revision !== (prev?.revision ?? 0) + 1) bad('revisions run r1, r2... in order; earlier ones are kept');
    if (e.supersedes_event_id !== (prev?.event_id ?? null)) bad('supersedes_event_id must be the previous revision, or null for r1');
    if (prev && !e.prior_claim) bad('a later revision states the prior claim');
    if (e.origin === 'baseline' && (e.first_published_at || e.receipt)) bad('a baseline is history and never has a publication receipt');
    if (e.origin === 'baseline' && prev && prev.origin !== 'baseline') bad('a baseline cannot follow a product update');
    if (Boolean(e.first_published_at) !== Boolean(e.receipt)) bad('first_published_at and its receipt go together');
    if (!e.missing_evidence.length) bad('missing_evidence states at least one open point');
    if (!e.impact.length || new Set(e.impact.map((x) => x.decision)).size !== e.impact.length) bad('impact needs at least one decision, each once');
    const ids = new Set(e.sources.map((s) => s.id));
    if (!ids.size || ids.size !== e.sources.length) bad('sources need unique ids');
    for (const c of [e.prior_claim, e.new_claim].filter(Boolean)) if (!c.source_ids.length || c.source_ids.some((id) => !ids.has(id))) bad('every claim cites listed sources');
    last.set(e.profile_id, e);
  }
  return problems;
}

// Publication receipt of one event, after its Pages publication was verified. Once only, product updates only.
export function sealSoftwareEvent(file, { eventId, publishedAt, pagesRun, commit }) {
  const e = file.events.find((x) => x.event_id === eventId);
  if (!e || e.origin !== 'product_update') throw new Error(`${eventId} is not a product update`);
  if (e.first_published_at) throw new Error(`${eventId} is already sealed`);
  if (!/Z$/.test(String(publishedAt)) || Number.isNaN(Date.parse(publishedAt))) throw new Error('publishedAt must be an ISO UTC time');
  const next = { ...file, events: file.events.map((x) => (x === e ? { ...x, first_published_at: new Date(publishedAt).toISOString(), receipt: { pages_run: String(pagesRun), commit: String(commit), kind: 'github_pages_publication' } } : x)) };
  const problems = softwareEventsProblems(next);
  if (problems.length) throw new Error(problems.join('; '));
  return next;
}

async function readEvents(fetchPublic) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('deadline')); }, TIMEOUT_MS); });
  const read = async () => {
    const r = await fetchPublic(SOFTWARE_EVENTS_PATH, { signal: controller.signal, headers: { accept: 'application/json', 'cache-control': 'no-cache' }, redirect: 'manual' });
    if (r.status !== 200 || !r.body || !r.headers.get('content-type')?.toLowerCase().includes('application/json')) throw new Error('invalid upstream response');
    const reader = r.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let text = '';
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) { reader.cancel().catch(() => {}); throw new Error('oversized'); }
      text += decoder.decode(value, { stream: true });
    }
    const file = JSON.parse(text + decoder.decode());
    if (softwareEventsProblems(file).length) throw new Error('invalid snapshot');
    return file;
  };
  try { return await Promise.race([read(), deadline]); } finally { clearTimeout(timer); }
}

// The two published files together, or a bounded 503: never one without the other.
export async function readSoftwareSource(fetchPublic) {
  if (!fetchPublic) throw new HttpError(503, 'atlas_unavailable');
  try {
    const [atlas, file] = await Promise.all([readPublicSoftware(fetchPublic), readEvents(fetchPublic)]);
    const profiles = new Map(atlas.profiles.map((p) => [p.id, { id: p.id, name: p.name, url: `${SITE}/software/${p.id}/` }]));
    const events = file.events.filter((e) => profiles.has(e.profile_id));
    return { profiles, events, state: fingerprint([events, [...profiles.keys()]]) };
  } catch {
    throw new HttpError(503, 'atlas_unavailable');
  }
}

export function softwareEntries(source) {
  return (source?.events ?? []).map((event) => {
    const dates = [...new Set(event.sources.map((s) => s.published).filter(Boolean))].sort();
    return {
      kind: 'software',
      update_id: event.event_id,
      deployment_id: null,
      profile_id: event.profile_id,
      origin: event.origin === 'baseline' ? 'historical_backfill' : 'product_update',
      first_published_at: event.first_published_at,
      source_publication_dates: dates,
      source_periods: sourcePeriods(dates),
      source_interval: sourceInterval(dates),
      event,
      profile: source.profiles.get(event.profile_id),
      superseded_by: source.events.find((x) => x.supersedes_event_id === event.event_id)?.event_id ?? null,
    };
  });
}

const claimView = (c) => (c ? { text: c.text, kind: c.kind, kind_label: CLAIM_KINDS[c.kind], source_ids: c.source_ids } : null);

export function softwareItemOf({ entry }) {
  const { event: e, profile } = entry;
  const baseline = e.origin === 'baseline';
  const state = baseline ? 'baseline' : e.first_published_at ? 'published' : 'not_published';
  const label = { baseline: 'In the catalogue when software tracking began (history)', published: 'Publication time known', not_published: 'Reviewed; no publication receipt yet' }[state];
  return {
    event_id: e.event_id,
    source: 'software-decision-events',
    profile_id: e.profile_id,
    title: profile.name,
    url: profile.url,
    change: { id: e.change_kind, label: CHANGE_KINDS[e.change_kind] },
    version_scope: e.version_scope,
    what_changed: e.new_claim.text,
    prior_claim: claimView(e.prior_claim),
    new_claim: claimView(e.new_claim),
    correction: e.change_kind === 'correction',
    regressive: e.change_kind === 'withdrawal',
    supersedes_event_id: e.supersedes_event_id,
    superseded_by_event_id: entry.superseded_by,
    origin: entry.origin,
    origin_label: label,
    publication: { state, label },
    dates: {
      source_publication_dates: entry.source_publication_dates,
      reviewed_at: e.reviewed_at,
      first_published_at: e.first_published_at,
      first_published_note: { baseline: 'History: in the catalogue before software tracking began, not a new event.', published: 'When whyhumanoid first published this event (publication receipt).', not_published: 'No publication receipt yet, so it never counts as new.' }[state],
    },
    decision_impact: impactView(e.impact),
    impact_note: IMPACT_NOTE,
    earlier_evidence: 'retained',
    missing_evidence: e.missing_evidence,
    next_check: e.next_check,
    sources: e.sources,
    evidence_status: 'Claims as the cited sources state them. A demonstration or an announcement is not evidence of reliable operation.',
  };
}
