#!/usr/bin/env node
// Robot History, public snapshot (Javier, 7 Dec 2026). Reads the optional tab "Robot History" of a PRIVATE workbook
// export (kept outside Git: an object mapping exact tab names to arrays of rows, header row first), validates it with
// server/src/robots/history.js against the published humanoid pages, and writes data/robots/history.json. The master is
// the only source of these rows. A workbook without the tab is valid: the snapshot is then empty and no robot page shows
// a history. Contract: ops/robot-history/master-contract.md.
//
//   node --no-warnings tools/export-robot-history.mjs --from <export.json> --exported-at <ISO time of the export>
//   node --no-warnings tools/export-robot-history.mjs --check                  (CI: the committed snapshot is valid)
//   node --no-warnings tools/export-robot-history.mjs --check --from <export>  (also: the workbook matches it)
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HEADERS, TAB, publicHistory, readRobotHistory, robotHistoryProblems } from '../server/src/robots/history.js';

const root = new URL('../', import.meta.url);
export const HISTORY_FILE = 'data/robots/history.json';
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
const NOTE = 'Dated development milestones of humanoid robot programmes, each with its sources, what it does and does not establish, and how far it was checked. Event dates, source publication dates and editorial update dates are kept apart. Plans and targets are not results; manufacturer footage and statements are not independent tests. Free.';

export const IDENTITIES_FILE = 'tools/robot-identities.json';

// The reviewed catalogue identities (tools/robot-identities.json) checked against the published pages: each entry's legacy
// record must exist and its current page must be exactly robot_path; ids and paths are unique. Returns {map, problems}.
export function identityProblems(file, { records, permalinks }) {
  const problems = [];
  const map = new Map();
  const ids = new Set();
  const legacy = new Set(records.map((r) => String(r.id)));
  for (const [i, e] of (Array.isArray(file?.robots) ? file.robots : []).entries()) {
    const at = `${IDENTITIES_FILE} entry ${i + 1}`;
    if (!/^hum_[A-Za-z0-9_-]{16}$/.test(e.robot_id ?? '')) { problems.push(`${at}: robot_id is not a catalogue id`); continue; }
    if (!legacy.has(String(e.legacy_id))) { problems.push(`${at}: legacy record ${e.legacy_id} is not in the catalogue`); continue; }
    const page = `/humanoids/${(permalinks.robots[e.legacy_id] ?? [])[0]}/`;
    if (page !== e.robot_path) problems.push(`${at}: record ${e.legacy_id} is published at ${page}, not ${e.robot_path}`);
    if (ids.has(e.robot_id)) problems.push(`${at}: duplicate robot_id ${e.robot_id}`);
    if (map.has(e.robot_path)) problems.push(`${at}: duplicate robot_path ${e.robot_path}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.checked_at ?? '') || !e.evidence) problems.push(`${at}: checked_at and evidence are required`);
    ids.add(e.robot_id);
    map.set(e.robot_path, e.robot_id);
  }
  if (!Array.isArray(file?.robots)) problems.push(`${IDENTITIES_FILE} has no robots list`);
  return { map, problems };
}

// The published humanoid page paths (tools/permalinks.json, current slug of each catalogue record) and the reviewed
// catalogue id of each page that carries a history.
export const references = () => {
  const records = read('data/humanoids-catalogue.json').records;
  const permalinks = read('tools/permalinks.json');
  const { map, problems } = identityProblems(read(IDENTITIES_FILE), { records, permalinks });
  if (problems.length) throw new Error(`${IDENTITIES_FILE} is not valid:\n- ${problems.join('\n- ')}`);
  return {
    robotPaths: new Set(records.map((r) => `/humanoids/${(permalinks.robots[r.id] ?? [])[0]}/`)),
    robotIdentities: map,
  };
};

export function buildHistorySnapshot(rows, { exportedAt, present }) {
  const robots = publicHistory(rows);
  return {
    title: 'Robot History', version: 1, note: NOTE, exported_at: exportedAt,
    source: { tab: TAB, present },
    counts: { robots: robots.length, events: robots.reduce((a, r) => a + r.events.length, 0) },
    robots,
  };
}

export function historyFromExport(values, { exportedAt, refs = references() }) {
  const r = readRobotHistory(values);
  const problems = [...r.problems, ...(r.rows ? robotHistoryProblems(r.rows, { ...refs, exportedAt }) : [])];
  if (problems.length) throw new Error(`Robot History is not valid:\n- ${problems.join('\n- ')}`);
  return buildHistorySnapshot(r.rows ?? [], { exportedAt, present: Boolean(r.rows) });
}

export function readHistorySnapshot() {
  const url = new URL(HISTORY_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
}

// Rebuild the published rows of a snapshot, in snapshot order, so CI can re-validate it under the same rules.
export function rowsOfSnapshot(snap) {
  const rows = [];
  for (const h of snap.robots) {
    const sources = new Map(h.sources.map((s) => [s.id, s]));
    for (const e of h.events) {
      const cells = {
        EVENT_ID: e.id, ROBOT_ID: h.robot_id, ROBOT_PATH: h.robot_path, EVENT_DATE: e.date, DATE_PRECISION: e.date_precision,
        TITLE: e.title, KIND: e.kind, GENERATION: e.generation, SUMMARY: e.summary, LIMITATIONS: e.limitations,
        SOURCE_IDS_JSON: JSON.stringify(e.source_ids), SOURCES_JSON: JSON.stringify(e.source_ids.map((id) => sources.get(id) ?? { id })),
        SOURCE_STATUS: e.source_status, ARTICLE_UPDATE_DATE: e.article_update_date ?? '', CHECKED_AT: e.checked_at,
        HISTORY_SCOPE: h.scope, STATUS: 'published',
      };
      rows.push({ sheet_row: rows.length + 2, ...Object.fromEntries(HEADERS.map((k) => [k, cells[k]])) });
    }
  }
  return rows;
}

export function historySnapshotProblems(snap, refs = references()) {
  if (!snap || snap.version !== 1 || !Array.isArray(snap.robots) || !snap.source) return ['snapshot shape is not version 1'];
  if (Number.isNaN(Date.parse(snap.exported_at))) return ['exported_at is not a date'];
  const rows = rowsOfSnapshot(snap);
  const problems = robotHistoryProblems(rows, { ...refs, exportedAt: snap.exported_at });
  const again = buildHistorySnapshot(rows, { exportedAt: snap.exported_at, present: snap.source.present });
  if (json(again) !== json(snap)) problems.push('snapshot differs from the one its own rows produce (hand edits or extra fields)');
  if (!snap.source.present && snap.robots.length) problems.push('history listed although the tab was absent');
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  const summary = (s) => `${s.counts.events} events for ${s.counts.robots} robot${s.counts.robots === 1 ? '' : 's'} (tab present: ${s.source.present ? 'yes' : 'no'})`;
  try {
    if (process.argv.includes('--check')) {
      const snap = readHistorySnapshot();
      if (!snap) throw new Error(`${HISTORY_FILE} is missing. Run --from <export> --exported-at <ISO>`);
      const problems = historySnapshotProblems(snap);
      if (problems.length) throw new Error(`${HISTORY_FILE} check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        const fresh = historyFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's ${TAB} differs from ${HISTORY_FILE}: run --from with this export.`);
      }
      console.log(`${HISTORY_FILE} is valid: ${summary(snap)}.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = historyFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/robots/', root), { recursive: true });
      writeFileSync(new URL(HISTORY_FILE, root), json(snap));
      console.log(`Wrote ${HISTORY_FILE}: ${summary(snap)}.`);
    } else {
      console.error('Usage: --from <export.json> --exported-at <ISO> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
