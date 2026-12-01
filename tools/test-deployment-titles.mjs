// Deployments case pages: one distinct document title per case (SEO, 1 Dec 2026). Every case page keeps its permanent
// address (tools/permalinks.json), has its own <title>, og:title and meta description, one H1, and builds its title only
// from the public values of its own rows (server/src/access/fields.js, as published in data/preview/deployments.json).
// Run: node --no-warnings --test tools/test-deployment-titles.mjs   (no dependencies; CI runs it with build-pages --check)

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DEPLOYMENTS_PUBLIC } from '../server/src/access/fields.js';
import { publicCases } from '../server/src/public/cases.js';
import { caseTitles, casePath } from './deployments-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const preview = JSON.parse(read('data/preview/deployments.json'));
const cases = publicCases(preview.rows);
const permalinks = JSON.parse(read('tools/permalinks.json')).deployments;
const SUFFIX = ' · Why Humanoid?';
const unescape = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const pages = new Map(cases.map((c) => {
  const html = read(`${casePath(c).slice(1)}index.html`);
  const one = (re) => { const m = html.match(re); return m ? unescape(m[1]) : null; };
  return [c.slug, {
    html,
    title: one(/<title>([^<]*)<\/title>/),
    og: one(/<meta property="og:title" content="([^"]*)">/),
    description: one(/<meta name="description" content="([^"]*)">/),
    h1: (html.match(/<h1[\s>]/g) ?? []).length,
  }];
}));
const dupes = (xs) => xs.filter((x, i) => xs.indexOf(x) !== i);

test('every case keeps its permanent address and has a built page', () => {
  assert.equal(cases.length, Object.keys(permalinks).length, 'cases and registered addresses differ in number');
  assert.equal(cases.length, 138, 'the published snapshot holds 138 cases');
  for (const c of cases) {
    assert.deepEqual(permalinks[c.id]?.[0], c.slug, `${c.id}: address changed`);
    assert.ok(existsSync(new URL(`${casePath(c).slice(1)}index.html`, root)), `${casePath(c)}: page missing`);
  }
});

test('titles, og:title and descriptions are distinct across all case pages', () => {
  const all = [...pages.values()];
  assert.deepEqual(dupes(all.map((p) => p.title)), [], 'duplicate <title>');
  assert.deepEqual(dupes(all.map((p) => p.og)), [], 'duplicate og:title');
  assert.deepEqual(dupes(all.map((p) => p.description)), [], 'duplicate meta description');
  const titles = caseTitles(cases);
  for (const [slug, p] of pages) {
    assert.equal(p.title, `${titles.get(slug)}${SUFFIX}`, `${slug}: title is not the build of its public summary`);
    assert.equal(p.og, p.title, `${slug}: og:title differs from <title>`);
    assert.ok(!/robot deployment case · /.test(p.title), `${slug}: generic title`);
    assert.ok(p.description.startsWith(titles.get(slug).slice(0, 60)), `${slug}: description does not lead with the case title`);
  }
});

test('each case page has exactly one H1', () => {
  for (const [slug, p] of pages) assert.equal(p.h1, 1, `${slug}: ${p.h1} H1 elements`);
});

// The words a title may use besides the public values of its own rows: the pattern and the status labels.
const CONNECTORS = new Set('at and more case reported to in operation pilot testing or demonstration announced claimed by the vendor status unresolved robot deployment robots several countries country not disclosed source dates recorded an organisation'.split(' '));
const words = (s) => String(s).toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? [];

test('titles use only public values of the case\'s own rows', () => {
  // _row is the export's row position, not a sheet value; it never reaches a title.
  for (const r of preview.rows) for (const k of Object.keys(r)) assert.ok(k === '_row' || DEPLOYMENTS_PUBLIC.includes(k), `preview row ${r.record_id}: ${k} is not public`);
  const titles = caseTitles(cases);
  let fallbacks = 0;
  for (const c of cases) {
    let t = titles.get(c.slug);
    // The last resort when no public value separates two cases: the case id, as in its address.
    if (t.endsWith(`, case ${c.slug}`)) { fallbacks += 1; t = t.slice(0, -`, case ${c.slug}`.length); }
    const rows = preview.rows.filter((r) => c.record_ids.includes(r.record_id));
    const own = new Set(words(rows.map((r) => DEPLOYMENTS_PUBLIC.map((f) => r[f] ?? '').join(' ')).join(' ')));
    for (const w of words(t)) assert.ok(own.has(w) || CONNECTORS.has(w) || /^\d+$/.test(w), `${c.slug}: "${w}" is not a public value of the case`);
  }
  assert.ok(fallbacks <= 2, `${fallbacks} titles fall back to the case id`);
});

// Synthetic cases (in memory): paid values never reach a title, a clash is separated by the first differing public
// value, and two cases that no public value separates fall back to their case ids.
test('synthetic: clashes are separated by public values only', () => {
  const MARK = 'PRIVATE_FIXTURE';
  const row = (id, dep, o) => ({
    record_id: id, deployment_id: dep, organization_id: 'org_x', organization_name: 'Example Org', organization_role: 'customer_operator',
    manufacturer: 'Example Robotics', robot_model: 'Strider', sector: 'logistics', country: 'Germany', task_category: 'material_handling',
    operational_status: 'pilot', verification_status: 'vendor_reported', source_url: `https://news.example.com/${id}`, source_publisher: 'Example News',
    publication_date: '2025-03-01', site_name: `${MARK}_SITE`, task_description: `${MARK}_TASK`, claim_text: `${MARK}_CLAIM`, ...o,
  });
  const cs = publicCases([
    row('r1', 'fx_case_alpha', {}), row('r2', 'fx_case_beta', { country: 'France' }),
    row('r3', 'fx_case_gamma', { operational_status: 'planned' }), row('r4', 'fx_case_delta', { operational_status: 'planned' }),
    row('r5', 'fx_case_eps', { robot_model: 'Other' }),
  ]);
  const t = caseTitles(cs);
  assert.equal(t.get('fx-case-alpha'), 'Example Robotics Strider at Example Org: pilot, Germany');
  assert.equal(t.get('fx-case-beta'), 'Example Robotics Strider at Example Org: pilot, France');
  assert.equal(t.get('fx-case-gamma'), 'Example Robotics Strider at Example Org: announced, case fx-case-gamma');
  assert.equal(t.get('fx-case-delta'), 'Example Robotics Strider at Example Org: announced, case fx-case-delta');
  assert.equal(t.get('fx-case-eps'), 'Example Robotics Other at Example Org: pilot');
  assert.equal(new Set(t.values()).size, cs.length);
  assert.ok(![...t.values()].some((x) => x.includes(MARK)));
});
