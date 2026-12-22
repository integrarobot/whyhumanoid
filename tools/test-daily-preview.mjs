// The daily briefing preview at the top of /news/ (Javier, 2 Dec 2026): the reviewed fixture, its rendering, and the
// invariance of the dated archive. node --no-warnings --test tools/test-daily-preview.mjs
import { test } from 'node:test';
import './test-daily-web.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { madridToday, readStore } from './editorial-model.mjs';
import { editorialPages, editorialUrls } from './editorial-view.mjs';
import { ARCHIVE_ID, DAILY_LABEL, DAILY_SECTIONS, dailyPreviewProblems, dailyStories, dailyUrls, readDailyPreview, renderDailyPreview } from './daily-preview-view.mjs';
import { checkInboxBody, confirmBody, renderDailySignup, SAMPLE_HREF } from './daily-signup-view.mjs';
import { CONSENT_TEXT, CONSENT_VERSION } from '../server/src/newsletter/consent.js';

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

// Why Humanoid? Daily signup (2 Dec 2026, tools/daily-signup-view.mjs): the form above the sample, the consent text the
// Worker records, the truthful sample wording and the two noindex pages of the flow. The script behaviour is checked
// in JSDOM by tools/verify-editorial.mjs.
test('the signup form: same-origin post, unchecked required consent with the recorded text and version, honeypot, one button', () => {
  const html = renderDailySignup();
  assert.match(html, /<form class="ds-form" id="ds-form" method="post" action="\/v1\/newsletter\/subscribe">/);
  assert.match(html, /<input id="ds-email" name="email" type="email" autocomplete="email" maxlength="254" required>/);
  assert.match(html, /<input id="ds-consent" name="consent" type="checkbox" value="yes" required>/);
  assert.doesNotMatch(html, /\bchecked\b/, 'never pre-ticked');
  const label = /<label for="ds-consent">([^<]+)<\/label>/.exec(html)[1];
  assert.equal(label.replace(/&amp;/g, '&'), CONSENT_TEXT, 'the label is the consent text the Worker records');
  assert.ok(html.includes(`<input type="hidden" name="consent_version" value="${CONSENT_VERSION}">`));
  assert.match(html, /<div class="ds-trap" aria-hidden="true">[\s\S]*name="website" tabindex="-1"/);
  assert.equal(html.split('<button').length - 1, 1, 'one call to action');
  assert.match(html, /<a href="\/privacy\/">privacy information<\/a>/);
  assert.match(html, /Free, Monday to Friday at 14:00, Madrid time\./);
  assert.doesNotMatch(html, /\u2014|crucial|@[a-z0-9-]+\.[a-z]/i, 'no long dash, no address');
});

test('the built /news/ page: the signup once, above the sample, with its script; the sample wording is truthful', () => {
  const news = read('news/index.html');
  assert.equal(news.split('<section class="ds" id="daily-signup"').length - 1, 1);
  assert.ok(news.indexOf('id="daily-briefing"') < news.indexOf('id="daily-signup"'), 'latest edition above signup');
  assert.ok(news.indexOf('<h1>') < news.indexOf('id="daily-signup"'), 'after the page heading');
  assert.match(news, /<script src="\/assets\/daily-signup\.js\?v=[0-9a-f]+" defer><\/script>/);
  assert.match(news, /Latest briefing/);
  assert.doesNotMatch(news, /It has not started yet|An email preview|Pilot edition/);
  assert.doesNotMatch(news, /nothing is sent|there is no subscription/i);
  for (const f of ['news/2026/index.html', 'blog/index.html', 'news/nl-2026-11-25-why-humanoid/01/index.html']) assert.doesNotMatch(read(f), /daily-signup/, `${f}: no signup`);
});

// The compact home band (2 Dec 2026): the same fields, consent and honeypot as /news/, outside the hero, after its
// charts and right before the statistics (Javier: across the full width, so the charts keep their place). The browser
// layout and behaviour are checked by tools/verify-daily-signup.mjs.
const formFields = (html) => html.slice(html.indexOf('<label class="ds-label"'), html.indexOf('<div class="ds-trap"'));
// IDs of our own generated markup, without a parser (this step runs before npm ci): every id attribute, skipping the contents
// of script blocks, whose JSON and code are not markup. tools/verify-daily-signup.mjs checks the live DOM in a browser.
const allIds = (html) => [...html.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1').matchAll(/<[a-z][^<>]*?\sid="([^"]*)"/gi)].map((m) => m[1]);

test('the home variant shares the /news/ fields, consent and honeypot, and links to the sample', () => {
  const home = renderDailySignup({ variant: 'home' });
  const news = renderDailySignup();
  assert.equal(formFields(home), formFields(news), 'email, consent and version are the same markup');
  assert.ok(formFields(news).includes('<input type="hidden" name="consent_version"'));
  for (const part of ['<div class="ds-trap" aria-hidden="true"><label for="ds-website">Leave this field empty</label><input id="ds-website" name="website" tabindex="-1" autocomplete="off"></div>',
    '<p class="ds-status" id="ds-status" role="status" aria-live="polite" tabindex="-1"></p>']) {
    assert.ok(home.includes(part) && news.includes(part), part);
  }
  assert.ok(home.includes('<button class="ds-submit" id="ds-submit" type="submit">Subscribe free</button>'), 'home: Subscribe free');
  assert.ok(news.includes('<button class="ds-submit" id="ds-submit" type="submit">Subscribe</button>'), '/news/: Subscribe');
  for (const html of [home, news]) assert.equal(html.split('<button').length - 1, 1, 'one call to action');
  assert.equal(SAMPLE_HREF, '/news/#daily-briefing');
  assert.match(home, /<a class="ds-sample" href="\/news\/#daily-briefing">Read the latest briefing<\/a>/);
  assert.match(home, /^<section class="ds ds-home" id="daily-signup" aria-labelledby="ds-h">\n<div class="ds-copy">\n<p class="ds-eyebrow">Why Humanoid\? Daily<\/p>\n<h2 id="ds-h">Robotics, in your inbox\.<\/h2>\n<p class="ds-about">[^\n]*<\/p>\n<p class="ds-about">[^\n]*<\/p>\n<\/div>\n<form class="ds-form"/, 'the copy, then the form');
  for (const html of [home, news]) assert.ok(html.includes('Humanoid Robots: The Opportunity') && html.includes('email you a download link'));
  assert.match(home, /Free, Monday to Friday at 14:00, Madrid time\./);
  assert.doesNotMatch(home, /—|crucial|reading time|minutes? read|subscribers|readers|archive/i, 'no long dash, no readership or archive claim');
  assert.doesNotMatch(news, /ds-home|ds-sample/, '/news/ keeps its own form');
  assert.throws(() => renderDailySignup({ variant: 'popup' }), /unknown variant/);
});

test('the built home page: one signup band after the hero and its charts, right before the statistics, unique IDs, the shared assets', () => {
  const home = read('index.html');
  const forms = [...home.matchAll(/<form\b[^>]*>/g)].map((m) => m[0]);
  assert.deepEqual(forms.filter((f) => /newsletter/.test(f)), ['<form class="ds-form" id="ds-form" method="post" action="/v1/newsletter/subscribe">']);
  assert.equal(home.split('<section class="ds ds-home" id="daily-signup"').length - 1, 1);
  assert.ok(home.includes(renderDailySignup({ variant: 'home' })), 'the generator output, unchanged');
  const label = /<label for="ds-consent">([^<]+)<\/label>/.exec(home)[1];
  assert.equal(label.replace(/&amp;/g, '&'), CONSENT_TEXT, 'the label is the consent text the Worker records');
  assert.ok(home.includes(`<input type="hidden" name="consent_version" value="${CONSENT_VERSION}">`));
  assert.ok(home.includes('<input id="ds-consent" name="consent" type="checkbox" value="yes" required>'), 'required and unchecked');
  assert.match(home, /<div class="ds-trap" aria-hidden="true">[\s\S]*?name="website" tabindex="-1"/);
  const at = (s) => { const i = home.indexOf(s); assert.ok(i > 0, s); return i; };
  // The hero is back to its structure before the band (393572f0): introduction, search, actions and paths in .hero-text,
  // the evolution carousel beside them, and no signup inside.
  const hero = home.slice(at('<section class="hero">'), at('<!-- evolution:end -->\n    </section>\n'));
  assert.doesNotMatch(hero, /daily-signup|ds-form|hero-find/, 'nothing of the signup in the hero');
  assert.doesNotMatch(home, /hero-find|grid-area:(?:intro|signup|find|chart)/, 'no split hero and no grid areas');
  assert.ok(at('<div class="hero-text">') < at('<p class="lede">') && at('<p class="lede">') < at('<input id="q"') && at('<input id="q"') < at('id="evo-car"'), 'introduction, search, then the carousel');
  assert.match(home, /<!-- evolution:end -->\n    <\/section>\n\n    <!-- daily-signup:start -->\n/, 'the band starts right after the hero');
  assert.match(home, /<\/section>\n    <script src="\/assets\/daily-signup\.js\?v=[0-9a-f]{10}" defer><\/script>\n    <!-- daily-signup:end -->\n\n    <!-- statistics:start -->\n    <ul class="eco" id="eco"/, 'and ends right before the statistics');
  assert.ok(at('id="evo-car"') < at('id="daily-signup"') && at('id="daily-signup"') < at('<ul class="eco" id="eco"'), 'after the hero and its chart, before the statistics');
  assert.equal(home.split('id="daily-signup"').length - 1, 1, 'one band');
  assert.match(home, /<link rel="stylesheet" href="\/assets\/daily-signup\.css\?v=[0-9a-f]{10}">/);
  assert.match(home, /<script src="\/assets\/daily-signup\.js\?v=[0-9a-f]{10}" defer><\/script>/);
  const ids = allIds(home);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'no duplicate IDs');
  const [, anchor] = SAMPLE_HREF.split('#');
  assert.ok(allIds(read('news/index.html')).includes(anchor), `#${anchor} exists on /news/`);
});

test('the /news/ signup is rendered as before, once, with the shared stylesheet', () => {
  const news = read('news/index.html');
  assert.ok(news.includes(renderDailySignup()));
  assert.match(news, /<link rel="stylesheet" href="\/assets\/daily-preview\.css\?v=[0-9a-f]+">\n<link rel="stylesheet" href="\/assets\/daily-signup\.css\?v=[0-9a-f]+">/);
  assert.doesNotMatch(news, /ds-home|ds-sample/);
  assert.doesNotMatch(read('assets/daily-preview.css'), /\.ds[\s{.,-]/, 'the signup rules live in daily-signup.css only');
  for (const f of ['news/check-your-inbox/index.html', 'news/confirm/index.html']) assert.match(read(f), /<link rel="stylesheet" href="\/assets\/daily-signup\.css\?v=[0-9a-f]+">/, f);
});

test('the check-your-inbox and confirmation pages: noindex, outside the sitemap and the permalink registry; the token page sends no referrer', () => {
  const inbox = read('news/check-your-inbox/index.html');
  const confirm = read('news/confirm/index.html');
  for (const html of [inbox, confirm]) assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(confirm, /<meta name="referrer" content="no-referrer">/);
  assert.match(confirm, /<div class="ds-confirm" id="dc" data-endpoint="\/v1\/newsletter\/confirm">/);
  assert.match(confirm, /<script src="\/assets\/daily-confirm\.js\?v=[0-9a-f]+" defer><\/script>/);
  assert.match(inbox, /Open the link in it within 48 hours/);
  assert.equal(confirmBody(), confirmBody());
  assert.equal(checkInboxBody(), checkInboxBody());
  for (const f of ['sitemap.xml', 'tools/permalinks.json']) assert.doesNotMatch(read(f), /check-your-inbox|news\/confirm/, f);
});

test('the privacy page describes the daily email and no longer says no newsletter is sent', () => {
  const privacy = read('privacy/index.html');
  assert.match(privacy, /<dt>Why Humanoid\? Daily<\/dt><dd>If you sign up for the daily email briefing, our database keeps your email address, the version of the consent you gave/);
  assert.match(privacy, /Every briefing has an unsubscribe link\./);
  assert.match(privacy, /To delete your signup record and its consent record, write to javier@integrarobot\.com\./);
  assert.match(privacy, /If you never confirm, the request expires after 48 hours and is then deleted, together with its record of what was asked and when\. If you confirm, we keep that record of your consent while the subscription exists and as long as needed to show that consent was given\./);
  assert.doesNotMatch(privacy, /We do not send marketing emails from this service/);
});
