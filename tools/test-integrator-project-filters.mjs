#!/usr/bin/env node
// Integrators project site and stage filters (23 Dec 2026). Run:
//   node --no-warnings --test tools/test-integrator-project-filters.mjs
// Covers: reading the countries of a project dossier (unknown and "not published" give none; "A and B" gives two),
// the same-dossier rule (country and stage must hold for one dossier, never across two), the rendered form, cards and
// links on the committed atlas, the wording that keeps project site, service coverage and location apart, and that the
// comparison of up to three and the services table are untouched. Renders in memory; writes nothing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COMPARE_CRITERIA, countrySlug, dossierCountries, projectSites, projectFilterOptions, projectTokens, providerDossiers,
  renderIntegratorsCategory, tokensMatch,
} from './integrators-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const atlas = JSON.parse(read('data/integrators/atlas.json'));
const companyPath = (id) => `/companies/${id.replace(/^int_/, '').replace(/_/g, '-')}/`;
const html = renderIntegratorsCategory(atlas, { companyPath, casePath: () => null, index: 4, total: 11, badgeHtml: '' });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const cardOf = (id) => {
  const start = html.indexOf(`<li class="ip" id=`, html.indexOf(`data-id="${id}"`) - 200);
  return html.slice(start, html.indexOf('\n</li>', html.indexOf('class="ip-links"', start)) + 6);
};

test('dossier countries: as stated, split on "and", none when unknown or not published', () => {
  assert.deepEqual(dossierCountries({ country: 'Spain', unknown: [] }), [{ id: 'spain', label: 'Spain' }]);
  assert.deepEqual(dossierCountries({ country: 'Hungary and Germany', unknown: [] }).map((c) => c.id), ['hungary', 'germany']);
  assert.deepEqual(dossierCountries({ country: 'France; Spain, Portugal', unknown: [] }).map((c) => c.id), ['france', 'spain', 'portugal']);
  assert.deepEqual(dossierCountries({ country: 'Bosnia and Herzegovina', unknown: [] }).map((c) => c.id), ['bosnia-and-herzegovina']);
  assert.deepEqual(dossierCountries({ country: 'Not disclosed', unknown: [] }), []);
  assert.deepEqual(dossierCountries({ country: 'Not established in reviewed sources', unknown: ['country'] }), []);
  assert.deepEqual(dossierCountries({ country: 'Spain', unknown: ['country'] }), [], 'a country marked unknown is never used');
  assert.deepEqual(dossierCountries({ country: 'Norway', unknown: [] }).map((c) => c.id), ['norway'], '"No…" is not "Not …"');
  assert.equal(countrySlug('Türkiye'), 'turkiye');
  assert.equal(countrySlug('Czech Republic'), 'czech-republic');
});

test('the same-dossier rule: country and stage hold together for one dossier', () => {
  const tokens = ['spain~trial', 'germany~pilot', '~deployment'];
  assert.equal(tokensMatch(tokens, 'spain', 'trial'), true);
  assert.equal(tokensMatch(tokens, 'spain', 'pilot'), false, 'Spain from one dossier and pilot from another do not combine');
  assert.equal(tokensMatch(tokens, 'germany', ''), true);
  assert.equal(tokensMatch(tokens, '', 'deployment'), true, 'a dossier without a published country is found by stage');
  assert.equal(tokensMatch(tokens, 'france', ''), false);
  assert.equal(tokensMatch([], '', 'pilot'), false, 'no dossier, no match');
  // On the committed atlas, the tokens give exactly the providers a direct reading of their dossiers gives.
  const { countries, stages } = projectFilterOptions(atlas);
  for (const c of [...countries.map((x) => x.id), '']) {
    for (const s of [...stages.map((x) => x.id), '']) {
      if (!c && !s) continue;
      const viaTokens = atlas.providers.filter((p) => tokensMatch(projectTokens(p, atlas), c, s)).map((p) => p.id);
      const direct = atlas.providers.filter((p) => providerDossiers(p, atlas).some((pr) => (!c || dossierCountries(pr.dossier).some((x) => x.id === c)) && (!s || pr.dossier.stage === s))).map((p) => p.id);
      assert.deepEqual(viaTokens, direct, `${c || 'any'} × ${s || 'any'}`);
    }
  }
});

test('the form offers both filters, described, with provider counts from the dossiers', () => {
  const { countries, stages } = projectFilterOptions(atlas);
  assert.ok(countries.length > 3 && stages.length > 1, 'the committed atlas has dossiers to filter');
  assert.match(html, /<fieldset class="if-pj"><legend>Named project work<\/legend>/);
  for (const name of ['pcountry', 'pstage']) {
    assert.match(html, new RegExp(`<label class="if-f" for="if-${name}">`), `${name} has a label`);
    assert.match(html, new RegExp(`<select id="if-${name}" name="${name}" aria-describedby="if-pj-help"><option value="">Any</option>`));
  }
  assert.match(html, /A local project, an office and a current service commitment are separate facts/);
  for (const c of countries) {
    const n = atlas.providers.filter((p) => tokensMatch(projectTokens(p, atlas), c.id, '')).length;
    assert.equal(c.n, n, c.id);
    assert.ok(html.includes(`<option value="${esc(c.id)}">${esc(c.label)} (${n})</option>`), `${c.id} option`);
  }
  const order = atlas.vocab.evidence.project_stages.map((x) => x.id);
  assert.deepEqual(stages.map((s) => s.id), [...stages.map((s) => s.id)].sort((a, b) => order.indexOf(a) - order.indexOf(b)), 'stages in vocabulary order');
  assert.ok(countries.every((c, i, a) => !i || a[i - 1].label.localeCompare(c.label) <= 0), 'countries alphabetical, not ranked');
  // The other filters are still there.
  for (const f of ['q', 'role', 'service', 'platform', 'sector', 'territory', 'evidence', 'counted']) assert.match(html, new RegExp(`name="${f}"`), f);
});

test('cards carry their dossier tokens and a hidden list of matching dossiers with project links', () => {
  let withDossiers = 0;
  for (const p of atlas.providers) {
    const tokens = projectTokens(p, atlas);
    assert.ok(html.includes(`data-id="${esc(p.id)}"`), p.id);
    const card = cardOf(p.id);
    assert.ok(card.includes(`data-pjs="${esc(tokens.join(' '))}"`), `${p.id}: tokens on the card`);
    const ds = providerDossiers(p, atlas);
    if (!ds.length) { assert.doesNotMatch(card, /data-pjm/, `${p.id}: no dossier, no list`); continue; }
    withDossiers += 1;
    assert.match(card, /<div class="ip-pjm" data-pjm hidden>/, `${p.id}: hidden without a project filter and without JavaScript`);
    for (const pr of ds) {
      assert.ok(card.includes(`<a href="#project-${esc(pr.id)}">${esc(pr.name)}</a>`), `${p.id}: links ${pr.id}`);
      assert.ok(html.includes(`<li class="pj" id="project-${esc(pr.id)}">`), `${pr.id}: the link target exists on the page`);
      const cs = dossierCountries(pr.dossier).map((c) => c.id).join(' ');
      assert.ok(card.includes(`<li data-pc="${esc(cs)}" data-ps="${esc(pr.dossier.stage ?? '')}">`), `${p.id}/${pr.id}: item filters like its token`);
    }
    assert.match(card, /Confirm current local support/); assert.match(card, /data-sites=/);
  }
  assert.ok(withDossiers > 0);
  // The method explains the three places and the rule.
  assert.match(html, /A local project, an office and a current service commitment are separate facts/);
});

test('the comparison of up to three and the services table are unchanged and follow the same filters', () => {
  assert.equal((html.match(/<template data-cmp="int_/g) ?? []).length, atlas.providers.length);
  assert.equal((html.match(/class="ip-cmp-in"/g) ?? []).length, atlas.providers.length);
  for (const c of COMPARE_CRITERIA) assert.equal((html.match(new RegExp(`data-c="${c.id}"`, 'g')) ?? []).length, atlas.providers.length, c.id);
  assert.equal((html.match(/<tr data-id="int_[^"]+"[^>]* data-pjs="/g) ?? []).length, atlas.providers.length, 'services rows carry the tokens');
  assert.match(html, /id="cmp-tray" hidden/);
  // No new inline code (CSP): every script element in the category body is inert JSON data.
  const scripts = html.match(/<script\b[^>]*>/g) ?? [];
  assert.ok(scripts.includes('<script type="application/json" id="cmp-criteria">'));
  for (const s of scripts) assert.match(s, /type="application\/json"/, s);
  assert.doesNotMatch(html, /\son(?:change|click|input)=/i, 'no inline handlers');
});

test('the page script reads the filters from the address and keeps the list hidden attribute effective', () => {
  const js = read('assets/integrators.js');
  assert.match(js, /\['pcountry', 'pstage'\]\.filter\(\(k\) => form\.elements\[k\]\)/, 'only when the fieldset is rendered');
  assert.match(js, /for \(const k of PKEYS\) if \(f\[k\]\) p\.set\(k, f\[k\]\);/, 'shareable address');
  assert.match(js, /for \(const k of \[\.\.\.Object\.keys\(KEYS\), \.\.\.PKEYS\]\)/, 'restored from the address, unknown values ignored');
  assert.match(js, /querySelector\('\[data-pjm\]'\)/);
  assert.match(js, /const MAX = 3;/, 'comparison untouched');
  const css = read('assets/integrators.css');
  assert.match(css, /\.ip-pjm\[hidden\],\.ip-pjm li\[hidden\]\{display:none\}/);
  assert.match(css, /\.if-pj-g\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(200px,1fr\)\)/, 'one column on narrow screens');
});

test('only reviewed locations within the declared country are indexed', () => {
  const find = id => atlas.projects.find(p => p.id === id);
  const mercedes = find('proj_apptronik_mercedes_kitting');
  assert.deepEqual(projectSites(mercedes), [['hungary', 'Kecskemét'], ['germany', 'Sindelfingen']]);
  assert.deepEqual(projectSites(find('novares-sesena')), [['spain', 'Seseña plant']]);
  assert.deepEqual(projectSites(find('txistu')), []);
  for (const change of [{ unknown: ['country'] }, { unknown: ['site'] }, { country: 'Unknown' },
    { site: 'Kecskemét and Sindelfingen' }, { site: 'Sindelfingen (planned)' }]) {
    assert.deepEqual(projectSites({ ...mercedes, dossier: { ...mercedes.dossier, ...change } }), []);
  }
  assert.deepEqual(projectSites({ ...mercedes, id: 'unreviewed' }), []);
  assert.deepEqual(dossierCountries({ country: 'Unknown' }), []);
  assert.deepEqual(dossierCountries({ country: 'N/A' }), []);
});
