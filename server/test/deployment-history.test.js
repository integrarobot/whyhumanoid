// Deployment case history (1 Dec 2026, ops/deployments/history-contract.md). Synthetic rows only: no real pilot text,
// fx_ ids and example values. PRIVATE_FIXTURE markers stand for the former subscriber-only values: they never reach the
// public model or the static preview route; since 22 Dec 2026 the full route and MCP serve them to every reader.
// PRIVATE_FIXTURE_DRAFT (an unreviewed milestone) never reaches any reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { T0, createTestDb, fixtureWorkbook, sendWebhook, setup, signIn, subscriptionEvent } from './helpers.js';
import { runImport } from '../src/import/run.js';
import { runScopedImport, validScopedDatasets } from '../src/import/scoped.js';
import { inPlaceProblems } from '../src/deployments/import.js';
import { loadHistoryModel } from '../src/deployments/service.js';
import { DEPLOYMENT_HEADERS, canonicalPayload, recordHash } from '../src/deployments/records.js';
import { UPDATES_TAB, UPDATE_HEADERS, readUpdatesTab, updateProblems } from '../src/deployments/updates.js';
import { buildHistory, caseSummary, coverage, filterUpdates, latestOf } from '../src/deployments/history.js';
import { DEPLOYMENT_UPDATES_PUBLIC } from '../src/access/fields.js';

const MARK = 'PRIVATE_FIXTURE';
// Deployments records of four synthetic cases.
const REC = {
  fx_rec_a1: { dep: 'fx_dep_alpha', src: 'fx_src_a1', date: '2024-03', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_a2: { dep: 'fx_dep_alpha', src: 'fx_src_a2', date: '2024-03-15', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_a3: { dep: 'fx_dep_alpha', src: 'fx_src_a3', date: '2025-01-10', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_b1: { dep: 'fx_dep_beta', src: 'fx_src_b1', date: '2025', org: 'Example Org Beta', model: 'Lifter', country: 'Japan', sector: 'logistics' },
  fx_rec_b2: { dep: 'fx_dep_beta', src: 'fx_src_b2', date: '2025-06-01', org: 'Example Org Beta', model: 'Lifter', country: 'Japan', sector: 'logistics' },
  fx_rec_g1: { dep: 'fx_dep_gamma', src: 'fx_src_g1', date: '2025-02-02', org: 'Example Org Gamma', model: 'Walker' },
  fx_rec_d1: { dep: 'fx_dep_delta', src: 'fx_src_d1', date: '2023', org: 'Example Org Delta', model: 'Walker' },
  fx_rec_d2: { dep: 'fx_dep_delta', src: 'fx_src_d2', date: '2024', org: 'Example Org Delta', model: 'Walker' },
};
const depRow = (id, over = {}) => {
  const r = REC[id];
  const v = {
    record_id: id, organization_id: `fx_org_${r.dep.slice(7)}`, organization_name: r.org, organization_role: 'customer_operator', organization_country: 'Germany',
    deployment_id: r.dep, manufacturer: 'Example Robotics', robot_model: r.model, robot_version: 'Not disclosed', site_name: `${MARK}_SITE`, city: 'Example City',
    country: r.country ?? 'Germany', sector: r.sector ?? 'automotive_manufacturing', operational_status: 'pilot', task_category: 'material_handling',
    task_description: `${MARK}_TASK`, claim_text: `${MARK}_CLAIM_${id}`, verification_status: 'vendor_reported', source_id: r.src,
    source_title: `Synthetic source ${id}`, source_url: `https://news.example.com/${id}`, source_publisher: 'Example News', publication_date: r.date,
    ...over,
  };
  return DEPLOYMENT_HEADERS.map((h) => v[h] ?? '');
};
const upd = (o) => ({
  change_types: '["additional_evidence"]', previous_record_ids: '[]', event_date: '', event_date_basis: 'not_established_for_this_group',
  summary: `${MARK}_SUMMARY_${o.update_id}`, limitations: `${MARK}_LIMITATIONS_${o.update_id}`, origin: 'historical_backfill', review_state: 'reviewed',
  recorded_at: '2026-12-01T10:00:00Z', supersedes_update_id: '', correction_reason: '', prior_revisions: '', ...o,
});
const J = (x) => JSON.stringify(x);
const UPDATES = [
  upd({ update_id: 'du_a00000000001', deployment_id: 'fx_dep_alpha', record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a1', 'fx_src_a2']), source_publication_dates: J(['2024-03', '2024-03-15']) }),
  upd({ update_id: 'du_a00000000002', deployment_id: 'fx_dep_alpha', change_types: J(['reported_results']), record_ids: J(['fx_rec_a3']), previous_record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a3']), source_publication_dates: J(['2025-01-10']), event_date: '2025-01', event_date_basis: 'stated_in_source', origin: 'product_update' }),
  upd({ update_id: 'du_b00000000001', deployment_id: 'fx_dep_beta', change_types: J(['documented_stage_change']), record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b1']), source_publication_dates: J(['2025']) }),
  upd({ update_id: 'du_b00000000002', deployment_id: 'fx_dep_beta', change_types: J(['new_task_or_expansion']), record_ids: J(['fx_rec_b2']), previous_record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b2']), source_publication_dates: J(['2025-06-01']), origin: 'product_update' }),
  upd({ update_id: 'du_c00000000001', deployment_id: 'fx_dep_delta', record_ids: J(['fx_rec_d1']), source_ids: J(['fx_src_d1']), source_publication_dates: J(['2023']), review_state: 'draft', summary: `${MARK}_DRAFT` }),
];
const tab = (rows) => [[...UPDATE_HEADERS], ...rows.map((o) => UPDATE_HEADERS.map((h) => o[h] ?? ''))];
const workbook = ({ updates = UPDATES, deployments = Object.keys(REC).map((id) => depRow(id)) } = {}) => {
  const v = fixtureWorkbook();
  v.Deployments = [[...DEPLOYMENT_HEADERS], ...deployments];
  if (updates) v[UPDATES_TAB] = tab(updates);
  return v;
};
const depData = () => Object.keys(REC).map((id) => Object.fromEntries(DEPLOYMENT_HEADERS.map((h, i) => [h, depRow(id)[i] || null])));
const rowsOf = (updates = UPDATES) => readUpdatesTab({ [UPDATES_TAB]: tab(updates) }).rows;
const count = async (db, table) => (await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n;

test('record hash: the 47 values in header order, trimmed, null for empty; the same from a row array or an object', async () => {
  assert.equal(DEPLOYMENT_HEADERS.length, 47);
  const row = depRow('fx_rec_a1');
  const obj = Object.fromEntries(DEPLOYMENT_HEADERS.map((h, i) => [h, row[i] ? ` ${row[i]} ` : '']));
  assert.equal(canonicalPayload(row), canonicalPayload(obj));
  assert.equal(JSON.parse(canonicalPayload(row)).length, 47);
  assert.equal(JSON.parse(canonicalPayload(row))[11], null, 'empty region is null');
  assert.match(await recordHash(row), /^[0-9a-f]{64}$/);
  assert.equal(await recordHash(row), await recordHash(obj));
  assert.notEqual(await recordHash(row), await recordHash(depRow('fx_rec_a1', { claim_text: 'changed' })));
});

test('validator: the reviewed pilot shape passes; every contract rule is a located problem, never a crash', () => {
  const deployments = depData();
  assert.deepEqual(updateProblems(rowsOf(), { deployments }), []);
  const bad = (patch, re, rows = null) => {
    const list = rows ?? UPDATES.map((u) => (u.update_id === 'du_a00000000002' ? { ...u, ...patch } : u));
    const problems = updateProblems(rowsOf(list), { deployments }).join('\n');
    assert.match(problems, re, JSON.stringify(patch));
  };
  bad({ update_id: 'du_A00000000002' }, /12 lowercase hex/);
  bad({ update_id: 'du_a00000000001' }, /used twice/);
  bad({ change_types: '["reported_results", "rumour"]' }, /"rumour" is not in the vocabulary/);
  bad({ change_types: 'reported_results' }, /change_types is not valid JSON/);
  bad({ change_types: '{"a":1}' }, /not a JSON list/);
  bad({ change_types: '[]' }, /at least one change type/);
  bad({ record_ids: '["fx_rec_zz"]' }, /fx_rec_zz is not a record/);
  bad({ record_ids: '["fx_rec_b1"]' }, /belongs to fx_dep_beta/);
  bad({ previous_record_ids: '["fx_rec_g1"]' }, /a milestone follows records of its own case only/);
  // Same-record correction is never a self-reference.
  bad({ previous_record_ids: '["fx_rec_a3"]' }, /never follows itself/);
  bad({ source_ids: '["fx_src_a1"]' }, /source_ids .* differ/);
  bad({ source_publication_dates: '["2025-01"]' }, /differ from the publication_date values .*same precision/);
  bad({ source_publication_dates: '["2025-02-30"]' }, /not a real/);
  bad({ event_date: '' }, /stated_in_source needs an event_date/);
  bad({ event_date_basis: 'not_established_for_this_group' }, /event_date must be empty/);
  bad({ event_date: '2025-13' }, /event_date "2025-13"/);
  bad({ summary: '' }, /summary is required/);
  bad({ limitations: 'See <b>bold</b>' }, /markup/);
  bad({ summary: 'See [the source](https://example.com)' }, /markup/);
  bad({ origin: 'news' }, /origin "news"/);
  bad({ review_state: 'published' }, /review_state/);
  bad({ recorded_at: '2026-12-01 10:00' }, /recorded_at/);
  bad({ recorded_at: '2026-02-30T10:00:00Z' }, /recorded_at/);
  bad({ change_types: '["catalogue_correction"]' }, /correction_reason is required/);
  bad({ change_types: '["catalogue_correction"]', correction_reason: 'Fixed a date' }, /prior_revisions is required/);
  bad({ prior_revisions: '[{"record_id":"fx_rec_a3"}]', change_types: '["catalogue_correction"]', correction_reason: 'x' }, /exactly record_id and sha256/);
  bad({ supersedes_update_id: 'du_a00000000001', correction_reason: 'x' }, /must be withdrawn/);
  bad({ supersedes_update_id: 'du_ffffffffffff', correction_reason: 'x' }, /not a row of the tab/);
  bad({ deployment_id: 'fx_dep_nowhere' }, /not a deployment_id/);
  // Coverage: each record of a reviewed case in exactly one reviewed milestone.
  bad({ record_ids: '["fx_rec_a2","fx_rec_a3"]', source_ids: '["fx_src_a2","fx_src_a3"]', source_publication_dates: '["2024-03-15","2025-01-10"]', previous_record_ids: '["fx_rec_a1"]' }, /fx_rec_a2 of case fx_dep_alpha is in 2 reviewed milestones/);
  bad({ review_state: 'draft' }, /fx_rec_a3 of reviewed case fx_dep_alpha is in no reviewed milestone/);
  // A cycle of follows.
  bad(null, /form a cycle/, UPDATES.map((u) => (u.update_id === 'du_a00000000001' ? { ...u, previous_record_ids: '["fx_rec_a3"]' } : u)));
  // Malformed shapes are problems, not exceptions.
  assert.ok(updateProblems([null, { update_id: 5, prior_revisions: '[1]', change_types: '[2]' }], { deployments }).length > 3);
  assert.match(readUpdatesTab({ [UPDATES_TAB]: [['update_id']] }).problems.join(), /header drift/);
  assert.deepEqual(readUpdatesTab({}), { present: false, rows: null, problems: [] });
});

test('model: order by source interval, overlaps not established, latest qualified, coverage labels; public model holds no paid value', () => {
  const deployments = depData();
  const pubs = [{ update_id: 'du_a00000000002', first_published_at: '2026-12-02T09:00:00.000Z' }, { update_id: 'du_a00000000001', first_published_at: '2026-12-02T09:00:00.000Z' }];
  for (const scope of ['public', 'full']) {
    const m = buildHistory({ updates: rowsOf(), deployments, publications: pubs, scope });
    assert.deepEqual(m.entries.map((e) => e.update_id).sort(), ['du_a00000000001', 'du_a00000000002', 'du_b00000000001', 'du_b00000000002'], 'drafts never enter');
    assert.equal(m.entries.find((e) => e.update_id === 'du_a00000000001').first_published_at, null, 'backfill never has a publication time');
    assert.deepEqual(m.cases.get('fx_dep_alpha').dated.map((e) => [e.update_id, e.order]), [['du_a00000000001', 'clear'], ['du_a00000000002', 'clear']]);
    assert.deepEqual(m.cases.get('fx_dep_beta').dated.map((e) => e.order), ['not_established', 'not_established'], '2025 and 2025-06-01 overlap');
    assert.equal(latestOf(m, 'fx_dep_alpha').established, true);
    const beta = latestOf(m, 'fx_dep_beta');
    assert.equal(beta.established, false, 'an overlapping latest is never forced');
    assert.deepEqual(beta.candidates.map((e) => e.update_id), ['du_b00000000001', 'du_b00000000002']);
    assert.equal(coverage(m, 'fx_dep_alpha').label, 'History reviewed (2 milestones)');
    assert.equal(coverage(m, 'fx_dep_gamma').label, 'Single evidence record');
    assert.equal(coverage(m, 'fx_dep_delta').label, 'History not yet reviewed');
    if (scope === 'public') {
      // Every accessor of the public model, serialised: no subscriber value at all.
      const everything = JSON.stringify([m.entries, [...m.cases], [...m.views].map(([, v]) => [v.row, v.entry, v.records]), [...m.records], latestOf(m, 'fx_dep_alpha'), latestOf(m, 'fx_dep_beta'), caseSummary(m, 'fx_dep_beta'), filterUpdates(m, { limit: 100 })]);
      assert.ok(!everything.includes(MARK), 'no PRIVATE_FIXTURE value in any public accessor');
      for (const e of m.entries) for (const k of Object.keys(e)) assert.ok([...DEPLOYMENT_UPDATES_PUBLIC, 'source_periods', 'source_interval', 'order'].includes(k), k);
    } else {
      assert.match(m.entries[0].summary, new RegExp(MARK));
    }
  }
  // Withheld milestones (records changed after review) are left out and the case says so.
  const held = buildHistory({ updates: rowsOf(), deployments, scope: 'public', withheld: ['du_b00000000002'] });
  assert.equal(coverage(held, 'fx_dep_beta').key, 'under_review');
  assert.ok(!held.entries.some((e) => e.update_id === 'du_b00000000002'));
});

test('filters: product basis never returns backfill; source dates match each source period, not the envelope; uncertain boundaries', () => {
  const deployments = depData();
  const m = buildHistory({ updates: rowsOf(), deployments, publications: [{ update_id: 'du_a00000000002', first_published_at: '2026-12-02T09:00:00.000Z' }], scope: 'public' });
  const ids = (p) => { const r = filterUpdates(m, p); assert.equal(r.ok, true, JSON.stringify(r)); return r.rows.map((x) => `${x.update_id}${x.match ? `:${x.match}` : ''}`); };
  assert.deepEqual(ids({ basis: 'product' }), ['du_a00000000002'], 'only a published product update; du_b00000000002 has no receipt yet');
  assert.deepEqual(ids({ basis: 'product', from: '2026-12', to: '2026-12' }), ['du_a00000000002']);
  assert.deepEqual(ids({ basis: 'product', from: '2027' }), []);
  assert.deepEqual(ids({ basis: 'source', from: '2025-01', to: '2025-12' }), ['du_b00000000002', 'du_a00000000002', 'du_b00000000001'], 'newest source first');
  assert.deepEqual(ids({ basis: 'source', from: '2025-03', to: '2025-12' }), ['du_b00000000002', 'du_b00000000001:uncertain']);
  assert.deepEqual(ids({ basis: 'source', from: '2025-03', to: '2025-12', include_uncertain: 'false' }), ['du_b00000000002']);
  assert.deepEqual(ids({ change_type: ['reported_results', 'documented_stage_change'] }), ['du_a00000000002', 'du_b00000000001']);
  assert.deepEqual(ids({ company: 'org beta' }), ['du_b00000000002', 'du_b00000000001']);
  assert.deepEqual(ids({ robot: 'strider', country: 'germany', sector: 'automotive manufacturing' }), ['du_a00000000002', 'du_a00000000001']);
  assert.deepEqual(ids({ q: MARK }), [], 'q never matches a hidden value in the public model');
  assert.deepEqual(ids({ deployment_id: 'fx_dep_beta', limit: 1, offset: 1 }), ['du_b00000000001']);
  // Multi-source milestone: a 2020 source and a 2026 source say nothing of 2023 (Codex regression).
  const multi = buildHistory({ updates: [{ update_id: 'du_e00000000001', deployment_id: 'fx_dep_x', change_types: '["additional_evidence"]', record_ids: '["fx_x"]', source_publication_dates: '["2020-01-01","2026-01-01"]', origin: 'historical_backfill' }], scope: 'public' });
  assert.deepEqual(filterUpdates(multi, { basis: 'source', from: '2023', to: '2023' }).rows, []);
  assert.equal(filterUpdates(multi, { basis: 'source', from: '2026', to: '2026' }).rows[0].match, undefined, 'one source wholly inside: certain');
  const month = buildHistory({ updates: [{ update_id: 'du_e00000000002', deployment_id: 'fx_dep_x', change_types: '["additional_evidence"]', record_ids: '["fx_x"]', source_publication_dates: '["2023-11"]', origin: 'historical_backfill' }], scope: 'public' });
  assert.equal(filterUpdates(month, { basis: 'source', from: '2023-11-15' }).rows[0].match, 'uncertain', 'a month only partly after the boundary');
  assert.equal(filterUpdates(month, { basis: 'source', from: '2023-11-15', include_uncertain: false }).rows.length, 0);
  for (const p of [{ basis: 'event' }, { basis: 'source', from: '2025-13' }, { change_type: 'rumour' }, { from: '2025' }, { include_uncertain: 'maybe' }, { limit: 0 }, { limit: 101 }, { offset: -1 }, { basis: 'source', from: '2026', to: '2025' }]) {
    assert.equal(filterUpdates(m, p).error, 'invalid_filter', JSON.stringify(p));
  }
});

test('full import: optional tab absent changes nothing; present, it is validated, stored, receipts written once, revisions kept', async () => {
  const db = createTestDb();
  const without = await runImport(db, workbook({ updates: null }), T0);
  assert.equal(without.ok, true, without.error);
  assert.ok(!('deployment-updates' in without.counts));
  assert.equal(without.history.publications_added, 0);
  assert.equal(await count(db, 'deployment_update_publications'), 0);
  assert.equal(await count(db, 'deployment_record_revisions'), Object.keys(REC).length, 'baseline revisions stored');
  assert.ok(!without.warnings.some((w) => /deployment-updates/.test(w)));
  const first = await runImport(db, workbook(), T0 + 60);
  assert.equal(first.ok, true, first.error);
  assert.equal(first.counts['deployment-updates'], 4);
  assert.equal(first.counts['deployment-updates_internal'], 1, 'the draft stays internal');
  assert.deepEqual(first.publications.map((p) => p.update_id).sort(), ['du_a00000000002', 'du_b00000000002'], 'product updates only, never backfill');
  const pubs = (await db.prepare('SELECT * FROM deployment_update_publications ORDER BY update_id').all()).results;
  assert.equal(pubs[0].first_published_at, new Date((T0 + 60) * 1000).toISOString());
  assert.equal(await count(db, 'deployment_record_revisions'), Object.keys(REC).length, 'no new revision for unchanged records');
  // Neutral re-import (whitespace, row order): idempotent, the first publication time kept, nothing duplicated.
  const neutral = UPDATES.map((u) => ({ ...u, summary: `  ${u.summary}  ` })).reverse();
  const again = await runImport(db, workbook({ updates: neutral }), T0 + 120);
  assert.equal(again.ok, true, again.error);
  assert.equal(again.history.publications_added, 0);
  assert.equal(again.history.publications_kept, 2);
  assert.deepEqual((await db.prepare('SELECT * FROM deployment_update_publications ORDER BY update_id').all()).results, pubs);
  // Without the tab again: what D1 holds is kept.
  assert.equal((await runImport(db, workbook({ updates: null }), T0 + 180)).ok, true);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM premium_rows WHERE dataset = 'deployment-updates' AND visibility = 'customer'").first()).n, 4);
  // An invalid tab stops the whole import and writes nothing.
  const broken = await runImport(db, workbook({ updates: UPDATES.map((u) => ({ ...u, origin: 'news' })) }), T0 + 240);
  assert.equal(broken.ok, false);
  assert.match(broken.error, /Deployment Updates: .*origin "news"/);
  // No search document for milestones.
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM search_docs WHERE dataset = 'deployment-updates'").first()).n, 0);
});

test('scoped deployment-updates: alone only; dry run writes nothing; stale revision aborts; corrections cite stored revisions; idempotent', async () => {
  assert.equal(validScopedDatasets(['deployment-updates']), true);
  assert.equal(validScopedDatasets(['deployment-updates', 'deployments']), false);
  assert.equal(validScopedDatasets(['deployment-updates'], null, ['bm-x']), false);
  const db = createTestDb();
  assert.equal((await runImport(db, workbook({ updates: null }), T0)).ok, true);
  const dry = await runScopedImport(db, workbook(), T0 + 60, { datasets: ['deployment-updates'], dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.equal(dry.dryRun, true);
  assert.deepEqual(dry.changes['deployment-updates'], { added: 5, changed: 0, removed: 0, unchanged: 0 });
  assert.equal(dry.history.publications_added, 2);
  assert.ok(dry.estimated_rows_written > 0);
  assert.equal(await count(db, 'deployment_update_publications'), 0, 'a dry run writes nothing');
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM premium_rows WHERE dataset = 'deployment-updates'").first()).n, 0);
  // The workbook's record differs from the copy D1 serves: abort, nothing written.
  const drifted = workbook({ deployments: Object.keys(REC).map((id) => depRow(id, id === 'fx_rec_a3' ? { claim_text: 'Edited claim' } : {})) });
  const stale = await runScopedImport(db, drifted, T0 + 90, { datasets: ['deployment-updates'] });
  assert.equal(stale.ok, false);
  assert.match(stale.error, /fx_rec_a3 differs between the workbook and the copy D1 serves/);
  assert.equal(await count(db, 'deployment_update_publications'), 0);
  // Missing Deployments tab in the read: refused.
  const noDep = workbook(); delete noDep.Deployments;
  assert.match((await runScopedImport(db, noDep, T0 + 95, { datasets: ['deployment-updates'] })).error, /Deployments: tab missing/);
  const real = await runScopedImport(db, workbook(), T0 + 120, { datasets: ['deployment-updates'] });
  assert.equal(real.ok, true, real.error);
  assert.deepEqual(real.publications.map((p) => [p.update_id, p.first_published_at]), [['du_a00000000002', new Date((T0 + 120) * 1000).toISOString()], ['du_b00000000002', new Date((T0 + 120) * 1000).toISOString()]]);
  const pubs = (await db.prepare('SELECT * FROM deployment_update_publications ORDER BY update_id').all()).results;
  const retry = await runScopedImport(db, workbook(), T0 + 180, { datasets: ['deployment-updates'] });
  assert.equal(retry.ok, true, retry.error);
  assert.equal(retry.history.publications_added, 0);
  assert.deepEqual((await db.prepare('SELECT * FROM deployment_update_publications ORDER BY update_id').all()).results, pubs, 'a retry keeps the first value');
  assert.deepEqual(retry.changes['deployment-updates'], { added: 0, changed: 0, removed: 0, unchanged: 5 });
});

test('same-record correction: prior_revisions cite the stored before-revision; unknown or current hashes fail; drift and in-place edits fail closed', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, workbook(), T0)).ok, true);
  const before = await recordHash(depRow('fx_rec_a3'));
  // The record is corrected in Deployments (same record_id, source and date; a different claim).
  const corrected = Object.keys(REC).map((id) => depRow(id, id === 'fx_rec_a3' ? { claim_text: 'Corrected synthetic claim' } : {}));
  const depImport = await runScopedImport(db, workbook({ updates: null, deployments: corrected }), T0 + 60, { datasets: ['deployments', 'entities', 'evidence-links'] });
  assert.equal(depImport.ok, true, depImport.error);
  // The milestone reviewed against the old payload is withheld, never shown with the new payload.
  assert.deepEqual(depImport.history.stale_marked, ['du_a00000000002']);
  assert.equal(await count(db, 'deployment_update_stale'), 1);
  assert.equal(await count(db, 'deployment_record_revisions'), Object.keys(REC).length + 1, 'the before payload is kept');
  // Same id, same text, re-imported against the changed record: fails closed.
  const drift = await runScopedImport(db, workbook({ deployments: corrected }), T0 + 90, { datasets: ['deployment-updates'] });
  assert.equal(drift.ok, false);
  assert.match(drift.error, /du_a00000000002: record fx_rec_a3 changed after this milestone was reviewed/);
  // In-place text change of a reviewed milestone under the same id: fails closed.
  const edited = UPDATES.map((u) => (u.update_id === 'du_a00000000001' ? { ...u, summary: `${MARK}_EDITED` } : u));
  const inPlace = await runScopedImport(db, workbook({ updates: edited, deployments: corrected }), T0 + 95, { datasets: ['deployment-updates'] });
  assert.match(inPlace.error, /du_a00000000001: a reviewed milestone changed in place \(summary\)/);
  // The correction: the old row withdrawn, a new row superseding it with the same record and its prior revision.
  const correction = (sha, extra = {}) => [
    ...UPDATES.map((u) => (u.update_id === 'du_a00000000002' ? { ...u, review_state: 'withdrawn' } : u)),
    upd({ update_id: 'du_a00000000003', deployment_id: 'fx_dep_alpha', change_types: J(['catalogue_correction']), record_ids: J(['fx_rec_a3']), previous_record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a3']), source_publication_dates: J(['2025-01-10']), supersedes_update_id: 'du_a00000000002', correction_reason: 'The claim was corrected in the catalogue.', prior_revisions: J([{ record_id: 'fx_rec_a3', sha256: sha }]), ...extra }),
  ];
  const unknown = await runScopedImport(db, workbook({ updates: correction('0'.repeat(64)), deployments: corrected }), T0 + 100, { datasets: ['deployment-updates'] });
  assert.match(unknown.error, /is not a stored revision/);
  const current = await runScopedImport(db, workbook({ updates: correction(await recordHash(corrected[2])), deployments: corrected }), T0 + 110, { datasets: ['deployment-updates'] });
  assert.match(current.error, /is the record's current revision/);
  const self = await runScopedImport(db, workbook({ updates: correction(before, { previous_record_ids: J(['fx_rec_a1', 'fx_rec_a2', 'fx_rec_a3']) }), deployments: corrected }), T0 + 115, { datasets: ['deployment-updates'] });
  assert.match(self.error, /never follows itself/);
  const ok = await runScopedImport(db, workbook({ updates: correction(before), deployments: corrected }), T0 + 120, { datasets: ['deployment-updates'] });
  assert.equal(ok.ok, true, ok.error);
  const served = (await db.prepare("SELECT row_id FROM premium_rows WHERE dataset = 'deployment-updates' AND visibility = 'customer' ORDER BY row_id").all()).results.map((r) => r.row_id);
  assert.deepEqual(served, ['du_a00000000001', 'du_a00000000003', 'du_b00000000001', 'du_b00000000002']);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM deployment_record_revisions WHERE record_id = 'fx_rec_a3' AND sha256 = ?").bind(before).first()).n, 1, 'the before payload is never deleted');
});

async function connect(ctx, token) {
  const fetchImpl = async (url, init = {}) => {
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    return ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  };
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  return client;
}
const parse = (result) => JSON.parse(result.content[0].text);

test('HTTP and MCP: the same model, the same ids in the same order; anonymous never sees a private value; existing get_rows unchanged', async () => {
  const ctx = await setup({ workbook: workbook() });
  const { session, accountId } = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ accountId }));
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: session, body: { label: 'h' } })).json()).api_key;
  const anon = await connect(ctx, null);
  const sub = await connect(ctx, key);
  const combos = [
    {},
    { basis: 'source', from: '2024', to: '2025-03', change_type: ['additional_evidence', 'reported_results'] },
    { basis: 'source', from: '2025-03', to: '2025-12', include_uncertain: false },
    { basis: 'source', from: '2025-03', to: '2025-12', company: 'beta', country: 'Japan', sector: 'logistics', robot: 'lifter' },
    { basis: 'product' },
    { deployment_id: 'fx_dep_beta', limit: 1, offset: 0 },
    { q: 'strider' },
  ];
  const qs = (p) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries(p)) for (const x of [].concat(v)) u.append(k === 'q' ? 'q' : k, String(x)); return u.toString(); };
  const mcpArgs = (p) => { const { q, ...rest } = p; return { table: 'deployment-updates', ...rest, ...(q ? { query: q } : {}) }; };
  // Since 22 Dec 2026 the full history is open: the anonymous full route and MCP answer exactly what a subscriber reads.
  // The static preview route keeps its public shape for compatibility. Draft milestones are never served anywhere.
  const DRAFT = `${MARK}_DRAFT`;
  for (const p of combos) {
    const httpPreview = await (await ctx.call('GET', `/v1/datasets/deployment-updates/preview?${qs(p)}`)).json();
    const httpAnon = await (await ctx.call('GET', `/v1/datasets/deployment-updates?${qs(p)}`)).json();
    const mcpAnon = parse(await anon.callTool({ name: 'get_rows', arguments: mcpArgs(p) }));
    const httpSub = await (await ctx.call('GET', `/v1/datasets/deployment-updates?${qs(p)}`, { token: key })).json();
    const mcpSub = parse(await sub.callTool({ name: 'get_rows', arguments: mcpArgs(p) }));
    const ids = (b) => b.rows.map((r) => `${r.update_id}${r.match ? `:${r.match}` : ''}`);
    assert.deepEqual(ids(httpPreview), ids(mcpAnon), `public ${JSON.stringify(p)}`);
    assert.deepEqual(ids(httpSub), ids(mcpSub), `subscriber ${JSON.stringify(p)}`);
    assert.deepEqual(ids(httpPreview), ids(httpSub), `same matches in both scopes ${JSON.stringify(p)}`);
    assert.deepEqual(httpAnon.rows, httpSub.rows, `anonymous full route equals the subscriber answer ${JSON.stringify(p)}`);
    assert.deepEqual(mcpAnon.rows, mcpSub.rows, `anonymous MCP equals the subscriber answer ${JSON.stringify(p)}`);
    assert.ok(!JSON.stringify(httpPreview).includes(MARK), `the static preview stays at public values ${JSON.stringify(p)}`);
    for (const r of httpPreview.rows) for (const k of Object.keys(r)) assert.ok(['id', 'match', ...DEPLOYMENT_UPDATES_PUBLIC].includes(k), k);
    for (const body of [httpPreview, httpAnon, mcpAnon, httpSub, mcpSub]) assert.ok(!JSON.stringify(body).includes(DRAFT), `no draft milestone ${JSON.stringify(p)}`);
    assert.equal(httpPreview.total, mcpAnon.total);
  }
  const sample = await (await ctx.call('GET', '/v1/datasets/deployment-updates?deployment_id=fx_dep_alpha')).json();
  assert.match(sample.rows[0].summary, new RegExp(MARK), 'every reader reads summaries');
  // Case history for every reader through the full route and MCP; the qualified latest in every transport.
  const beta = await (await ctx.call('GET', '/v1/datasets/deployment-updates?deployment_id=fx_dep_beta')).json();
  assert.deepEqual(beta.history.milestones.map((m) => [m.update_id, m.order]), [['du_b00000000001', 'not_established'], ['du_b00000000002', 'not_established']]);
  assert.deepEqual(beta.history.latest, { established: false, update_ids: ['du_b00000000001', 'du_b00000000002'] });
  const subBeta = await (await ctx.call('GET', '/v1/datasets/deployment-updates?deployment_id=fx_dep_beta', { token: key })).json();
  assert.deepEqual(beta.history, subBeta.history);
  const anonBeta = await (await ctx.call('GET', '/v1/datasets/deployment-updates/preview?deployment_id=fx_dep_beta')).json();
  assert.equal(anonBeta.history, undefined, 'the static preview keeps its shape: no case history');
  assert.equal(anonBeta.case.latest.established, false);
  assert.deepEqual(anonBeta.case.latest.candidates.map((c) => c.update_id), ['du_b00000000001', 'du_b00000000002']);
  const mcpBeta = parse(await anon.callTool({ name: 'get_rows', arguments: { table: 'deployment-updates', deployment_id: 'fx_dep_beta' } }));
  assert.equal(mcpBeta.fields, 'all');
  assert.deepEqual(mcpBeta.history, beta.history);
  // Invalid filters.
  for (const q of ['basis=event', 'basis=source&from=2025-13', 'change_type=rumour', 'from=2025', 'limit=500']) {
    const r = await ctx.call('GET', `/v1/datasets/deployment-updates/preview?${q}`);
    assert.equal(r.status, 400, q);
    assert.equal((await r.json()).error, 'invalid_filter');
    assert.equal((await ctx.call('GET', `/v1/datasets/deployment-updates?${q}`, { token: key })).status, 400, q);
  }
  assert.equal(parse(await anon.callTool({ name: 'get_rows', arguments: { table: 'deployment-updates', basis: 'event' } })).error, 'invalid_filter');
  assert.equal(parse(await anon.callTool({ name: 'get_rows', arguments: { table: 'deployment-updates', change_type: 'rumour' } })).error, 'invalid_filter');
  // The full route is open since 22 Dec 2026: no credential, a public cacheable answer.
  const fullAnon = await ctx.call('GET', '/v1/datasets/deployment-updates');
  assert.equal(fullAnon.status, 200);
  assert.match(fullAnon.headers.get('cache-control'), /^public/);
  // Existing get_rows calls: the history parameters are ignored for other tables; Deployments rows are complete.
  const plain = parse(await anon.callTool({ name: 'get_rows', arguments: { table: 'deployments', limit: 5 } }));
  const withParams = parse(await anon.callTool({ name: 'get_rows', arguments: { table: 'deployments', limit: 5, basis: 'event', change_type: 'rumour' } }));
  assert.deepEqual(withParams, plain);
  assert.equal(plain.fields, 'all');
  assert.ok(JSON.stringify(plain).includes(`${MARK}_CLAIM_`), 'claim texts are public since 22 Dec 2026');
  // Search never indexes milestones.
  const found = await (await ctx.call('GET', `/v1/search?q=${MARK}`)).json();
  assert.ok(!JSON.stringify(found).includes(`${MARK}_SUMMARY`));
});

test('a reviewed milestone is immutable: origin, event date, previous records, deletion and draft fail; supersede and withdraw pass; neutral re-import passes', async () => {
  const held = rowsOf().filter((r) => r.review_state === 'reviewed');
  const change = (id, patch) => rowsOf(UPDATES.map((u) => (u.update_id === id ? { ...u, ...patch } : u)));
  assert.deepEqual(inPlaceProblems(rowsOf(), held), []);
  assert.match(inPlaceProblems(change('du_a00000000001', { origin: 'product_update' }), held).join(), /changed in place \(origin\)/);
  assert.match(inPlaceProblems(change('du_a00000000002', { event_date: '2025-02' }), held).join(), /changed in place \(event_date\)/);
  assert.match(inPlaceProblems(change('du_a00000000002', { event_date: '', event_date_basis: 'not_established_for_this_group' }), held).join(), /event_date, event_date_basis/);
  assert.match(inPlaceProblems(change('du_a00000000002', { previous_record_ids: J(['fx_rec_a1']) }), held).join(), /changed in place \(previous_record_ids\)/);
  assert.match(inPlaceProblems(rowsOf(UPDATES.filter((u) => u.update_id !== 'du_b00000000001')), held).join(), /du_b00000000001: a reviewed milestone was removed/);
  assert.match(inPlaceProblems([], held).join(), /removed from the tab/);
  assert.match(inPlaceProblems(change('du_b00000000001', { review_state: 'draft' }), held).join(), /cannot move back to draft/);
  assert.match(inPlaceProblems(change('du_b00000000001', { review_state: 'withdrawn' }), held).join(), /withdrawn only when a reviewed row supersedes it/);
  const superseded = rowsOf([...UPDATES.map((u) => (u.update_id === 'du_b00000000001' ? { ...u, review_state: 'withdrawn' } : u)), upd({ update_id: 'du_b00000000003', deployment_id: 'fx_dep_beta', change_types: J(['documented_stage_change']), record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b1']), source_publication_dates: J(['2025']), supersedes_update_id: 'du_b00000000001', correction_reason: 'Re-reviewed the stage.' })]);
  assert.deepEqual(inPlaceProblems(superseded, held), []);
  assert.deepEqual(updateProblems(superseded, { deployments: depData() }), []);
  // Neutral: whitespace, list order and row order.
  const neutral = rowsOf(UPDATES.map((u) => ({ ...u, summary: ` ${u.summary} `, record_ids: J([...JSON.parse(u.record_ids)].reverse()), source_ids: J([...JSON.parse(u.source_ids)].reverse()) })).reverse());
  assert.deepEqual(inPlaceProblems(neutral, held), []);
  // Through both imports: an origin mutation fails closed; the neutral re-import is accepted.
  const db = createTestDb();
  assert.equal((await runImport(db, workbook(), T0)).ok, true);
  const mutated = UPDATES.map((u) => (u.update_id === 'du_a00000000001' ? { ...u, origin: 'product_update' } : u));
  assert.match((await runImport(db, workbook({ updates: mutated }), T0 + 60)).error, /changed in place \(origin\)/);
  assert.match((await runScopedImport(db, workbook({ updates: mutated }), T0 + 60, { datasets: ['deployment-updates'] })).error, /changed in place \(origin\)/);
  assert.match((await runScopedImport(db, workbook({ updates: UPDATES.filter((u) => u.update_id !== 'du_a00000000001') }), T0 + 60, { datasets: ['deployment-updates'] })).error, /removed from the tab/);
  assert.equal(await count(db, 'deployment_update_publications'), 2, 'nothing manufactured');
  const neutralRows = UPDATES.map((u) => ({ ...u, limitations: `${u.limitations}  ` })).reverse();
  assert.equal((await runScopedImport(db, workbook({ updates: neutralRows }), T0 + 90, { datasets: ['deployment-updates'] })).ok, true);
  assert.equal((await runImport(db, workbook({ updates: neutralRows }), T0 + 120)).ok, true);
});

test('the model loader reads milestones, Deployments, receipts and withheld ids in one statement; public scope reads public values only', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, workbook(), T0)).ok, true);
  const seen = [];
  const spy = { prepare: (sql) => { seen.push(sql); return db.prepare(sql); }, batch: db.batch };
  const pub = await loadHistoryModel(spy, 'public');
  assert.equal(seen.length, 1, 'one SQL statement');
  assert.match(seen[0], /UNION ALL/);
  assert.doesNotMatch(seen[0], /\bdata\b(?! *IS)|deployment_record_revisions|deployment_update_record_revisions/, 'public scope: preview_data only, never revisions');
  assert.ok(!JSON.stringify([pub.model.entries, [...pub.model.records]]).includes(MARK));
  assert.equal(pub.model.entries.length, 4);
  assert.equal(pub.model.entries.find((e) => e.update_id === 'du_a00000000002').first_published_at, new Date(T0 * 1000).toISOString());
  seen.length = 0;
  const full = await loadHistoryModel(spy, 'full');
  assert.equal(seen.length, 1);
  assert.match(full.model.entries[0].summary, new RegExp(MARK));
});

test('static parity: a source change withholds the milestone in D1 and in the static export; a superseding correction restores both', async () => {
  const { updatesFromExport, emptyReceipts, emptyReviewState, addReceipts, addReviewState } = await import('../../tools/export-deployment-updates.mjs');
  const { publicHistory, caseHistoryLine } = await import('../../tools/deployment-updates-view.mjs');
  const { DEPLOYMENTS_PUBLIC } = await import('../src/access/fields.js');
  const publicRows = (rows) => rows.map((r) => Object.fromEntries(DEPLOYMENTS_PUBLIC.map((f) => [f, r[DEPLOYMENT_HEADERS.indexOf(f)] || null])));
  const logOf = (r) => ({ ok: r.ok, dry_run: false, run_id: r.runId, history: r.history, publications: r.publications ?? [] });
  let receipts = emptyReceipts();
  let review = emptyReviewState();
  const append = (r) => { assert.equal(r.ok, true, r.error); receipts = addReceipts(receipts, logOf(r)); review = addReviewState(review, logOf(r)); };
  const exportNow = (values, rows) => updatesFromExport(values, { exportedAt: '2026-12-01T12:00:00.000Z', receipts, reviewLedger: review, published: publicRows(rows) });
  const db = createTestDb();
  const base = Object.keys(REC).map((id) => depRow(id));
  append(await runImport(db, workbook(), T0));
  let snap = exportNow(workbook(), base);
  assert.equal(caseSummary(publicHistory(snap, publicRows(base)), 'fx_dep_alpha').coverage.key, 'reviewed');
  // Same record id, source and date; a different claim: D1 withholds du_a00000000002, and so does the static export.
  const changed = Object.keys(REC).map((id) => depRow(id, id === 'fx_rec_a3' ? { claim_text: 'Changed synthetic claim', metric_value: '12' } : {}));
  const dep = await runScopedImport(db, workbook({ updates: null, deployments: changed }), T0 + 60, { datasets: ['deployments', 'entities', 'evidence-links'] });
  assert.deepEqual(dep.history.review_state.withheld_update_ids, ['du_a00000000002']);
  assert.deepEqual(dep.history.review_state.under_review_deployment_ids, ['fx_dep_alpha']);
  append(dep);
  const ctxRows = await (await import('../src/deployments/service.js')).queryUpdates(db, { scope: 'public', params: { deployment_id: 'fx_dep_alpha' } });
  assert.equal(ctxRows.case.coverage.key, 'under_review');
  assert.ok(!ctxRows.rows.some((r) => r.update_id === 'du_a00000000002'));
  snap = exportNow(workbook({ deployments: changed }), changed);
  assert.ok(!snap.updates.some((u) => u.update_id === 'du_a00000000002'), 'the static export omits the withheld milestone');
  const model = publicHistory(snap, publicRows(changed));
  assert.equal(caseSummary(model, 'fx_dep_alpha').coverage.key, 'under_review');
  assert.match(caseHistoryLine(snap, model, 'fx_dep_alpha'), /History under review after a source change/);
  assert.ok(!JSON.stringify(snap).includes(MARK));
  // The reviewed superseding correction: both the database and the static export are reviewed again.
  const before = await recordHash(depRow('fx_rec_a3'));
  const corrected = [
    ...UPDATES.map((u) => (u.update_id === 'du_a00000000002' ? { ...u, review_state: 'withdrawn' } : u)),
    upd({ update_id: 'du_a00000000003', deployment_id: 'fx_dep_alpha', change_types: J(['catalogue_correction']), record_ids: J(['fx_rec_a3']), previous_record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a3']), source_publication_dates: J(['2025-01-10']), supersedes_update_id: 'du_a00000000002', correction_reason: 'The claim was corrected.', prior_revisions: J([{ record_id: 'fx_rec_a3', sha256: before }]) }),
  ];
  const fix = await runScopedImport(db, workbook({ updates: corrected, deployments: changed }), T0 + 120, { datasets: ['deployment-updates'] });
  assert.deepEqual(fix.history.review_state, { at: new Date((T0 + 120) * 1000).toISOString(), withheld_update_ids: [], under_review_deployment_ids: [] });
  append(fix);
  assert.equal((await (await import('../src/deployments/service.js')).queryUpdates(db, { scope: 'public', params: { deployment_id: 'fx_dep_alpha' } })).case.coverage.key, 'reviewed');
  snap = exportNow(workbook({ updates: corrected, deployments: changed }), changed);
  assert.equal(caseSummary(publicHistory(snap, publicRows(changed)), 'fx_dep_alpha').coverage.label, 'History reviewed (2 milestones)');
  assert.ok(snap.updates.some((u) => u.update_id === 'du_a00000000003'));
});
