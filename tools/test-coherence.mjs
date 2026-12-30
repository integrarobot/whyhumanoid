// Catalogue coherence across surfaces (node --no-warnings --test tools/test-coherence.mjs; in CI). The home page, the
// category pages, the public previews and the public projection must agree on the same canonical counts, with the
// legitimate differences labelled (Javier, 25 Nov 2026; reviewed by Codex).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { remainingSoftware, simulatorsAtlas } from './simulators-view.mjs';
import { publicCases } from '../server/src/public/cases.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const json = (p) => JSON.parse(read(p));
const home = read('index.html');
const index = json('data/preview/index.json');
const tab = (id) => index.tabs.find((t) => t.id === id);
// Match the category's link and count within its list item, independently of decorative SVGs or layout wrappers.
// Missing or duplicate entries still fail the canonical-count assertions below.
const categories = /<section\b[^>]*\bid="categories"[^>]*>([\s\S]*?)<\/section>/.exec(home)?.[1] ?? '';
const homeCount = (path) => {
  const href = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const link = new RegExp(`<a\\b[^>]*\\bhref="${href}"(?:\\s[^>]*)?>`);
  const entries = [...categories.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].filter((m) => link.test(m[1]));
  return entries.length === 1 ? Number(/<span\b[^>]*class="[^"]*\bmeta\b[^"]*"[^>]*>\s*<b>(\d+)<\/b>/.exec(entries[0][1])?.[1]) : NaN;
};

test('directory tabs: canonical counts match the relevant website projection', () => {
  assert.equal(homeCount('/simulators/'), simulatorsAtlas().simulators.length);
  for (const [id, path] of [['software', '/software/'], ['other-robots', '/other-robots/']]) {
    const t = tab(id);
    const entries = t.canonical_entries ?? t.entries_total;
    const projectedCount = id === 'software' ? remainingSoftware(json('data/software/atlas.json')).counts.entries : entries;
    assert.equal(homeCount(path), projectedCount, `${id} home entry`);
    assert.match(read(`${path.slice(1)}index.html`), new RegExp(`All ${projectedCount} entries`), `${id} page`);
    const rows = json(`data/preview/${id}.json`).rows;
    assert.equal(rows.length, t.entries_total);
    assert.equal(rows.filter((r) => r.canonical !== false).length, entries);
    // No header or section row survives as an entry, and no exact repeat (same address and name in one list).
    assert.ok(!rows.some((r) => /^(SOFTWARE|SIMULATORS?|NAME|URL|DESCRIPTION|EDUBOTS)$/.test(String(r.name).trim()) || /^url$/i.test(String(r.url ?? ''))), `${id}: a header row is listed`);
    const seen = new Set();
    for (const r of rows) { const k = `${r.list}|${String(r.url).toLowerCase().replace(/\/$/, '')}|${String(r.name).toLowerCase()}`; assert.ok(!seen.has(k), `${id}: repeated ${r.name}`); seen.add(k); }
    // Every reconciled row is accounted for: source entries = rows + excluded + merged.
    const rc = t.reconciliation;
    assert.equal(rc.source_entries, rc.rows + rc.excluded.length + rc.merged.length, `${id} reconciliation`);
    assert.equal(rc.rows, rows.length);
  }
  // The app counts the same canonical entries from the API's `entries` (hero, index, card and app agree: Codex, 25 Nov 2026).
  const src = /const countText = (\(data\) => \{[^\n]*\});/.exec(read('app/premium.js'))?.[1];
  assert.ok(src, 'app countText found');
  const countText = new Function(`return ${src}`)();
  const sw = tab('software');
  assert.equal(countText({ entries: sw.canonical_entries, total: sw.entries_total }), `${sw.canonical_entries} entries (${sw.entries_total} rows: ${sw.memberships} are the same entry in a second list)`);
  assert.equal(countText({ entries: tab('other-robots').entries_total, total: tab('other-robots').entries_total }), `${tab('other-robots').entries_total} entries`);
  assert.ok(json('data/preview/other-robots.json').rows.some((r) => r.name === 'Agile Robots' && /agile-robots\.com/.test(r.url)), 'the corrected Agile Robots identity');
});

test('Humanoids: robots, uncertain scope and software counted apart; reviewed labels quote their records', () => {
  const cat = json('data/humanoids-catalogue.json').records;
  const cls = json('tools/catalogue-classification.json').records;
  for (const c of cls) {
    const r = cat.find((x) => x.id === c.id);
    for (const e of c.excerpts) assert.ok(String(r[e.field]).includes(e.text), `${c.id} ${e.field}`);
  }
  const sw = cls.filter((c) => c.kind === 'software').length;
  const unc = cls.filter((c) => c.kind === 'uncertain').length;
  assert.equal(homeCount('/humanoids/'), cat.length - sw - unc);
  assert.match(home, new RegExp(`identified humanoid models from ${cat.length} records${unc ? ` · ${unc} of uncertain scope` : ''}${sw ? ` · ${sw} software models listed apart` : ''} · Free`));
  const data = JSON.parse(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/.exec(home)[1]);
  assert.equal(data.models.find((m) => m.id === 132).mob, 'Wheeled', 'PokeBot: its record says wheeled and rejects the bipedal form');
  assert.ok(!JSON.stringify(cat).includes('consider moving'), 'no editor instruction in the public catalogue');
  const chart = json('data/evolution/charts.json').charts[0];
  assert.equal(chart.coverage.total, cat.length - sw - unc, 'the chart denominator excludes software and uncertain entries');
});

test('Humanoids: the full current tab, historical ids kept, moved records keep a labelled page and leave the counts', () => {
  const doc = json('data/humanoids-catalogue.json');
  const ids = doc.records.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  assert.equal(doc.records.find((r) => r.id === 134)?.Robot, 'Darwin-0', 'Darwin keeps 134');
  const identity = json('tools/humanoids-identity.json');
  for (const r of identity.renamed) assert.equal(doc.records.find((x) => x.id === r.id)?.Robot, r.to.Robot, `renamed ${r.id} keeps its id`);
  for (const mv of identity.moved) {
    assert.ok(!ids.includes(mv.id), `${mv.id} is no longer counted`);
    assert.ok(doc.moved.some((x) => x.id === mv.id), `${mv.id} is listed as moved`);
    const dir = readdirSync(new URL('humanoids/', root)).find((d) => d.endsWith(`-${mv.id}`));
    assert.ok(dir, `${mv.id} keeps its historical address`);
    const html = read(`humanoids/${dir}/index.html`);
    assert.match(html, new RegExp(`Reclassified as ${mv.to.label}`), `${mv.id} page says where it went`);
    assert.doesNotMatch(html, /hidden tab|sheet row|\brow \d|workbook moved|Humanoids reclassified/i, `${mv.id}: no internal spreadsheet operations on the page`);
    assert.ok(!('evidence' in doc.moved.find((x) => x.id === mv.id)), `${mv.id}: review evidence stays out of the public catalogue`);
  }
  for (const id of Object.keys(json('tools/robot-presentation.json').robots)) assert.ok(ids.includes(Number(id)), `presentation override ${id} still applies`);
  // Release dates on the chart: only a model release or unveiling; anything else is excluded with its reason.
  const chart = json('data/evolution/charts.json').charts[0];
  const reasons = chart.coverage.excluded.map((x) => x.reason).join(' | ');
  assert.doesNotMatch(reasons, /Darwin Darwin-0/);
  assert.ok(chart.columns.find((c) => c.key === '2026')?.items.includes('Darwin Darwin-0'), 'Darwin-0 now uses its maker’s dated public introduction; future deployments stay separate');
  assert.ok(chart.columns.find((c) => c.key === '2026')?.items.includes('HIRO Industries Origin'), 'Origin now uses its dated public robot announcement; future delivery stays separate');
  assert.ok(chart.columns.find((c) => c.key === '2013')?.items.includes('InMoov InMoov'), 'InMoov now uses its documented humanoid presentation, not the 2012 hand-project start');
  assert.equal(chart.coverage.excluded.reduce((n, x) => n + x.count, 0) + chart.coverage.included, chart.coverage.total);
});

test('Deployments: the home projection and the section show the same current status; undated cases apart; countries clean', () => {
  const proj = json('data/public/projection.json');
  const cases = publicCases(json('data/preview/deployments.json').rows);
  const tally = (xs) => xs.reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});
  assert.deepEqual(tally(proj.cases.map((c) => c.stage)), tally(cases.map((c) => c.status.key)));
  assert.equal(proj.cases.filter((c) => c.dated === false).length, cases.filter((c) => !c.status.dated).length);
  assert.equal(json('data/preview/deployments.json').rows.length, proj.totals.records, 'every claim row kept');
  for (const c of cases) for (const x of c.countries) assert.doesNotMatch(x, /[();]|^multiple$|not disclosed|partner/i, `${c.slug}: "${x}" is not a country`);
  for (const c of proj.cases) for (const x of c.countries) assert.doesNotMatch(x, /[();]/);
  const korea = cases.find((c) => c.slug === 'persona-hdhyundai-shipyards');
  assert.deepEqual(korea.countries, []);
  assert.ok(korea.country_notes.some((n) => /partner country; deployment site not confirmed/.test(n)), 'the original note is kept');
  // A tie-break is said next to the status, never hidden.
  const page = read('deployments/index.html');
  for (const c of cases.filter((x) => x.status.tie)) assert.match(page, new RegExp(`id="${c.slug}"[\\s\\S]*?the most advanced is shown`), c.slug);
});

test('old addresses still answer: renamed or merged entries redirect', () => {
  for (const [file, to] of [['other-robots/agilex-2/index.html', '/other-robots/agile-robots/'], ['companies/hexagon-2/index.html', '/companies/hexagon/'], ['companies/shenzhen-dobot-technology-corp/index.html', '/companies/dobot/']]) {
    assert.ok(existsSync(new URL(file, root)), file);
    assert.match(read(file), new RegExp(`is now at <a href="${to}"`), file);
  }
});

test('freshness: every category card names its own date and kind; no blanket export date', () => {
  const fresh = [...home.matchAll(/<span class="meta fresh">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.equal(fresh.length, 10);
  assert.ok(fresh.every((f) => /^(latest source note|data snapshot of|originals checked) \d{1,2} [A-Z][a-z]{2} \d{4}$/.test(f)), fresh.join(' | '));
  assert.ok(!/Humanoids free · exported/.test(home));
  const reportCount = json('data/reports/atlas.json').reports.length;
  assert.ok(home.includes(`<b>${reportCount}</b> external report editions in the Research library · 1 Why Humanoid? analysis listed separately`));
});

// Countries (27 Nov 2026): the Humanoids country filter counts countries, not localities, with the same reading as the
// search tags; the recorded Country value, locality included, stays in each record; unknown stays unknown.
test('the Humanoids country facet is the shared country reading; localities stay in the recorded value', async () => {
  const { countryNames } = await import('../server/src/search/vocabulary.js');
  const catalogue = json('data/humanoids-catalogue.json');
  const facets = new Map();
  for (const x of home.match(/"id":\d+,"row":\d+,[^]*?"c":\[[^\]]*\]/g) ?? []) {
    const id = Number(/"id":(\d+)/.exec(x)[1]);
    facets.set(id, JSON.parse(/"c":(\[[^\]]*\])/.exec(x)[1]));
  }
  assert.ok(facets.size > 200, `facets read for ${facets.size} records`);
  const names = new Set([...facets.values()].flat());
  assert.ok([...names].every((n) => !/[()]/.test(n)), `no locality in a country: ${[...names].filter((n) => /[()]/.test(n))}`);
  for (const r of catalogue.records) {
    if (!facets.has(r.id)) continue;
    assert.deepEqual(facets.get(r.id), countryNames(r.Country), `record ${r.id} "${r.Country}"`);
  }
  const beijing = catalogue.records.find((r) => r.Country === 'China (Beijing)');
  assert.deepEqual(facets.get(beijing.id), ['China']);
  assert.ok(home.includes('China (Beijing)'), 'the recorded value, locality included, is still in the record');
  const undisclosed = catalogue.records.find((r) => r.Country === 'Not disclosed');
  assert.deepEqual(facets.get(undisclosed.id), [], 'unknown stays unknown');
  const claimed = catalogue.records.find((r) => /claimed/.test(r.Country ?? ''));
  assert.deepEqual(facets.get(claimed.id), [], 'a claimed location is not a recorded country');
  const vesoma = catalogue.records.find((r) => /Germany.*Cyprus/i.test(r.Country ?? ''));
  assert.ok(vesoma && facets.get(vesoma.id).includes('Cyprus'));
  assert.equal(names.size, 23, [...names].sort().join(', '));
});

// Method (27 Nov 2026): E0-E5 have no documented definition; they are not presented as a quality scale anywhere public.
test('Method names E0-E5 as undefined legacy codes, never as a scale; no public page ranks by them', () => {
  const method = read('method/index.html');
  assert.match(method, /No definition of these codes exists in the research workbook or in the project's documentation, so they are not a quality scale/);
  assert.match(method, /a code implies no confidence and no independent verification/);
  assert.doesNotMatch(method, /an evidence level\.|metric, evidence level, verification label/);
  assert.doesNotMatch(read('app/premium.js'), /Evidence level \$\{/);
  assert.match(read('app/premium.js'), /legacy evidence code \(undefined, not a quality rank\)/);
});

// Every country named in the public data is read by the shared country reading (27 Nov 2026): none is silently dropped
// from the tags and filters of the web, the app and the agents.
test('no country in the public data is unknown to the shared reading', async () => {
  const { tagsFor } = await import('../server/src/search/vocabulary.js');
  const unmapped = [];
  for (const id of ['deployments', 'stocks', 'integrators', 'entities']) for (const r of json(`data/preview/${id}.json`).rows) tagsFor(id, r, unmapped);
  for (const r of json('data/humanoids-catalogue.json').records) tagsFor('humanoids', r, unmapped);
  assert.deepEqual([...new Set(unmapped.filter(([k]) => k === 'country').map(([, v]) => v))], []);
});

// Other Robots entity types (27 Nov 2026, plan ops/coherence/other-robots-entity-types-2026-11-27.json): moved entries
// are gone from Other Robots, the software ones are in the first Software block, and every former address redirects.
test('moved Other Robots entries redirect to where they now live; software moves are listed in Software', () => {
  const moves = json('tools/other-robots-moves.json').moves;
  const other = json('data/preview/other-robots.json').rows;
  const software = json('data/preview/software.json').rows;
  const registry = json('tools/permalinks.json').other_robots;
  const host = (u) => new URL(u).hostname.replace(/^www\./, '');
  assert.equal(Object.keys(moves).length, 8);
  for (const [key, m] of Object.entries(moves)) {
    const h = key.split('|')[1];
    assert.ok(!other.some((r) => r.list === 'other_robot' && host(r.url) === h), `${key} is no longer in Other Robots`);
    if (m.to === '/software/') assert.ok(software.some((r) => host(r.url) === h && r.group === null), `${key} is in the first Software block`);
    for (const slug of registry[key]) assert.match(read(`other-robots/${slug}/index.html`), new RegExp(`url=${m.to.replace(/\//g, '\\/')}`), `/other-robots/${slug}/ redirects to ${m.to}`);
    assert.ok(existsSync(new URL(`${m.to.slice(1)}index.html`, root)), `${m.to} exists`);
  }
  for (const name of ['Robonomics', 'Mujin', 'Eka']) assert.equal(software.filter((r) => r.name === name).length, 1, `${name} once in Software`);
  assert.equal(software.filter((r) => /rtr\.ai|intrinsic\.ai/.test(r.url)).length, 2, 'Realtime and Intrinsic once each in Software, not duplicated');
});

test('robot-first catalogue: cards, profiles and sources agree, family evidence never increases a model count', () => {
  const robots = json('data/robot-deployments.json').robots;
  const source = new Map(json('data/preview/deployments.json').rows.map(({ _row, ...r }) => [r.record_id, r]));
  assert.equal(robots.length, json('data/humanoids-catalogue.json').records.length);
  assert.equal(new Set(robots.map(r => r.id)).size, robots.length);
  const links = Array.from(home.matchAll(/<a class="rf-open" href="([^"]+)"/g), m => m[1]);
  const digit=robots.find(r=>r.id===6);
  assert.equal(digit.name,'Digit 5');
  const expected=robots.filter(r => r.identified).map(r=>r===digit && r.family_cases.length ? {...r,path:r.path+'#rf-family',n:r.cases.length+r.family_cases.length} : {...r,n:r.cases.length});
  assert.deepEqual([...links].sort(),expected.map(r=>r.path).sort());
  const counts=Array.from(home.matchAll(/class="rf-card" [^>]*data-count="(\d+)"/g),m=>Number(m[1]));
  assert.deepEqual(counts,expected.map(r=>r.n).sort((a,b)=>b-a));
  assert.deepEqual(counts,links.map(path=>expected.find(r=>r.path===path).n));
  if(digit.family_cases.length){
    const family=read(digit.path.slice(1)+'index.html').split('id="rf-family"')[1].split('</section>')[0];
    assert.equal((family.match(/class="fc-card"/g)??[]).length,digit.family_cases.length+digit.cases.length);
    for(const c of [...digit.family_cases,...digit.cases])assert.ok(family.includes(`href="${c.path}"`),c.id);
  }
  let last = Infinity;
  for (const r of robots) {
    const page = read(r.path.slice(1) + 'index.html');
    assert.ok(r.cases.length <= last, r.name);
    last = r.cases.length;
    const all = [...r.cases, ...r.family_cases];
    assert.equal(new Set(all.map(c => c.id)).size, all.length, r.name);
    const field = page.split('id="field-cases"')[1]?.split('</section>')[0];
    assert.ok(field, r.name);
    assert.equal((field.match(/class="fc-card"/g) ?? []).length, last, r.name);
    assert.equal(r.evidence.operation, r.cases.filter(c => c.rows.some(s => s.operational_status === 'operational')).length);
    for (const c of all) {
      assert.ok(c.rows.length > 0 && page.includes(`href="${c.path}"`), c.id);
      assert.equal(field.includes(`href="${c.path}"`), r.cases.includes(c), c.id);
      for (const row of c.rows) {
        assert.equal(row.deployment_id, c.id);
        assert.deepEqual(row, source.get(row.record_id), row.record_id);
      }
    }
    for (const section of ['rf-spec','company','rf-operate','rf-links','sources-checks','verification']) assert.ok(page.includes(`id="${section}"`), r.name + ' ' + section);
    for (const path of ['robot-deployment-report','industrial-diversification','planner']) assert.ok(page.includes(`href="/${path}/"`), r.name + ' ' + path);
  }
});

test('source notes preserve the initial review, dates of events and the scope of field checks', async () => {
  const { RULES } = await import('./build-site.mjs');
  const first = '2026-10-29 | Funding pending; Inherited specifications not revalidated';
  const base = RULES.chk(first);
  const check = RULES.chk([first, '2026-12-23 | Updated: Software | https://example.com/2027-01-30',
    '2026-12-03 | Introduction-date review | 2027-02-01', '2027-02-01 | Event date | Demonstration',
    '2027-02-30 | Invalid day', 'Announced on 2028-01-01'].join('\n'));
  assert.equal(check.date, '2026-10-29');
  assert.equal(check.latestNote, '2026-12-23');
  for (const key of ['funding','specs','statements','website']) assert.deepEqual(check[key], base[key]);
  assert.equal(RULES.chk('Checked 2026-12-23').date, '2026-12-23');
  assert.equal(RULES.chk('https://example.com/; checked 2026-12-14.').date, '2026-12-14');
  assert.equal(RULES.chk('https://example.com/2026-12-01').latestNote, null);
  assert.equal(RULES.chk(null).date, null);
  assert.equal(RULES.chk('No initial date\n2026-12-23 | Updated: price').date, null);
});

test('each catalogue entry shows its own initial review and most recent dated source note', async () => {
  const { RULES } = await import('./build-site.mjs');
  const rows = json('data/humanoids-catalogue.json').records;
  const paths = json('data/pages.json').robots;
  const embedded = JSON.parse(/id="data">([^]*?)<\/script>/.exec(home)[1]);
  const cards = JSON.parse(/data-reviews='([^']+)'/.exec(home)[1].replaceAll('&quot;', '"'));
  assert.equal(Object.keys(cards).length, embedded.homeFeatured.length);
  const dates = [];
  for (const row of rows) {
    const source = row['Sources / checked'] || '';
    const stamps = [...source.matchAll(/^\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(?!event date\b)\S/gim)].map(m => m[1]);
    const initial = /^(\d{4}-\d{2}-\d{2})\s*\|/.exec(source)?.[1] ??
      /(?:^|; )checked (\d{4}-\d{2}-\d{2})\.?$/im.exec(source.split('\n')[0])?.[1] ?? null;
    const latest = [...stamps, initial].filter(Boolean).sort().at(-1) ?? null;
    const card = RULES.chk(source);
    if (embedded.homeFeatured.some(m => m.id === row.id)) assert.deepEqual(cards[row.id], { date: initial, latestNote: latest });
    assert.deepEqual([card.date, card.latestNote], [initial, latest], String(row.id));
    const page = read(paths[row.id].slice(1) + 'index.html');
    for (const [label, value] of [['Initial review',initial],['Latest dated source note',latest]]) {
      if (value) assert.ok(page.includes(`<dt>${label}</dt><dd>${value}</dd>`), row.id + ' ' + label);
    }
    const citations = [...page.matchAll(/<textarea class="cite-text"[^>]*>([^]*?)<\/textarea>/g)].map(m => m[1]);
    assert.equal(citations.length, 2, String(row.id));
    for (const citation of citations) {
      if (initial) assert.ok(citation.includes('Initial record review ' + initial), String(row.id));
      if (latest && latest !== initial) assert.ok(citation.includes('Latest dated source note ' + latest + ' (may cover one field)'), String(row.id));
      assert.ok(citation.includes('snapshot exported ' + embedded.snapshot.slice(0, 10)), String(row.id));
    }
    if (latest) dates.push(latest);
  }
  const last = dates.sort().at(-1);
  assert.ok(home.includes(`Source note <time datetime="${last}">`));
  assert.doesNotMatch(home,/data-visit-count|data-(?:public-)?metric="(?:visits|subscribers|completed-reports)"/);
});
