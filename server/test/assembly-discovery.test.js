// Agent discovery of Kepler's published assembly demonstration (18 Dec 2026) and stable case IDs on /other-robots/cases/.
// Real search over the generated company documents; no synthetic Kepler evidence except where a malformed document is
// the point of the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup } from './helpers.js';
import { search } from '../src/search/index.js';
import { companySearchDocuments, keplerAssemblyEvidence, publicModel } from '../../tools/build-pages.mjs';
import { otherRobotsModel, renderCasesPage, renderFamily, renderModelProfile } from '../../tools/other-robots-view.mjs';

const root = new URL('../../', import.meta.url);
const model = publicModel();
const kepler = model.companies.find((c) => c.path === '/companies/kepler/');
const evidence = keplerAssemblyEvidence(kepler);
const documents = companySearchDocuments(model);
// The same documents without the assembly fields: the behaviour before this change.
const before = documents.map(({ assembly_evidence, assembly_haystack, ...rest }) => rest);
const FIELDS = ['title', 'note', 'video_url', 'section', 'site_note'];
const QUERIES = ['Kepler Astra', 'Kepler Astra cycle time', 'Astra Kepler', 'Kepler Astra tiempo de ciclo', 'Kepler'];
const keplerResult = (r) => r.results.find((x) => x.category === 'companies' && x.link === '/companies/kepler/');

test('the evidence is exactly the published section of /companies/kepler/ and adds no attribution', () => {
  assert(evidence, 'Kepler assembly evidence is published');
  assert.deepEqual(Object.keys(evidence), FIELDS);
  assert.equal(evidence.section, '/companies/kepler/#assembly-demonstration');
  assert.match(evidence.video_url, /^https:\/\/www\.linkedin\.com\/posts\/.*7539259030532370432/);
  for (const phrase of ['GPT-6.3 Astra', '8 seconds', 'A person still supplies rings', 'workstation also changed', 'did not identify the exact robot version']) assert(evidence.note.includes(phrase), phrase);
  const html = readFileSync(new URL('companies/kepler/index.html', root), 'utf8');
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const section = `<section id="assembly-demonstration"><h2>${esc(evidence.title)}</h2>\n<p>${esc(evidence.note)}</p>\n<p class="meta"><a href="${esc(evidence.video_url)}" rel="noopener noreferrer">Watch the Kepler Robotics demonstration ↗</a> · ${esc(evidence.site_note)}</p></section>`;
  assert(html.includes(section), 'the refactored renderer reproduces the published section byte for byte');
  const text = JSON.stringify(evidence);
  assert.doesNotMatch(text, /SAIC|GM\b|deploy|in operation|production line|Forerunner|K2|\/humanoids\//i);
  for (const c of model.companies) if (c !== kepler) assert.equal(keplerAssemblyEvidence(c), null, c.path);
  assert.equal(keplerAssemblyEvidence({ path: '/companies/kepler/', robotList: [] }), null);
  assert.equal(keplerAssemblyEvidence(undefined), null);
});

test('only the Kepler search document carries the assembly fields', () => {
  const carriers = documents.filter((d) => 'assembly_evidence' in d || 'assembly_haystack' in d);
  assert.deepEqual(carriers.map((d) => d.link), ['/companies/kepler/']);
  assert.deepEqual(carriers[0].assembly_evidence, evidence);
  const k = before.find((d) => d.link === '/companies/kepler/');
  assert.doesNotMatch(k.haystack, / astra /, 'the profile haystack itself is unchanged');
});

test('Kepler Astra queries find Kepler with the full verified note, video and section link, in both scopes', async () => {
  const { db } = await setup();
  for (const scope of ['preview', 'full']) for (const q of QUERIES) {
    const r = await search(db, { scope, q, companyDocuments: documents });
    const hit = keplerResult(r);
    assert(hit, `${scope}: ${q}`);
    assert.deepEqual(hit.assembly_evidence, evidence, `${scope}: ${q}`);
    assert.deepEqual(Object.keys(hit.assembly_evidence), FIELDS);
    assert(!('assembly_haystack' in hit) && !('haystack' in hit) && !('names' in hit), 'no document pass-through');
    assert.equal(r.results.filter((x) => x.link === '/companies/kepler/').length, 1);
    for (const other of r.results.filter((x) => x !== hit)) assert(!('assembly_evidence' in other), other.link);
  }
});

test('before this change the Astra queries had no company match; the simple Kepler query is otherwise unchanged', async () => {
  const { db } = await setup();
  for (const q of QUERIES.slice(0, 4)) assert.equal(keplerResult(await search(db, { scope: 'preview', q, companyDocuments: before })), undefined, q);
  for (const scope of ['preview', 'full']) {
    const now = await search(db, { scope, q: 'Kepler', companyDocuments: documents });
    const was = await search(db, { scope, q: 'Kepler', companyDocuments: before });
    delete keplerResult(now).assembly_evidence;
    delete keplerResult(now).assembly_scope;
    assert.deepEqual(now, was, scope);
  }
});

test('aliases and the note are bounded: queries that do not name Kepler, and other profiles, are unchanged', async () => {
  const { db } = await setup();
  const unrelated = ['Astra', 'GPT-6.3 Astra', 'cycle time', 'tiempo de ciclo', 'assembly', 'rings', 'workstation', 'OmniTac', 'IRSI', 'Unitree', 'NVIDIA', 'Figure', 'Agility', 'SAIC-GM', 'saic gm assembly', 'humanoid', 'automotive', ''];
  for (const scope of ['preview', 'full']) for (const q of unrelated) {
    const now = await search(db, { scope, q, companyDocuments: documents });
    assert.deepEqual(now, await search(db, { scope, q, companyDocuments: before }), `${scope}: ${q}`);
    assert(!now.results.some((x) => 'assembly_evidence' in x), `${scope}: ${q}`);
  }
  // Category, tag and pagination filters still apply to the matched company.
  assert.equal(keplerResult(await search(db, { scope: 'preview', q: 'Kepler Astra', category: 'stocks', companyDocuments: documents })), undefined);
  assert.equal(keplerResult(await search(db, { scope: 'preview', q: 'Kepler Astra', tags: 'hq:germany', companyDocuments: documents })), undefined);
  // A query word the published text does not contain still excludes Kepler.
  assert.equal(keplerResult(await search(db, { scope: 'preview', q: 'Kepler Astra zebrafish', companyDocuments: documents })), undefined);
});

test('a malformed or foreign assembly field is never served', async () => {
  const { db } = await setup();
  const k = documents.find((d) => d.link === '/companies/kepler/');
  const variants = [
    { ...k, assembly_evidence: { ...evidence, video_url: 'http://example.com/video' } },
    { ...k, assembly_evidence: { ...evidence, section: '/companies/other/#assembly-demonstration' } },
    { ...k, assembly_evidence: { ...evidence, note: '' } },
    { ...k, assembly_haystack: undefined },
    { ...k, dataset: 'humanoids' },
  ];
  for (const doc of variants) {
    const r = await search(db, { scope: 'preview', q: 'Kepler Astra', companyDocuments: [doc] });
    assert(!r.results.some((x) => 'assembly_evidence' in x));
  }
  // Extra properties on the stored object are dropped: only the five public fields leave the server.
  const extra = { ...k, assembly_evidence: { ...evidence, private_note: 'never served', robot_id: 215 } };
  const hit = keplerResult(await search(db, { scope: 'preview', q: 'Kepler Astra', companyDocuments: [extra] }));
  assert.deepEqual(hit.assembly_evidence, evidence);
});

test('HTTP returns the same compact evidence', async () => {
  const ctx = await setup({ companyDocuments: documents });
  const response = await ctx.call('GET', `/v1/search?q=${encodeURIComponent('Kepler Astra cycle time')}`);
  assert.equal(response.status, 200);
  assert.deepEqual(keplerResult(await response.json()).assembly_evidence, evidence);
});

test('full cards of /other-robots/cases/ show the stable case ID as plain text; compact and family cards do not', () => {
  const atlas = JSON.parse(readFileSync(new URL('data/other-robots/atlas.json', root), 'utf8'));
  const m = otherRobotsModel(atlas);
  assert(m.cases.length);
  const page = renderCasesPage(m);
  const cards = [...page.matchAll(/<li class="orx-case" id="([^"]+)"[\s\S]*?<\/li>(?=\s*(?:<li class="orx-case"|<\/ul>))/g)];
  assert.equal(cards.length, m.cases.length);
  for (const [card, id] of cards) {
    const shown = [...card.matchAll(/<dt>Case ID<\/dt><dd><code class="orx-case-id" translate="no">([^<]+)<\/code><\/dd>/g)];
    assert.equal(shown.length, 1, id);
    assert.equal(shown[0][1], id);
    const c = m.cases.find((x) => x.case_id === id);
    // Links, dates and the full body are kept, and the ID is not a link.
    if (c.reported_date) assert.match(card, /reported /, id);
    assert.match(card, /In Deployments: Other robots<\/a>/, id);
    assert.doesNotMatch(card, /<a [^>]*>[^<]*<code class="orx-case-id"/, id);
    assert.doesNotMatch(card, /class="orx-more"/, 'cases page cards stay full');
  }
  for (const f of m.families) assert.doesNotMatch(renderFamily(m, f), /orx-case-id|<dt>Case ID/, f.id);
  for (const x of m.models.filter((x) => m.casesOfModel(x.model_id).length)) assert.doesNotMatch(renderModelProfile(m, x), /orx-case-id|<dt>Case ID/, x.model_id);
});
