import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { checkPortrait } from './protagonistas-photo.mjs';
import { validateInterviews } from './protagonistas-model.mjs';
import { interviewPath, interviews, interviewUrls, sectionPath } from './protagonistas-view.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const fragment = (file) => JSDOM.fragment(read(file));
const rows = interviews();

test('Industry Voices keeps its existing URLs in navigation and metadata', () => {
  const name = 'Industry Voices';
  assert.equal(sectionPath, '/protagonistas/');
  for (const path of interviewUrls()) {
    const doc = fragment(path.slice(1) + 'index.html');
    const title = doc.querySelector('title').textContent;
    assert.ok(title.includes(name), path);
    assert.equal(doc.querySelector('meta[property="og:title"]').content, title);
    assert.equal(doc.querySelector('link[rel=canonical]').href, 'https://whyhumanoid.com' + path);
    const crumbs = [...doc.querySelectorAll('script[type="application/ld+json"]')]
      .map(s => JSON.parse(s.textContent)).find(v => v['@type'] === 'BreadcrumbList');
    assert.equal(crumbs.itemListElement[1].name, name);
    if (path === sectionPath) {
      assert.equal(doc.querySelector('h1').textContent, name);
      assert.equal(doc.querySelector('.crumbs [aria-current="page"]').textContent, name);
      assert.ok(doc.querySelector('.pi-pitch').textContent.includes('“Industry Voices”'));
    } else {
      assert.equal(doc.querySelector('.crumbs a[href="/protagonistas/"]').textContent, name);
      assert.equal(crumbs.itemListElement[1].item, 'https://whyhumanoid.com' + sectionPath);
    }
  }
});

test('Industry Voices is findable outside the collapsed catalogue and every approved record is in the index', () => {
  const links = fragment('protagonistas/index.html');
  assert.deepEqual([...links.querySelectorAll('.pi-feature h2 a')].map((e) => e.getAttribute('href')), rows.map(interviewPath));
  const home = fragment('index.html').querySelector('.pi-home');
  assert.ok(home && !home.closest('details'));
  assert.equal(home.querySelector('h2 a').getAttribute('href'), interviewPath(rows[0]));
  for (const f of ['index.html', 'blog/index.html', 'news/index.html']) {
    const entries = fragment(f).querySelectorAll('a[href="/protagonistas/"]');
    assert.ok(entries.length > 0, f);
    for (const a of entries) assert.ok(a.textContent.startsWith('Industry Voices'), f);
  }
  assert.ok(read('llms.txt').includes('[Industry Voices](https://whyhumanoid.com' + sectionPath + ')'));
  for (const path of interviewUrls()) {
    const loc = '<loc>https://whyhumanoid.com' + path + '</loc>';
    assert.equal(read('sitemap.xml').split(loc).length, 2, path);
  }
});

test('each interview keeps the byline, original photo, complete answers and working section links without scripts', () => {
  for (const r of rows) {
    const path = interviewPath(r);
    const doc = fragment(path.slice(1) + 'index.html');
    assert.equal(doc.querySelector('link[rel=canonical]').getAttribute('href'), 'https://whyhumanoid.com' + path);
    assert.ok(!doc.querySelector('meta[name=robots]'));
    assert.equal(doc.querySelector('h1').textContent, r.title);
    assert.ok(doc.querySelector('title').textContent.includes(r.topic));
    assert.equal(doc.querySelector('.pi-name strong').textContent, r.name);
    assert.equal(doc.querySelector('.pi-feature img').getAttribute('src'), '/assets/protagonistas/' + r.photo.file);
    assert.equal(doc.querySelector('.pi-feature figcaption').textContent, r.photo.credit);
    assert.equal(doc.querySelector('.pi-context p').textContent, r.origin);
    assert.deepEqual([...doc.querySelectorAll('.pi-reading nav a')].map(a => a.getAttribute('href')), r.questions.map(q => '#question-' + q.id));
    assert.deepEqual([...doc.querySelectorAll('.pi-question')].map(el => [...el.querySelectorAll('p')].map(p => p.textContent)), r.questions.map(q => q.answer));
    for (const q of r.questions) {
      const h = doc.querySelector('#question-' + q.id);
      assert.ok(h.textContent.endsWith(q.question));
    }
  }
  const first = rows.find((r) => r.slug === 'david-alonso-udit');
  assert.equal(first.name, 'David Alonso');
  assert.deepEqual(first.questions.map(q => q.answer.length), [4, 3, 3, 3, 4]);
});

test('new interviews are sorted by date and keep permanent addresses', () => {
  const older = rows[0], newer = { ...older, slug: 'test-interview', published: '2099-12-01' };
  const draft = [older, newer];
  assert.deepEqual(validateInterviews(draft, () => true).map(interviewPath), ['/protagonistas/test-interview/', interviewPath(older)]);
  assert.equal(draft[0], older);
});

test('reject duplicate addresses, incomplete answers, hidden notes and unsafe sources', () => {
  const original = rows[0];
  const check = (v) => validateInterviews(v, () => true);
  assert.throws(() => check([original, original]), /duplicate slug/);
  assert.throws(() => validateInterviews([original], () => false), /photo/);
  for (const edit of [
    r => { r.draft = true; }, r => { r.slug = '../escape'; }, r => { r.published = '2026-02-29'; },
    r => { r.questions.push(r.questions[0]); }, r => { r.questions[0].answer = []; },
    r => { r.photo.file = '../test.jpg'; }, r => { r.name = '<i>Text</i>'; },
    r => { r.role = 'name@example.org'; }, r => { r.origin = 'TODO'; },
    r => { r.summary = 'https://internal.invalid/'; }, r => { r.links = [{ label: 'Page', url: 'javascript:alert(1)' }]; },
    r => { r.links = [{ label: 'Page', url: 'https://docs.google.com/' }]; },
  ]) {
    const item = structuredClone(original);
    edit(item);
    assert.throws(() => check([item]), /Invalid interview/);
  }
});

test('portraits match their dimensions and reject EXIF, comments and damaged files', () => {
  const { photo } = rows.find(r => r.slug === 'david-alonso-udit');
  const bytes = readFileSync(new URL('../assets/protagonistas/' + photo.file, import.meta.url));
  checkPortrait(photo, bytes);
  assert.throws(() => checkPortrait({ ...photo, width: 10 }, bytes), /dimensions/);
  assert.throws(() => checkPortrait(photo, bytes.subarray(0, 16)), /invalid JPEG/);
  for (const type of [0xe1, 0xed, 0xfe]) {
    const tagged = Buffer.concat([bytes.subarray(0, 2), Buffer.from([255, type, 0, 6]), Buffer.from('Exif'), bytes.subarray(2)]);
    assert.throws(() => checkPortrait(photo, tagged), /metadata/);
  }
});
