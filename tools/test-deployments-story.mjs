// Deployments visual story (22 Dec 2026): the three chapters come only from the public cases, count cases (not robots),
// keep undated cases apart, need no script or inline style to read, and the page keeps its ids, order and study call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { renderDeploymentStory, storyModel, drawer } from './deployments-story-view.mjs';

const root = new URL('../', import.meta.url);
const kase = (id, key, { dated = true, sectors = ['logistics'], review = 'vendor_reported', asOf = '2026-05-01' } = {}) => ({
  id, slug: id, organisations: [{ name: `Org ${id}` }], sectors, review: { key: review, label: review },
  status: { key, dated, as_of: dated ? asOf : null },
});
const CASES = [
  kase('a', 'op', { review: 'customer_confirmed' }), kase('b', 'op'), kase('c', 'op', { sectors: ['automotive'] }),
  kase('d', 'pilot', { sectors: ['automotive', 'logistics'] }), kase('e', 'ann', { sectors: ['retail'], review: 'media_reported' }),
  kase('f', 'unc', { sectors: ['automotive'], asOf: '2026-11-30' }), kase('g', 'op', { dated: false, sectors: ['healthcare'], review: null }),
];
const dom = (html) => new JSDOM(`<body>${html}</body>`).window.document;

test('model: cases, not robots; latest dated status; undated apart; sector subsets', () => {
  const m = storyModel(CASES);
  assert.equal(m.total, 7);
  assert.equal(m.dated.length, 6);
  assert.equal(m.undated.length, 1);
  assert.equal(m.op.length, 3, 'an undated case never counts as in operation');
  assert.deepEqual(m.status.map((s) => [s.key, s.cases.length]), [['op', 3], ['pilot', 1], ['ann', 1], ['unc', 1]]);
  assert.equal(m.latest, '2026-11-30');
  const logistics = m.sectors.find((r) => r.key === 'logistics');
  assert.deepEqual([logistics.total, logistics.op], [3, 2]);
  assert.ok(m.sectors.every((r) => r.op <= r.total));
  assert.equal(m.reviewers.reduce((n, r) => n + r.all, 0), m.dated.length, 'reporter mix covers every dated case once');
  assert.equal(m.reviewers.reduce((n, r) => n + r.op, 0), m.op.length);
});

test('story: three chapters, one mark per case, labelled figures, filter links, no script or inline style', () => {
  const html = renderDeploymentStory(CASES, { snapshot: '2026-12-01T00:00:00Z' });
  assert.doesNotMatch(html, /<script|\sstyle=|\son[a-z]+=/i);
  const d = dom(html);
  const sec = d.getElementById('deployment-story');
  assert.ok(sec);
  const steps = [...sec.querySelectorAll('.ds-step')];
  assert.equal(steps.length, 3);
  for (const s of steps) {
    assert.ok(s.querySelector('h3').textContent.trim().endsWith('?'), 'each chapter asks a question');
    const fig = s.querySelector('figure.ds-fig');
    assert.ok(fig, 'figure inline after its text, readable without JavaScript');
    const cap = d.getElementById(fig.getAttribute('aria-labelledby'));
    assert.ok(cap && cap.tagName === 'FIGCAPTION' && cap.textContent.trim());
  }
  assert.equal(sec.querySelectorAll('.ds-plot:not(.ds-apart) .ds-dots i').length, 6, 'one mark per dated case');
  assert.equal(sec.querySelectorAll('.ds-apart .ds-dots i').length, 1, 'undated cases kept apart');
  assert.match(steps[0].querySelector('.ds-big').textContent, /3\s+of 6 dated cases/, 'big number states its denominator');
  for (const a of sec.querySelectorAll('a[href^="?"]')) assert.match(a.getAttribute('href'), /^\?(status|sector|review)=[^#]+(&(amp;)?[a-z]+=[^#]+)?#cases$/, a.getAttribute('href'));
  assert.ok(sec.querySelector('a[href="#cases"]'), 'cases reachable immediately');
  assert.ok(sec.querySelector('.ds-stage[hidden]'), 'the sticky stage is empty and hidden until the script uses it');
  assert.ok(sec.querySelector('details.ds-method:not([open])'), 'method behind a disclosure');
  for (const svg of sec.querySelectorAll('svg')) assert.equal(svg.getAttribute('aria-hidden'), 'true');
  for (const r of sec.querySelectorAll('rect')) assert.ok(Number(r.getAttribute('width')) >= 0 && Number(r.getAttribute('width')) <= 100.1);
  const ids = [...sec.querySelectorAll('[id]')].map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  assert.doesNotMatch(sec.textContent, /market share is|\bfleet of\b|PUBLIC_DATE|master|workbook/i);
  assert.equal(renderDeploymentStory([]), '');
});

test('drawer: native details, closed, empty content gives nothing', () => {
  const d = dom(drawer('Title', 'Blurb', '<section id="x">x</section>'));
  const el = d.querySelector('details.dk-drawer');
  assert.ok(el && !el.open && el.querySelector('summary .dk-t').textContent === 'Title' && d.getElementById('x'));
  assert.equal(drawer('Title', 'Blurb', '  '), '');
});

test('script: no rewrite by browser language; drawers open for hashes; story figures move only on wide screens', () => {
  const js = readFileSync(new URL('assets/deployments.js', root), 'utf8');
  assert.doesNotMatch(js, /navigator\.language/);
  assert.match(js, /hashchange/);
  assert.match(js, /closest\('details'\)/);
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(js, /preventDefault\(\)[^;]*wheel|addEventListener\('wheel'/, 'no scroll hijacking');
});

const page = new URL('deployments/index.html', root);
test('built page: H1, study call, story before the evolution chart and the navigation, ids kept once', { skip: !existsSync(page) && 'deployments/index.html not built' }, () => {
  const d = new JSDOM(readFileSync(page, 'utf8')).window.document;
  assert.equal(d.querySelector('h1').textContent, 'Deployments');
  const note = d.querySelector('.deployment-intro .note');
  assert.ok(note.querySelector('a[hreflang="es"][lang="es"]'), 'explicit Spanish link');
  assert.match(note.querySelector('.cta a').textContent, /Request a study/);
  const story = d.getElementById('deployment-story');
  const evo = d.getElementById('evolution');
  const nav = d.querySelector('nav.dc-jump');
  assert.ok(story && nav);
  if (evo) {
    assert.ok(story.compareDocumentPosition(evo) & 4, 'story before the evolution chart');
    assert.ok(evo.compareDocumentPosition(nav) & 4, 'evolution chart before the page navigation');
    assert.ok(evo.querySelector('.evo-play'), 'replay kept');
  }
  assert.ok(d.querySelector('.deployment-intro').compareDocumentPosition(story) & 4, 'story after the intro');
  for (const a of nav.querySelectorAll('a')) assert.equal(d.querySelectorAll(a.getAttribute('href')).length, 1, a.getAttribute('href'));
  assert.equal(d.querySelectorAll('#evolution').length, evo ? 1 : 0, 'evolution chart rendered once');
  assert.ok(d.querySelector('script[src^="/assets/deployments.js"]'));
  assert.ok(d.querySelector('link[href^="/assets/deployment-intro.css"]'));
});
