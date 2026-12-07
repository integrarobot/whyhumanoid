// Robot History (7 Dec 2026): the master contract, the public snapshot, and parity between the page, history.json and
// the Markdown. The reviewed Optimus rows (ops/robot-history/optimus/rows.json, the receipt of the native tab) are the base;
// every failure case is a synthetic change of a copy in memory, never published.
//   node --no-warnings --test tools/test-robot-history.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { HEADERS, TAB, dateRange, publicHistory, readRobotHistory, robotHistoryProblems } from '../server/src/robots/history.js';
import { buildHistorySnapshot, historyFromExport, historySnapshotProblems, identityProblems, readHistorySnapshot, references } from './export-robot-history.mjs';
import { eventDate, historyJsonPath, renderRobotHistory, robotHistoryJson, robotHistoryMarkdown } from './robot-history-view.mjs';
// A fictitious private workbook address, built at run time so no Docs/Sheets URL is committed in clear (tools/check-public.mjs).
const PRIVATE_WORKBOOK_URL = new URL('/spreadsheets/d/fictitious-workbook/edit', `https://${['docs', 'google', 'com'].join('.')}`).href;

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const receipt = read('ops/robot-history/optimus/rows.json');
const refs = references();
const OPTIMUS = { id: 'hum_1duoLD2yt48taF5T', path: '/humanoids/tesla-optimus-gen-2-86/' };
const exportOf = (rows, headers = receipt.headers) => ({ [TAB]: [headers, ...rows] });
const rowsCopy = () => receipt.rows.map((r) => [...r]);
const col = (h) => receipt.headers.indexOf(h);
const byId = (rows, id) => rows.find((r) => r[col('EVENT_ID')] === id);
const problemsOf = (rows, extra = {}) => {
  const r = readRobotHistory(exportOf(rows));
  return [...r.problems, ...robotHistoryProblems(r.rows, { ...refs, exportedAt: '2026-12-07T08:00:00Z', ...extra })];
};
const sources = (row) => JSON.parse(row[col('SOURCES_JSON')]);
const setSources = (row, list) => { row[col('SOURCES_JSON')] = JSON.stringify(list); row[col('SOURCE_IDS_JSON')] = JSON.stringify(list.map((s) => s.id)); };

test('the reviewed rows pass the contract with no problem, against the published page and its catalogue identity', () => {
  assert.deepEqual(receipt.headers, HEADERS);
  assert.deepEqual(problemsOf(rowsCopy()), []);
  assert.equal(receipt.rows.length, 30);
});

test('a workbook without the tab is valid: the snapshot is empty and no page shows a history', () => {
  const s = historyFromExport({}, { exportedAt: '2026-12-07T08:00:00Z', refs });
  assert.deepEqual([s.source.present, s.counts], [false, { robots: 0, events: 0 }]);
  assert.equal(renderRobotHistory(null), '');
  assert.deepEqual(historySnapshotProblems(s, refs), []);
});

test('headers must be exact, in order', () => {
  const h = [...receipt.headers];
  [h[3], h[4]] = [h[4], h[3]];
  assert.match(problemsOf.call(null, rowsCopy()).join(), /^$/);
  const r = readRobotHistory(exportOf(rowsCopy(), h));
  assert.equal(r.rows, null);
  assert.match(r.problems[0], /headers must be exactly/);
  assert.throws(() => historyFromExport(exportOf(rowsCopy(), [...receipt.headers, 'EXTRA']), { exportedAt: '2026-12-07T08:00:00Z', refs }), /headers must be exactly/);
});

test('bad dates fail: impossible days, precision mismatches, future dates and a source published after its check', () => {
  const cases = [
    [(r) => { r[col('EVENT_DATE')] = '2025-02-30'; }, /EVENT_DATE "2025-02-30" does not match/],
    [(r) => { r[col('EVENT_DATE')] = '2025-11'; }, /does not match DATE_PRECISION "day"/],
    [(r) => { r[col('DATE_PRECISION')] = 'month'; r[col('EVENT_DATE')] = '2025-13'; }, /does not match DATE_PRECISION "month"/],
    [(r) => { r[col('DATE_PRECISION')] = 'quarter'; r[col('EVENT_DATE')] = '2025-Q5'; }, /does not match DATE_PRECISION "quarter"/],
    [(r) => { r[col('EVENT_DATE')] = '2026-12-31'; }, /EVENT_DATE is after CHECKED_AT/],
    [(r) => { r[col('ARTICLE_UPDATE_DATE')] = '2025-11-31'; }, /ARTICLE_UPDATE_DATE must be empty or a real day/],
    [(r) => { r[col('CHECKED_AT')] = '2026-12-08'; }, /CHECKED_AT is after the export/],
    [(r) => { const s = sources(r); s[0].published_at = '2026-12-09'; s[0].checked_at = '2026-12-07'; setSources(r, s); }, /published_at is after checked_at/],
  ];
  for (const [change, msg] of cases) {
    const rows = rowsCopy();
    change(byId(rows, 'optimus-2025-11-06-pilot-line'));
    assert.match(problemsOf(rows).join('\n'), msg);
  }
});

test('duplicate event ids fail', () => {
  const rows = rowsCopy();
  byId(rows, 'optimus-2025-11-06-pilot-line')[col('EVENT_ID')] = 'optimus-2023-12-13-gen-2';
  assert.match(problemsOf(rows).join('\n'), /duplicate EVENT_ID optimus-2023-12-13-gen-2/);
});

test('broken source references fail: a cited id without its source, an uncited source, and one id for two sources', () => {
  let rows = rowsCopy();
  let r = byId(rows, 'optimus-2025-11-06-pilot-line');
  r[col('SOURCE_IDS_JSON')] = JSON.stringify([...JSON.parse(r[col('SOURCE_IDS_JSON')]), 'missing-source']);
  assert.match(problemsOf(rows).join('\n'), /cites missing-source, which is not among this row's SOURCES_JSON/);
  rows = rowsCopy();
  r = byId(rows, 'optimus-2025-11-06-pilot-line');
  r[col('SOURCE_IDS_JSON')] = JSON.stringify(JSON.parse(r[col('SOURCE_IDS_JSON')]).slice(1));
  assert.match(problemsOf(rows).join('\n'), /SOURCES_JSON lists meeting2025, which SOURCE_IDS_JSON does not cite/);
  rows = rowsCopy();
  r = byId(rows, 'optimus-2025-11-06-pilot-line');
  const s = sources(r);
  const shared = s.findIndex((x) => x.id === 'article');
  assert.ok(shared >= 0, 'the pilot line cites the shared dossier source');
  s[shared] = { ...s[shared], url: 'https://www.integrarobot.com/a-different-page' };
  setSources(r, s);
  assert.match(problemsOf(rows).join('\n'), /differs from another row's source with the same id/);
  rows = rowsCopy();
  r = byId(rows, 'optimus-2025-11-06-pilot-line');
  setSources(r, [{ ...sources(r)[2], url: PRIVATE_WORKBOOK_URL }, ...sources(r).slice(0, 2)]);
  assert.match(problemsOf(rows).join('\n'), /url must be https, without credentials or private links/);
});

test('cross-generation scope: a Gen 2 milestone cannot predate the Gen 2 introduction, and the reverse is not inferred', () => {
  const rows = rowsCopy();
  byId(rows, 'optimus-2023-09-24-sort-and-stretch')[col('GENERATION')] = 'Optimus Gen 2';
  assert.match(problemsOf(rows).join('\n'), /GENERATION "Optimus Gen 2" is dated before that generation's introduction \(2023-12-13\)/);
  const later = rowsCopy();
  byId(later, 'optimus-2024-11-28-new-hand')[col('GENERATION')] = 'Optimus Gen 2';
  assert.deepEqual(problemsOf(later), [], 'after the introduction the label is allowed; the validator never attributes it by itself');
  const pub = publicHistory(readRobotHistory(exportOf(rowsCopy())).rows)[0];
  assert.deepEqual(pub.events.filter((e) => e.generation === 'Optimus Gen 2').map((e) => e.id), ['optimus-2023-12-13-gen-2'], 'only the introduction is labelled Gen 2 in the reviewed rows');
});

test('source status needs the matching tier', () => {
  let rows = rowsCopy();
  let r = byId(rows, 'optimus-2025-07-popcorn');
  r[col('SOURCE_STATUS')] = 'primary-source-linked';
  assert.match(problemsOf(rows).join('\n'), /primary-source-linked needs a cited primary source/);
  rows = rowsCopy();
  r = byId(rows, 'optimus-2025-11-06-pilot-line');
  r[col('SOURCE_STATUS')] = 'editorial-only-primary-pending';
  assert.match(problemsOf(rows).join('\n'), /editorial-only-primary-pending cites a primary source/);
});

test('identity: the page path must be published and the robot id must be its reviewed catalogue id', () => {
  let rows = rowsCopy();
  for (const r of rows) r[col('ROBOT_PATH')] = '/humanoids/tesla-optimus-gen-9-86/';
  assert.match(problemsOf(rows).join('\n'), /is not a published humanoid page/);
  rows = rowsCopy();
  for (const r of rows) r[col('ROBOT_ID')] = 'hum_AAAAAAAAAAAAAAAA';
  const p = problemsOf(rows).join('\n');
  assert.match(p, /ROBOT_ID hum_AAAAAAAAAAAAAAAA is not the catalogue id of \/humanoids\/tesla-optimus-gen-2-86\/ \(hum_1duoLD2yt48taF5T\)/, 'a well-formed id that is the only robot in the tab still fails');
  rows = rowsCopy();
  for (const r of rows) r[col('ROBOT_PATH')] = '/humanoids/figure-03-15/';
  assert.match(problemsOf(rows, { robotPaths: new Set([...refs.robotPaths, '/humanoids/figure-03-15/']) }).join('\n'), /has no reviewed catalogue identity/);
  rows = rowsCopy();
  byId(rows, 'optimus-2025-11-06-pilot-line')[col('ROBOT_ID')] = 'hum_BBBBBBBBBBBBBBBB';
  assert.match(problemsOf(rows, { robotIdentities: new Map([[OPTIMUS.path, OPTIMUS.id]]) }).join('\n'), /belongs to hum_1duoLD2yt48taF5T|is not the catalogue id/);
});

test('the reviewed identity file is checked against the catalogue and the published pages', () => {
  const { records } = read('data/humanoids-catalogue.json');
  const permalinks = read('tools/permalinks.json');
  const ok = identityProblems(read('tools/robot-identities.json'), { records, permalinks });
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.map.get(OPTIMUS.path), OPTIMUS.id);
  const bad = (robots) => identityProblems({ robots }, { records, permalinks }).problems.join('\n');
  const entry = read('tools/robot-identities.json').robots[0];
  assert.match(bad([{ ...entry, legacy_id: 85 }]), /is published at .*, not \/humanoids\/tesla-optimus-gen-2-86\//);
  assert.match(bad([{ ...entry, legacy_id: 99999 }]), /legacy record 99999 is not in the catalogue/);
  assert.match(bad([entry, { ...entry }]), /duplicate robot_id/);
  assert.match(bad([{ ...entry, robot_id: 'hum_short' }]), /robot_id is not a catalogue id/);
});

test('draft rows never reach a reader, and their sources are not published', () => {
  const rows = rowsCopy();
  const draft = byId(rows, 'optimus-2025-12-02-lab-record');
  draft[col('STATUS')] = 'draft';
  const pub = publicHistory(readRobotHistory(exportOf(rows)).rows)[0];
  assert.ok(!pub.events.some((e) => e.id === 'optimus-2025-12-02-lab-record'));
  assert.ok(!pub.sources.some((s) => s.id === 'optimus-x-2025-12-02'), 'a source only a draft cites stays out');
  assert.equal(pub.counts.events, 29);
});

test('the committed snapshot is valid, equals its own rows, and rejects a hand edit', () => {
  const snap = readHistorySnapshot();
  assert.ok(snap, 'data/robots/history.json exists');
  assert.deepEqual(historySnapshotProblems(snap, refs), []);
  const edited = JSON.parse(JSON.stringify(snap));
  edited.robots[0].counts.primary_linked += 1;
  edited.robots[0].events[0].kind_label = 'Edited label';
  assert.ok(historySnapshotProblems(edited, refs).some((p) => /differs from the one its own rows produce/.test(p)), 'derived fields edited by hand are rejected');
  const extra = JSON.parse(JSON.stringify(snap));
  extra.robots[0].events[0].note = 'x';
  assert.ok(historySnapshotProblems(extra, refs).length > 0, 'an extra field is rejected');
  const absent = { ...JSON.parse(JSON.stringify(snap)), source: { tab: TAB, present: false } };
  assert.ok(historySnapshotProblems(absent, refs).some((p) => /tab was absent/.test(p)));
});

test('events are in chronological order by the first day their date can mean, at the precision a source establishes', () => {
  assert.deepEqual(dateRange('2025-04', 'month'), ['2025-04-01', '2025-04-30']);
  assert.deepEqual(dateRange('2024-02', 'month'), ['2024-02-01', '2024-02-29']);
  assert.deepEqual(dateRange('2025-Q3', 'quarter'), ['2025-07-01', '2025-09-30']);
  assert.deepEqual(dateRange('2025', 'year'), ['2025-01-01', '2025-12-31']);
  assert.equal(eventDate({ date: '2025-04-09', date_precision: 'day' }), '9 April 2025');
  assert.equal(eventDate({ date: '2025-04', date_precision: 'month' }), 'April 2025');
  assert.equal(eventDate({ date: '2025-Q3', date_precision: 'quarter' }), 'Q3 2025');
  assert.equal(eventDate({ date: '2025', date_precision: 'year' }), '2025');
  const { events } = readHistorySnapshot().robots[0];
  const firsts = events.map((e) => e.date_from);
  assert.deepEqual(firsts, [...firsts].sort());
  const month = events.find((e) => e.id === 'optimus-2025-04-production-line');
  assert.deepEqual([month.date_precision, month.date, month.date_from, month.date_to], ['month', '2025-04', '2025-04-01', '2025-04-30'], 'an editorial-only event is never given a day');
});

test('page, history.json and Markdown carry the same events, fields and sources', () => {
  const snap = readHistorySnapshot();
  const h = snap.robots[0];
  const html = renderRobotHistory(h);
  const dom = new JSDOM(`<main>${html}</main>`);
  const doc = dom.window.document;
  const cards = [...doc.querySelectorAll('li.rh-ev')];
  assert.equal(cards.length, h.events.length);
  const srcUrl = new Map(h.sources.map((s) => [s.id, s.url]));
  cards.forEach((c, i) => {
    const e = h.events[i];
    assert.equal(c.id, `history-${e.id}`);
    assert.equal(c.querySelector('time').getAttribute('datetime'), e.date);
    assert.equal(c.querySelector('.rh-title').textContent, e.title);
    assert.equal(c.querySelector('.rh-sum').textContent, e.summary);
    assert.equal(c.querySelector('.rh-lim').textContent, e.limitations);
    assert.equal(c.querySelector('.rh-gen').textContent, e.generation);
    assert.deepEqual([...c.querySelectorAll('.rh-srcs a')].map((a) => a.getAttribute('href')), e.source_ids.map((id) => srcUrl.get(id)));
    assert.equal(Boolean(c.querySelector('.rh-status')), e.source_status !== 'primary-source-linked', `${e.id}: a pending check is visible`);
    assert.ok(c.querySelector('details.rh-more > summary'), `${e.id}: limits and sources in a native details`);
  });
  assert.equal(doc.querySelectorAll('li.rh-pending').length, h.counts.pending);
  const rail = doc.querySelector('.rh-rail');
  assert.deepEqual([rail.getAttribute('role'), rail.getAttribute('tabindex'), Boolean(rail.getAttribute('aria-label'))], ['region', '0', true]);
  assert.doesNotMatch(html, /<script|style=|on[a-z]+=/i, 'no inline script, style or handler');
  const json = robotHistoryJson(h, { site: 'https://whyhumanoid.com', exportedAt: snap.exported_at });
  assert.deepEqual(json.events, h.events);
  assert.deepEqual(json.sources, h.sources);
  assert.equal(json.page, `https://whyhumanoid.com${OPTIMUS.path}`);
  const md = robotHistoryMarkdown(h, { site: 'https://whyhumanoid.com' });
  for (const e of h.events) assert.ok(md.includes(`### ${eventDate(e)}: ${e.title}`), `${e.id} in the Markdown`);
  for (const s of h.sources) assert.ok(md.includes(`](${s.url})`), `${s.id} in the Markdown`);
  dom.window.close();
});

test('the built robot page places the history right before Market and publishes the same history.json', () => {
  const page = readFileSync(new URL(`${OPTIMUS.path.slice(1)}index.html`, root), 'utf8');
  const doc = new JSDOM(page).window.document;
  const s = doc.getElementById('history');
  assert.ok(s, 'section present');
  assert.equal(s.nextElementSibling?.querySelector('h2')?.textContent, 'Market');
  const v = doc.getElementById('verification');
  if (v) assert.ok(v.compareDocumentPosition(s) & doc.defaultView.Node.DOCUMENT_POSITION_FOLLOWING, 'after the verification profile');
  assert.ok(doc.querySelector(`link[rel="alternate"][type="application/json"][href="${historyJsonPath(OPTIMUS.path)}"]`));
  assert.ok(doc.querySelector('link[rel="stylesheet"][href^="/assets/robot-history.css?v="]'));
  const file = new URL(`${historyJsonPath(OPTIMUS.path).slice(1)}`, root);
  assert.ok(existsSync(file));
  const published = JSON.parse(readFileSync(file, 'utf8'));
  const snap = readHistorySnapshot();
  assert.deepEqual(published, robotHistoryJson(snap.robots[0], { site: 'https://whyhumanoid.com', exportedAt: snap.exported_at }));
  assert.equal(published.robot_id, OPTIMUS.id);
  const md = readFileSync(new URL('robots/tesla-optimus-gen-2-86.md', root), 'utf8');
  assert.match(md, /## Development history/);
  assert.equal(buildHistorySnapshot([], { exportedAt: snap.exported_at, present: false }).robots.length, 0);
});
