// Evolution charts: data tests (node --no-warnings --test tools/test-evolution.mjs). Recomputes each series from the
// public snapshots by an independent path and checks it against data/evolution/charts.json, the section order, the
// reviewed excerpts, the rules (no back-projection, undated kept apart, groups not mixed, estimates once) and that no
// paid or non-public field reaches the chart data or the pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildEvolution, parseDate, stageAt } from './evolution-model.mjs';
import { evolutionSources } from './export-evolution.mjs';
import { publicDateOf, publicDateProblems } from '../server/src/public-dates.js';
import { currentStatus } from '../server/src/public/status.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const doc = JSON.parse(read('data/evolution/charts.json'));
const src = evolutionSources();
const chart = (id) => doc.charts.find((c) => c.id === id);

test('seven charts, in the required order, rotating every 10 seconds, up to date', () => {
  assert.deepEqual(doc.charts.map((c) => c.label), ['Humanoids', 'Deployments', 'Components', 'Integrators', 'Datasets', 'Benchmarks', 'Research']);
  assert.equal(doc.rotation_seconds, 10);
  assert.deepEqual(JSON.parse(JSON.stringify(buildEvolution(src))), doc);
});

test('Humanoids: introductions per year equal the dated Release values of the catalogue', () => {
  const c = chart('humanoids');
  const reviewed = new Set([...src.review.humanoids.excluded.map((x) => x.id), ...src.classification.records.filter((x) => ['software', 'uncertain'].includes(x.kind)).map((x) => x.id)]);
  const years = {};
  for (const r of src.humanoids.records) {
    if (reviewed.has(r.id)) continue;
    // Independent reading: a release value that opens with its date, or a launch verb followed by one; never a
    // founding, funding, project start, reservation, plan or doubtful value, and never a year taken from prose.
    const v = String(r.Release ?? '').trim();
    if (/founded|funding|project initiated|programme started|reservation|waitlist|deposit|not released|planned|targeted|estimated delivery|expected|not disclosed|unverified|not verified|to be confirmed|not found|not confirmed|unknown|not stated|not public/i.test(v)) continue;
    const m = v.match(/^(\d{4})(?:-\d{2}(?:-\d{2})?)?(?:\s*\(.+\))?$/) ?? v.match(/^(?:Launched|Unveiled|Released|Introduced|Announced)\b[^()]*?\b(\d{4})-\d{2}(?:-\d{2})?\b(?:\s*\(.+\))?$/);
    if (m) years[m[1]] = (years[m[1]] ?? 0) + 1;
  }
  // Pinned decisions on the 25 Nov 2026 formats (Codex): dated release events in, everything else out with a reason.
  const byId = new Map(src.humanoids.records.map((r) => [r.id, `${r.Lab} ${r.Robot}`]));
  const at = (id) => c.columns.find((col) => col.items.includes(byId.get(id)))?.key;
  for (const [id, year] of [[152, '2019'], [154, '2021'], [214, '2026'], [156, '2026'], [3, '2023'], [44, '2013'], [135, '2026'], [136, '2026'], [198, '2026'], [7, '2026'], [35, '2024'], [51, '2025'], [215, '2024'], [137, '2026'], [251, '2025'], [37, '2024'], [83, '2025'], [126, '2026'], [134, '2026'], [172, '2024'], [180, '2025']]) assert.equal(at(id), year, `${id}`);
  for (const id of [132, 220]) assert.equal(at(id), undefined, `${id} is not dated`);
  for (const col of c.columns) assert.equal(col.value, years[col.key] ?? 0, col.key);
  assert.equal(c.columns.reduce((a, x) => a + x.value, 0), Object.values(years).reduce((a, b) => a + b, 0));
  // Software or AI models recorded in the Humanoids tab are outside the robot denominator (tools/catalogue-classification.json).
  const software = src.classification.records.filter((x) => ['software', 'uncertain'].includes(x.kind)).length;
  assert.equal(c.coverage.total, src.humanoids.records.length - software);
  assert.equal(c.coverage.included + c.coverage.excluded.reduce((a, x) => a + x.count, 0), src.humanoids.records.length - software);
  assert.ok(!c.columns.some((x) => x.t > c.domain.end), 'nothing after the snapshot');
  assert.equal(c.final.dated + c.undated.models, c.coverage.total, 'dated and undated reconcile the full robot denominator');
  assert.equal(c.final.total, c.coverage.total);
  assert.equal(c.final.undated, c.undated.models);
  assert.equal(c.undated.items.length, c.undated.models, 'every undated entry is named');
  assert.deepEqual(c.table.rows.at(-1).slice(0, 2), ['Total', String(c.coverage.total)]);
  assert.equal(c.table.rows.at(-2)[0], 'Date unknown');
  assert.match(c.summary, /dated \+ \d+ date unknown = \d+ catalogue entries/);
});

test('Humanoids: a future presentation never enters a historical year', () => {
  const input = structuredClone(src);
  input.humanoids.records.find((r) => r.id === 1).Release = '2099 (public introduction)';
  const c = buildEvolution(input).charts.find((x) => x.id === 'humanoids');
  assert.equal(c.final.dated, chart('humanoids').final.dated - 1);
  assert.equal(c.undated.models, chart('humanoids').undated.models + 1);
  assert.ok(c.coverage.excluded.some((x) => /after this snapshot/.test(x.reason)));
  assert.equal(c.final.dated + c.undated.models, c.final.total);
});

test('Humanoids: an earlier prosthetic-hand project start does not date the humanoid', () => {
  const input = structuredClone(src);
  input.humanoids.records.find((r) => r.id === 44).Release = '2012-01 (project initiated as an open-source prosthetic hand)';
  const c = buildEvolution(input).charts.find((x) => x.id === 'humanoids');
  assert.equal(c.final.dated, chart('humanoids').final.dated - 1);
  assert.ok(c.coverage.excluded.some((x) => /InMoov.*project start/.test(x.reason)));
});

test('Deployments: documented status by date, never projected back, undated kept apart, totals reconcile with today', () => {
  const c = chart('deployments');
  // Historical and current summaries share the latest-source policy, with undated cases kept separate.
  const proj = JSON.parse(read('data/public/projection.json'));
  const byCase = new Map();
  for (const r of src.deployments.rows) { const k = r.deployment_id || r.record_id; byCase.set(k, [...(byCase.get(k) ?? []), r]); }
  const sk = (r) => (r.operational_status === 'operational' ? 'op' : ['pilot', 'testing'].includes(r.operational_status) ? 'pilot' : r.operational_status === 'planned' ? 'ann' : 'unc');
  const ever = { op: 0, pilot: 0, unc: 0, ann: 0 };
  for (const rs of byCase.values()) ever[currentStatus(rs, sk).key] += 1;
  const last = c.columns.at(-1);
  for (const s of ['op', 'pilot', 'unc', 'ann']) assert.equal(last.segments[s] + c.undated.segments[s], ever[s], s);
  assert.equal(last.value + c.undated.cases, proj.cases.length);
  assert.equal(c.undated.cases, proj.cases.filter((x) => x.dated === false).length, 'the same undated cases on the chart and in the current summaries');
  assert.equal(c.undated.records, src.deployments.rows.filter((r) => !parseDate(r.publication_date)).length);
  // Each case's status at a date uses only records published by then: a case whose only "operational" record is from
  // 2026 is not in operation in 2025.
  const recs = [{ key: 'ann', date: parseDate('2024-03-01') }, { key: 'op', date: parseDate('2026-02-10') }];
  assert.equal(stageAt(recs, '2025-12-31'), 'ann');
  assert.equal(stageAt(recs, '2026-03-31'), 'op');
  assert.equal(stageAt([...recs, { key: 'ann', date: parseDate('2026-04-01') }], '2026-06-30'), 'ann', 'later reports replace earlier status');
  assert.equal(stageAt([{ key: 'op', date: parseDate('2025') }], '2025-06-30'), null, 'a year-only date counts from 31 Dec');
  // Case coverage grows as sources appear; individual statuses may change in either direction.
  for (let i = 1; i < c.columns.length; i++) assert.ok(c.columns[i].value >= c.columns[i - 1].value);
  // Independent recount of the final column from the raw rows.
  const groups = new Map();
  for (const r of src.deployments.rows) { const k = r.deployment_id || r.record_id; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const dated = [...groups.values()].filter((rs) => rs.some((r) => parseDate(r.publication_date))).length;
  assert.equal(last.value, dated);
});

test('Components: every dated product quotes its own year cell; the rest are listed as excluded', () => {
  const c = chart('components');
  const byId = new Map(src.hardware.rows.map((r) => [r.component_id, r]));
  for (const p of c.points) {
    const rv = src.review.components.products.find((x) => x.id === p.id);
    assert.ok(byId.get(p.id).year.includes(rv.excerpt), p.id);
    assert.ok(byId.get(p.id).year.includes(p.date.slice(0, 4)), `${p.id}: the year is in the cell`);
  }
  // Touch-sensing products are dated or listed as excluded; products of other families are declared outside the chart.
  const touch = src.hardware.rows.filter((r) => (r.component_class ? ['tactile_sensor', 'tactile_hand'].includes(r.component_class) : ['Tactile sensor', 'Tactile robotic hand'].includes(r.family)));
  assert.equal(c.points.length + src.review.components.excluded.length, touch.length);
  assert.equal(c.coverage.excluded.reduce((n, x) => n + x.count, 0) + c.points.length, src.hardware.rows.length, 'every product is placed or declared excluded');
});

test('an undated component stays outside the chronology; a later recorded date requires renewed review', () => {
  const fixture = structuredClone(src);
  const row = { ...fixture.hardware.rows.find(r => r.component_class === 'tactile_sensor'), component_id: 'CMP-TAC-999', name: 'Undated test sensor', year: '' };
  fixture.hardware.rows.push(row);
  fixture.review.components.excluded.push({ id: row.component_id, excerpt: '', reason: 'No product introduction date recorded.' });
  const chart = buildEvolution(fixture).charts.find(c => c.id === 'components');
  assert.ok(!chart.points.some(p => p.id === row.component_id));
  assert.ok(chart.coverage.excluded.some(x => x.reason.includes(row.name)));
  row.year = '2026 introduction';
  assert.throws(() => buildEvolution(fixture), /exclusion excerpt not found/);
});

test('Integrators: dated events quote their source dates; Novares counted once; simulation and announcements apart', () => {
  const c = chart('integrators');
  const atlas = src.integrators;
  for (const e of src.review.integrators.events) {
    const cells = e.providers.map((id) => atlas.providers.find((p) => p.id === id).fields.source_dates).join(' | ');
    const writtenDate = new Date(e.date + 'T00:00:00Z').toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
    assert.ok(cells.includes(e.date.slice(0, 7)) || cells.includes(writtenDate) || cells.includes('August 2026'), `${e.id}: date in the cell`);
  }
  assert.equal(c.points.filter((p) => /Novares/.test(p.label)).length, 1);
  assert.deepEqual(c.points.filter((p) => p.row === 'simulation').map((p) => p.id), ['ca3-arm', 'ca3-home']);
  assert.ok(c.points.filter((p) => p.row === 'simulation').every((p) => p.hollow));
  assert.equal(new Set(c.points.map((p) => p.id)).size, c.points.length);
});

test('Datasets: dated papers checked against arXiv, master and reviewed reading agree, no volumes added', () => {
  const c = chart('datasets');
  assert.equal(c.final.resources, c.points.length);
  assert.equal(c.final.papers, c.points.filter(p => p.meaning === 'associated_paper_first_arxiv_submission').length);
  if (c.final.papers < c.points.length) {
    assert.equal(c.table.head[0], 'Source date');
    assert.doesNotMatch(c.meaning, /every dated resource uses the first arXiv/);
  }
  const reviewed = new Map(src.review.datasets.papers.map((p) => [p.id, p]));
  assert.equal(c.points.length, src.datasets.resources.filter((r) => publicDateOf(r) || reviewed.has(r.id)).length);
  for (const p of c.points) {
    assert.ok(src.datasets.resources.some((r) => r.id === p.id));
    assert.deepEqual(publicDateProblems({ public_date: p.date, public_date_precision: 'day', public_date_meaning: p.meaning, public_date_source_url: p.href, public_date_locator: 'Submission history [v1]', public_date_checked_at: p.checked_at }, 'datasets', p.id), []);
    const rv = reviewed.get(p.id);
    if (rv) assert.equal(p.date, rv.date, p.id);
  }
  // Galaxea: submitted on 30 Aug 2025 under a September identifier; the date is the submission, not the id's month.
  assert.equal(c.points.find((p) => p.id === 'ds-galaxea').date, '2025-08-30');
  assert.match(c.points.find((p) => p.id === 'ds-lafan1').note, /SIGGRAPH 2020/);
  assert.match(c.title + c.subtitle, /paper/i);
  assert.doesNotMatch(JSON.stringify(c), /"(?:hours|episodes|trajectories|value)":/);
  assert.equal(c.coverage.excluded[0].count, src.datasets.resources.length - c.points.length);
});

test('Benchmarks: dated papers and announcements from the master, each with its meaning; dated results kept apart', () => {
  const c = chart('benchmarks');
  assert.doesNotMatch(`${c.title} ${c.subtitle} ${c.summary}`, /first appeared|when it appeared|first public date/i, 'a date is not claimed as a first appearance');
  const dated = src.benchmarks.benchmarks.filter((b) => publicDateOf(b));
  assert.equal(c.points.length, dated.length);
  for (const p of c.points) {
    const b = src.benchmarks.benchmarks.find((x) => x.id === p.id);
    assert.equal(p.date, b.public_date);
    assert.equal(p.meaning, b.public_date_meaning);
    assert.equal(p.row, b.setting);
    assert.equal(p.hollow, b.public_date_meaning !== 'associated_paper_first_arxiv_submission');
  }
  assert.equal(c.coverage.included + c.coverage.excluded.length, src.benchmarks.benchmarks.length);
  assert.ok(!c.points.some((p) => p.id === 'bm-spatialbench'), 'SpatialBench stays undated');
  assert.equal(c.secondary.id, 'benchmarks-results');
});

test('Benchmarks results: points only inside one comparability group, values as transcribed', () => {
  const c = chart('benchmarks').secondary;
  // Coverage (Codex review of PR 283): results outside the plotted groups are split by why they are not placed in time.
  // A result without a result date is counted apart from the dated results outside the displayed groups.
  const plotted = new Set(c.panels.map((p) => p.key));
  const outside = src.benchmarks.results.filter((r) => !plotted.has(r.comparability_group));
  const [dated, undated] = [outside.filter((r) => r.result_date), outside.filter((r) => !r.result_date)];
  assert.equal(c.coverage.excluded.reduce((n, e) => n + e.count, 0), c.coverage.total - c.coverage.included);
  assert.match(c.coverage.excluded[0].reason, /^Dated results outside the displayed groups/);
  assert.doesNotMatch(`${c.subtitle} ${c.status_note}`, /only|one benchmark/i, 'the selection is not described as the only dated groups or benchmark');
  assert.equal(c.coverage.excluded[0].count, dated.length);
  if (undated.length) {
    assert.match(c.coverage.excluded[1].reason, /^Results without a result date/);
    assert.equal(c.coverage.excluded[1].count, undated.length);
  }
  assert.ok(src.benchmarks.results.filter((r) => r.benchmark_id === 'bm-aa-robotics-sim').every((r) => !r.result_date), 'AA-Robotics-Sim results are counted as undated');
  for (const p of c.panels) {
    const rs = src.benchmarks.results.filter((r) => r.comparability_group === p.key);
    assert.equal(p.points.length, rs.length);
    for (const x of p.points) assert.equal(x.y, rs.find((r) => r.result_id === x.id).value);
    assert.equal(new Set(rs.map((r) => `${r.benchmark_version}|${r.track}|${r.metric}|${r.model_configuration}`)).size, 1);
    assert.ok(new Set(rs.map((r) => r.result_date)).size >= 2);
  }
});

test('Reports: each original shipment estimate once, verified, at the value and year the finding states', () => {
  const c = chart('reports');
  const origins = c.points.map((p) => p.origin);
  assert.equal(new Set(origins).size, origins.length);
  for (const p of c.points) {
    const f = src.reports.findings.find((x) => x.id === p.id);
    assert.equal(f.value, p.y);
    assert.equal(f.target_year, p.x);
    assert.equal(f.check.status, 'verified');
    assert.equal(f.metric, 'shipments_annual');
  }
  assert.ok(c.points.every((p) => ['estimate', 'forecast', 'scenario'].includes(p.kind)));
});

test('no paid or non-public field in the chart data or the pages', () => {
  const text = read('data/evolution/charts.json');
  for (const k of ['deployment_id', 'record_id', 'site', 'city', 'task_description', 'claim_text', 'evidence_level', 'confidence', 'observation_date', 'workflow', 'integration_notes', 'source_workbook', 'sheet_row', '_row']) {
    assert.ok(!text.includes(`"${k}"`), k);
  }
  for (const id of new Set(src.deployments.rows.map((r) => r.deployment_id))) assert.ok(!text.includes(id), 'deployment id published');
  assert.doesNotMatch(text, /docs\.google|drive\.google|spreadsheets/i);
  for (const p of ['index.html', 'humanoids/index.html', 'deployments/index.html', 'components/index.html', 'integrators/index.html', 'datasets/index.html', 'benchmarks/index.html', 'research/index.html']) {
    const html = read(p);
    assert.equal((html.match(/class="evo-chart /g) ?? []).length, p === 'index.html' ? 6 : p === 'benchmarks/index.html' ? 2 : 1, p);
  }
});

test('every chart has a real date range and every page renders it (no NaN or undefined dates)', () => {
  const doc = JSON.parse(read('data/evolution/charts.json'));
  for (const c of doc.charts) for (const k of ['start', 'end']) assert.match(String(c.domain[k]), /^\d{4}-\d{2}-\d{2}$/, `${c.id} domain.${k}`);
  for (const p of ['index.html', 'humanoids/index.html', 'deployments/index.html', 'components/index.html', 'integrators/index.html', 'datasets/index.html', 'benchmarks/index.html', 'research/index.html']) {
    const html = read(p);
    assert.doesNotMatch(html, /data-t[01]="NaN"|data-map="[^"]*NaN|aria-valuetext="[^"]*undefined|<b>0 undefined/, p);
  }
  assert.match(JSON.parse(read('data/integrators/atlas.json')).snapshot ?? '', /^\d{4}-\d{2}-\d{2}T/, 'the Integrators atlas names its snapshot');
});
