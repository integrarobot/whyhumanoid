import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { publication } from './publication.mjs';
import { publicCases, REVIEW_LABELS } from '../server/src/public/cases.js';
import { publicText } from '../server/src/public/text.js';
import { currentStatus, sourceStart } from '../server/src/public/status.js';
import { statusKey } from '../server/src/public/projection.js';
import { textProblems } from './check-public-text.mjs';
import { deploymentOperationCases } from './deployments-view.mjs';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const release = publication();
const home = read('index.html');
function metricProblems(html) {
  const dom = new JSDOM(html);
  const problems = [];
  for (const el of dom.window.document.querySelectorAll('[data-metric], [data-public-metric]')) {
    const key = el.dataset.metric ?? el.dataset.publicMetric;
    if (!(key in release.counts)) continue;
    const value = Number(el.querySelector('b')?.textContent.replaceAll(',', ''));
    if (value !== release.counts[key]) problems.push(`${key}: ${value} != ${release.counts[key]}`);
  }
  dom.window.close();
  return problems;
}
test('one release pins the public inputs; every annotated metric agrees, including repeated counters', () => {
  assert.deepEqual(JSON.parse(read('data/public/release.json')), release.manifest);
  assert.deepEqual(metricProblems(home), []);
  assert.ok(metricProblems(home.replace(`id="h-n">${release.counts.humanoids}`, `id="h-n">${release.counts.humanoids + 1}`)).length, 'a conflicting counter must block publication');
  const embedded = JSON.parse(/id="data">([^]*?)<\/script>/.exec(home)[1]);
  assert.deepEqual(embedded.publication, release.manifest);
  assert.deepEqual(embedded.introductions, release.introductions);
  const page = new JSDOM(home);
  assert.equal(page.window.document.querySelector('#r-n').textContent, String(release.counts.humanoids), 'the initial HTML also has the canonical count');
  assert.doesNotMatch(page.window.document.querySelector('.readouts').textContent, /\d+de /);
  page.window.close();
  assert.equal(embedded.categoryNavigation.length, 11);
  assert.ok(embedded.categoryNavigation.every((c) => c.count === release.counts[c.id]));
  assert.ok(!embedded.categoryNavigation.some((c) => /entities|data-space|container-handling|task-evaluations/.test(c.id)));
});
test('historical chart ends at the identical latest-source status; no dated case counted as undated', () => {
  const final = release.evolution.charts.find((c) => c.id === 'deployments').columns.at(-1);
  assert.deepEqual(final.segments, release.manifest.deployments.status);
  assert.equal(final.value, release.manifest.deployments.dated_cases);
  assert.match(read('method/index.html'), /uses the same latest-dated-source rule/);
  assert.doesNotMatch(read('method/index.html'), /follows a different rule on purpose/);
  assert.equal(final.value + release.manifest.deployments.undated_cases, release.counts.deployments);
});
test('homepage operation figures link to the exact public cases at the same cutoff', () => {
  const { rows, snapshot } = JSON.parse(read('data/preview/deployments.json'));
  const cases = publicCases(rows);
  const cutoff = snapshot.slice(0, 10);
  const categories = [
    ['latest-operation-cases', cases.filter((c) => c.status.dated && c.status.key === 'op')],
    ['manufacturer-declared-operation-cases', cases.filter((c) => {
      const dated = c.public_records.filter((r) => sourceStart(r.publication_date) && sourceStart(r.publication_date) <= cutoff);
      return dated.length && currentStatus(dated, (r) => statusKey(r.operational_status)).record.operational_status === 'vendor_claimed_operational';
    })],
    ['highest-operation-cases', cases.filter((c) => c.public_records.some((r) => {
      const start = sourceStart(r.publication_date);
      return r.operational_status === 'operational' && start && start <= cutoff;
    }))],
  ];
  const front = new JSDOM(home);
  const page = new JSDOM(read('deployments/index.html'));
  const card = front.window.document.querySelector('.deployment-operation');
  const categoryCard = page.window.document.querySelector('.deployment-operation');
  assert.equal(card.querySelector('time').dateTime, cutoff);
  assert.equal(categories[0][1].length, release.manifest.deployments.status.op);
  for (const [id, members] of categories) {
    const ticket = card.querySelector(`a[href="/deployments/#${id}"]`);
    const section = page.window.document.getElementById(id).parentElement;
    assert.equal(Number(ticket.querySelector('strong').textContent.replaceAll(',', '')), members.length);
    assert.equal(Number(categoryCard.querySelector(`a[href="/deployments/#${id}"] strong`).textContent.replaceAll(',', '')), members.length);
    assert.equal(section.querySelector('time').dateTime, cutoff);
    assert.deepEqual([...section.querySelectorAll('li > a')].map((a) => a.getAttribute('href')).sort(),
      members.map((c) => `/deployments/${c.slug}/`).sort());
  }
  const declared = page.window.document.getElementById('manufacturer-declared-operation-cases').parentElement;
  assert.match(declared.textContent, /not independent confirmation/);
  assert.ok([...declared.querySelectorAll('li > .dim')].every((el) => el.textContent.startsWith('Manufacturer-declared operation')));
  assert.ok([...declared.querySelectorAll('li > .dim a')].every((el) => /^https?:/.test(el.href)), 'each declaration keeps its source');
  front.window.close();
  page.window.close();
});

test('operation metrics separate earlier operation from later announcements and ignore undated or future reports', () => {
  const records = [
    ['previous', 'operational', '2026-08'], ['previous', 'planned', '2026-09-10'],
    ['latest', 'operational', '2026-10'], ['latest', 'operational', '2026-10-10'],
    ['unknown', 'operational', ''], ['invalid', 'operational', '2026-02-30'],
    ['future', 'operational', '2026-10-16'], ['vendor', 'vendor_claimed_operational', '2026-10-10'],
  ].map(([deployment_id, operational_status, publication_date], i) => ({
    deployment_id, operational_status, publication_date, record_id: `fixture_${i}`,
  }));
  const result = deploymentOperationCases(publicCases(records), '2026-10-15T00:00:00Z');
  assert.equal(result.dated, 3);
  assert.deepEqual(result.latest.map((x) => x.deployment.id), ['latest']);
  assert.deepEqual(result.highest.map((x) => x.deployment.id), ['previous', 'latest']);
  assert.deepEqual(result.vendor.map((x) => x.deployment.id), ['vendor']);
  assert.equal(result.highest[0].latest.key, 'ann');
  assert.equal(result.highest[0].evidence.publication_date, '2026-08');
});

test('manufacturer declarations follow the latest source, stay separate from operation and exclude undated or future claims', () => {
  const records = [
    ['vendor', 'vendor_claimed_operational', '2026-10-10'],
    ['earlier', 'vendor_claimed_operational', '2026-09-01'], ['earlier', 'planned', '2026-10-10'],
    ['later', 'operational', '2026-09-01'], ['later', 'vendor_claimed_operational', '2026-10-10'],
    ['confirmed', 'vendor_claimed_operational', '2026-10-10'], ['confirmed', 'operational', '2026-10-10'],
    ['unknown', 'vendor_claimed_operational', ''], ['invalid', 'vendor_claimed_operational', '2026-02-30'],
    ['future', 'vendor_claimed_operational', '2026-10-16'],
  ].map(([deployment_id, operational_status, publication_date], i) => ({
    deployment_id, operational_status, publication_date, record_id: `fx_vendor_${i}`,
  }));
  const result = deploymentOperationCases(publicCases(records), '2026-10-15T00:00:00Z');
  assert.deepEqual(result.latest.map((x) => x.deployment.id), ['confirmed']);
  assert.deepEqual(result.vendor.map((x) => x.deployment.id), ['vendor', 'later']);
  assert.deepEqual(result.highest.map((x) => x.deployment.id), ['later', 'confirmed']);
  assert.ok(result.vendor.every((x) => !result.latest.some((y) => y.deployment.id === x.deployment.id)));
});

test('all evidence records remain under their case, with public fields only and distinct source wording', () => {
  const original = JSON.parse(read('data/preview/deployments.json')).rows;
  const cases = publicCases(original);
  assert.equal(cases.reduce((n,c) => n + c.public_records.length,0), original.length);
  assert.deepEqual(cases.flatMap((c) => c.record_ids).sort(), original.map((r) => r.record_id).sort());
  assert.equal(REVIEW_LABELS.customer_confirmed, 'Reported by the customer or operator');
  const synthetic = publicCases([{ record_id: 'fx_public', deployment_id: 'fx_case', operational_status: 'planned', publication_date: '2026-11-01', verification_status: 'customer_confirmed', claim_text: 'PRIVATE' }])[0];
  assert.ok(!('claim_text' in synthetic.public_records[0]));
  const page = new JSDOM(read('deployments/index.html'));
  assert.equal(page.window.document.querySelectorAll('#dcs > .dc').length, cases.length);
  assert.equal(page.window.document.querySelectorAll('#dcs .dc-records > ol > li').length, original.length);
  assert.equal(page.window.document.querySelectorAll('#dcs > .dc[data-status="op"]').length, release.manifest.deployments.status.op);
  assert.equal(page.window.document.querySelectorAll('#dcs > .dc[data-status="undated"]').length, release.manifest.deployments.undated_cases);
  page.window.close();
});
test('editorial instructions fail the guard; reviewed wording retains uncertainty and safety advice', () => {
  for (const text of ['Do not record as raised', 'Not identified in supplied excerpt', 'No URL in the sheet', 'Legacy payload claim', '70de 218', 'sin datos']) assert.ok(textProblems(text).length, text);
  const funding = publicText('RMB 1,000–1,500M under negotiation. Do not record as raised or add to totals.');
  assert.match(funding, /under negotiation/);
  assert.deepEqual(textProblems(funding), []);
  assert.equal(publicText('Not identified in supplied excerpt'), null);
  assert.equal(publicText('Use trained operators. An emergency stop may cause collapse.'), 'Use trained operators. An emergency stop may cause collapse.');
  assert.deepEqual(textProblems('Manufacturer specification sheet; Do not enter the robot work area.'), []);
});
test('NEO conversions retain original units without implying centimetre or gram precision', () => {
  const neo = JSON.parse(read('data/humanoids-catalogue.json')).records.find((r) => r.id === 1);
  assert.match(neo['Height (cm)'], /~168.*5 ft 6 in/);
  assert.match(neo['Weight (kg)'], /~30.*66 lb/);
});
