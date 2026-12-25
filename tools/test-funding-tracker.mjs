// Humanoid Funding Tracker (3 Dec 2026): the strict contract of data/investment/funding-events.json, the counting rule,
// currency-separate quarterly totals, the static rendering on /investment/#funding-history, the empty state and the
// importer. Synthetic fixtures only (tools/fixtures/funding-tracker/); none of their text may reach the published file.
//   node --no-warnings --test tools/test-funding-tracker.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EMPTY_MESSAGE, EVENT, FUNDING_FILE, SCOPE_NOTE, exclusionReason, excludedGroups, fundingProblems, millionsToUnits,
  quarterlyTotals, readFunding, serializeFunding, sortEvents, eventDate,
} from './funding-tracker.mjs';
import { renderFundingTracker } from './funding-tracker-view.mjs';
import { CSV_HEADERS, csvToInput, importFunding, mergeFunding } from './funding-import.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const FIX = 'tools/fixtures/funding-tracker/';
const fixture = () => JSON.parse(read(`${FIX}pilots.json`));
const clone = (v) => JSON.parse(JSON.stringify(v));
const empty = () => ({ schema_version: 1, title: 'Humanoid Funding Tracker', scope_note: SCOPE_NOTE, reviewed_on: null, issuers: {}, events: [] });
const ev = (x, id) => x.events.find((e) => e.event_id === id);
const has = (problems, re) => problems.some((p) => re.test(p));
const refuse = (mutate, re) => { const x = fixture(); mutate(x); const p = fundingProblems(x); assert.ok(has(p, re), `expected ${re} in:\n${p.join('\n')}`); };

// ---------- contract ----------
test('the synthetic fixture and the empty dataset are valid and canonical', () => {
  const x = fixture();
  assert.deepEqual(fundingProblems(x), []);
  assert.equal(serializeFunding(x), read(`${FIX}pilots.json`));
  assert.deepEqual(fundingProblems(empty()), []);
  assert.ok(Object.values(x.issuers).every((i) => /^Example Robotics [A-Z]$/.test(i.name)), 'fixture makers are obviously fake');
  assert.ok(x.events.every((e) => e.sources.every((s) => s.url.startsWith('https://example.com/'))), 'fixture sources are reserved example URLs');
});

test('refusals: unknown or missing fields at every level', () => {
  refuse((x) => { x.extra = 1; }, /^dataset: unknown field extra$/);
  refuse((x) => { x.events[0].amount_usd = 1; }, /unknown field amount_usd/);
  refuse((x) => { delete x.events[0].rollup_key; }, /missing field rollup_key/);
  refuse((x) => { x.issuers['example-robotics-a'].website = 'https://example.com/'; }, /issuer example-robotics-a: unknown field website/);
  refuse((x) => { x.events[0].sources[0].author = 'x'; }, /source 1: unknown field author/);
  refuse((x) => { x.events[0].valuation.currency_note = 'x'; }, /valuation: unknown field currency_note/);
  refuse((x) => { x.events[0].investors[0].stake = 'x'; }, /investor 1: unknown field stake/);
  refuse((x) => { x.events[0].milestones = [{ label: 'x', date: '2025-02-13', date_precision: 'day', note: 'x' }]; }, /milestone 1: unknown field note/);
  assert.equal(EVENT.length, 23);
});

test('refusals: bad event ids, duplicates and dates', () => {
  refuse((x) => { x.events[0].event_id = 'fund-example-robotics-a-2025-02-13-1'; }, /event_id must be fund-/);
  refuse((x) => { x.events[0].event_id = 'fund-example-robotics-a-20250213-0'; }, /event_id must be fund-/);
  refuse((x) => { x.events[0].event_id = 'funding-example-robotics-a-20250213-1'; }, /event_id must be fund-/);
  refuse((x) => { x.events[0].event_id = 'fund-example-robotics-a-20250214-1'; }, /event_id date 20250214 must be its announced_on or closed_on/);
  refuse((x) => { x.events[0].event_id = 'fund-example-robotics-b-20250213-1'; }, /event_id must be fund-/);
  refuse((x) => { x.events[1].event_id = x.events[0].event_id; x.events[1].announced_on = x.events[0].announced_on; }, /duplicate event_id/);
  refuse((x) => { x.events[0].announced_on = null; x.events[0].closed_on = null; }, /announced_on or closed_on is required/);
  refuse((x) => { x.events[0].closed_on = '2025-02-30'; }, /closed_on must be YYYY-MM-DD/);
  refuse((x) => { const e = ev(x, 'fund-example-robotics-b-202606-1'); e.announced_on = '2026-06-01'; e.event_id = 'fund-example-robotics-b-20260601-1'; }, /announced_on must be YYYY-MM \(its date_precision\)/);
  refuse((x) => { const e = ev(x, 'fund-example-robotics-b-202606-1'); e.date_precision = 'day'; }, /announced_on must be YYYY-MM-DD/);
  refuse((x) => { x.events[0].date_basis = ''; }, /date_basis/);
  refuse((x) => { x.events[0].milestones = [{ label: 'Listing', date: '2025-02', date_precision: 'day' }]; }, /milestone 1: date must be YYYY-MM-DD/);
});

test('refusals: the counting rule', () => {
  refuse((x) => { const e = ev(x, 'fund-example-robotics-b-20261015-1'); e.counts_in_primary_cash = true; }, /counts_in_primary_cash is true but status is not closed; amount is null; currency is null/);
  refuse((x) => { ev(x, 'fund-example-robotics-a-20250327-2').counts_in_primary_cash = true; }, /amount_basis is not incremental/);
  refuse((x) => { const e = ev(x, 'fund-example-robotics-a-20250213-1'); e.status = 'announced'; }, /status is not closed/);
  refuse((x) => { ev(x, 'fund-example-robotics-c-20251201-1').counts_in_primary_cash = true; }, /amount_qualifier is not exact or at_least/);
  refuse((x) => { ev(x, 'fund-example-robotics-b-20260501-1').counts_in_primary_cash = true; }, /event_type is not primary_equity/);
  refuse((x) => { ev(x, 'fund-example-robotics-b-20260930-1').counts_in_primary_cash = true; }, /event_type is not primary_equity/);
  // Two counted events in one round: give the extension tranche the initial round's rollup_key.
  refuse((x) => { ev(x, 'fund-example-robotics-a-20250327-1').rollup_key = 'example-a-series-a'; }, /rollup_key example-a-series-a already has a counted event/);
  refuse((x) => { ev(x, 'fund-example-robotics-c-20250120-1').rollup_key = 'example-a-series-a'; }, /rollup_key example-a-series-a is used by another issuer/);
});

test('refusals: amounts, currencies, sources, issuers and paths', () => {
  refuse((x) => { const e = ev(x, 'fund-example-robotics-b-20261015-1'); e.currency = 'USD'; }, /currency must be null when amount is null/);
  refuse((x) => { const e = ev(x, 'fund-example-robotics-b-20261015-1'); e.amount = 0; e.currency = 'USD'; e.amount_qualifier = 'exact'; e.amount_basis = 'incremental'; }, /amount 0 is not allowed; an undisclosed amount is null/);
  refuse((x) => { x.events[0].amount = -5; }, /amount must be a positive number or null/);
  refuse((x) => { x.events[0].currency = 'USS'; }, /ISO 4217/);
  refuse((x) => { x.events[0].currency = '$'; }, /ISO 4217/);
  refuse((x) => { x.events[0].amount_qualifier = null; }, /amount_qualifier must be one of/);
  refuse((x) => { x.events[0].valuation.amount = 0; }, /valuation: amount 0 is not allowed/);
  refuse((x) => { x.events[0].valuation = { amount: null, currency: null, basis: null, text: null }; }, /valuation: give an amount or the source's text/);
  refuse((x) => { x.events[0].sources[0].url = 'http://example.com/synthetic/a'; }, /source 1: url must be https/);
  refuse((x) => { x.events[0].sources[0].url = 'https://user:pass@example.com/synthetic/a'; }, /url must not carry credentials/);
  refuse((x) => { x.events[0].sources = []; }, /at least one source is required/);
  refuse((x) => { x.events[0].sources[0].published_on = '13/02/2025'; }, /published_on must be YYYY-MM-DD/);
  refuse((x) => { x.events[0].issuer_id = 'example-robotics-z'; x.events[0].event_id = 'fund-example-robotics-z-20250213-1'; }, /issuer_id example-robotics-z does not resolve/);
  refuse((x) => { x.issuers['example-robotics-e'] = { name: 'Example Robotics E', company_path: null, catalogue_path: null }; }, /issuer example-robotics-e: no event uses it/);
  refuse((x) => { x.issuers['example-robotics-a'].company_path = '/companies/someone-else/'; }, /company_path must be \/companies\/example-robotics-a\//);
  refuse((x) => { x.issuers['example-robotics-a'].catalogue_path = '/robots/x/'; }, /catalogue_path must be a \/humanoids\/<slug>\/ page/);
  refuse((x) => { x.events[0].related_paths = ['https://example.com/']; }, /must be an internal page path/);
  refuse((x) => { x.events[0].investors.push({ name: 'Example Ventures One', role: 'participant' }); }, /listed twice/);
  refuse((x) => { x.events[0].investors[0].role = 'co-lead'; }, /role must be lead, participant or null/);
  refuse((x) => { x.events[0].notes = '<b>x</b>'; }, /notes is text or null/);
  refuse((x) => { x.reviewed_on = '2026-01-01'; }, /earlier than an event's reviewed_on/);
  const x = fixture();
  x.issuers['example-robotics-a'].company_path = '/companies/example-robotics-a/';
  x.events[0].related_paths = ['/wiki/not-a-page/'];
  const known = new Set(['/companies/example-robotics-a/']);
  const p = fundingProblems(x, { pathExists: (path) => known.has(path) });
  assert.deepEqual(p, ['event fund-example-robotics-a-20250213-1: related path /wiki/not-a-page/ is not a page of the site']);
  assert.ok(has(fundingProblems(empty(), {}).concat(fundingProblems({ ...empty(), reviewed_on: null, events: fixture().events }, {})), /reviewed_on must be YYYY-MM-DD \(null only while there are no events\)/));
});

test('exact conversion from millions with decimal strings', () => {
  assert.equal(millionsToUnits('6099.3222'), 6099322200);
  assert.equal(millionsToUnits('465.1'), 465100000);
  assert.equal(millionsToUnits('23.5'), 23500000);
  assert.equal(millionsToUnits('39000'), 39000000000);
  assert.equal(millionsToUnits('14.6'), 14600000);
  for (const bad of ['1,000', '1e3', '-5', '12.1234567', '$5', '']) assert.throws(() => millionsToUnits(bad));
});

// ---------- totals ----------
test('quarterly totals: counted events only, one series per currency, never merged', () => {
  const t = quarterlyTotals(fixture());
  assert.deepEqual(t.map((g) => [g.currency, g.quarter, g.total, g.at_least, g.events]), [
    ['EUR', '2025 Q1', 20000000, false, ['fund-example-robotics-c-20250120-1']],
    ['JPY', '2025 Q3', 1500000000, true, ['fund-example-robotics-d-20250815-1']],
    ['USD', '2025 Q1', 403000000, false, ['fund-example-robotics-a-20250213-1', 'fund-example-robotics-a-20250327-1']],
  ]);
  // 2025 Q1 holds USD 403m and EUR 20m: two totals, no sum of 423m anywhere.
  assert.ok(!t.some((g) => g.total === 423000000));
  // The quarter comes from closed_on when present (D closed 15 Aug, announced 1 Aug: Q3 either way; move the close).
  const x = fixture();
  ev(x, 'fund-example-robotics-d-20250815-1').announced_on = '2025-06-30';
  assert.equal(quarterlyTotals(x).find((g) => g.currency === 'JPY').quarter, '2025 Q3');
});

test('valuations never enter a total', () => {
  const x = fixture();
  const before = quarterlyTotals(x);
  ev(x, 'fund-example-robotics-a-20250213-1').valuation.amount = 999000000000;
  ev(x, 'fund-example-robotics-c-20250120-1').valuation = { amount: 5000000000, currency: 'EUR', basis: 'pre_money', text: null };
  assert.deepEqual(quarterlyTotals(x), before);
  const html = renderFundingTracker(x);
  assert.equal(html.match(/999,000,000,000/g).length, 1, 'the valuation appears once, in its row, never in a total');
  assert.match(html, /Context, not counted<\/span><span>post-money USD 999,000,000,000<\/span>/);
});

test('Apptronik-style pilot: incremental tranches count once each; cumulative restatements are kept, never counted', () => {
  const x = fixture();
  const a = x.events.filter((e) => e.issuer_id === 'example-robotics-a');
  assert.deepEqual(a.filter((e) => e.counts_in_primary_cash).map((e) => [e.amount, e.amount_basis, e.rollup_key]), [[350000000, 'incremental', 'example-a-series-a'], [53000000, 'incremental', 'example-a-series-a-extension']]);
  const cum = ev(x, 'fund-example-robotics-a-20250327-2');
  assert.equal(cum.amount_basis, 'cumulative');
  assert.equal(cum.rollup_key, 'example-a-series-a-extension', 'grouped with the tranche it restates');
  assert.match(exclusionReason(cum), /Cumulative amount: kept for reference, never counted/);
  const usd = quarterlyTotals(x).find((g) => g.currency === 'USD');
  assert.equal(usd.total, 350000000 + 53000000, 'never 350 + 53 + 403');
});

test('Agility-style pilot: advance financing (debt), a commitment and de-SPAC gross proceeds are listed, never counted', () => {
  const x = fixture();
  const b = x.events.filter((e) => e.issuer_id === 'example-robotics-b');
  assert.deepEqual(b.map((e) => [e.event_type, e.counts_in_primary_cash]), [['debt', false], ['commitment', false], ['de_spac', false], ['primary_equity', false]]);
  assert.ok(!quarterlyTotals(x).some((g) => g.events.some((id) => id.startsWith('fund-example-robotics-b-'))));
  const groups = Object.fromEntries(excludedGroups(x).map((g) => [g.type, g.events.map((e) => e.event_id)]));
  assert.deepEqual(groups.debt, ['fund-example-robotics-b-20260501-1']);
  assert.deepEqual(groups.commitment, ['fund-example-robotics-b-202606-1']);
  assert.deepEqual(groups.de_spac, ['fund-example-robotics-b-20260930-1']);
  assert.deepEqual(groups.primary_equity, ['fund-example-robotics-b-20261015-1', 'fund-example-robotics-c-20251201-1', 'fund-example-robotics-a-20250327-2']);
});

// ---------- rendering ----------
const section = (html) => { const at = html.indexOf('<section id="funding-history"'); return at < 0 ? '' : html.slice(at, html.indexOf('</section>', at) + 10); };
const rowsOf = (html) => [...html.matchAll(/<tr id="funding-(fund-[^"]+)"/g)].map((m) => m[1]);

test('empty state: explicit message in the chart, both tables and the excluded list; no bar, no filter options', () => {
  const html = renderFundingTracker(empty());
  assert.equal(html.split(EMPTY_MESSAGE).length - 1, 4);
  assert.match(html, /<p class="fund-empty" role="status">No verified events have been published yet\.<\/p>/);
  assert.match(html, /<tr class="fund-empty-row"><td colspan="9">No verified events have been published yet\.<\/td><\/tr>/);
  assert.ok(!html.includes('class="fund-bar"'));
  assert.deepEqual(rowsOf(html), []);
  assert.match(html, /<select name="issuer"><option value="">All makers<\/option><\/select>/);
  assert.match(html, /<script type="application\/json" id="inv-funding">\{"events":0,"totals":\[\]\}<\/script>/);
});

test('fixture rendering: every event once, newest first, exact amounts, qualifiers, partial dates and anchors', () => {
  const x = fixture();
  const html = renderFundingTracker(x);
  const ids = rowsOf(html);
  assert.deepEqual(ids, sortEvents(x.events).map((e) => e.event_id));
  assert.equal(ids[0], 'fund-example-robotics-b-20261015-1');
  assert.equal(ids.at(-1), 'fund-example-robotics-c-20250120-1');
  const dates = ids.map((id) => eventDate(ev(x, id)));
  assert.ok(dates.indexOf('2026-06') > dates.indexOf('2026-09-30') && dates.indexOf('2026-06') < dates.indexOf('2026-05-01'), 'a month-only date sorts within its month');
  assert.match(html, /<a class="fund-date" href="#funding-fund-example-robotics-b-202606-1">2026-06<\/a>/);
  assert.match(html, /<a class="fund-date" href="#funding-fund-example-robotics-c-2026q1-1">2026 Q1<\/a>/);
  assert.doesNotMatch(html, /2026-06-01|2026-01-01/, 'no invented day');
  assert.match(html, /<span class="fund-amt">USD 350,000,000<\/span>/);
  assert.match(html, /<span class="fund-amt">at least JPY 1,500,000,000<\/span>/);
  assert.match(html, /<span class="fund-amt">up to USD 75,000,000<\/span>/);
  assert.match(html, /<span class="na">Not disclosed<\/span>/);
  assert.match(html, /<span class="fund-mile">Synthetic listing date: 2026-03-23<\/span>/);
  assert.match(html, /<b>Lead:<\/b> Example Ventures One<\/span><span><b>Participants:<\/b> Example Capital Two/);
  assert.match(html, /<span class="pill fund-counted">Counted in primary cash<\/span>/);
  const bars = [...html.matchAll(/<a class="fund-bar" href="#funding-q-([^"]+)" data-q="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(bars, ['eur-2025q1', 'jpy-2025q3', 'usd-2025q1']);
  assert.match(html, /<tr id="funding-q-usd-2025q1"><th scope="row">2025 Q1<\/th><td>USD<\/td><td>USD 403,000,000<\/td><td><ul class="fund-ids"><li><a href="#funding-fund-example-robotics-a-20250213-1">fund-example-robotics-a-20250213-1<\/a><\/li><li><a href="#funding-fund-example-robotics-a-20250327-1">/);
  assert.match(html, /<td>at least JPY 1,500,000,000<\/td>/);
  for (const label of ['Commitments', 'Estimates', 'Secondary sales', 'Debt', 'Grants and public contributions', 'IPOs', 'De-SPAC transactions', 'Acquisitions', 'Primary equity not counted']) assert.ok(html.includes(`<h4>${label} <span class="dim">`), label);
  const json = JSON.parse(html.match(/<script type="application\/json" id="inv-funding">([^<]*)<\/script>/)[1]);
  assert.deepEqual(json.totals.map((t) => [t.key, t.events.length]), [['eur-2025q1', 1], ['jpy-2025q3', 1], ['usd-2025q1', 2]]);
});

test('the published page: section and navigation added, the legacy funding reference kept', () => {
  const page = read('investment/index.html');
  const x = readFunding();
  assert.equal(section(page), renderFundingTracker(x));
  assert.ok(page.includes(`<a href="#theses">Investment theses (`) && page.includes(`<a href="#funding-history">Funding history (${x.events.length})</a><a href="#funding">Funding of humanoid makers</a></nav>`));
  assert.match(page, /<section id="funding"><h2>Funding recorded for humanoid makers <span class="dim">\(\d+ robots\)<\/span><\/h2>/);
  assert.ok(page.indexOf('id="funding-history"') < page.indexOf('<section id="funding">'));
  assert.match(page, /<link rel="stylesheet" href="\/assets\/funding-tracker\.css\?v=[0-9a-f]+">/);
  assert.match(page, /<script src="\/assets\/funding-tracker\.js\?v=[0-9a-f]+" defer><\/script>/);
  assert.ok(page.includes(`<p class="fund-scope"><b>Scope:</b> ${SCOPE_NOTE}</p>`), 'scope note conspicuous');
});

test('the published dataset: valid, canonical and free of fixture text', () => {
  const raw = read(FUNDING_FILE);
  const x = JSON.parse(raw);
  assert.deepEqual(fundingProblems(x), []);
  assert.equal(serializeFunding(x), raw);
  assert.equal(x.scope_note, SCOPE_NOTE);
  const fx = fixture();
  const needles = [/example\.com/i, /Example Robotics/i, /example-robotics/i, /SYNTHETIC/i, /synthetic wording/i, ...Object.keys(fx.issuers).map((k) => new RegExp(k)), ...fx.events.map((e) => new RegExp(e.event_id))];
  for (const re of needles) assert.doesNotMatch(raw, re);
  const page = section(read('investment/index.html'));
  for (const re of needles.slice(0, 5)) assert.doesNotMatch(page, re);
});

// ---------- importer ----------
const tmpTarget = (content = serializeFunding(empty())) => { const d = mkdtempSync(join(tmpdir(), 'fund-')); const f = join(d, 'funding-events.json'); writeFileSync(f, content); return f; };
const none = () => true;

test('import CSV: fixed headers, dry run, apply, then a no-op re-run', () => {
  const target = tmpTarget();
  const csv = fileURLToPath(new URL(`${FIX}pilots-ab.csv`, root));
  const dry = importFunding({ input: csv, target, dryRun: true, pathExists: none });
  assert.equal(dry.written, false);
  assert.equal(readFileSync(target, 'utf8'), serializeFunding(empty()));
  assert.equal(dry.report.added.length, 7);
  const run = importFunding({ input: csv, target, pathExists: none });
  assert.equal(run.written, true);
  const x = JSON.parse(readFileSync(target, 'utf8'));
  const fx = fixture();
  assert.deepEqual(x.events, fx.events.filter((e) => /example-robotics-[ab]-/.test(e.event_id)));
  assert.deepEqual(x.issuers, { 'example-robotics-a': fx.issuers['example-robotics-a'], 'example-robotics-b': fx.issuers['example-robotics-b'] });
  assert.equal(x.reviewed_on, '2026-12-03');
  const again = importFunding({ input: csv, target, pathExists: none });
  assert.equal(again.written, false);
  assert.equal(again.unchangedFile, true);
  assert.equal(again.report.unchanged.length, 7);
});

test('import JSON: merge by event_id; a changed event needs --accept-change', () => {
  const target = tmpTarget();
  const d = mkdtempSync(join(tmpdir(), 'fund-in-'));
  const input = join(d, 'in.json');
  writeFileSync(input, JSON.stringify({ issuers: fixture().issuers, events: fixture().events }));
  importFunding({ input, target, pathExists: none });
  assert.equal(JSON.parse(readFileSync(target, 'utf8')).events.length, 15);
  const changed = fixture();
  ev(changed, 'fund-example-robotics-a-20250213-1').notes = 'Synthetic: a corrected note.';
  writeFileSync(input, JSON.stringify(changed.events));
  assert.throws(() => importFunding({ input, target, pathExists: none }), /refused: existing records would change \(fund-example-robotics-a-20250213-1\)/);
  const ok = importFunding({ input, target, acceptChange: true, pathExists: none });
  assert.deepEqual(ok.report.changed, ['fund-example-robotics-a-20250213-1']);
  assert.equal(ev(JSON.parse(readFileSync(target, 'utf8')), 'fund-example-robotics-a-20250213-1').notes, 'Synthetic: a corrected note.');
  // An invalid merge writes nothing.
  const bad = fixture();
  ev(bad, 'fund-example-robotics-a-20250327-2').counts_in_primary_cash = true;
  writeFileSync(input, JSON.stringify(bad.events));
  const before = readFileSync(target, 'utf8');
  assert.throws(() => importFunding({ input, target, acceptChange: true, pathExists: none }), /nothing written/);
  assert.equal(readFileSync(target, 'utf8'), before);
  assert.throws(() => mergeFunding(empty(), { issuers: {}, events: [fixture().events[0], fixture().events[0]] }), /repeats event_id/);
});

test('import CSV: header and cell refusals', () => {
  const csv = read(`${FIX}pilots-ab.csv`);
  assert.throws(() => csvToInput(csv.replace('amount_text,', 'amount_text,amount_usd,')), /headers/);
  assert.throws(() => csvToInput(csv.replace(',reviewed_on,', ',')), /missing reviewed_on/);
  assert.throws(() => csvToInput(csv.replace(',350000000,', ',"350,000,000",')), /not a plain number in units/);
  assert.throws(() => csvToInput(csv.replace(',350000000,', ',350m,')), /not a plain number in units/);
  assert.throws(() => csvToInput(csv.replace(',true,', ',yes,')), /counts_in_primary_cash must be true or false/);
  assert.equal(CSV_HEADERS.length, 44);
  assert.deepEqual(csvToInput(csv).events.map((e) => e.event_id).length, 7);
});

test('the published file can be checked in place and is unchanged by importing an empty input', () => {
  const target = tmpTarget(read(FUNDING_FILE));
  const d = mkdtempSync(join(tmpdir(), 'fund-in-'));
  writeFileSync(join(d, 'none.json'), '[]');
  copyFileSync(target, join(d, 'before.json'));
  const r = importFunding({ input: join(d, 'none.json'), target, pathExists: none });
  assert.equal(r.unchangedFile, true);
});

// ---------- the reviewed dataset (3 Dec 2026): 10 makers, 34 events, 32 primary documents ----------
const EXPECTED_TOTALS = {
  CAD: { '2022 Q1': 75500000 },
  EUR: { '2022 Q1': 40000000, '2023 Q3': 50000000, '2025 Q1': 120000000 },
  USD: { '2020 Q4': 20000000, '2021 Q3': 220000000, '2022 Q2': 164600000, '2023 Q1': 23500000, '2023 Q2': 70000000, '2023 Q4': 16000000, '2024 Q1': 675000000, '2025 Q1': 403000000, '2026 Q1': 520000000, '2026 Q3': 152000000, '2026 Q4': 500000000 },
};
const COUNTED = [
  'fund-1x-20230323-1', 'fund-agile-robots-20210909-1', 'fund-agile-robots-20261112-1', 'fund-agility-robotics-20201015-1', 'fund-agility-robotics-20220422-1',
  'fund-apptronik-20220623-1', 'fund-apptronik-20250213-1', 'fund-apptronik-20250318-1', 'fund-apptronik-20260211-1', 'fund-figure-20230524-1', 'fund-figure-20240229-1',
  'fund-neura-robotics-20230719-1', 'fund-neura-robotics-20231010-1', 'fund-neura-robotics-20250115-1', 'fund-sanctuary-ai-20220302-1', 'fund-the-humanoid-20260721-1', 'fund-wandercraft-20220121-1',
];

test('reviewed data: 10 issuers, 34 events, 32 distinct primary documents, reviewed 2026-12-03', () => {
  const x = readFunding();
  if (!x.events.length) return; // the empty contract is covered above
  assert.deepEqual(Object.keys(x.issuers), ['1x', 'agile-robots', 'agility-robotics', 'apptronik', 'figure', 'neura-robotics', 'sanctuary-ai', 'the-humanoid', 'unitree', 'wandercraft']);
  assert.deepEqual(Object.entries(x.issuers).filter(([, i]) => i.company_path).map(([k, i]) => [k, i.company_path]), [['agility-robotics', '/companies/agility-robotics/'], ['unitree', '/companies/unitree/']]);
  assert.ok(Object.values(x.issuers).every((i) => /^\/humanoids\/[a-z0-9-]+\/$/.test(i.catalogue_path)));
  assert.equal(x.events.length, 34);
  assert.equal(new Set(x.events.flatMap((e) => e.sources.map((s) => s.url))).size, 32);
  assert.equal(x.reviewed_on, '2026-12-03');
  assert.ok(x.events.every((e) => e.reviewed_on === '2026-12-03'));
  assert.doesNotMatch(JSON.stringify(x), /safar\.partners/i, 'the replaced Series B link appears nowhere');
  assert.equal(ev(x, 'fund-agility-robotics-20220422-1').sources[0].url, 'https://www.agilityrobotics.com/content/agility-robotics-raises-150m-series-b-led-by-dcvc-and-playground-global');
  assert.deepEqual(x.events.filter((e) => e.counts_in_primary_cash).map((e) => e.event_id).sort(), COUNTED);
  // Exactly those 17: no other event may be marked counted.
  for (const e of x.events.filter((y) => !y.counts_in_primary_cash)) {
    const y = clone(x);
    ev(y, e.event_id).counts_in_primary_cash = true;
    assert.ok(fundingProblems(y).some((p) => p.includes(e.event_id) && /counts_in_primary_cash is true but|already has a counted event/.test(p)), `${e.event_id} cannot be counted`);
  }
});

test('reviewed data: exact quarterly totals per currency, no CNY and no cross-currency sum', () => {
  const x = readFunding();
  if (!x.events.length) return;
  const t = quarterlyTotals(x);
  const got = {};
  for (const g of t) (got[g.currency] ??= {})[g.quarter] = g.total;
  assert.deepEqual(got, EXPECTED_TOTALS);
  assert.ok(t.every((g) => !g.at_least));
  const sum = (cur) => Object.values(EXPECTED_TOTALS[cur]).reduce((a, b) => a + b, 0);
  assert.equal(sum('USD'), 2764100000);
  assert.equal(sum('EUR'), 210000000);
  assert.equal(sum('CAD'), 75500000);
  assert.equal(t.filter((g) => g.currency === 'USD').flatMap((g) => g.events).length, 13);
  assert.deepEqual(t.find((g) => g.currency === 'USD' && g.quarter === '2025 Q1').events, ['fund-apptronik-20250213-1', 'fund-apptronik-20250318-1']);
  assert.deepEqual(t.find((g) => g.currency === 'USD' && g.quarter === '2022 Q2').events, ['fund-agility-robotics-20220422-1', 'fund-apptronik-20220623-1']);
  // Each total is exactly the sum of its contributing events.
  for (const g of t) assert.equal(g.events.reduce((a, id) => a + ev(x, id).amount, 0), g.total);
  // On the page: one bar and one totals row per currency-quarter, the drill-down lists exactly its events.
  const page = section(read('investment/index.html'));
  for (const g of t) {
    const v = `${g.currency} ${new Intl.NumberFormat('en-US').format(g.total)}`;
    assert.ok(page.includes(`data-q="${g.key}"><span class="fund-bar-q">${g.quarter}</span>`), `bar ${g.key}`);
    assert.ok(page.includes(`<span class="fund-bar-v">${v}</span>`), `bar value ${v}`);
    const row = page.match(new RegExp(`<tr id="funding-q-${g.key}">(.*?)</tr>`))[1];
    assert.ok(row.includes(`<td>${g.currency}</td><td>${v}</td>`), `row ${g.key}`);
    assert.deepEqual([...row.matchAll(/<li><a href="#funding-([^"]+)">/g)].map((m) => m[1]), g.events);
  }
  assert.doesNotMatch(page, /data-q="cny-/);
  assert.doesNotMatch(page, /2,764,100,000|2764100000|3,049,600,000/, 'no all-currency or whole-series sum is shown');
});

test('reviewed data: dates as the sources give them and the excluded lists', () => {
  const x = readFunding();
  if (!x.events.length) return;
  const u = ev(x, 'fund-unitree-20260818-1');
  assert.deepEqual([u.closed_on, u.date_basis, u.milestones], ['2026-08-18', 'Filing date; proceeds verified 14 August 2026', [{ label: 'Listing date', date: '2026-08-19', date_precision: 'day' }]]);
  assert.equal(u.amount, 6099322200);
  const eib = ev(x, 'fund-wandercraft-20231228-1');
  assert.deepEqual([eib.closed_on, eib.date_basis, eib.sources[0].published_on], ['2023-12-28', 'Signature date; public release 2024-03-13', '2024-03-13']);
  const safe = ev(x, 'fund-agility-robotics-202607-1');
  assert.deepEqual([safe.closed_on, safe.date_precision, safe.event_type, safe.counts_in_primary_cash], ['2026-07', 'month', 'other', false]);
  assert.equal(ev(x, 'fund-agility-robotics-20261104-1').amount, 465100000);
  assert.deepEqual(ev(x, 'fund-figure-20250916-1').valuation, { amount: 39000000000, currency: 'USD', basis: 'post_money', text: null });
  assert.deepEqual(ev(x, 'fund-the-humanoid-20260721-1').valuation, { amount: 1350000000, currency: 'USD', basis: 'post_money', text: null });
  assert.deepEqual(ev(x, 'fund-agility-robotics-20261104-1').related_paths, ['/news/nl-2026-11-11-que-tiene-que-hacer-apple-en-robotica/01/']);
  assert.deepEqual(ev(x, 'fund-agile-robots-20261112-1').related_paths, ['/news/nl-2026-11-18-si-aun-no-usas-agentes-de-ia-mejor/02/']);
  assert.equal(x.events.filter((e) => e.related_paths.length).length, 2);
  assert.deepEqual(['fund-1x-20240113-1', 'fund-1x-20240113-2', 'fund-apptronik-20250318-2', 'fund-apptronik-20260211-2'].map((id) => ev(x, id).counts_in_primary_cash), [false, false, false, false]);
  const page = section(read('investment/index.html'));
  const order = rowsOf(page);
  assert.equal(order.length, 34);
  assert.deepEqual(order, sortEvents(x.events).map((e) => e.event_id));
  assert.equal(order[0], 'fund-agile-robots-20261112-1');
  assert.ok(order.indexOf('fund-unitree-20260818-1') > order.indexOf('fund-figure-20260903-1') && order.indexOf('fund-unitree-20260818-1') < order.indexOf('fund-the-humanoid-20260721-1'));
  assert.ok(order.indexOf('fund-agility-robotics-202607-1') > order.indexOf('fund-the-humanoid-20260721-1') && order.indexOf('fund-agility-robotics-202607-1') < order.indexOf('fund-agility-robotics-20260624-1'), 'the SAFE sorts as July 2026');
  assert.match(page, /<a class="fund-date" href="#funding-fund-agility-robotics-202607-1">2026-07<\/a><span class="dim">Closed 2026-07 \(month precision\)<\/span><span class="dim fund-basis">Month received; day undisclosed<\/span>/);
  assert.doesNotMatch(page, /2026-07-01/);
  assert.match(page, /<a class="fund-date" href="#funding-fund-unitree-20260818-1">2026-08-18<\/a>.*?<span class="fund-mile">Listing date: 2026-08-19<\/span>/);
  const groups = Object.fromEntries(excludedGroups(x).map((g) => [g.type, g.events.map((e) => e.event_id).sort()]));
  assert.deepEqual(groups, {
    commitment: ['fund-figure-20250916-1', 'fund-neura-robotics-20260610-1'],
    estimate: ['fund-agility-robotics-20260330-1', 'fund-agility-robotics-20260624-1'],
    secondary: ['fund-1x-20240113-2'],
    debt: ['fund-wandercraft-20231228-1'],
    grant: ['fund-sanctuary-ai-20221130-1'],
    ipo: ['fund-unitree-20260818-1'],
    de_spac: ['fund-agility-robotics-20261104-1'],
    other: ['fund-1x-20240113-1', 'fund-agility-robotics-202607-1', 'fund-figure-20260903-1', 'fund-the-humanoid-20250919-1', 'fund-wandercraft-20250611-1'],
    primary_equity: ['fund-apptronik-20250318-2', 'fund-apptronik-20260211-2', 'fund-sanctuary-ai-20240703-1'],
  });
  assert.match(ev(x, 'fund-apptronik-20260211-1').notes, /\$12m more than the individually dated 2025 closes/, 'the unallocated gap is a note only');
});

test('reviewed data: the Sanctuary SIF row reads "Public contribution", never "Grant"', () => {
  const x = readFunding();
  if (!x.events.length) return;
  const page = section(read('investment/index.html'));
  const row = page.match(/<tr id="funding-fund-sanctuary-ai-20221130-1"[^>]*>(.*?)<\/tr>/)[1];
  assert.match(row, /<td><span>Public contribution<\/span><span class="dim">Strategic Innovation Fund contribution<\/span><\/td>/);
  assert.doesNotMatch(row.replace(/<[^>]+>/g, ' '), /\bGrants?\b/);
  assert.match(page, /<option value="grant">Public contribution<\/option>/);
  assert.match(page, /<h4>Grants and public contributions <span class="dim">\(1\)<\/span><\/h4>/);
  assert.doesNotMatch(page.replace(/<[^>]+>/g, ' '), /\bGrant\b/);
  assert.doesNotMatch(page, />Grants?</);
});

test('the public method states tranche accounting: each verified cash tranche counts once, cumulative updates excluded', () => {
  const page = section(read('investment/index.html'));
  const text = page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(text, /each verified cash tranche counts once, and cumulative updates that restate a round are excluded/);
  assert.doesNotMatch(text, /once per round/);
});

test('D-Robotics / Digua: two references to one USD 400M Series C cannot both count', () => {
  const x = fixture();
  const first = x.events[0];
  const rows = ['2026-09-17','2026-11-30'].map((day,i) => ({...first,
    event_id:'fund-digua-'+day.replaceAll('-','')+'-1',issuer_id:'digua',
    announced_on:day,closed_on:day,stage_label:'Series C',currency:'USD',amount:400000000,
    rollup_key:'digua-series-c',sources:[{...first.sources[0],publisher:['D-Robotics','Digua'][i]}]}));
  x.issuers.digua={...x.issuers[first.issuer_id],name:'D-Robotics (Digua)'};
  x.events=rows;
  assert.ok(fundingProblems(x).some(p => p.includes('rollup_key digua-series-c already has a counted event')));
});
