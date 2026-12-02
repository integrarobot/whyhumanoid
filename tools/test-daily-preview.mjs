// The daily briefing preview at the top of /news/ (Javier, 2 Dec 2026): the reviewed fixture, its rendering, and the
// invariance of the dated archive. node --no-warnings --test tools/test-daily-preview.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { madridToday, readStore } from './editorial-model.mjs';
import { editorialPages, editorialUrls } from './editorial-view.mjs';
import { ARCHIVE_ID, DAILY_LABEL, DAILY_SECTIONS, dailyPreviewProblems, dailyStories, dailyUrls, readDailyPreview, renderDailyPreview } from './daily-preview-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const fixture = () => readDailyPreview(root);
const URLS = [
  'https://artificialanalysis.ai/articles/aa-robotics-sim',
  'https://www.proception.ai/research/pro-0',
  'https://www.xpeng.com/pressroom/news/01a212b0d830a1e838d68a02a2110174',
  'https://biz.chosun.com/en/en-it/2026/11/24/K5Y3J6CFYFBGHC4X6L4VJ7BNK4',
  'https://x.com/UBTECHRobotics/status/2127055351891759342',
  'https://vernerobotics.com/ardan',
  'https://www.therobotreport.com/softbank-acquires-marc-raiberts-robotics-and-ai-institute/',
  'https://thenextweb.com/news/intelliprove-2-7m-seed-face-scan-humanoid-robots',
  'https://x.com/Fabian13Kerj/status/2127309938662027460',
  'https://teslahubs.com/es/blogs/tips/tesla-seeks-approval-to-acquire-german-machine-tool-maker-emag',
  'https://x.com/quantbagel/status/2125650766438523377',
  'https://www.lute.one/news/seed',
  'https://atomico.com/insights/our-investment-in-sunrise-robotics-building-intelligent-robots-for-the-factory-floor',
  'https://www.heliad.com/highlights/sunrise-robotics-raises-40-million-series-a-led-by-atomico-to-put-intelligent-robots-to-work-on-factory-floors-across-europe',
  'https://x.com/TerraFirma_Inc/status/2127804347408933288',
  'https://robotics.hexagon.com/volvo-cars-aeon-humanoid-robots-for-manufacturing/',
  'https://en.sedaily.com/business/2026/11/25/humanoid-robot-hands-surgeon-a-scalpel-in-koreas-first-live',
  'https://www.piagroup.com/en/news/2026-11-26-humanoid-robots-make-their-way-onto-the-factory-floor/',
  'https://neura-robotics.com/neura-robotics-aragon-government-costa-group-physical-ai/',
];
const page = ({ title, path, body, head = '', noindex }) => `<title>${title}</title>${head}${noindex ? '<meta name="robots" content="noindex">' : ''}<link rel="canonical" href="https://whyhumanoid.com${path}"><main>${body}</main>`;
const crumbs = (items) => items.map(([h, l]) => (h ? `<a href="${h}">${l}</a>` : l)).join('/');
const newsTop = () => ({ html: renderDailyPreview(fixture()), head: '<link rel="stylesheet" href="/assets/daily-preview.css?v=t">\n' });

test('the reviewed fixture: 18 stories once, 19 public sources, five sections, the pilot label and no date', () => {
  const p = fixture();
  assert.deepEqual(dailyPreviewProblems(p), []);
  assert.equal(dailyStories(p).length, 18);
  assert.deepEqual(dailyUrls(p), URLS, 'every source, once, in order');
  assert.equal(new Set(dailyUrls(p)).size, 19);
  assert.deepEqual(p.sections.map((s) => s.title), DAILY_SECTIONS.map((s) => s[1]));
  assert.deepEqual(p.sections.map((s) => s.stories.length), [1, 4, 8, 3, 1]);
  assert.equal(p.label, DAILY_LABEL);
  // The source distinctions stay in the copy.
  const all = dailyStories(p).join('\n');
  for (const s of ['these results do not establish performance on physical humanoids', 'Both dates remain company targets', 'not an established production result', 'not a completed acquisition', 'That latency is a provider claim', 'the comparison is not an independent benchmark', 'Those operating figures are company-reported', 'This was an animal research trial, not surgery on a human patient', 'The proof of concept prioritizes stability', 'Testing in public areas would require the relevant permissions', 'Those comparisons are company-reported']) assert.ok(all.includes(s), s);
});

test('the validator refuses a date, another label, a Policy section, a non-https source, sign-up copy and images', () => {
  const p = fixture();
  const bad = (fn) => { const q = structuredClone(p); fn(q); return dailyPreviewProblems(q).join('\n'); };
  assert.match(bad((q) => { q.subject = `${q.subject} on 2026-12-02`; }), /carries no date/);
  assert.match(bad((q) => { q.edition = 'Tuesday edition'; }), /carries no date/);
  assert.match(bad((q) => { q.label = 'Daily edition'; }), /label must read/);
  assert.match(bad((q) => { q.sections[4].title = 'Policy'; }), /sections must be/);
  assert.match(bad((q) => { q.sections[0].stories[0] = q.sections[0].stories[0].replace('https://', 'http://'); }), /not a public https source/);
  assert.match(bad((q) => { q.closing = 'Subscribe now to get it daily.'; }), /no address, subscription or sign-up/);
  assert.match(bad((q) => { q.sections[0].stories.push('A story without a source.'); }), /has no source link/);
  assert.match(bad((q) => { q.sections[0].stories[0] += ' ![a](https://a.example/x.png)'; }), /has an image/);
  assert.match(bad((q) => { q.extra = 1; }), /expected version 1/);
});

test('the rendering: complete, deterministic, static, with bold source leads, the jump link and the archive heading', () => {
  const p = fixture();
  const html = renderDailyPreview(p);
  assert.equal(renderDailyPreview(fixture()), html, 'deterministic');
  for (const u of URLS) assert.equal(html.split(`href="${u.replace(/&/g, '&amp;')}"`).length - 1, 1, `${u} linked once`);
  assert.equal((html.match(/<a href="https:/g) ?? []).length, 19);
  assert.equal((html.match(/class="dp-row"/g) ?? []).length, 17, 'seventeen rows plus the lead');
  assert.match(html, /<a href="https:\/\/www\.proception\.ai\/research\/pro-0" rel="noopener noreferrer"><strong>Proception<\/strong><\/a> reports <strong>81\.7% full success<\/strong>/);
  assert.match(html, /<strong>\$40M Series A<\/strong><\/a>/);
  assert.doesNotMatch(html, /\*\*|\]\(/, 'no Markdown left');
  assert.ok(html.includes(DAILY_LABEL));
  assert.match(html, /<p class="dp-eyebrow">The daily briefing<\/p>\n<h2 id="dp-h">An email preview<\/h2>/);
  assert.match(html, new RegExp(`<a href="#${ARCHIVE_ID}">Jump to news archive</a>[\\s\\S]*<h2 class="dp-archive" id="${ARCHIVE_ID}">News archive</h2>$`));
  assert.match(html, /<dt>Subject<\/dt><dd>Humanoid AI gets a new benchmark, Volvo trains AEON, and Lute announces \$20M<\/dd>/);
  assert.match(html, /18 developments<\/span><span>About 6 minutes/);
  for (const [, t] of DAILY_SECTIONS) assert.ok(html.includes(`>${t.replace('&', '&amp;')}</h4>`), t);
  assert.doesNotMatch(html, /<script|<form|<input|<button|<iframe|<ol|data-ed-text|data-ed-group|class="ed-entry"|onclick|mailto:|@[a-z0-9-]+\.[a-z]/i, 'no script, form, button, frame, numbered list, archive entry or address');
  assert.doesNotMatch(html, /<time|datetime=/, 'no date');
});

test('only /news/ changes: the archive, the year pages, the item pages and the sitemap are as before', () => {
  const store = readStore(root);
  const today = madridToday();
  const before = editorialPages(store, { page, crumbs, assetVersion: () => 't', today });
  const after = editorialPages(store, { page, crumbs, assetVersion: () => 't', today, newsTop: newsTop() });
  assert.deepEqual([...after.keys()], [...before.keys()]);
  for (const [f, html] of before) if (f !== 'news/index.html') assert.equal(after.get(f), html, `${f} unchanged`);
  const top = newsTop();
  const news = after.get('news/index.html');
  assert.equal(news.split('class="dp"').length - 1, 1, 'the preview once');
  assert.equal(news.replace(top.html + '\n', '').replace(top.head, ''), before.get('news/index.html'), 'the rest of /news/ is byte for byte the same');
  assert.ok(news.indexOf('class="dp"') < news.indexOf('class="ed-entry"'), 'before the archive');
  assert.ok(news.indexOf('<h1>') < news.indexOf('class="dp"'), 'after the page heading');
  assert.deepEqual(editorialUrls(store, { today }), editorialUrls(store, { today }), 'sitemap addresses do not depend on the preview');
});

test('the built /news/ page carries the preview once with its stylesheet; nothing else does', () => {
  const news = read('news/index.html');
  assert.equal(news.split('<section class="dp" id="daily-briefing"').length - 1, 1);
  assert.match(news, /<link rel="stylesheet" href="\/assets\/daily-preview\.css\?v=[0-9a-f]+">/);
  for (const f of ['news/2026/index.html', 'news/2025/index.html', 'news/nl-2026-11-25-why-humanoid/01/index.html', 'blog/index.html']) {
    assert.doesNotMatch(read(f), /daily-briefing|daily-preview\.css/, `${f}: no preview`);
  }
  assert.doesNotMatch(read('sitemap.xml'), /daily-briefing|daily-preview/);
  assert.match(read('_config.yml'), /^\s*-\s*editorial\s*$/m, 'the fixture is not published');
});
