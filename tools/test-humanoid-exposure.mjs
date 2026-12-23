// Documented Humanoid Exposure (Javier, 3 Dec 2026): the reviewed reading, its validator, the section on the 16 company
// profiles and the comparator summary on /investment/.
//   node --no-warnings --test tools/test-humanoid-exposure.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { EXPOSURE_SECURITIES, NOT_DISCLOSED, ROLES, STAGE_GROUPS, exposureIndex, exposureProblems, exposureSummary, readExposure } from './humanoid-exposure.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const x = readExposure();
const ix = exposureIndex(x);
const desk = JSON.parse(read('data/investment/desk.json'));
const deskKeys = new Set(desk.securities.map((s) => s.key));
const SLUGS = { 'NASDAQ:AGLT': 'agility-robotics', 'ETR:SHA0': 'schaeffler', 'NASDAQ:TSLA': 'tesla', 'HKG:9880': 'ubtech', 'NASDAQ:NVDA': 'nvidia', 'KRX:005380': 'hyundai-motor', 'STO:HEXA-B': 'hexagon', 'NYSE:GXO': 'gxo', 'NYSE:JBL': 'jabil', 'NASDAQ:GOOGL': 'alphabet', 'NYSE:DE': 'deere-and-co', 'NYSE:XPEV': 'xpeng', 'SHA:688836': 'unitree', 'ETR:SIE': 'siemens', 'HKG:1810': 'xiaomi', 'BIT:STMMI': 'stmicro' };
const section = (html) => {
  const at = html.indexOf('<section id="humanoid-exposure"');
  return at < 0 ? '' : html.slice(at, html.indexOf('</section>', at) + 10);
};
const inlineSummary = (html) => JSON.parse(html.match(/<script type="application\/json" id="inv-exposure">([^<]*)<\/script>/)[1]);
// Operational figures left out at review (3 Dec 2026): fleet and tote counts and the planned unit count.
const OMITTED = [/100,000/, /three Digit/i, /1,000 planned/, /at least 1,000/];

test('data: exactly the 16 reviewed securities with their slugs, 22 relationships, 21 sources, reviewed 2026-12-18', () => {
  assert.deepEqual(exposureProblems(x), []);
  assert.deepEqual(Object.keys(x.securities), EXPOSURE_SECURITIES);
  assert.deepEqual(Object.fromEntries(Object.entries(x.securities).map(([k, s]) => [k, s.slug])), SLUGS);
  for (const k of EXPOSURE_SECURITIES) assert.ok(deskKeys.has(k), `${k} is a listed security of the desk`);
  assert.equal(x.relationships.length, 22);
  assert.deepEqual(x.relationships.map((r) => r.id), Array.from({ length: 22 }, (_, i) => i + 1));
  assert.deepEqual(x.sources.map((s) => s.key), 'ABCDEFGHIJKLMNOPQRSTU'.split(''));
  assert.equal(x.reviewed_on, '2026-12-18');
  assert.deepEqual(Object.values(x.securities).map((s) => s.relationships.length), [2, 3, 1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1, 2]);
  assert.deepEqual([...new Set(x.relationships.map((r) => r.role))].sort(), [...ROLES].sort(), 'every role of the vocabulary is used');
});

test('data: every source key resolves to a dated https source, and every source is cited', () => {
  const cited = new Set();
  for (const r of x.relationships) for (const k of r.sources) {
    const s = ix.src.get(k);
    assert.ok(s, `relationship ${r.id}: ${k}`);
    assert.match(s.url, /^https:\/\//);
    assert.match(s.date, /^\d{4}-\d{2}-\d{2}$/);
    cited.add(k);
  }
  assert.equal(cited.size, 21);
  assert.deepEqual(x.relationships.find((r) => r.id === 3).sources, ['B', 'C']);
  assert.deepEqual(x.relationships.find((r) => r.id === 17).sources, ['O', 'P']);
});

test('data: disclosed figures kept with their caveats; operational counts left out', () => {
  const r = (id) => x.relationships[id - 1];
  assert.match(r(2).economic_scope, /US\$300m in multi-year conditional orders/);
  assert.match(r(2).limits, /not revenue/);
  assert.match(r(3).economic_scope, /US\$10m/);
  assert.match(r(7).economic_scope, /RMB 590\.299m, 46\.5% of group revenue/);
  assert.match(r(7).limits, /portfolio figure including services, not Walker only/);
  for (const id of [15, 16]) { assert.match(r(id).economic_scope, /^Apptronik's full Series A-X round is US\$520m; this is not \w+'s individual investment\.$/); assert.match(r(id).limits, /undisclosed/); }
  assert.match(r(4).counterparty, /^Digit robots at US plants/);
  assert.match(r(10).stage, /planned rollout through 2032/);
  assert.match(r(11).stage, /further sites planned for 2027/);
  const raw = read('data/investment/humanoid-exposure.json');
  for (const p of OMITTED) assert.doesNotMatch(raw, p);
  assert.deepEqual(x.relationships.filter((y) => y.economic_scope === null).map((y) => y.id), [1, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 17, 18, 19, 20, 21, 22]);
});

test('validator: rejects extra fields, unresolved sources, http URLs and wrong counts', () => {
  const bad = (f) => { const y = structuredClone(x); f(y); return exposureProblems(y); };
  assert.ok(bad((y) => { y.relationships[0].score = 3; }).some((p) => /fields must be exactly/.test(p)));
  assert.ok(bad((y) => { y.extra = 1; }).some((p) => /top-level fields/.test(p)));
  assert.ok(bad((y) => { y.relationships[0].sources = ['Z']; }).some((p) => /source Z does not resolve/.test(p)));
  assert.ok(bad((y) => { y.sources[0].url = 'http://www.sec.gov/'; }).some((p) => /https URL/.test(p)));
  assert.ok(bad((y) => { y.sources[0].url = 'https://user:pw@example.com/'; }).some((p) => /https URL/.test(p)));
  assert.ok(bad((y) => { y.relationships.pop(); }).some((p) => /22 relationships required/.test(p)));
  assert.ok(bad((y) => { delete y.securities['NYSE:DE']; }).some((p) => /securities must be exactly/.test(p)));
  assert.ok(bad((y) => { y.relationships[0].role = 'partner'; }).some((p) => /outside the vocabulary/.test(p)));
  assert.ok(bad((y) => { y.relationships[0].stage_group = 'verified'; }).some((p) => /outside the vocabulary/.test(p)));
  assert.ok(bad((y) => { y.reviewed_on = '2026-12-04'; }).some((p) => /reviewed_on/.test(p)));
});

test('profiles: each of the 16 has the section with one card per relationship, dated sources and the reported-status note', () => {
  for (const [key, slug] of Object.entries(SLUGS)) {
    const html = read(`companies/${slug}/index.html`);
    const sec = section(html);
    const rels = ix.of(key);
    assert.ok(sec, `${slug}: section`);
    assert.match(sec, /<h2 id="humanoid-exposure-h">Documented Humanoid Exposure <span class="dim">\(\d+\)<\/span><\/h2>/, slug);
    assert.match(sec, /Statuses are as reported by the cited sources: not verified, no score\./, slug);
    assert.equal((sec.match(/<li class="thesis exp" id="humanoid-exposure-\d+">/g) ?? []).length, rels.length, `${slug}: cards`);
    assert.match(html, new RegExp(`<a href="#humanoid-exposure">Humanoid exposure \\(${rels.length}\\)</a>`), `${slug}: jump link`);
    for (const r of rels) {
      const card = sec.slice(sec.indexOf(`id="humanoid-exposure-${r.id}"`), sec.indexOf('</li>', sec.indexOf(`id="humanoid-exposure-${r.id}"`)));
      assert.ok(card.includes(`<span class="pill">${r.role.charAt(0).toUpperCase()}${r.role.slice(1)}</span>`), `${slug} ${r.id}: role`);
      assert.ok(card.includes(STAGE_GROUPS[r.stage_group]), `${slug} ${r.id}: stage group`);
      for (const k of r.sources) {
        const s = ix.src.get(k);
        assert.ok(card.includes(`<a href="${s.url.replace(/&/g, '&amp;')}" rel="noopener noreferrer">`), `${slug} ${r.id}: source ${k} linked`);
        assert.ok(card.includes(s.date), `${slug} ${r.id}: source ${k} dated`);
        if (s.locator) assert.ok(card.includes(s.locator.replace(/&/g, '&amp;')), `${slug} ${r.id}: source ${k} locator`);
      }
      if (r.economic_scope === null) assert.ok(card.includes(`<dt>Disclosed economic scope</dt><dd><span class="na">${NOT_DISCLOSED}</span></dd>`), `${slug} ${r.id}: not disclosed`);
      else assert.ok(!card.includes(NOT_DISCLOSED), `${slug} ${r.id}: a disclosed scope is shown`);
    }
    for (const p of OMITTED) assert.doesNotMatch(sec, p, `${slug}: omitted figure`);
    assert.doesNotMatch(sec, /<script|score:|rating/i, `${slug}: static, no score`);
  }
  assert.match(read('companies/agility-robotics/index.html'), /US\$300m in multi-year conditional orders/);
  assert.equal(NOT_DISCLOSED, 'not disclosed in the cited source');
});

test('profiles: no other company page carries the section', () => {
  const pages = readdirSync(new URL('companies/', root)).filter((s) => existsSync(new URL(`companies/${s}/index.html`, root)) && read(`companies/${s}/index.html`).includes('id="humanoid-exposure"'));
  assert.deepEqual(pages.sort(), Object.values(SLUGS).sort());
});

test('comparator: the inline summary is the reviewed reading, with role and stage per relationship and the profile anchor', () => {
  const html = read('investment/index.html');
  const sum = inlineSummary(html);
  assert.deepEqual(sum, exposureSummary(x));
  assert.deepEqual(Object.keys(sum.securities), EXPOSURE_SECURITIES);
  for (const [key, s] of Object.entries(sum.securities)) {
    assert.equal(s.href, `/companies/${SLUGS[key]}/#humanoid-exposure`);
    assert.ok(html.includes(`data-key="${key}"`), `${key} is in the directory the comparator reads`);
    assert.equal(s.items.length, x.securities[key].relationships.length);
  }
  assert.deepEqual(sum.securities['NASDAQ:AGLT'].items.map((i) => i.slice(0, 2)), [['Manufacturer', 'commercial operation reported'], ['Manufacturer', 'conditional orders reported']]);
  assert.deepEqual(sum.securities['NYSE:JBL'].items.map((i) => i.slice(0, 2)), [['Manufacturing partner', 'planned/announced'], ['Customer/operator', 'planned/announced']]);
  // Each item carries the disclosed economic scope and stated limits of its relationship, unchanged; null stays null.
  const line = (key, n) => sum.securities[key].items[n].slice(2, 4).filter(Boolean).join(' ');
  assert.match(line('HKG:9880', 0), /H1 2026 .*full-size embodied intelligent humanoid robot products and services: RMB 590\.299m, 46\.5% of group revenue\..*portfolio figure including services, not Walker only/);
  assert.match(line('ETR:SHA0', 0), /US\$10m, put in by Schaeffler Invest USA in Nov 2024\. No stake percentage\./);
  assert.match(line('NASDAQ:AGLT', 1), /US\$300m in multi-year conditional orders.*These are not revenue/);
  for (const key of ['NASDAQ:GOOGL', 'NYSE:DE']) {
    const inv = sum.securities[key].items.find((i) => i[0] === 'Investor');
    assert.match(inv[2], /^Apptronik's full Series A-X round is US\$520m; this is not (Google|Deere)'s individual investment\.$/, key);
    assert.match(inv[3], /undisclosed/, key);
  }
  assert.deepEqual(sum.securities['NYSE:GXO'].items[0].slice(2), [null, 'No contract value or savings.', 11]);
  for (const [key, sec] of Object.entries(sum.securities)) {
    assert.deepEqual(sec.items.map((i) => i[4]), x.securities[key].relationships, `${key}: card ids`);
    for (const i of sec.items) assert.ok(read(`companies/${SLUGS[key]}/index.html`).includes(`id="humanoid-exposure-${i[4]}"`), `${key}: card ${i[4]} exists`);
  }
  assert.equal(Object.values(sum.securities).flatMap((s) => s.items).filter((i) => i[2] === null).length, 17);
  assert.match(read('assets/investment.js'), /'not disclosed in the cited source\.'/);
  assert.match(html, /Documented humanoid exposure: reviewed for 16 of the 278 companies as of 2026-12-18/);
  const block = html.match(/<script type="application\/json" id="inv-exposure">[^<]*<\/script>/)[0];
  for (const p of OMITTED) assert.doesNotMatch(block, p);
  const js = read('assets/investment.js');
  assert.match(js, /'Not yet reviewed'/);
  assert.match(js, /getElementById\('inv-exposure'\)/);
  assert.doesNotMatch(js, /innerHTML/);
});
