#!/usr/bin/env node
// Integrator evidence review (Javier, 7 Dec 2026): the published decision method's eight criteria applied to every
// provider in the Integrators catalogue, as a source review of the existing public corpus. It is NOT a customer
// worksheet: task, site, mandatory gates and suitability stay unknown, and nothing here is a score, rank or grade.
//
// Source of truth: tools/integrator-decision-review.json, a reviewed interpretation that cites immutable provider,
// capability and project ids with exact literal excerpts from the public corpus already exported from the master:
//   data/preview/integrators.json   the 26 Integrators cells per provider (catalogue excerpts)
//   data/integrators/evidence.json  Integrator Capabilities and Integrator Projects (linked records)
// It adds no facts. A fresh original fact goes to the master first (Codex), never into this review.
//
//   node --no-warnings tools/integrator-assessments.mjs            write data/integrators/decision-assessments.json
//   node --no-warnings tools/integrator-assessments.mjs --check    fail if out of date, stale or invalid
//   node --no-warnings tools/integrator-assessments.mjs --fingerprints [ids…]   print current source fingerprints
//   node --no-warnings tools/integrator-assessments.mjs --review <file> [--only id,id]   validate a draft review
//
// Staleness: each provider review stores the SHA-256 of its own source records (catalogue row, capabilities and the
// projects it takes part in). Any change to those records fails the check until the provider is re-read and the
// fingerprint updated by a reviewer. A new capability or project for a provider therefore cannot go unreviewed.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PUBLIC_TEXT_RULES } from '../server/src/public/text.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
export const OUT = 'data/integrators/decision-assessments.json';
export const REVIEW = 'tools/integrator-decision-review.json';
export const VERSION = '1.0.0';

// Sub-criteria: the framework's "evidence" text for each criterion, split into the items a buyer must resolve.
export const SUBCRITERIA = {
  paid_repetition: [
    ['customers_sites_units', 'Distinct customers, sites and units'],
    ['paid_status', 'Paid work versus free trials'],
    ['operating_period', 'Operating months'],
    ['expansion_renewal', 'Executed expansion and renewal'],
    ['customer_reference', 'Relevant authorised customer reference'],
    ['provider_role', "This provider's role in the work"],
  ],
  fleet_performance: [
    ['cohort_exposure', 'Cohort, exclusions, robot-hours and dates'],
    ['configuration_workload', 'Configuration and workload'],
    ['availability_interventions', 'Availability denominator, intervention rate and recovery time'],
    ['failures_mtbf', 'Failure definition and MTBF'],
    ['output_quality', 'Accepted output per shift and quality against the same manual baseline'],
    ['worst_site', 'Worst-site results'],
  ],
  operations_integration: [
    ['response_restoration', 'Response and restoration times and on-call coverage'],
    ['spares_maintenance', 'Spares, travel and maintenance'],
    ['training_exceptions', 'Training and exception handling'],
    ['system_interfaces', 'PLC, line control, MES/WMS and quality interfaces'],
    ['real_input_tests', 'Environmental tests with real customer inputs'],
    ['remaining_labour', "Teleoperation and the customer's remaining labour"],
  ],
  repeatable_delivery: [
    ['comparable_sites', 'Comparable sites'],
    ['commissioning_effort', 'Commissioning time and engineering hours'],
    ['reuse_adaptation', 'Reused interfaces and site adaptations'],
    ['second_site_cost', 'Second-site cost'],
    ['bottleneck', 'The specific bottleneck that must improve'],
  ],
  economics_contract: [
    ['scoped_quote', 'Dated scoped quote, currency, validity and contracting mode'],
    ['full_cost', 'Installation, integration, energy, human assistance, maintenance, travel, downtime and rejects'],
    ['recurring_charges', 'Subscriptions, usage charges, minimums and overages'],
    ['acceptance_warranty', 'Acceptance, warranty and responsibility for failures'],
    ['payback', 'Payback for the same demand and accepted output'],
  ],
  data_learning: [
    ['data_rights', 'Data collected, ownership, access and training or reuse permission'],
    ['security_remote', 'Security and remote access'],
    ['retention_portability', 'Retention, deletion, export and configuration or log portability'],
    ['measured_learning', 'Measured learning on a stated version, with regression tests'],
  ],
  team_domain: [
    ['accountable_roles', 'Accountable delivery and support roles'],
    ['deployment_experience', 'Physical deployment experience'],
    ['process_expertise', 'Process and quality expertise'],
    ['references', 'References'],
    ['staffing_continuity', 'Staffing continuity'],
    ['failure_responses', 'Documented responses to failures and technology changes'],
  ],
  continuity_exit: [
    ['service_capacity', 'Service capacity'],
    ['dependencies', 'OEM and software dependencies'],
    ['version_support', 'Hardware and version support and spares'],
    ['handover_exit', 'Transfer, handover and exit terms'],
    ['future_services', 'Optional future services with pricing and portability'],
  ],
};

export const COVERAGE = [
  { id: 'limited', label: 'Limited reported evidence', note: 'At least one attributed report of activity, a result or an agreement addresses part of the criterion. Other parts stay unresolved. Never a pass.' },
  { id: 'stated_only', label: 'Offered, planned or described only', note: 'Sources describe an offer, plan, target or capability, but report no activity or result for this criterion.' },
  { id: 'unknown', label: 'Unknown', note: 'The reviewed corpus holds no evidence that addresses this criterion. Absence of evidence is not a failure.' },
];
export const CLAIMS = [
  { id: 'reported_result', label: 'Reported result', note: 'A figure or outcome reported by a party; not independently verified.', reported: true },
  { id: 'reported_activity', label: 'Reported activity', note: 'Work reported as having taken place (deployment, pilot, test, demonstration).', reported: true },
  { id: 'agreement', label: 'Agreement or award', note: 'A signed or announced commitment. Proves a commitment, not performance.', reported: true },
  { id: 'offer', label: 'Offer', note: 'What the provider offers or sells. Not evidence of delivery.', reported: false },
  { id: 'plan_or_target', label: 'Plan or target', note: 'A future plan, target, letter of intent or programme. Not an achieved result.', reported: false },
  { id: 'description', label: 'Description', note: 'A description of the provider, its role, team, software or stack.', reported: false },
  { id: 'boundary', label: 'Catalogue boundary', note: 'The catalogue records that something is not established or must not be inferred.', reported: false },
];
// Attribution is relative to the provider being assessed.
export const ATTRIBUTIONS = [
  { id: 'assessed_provider', label: 'This provider' },
  { id: 'customer', label: 'Customer' },
  { id: 'other_party', label: 'Partner or other project party' },
  { id: 'joint', label: 'Joint statement including this provider' },
  { id: 'third_party', label: 'Third party (not independent verification)' },
  { id: 'catalogue', label: 'Why Humanoid? catalogue reading' },
];
export const SOURCE_KINDS = {
  catalogue: 'Catalogue field excerpt (curated summary, not a verbatim quote from the original source)',
  capability: 'Capability record excerpt (curated summary, not a verbatim quote from the original source)',
  project: 'Project record excerpt (curated summary, not a verbatim quote from the original source)',
};
const CAP_FIELDS = ['service', 'task', 'platform', 'service_territory', 'delivery', 'interfaces', 'support', 'statement', 'limitations'];
const PROJ_FIELDS = ['name', 'customer', 'site', 'country', 'platforms', 'task', 'stage', 'dates', 'results', 'conditions', 'limitations'];
const FORBIDDEN_KEY = /^(score|scores|rank|ranking|rating|grade|winner|weight|points|stars|position|percentile|recommended|preferred)$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// A real calendar date in ISO form (2026-02-30 and 2026-13-01 are rejected).
export const isIsoDate = (v) => {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const today = () => new Date().toISOString().slice(0, 10);
const PROVIDER_KEYS = new Set(['source_sha256', 'considered', 'criteria', 'nota_interna']);
const RECORD_KEYS = new Set(['coverage', 'summary', 'evidence', 'addressed', 'unresolved', 'next_question', 'nota_interna']);
const EVIDENCE_KEYS = new Set(['src', 'id', 'field', 'excerpt', 'attribution', 'claim']);

const sha = (v) => createHash('sha256').update(v).digest('hex');
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v));

export function loadSources() {
  return {
    framework: read('data/integrators/decision-framework.json'),
    rows: read('data/preview/integrators.json').rows,
    evidence: read('data/integrators/evidence.json'),
    atlas: read('data/integrators/atlas.json'),
  };
}

// The records a provider's review must have read: its catalogue row, its capabilities and the projects it takes part in.
export function providerSources(src, id) {
  const row = src.rows.find((r) => r.provider_id === id);
  const caps = src.evidence.capabilities.filter((c) => c.provider_id === id);
  const projects = src.evidence.projects.filter((p) => p.participants.some((x) => x.provider_id === id));
  const tidy = (r) => (r ? Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_'))) : null);
  const clean = tidy(row);
  // Peers in a shared project: their catalogue rows can be cited, so any change to them also makes this review stale.
  const peerIds = sharedPeers(src, id);
  const peers = peerIds.map((pid) => tidy(src.rows.find((r) => r.provider_id === pid)));
  return { row: clean, caps, projects, peers: peerIds, sha256: sha(canon({ row: clean, caps, projects, peers })) };
}
export function sharedPeers(src, id) {
  const out = new Set();
  for (const p of src.evidence.projects) if (p.participants.some((x) => x.provider_id === id)) for (const x of p.participants) out.add(x.provider_id);
  for (const p of src.atlas.projects ?? []) if (p.providers?.some((x) => x.id === id)) for (const x of p.providers) out.add(x.id);
  out.delete(id);
  return [...out].sort();
}

function textProblems(where, v, { min = 1, max = 900 } = {}) {
  if (typeof v !== 'string' || v.trim().length < min) return [`${where}: text required`];
  const out = [];
  if (v.length > max) out.push(`${where}: longer than ${max} characters`);
  if (v !== v.trim() || /\s{2,}/.test(v)) out.push(`${where}: stray whitespace`);
  if (/[—<>]/.test(v)) out.push(`${where}: uses a forbidden character (long dash or markup)`);
  if (/\bcrucial\b/i.test(v)) out.push(`${where}: forbidden word`);
  if (/https?:\/\//i.test(v)) out.push(`${where}: URLs belong to cited records, not review text`);
  for (const [label, rule] of PUBLIC_TEXT_RULES) if (rule.test(v)) out.push(`${where}: internal editorial wording (${label}): ${v.match(rule)[0]}`);
  return out;
}
function forbiddenKeys(v, where, out) {
  if (Array.isArray(v)) v.forEach((x, i) => forbiddenKeys(x, `${where}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (FORBIDDEN_KEY.test(k)) out.push(`${where}.${k}: score, rank or grade fields are not allowed`); forbiddenKeys(x, `${where}.${k}`, out); }
}

// Resolves one cited excerpt against the corpus. Returns { text, record } or a problem string.
function resolve(src, providerId, e) {
  if (e.src === 'catalogue') {
    const row = src.rows.find((r) => r.provider_id === e.id);
    if (!row) return `catalogue provider ${e.id} does not exist`;
    if (e.id !== providerId && !sharedPeers(src, providerId).includes(e.id)) return `catalogue cell of ${e.id} cited without a shared project`;
    if (!(e.field in row) || e.field.startsWith('_')) return `catalogue field ${e.field} does not exist`;
    return { text: String(row[e.field] ?? ''), record: { kind: 'catalogue', provider_id: e.id, checked_at: row.reviewed_at, sources: String(row.source_urls ?? '').split(/\s+/).filter(Boolean).map((url) => ({ url, locator: null })), dates: row.source_dates ?? null } };
  }
  if (e.src === 'capability') {
    const c = src.evidence.capabilities.find((x) => x.id === e.id);
    if (!c) return `capability ${e.id} does not exist`;
    if (c.provider_id !== providerId) return `capability ${e.id} belongs to ${c.provider_id}`;
    if (!CAP_FIELDS.includes(e.field)) return `capability field ${e.field} is not citable`;
    return { text: String(c[e.field] ?? ''), record: { kind: 'capability', id: c.id, checked_at: c.checked_at, evidence_stage: c.evidence_stage, sources: [{ url: c.source.url, locator: c.source.locator }], dates: null } };
  }
  if (e.src === 'project') {
    const p = src.evidence.projects.find((x) => x.id === e.id);
    if (!p) return `project ${e.id} does not exist`;
    if (!p.participants.some((x) => x.provider_id === providerId)) return `project ${e.id} does not include ${providerId}`;
    let text;
    const m = /^role:(int_[a-z0-9_]+)$/.exec(e.field);
    if (m) { const part = p.participants.find((x) => x.provider_id === m[1]); if (!part) return `project ${e.id} has no participant ${m[1]}`; text = part.role; }
    else if (PROJ_FIELDS.includes(e.field)) text = String(p[e.field] ?? '');
    else return `project field ${e.field} is not citable`;
    return { text, record: { kind: 'project', id: p.id, checked_at: p.checked_at, stage: p.stage, sources: p.sources.map((s) => ({ url: s.url, locator: s.locator })), dates: p.dates } };
  }
  return `unknown source kind ${e.src}`;
}

export function validateReview(review, src, opts = {}) {
  const { only = null } = opts;
  const problems = [];
  const fw = src.framework;
  const critIds = fw.criteria.map((c) => c.id);
  if (JSON.stringify(Object.keys(SUBCRITERIA)) !== JSON.stringify(critIds)) problems.push('sub-criteria do not cover the framework criteria in order');
  forbiddenKeys(review, 'review', problems);
  if (review.version !== VERSION) problems.push(`review version must be ${VERSION}`);
  if (review.framework_version !== fw.version) problems.push(`review was written for framework ${review.framework_version}, current is ${fw.version}`);
  if (!isIsoDate(review.cutoff)) problems.push('review cutoff must be a real ISO date');
  else if (review.cutoff > (opts.today ?? today())) problems.push(`review cutoff ${review.cutoff} is in the future`);
  for (const k of Object.keys(review)) if (!['version', 'framework_version', 'cutoff', 'reviewed_at', 'reviewer', 'nota', 'providers'].includes(k)) problems.push(`review: unknown key ${k}`);
  if (!isIsoDate(review.reviewed_at) || review.reviewed_at < review.cutoff) problems.push('review reviewed_at must be a real ISO date on or after the cut-off');
  else if (review.reviewed_at > (opts.today ?? today())) problems.push(`review reviewed_at ${review.reviewed_at} is in the future`);
  if (fw.updated_at > review.cutoff) problems.push('the method changed after the review cut-off');
  const ids = src.rows.map((r) => r.provider_id);
  const reviewed = Object.keys(review.providers ?? {});
  const scope = only ? ids.filter((x) => only.includes(x)) : ids;
  if (!only) {
    for (const id of ids) if (!reviewed.includes(id)) problems.push(`${id}: provider has no review`);
    for (const id of reviewed) if (!ids.includes(id)) problems.push(`${id}: reviewed provider is not in the catalogue`);
  }
  const claimById = new Map(CLAIMS.map((c) => [c.id, c]));
  const summaries = new Map();
  for (const id of scope) {
    const pr = review.providers?.[id];
    if (!pr) { if (only) problems.push(`${id}: provider has no review`); continue; }
    for (const k of Object.keys(pr)) if (!PROVIDER_KEYS.has(k)) problems.push(`${id}: unknown key ${k}`);
    const s = providerSources(src, id);
    if (pr.source_sha256 !== s.sha256) problems.push(`${id}: source records changed since review (stale); re-read the provider and update source_sha256 to ${s.sha256}`);
    const expected = [...s.caps.map((c) => c.id), ...s.projects.map((p) => p.id)].sort();
    if (JSON.stringify([...(pr.considered ?? [])].sort()) !== JSON.stringify(expected)) problems.push(`${id}: considered must list exactly its capabilities and projects: ${expected.join(', ') || '(none)'}`);
    const crit = pr.criteria ?? {};
    for (const k of Object.keys(crit)) if (!critIds.includes(k)) problems.push(`${id}: unknown criterion ${k}`);
    for (const cid of critIds) {
      const w = `${id} ${cid}`;
      const r = crit[cid];
      if (!r) { problems.push(`${w}: missing`); continue; }
      for (const k of Object.keys(r)) if (!RECORD_KEYS.has(k)) problems.push(`${w}: unknown key ${k}`);
      if (!COVERAGE.some((c) => c.id === r.coverage)) problems.push(`${w}: unknown coverage ${r.coverage}`);
      problems.push(...textProblems(`${w} summary`, r.summary, { min: 40 }), ...textProblems(`${w} next_question`, r.next_question, { min: 20, max: 400 }));
      if (typeof r.next_question === 'string' && !r.next_question.trim().endsWith('?')) problems.push(`${w}: next_question must be a question`);
      if (typeof r.summary === 'string') { const k = r.summary.toLowerCase(); if (summaries.has(k)) problems.push(`${w}: summary repeats ${summaries.get(k)} verbatim`); else summaries.set(k, w); }
      const ev = Array.isArray(r.evidence) ? r.evidence : (problems.push(`${w}: evidence must be a list`), []);
      const seen = new Set();
      ev.forEach((e, i) => {
        const we = `${w} evidence[${i}]`;
        for (const k of Object.keys(e)) if (!EVIDENCE_KEYS.has(k)) problems.push(`${we}: unknown key ${k}`);
        if (!claimById.has(e.claim)) problems.push(`${we}: unknown claim ${e.claim}`);
        if (!ATTRIBUTIONS.some((a) => a.id === e.attribution)) problems.push(`${we}: unknown attribution ${e.attribution}`);
        if (e.claim === 'boundary' && e.attribution !== 'catalogue') problems.push(`${we}: a catalogue boundary is attributed to the catalogue`);
        if (e.attribution === 'catalogue' && e.claim !== 'boundary') problems.push(`${we}: only a boundary is attributed to the catalogue reading`);
        if (typeof e.excerpt !== 'string' || e.excerpt.trim().length < 4) problems.push(`${we}: excerpt required`);
        const res = resolve(src, id, e);
        if (typeof res === 'string') problems.push(`${we}: ${res}`);
        else {
          if (typeof e.excerpt === 'string' && !res.text.includes(e.excerpt)) problems.push(`${we}: excerpt "${e.excerpt}" is not literally in ${e.src} ${e.id} ${e.field}`);
          if (!isIsoDate(res.record.checked_at)) problems.push(`${we}: cited record has no real ISO check date (${res.record.checked_at})`);
          else if (res.record.checked_at > review.cutoff) problems.push(`${we}: cited record checked ${res.record.checked_at}, after the cut-off`);
          if (res.record.kind !== 'catalogue' && !pr.considered?.includes(res.record.id)) problems.push(`${we}: cited record is not in considered`);
        }
        const key = `${e.src}|${e.id}|${e.field}|${e.excerpt}`;
        if (seen.has(key)) problems.push(`${we}: duplicate excerpt`); seen.add(key);
      });
      const substantive = ev.filter((e) => e.claim !== 'boundary');
      const reported = substantive.some((e) => claimById.get(e.claim)?.reported);
      const want = reported ? 'limited' : substantive.length ? 'stated_only' : 'unknown';
      if (r.coverage !== want) problems.push(`${w}: coverage ${r.coverage} does not match the cited claims (expected ${want})`);
      const subs = SUBCRITERIA[cid].map(([x]) => x);
      const placed = [];
      for (const [i, a] of (r.addressed ?? []).entries()) {
        const wa = `${w} addressed[${i}]`;
        if (!subs.includes(a.sub)) problems.push(`${wa}: unknown sub-criterion ${a.sub}`);
        placed.push(a.sub);
        problems.push(...textProblems(`${wa} note`, a.note, { min: 15, max: 600 }));
        problems.push(...textProblems(`${wa} remaining`, a.remaining, { min: 10, max: 400 }));
        if (!Array.isArray(a.refs) || !a.refs.length) problems.push(`${wa}: refs required`);
        for (const n of a.refs ?? []) { const e = ev[n]; if (!e) problems.push(`${wa}: ref ${n} does not exist`); else if (e.claim === 'boundary') problems.push(`${wa}: a boundary cannot address a sub-criterion`); }
        for (const k of Object.keys(a)) if (!['sub', 'note', 'remaining', 'refs'].includes(k)) problems.push(`${wa}: unknown key ${k}`);
      }
      for (const [i, u] of (r.unresolved ?? []).entries()) {
        const wu = `${w} unresolved[${i}]`;
        if (!Array.isArray(u.subs) || !u.subs.length) problems.push(`${wu}: subs required`);
        for (const x of u.subs ?? []) { if (!subs.includes(x)) problems.push(`${wu}: unknown sub-criterion ${x}`); placed.push(x); }
        problems.push(...textProblems(`${wu} reason`, u.reason, { min: 15, max: 600 }));
        for (const k of Object.keys(u)) if (!['subs', 'reason'].includes(k)) problems.push(`${wu}: unknown key ${k}`);
      }
      for (const x of subs) { const n = placed.filter((y) => y === x).length; if (n !== 1) problems.push(`${w}: sub-criterion ${x} placed ${n} times (must be exactly once)`); }
      if (!(r.unresolved ?? []).length) problems.push(`${w}: a catalogue review always leaves something unresolved`);
      if (r.coverage === 'unknown' && (r.addressed ?? []).length) problems.push(`${w}: unknown coverage cannot address sub-criteria`);
      if (r.coverage !== 'unknown' && !(r.addressed ?? []).length) problems.push(`${w}: cited evidence must address at least one sub-criterion`);
      for (const [i, e] of ev.entries()) if (e.claim !== 'boundary' && !(r.addressed ?? []).some((a) => a.refs?.includes(i))) problems.push(`${w} evidence[${i}]: not used by any addressed sub-criterion`);
    }
  }
  return problems;
}

export function buildAssessments(review, src) {
  const problems = validateReview(review, src);
  if (problems.length) return { problems };
  const fw = src.framework;
  const claimById = new Map(CLAIMS.map((c) => [c.id, c]));
  const providers = src.rows.map((row) => {
    const id = row.provider_id;
    const ap = src.atlas.providers.find((p) => p.id === id);
    const pr = review.providers[id];
    return {
      id, name: ap.display_name, status: ap.status, group: ap.group,
      group_label: src.atlas.groups.find((g) => g.id === ap.group)?.label ?? ap.group,
      catalogue_status: row.catalog_status, catalogue_reviewed_at: row.reviewed_at,
      source_sha256: pr.source_sha256,
      criteria: fw.criteria.map((c) => {
        const r = pr.criteria[c.id];
        const evidence = r.evidence.map((e) => {
          const { record } = resolve(src, id, e);
          return {
            source_kind: e.src, record_id: e.src === 'catalogue' ? e.id : record.id, field: e.field, excerpt: e.excerpt,
            excerpt_type: SOURCE_KINDS[e.src], attribution: e.attribution, claim: e.claim,
            record_checked_at: record.checked_at ?? null, record_dates: record.dates ?? null,
            ...(record.stage ? { project_stage: record.stage } : {}), ...(record.evidence_stage ? { evidence_stage: record.evidence_stage } : {}),
            sources: record.sources,
          };
        });
        const subLabel = new Map(SUBCRITERIA[c.id]);
        return {
          criterion: c.id, coverage: r.coverage, summary: r.summary,
          addressed: r.addressed.map((a) => ({ sub: a.sub, label: subLabel.get(a.sub), basis: a.refs.some((n) => claimById.get(r.evidence[n].claim).reported) ? 'reported' : 'stated', note: a.note, remaining: a.remaining, evidence: a.refs })),
          unresolved: r.unresolved.map((u) => ({ subs: u.subs, labels: u.subs.map((x) => subLabel.get(x)), reason: u.reason })),
          next_question: r.next_question, evidence,
        };
      }),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
  const byCriterion = Object.fromEntries(fw.criteria.map((c) => [c.id, Object.fromEntries(COVERAGE.map((v) => [v.id, providers.filter((p) => p.criteria.find((x) => x.criterion === c.id).coverage === v.id).length]))]));
  const out = {
    title: 'Integrator evidence review',
    version: VERSION,
    framework_version: fw.version,
    note: 'The eight criteria of the integrator decision method applied to every provider in the Integrators catalogue, using only the catalogue\'s existing public source corpus. This is a catalogue source review, not a project assessment: task, site, mandatory gates and suitability are unknown until a buyer scopes them. Evidence coverage describes what the sources say, not supplier quality; there are no scores, rankings or winners. Every statement keeps its attribution and is not independently verified by Why Humanoid?. An offer, plan or target is never an achieved result. Unknown means not demonstrated in the reviewed sources, not a failure.',
    cutoff: review.cutoff,
    reviewed_at: review.reviewed_at,
    source_review_dates: 'Source-check dates are those on each cited record. Reviewing the catalogue on the review date does not imply a fresh check of every original page.',
    corpus: {
      catalogue: { tab: src.atlas.source.tab, providers: src.rows.length, snapshot: src.atlas.snapshot },
      linked_evidence: { tabs: src.evidence.source.tabs, exported_at: src.evidence.exported_at, capabilities: src.evidence.capabilities.length, projects: src.evidence.projects.length },
    },
    criteria: fw.criteria.map((c) => ({ id: c.id, label: c.label, question: c.question, subcriteria: SUBCRITERIA[c.id].map(([sid, label]) => ({ id: sid, label })) })),
    coverage_states: COVERAGE, claim_kinds: CLAIMS.map(({ reported, ...c }) => c), attributions: ATTRIBUTIONS, excerpt_types: SOURCE_KINDS,
    not_assessed: ['Mandatory gates (scope and role, site coverage, safety, incident support, data terms, commercial scope, acceptance and exit) for any project', 'Suitability for any task or site', 'Whether any requirement is met'],
    counts: { providers: providers.length, records: providers.length * fw.criteria.length, by_criterion: byCriterion, by_coverage: Object.fromEntries(COVERAGE.map((v) => [v.id, Object.values(byCriterion).reduce((s, x) => s + x[v.id], 0)])) },
    providers,
  };
  return { problems: [], out };
}

// Strict shape of the public file: exact keys at every level, https sources without credentials, no worksheet answers.
const TOP_KEYS = ['title', 'version', 'framework_version', 'note', 'cutoff', 'reviewed_at', 'source_review_dates', 'corpus', 'criteria', 'coverage_states', 'claim_kinds', 'attributions', 'excerpt_types', 'not_assessed', 'counts', 'providers'];
const P_KEYS = ['id', 'name', 'status', 'group', 'group_label', 'catalogue_status', 'catalogue_reviewed_at', 'source_sha256', 'criteria'];
const R_KEYS = ['criterion', 'coverage', 'summary', 'addressed', 'unresolved', 'next_question', 'evidence'];
const E_KEYS = ['source_kind', 'record_id', 'field', 'excerpt', 'excerpt_type', 'attribution', 'claim', 'record_checked_at', 'record_dates', 'project_stage', 'evidence_stage', 'sources'];
export function exportSchemaProblems(json, src) {
  const problems = [];
  const keys = (o, allowed, where, required = allowed) => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return problems.push(`${where}: object expected`);
    for (const k of Object.keys(o)) if (!allowed.includes(k)) problems.push(`${where}: unexpected key ${k}`);
    for (const k of required) if (!(k in o)) problems.push(`${where}: missing ${k}`);
  };
  forbiddenKeys(json, 'export', problems);
  keys(json, TOP_KEYS, 'export');
  if (json.version !== VERSION) problems.push('export: unexpected version');
  if (!isIsoDate(json.cutoff) || json.cutoff > today()) problems.push('export: cut-off must be a real ISO date, not in the future');
  if (src && json.providers?.length !== src.rows.length) problems.push('export does not hold every catalogue provider');
  const crit = (json.criteria ?? []).map((c) => c.id);
  if (JSON.stringify(crit) !== JSON.stringify(Object.keys(SUBCRITERIA))) problems.push('export: criteria differ from the method');
  const seen = new Set();
  for (const [i, p] of (json.providers ?? []).entries()) {
    const w = `providers[${i}]`;
    keys(p, P_KEYS, w);
    if (!/^int_[a-z0-9_]+$/.test(p.id ?? '') || seen.has(p.id)) problems.push(`${w}: invalid or duplicate id`); seen.add(p.id);
    if (i && json.providers[i - 1].name.localeCompare(p.name, 'en', { sensitivity: 'base' }) > 0) problems.push(`${w}: providers must stay alphabetical`);
    if (JSON.stringify((p.criteria ?? []).map((r) => r.criterion)) !== JSON.stringify(crit)) problems.push(`${w}: records must follow the method's criteria`);
    for (const [j, r] of (p.criteria ?? []).entries()) {
      const wr = `${w}.criteria[${j}]`;
      keys(r, R_KEYS, wr);
      if (!COVERAGE.some((c) => c.id === r.coverage)) problems.push(`${wr}: unknown coverage`);
      for (const [k, e] of (r.evidence ?? []).entries()) {
        keys(e, E_KEYS, `${wr}.evidence[${k}]`, E_KEYS.filter((x) => !['project_stage', 'evidence_stage'].includes(x)));
        for (const s of e.sources ?? []) { let u = null; try { u = new URL(s.url); } catch {} if (!u || u.protocol !== 'https:' || u.username || u.password || /docs\.google\.com|drive\.google\.com/.test(u.hostname)) problems.push(`${wr}.evidence[${k}]: source must be a public https URL`); }
        if (!isIsoDate(e.record_checked_at)) problems.push(`${wr}.evidence[${k}]: check date must be a real ISO date`);
        else if (e.record_checked_at > json.cutoff) problems.push(`${wr}.evidence[${k}]: checked after the cut-off`);
      }
    }
  }
  return problems;
}
export const checkExport = exportSchemaProblems;

const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url)); } catch { return false; } })();
if (isMain) {
  const args = process.argv.slice(2);
  const src = loadSources();
  const arg = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  if (args[0] === '--fingerprints') {
    const want = args.slice(1);
    for (const r of src.rows) if (!want.length || want.includes(r.provider_id)) { const s = providerSources(src, r.provider_id); console.log(`${r.provider_id} ${s.sha256} considered=${JSON.stringify([...s.caps.map((c) => c.id), ...s.projects.map((p) => p.id)])}${s.peers.length ? ` peers=${s.peers.join(',')}` : ''}`); }
    process.exit(0);
  }
  const reviewPath = arg('--review');
  const review = reviewPath ? JSON.parse(readFileSync(reviewPath, 'utf8')) : read(REVIEW);
  if (reviewPath) {
    const only = arg('--only')?.split(',') ?? null;
    const p = validateReview(review, src, { only });
    if (p.length) { console.error(p.join('\n')); console.error(`${p.length} problem(s)`); process.exit(1); }
    console.log('review valid'); process.exit(0);
  }
  const { problems, out } = buildAssessments(review, src);
  if (problems.length) { console.error(problems.join('\n')); console.error(`${problems.length} problem(s)`); process.exit(1); }
  const text = `${JSON.stringify(out, null, 1)}\n`;
  if (args.includes('--check')) {
    let cur = null; try { cur = readFileSync(new URL(OUT, root), 'utf8'); } catch {}
    if (cur !== text) { console.error(`${OUT} is out of date: run node --no-warnings tools/integrator-assessments.mjs`); process.exit(1); }
    const p = checkExport(JSON.parse(cur), src); if (p.length) { console.error(p.join('\n')); process.exit(1); }
    console.log(`${OUT}: ${out.counts.providers} providers x ${out.criteria.length} criteria up to date`);
  } else { writeFileSync(new URL(OUT, root), text); console.log(`wrote ${OUT}: ${out.counts.records} records ${JSON.stringify(out.counts.by_coverage)}`); }
}
