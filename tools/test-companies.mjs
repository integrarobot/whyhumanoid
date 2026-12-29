// Companies: one profile per company, roles from records only, product matches that prove manufacture, permanent URLs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { publicModel, companyDirectory, SITE } from './build-pages.mjs';
import { componentsCore } from './export-components.mjs';
import { FILTER_ROLES, PRODUCT_ROLES, productRole, isCompositeMaker, hasRole, INTEGRATOR_SCOPES, makerState, directoryData, makerCountry, providerCountry } from './company-roles.mjs';
import { readerLimits } from './companies-view.mjs';
import '../assets/companies-core.js';
import './company-studies/test.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const model = publicModel();
const dir = companyDirectory(model);
const core = globalThis.WHCompanies;
const raw = directoryData(dir, componentsCore());
const data = core.expand(raw);
const pathOf = (i) => dir.entries[i].c.path;
const find = (state) => data.companies.flatMap((c, i) => (core.match(c, data, { roles: [], ...state }) ? [pathOf(i)] : []));
const makers = (state) => find({ ...state, roles: ['component_maker'] });
const entry = (path) => { const e = dir.byPath.get(path); assert.ok(e, path); return e; };
const roles = (path) => entry(path).roles.map((r) => r.key);
const html = read('companies/index.html');
const doc = new JSDOM(html).window.document;

test('every published company address keeps its page and its canonical, once', () => {
  const links = JSON.parse(read('tools/permalinks.json')).companies;
  assert.equal(dir.entries.length, model.companies.length);
  assert.equal(new Set(dir.entries.map((e) => e.c.path)).size, model.companies.length);
  assert.ok(Object.keys(links).length >= model.companies.length);
  const sitemap = read('sitemap.xml');
  for (const { c } of dir.entries) {
    const page = read(`${c.path.slice(1)}index.html`);
    assert.equal((page.match(/<link rel="canonical"/g) ?? []).length, 1, c.path);
    assert.ok(page.includes(`<link rel="canonical" href="${SITE}${c.path}">`), c.path);
    assert.equal((page.match(/<h1[ >]/g) ?? []).length, 1, c.path);
    assert.ok(sitemap.includes(`<loc>${SITE}${c.path}</loc>`), c.path);
  }
});

test('product roles are a closed list and an unknown one stops the build', () => {
  const recorded = new Set(Object.values(model.cm.makers).flat().map((m) => m.role));
  for (const r of recorded) assert.ok(PRODUCT_ROLES[r], r);
  assert.throws(() => productRole('Probably the manufacturer'));
});

test('a joined maker label gives nobody a role', () => {
  assert.ok(isCompositeMaker('Dexterity, Fortna and Plus One Robotics'));
  assert.ok(!isCompositeMaker('Boston Dynamics'));
  assert.deepEqual(roles('/companies/dexterity-fortna-and-plus-one-robotics/'), ['group_label']);
  // A brand written with its legal name ("Makiina / AQL Robotics Oy") is a maker only through its own documented model.
  for (const e of dir.entries) if (isCompositeMaker(e.c.name) && !e.c.robotList?.length && !e.others.length) assert.ok(!hasRole(e.roles, 'robot_maker'), e.c.name);
});

test('a component maker is recorded as making at least one catalogued product', () => {
  for (const e of dir.entries) assert.equal(hasRole(e.roles, 'component_maker'), e.parts.some((p) => p.made), e.c.name);
});

test('integrators of any robot count, each with what is established about humanoids', () => {
  const expected = JSON.parse(read('data/integrators/atlas.json')).providers.filter((p) => (p.tags?.roles ?? []).includes('integration'));
  const got = dir.entries.filter((e) => hasRole(e.roles, 'integrator'));
  assert.equal(got.length, new Set(expected.map((p) => model.providerCompany.get(p.id)?.path)).size);
  for (const p of ['bumerania', 'amerevo', 'rh-bots']) { assert.ok(roles(`/companies/${p}/`).includes('integrator'), p); assert.equal(entry(`/companies/${p}/`).scope, 'unconfirmed'); assert.match(read(`companies/${p}/index.html`), /Humanoid scope not confirmed/); }
  assert.equal(entry('/companies/robotnik/').scope, 'other');
  assert.equal(INTEGRATOR_SCOPES.reduce((n, s) => n + dir.scopes[s.key], 0), got.length);
  for (const s of INTEGRATOR_SCOPES) { const hit = find({ scope: s.key }); assert.equal(hit.length, dir.scopes[s.key]); for (const p of hit) assert.equal(entry(p).c.integrator.status === 'humanoid', s.key === 'humanoid', p); }
  // Integrators that only Other Robots records have no profile here: the directory links them and creates none.
  const others = JSON.parse(read('data/other-robots/atlas.json')).providers.filter((p) => p.roles.includes('integrator'));
  for (const p of others) assert.ok(p.existing_integrator_url ? hasRole(entry(p.existing_integrator_url).roles, 'integrator') : doc.querySelector(`#reading a[href$="#${p.provider_id}"]`), p.name);
  for (const e of got) assert.ok(expected.some((p) => model.providerCompany.get(p.id)?.path === e.c.path), e.c.name);
});

test('named cases: several roles, designers and sellers kept apart from makers', () => {
  for (const r of ['component_maker', 'integrator', 'deployment_operator']) assert.ok(roles('/companies/schaeffler/').includes(r), r);
  assert.ok(roles('/companies/nabtesco/').includes('component_maker'));
  assert.ok(roles('/companies/realsense/').includes('component_maker'));
  const digit = (e) => e.parts.find((p) => p.id === 'CMP-TAC-003');
  const holders = dir.entries.filter(digit);
  assert.ok(holders.some((e) => /GelSight/.test(e.c.name)) && holders.some((e) => /Meta/.test(e.c.name)));
  for (const e of holders) assert.equal(digit(e).made, false, e.c.name);
});

test('with Component maker selected, a product code returns only the maker of that product', () => {
  assert.deepEqual(makers({ q: 'CMP-VIS-001' }), ['/companies/realsense/']);
  assert.deepEqual(makers({ q: 'CMP-TAC-003' }), []);
  for (const q of ['CMP-TAC-001', 'cmp tac 001', 'CMPTAC001']) assert.deepEqual(makers({ q }), ['/companies/gelsight-inc/'], q);
  const fagor = makers({ q: 'CMP-ENC-003' });
  assert.equal(fagor.length, 1); assert.match(fagor[0], /fagor/);
  for (const p of dir.products.keys()) assert.deepEqual(makers({ q: p }), dir.entries.filter((e) => e.parts.some((x) => x.id === p && x.made)).map((e) => e.c.path), p);
});

test('a company name never lends another of its products to the match', () => {
  assert.deepEqual(makers({ q: 'GelSight CMP-TAC-003' }), []);
  assert.deepEqual(makers({ q: 'Intel CMP-VIS-001' }), []);
  assert.deepEqual(makers({ q: 'GelSight CMP-TAC-001' }), ['/companies/gelsight-inc/']);
});

test('the family narrows the same product, by maker', () => {
  assert.deepEqual(makers({ q: 'Nabtesco', family: 'class:reducer' }), ['/companies/nabtesco/']);
  assert.deepEqual(makers({ q: 'Nabtesco', family: 'class:bearing' }), []);
  assert.deepEqual(makers({ q: 'CMP-VIS-001', family: 'class:reducer' }), []);
  for (const [family] of raw.families) assert.deepEqual(makers({ family }), dir.entries.filter((e) => e.parts.some((p) => p.made && p.product.family === family)).map((e) => e.c.path), family);
});

test('without a role filter every recorded association stays searchable', () => {
  assert.deepEqual(find({ q: 'CMP-VIS-001' }).sort(), ['/companies/intel/', '/companies/realsense/']);
  assert.equal(find({ q: 'CMP-TAC-003' }).length, 2);
  assert.equal(find({}).length, dir.entries.length);
});

test('roles combine as all of them, and the counts are those of the filters', () => {
  for (const r of FILTER_ROLES) assert.equal(find({ roles: [r.key] }).length, dir.count[r.key], r.key);
  const both = find({ roles: ['component_maker', 'integrator'] });
  assert.ok(both.includes('/companies/schaeffler/'));
  for (const p of both) assert.ok(hasRole(entry(p).roles, 'component_maker') && hasRole(entry(p).roles, 'integrator'));
  assert.ok(find({ q: 'NEO', roles: ['robot_maker'] }).includes('/companies/1x/'));
});

test('a country is one the record states', () => {
  assert.deepEqual([makerCountry(''), providerCountry(''), makerCountry('Listed country of origin: China'), providerCountry('Germany (pilot site)')], [[], [], [], []]);
  for (const e of dir.entries) for (const x of e.countries) assert.ok(x.name && x.basis, e.c.name);
  for (const c of raw.countries) for (const p of find({ country: c })) assert.ok(entry(p).countries.some((x) => x.name === c));
});

test('the directory reads without JavaScript and publishes the same data', () => {
  const rows = [...doc.querySelectorAll('#co-rows tr')];
  assert.deepEqual(rows.map((r) => r.querySelector('a').getAttribute('href')), dir.entries.map((e) => e.c.path));
  assert.ok(rows.every((r) => !r.hidden));
  assert.ok(doc.querySelector('#co-filter').hidden, 'filters appear only when they work');
  assert.deepEqual(JSON.parse(doc.querySelector('#co-data').textContent), JSON.parse(JSON.stringify(raw)));
  for (const r of FILTER_ROLES) assert.equal(doc.querySelector(`.co-counts a[href="/companies/?role=${r.key}"] b`).textContent, String(dir.count[r.key]));
  assert.equal(doc.querySelector('link[rel="canonical"]').href, `${SITE}/companies/`);
});

test('company, product and robot pages link each other from the same record', () => {
  for (const e of dir.entries.filter((x) => x.parts.length)) {
    const page = new JSDOM(read(`${e.c.path.slice(1)}index.html`)).window.document;
    for (const p of e.parts) {
      const href = `/components/${p.id.toLowerCase()}/`;
      assert.ok(page.querySelector(`#components a[href="${href}"]`), `${e.c.path} ${p.id}`);
      assert.ok(read(`${href.slice(1)}index.html`).includes(`href="${e.c.path}"`), `${p.id} ${e.c.path}`);
    }
  }
});

test('a robot appears under a component only with a published documentary relation', () => {
  const relations = JSON.parse(read('data/components/robot-relations.json'));
  const list = relations.relations ?? relations.rows ?? relations;
  const ids = new Set(list.map((r) => r.component_id));
  assert.ok(ids.size > 0);
  for (const e of dir.entries.filter((x) => x.parts.length)) {
    const page = new JSDOM(read(`${e.c.path.slice(1)}index.html`)).window.document;
    for (const li of page.querySelectorAll('#components .co-prod')) {
      const id = li.textContent.match(/CMP-[A-Z]{3}-\d{3}/)?.[0];
      if (li.querySelector('a[href^="/humanoids/"]')) assert.ok(ids.has(id), `${e.c.path} ${id}`);
    }
  }
});

test('home, Components and Integrators lead to Companies and keep their own entrances', () => {
  const home = new JSDOM(read('index.html')).window.document;
  const compare = home.querySelector('a[href="/humanoids/#compare"]');
  assert.equal(compare.nextElementSibling.getAttribute('href'), '/companies/');
  assert.ok(read('components/index.html').includes('href="/companies/?role=component_maker"'));
  assert.ok(read('integrators/index.html').includes('href="/companies/?role=integrator"'));
  for (const p of ['components', 'integrators']) { assert.ok(existsSync(new URL(`${p}/index.html`, root))); assert.ok(doc.querySelector(`a[href="/${p}/"]`)); }
});

test('a limitation left on the product page is announced, never dropped in silence', () => {
  assert.deepEqual(readerLimits('Peak is time limited; do not infer a certified drive.'), { text: 'Peak is time limited.', complete: false });
  assert.deepEqual(readerLimits('One. Two.'), { text: 'One. Two.', complete: true });
  const page = new JSDOM(read('companies/maxon/index.html')).window.document;
  assert.ok([...page.querySelectorAll('#components dd a')].some((a) => a.textContent === 'All limitations'));
});

test('an unconfirmed model is never described as a robot the company makes', () => {
  const planned = dir.entries.filter((e) => e.planned.length);
  assert.ok(planned.some((e) => e.c.path === '/companies/pokebot/'));
  for (const e of planned) {
    const page = read(`${e.c.path.slice(1)}index.html`);
    for (const rb of e.planned) assert.ok(!page.includes(`${e.c.name} makes ${rb.name}`), e.c.name);
    if (e.planned.length === e.c.robotList.length) { assert.ok(!hasRole(e.roles, 'robot_maker')); assert.doesNotMatch(page, / makes |humanoid robot maker|humanoid robots, facts/); }
  }
  assert.ok(!find({ roles: ['robot_maker'] }).includes('/companies/pokebot/'));
});

test('former makers, discontinued products and unclassified sources are told apart', () => {
  const page = read('companies/syntouch/index.html');
  assert.equal(entry('/companies/syntouch/').former, true);
  assert.equal(dir.former, dir.entries.filter((e) => e.former).length);
  assert.doesNotMatch(page, /Products it makes|· component maker|SynTouch: component maker/);
  assert.match(page, /Former component maker/); assert.match(page, /Discontinued products \(1\)/);
  const made = dir.entries.flatMap((e) => e.parts.filter((p) => p.made).map((p) => [e, p]));
  for (const [e, p] of made) {
    const primary = /(^|;\s*)manufacturer_/.test(p.product.evidence_scope ?? '');
    if (p.state === 'documented') assert.ok(primary && !/discontinued/i.test(p.product.status ?? '') && !p.past, `${e.c.name} ${p.id}`);
    if (!primary) {
      assert.notEqual(p.state, 'documented');
      const row = data.companies[dir.entries.indexOf(e)].products.find((x) => data.products[x.i].id === p.id);
      assert.match(row.role, /manufacturer source not classified/);
    }
  }
  assert.equal(makerState({ made: false }), null);
  for (const id of ['CMP-GRP-005', 'CMP-GRP-006', 'CMP-TAC-010']) assert.ok(made.some(([, p]) => p.id === id && p.state === 'discontinued'), id);
  assert.deepEqual(makers({ q: 'CMP-TAC-010' }), ['/companies/syntouch/']);
});
