#!/usr/bin/env node
// Import reviewed funding events into the Humanoid Funding Tracker (data/investment/funding-events.json). The input is
// the reviewer's evidence table, either JSON in the canonical shape ({issuers, events}, or a bare array of events whose
// issuers are already published) or a CSV with the fixed headers of ops/investment/funding-tracker.md, one row per event.
// Events merge by event_id: a new id is added, an identical one is left alone (re-running an import changes nothing),
// and a changed existing id is refused unless --accept-change is given. The merged dataset is validated in full, with
// every internal path checked against the pages of this checkout, before anything is written.
//   node tools/funding-import.mjs <input.csv|input.json> [--dry-run] [--accept-change] [--target <file>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FUNDING_FILE, canonicalEvent, fundingProblems, isDate, serializeFunding, sitePathExists } from './funding-tracker.mjs';

const root = new URL('../', import.meta.url);
const SOURCE_COLS = (n) => ['url', 'publisher', 'published_on', 'locator', 'title'].map((k) => `source${n}_${k}`);
export const CSV_HEADERS = [
  'event_id', 'issuer_id', 'issuer_name', 'issuer_company_path', 'issuer_catalogue_path',
  'announced_on', 'closed_on', 'date_precision', 'date_basis', 'milestones',
  'event_type', 'stage_label', 'status',
  'amount', 'currency', 'amount_qualifier', 'amount_basis', 'amount_text', 'rollup_key', 'counts_in_primary_cash',
  'valuation_amount', 'valuation_currency', 'valuation_basis', 'valuation_text',
  'lead_investors', 'participant_investors',
  ...SOURCE_COLS(1), ...SOURCE_COLS(2), ...SOURCE_COLS(3),
  'notes', 'related_paths', 'reviewed_on',
];
// The one optional column: investors the sources name without saying whether they led or participated.
export const CSV_OPTIONAL = ['investors_role_not_stated'];

// RFC 4180: quoted fields, doubled quotes, CRLF or LF, a leading byte-order mark.
export function parseCsv(textIn) {
  const t = textIn.replace(/^﻿/, '');
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { field += '"'; i += 1; } else if (c === '"') q = false; else field += c;
    } else if (c === '"' && field === '') q = true;
    else if (c === ',') { row.push(field); field = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (q) throw new Error('CSV: unterminated quoted field');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

const cell = (v) => { const s = (v ?? '').trim(); return s === '' ? null : s; };
const list = (v) => (cell(v) ?? '').split(';').map((s) => s.trim()).filter(Boolean);
function number(v, where) {
  const s = cell(v);
  if (s === null) return null;
  if (!/^\d+(?:\.\d+)?$/.test(s)) throw new Error(`${where}: "${s}" is not a plain number in units (no separators, symbols or suffixes such as m or bn)`);
  return Number(s);
}
function bool(v, where) {
  const s = (cell(v) ?? '').toLowerCase();
  if (s === 'true') return true;
  if (s === 'false') return false;
  throw new Error(`${where}: counts_in_primary_cash must be true or false`);
}

// CSV rows to {issuers, events} in the canonical shape (validation happens on the merged dataset).
export function csvToInput(textIn) {
  const [head, ...rows] = parseCsv(textIn);
  if (!head) throw new Error('CSV: no header row');
  const cols = head.map((h) => h.trim());
  const dup = cols.filter((h, i) => cols.indexOf(h) !== i);
  const missing = CSV_HEADERS.filter((h) => !cols.includes(h));
  const unknown = cols.filter((h) => !CSV_HEADERS.includes(h) && !CSV_OPTIONAL.includes(h));
  if (dup.length || missing.length || unknown.length) throw new Error(`CSV headers: ${[dup.length && `repeated ${dup.join(', ')}`, missing.length && `missing ${missing.join(', ')}`, unknown.length && `unknown ${unknown.join(', ')}`].filter(Boolean).join('; ')}`);
  const issuers = {};
  const events = rows.map((r, i) => {
    if (r.length !== cols.length) throw new Error(`CSV row ${i + 2}: ${r.length} cells for ${cols.length} headers`);
    const g = Object.fromEntries(cols.map((h, k) => [h, r[k]]));
    const where = `CSV row ${i + 2}${cell(g.event_id) ? ` (${cell(g.event_id)})` : ''}`;
    const id = cell(g.issuer_id);
    const issuer = { name: cell(g.issuer_name), company_path: cell(g.issuer_company_path), catalogue_path: cell(g.issuer_catalogue_path) };
    if (id) {
      if (issuers[id] && JSON.stringify(issuers[id]) !== JSON.stringify(issuer)) throw new Error(`${where}: issuer ${id} differs from an earlier row`);
      issuers[id] = issuer;
    }
    const valuation = ['valuation_amount', 'valuation_currency', 'valuation_basis', 'valuation_text'].every((k) => cell(g[k]) === null) ? null
      : { amount: number(g.valuation_amount, `${where} valuation_amount`), currency: cell(g.valuation_currency), basis: cell(g.valuation_basis), text: cell(g.valuation_text) };
    const sources = [1, 2, 3].flatMap((n) => {
      const [url, publisher, published_on, locator, title] = SOURCE_COLS(n).map((k) => cell(g[k]));
      return [url, publisher, published_on, locator, title].every((v) => v === null) ? [] : [{ url, publisher, published_on, locator, title }];
    });
    const milestones = list(g.milestones).map((m) => {
      const [date, date_precision, ...label] = m.split('|');
      if (!label.length) throw new Error(`${where}: a milestone is date|precision|label`);
      return { label: label.join('|').trim(), date: date.trim(), date_precision: date_precision.trim() };
    });
    return canonicalEvent({
      event_id: cell(g.event_id), issuer_id: id, announced_on: cell(g.announced_on), closed_on: cell(g.closed_on), date_precision: cell(g.date_precision), date_basis: cell(g.date_basis), milestones,
      event_type: cell(g.event_type), stage_label: cell(g.stage_label), status: cell(g.status),
      amount: number(g.amount, `${where} amount`), currency: cell(g.currency), amount_qualifier: cell(g.amount_qualifier), amount_basis: cell(g.amount_basis), amount_text: cell(g.amount_text),
      rollup_key: cell(g.rollup_key), counts_in_primary_cash: bool(g.counts_in_primary_cash, where), valuation,
      investors: [...list(g.lead_investors).map((name) => ({ name, role: 'lead' })), ...list(g.participant_investors).map((name) => ({ name, role: 'participant' })), ...list(g.investors_role_not_stated).map((name) => ({ name, role: null }))],
      sources, notes: cell(g.notes), related_paths: list(g.related_paths), reviewed_on: cell(g.reviewed_on),
    });
  });
  return { issuers, events };
}

export function readInput(file) {
  const raw = readFileSync(file, 'utf8');
  if (/\.csv$/i.test(file)) return csvToInput(raw);
  const j = JSON.parse(raw);
  if (Array.isArray(j)) return { issuers: {}, events: j };
  const extra = Object.keys(j).filter((k) => !['issuers', 'events'].includes(k));
  if (extra.length || !Array.isArray(j.events)) throw new Error(`JSON input: an array of events or {issuers, events}${extra.length ? `; unknown field ${extra.join(', ')}` : ''}`);
  return { issuers: j.issuers ?? {}, events: j.events };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Merge by issuer_id and event_id; returns the merged dataset and what changed. Throws on a change without acceptChange.
export function mergeFunding(current, input, { acceptChange = false } = {}) {
  const report = { added: [], unchanged: [], changed: [], issuersAdded: [], issuersChanged: [] };
  const issuers = { ...current.issuers };
  for (const [id, iss] of Object.entries(input.issuers ?? {})) {
    const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
    if (!issuers[id]) { issuers[id] = iss; report.issuersAdded.push(id); } else if (!same(sorted(issuers[id]), sorted(iss))) { issuers[id] = iss; report.issuersChanged.push(id); }
  }
  const byId = new Map(current.events.map((e) => [e.event_id, e]));
  const seen = new Set();
  for (const e of input.events) {
    if (seen.has(e.event_id)) throw new Error(`input repeats event_id ${e.event_id}`);
    seen.add(e.event_id);
    const was = byId.get(e.event_id);
    if (!was) report.added.push(e.event_id);
    else if (same(canonicalEvent(was), canonicalEvent(e))) { report.unchanged.push(e.event_id); continue; } else report.changed.push(e.event_id);
    byId.set(e.event_id, e);
  }
  if (!acceptChange && (report.changed.length || report.issuersChanged.length)) {
    throw new Error(`refused: existing records would change (${[...report.issuersChanged.map((i) => `issuer ${i}`), ...report.changed].join(', ')}). Re-run with --accept-change after review.`);
  }
  const events = [...byId.values()];
  const dates = events.map((e) => e.reviewed_on).filter(isDate).sort();
  const latest = dates.at(-1) ?? null;
  const reviewed_on = current.reviewed_on && (!latest || current.reviewed_on > latest) ? current.reviewed_on : latest;
  return { dataset: { ...current, reviewed_on, issuers, events }, report };
}

export function importFunding({ input, target, acceptChange = false, dryRun = false, pathExists = sitePathExists() }) {
  const current = JSON.parse(readFileSync(target, 'utf8'));
  const { dataset, report } = mergeFunding(current, readInput(input), { acceptChange });
  const problems = fundingProblems(dataset, { pathExists });
  if (problems.length) throw new Error(`the merged dataset is invalid; nothing written:\n- ${problems.join('\n- ')}`);
  const out = serializeFunding(dataset);
  const before = readFileSync(target, 'utf8');
  const write = !dryRun && out !== before;
  if (write) writeFileSync(target, out);
  return { report, dataset, written: write, unchangedFile: out === before };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const arg = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
  const input = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--target');
  if (!input) { console.error('usage: node tools/funding-import.mjs <input.csv|input.json> [--dry-run] [--accept-change] [--target <file>]'); process.exit(2); }
  const target = arg('--target') ? resolve(arg('--target')) : fileURLToPath(new URL(FUNDING_FILE, root));
  try {
    const { report, dataset, written, unchangedFile } = importFunding({ input: resolve(input), target, acceptChange: args.includes('--accept-change'), dryRun: args.includes('--dry-run') });
    const n = (a) => a.length;
    console.log(`${args.includes('--dry-run') ? 'Dry run' : 'Import'}: ${n(report.added)} added, ${n(report.unchanged)} unchanged, ${n(report.changed)} changed; issuers ${n(report.issuersAdded)} added, ${n(report.issuersChanged)} changed. Dataset: ${dataset.events.length} events, ${Object.keys(dataset.issuers).length} issuers, ${dataset.events.filter((e) => e.counts_in_primary_cash).length} counted, reviewed ${dataset.reviewed_on ?? 'not yet'}.`);
    console.log(written ? `Wrote ${target}` : unchangedFile ? 'No change to the file.' : `Nothing written (dry run): ${target} would change.`);
  } catch (err) { console.error(`Funding import failed: ${err.message}`); process.exit(1); }
}
