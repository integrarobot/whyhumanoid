// Tests for the integrator evidence review (tools/integrator-assessments.mjs). They mutate in-memory copies of the
// committed review and public sources; nothing is written.
//   node --no-warnings --test tools/test-integrator-assessments.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OUT, REVIEW, SUBCRITERIA, buildAssessments, exportSchemaProblems, loadSources, providerSources, validateReview } from './integrator-assessments.mjs';
import { renderAssessmentsPage, renderProfileAssessment } from './integrator-assessments-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const clone = (x) => structuredClone(x);
const fresh = () => ({ review: read(REVIEW), src: loadSources() });
const has = (problems, re) => assert.ok(problems.some((p) => re.test(p)), `expected ${re} in:\n${problems.slice(0, 8).join('\n')}`);
const firstWith = (review, pred) => {
  for (const [id, p] of Object.entries(review.providers)) for (const [cid, r] of Object.entries(p.criteria)) if (pred(r, cid, id)) return { id, cid, r };
  throw new Error('no record matches');
};

test('committed review is valid, covers every provider and criterion and matches the export', () => {
  const { review, src } = fresh();
  const { problems, out } = buildAssessments(review, src);
  assert.deepEqual(problems, []);
  assert.equal(out.providers.length, src.rows.length);
  assert.equal(out.counts.records, src.rows.length * 8);
  assert.deepEqual(Object.keys(review.providers).sort(), src.rows.map((r) => r.provider_id).sort());
  assert.deepEqual(out, read(OUT));
  assert.deepEqual(exportSchemaProblems(read(OUT), src), []);
  for (const p of out.providers) for (const r of p.criteria) {
    const placed = [...r.addressed.map((a) => a.sub), ...r.unresolved.flatMap((u) => u.subs)].sort();
    assert.deepEqual(placed, SUBCRITERIA[r.criterion].map(([x]) => x).sort());
    assert.ok(r.unresolved.length > 0);
  }
});

test('missing and extra providers fail', () => {
  const { review, src } = fresh();
  const a = clone(review); delete a.providers[src.rows[0].provider_id];
  has(validateReview(a, src), /provider has no review/);
  const b = clone(review); b.providers.int_not_in_catalogue = clone(review.providers[src.rows[0].provider_id]);
  has(validateReview(b, src), /not in the catalogue/);
});

test('a changed or unsupported excerpt fails', () => {
  const { review, src } = fresh();
  const { r } = firstWith(review, (x) => x.evidence.length > 0);
  r.evidence[0].excerpt = `${r.evidence[0].excerpt} plus an invented claim`;
  has(validateReview(review, src), /is not literally in/);
});

test('citing another provider\'s capability fails', () => {
  const { review, src } = fresh();
  const { id, r } = firstWith(review, (x) => x.evidence.some((e) => e.src === 'capability'));
  const other = src.evidence.capabilities.find((c) => c.provider_id !== id);
  const e = r.evidence.find((x) => x.src === 'capability');
  e.id = other.id; e.excerpt = other.statement;
  has(validateReview(review, src), /belongs to/);
});

test('changed sources make a provider stale, and a new capability must be considered', () => {
  const { review, src } = fresh();
  const id = src.rows[0].provider_id;
  src.rows[0] = { ...src.rows[0], limitations: `${src.rows[0].limitations} Changed.` };
  has(validateReview(review, src), new RegExp(`${id}: source records changed since review`));
  const s2 = loadSources();
  s2.evidence.capabilities.push({ ...clone(s2.evidence.capabilities[0]), id: 'cap_new_unreviewed', provider_id: id });
  has(validateReview(fresh().review, s2), /considered must list exactly/);
});

test('changing a shared-project peer row makes the provider stale; an unrelated provider cell is rejected', () => {
  const { review, src } = fresh();
  const id = 'int_innov8';
  assert.ok(src.rows.some((r) => r.provider_id === 'int_bleu'));
  const peer = src.rows.findIndex((r) => r.provider_id === 'int_bleu');
  src.rows[peer] = { ...src.rows[peer], description: `${src.rows[peer].description} Changed.` };
  const p = validateReview(review, src, { only: [id, 'int_bleu'] });
  has(p, /int_innov8: source records changed since review/);
  has(p, /int_bleu: source records changed since review/);
  const { review: r2, src: s2 } = fresh();
  const other = s2.rows.find((r) => r.provider_id !== id && !providerSources(s2, id).peers.includes(r.provider_id));
  const rec = r2.providers[id].criteria.team_domain;
  rec.evidence.push({ src: 'catalogue', id: other.provider_id, field: 'sectors', excerpt: String(other.sectors).slice(0, 12), attribution: 'other_party', claim: 'description' });
  rec.addressed[0].refs.push(rec.evidence.length - 1);
  has(validateReview(r2, s2, { only: [id] }), /cited without a shared project/);
});

test('dates: impossible dates and a future cut-off or review date fail; future targets in source prose are allowed', () => {
  const { review, src } = fresh();
  const a = clone(review); a.cutoff = '2026-02-30';
  has(validateReview(a, src), /cutoff must be a real ISO date/);
  const b = clone(review); b.cutoff = '2099-01-01'; b.reviewed_at = '2099-01-01';
  const pb = validateReview(b, src, { today: '2026-12-07' });
  has(pb, /cutoff 2099-01-01 is in the future/); has(pb, /reviewed_at 2099-01-01 is in the future/);
  const c = clone(review); c.reviewed_at = '2026-13-01';
  has(validateReview(c, src), /reviewed_at must be a real ISO date/);
  const out = read(OUT); out.cutoff = '2099-01-01';
  has(exportSchemaProblems(out, src), /cut-off must be a real ISO date, not in the future/);
  // A target date such as H1 2027 or late 2027 inside a cited excerpt is source prose, not a check date.
  assert.ok(JSON.stringify(read(OUT)).includes('2027'));
  assert.deepEqual(validateReview(review, src, { today: review.reviewed_at }), []);
});

test('coverage follows reviewed claim classification', () => {
  const { review, src } = fresh();
  const { r } = firstWith(review, (x) => x.coverage === 'stated_only');
  r.coverage = 'limited';
  has(validateReview(review, src), /does not match the cited claims/);
  const { review: r2 } = fresh();
  const { r: u } = firstWith(r2, (x) => x.coverage === 'unknown');
  u.coverage = 'limited';
  has(validateReview(r2, src), /expected unknown/);
});

test('every sub-criterion is placed exactly once and something stays unresolved', () => {
  const { review, src } = fresh();
  const { r } = firstWith(review, (x) => x.unresolved.length > 0);
  r.unresolved[0].subs = r.unresolved[0].subs.slice(1);
  if (!r.unresolved[0].subs.length) r.unresolved.shift();
  has(validateReview(review, src), /placed 0 times|always leaves something unresolved/);
  const { review: r2 } = fresh();
  const { r: x, cid } = firstWith(r2, (y) => y.addressed.length > 0);
  x.unresolved.push({ subs: [x.addressed[0].sub], reason: 'Duplicate placement for the test.' });
  has(validateReview(r2, src), new RegExp(`${cid}: sub-criterion ${x.addressed[0].sub} placed 2 times`));
});

test('scores, ranks and grades are rejected anywhere', () => {
  const { review, src } = fresh();
  const { r } = firstWith(review, () => true);
  r.score = 3;
  has(validateReview(review, src), /score, rank or grade/);
  const out = read(OUT); out.providers[0].rank = 1;
  has(exportSchemaProblems(out, src), /score, rank or grade|unexpected key rank/);
});

test('boundaries are attributed to the catalogue and cannot address a sub-criterion', () => {
  const { review, src } = fresh();
  const { r } = firstWith(review, (x) => x.evidence.some((e) => e.claim === 'boundary') && x.addressed.length > 0);
  const n = r.evidence.findIndex((e) => e.claim === 'boundary');
  r.addressed[0].refs.push(n);
  r.evidence[n].attribution = 'assessed_provider';
  const p = validateReview(review, src);
  has(p, /boundary cannot address/); has(p, /attributed to the catalogue/);
});

test('evidence checked after the cut-off fails', () => {
  const { review, src } = fresh();
  const { id, r } = firstWith(review, (x) => x.evidence.some((e) => e.src === 'capability'));
  const capId = r.evidence.find((e) => e.src === 'capability').id;
  src.evidence.capabilities.find((c) => c.id === capId).checked_at = '2099-01-01';
  review.providers[id].source_sha256 = providerSources(src, id).sha256;
  has(validateReview(review, src), /after the cut-off/);
});

test('repeated placeholder summaries and URLs or long dashes in text fail', () => {
  const { review, src } = fresh();
  const ids = Object.keys(review.providers);
  review.providers[ids[1]].criteria.data_learning.summary = review.providers[ids[0]].criteria.data_learning.summary;
  review.providers[ids[2]].criteria.team_domain.next_question = 'See https://example.com for details?';
  review.providers[ids[3]].criteria.team_domain.summary += ' — note';
  review.providers[ids[4]].criteria.team_domain.summary += ' Cobot times do not transfer.';
  const p = validateReview(review, src);
  has(p, /repeats .* verbatim/); has(p, /URLs belong to cited records/); has(p, /forbidden character/); has(p, /internal editorial wording/);
});

test('public file schema: exact keys, https sources, alphabetical order', () => {
  const { src } = fresh();
  const a = read(OUT); a.providers[0].criteria[0].evidence.push({ ...a.providers.flatMap((p) => p.criteria.flatMap((r) => r.evidence))[0], sources: [{ url: 'http://example.com', locator: null }] });
  has(exportSchemaProblems(a, src), /public https URL/);
  const b = read(OUT); b.providers.reverse();
  has(exportSchemaProblems(b, src), /alphabetical/);
  const c = read(OUT); c.worksheet = {};
  has(exportSchemaProblems(c, src), /unexpected key worksheet/);
});

test('page renders every provider and record, escapes text and has no inline script', () => {
  const a = read(OUT);
  const html = renderAssessmentsPage(a, { companyPath: (id) => `/companies/${id}/` });
  assert.equal((html.match(/<details class="ar-rec"/g) ?? []).length, a.counts.records);
  assert.equal((html.match(/<section class="ar-provider"/g) ?? []).length, a.counts.providers);
  assert.ok(!/<script/i.test(html));
  assert.ok(!/\b(score|ranking|winner)\b/i.test(html.replace(/no scores or ranking|no scores, ranks or winners/gi, '')));
  const x = clone(a); x.providers[0].criteria[0].summary = '<img src=x onerror=alert(1)>';
  assert.ok(!renderAssessmentsPage(x).includes('<img src=x'));
  assert.match(renderProfileAssessment(a, a.providers[0].id), /evidence-review\/#p-/);
  assert.equal(renderProfileAssessment(a, 'int_missing'), '');
});

test('critical evidence boundaries stay in their records', () => {
  const out = read(OUT);
  const p = (id) => out.providers.find((x) => x.id === id);
  const text = (id, c) => JSON.stringify(p(id).criteria.find((r) => r.criterion === c));
  // Novares: one shared PoC; each party's figures stay with their own denominators.
  assert.ok(!/97\.2%/.test(text('int_innov8', 'fleet_performance')) || /Bleu/.test(text('int_innov8', 'fleet_performance')));
  for (const id of out.providers.map((x) => x.id)) for (const r of p(id).criteria) {
    for (const e of r.evidence) if (['offer', 'plan_or_target'].includes(e.claim)) assert.ok(r.addressed.filter((a) => a.evidence.includes(r.evidence.indexOf(e))).every((a) => a.basis === 'stated' || a.evidence.some((n) => !['offer', 'plan_or_target', 'description'].includes(r.evidence[n].claim))));
  }
  // Nothing is ever met: no record lacks unresolved sub-criteria.
  assert.ok(out.providers.every((x) => x.criteria.every((r) => r.unresolved.length)));
});
