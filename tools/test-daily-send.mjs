// Why Humanoid? Daily sender (Javier, 2 Dec 2026): the ready-edition contract, the email template, the Europe/Madrid
// schedule across DST, the frozen copy and the private ledger, privacy, dry runs, and the absence of any contacts call.
// Never touches the network: every provider call goes to an in-memory fake Resend.
// node --no-warnings --test tools/test-daily-send.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { readDailyWeb } from './daily-web-model.mjs';
import { DAILY_SECTIONS } from './daily-preview-view.mjs';
import { INTAKE_ID, TOPICS, broadcastName, canonicalJson, editionProblems, isValidDate, madridDate, scheduleProblems, sendInstant } from './daily-edition-model.mjs';
import { COLORS, FOOTER_MARK, ICON_URL, KICKER, TEXT_FOOTER_MARK, UNSUBSCRIBE_PLACEHOLDER, contentDigest, readingMinutes, renderEdition } from './daily-edition-render.mjs';
import { READBACK_FIELDS, REPO_ROOT, SAMPLE_FILE, main, provider, sampleUrls } from './daily-send.mjs';

const KEY = 're_SYNTHETIC_test_key_9f8e7d6c5b4a';
const DATE = '2026-12-02'; // a Wednesday in CET
const BEFORE = new Date('2026-12-02T09:00:00Z');
const SAMPLE = sampleUrls();

const story = (id, topic, n = 1) => ({ id, topic, title: `Synthetic story ${id}`, summary: `A synthetic summary for ${id}, written for the test suite only. It reports what its source says.`, sources: Array.from({ length: n }, (_, i) => `https://news.fixture-source.org/${id}/${i}`) });
function edition(date = DATE, patch = {}) {
  const e = {
    format: 'wh-daily-edition',
    version: 1,
    edition_id: `wh-daily-${date}`,
    date,
    subject: 'Synthetic subject for the sender tests',
    preheader: 'Synthetic preheader: three developments, each with its source.',
    review: { status: 'reviewed', reviewer: 'Test reviewer', reviewed_at: `${date}T08:30:00Z` },
    lead: { id: 'lead-story', title: 'Synthetic lead story', summary: 'The synthetic lead summary. It names no real company and is never sent.', sources: ['https://news.fixture-source.org/lead'] },
    stories: [story('funding-one', 'funding'), story('research-one', 'research', 2)],
  };
  return { ...e, ...patch };
}
const clone = (v) => JSON.parse(JSON.stringify(v));

function privateDir() {
  const dir = mkdtempSync(join(tmpdir(), 'wh-daily-test-'));
  chmodSync(dir, 0o700);
  return join(dir, 'editions');
}
const ENV = (dir, extra = {}) => ({ WH_DAILY_DIR: dir, NEWSLETTER_RESEND_API_KEY: KEY, NEWSLETTER_SEGMENT_ID: 'seg-0001', NEWSLETTER_TOPIC_ID: 'topic-0001', NEWSLETTER_FROM: 'Why Humanoid? <daily@send.fixture-source.org>', ...extra });

// In-memory Resend: POST /broadcasts, GET /broadcasts, GET /broadcasts/:id, POST /broadcasts/:id/send. Anything else is
// recorded and answered 404, and the tests assert that no contacts path is ever requested.
function fakeResend({ listItem = ({ id, name, status, created_at }) => ({ id, name, status, created_at }), onCreate, onSend } = {}) {
  const calls = [];
  const broadcasts = [];
  let n = 0;
  const reply = (status, body) => new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  async function fetch(url, init = {}) {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method, path: u.pathname + u.search, host: u.host, auth: init.headers?.Authorization, body });
    assert.equal(init.headers?.Authorization, `Bearer ${KEY}`);
    if (init.method === 'POST' && u.pathname === '/broadcasts') {
      const b = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, name: body.name, segment_id: body.segment_id, topic_id: body.topic_id, from: body.from, subject: body.subject, preview_text: body.preview_text, html: body.html, text: body.text, status: body.send === false ? 'draft' : 'sending', scheduled_at: null, sent_at: null, created_at: new Date().toISOString() };
      Object.defineProperty(b, '_id', { value: b.id }); // the fake's own key, so a test may remove or change the visible id
      const create = () => { broadcasts.push(b); return reply(200, { id: b.id, object: 'broadcast' }); };
      return onCreate ? onCreate({ create, b, body, reply }) : create();
    }
    if (init.method === 'GET' && u.pathname === '/broadcasts') return reply(200, { object: 'list', has_more: false, data: broadcasts.map(listItem) });
    const one = u.pathname.match(/^\/broadcasts\/([^/]+)$/);
    if (init.method === 'GET' && one) { const b = broadcasts.find((x) => x._id === one[1]); return b ? reply(200, { object: 'broadcast', ...b }) : reply(404, { name: 'not_found' }); }
    const send = u.pathname.match(/^\/broadcasts\/([^/]+)\/send$/);
    if (init.method === 'POST' && send) {
      const b = broadcasts.find((x) => x._id === send[1]);
      if (!b) return reply(404, { name: 'not_found' });
      const apply = () => { b.status = 'scheduled'; b.scheduled_at = body.scheduled_at; return reply(200, { id: b.id }); };
      return onSend ? onSend({ apply, b, body, reply }) : apply();
    }
    return reply(404, { name: 'not_found' });
  }
  return { fetch, calls, broadcasts, posts: () => calls.filter((c) => c.method === 'POST' && c.path === '/broadcasts').length };
}
const noNetwork = () => { throw new Error('the network must not be called'); };

async function run(argv, { env, fetch = noNetwork, now = BEFORE } = {}) {
  let stdout = '';
  let stderr = '';
  const code = await main(argv, { env, fetch, now: () => now, stdout: (s) => { stdout += s; }, stderr: (s) => { stderr += s; } });
  return { code, out: JSON.parse(stdout), stdout, stderr };
}
function editionFile(e) {
  const dir = mkdtempSync(join(tmpdir(), 'wh-daily-input-'));
  const file = join(dir, 'edition.json');
  writeFileSync(file, JSON.stringify(e));
  return file;
}
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? [join(dir, d.name), ...walk(join(dir, d.name))] : [join(dir, d.name)]));
const ledgerOf = (dir, date = DATE) => JSON.parse(readFileSync(join(dir, date, 'ledger.json'), 'utf8'));

// ---------------- The ready-edition contract ----------------

test('topics: six fixed topics, the five pilot preview sections in order, then Policy & Geopolitics', () => {
  assert.equal(TOPICS.length, 6);
  assert.deepEqual(TOPICS.slice(0, 5), DAILY_SECTIONS);
  assert.equal(new Set(TOPICS.map(([id]) => id)).size, 6);
  assert.deepEqual(TOPICS[5], ['policy', 'Policy & Geopolitics']);
  assert.ok(!TOPICS.some(([id]) => id === 'safety'));
  const safety = clone(edition());
  safety.stories[0].topic = 'safety';
  assert.ok(editionProblems(safety).some((x) => x.startsWith('stories[0].topic: must be one of research, industry, funding, deployments, hardware, policy')));
});

test('a valid reviewed edition passes, with and without the clock', () => {
  assert.deepEqual(editionProblems(edition()), []);
  assert.deepEqual(editionProblems(edition(), { now: BEFORE, sampleUrls: SAMPLE }), []);
});

test('provider merge syntax is refused anywhere in the content', () => {
  const cases = [
    (e) => { e.stories[0].summary = 'Hello {{{RESEND_UNSUBSCRIBE_URL}}} there'; },
    (e) => { e.lead.title = 'Broken }} title'; },
    (e) => { e.subject = 'Hi {{contact.first_name}}'; },
    (e) => { e.review.reviewer = 'A {{ reviewer'; },
    (e) => { e.stories[1].sources[0] = 'https://news.fixture-source.org/{{x}}'; },
    (e) => { e.preheader = 'Pre }}'; },
  ];
  for (const mutate of cases) {
    const e = clone(edition());
    mutate(e);
    const p = editionProblems(e);
    assert.ok(p.some((x) => /\{\{ or \}\}/.test(x)), JSON.stringify(p));
  }
  const keyed = { ...clone(edition()), '{{x}}': 1 };
  assert.ok(editionProblems(keyed).some((x) => /key: contains \{\{/.test(x)));
});

test('markup, entities, Markdown, addresses, line breaks and control characters are refused, located', () => {
  const bad = ['Bold <b>claim</b>', 'An &amp; entity', 'See [this](https://a.org)', 'An image ![x](y)', 'Visit https://a.org now', 'Mail press@fixture-source.org', 'Two\nlines', 'Bell \u0007 here', 'Zero​width', 'Bidi ‮ text', '  padded'];
  for (const s of bad) {
    const e = clone(edition());
    e.stories[0].summary = s;
    const p = editionProblems(e);
    assert.ok(p.length && p.every((x) => x.startsWith('stories[0].summary')), `${JSON.stringify(s)} -> ${JSON.stringify(p)}`);
  }
});

test('story ids never repeat, including the lead, and titles never repeat', () => {
  const e = clone(edition());
  e.stories[1].id = 'funding-one';
  assert.ok(editionProblems(e).includes('stories[1].id: duplicate story id "funding-one" (first at stories[0])'));
  const lead = clone(edition());
  lead.stories[0].id = 'lead-story';
  assert.ok(editionProblems(lead).some((x) => /stories\[0\]\.id: duplicate story id "lead-story" \(first at lead\)/.test(x)));
  const title = clone(edition());
  title.stories[1].title = title.lead.title.toUpperCase();
  assert.ok(editionProblems(title).some((x) => /stories\[1\]\.title: repeats the title of lead/.test(x)));
});

test('an unreviewed edition is refused', () => {
  const draft = clone(edition());
  draft.review.status = 'draft';
  assert.ok(editionProblems(draft).some((x) => /review\.status: must be "reviewed"/.test(x)));
  const { review, ...none } = clone(edition());
  assert.ok(editionProblems(none).some((x) => /review: missing; an unreviewed edition is never sent/.test(x)));
  const blank = clone(edition());
  blank.review.reviewer = '';
  assert.ok(editionProblems(blank).includes('review.reviewer: is empty'));
  const old = clone(edition());
  old.review.reviewed_at = '2026-11-28T10:00:00Z';
  assert.ok(editionProblems(old).some((x) => /review must be from the edition day or the day before/.test(x)));
  const future = clone(edition());
  future.review.reviewed_at = '2026-12-02T12:00:00Z';
  assert.ok(editionProblems(future, { now: BEFORE }).includes('review.reviewed_at: is in the future'));
});

test('the illustrative pilot and anything flagged as a sample are refused', async () => {
  const pilot = JSON.parse(readFileSync(join(REPO_ROOT, SAMPLE_FILE), 'utf8'));
  assert.match(editionProblems(pilot)[0], /illustrative pilot or a sample/);
  assert.match(editionProblems({ ...edition(), sample: true })[0], /illustrative pilot or a sample/);
  const words = clone(edition());
  words.subject = 'Pilot edition of the daily';
  assert.ok(editionProblems(words).includes('subject: reads as a pilot, sample or placeholder'));
  // Content derived from the pilot: most of its sources are the pilot's.
  assert.ok(SAMPLE.length >= 19);
  const derived = clone(edition());
  derived.lead.sources = [SAMPLE[0]];
  derived.stories[0].sources = [SAMPLE[1]];
  assert.ok(editionProblems(derived, { sampleUrls: SAMPLE }).some((x) => /sources are those of the illustrative pilot/.test(x)));
  // The CLI refuses the pilot file itself, by path.
  const r = await run(['validate', join(REPO_ROOT, SAMPLE_FILE)], { env: {} });
  assert.equal(r.code, 1);
  assert.match(r.out.error, /illustrative pilot/);
});

test('an empty edition is refused', () => {
  const e = clone(edition());
  delete e.lead;
  e.stories = [];
  const p = editionProblems(e);
  assert.ok(p.includes('$: the edition is empty (no lead and no stories)'));
  const leadOnly = clone(edition());
  leadOnly.stories = [];
  assert.ok(editionProblems(leadOnly).includes('stories: needs at least one story under a topic besides the lead'));
});

test('intake ids: news_ plus 20 lowercase hex as a story id or as the intake_id provenance link, once per edition', () => {
  const id = 'news_0123456789abcdef0123';
  assert.match(id, INTAKE_ID);
  const e = clone(edition());
  e.lead.id = id;
  e.lead.intake_id = id;
  e.stories[0].intake_id = 'news_aaaaaaaaaaaaaaaaaaaa';
  assert.deepEqual(editionProblems(e), []);
  assert.ok(renderEdition(e).json.includes('"intake_id": "news_aaaaaaaaaaaaaaaaaaaa"'));
  for (const bad of ['news_0123456789ABCDEF0123', 'news_0123', 'news-0123456789abcdef0123', 'item_0123456789abcdef0123']) {
    const x = clone(edition());
    x.stories[0].intake_id = bad;
    assert.ok(editionProblems(x).some((p) => p.startsWith('stories[0].intake_id: must be an intake id')), bad);
  }
  const upper = clone(edition());
  upper.stories[0].id = 'news_0123456789ABCDEF0123';
  assert.ok(editionProblems(upper).some((p) => p.startsWith('stories[0].id:')));
  const mismatch = clone(edition());
  mismatch.stories[0].id = id;
  mismatch.stories[0].intake_id = 'news_bbbbbbbbbbbbbbbbbbbb';
  assert.ok(editionProblems(mismatch).includes('stories[0].intake_id: differs from the story id, which is itself an intake id'));
  const twice = clone(edition());
  twice.stories[0].intake_id = id;
  twice.stories[1].intake_id = id;
  assert.ok(editionProblems(twice).some((p) => p.startsWith('stories[1]: the intake item')));
  // The same intake item through different fields (Codex, 2 Dec 2026): an intake id used as a story id and as
  // another story's intake_id is one item used twice, in both directions and across lead and stories.
  const leadThenLink = clone(edition());
  leadThenLink.lead.id = 'news_aaaaaaaaaaaaaaaaaaaa';
  leadThenLink.stories[1].id = 'other-slug';
  leadThenLink.stories[1].intake_id = 'news_aaaaaaaaaaaaaaaaaaaa';
  assert.ok(editionProblems(leadThenLink).includes('stories[1]: the intake item "news_aaaaaaaaaaaaaaaaaaaa" is already used by lead'));
  const linkThenStory = clone(edition());
  linkThenStory.lead.intake_id = 'news_bbbbbbbbbbbbbbbbbbbb';
  linkThenStory.stories[0].id = 'news_bbbbbbbbbbbbbbbbbbbb';
  assert.ok(editionProblems(linkThenStory).includes('stories[0]: the intake item "news_bbbbbbbbbbbbbbbbbbbb" is already used by lead'));
  const storyThenStory = clone(edition());
  storyThenStory.stories[0].id = 'news_cccccccccccccccccccc';
  storyThenStory.stories[1].intake_id = 'news_cccccccccccccccccccc';
  assert.ok(editionProblems(storyThenStory).some((p) => p.startsWith('stories[1]: the intake item "news_cccccccccccccccccccc"')));
  // A story whose id and intake_id name the same item counts once.
  const self = clone(edition());
  self.stories[0].id = 'news_dddddddddddddddddddd';
  self.stories[0].intake_id = 'news_dddddddddddddddddddd';
  assert.deepEqual(editionProblems(self), []);
});

test('optional intro and glance: checked like any text, rendered in the edition heading', () => {
  const e = { ...clone(edition()), intro: 'Good afternoon. Three synthetic developments, grouped by topic.', glance: ['Funding: a synthetic round, as announced.', 'Research: a synthetic paper, as its authors report.'] };
  assert.deepEqual(editionProblems(e), []);
  const { html, text } = renderEdition(e);
  assert.ok(html.includes('Today at a glance') && html.includes('Good afternoon. Three synthetic'));
  assert.ok(text.includes('TODAY AT A GLANCE\n- Funding: a synthetic round, as announced.'));
  assert.ok(!renderEdition(edition()).html.includes('Today at a glance'));
  for (const [k, v] of [['glance', []], ['glance', ['a', 'b', 'c', 'd']], ['glance', ['Has {{x}}']], ['intro', 'Line\nbreak'], ['intro', '']]) assert.ok(editionProblems({ ...clone(edition()), [k]: v }).some((p) => p.startsWith(k)), `${k}=${JSON.stringify(v)}`);
});

test('stale, future, weekend and invalid dates are refused', () => {
  const stale = edition('2026-12-01', { review: { status: 'reviewed', reviewer: 'Test reviewer', reviewed_at: '2026-12-01T08:00:00Z' } });
  assert.ok(editionProblems(stale, { now: BEFORE }).some((x) => /before today .* a stale edition is never sent/.test(x)));
  assert.ok(editionProblems(stale, { now: BEFORE, allowFuture: true }).some((x) => /stale/.test(x)));
  const tomorrow = edition('2026-12-03', { review: { status: 'reviewed', reviewer: 'Test reviewer', reviewed_at: '2026-12-02T08:00:00Z' } });
  assert.ok(editionProblems(tomorrow, { now: BEFORE }).some((x) => /only today's edition/.test(x)));
  assert.deepEqual(editionProblems(tomorrow, { now: BEFORE, allowFuture: true }), []);
  const saturday = edition('2026-12-05', { review: { status: 'reviewed', reviewer: 'Test reviewer', reviewed_at: '2026-12-05T08:00:00Z' } });
  assert.ok(editionProblems(saturday).some((x) => /weekend/.test(x)));
  const invalid = edition('2026-02-30');
  assert.ok(editionProblems(invalid).some((x) => /not a valid YYYY-MM-DD date/.test(x)));
  const id = clone(edition());
  id.edition_id = 'wh-daily-2026-12-03';
  assert.ok(editionProblems(id).some((x) => /edition_id/.test(x)));
});

test('source URLs: https, public, no credentials, no IP, no port, no private documents', () => {
  const bad = ['http://news.fixture-source.org/a', 'https://user:pw@news.fixture-source.org/a', 'javascript:alert(1)', 'https://127.0.0.1/a', 'https://localhost/a', 'https://docs.google.com/presentation/x', 'https://drive.google.com/x', 'https://news.fixture-source.org:8443/a', 'https://news.fixture-source.org/a b', 'https://news.fixture-source.org/"x', 'not a url', 'https://intranet/a'];
  for (const u of bad) {
    const e = clone(edition());
    e.stories[0].sources = [u];
    const p = editionProblems(e);
    assert.ok(p.some((x) => x.startsWith('stories[0].sources[0]')), `${u} -> ${JSON.stringify(p)}`);
  }
  const none = clone(edition());
  none.stories[0].sources = [];
  assert.ok(editionProblems(none).some((x) => /needs at least one source URL/.test(x)));
  const twice = clone(edition());
  twice.stories[1].sources = [twice.stories[1].sources[0], twice.stories[1].sources[0]];
  assert.ok(editionProblems(twice).includes('stories[1].sources: repeats a URL'));
});

test('validation is all-or-none, with every problem located', () => {
  const e = clone(edition());
  e.version = 2;
  e.stories[0].topic = 'regulation';
  e.stories[1].sources = ['http://a.org'];
  e.extra = 1;
  const p = editionProblems(e);
  for (const at of ['version:', 'stories[0].topic:', 'stories[1].sources[0]:', '$: unknown field extra']) assert.ok(p.some((x) => x.startsWith(at)), at);
  assert.throws(() => renderEdition(e), (err) => err.problems.length === p.length);
});

// ---------------- The template ----------------

test('email HTML: tables and inline CSS only, the PNG icon by absolute https URL, no SVG, no online-view link', () => {
  const { html } = renderEdition(edition());
  assert.match(html, /<table role="presentation"/);
  assert.doesNotMatch(html, /<style|<script|<link|class=|<svg|\.svg|<div[^>]*class/i);
  assert.ok(html.includes(`<img src="${ICON_URL}"`));
  assert.equal(ICON_URL, 'https://whyhumanoid.com/assets/whyhumanoid-icon-256.png');
  for (const m of html.matchAll(/<(?:td|p|h1|h2|h3|a|body|div|img)\b[^>]*>/g)) assert.match(m[0], /style="/, m[0]);
  assert.doesNotMatch(html, /view (this edition )?online|in your browser/i);
  assert.doesNotMatch(renderEdition(edition()).text, /view (this edition )?online|in your browser/i);
  assert.equal(readFileSync(join(REPO_ROOT, 'assets/whyhumanoid-icon-256.png')).subarray(1, 4).toString(), 'PNG');
});

test('the approved identity: ink background, bone text, amber rules and links, neon lead and glance, serif headline', () => {
  const e = { ...clone(edition()), glance: ['A synthetic line.'] };
  const { html, text } = renderEdition(e);
  assert.match(html, new RegExp(`<body bgcolor="${COLORS.ink0}" style="[^"]*background-color:${COLORS.ink0}`));
  assert.ok(html.includes(`bgcolor="${COLORS.ink1}"`));
  assert.ok(html.includes(`border-bottom:2px solid ${COLORS.amber}`) && html.includes(`border-top:2px solid ${COLORS.amber}`));
  assert.ok(html.includes(`border-left:3px solid ${COLORS.neon}`));
  assert.ok(new RegExp(`color:${COLORS.neon};">Lead story<`).test(html));
  assert.ok(new RegExp(`color:${COLORS.neon};">Today at a glance<`).test(html));
  assert.ok(new RegExp(`<a href="https://news[^"]*" style="color:${COLORS.amberHi};`).test(html));
  assert.match(html, /<h1 style="[^"]*font-family:Georgia,'Times New Roman',Times,serif;[^"]*">Synthetic subject for the sender tests<\/h1>/);
  assert.doesNotMatch(html, /@font-face|fonts\.googleapis|Instrument Serif|#ffffff|#fff\b/i);
  // The edition heading: kicker, subject, date, count and reading time, above the lead.
  const heading = html.indexOf('Synthetic subject for the sender tests</h1>');
  assert.ok(html.indexOf(KICKER.replace('&', '&amp;')) < heading && heading < html.indexOf('Lead story'));
  assert.ok(html.includes(`Wednesday, 2 December 2026 <span style="color:${COLORS.amber};">&middot;</span> 3 developments <span style="color:${COLORS.amber};">&middot;</span> About 1 minute`));
  assert.ok(text.startsWith(`WHY HUMANOID? DAILY · ${KICKER.toUpperCase()}\nWednesday, 2 December 2026 · 3 developments · About 1 minute\n\nSynthetic subject for the sender tests`));
  assert.equal(readingMinutes({ ...e, stories: Array.from({ length: 10 }, (_, i) => ({ ...story(`s${i}`, 'funding'), summary: 'word '.repeat(40).trim() })) }), 3);
});

test('the unsubscribe placeholder is written once by the footer, in both parts, and never above it', () => {
  const { html, text } = renderEdition(edition());
  for (const [s, mark] of [[html, FOOTER_MARK], [text, TEXT_FOOTER_MARK]]) {
    assert.equal(s.split(UNSUBSCRIBE_PLACEHOLDER).length, 2);
    assert.ok(s.indexOf(UNSUBSCRIBE_PLACEHOLDER) > s.lastIndexOf(mark));
    assert.doesNotMatch(s.slice(0, s.lastIndexOf(mark)), /\{\{|\}\}/);
    assert.equal((s.match(/\{\{\{?|\}\}\}?/g) ?? []).length, 2);
  }
  assert.ok(html.includes(`<a href="${UNSUBSCRIBE_PLACEHOLDER}"`));
  assert.ok(text.includes(`Unsubscribe: ${UNSUBSCRIBE_PLACEHOLDER}`));
});

test('everything is escaped', () => {
  const e = clone(edition());
  e.stories[0].title = 'AT&T\'s "robot" beats <10 ms > target';
  e.stories[0].sources = ['https://news.fixture-source.org/a?x=1&y=2'];
  const { html, text } = renderEdition(e);
  assert.ok(html.includes('AT&amp;T&#39;s &quot;robot&quot; beats &lt;10 ms &gt; target'));
  assert.ok(html.includes('href="https://news.fixture-source.org/a?x=1&amp;y=2"'));
  assert.ok(text.includes('AT&T\'s "robot" beats <10 ms > target'));
  assert.ok(text.includes('Source: https://news.fixture-source.org/a?x=1&y=2'));
});

test('only populated topics are rendered, in the fixed order; the lead appears once', () => {
  const e = clone(edition());
  e.stories = [story('policy-one', 'policy'), story('research-one', 'research')];
  const { html, text } = renderEdition(e);
  assert.ok(html.indexOf('Research &amp; Models') < html.indexOf('Policy &amp; Geopolitics'));
  assert.ok(html.includes('01 &middot; 1 development') && html.includes('02 &middot; 1 development'));
  assert.ok(text.indexOf('01 · RESEARCH & MODELS') < text.indexOf('02 · POLICY & GEOPOLITICS'));
  for (const t of ['Industry', 'Funding', 'Deployments', 'Hardware']) { assert.ok(!html.includes(`${t} &amp;`), t); assert.ok(!text.includes(t.toUpperCase()), t); }
  assert.equal(html.split('Synthetic lead story').length, 2);
  assert.equal(text.split('Synthetic lead story').length, 2);
});

test('rendering is deterministic and the digest covers the JSON, the HTML and the text', () => {
  const a = renderEdition(edition());
  const b = renderEdition(clone(edition()));
  assert.equal(a.html, b.html);
  assert.equal(a.text, b.text);
  assert.equal(a.digest, b.digest);
  assert.match(a.digest, /^[a-f0-9]{64}$/);
  // Key order does not matter: the JSON is canonical.
  const reordered = Object.fromEntries(Object.entries(edition()).reverse());
  assert.equal(renderEdition(reordered).digest, a.digest);
  const changed = clone(edition());
  changed.stories[0].summary += ' One more sentence.';
  assert.notEqual(renderEdition(changed).digest, a.digest);
  assert.notEqual(contentDigest(a.json, a.html, `${a.text} `), a.digest);
  assert.equal(broadcastName(DATE, a.digest), `wh-daily-${DATE}-${a.digest.slice(0, 12)}`);
  assert.equal(a.json, canonicalJson(edition()));
});

// ---------------- Europe/Madrid schedule ----------------

test('14:00 Europe/Madrid is 13:00 UTC in winter and 12:00 UTC in summer, across the DST weeks', () => {
  const expect = {
    '2026-12-02': '13:00', '2026-01-15': '13:00', '2026-07-15': '12:00',
    // Last Sunday of March 2026 is 29 March: the Friday before is CET, the Monday after CEST, the Sunday itself CEST.
    '2026-03-26': '13:00', '2026-03-27': '13:00', '2026-03-29': '12:00', '2026-03-30': '12:00', '2026-03-31': '12:00',
    // Last Sunday of October 2026 is 25 October.
    '2026-10-22': '12:00', '2026-10-23': '12:00', '2026-10-25': '13:00', '2026-10-26': '13:00', '2026-10-27': '13:00',
    // 2027: 28 March and 31 October.
    '2027-03-26': '13:00', '2027-03-29': '12:00', '2027-10-29': '12:00', '2027-11-01': '13:00',
  };
  for (const [date, hm] of Object.entries(expect)) {
    const t = sendInstant(date);
    assert.equal(t.toISOString(), `${date}T${hm}:00.000Z`, date);
    assert.equal(madridDate(t), date);
    assert.equal(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t), '14:00');
  }
});

test('schedule rules: weekdays only, today only, before the cut-off; transition weekends refused', () => {
  const at = (iso) => new Date(iso);
  assert.deepEqual(scheduleProblems('2026-03-27', at('2026-03-27T12:00:00Z')), []);
  assert.deepEqual(scheduleProblems('2026-03-30', at('2026-03-30T11:00:00Z')), []);
  assert.deepEqual(scheduleProblems('2026-10-23', at('2026-10-23T11:49:00Z')), []);
  assert.deepEqual(scheduleProblems('2026-10-26', at('2026-10-26T12:49:00Z')), []);
  for (const d of ['2026-03-28', '2026-03-29', '2026-10-24', '2026-10-25']) assert.ok(scheduleProblems(d, at(`${d}T08:00:00Z`)).some((x) => /weekdays only/.test(x)), d);
  // Late: 10 minutes before 14:00 Madrid is the cut-off.
  assert.ok(scheduleProblems('2026-12-02', at('2026-12-02T12:51:00Z')).some((x) => /too late/.test(x)));
  assert.deepEqual(scheduleProblems('2026-12-02', at('2026-12-02T12:49:00Z')), []);
  assert.ok(scheduleProblems('2026-07-15', at('2026-07-15T11:55:00Z')).some((x) => /too late/.test(x)));
  assert.ok(scheduleProblems('2026-07-15', at('2026-07-15T13:00:00Z')).some((x) => /too late/.test(x)));
  // Summer: 12:30 UTC is already past 14:00 Madrid; in winter it is before.
  assert.ok(scheduleProblems('2026-03-30', at('2026-03-30T12:30:00Z')).some((x) => /too late/.test(x)));
  assert.deepEqual(scheduleProblems('2026-03-27', at('2026-03-27T12:30:00Z')), []);
  // Stale and future.
  assert.ok(scheduleProblems('2026-12-01', BEFORE).some((x) => /not today/.test(x)));
  assert.ok(scheduleProblems('2026-12-03', BEFORE).some((x) => /not today/.test(x)));
  // Madrid's day, not UTC's: 23:30 UTC on 1 Dec is already 2 Dec in Madrid.
  assert.deepEqual(scheduleProblems('2026-12-02', at('2026-12-01T23:30:00Z')), []);
  for (const d of ['2026-02-30', '2026-13-01', '2026-1-1', 'today', '']) { assert.equal(isValidDate(d), false); assert.match(scheduleProblems(d, BEFORE)[0], /not a valid/); assert.throws(() => sendInstant(d)); }
});

// ---------------- The CLI: freeze, ledger, provider ----------------

test('validate and preview never call the network; preview freezes private files', async () => {
  const dir = privateDir();
  const file = editionFile(edition());
  const v = await run(['validate', file], { env: {} });
  assert.equal(v.code, 0, v.stdout);
  assert.equal(v.out.network, 'none');
  const p = await run(['preview', file], { env: { WH_DAILY_DIR: dir } });
  assert.equal(p.code, 0, p.stdout);
  assert.deepEqual(readdirSync(join(dir, DATE)).sort(), ['edition.json', 'email.html', 'email.txt', 'ledger.json', 'manifest.json']);
  const manifest = JSON.parse(readFileSync(join(dir, DATE, 'manifest.json'), 'utf8'));
  assert.equal(manifest.digest, renderEdition(edition()).digest);
  assert.equal(ledgerOf(dir).state, 'frozen');
  // A second preview of the same edition changes nothing.
  const again = await run(['preview', file], { env: { WH_DAILY_DIR: dir } });
  assert.equal(again.out.frozen, 'already frozen, unchanged');
});

test('a full draft and schedule: intent written before each call, the stored id scheduled for 13:00 UTC', async () => {
  const dir = privateDir();
  const env = ENV(dir);
  const fake = fakeResend({
    onCreate: ({ create }) => {
      const l = ledgerOf(dir);
      assert.equal(l.state, 'draft_intent');
      assert.deepEqual([l.events.at(-1).kind, l.events.at(-1).call], ['intent', 'POST /broadcasts']);
      return create();
    },
    onSend: ({ apply, b, body }) => {
      const l = ledgerOf(dir);
      assert.equal(l.state, 'schedule_intent');
      assert.equal(l.events.at(-1).call, `POST /broadcasts/${b.id}/send`);
      assert.equal(body.scheduled_at, '2026-12-02T13:00:00.000Z');
      return apply();
    },
  });
  const d = await run(['draft', editionFile(edition())], { env, fetch: fake.fetch });
  assert.equal(d.code, 0, d.stdout);
  const created = fake.calls.find((c) => c.method === 'POST');
  const r = renderEdition(edition());
  assert.deepEqual(Object.keys(created.body).sort(), ['from', 'html', 'name', 'preview_text', 'segment_id', 'send', 'subject', 'text', 'topic_id']);
  assert.deepEqual([created.body.segment_id, created.body.topic_id, created.body.name, created.body.html, created.body.text, created.body.preview_text, created.body.send], ['seg-0001', 'topic-0001', broadcastName(DATE, r.digest), r.html, r.text, edition().preheader, false]);
  assert.equal(ledgerOf(dir).events.filter((e) => e.kind === 'intent').map((e) => e.call).join(','), `POST /broadcasts,GET /broadcasts/${fake.broadcasts[0].id}`);
  assert.equal(created.host, 'api.resend.com');
  const id = ledgerOf(dir).broadcast_id;
  assert.equal(id, fake.broadcasts[0].id);
  // Drafting again creates nothing.
  const d2 = await run(['draft'], { env, fetch: fake.fetch });
  assert.equal(d2.code, 0);
  assert.equal(fake.posts(), 1);
  const s = await run(['schedule'], { env, fetch: fake.fetch });
  assert.equal(s.code, 0, s.stdout);
  assert.deepEqual([s.out.broadcast_id, s.out.scheduled_at, s.out.state], [id, '2026-12-02T13:00:00.000Z', 'scheduled']);
  const sendCalls = fake.calls.filter((c) => c.path.endsWith('/send'));
  assert.deepEqual(sendCalls.map((c) => c.path), [`/broadcasts/${id}/send`]);
  // Scheduling again sends nothing.
  const s2 = await run(['schedule'], { env, fetch: fake.fetch });
  assert.equal(s2.code, 0);
  assert.equal(fake.calls.filter((c) => c.path.endsWith('/send')).length, 1);
  assert.ok(fake.calls.every((c) => !/contact/i.test(c.path)));
  // Status: scheduled, delivery not established; then sent, still not delivery.
  const st = await run(['status'], { env, fetch: fake.fetch });
  assert.deepEqual([st.out.stage, st.out.delivery], ['scheduled', 'not established']);
  fake.broadcasts[0].status = 'sent';
  const sent = await run(['status'], { env, fetch: fake.fetch });
  assert.deepEqual([sent.out.stage, sent.out.delivery], ['sent', 'not established']);
  fake.broadcasts[0].status = 'draft';
  assert.equal((await run(['status'], { env, fetch: fake.fetch })).out.stage, 'draft');
});

test('summer: the schedule is 12:00 UTC', async () => {
  const dir = privateDir();
  const fake = fakeResend();
  const now = new Date('2026-07-15T09:00:00Z');
  const e = edition('2026-07-15');
  assert.equal((await run(['draft', editionFile(e)], { env: ENV(dir), fetch: fake.fetch, now })).code, 0);
  const s = await run(['schedule'], { env: ENV(dir), fetch: fake.fetch, now });
  assert.equal(s.out.scheduled_at, '2026-07-15T12:00:00.000Z');
});

test('an ambiguous draft (timeout after creation) is reconciled by name without a second POST', async () => {
  const dir = privateDir();
  let first = true;
  const fake = fakeResend({ onCreate: ({ create }) => { if (first) { first = false; create(); throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }); } return create(); } });
  const d = await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(d.code, 3, d.stdout);
  assert.equal(ledgerOf(dir).state, 'draft_unknown');
  const again = await run(['draft'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(again.code, 0, again.stdout);
  assert.match(again.out.note, /reconciled/);
  assert.equal(fake.posts(), 1);
  // Matched in the list by exact name, then read back in full (the list omits topic_id and the content).
  const id0 = fake.broadcasts[0].id;
  assert.deepEqual(fake.calls.filter((c) => c.method === 'GET').map((c) => c.path), ['/broadcasts?limit=100', `/broadcasts/${id0}`]);
  assert.equal(ledgerOf(dir).broadcast_id, fake.broadcasts[0].id);
  const s = await run(['schedule'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(s.code, 0);
  assert.deepEqual(fake.calls.filter((c) => c.path.endsWith('/send')).map((c) => c.path), [`/broadcasts/${fake.broadcasts[0].id}/send`]);
});

test('reconciliation fails closed on a listed broadcast without an id or a name', async () => {
  for (const listItem of [({ id, status }) => ({ id, status }), ({ name, status }) => ({ name, status }), ({ id, status }) => ({ id, name: null, status })]) {
    const dir = privateDir();
    let first = true;
    const fake = fakeResend({ listItem, onCreate: ({ create, reply }) => { if (first) { first = false; create(); return reply(502, { name: 'bad_gateway' }); } return create(); } });
    assert.equal((await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch })).code, 3);
    const again = await run(['draft'], { env: ENV(dir), fetch: fake.fetch });
    assert.equal(again.code, 3, again.stdout);
    assert.match(again.out.error, /without an id or name/);
    assert.equal(ledgerOf(dir).state, 'draft_unknown');
    assert.equal(fake.posts(), 1);
    assert.equal(fake.calls.filter((c) => /^\/broadcasts\/[^/?]+$/.test(c.path)).length, 0, 'an incomplete list item is never read one by one');
  }
});

test('a reconciled draft with the deterministic name but changed content is refused and blocks the day', async () => {
  for (const field of ['html', 'text', 'subject', 'from', 'preview_text', 'topic_id', 'segment_id']) {
    const dir = privateDir();
    let first = true;
    const fake = fakeResend({ onCreate: ({ create, b }) => { if (first) { first = false; create(); b[field] = `${b[field]} edited`; throw Object.assign(new Error('t'), { name: 'TimeoutError' }); } return create(); } });
    assert.equal((await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch })).code, 3);
    const again = await run(['draft'], { env: ENV(dir), fetch: fake.fetch });
    assert.equal(again.code, 3, field);
    assert.match(again.out.error, new RegExp(`differs in ${field}`));
    assert.equal(ledgerOf(dir).state, 'blocked');
    assert.equal(fake.posts(), 1);
    assert.equal((await run(['schedule'], { env: ENV(dir), fetch: fake.fetch })).code, 1);
    assert.equal(fake.calls.filter((c) => c.path.endsWith('/send')).length, 0);
  }
});

test('the draft is read back right after creation: a provider copy that differs, or lacks a field, blocks the day', async () => {
  for (const [field, value] of [['html', 'normalised'], ['text', undefined], ['name', undefined], ['id', undefined], ['id', '00000000-0000-4000-8000-0000000000aa'], ['segment_id', 'seg-other'], ['topic_id', undefined], ['preview_text', 'edited preview'], ['preview_text', undefined]]) {
    const dir = privateDir();
    const fake = fakeResend({ onCreate: ({ create, b }) => { const r = create(); if (value === undefined) delete b[field]; else b[field] = value; return r; } });
    const d = await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch });
    assert.equal(d.code, 3, field);
    assert.match(d.out.error, new RegExp(`(missing|differs in) ${field}`));
    assert.equal(ledgerOf(dir).state, 'blocked');
    assert.equal(ledgerOf(dir).broadcast_id, fake.broadcasts[0]._id);
  }
  assert.deepEqual(READBACK_FIELDS, ['id', 'name', 'segment_id', 'topic_id', 'from', 'subject', 'preview_text', 'html', 'text']);
});

test('schedule refuses a draft whose body, subject or sender was edited in the dashboard after the freeze', async () => {
  for (const [field, edit] of [['html', (v) => v.replace('Synthetic lead story', 'Edited lead story')], ['text', (v) => `${v}\nP.S. edited`], ['subject', () => 'An edited subject'], ['from', () => 'Someone Else <other@send.fixture-source.org>'], ['preview_text', () => 'An edited preview']]) {
    const dir = privateDir();
    const fake = fakeResend();
    assert.equal((await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch })).code, 0);
    fake.broadcasts[0][field] = edit(fake.broadcasts[0][field]);
    const s = await run(['schedule'], { env: ENV(dir), fetch: fake.fetch });
    assert.equal(s.code, 3, field);
    assert.match(s.out.error, new RegExp(`differs in ${field}`));
    assert.equal(ledgerOf(dir).state, 'blocked');
    assert.equal(fake.calls.filter((c) => c.path.endsWith('/send')).length, 0, field);
    assert.equal(fake.broadcasts[0].status, 'draft');
  }
});

test('an unknown outcome stops without a second POST; only an explicit person-confirmed flag retries', async () => {
  const dir = privateDir();
  let first = true;
  const fake = fakeResend({ onCreate: ({ create }) => { if (first) { first = false; throw new TypeError('fetch failed'); } return create(); } });
  assert.equal((await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch })).code, 3);
  const again = await run(['draft'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(again.code, 3);
  assert.match(again.out.error, /unknown .* no broadcast named .* was found\. Nothing was created/);
  assert.equal(fake.posts(), 1);
  const confirmed = await run(['draft', '--confirm-no-broadcast'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(confirmed.code, 0, confirmed.stdout);
  assert.equal(fake.broadcasts.length, 1);
  assert.ok(ledgerOf(dir).events.some((e) => e.kind === 'operator'));
});

test('a duplicate broadcast name blocks the day; nothing is created or scheduled', async () => {
  const dir = privateDir();
  let first = true;
  const fake = fakeResend({ onCreate: ({ create, b }) => { if (first) { first = false; create(); fake.broadcasts.push({ ...b, id: '00000000-0000-4000-8000-0000000000ff' }); throw Object.assign(new Error('t'), { name: 'TimeoutError' }); } return create(); } });
  assert.equal((await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch })).code, 3);
  const again = await run(['draft'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(again.code, 3);
  assert.match(again.out.error, /2 broadcasts are named/);
  assert.equal(ledgerOf(dir).state, 'blocked');
  assert.equal((await run(['draft'], { env: ENV(dir), fetch: fake.fetch })).code, 3);
  assert.equal((await run(['schedule'], { env: ENV(dir), fetch: fake.fetch })).code, 1);
  assert.equal(fake.posts(), 1);
  assert.equal(fake.calls.filter((c) => c.path.endsWith('/send')).length, 0);
});

test('a definite rejection records it and creates nothing; a list failure during reconciliation stops', async () => {
  const dir = privateDir();
  const fake = fakeResend({ onCreate: ({ reply }) => reply(422, { name: 'validation_error', message: 'from domain not verified for daily@send.fixture-source.org' }) });
  const d = await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(d.code, 1);
  assert.equal(ledgerOf(dir).state, 'draft_rejected');
  assert.ok(!JSON.stringify(ledgerOf(dir)).includes('daily@send'), 'provider messages are stored without addresses');
  assert.equal(fake.broadcasts.length, 0);

  const dir2 = privateDir();
  const failing = fakeResend({ onCreate: () => { throw new TypeError('fetch failed'); } });
  assert.equal((await run(['draft', editionFile(edition())], { env: ENV(dir2), fetch: failing.fetch })).code, 3);
  const brokenList = async (url, init) => (init.method === 'GET' ? new Response('oops', { status: 503 }) : failing.fetch(url, init));
  const r = await run(['draft'], { env: ENV(dir2), fetch: brokenList });
  assert.equal(r.code, 3);
  assert.match(r.out.error, /could not list broadcasts/);
});

test('schedule checks the stored draft first: wrong topic or segment blocks; an ambiguous schedule is re-read, not re-created', async () => {
  const dir = privateDir();
  const fake = fakeResend();
  await run(['draft', editionFile(edition())], { env: ENV(dir), fetch: fake.fetch });
  fake.broadcasts[0].topic_id = null;
  const s = await run(['schedule'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(s.code, 3);
  assert.match(s.out.error, /topic_id/);
  assert.equal(ledgerOf(dir).state, 'blocked');

  const dir2 = privateDir();
  let first = true;
  const f2 = fakeResend({ onSend: ({ apply }) => { if (first) { first = false; apply(); throw Object.assign(new Error('t'), { name: 'TimeoutError' }); } return apply(); } });
  await run(['draft', editionFile(edition())], { env: ENV(dir2), fetch: f2.fetch });
  assert.equal((await run(['schedule'], { env: ENV(dir2), fetch: f2.fetch })).code, 3);
  assert.equal(ledgerOf(dir2).state, 'schedule_unknown');
  const again = await run(['schedule'], { env: ENV(dir2), fetch: f2.fetch });
  assert.equal(again.code, 0, again.stdout);
  assert.match(again.out.note, /already scheduled/);
  assert.equal(f2.calls.filter((c) => c.path.endsWith('/send')).length, 1);
  assert.equal(f2.posts(), 1);
});

test('changed frozen bytes, a different edition for a frozen day, and replacement only before any provider call', async () => {
  const dir = privateDir();
  const fake = fakeResend();
  const file = editionFile(edition());
  assert.equal((await run(['preview', file], { env: { WH_DAILY_DIR: dir } })).code, 0);
  const changed = clone(edition());
  changed.subject = 'A corrected synthetic subject';
  const other = editionFile(changed);
  const refused = await run(['preview', other], { env: { WH_DAILY_DIR: dir } });
  assert.equal(refused.code, 1);
  assert.match(refused.out.error, /already frozen with digest/);
  const replaced = await run(['preview', other, '--replace'], { env: { WH_DAILY_DIR: dir } });
  assert.equal(replaced.code, 0, replaced.stdout);
  assert.ok(readdirSync(join(dir, DATE)).some((f) => f.startsWith('superseded-')));
  // Tampering with the frozen HTML stops the draft before any call.
  const html = join(dir, DATE, 'email.html');
  const original = readFileSync(html, 'utf8');
  writeFileSync(html, original.replace('Synthetic lead story', 'Tampered lead story'));
  const d = await run(['draft'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(d.code, 3);
  assert.match(d.out.error, /email\.html: changed after it was frozen/);
  assert.equal(fake.calls.length, 0);
  writeFileSync(html, original);
  chmodSync(html, 0o600);
  assert.equal((await run(['draft'], { env: ENV(dir), fetch: fake.fetch })).code, 0);
  // After a provider call, the frozen copy can no longer be replaced.
  const late = await run(['preview', file, '--replace'], { env: { WH_DAILY_DIR: dir } });
  assert.equal(late.code, 1);
  assert.match(late.out.error, /provider call has been made/);
  // Tampering with edition.json after drafting stops the schedule.
  const json = join(dir, DATE, 'edition.json');
  writeFileSync(json, readFileSync(json, 'utf8').replace('corrected synthetic subject', 'other subject'));
  const s = await run(['schedule'], { env: ENV(dir), fetch: fake.fetch });
  assert.equal(s.code, 3);
  assert.match(s.out.error, /edition\.json: changed after it was frozen/);
  assert.equal(fake.calls.filter((c) => c.path.endsWith('/send')).length, 0);
});

test('a stale, weekend or late run refuses before any call', async () => {
  const dir = privateDir();
  const fake = fakeResend();
  const file = editionFile(edition());
  const late = await run(['draft', file], { env: ENV(dir), fetch: fake.fetch, now: new Date('2026-12-02T12:55:00Z') });
  assert.equal(late.code, 1);
  assert.ok(late.out.problems.some((x) => /too late/.test(x)));
  const nextDay = await run(['draft', file], { env: ENV(dir), fetch: fake.fetch, now: new Date('2026-12-03T09:00:00Z') });
  assert.equal(nextDay.code, 1);
  assert.ok(nextDay.out.problems.some((x) => /stale/.test(x)));
  // Drafted today, scheduled tomorrow: the schedule finds no edition for tomorrow.
  assert.equal((await run(['draft', file], { env: ENV(dir), fetch: fake.fetch })).code, 0);
  assert.equal((await run(['schedule'], { env: ENV(dir), fetch: fake.fetch, now: new Date('2026-12-03T09:00:00Z') })).code, 1);
  const weekend = await run(['schedule'], { env: ENV(dir), fetch: fake.fetch, now: new Date('2026-12-05T09:00:00Z') });
  assert.equal(weekend.code, 1);
  assert.equal(fake.calls.filter((c) => c.path.endsWith('/send')).length, 0);
});

// ---------------- Privacy and configuration ----------------

test('the key never appears in output or files; files are 0600 and directories 0700', async () => {
  const dir = privateDir();
  const fake = fakeResend({ onSend: ({ reply }) => reply(403, { name: 'forbidden', message: `key ${KEY} not allowed` }) });
  const outputs = [];
  for (const argv of [['preview', editionFile(edition())], ['draft'], ['draft', '--dry-run'], ['schedule', '--dry-run'], ['schedule'], ['status']]) {
    const r = await run(argv, { env: ENV(dir), fetch: fake.fetch });
    outputs.push(r.stdout, r.stderr);
  }
  assert.ok(outputs.join('').length > 0);
  for (const s of outputs) assert.ok(!s.includes(KEY), s);
  for (const f of walk(dir)) {
    const st = statSync(f);
    if (st.isDirectory()) assert.equal(st.mode & 0o777, 0o700, f);
    else { assert.equal(st.mode & 0o777, 0o600, f); assert.ok(!readFileSync(f, 'utf8').includes(KEY), f); }
  }
  assert.equal(statSync(dir).mode & 0o777, 0o700);
  assert.equal(ledgerOf(dir).state, 'schedule_rejected');
  assert.ok(JSON.stringify(ledgerOf(dir)).includes('[redacted]'));
});

test('the private directory is refused inside the repository, inside any Git work tree, relative, or open to others', async () => {
  const file = editionFile(edition());
  const inside = await run(['preview', file], { env: { WH_DAILY_DIR: join(REPO_ROOT, 'private-daily') } });
  assert.equal(inside.code, 1);
  assert.match(inside.out.error, /inside the repository/);
  const tree = mkdtempSync(join(tmpdir(), 'wh-daily-git-'));
  mkdirSync(join(tree, '.git'));
  assert.match((await run(['preview', file], { env: { WH_DAILY_DIR: join(tree, 'x') } })).out.error, /inside a Git work tree/);
  assert.match((await run(['preview', file], { env: { WH_DAILY_DIR: 'relative/dir' } })).out.error, /absolute/);
  const open = mkdtempSync(join(tmpdir(), 'wh-daily-open-'));
  chmodSync(open, 0o755);
  assert.match((await run(['preview', file], { env: { WH_DAILY_DIR: open } })).out.error, /readable or writable by others/);
  rmSync(tree, { recursive: true, force: true });
});

test('configuration comes from the environment only; a missing topic is a hard error with no call', async () => {
  const dir = privateDir();
  const file = editionFile(edition());
  for (const flag of ['--api-key=x', '--key', '--topic=t', '--segment=s', '--from=a', '--host=h']) {
    const r = await run(['draft', file, flag], { env: ENV(dir) });
    assert.equal(r.code, 2, flag);
    assert.match(r.out.error, /environment only/);
  }
  const noTopic = await run(['draft', file], { env: ENV(dir, { NEWSLETTER_TOPIC_ID: '' }) });
  assert.equal(noTopic.code, 1);
  assert.ok(noTopic.out.problems.some((x) => /NEWSLETTER_TOPIC_ID: missing; without a topic/.test(x)));
  const dryNoTopic = await run(['draft', file, '--dry-run'], { env: ENV(dir, { NEWSLETTER_TOPIC_ID: '' }) });
  assert.equal(dryNoTopic.code, 1);
  assert.equal((await run(['draft', file], { env: ENV(dir, { NEWSLETTER_RESEND_API_KEY: '' }) })).code, 1);
  // The API host is fixed: setting the old option is refused rather than silently ignored.
  for (const host of ['https://api.resend.com', 'https://api.eu.fixture-source.org', 'http://api.resend.com']) {
    const r = await run(['draft', file], { env: ENV(dir, { NEWSLETTER_API_HOST: host }) });
    assert.equal(r.code, 1, host);
    assert.ok(r.out.problems.some((x) => /NEWSLETTER_API_HOST: not supported; the API host is fixed at https:\/\/api\.resend\.com/.test(x)), host);
  }
  assert.equal((await run(['draft', file], { env: ENV(dir, { NEWSLETTER_FROM: 'no address' }) })).code, 1);
  const fake = fakeResend();
  assert.equal((await run(['draft', file], { env: ENV(dir), fetch: fake.fetch })).code, 0);
  assert.ok(fake.calls.every((c) => c.host === 'api.resend.com'));
});

test('dry runs print the exact requests and never reach the network or write', async () => {
  const dir = privateDir();
  const file = editionFile(edition());
  const env = ENV(dir, { NEWSLETTER_RESEND_API_KEY: '' });
  const d = await run(['draft', file, '--dry-run'], { env });
  assert.equal(d.code, 0, d.stdout);
  const r = renderEdition(edition());
  assert.deepEqual(d.out.request, { method: 'POST', url: 'https://api.resend.com/broadcasts', headers: { Authorization: 'Bearer [redacted]', 'Content-Type': 'application/json' }, body: { segment_id: 'seg-0001', topic_id: 'topic-0001', from: 'Why Humanoid? <daily@send.fixture-source.org>', subject: edition().subject, preview_text: edition().preheader, html: r.html, text: r.text, name: broadcastName(DATE, r.digest), send: false } });
  assert.throws(() => statSync(join(dir, DATE)));
  // After a real preview and draft, the schedule dry run names the stored id and the instant.
  const fake = fakeResend();
  await run(['draft', file], { env: ENV(dir), fetch: fake.fetch });
  const before = fake.calls.length;
  const ledgerBefore = readFileSync(join(dir, DATE, 'ledger.json'), 'utf8');
  const s = await run(['schedule', '--dry-run'], { env, fetch: noNetwork });
  assert.equal(s.code, 0, s.stdout);
  assert.deepEqual(s.out.request, { method: 'POST', url: `https://api.resend.com/broadcasts/${fake.broadcasts[0].id}/send`, headers: { Authorization: 'Bearer [redacted]', 'Content-Type': 'application/json' }, body: { scheduled_at: '2026-12-02T13:00:00.000Z' } });
  assert.equal(fake.calls.length, before);
  assert.equal(readFileSync(join(dir, DATE, 'ledger.json'), 'utf8'), ledgerBefore);
  assert.equal(fake.broadcasts[0].status, 'draft');
});

test('no contacts call is ever made, and the provider wrapper refuses any path outside broadcasts', async () => {
  const seen = [];
  const call = provider({ key: KEY, fetch: async (u) => { seen.push(u); return new Response('{}'); } });
  for (const p of ['/contacts', '/audiences/x/contacts', '/broadcasts/../contacts', '/segments/x', '/emails', '/broadcasts/x/contacts']) await assert.rejects(call('POST', p, {}), /refused provider path/);
  await assert.rejects(call('DELETE', '/broadcasts/x'), /refused provider method/);
  assert.equal(seen.length, 0);
  const src = readFileSync(new URL('./daily-send.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src.replace(/\/contact\/i|contacts endpoint|contact writer|contacts call/g, ''), /contacts/i);
});

test('product status is optional, separate from news counts, and visible before the footer in both parts', () => {
  const base = edition(); const old = renderEdition(base);
  assert.doesNotMatch(old.html + old.text, /What’s new in whyhumanoid/);
  const update = { title: 'Try our locomotion lab', summary: 'Change friction and apply a push in a simulated environment.', url: 'https://whyhumanoid.com/simulators/labs/asimov-1/', link_label: 'Open the lab' };
  const next = { ...base, product_update: update }; assert.deepEqual(editionProblems(next), []);
  const r = renderEdition(next);
  for (const [part, footer] of [[r.html, FOOTER_MARK], [r.text, TEXT_FOOTER_MARK]]) {
    assert.ok(part.includes(update.title)); assert.ok(part.includes(update.summary)); assert.ok(part.includes(update.url));
    assert.ok(part.indexOf('What’s new in whyhumanoid') < part.indexOf(footer));
    assert.equal(part.split(UNSUBSCRIBE_PLACEHOLDER).length - 1, 1);
  }
  assert.match(r.text, /3 developments/); assert.notEqual(r.digest, old.digest);
  assert.ok(readingMinutes({ ...next, product_update: { ...update, summary: 'word '.repeat(190).trim() } }) > readingMinutes(base));
});

test('product updates reject private/external destinations, injection, oversized copy and extra private metadata', () => {
  const valid = { title: 'Try our lab', summary: 'A new published experiment.', url: 'https://whyhumanoid.com/simulators/', link_label: 'Try it' };
  for (const url of ['https://outside.org/lab/', 'https://whyhumanoid.com.evil.org/', 'https://whyhumanoid.com/app/', 'https://whyhumanoid.com/v1/private', 'https://whyhumanoid.com/simulators/?token=private', 'https://whyhumanoid.com/simulators/#internal', 'http://whyhumanoid.com/simulators/']) assert.ok(editionProblems(edition(DATE, { product_update: { ...valid, url } })).length, url);
  for (const patch of [{ summary: '<script>bad</script>' }, { title: '{{injected}}' }, { summary: 'x'.repeat(1001) }, { broadcast_id: 'private' }, { intake_id: 'news_' + '1'.repeat(20) }]) assert.ok(editionProblems(edition(DATE, { product_update: { ...valid, ...patch } })).length);
  assert.ok(editionProblems(edition(DATE, { product_update: null })).length);
});

test('changing a product status note changes the frozen digest and provider drift still blocks scheduling', async () => {
  const update = { title: 'New browser experiment', summary: 'Our lab is available.', url: 'https://whyhumanoid.com/simulators/', link_label: 'Try it' };
  const e = edition(DATE, { product_update: update });
  assert.notEqual(renderEdition(e).digest, renderEdition({ ...e, product_update: { ...update, summary: 'Different reviewed copy.' } }).digest);
  const dir = privateDir(), env = ENV(dir), fake = fakeResend();
  try {
    const draft = await run(['draft', editionFile(e)], { env, fetch: fake.fetch }); assert.equal(draft.code, 0);
    fake.broadcasts[0].html = fake.broadcasts[0].html.replace('Our lab is available.', 'Unreviewed change.');
    const result = await run(['schedule'], { env, fetch: fake.fetch }); assert.notEqual(result.code, 0);
    assert.ok(!fake.calls.some(c => c.path.endsWith('/send')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('editorial note is optional, linked once before the news, separate from the final product update and counts', () => {
  const note = { title: 'Launching on Product Hunt', summary: 'Explore our catalogue and share which evidence helps you plan a deployment.', url: 'https://www.producthunt.com/products/whyhumanoid?launch=whyhumanoid', link_label: 'Explore whyhumanoid on Product Hunt' };
  const update = { title: 'A new public feature', summary: 'A separately verified product improvement.', url: 'https://whyhumanoid.com/agents/', link_label: 'Explore the feature' };
  const e = edition(DATE, { editorial_note: note, product_update: update });
  assert.deepEqual(editionProblems(e), []);
  const rendered = renderEdition(e);
  for (const [part, news, footer] of [[rendered.html, '>Lead story<', FOOTER_MARK], [rendered.text, 'LEAD STORY', TEXT_FOOTER_MARK]]) {
    assert.equal(part.replace(/\s+/g, ' ').split(note.summary).length - 1, 1);
    assert.equal(part.split(note.url).length - 1, 1);
    assert.ok(part.indexOf(note.title) < part.indexOf(news));
    assert.ok(part.indexOf('What’s new in whyhumanoid') > part.indexOf(news));
    assert.ok(part.indexOf(update.summary) < part.indexOf(footer));
    assert.equal(part.split(UNSUBSCRIBE_PLACEHOLDER).length - 1, 1);
  }
  assert.match(rendered.html, /href="https:\/\/www.producthunt.com\/products\/whyhumanoid\?launch=whyhumanoid"/);
  assert.match(rendered.text, /3 developments/);
  assert.notEqual(rendered.digest, renderEdition({ ...e, editorial_note: { ...note, summary: 'Changed approved editorial copy.' } }).digest);
  assert.notEqual(rendered.digest, renderEdition(edition()).digest);
});

test('editorial notes reject malformed payloads, private URLs, injected markup and campaign metadata', () => {
  const note = { title: 'Project news', summary: 'A reviewed project announcement.', url: 'https://www.producthunt.com/products/whyhumanoid?launch=whyhumanoid', link_label: 'Explore the launch' };
  for (const patch of [{ summary: '<script>bad</script>' }, { title: '{{injected}}' }, { summary: 'x'.repeat(1001) }, { url: 'http://localhost/private' }, { url: 'https://example.com/?token=secret' }, { broadcast_id: 'private' }, { intake_id: 'news_' + '1'.repeat(20) }]) assert.ok(editionProblems(edition(DATE, { editorial_note: { ...note, ...patch } })).length, JSON.stringify(patch));
  for (const value of [null, [], [note], 'announcement']) assert.ok(editionProblems(edition(DATE, { editorial_note: value })).length);
});

test('provider drift in an editorial note still prevents scheduling', async () => {
  const note = { title: 'Project launch', summary: 'This is the reviewed editorial announcement.', url: 'https://www.producthunt.com/products/whyhumanoid?launch=whyhumanoid', link_label: 'Explore the launch' };
  const e = edition(DATE, { editorial_note: note });
  const dir = privateDir(), env = ENV(dir), fake = fakeResend();
  try {
    const draft = await run(['draft', editionFile(e)], { env, fetch: fake.fetch }); assert.equal(draft.code, 0);
    fake.broadcasts[0].html = fake.broadcasts[0].html.replace(note.summary, 'An unreviewed replacement.');
    const result = await run(['schedule'], { env, fetch: fake.fetch }); assert.notEqual(result.code, 0);
    assert.ok(!fake.calls.some(c => c.path.endsWith('/send')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------- Lead media ----------------

const VIDEO = { type: 'video', image_url: 'https://pbs.twimg.com/amplify_video_thumb/1234567890/img/SyntheticPoster_1.jpg', url: 'https://x.com/synthetic/status/1234567890', alt: 'Synthetic robot & "bench" view.', credit: 'Synthetic Lab', credit_url: 'https://x.com/synthetic/status/1234567890', width: 2000, height: 720 };
const IMAGE = { ...VIDEO, type: 'image', image_url: 'https://pbs.twimg.com/media/Synthetic-1.png', width: 1000, height: 1600 };
const withMedia = (patch = {}) => edition(DATE, { lead_media: { ...VIDEO, ...patch } });

test('lead media: the accepted origins, each linked to the post or video it comes from', () => {
  const yt = { image_url: 'https://i.ytimg.com/vi/abcdefghi_1/maxresdefault.jpg', width: 1280, height: 720 };
  for (const patch of [{}, IMAGE, { ...yt, url: 'https://www.youtube.com/watch?v=abcdefghi_1' }, { ...yt, url: 'https://youtu.be/abcdefghi_1' },
    { type: 'image', image_url: 'https://whyhumanoid.com/assets/daily/synthetic.jpg', url: 'https://news.fixture-source.org/article' }]) assert.deepEqual(editionProblems(withMedia(patch)), [], JSON.stringify(patch));
  const mismatched = [{ url: 'https://news.fixture-source.org/article' }, { type: 'image' }, { ...yt, url: 'https://www.youtube.com/watch?v=zzzzzzzzzzz' }, { ...yt, type: 'image', url: 'https://youtu.be/abcdefghi_1' }];
  for (const patch of mismatched) assert.ok(editionProblems(withMedia(patch)).some((x) => /^lead_media\.(?:url|type):/.test(x)), JSON.stringify(patch));
});

test('lead media: unsafe addresses, foreign origins, markup, missing or extra fields and unlikely sizes are refused, located', () => {
  const poster = VIDEO.image_url;
  const cases = {
    image_url: [`${poster}?name=large`, `${poster}#x`, poster.replace('https:', 'http:'), poster.replace('https://', 'https://user:pw@'), poster.replace('.jpg', '.svg'), poster.replace('pbs.twimg.com', 'pbs.twimg.com.evil.org'), poster.replace('pbs.twimg.com', 'PBS.twimg.com'), poster.replace('/img/', '/img/../'), 'data:image/png;base64,AAAA', 'javascript:alert(1)', 'https://cdn.evil.org/a.jpg', 'https://whyhumanoid.com/app/a.jpg', 'https://pbs.twimg.com/media/a.jpg"onerror="x', null],
    url: [`${VIDEO.url}?s=20`, `${VIDEO.url}?utm_source=x`, `${VIDEO.url}#t`, 'javascript:alert(1)', 'http://x.com/synthetic/status/1', 'https://user@x.com/synthetic/status/1', '<iframe src=x>', undefined],
    credit_url: ['https://x.com/synthetic?ref=1', 'https://www.youtube.com/watch?v=abcdefghi_1&si=track', 'data:text/html,x', 'https://localhost/x', ''],
    alt: ['', '<img src=x>', 'See https://a.org', '{{name}}', 'x'.repeat(301), 5],
    credit: ['', '<b>Lab</b>', 'x'.repeat(81), null],
    width: [0, 1, 199, 9000, 640.5, '2000', null],
    height: [-720, NaN, '720'],
    type: ['iframe', 'gif', '', null],
  };
  for (const [field, values] of Object.entries(cases)) for (const v of values) assert.ok(editionProblems(withMedia({ [field]: v })).some((x) => x.startsWith(`lead_media.${field}:`)), `${field}=${String(v)}`);
  assert.ok(editionProblems(withMedia({ width: 4001, height: 1000 })).some((x) => /ratio/.test(x)));
  assert.ok(editionProblems(withMedia({ html: '<video autoplay>' })).includes('lead_media: unknown field html'));
  for (const v of [null, [], [VIDEO], 'https://x.com/a/status/1']) assert.deepEqual(editionProblems(edition(DATE, { lead_media: v })), ['lead_media: must be an object']);
  for (const k of Object.keys(VIDEO)) { const e = withMedia(); delete e.lead_media[k]; assert.ok(editionProblems(e).includes(`lead_media: missing ${k}`), k); }
  // Only the lead has media: neither the lead story object nor another story accepts it.
  for (const at of ['lead', 'story']) { const e = clone(edition()); (at === 'lead' ? e.lead : e.stories[0]).lead_media = VIDEO; assert.ok(editionProblems(e).some((x) => /unknown field lead_media/.test(x)), at); }
});

test('lead media in the email: one linked still inside the lead, a text link and credit, and nothing else changes', () => {
  const plain = renderEdition(edition());
  const { html, text, json, digest } = renderEdition(withMedia());
  assert.deepEqual(JSON.parse(json).lead_media, VIDEO);
  assert.doesNotMatch(html, /<(?:video|iframe|script|object|embed|style|svg)\b|autoplay/i);
  const linked = html.match(/<a href="([^"]+)"[^>]*><img src="([^"]+)" width="(\d+)" height="(\d+)" alt="([^"]*)" style="([^"]*)"><\/a>/);
  assert.deepEqual(linked.slice(1, 6), [VIDEO.url, VIDEO.image_url, '531', '191', 'Synthetic robot &amp; &quot;bench&quot; view.']);
  assert.match(linked[6], /width:100%;max-width:531px;height:auto;/);
  assert.match(html, new RegExp(`<a href="${VIDEO.url}"[^>]*>Watch the video</a>.*Credit: <a href="${VIDEO.credit_url}"[^>]*>Synthetic Lab</a>`));
  assert.equal(html.split(VIDEO.image_url).length, 2);
  const at = html.indexOf(VIDEO.image_url);
  assert.ok(html.indexOf('Synthetic lead story</h2>') < at && at < html.indexOf('The synthetic lead summary') && at < html.indexOf('01 &middot;'));
  assert.ok(text.includes(`Synthetic lead story\n\nVideo: ${VIDEO.alt}\nWatch the video: ${VIDEO.url}\nCredit: Synthetic Lab (${VIDEO.credit_url})\n\nThe synthetic lead summary.`));
  // Removing the media block gives back the plain email: same count, reading time, topics and footer.
  assert.equal(html.replace(/<p [^>]*><a [^>]*><img src="https:\/\/pbs[\s\S]*?<\/p>\n<p [\s\S]*?<\/p>\n/, ''), plain.html);
  assert.equal(text.replace(/Video: [\s\S]*?\n\n/, ''), plain.text);
  // Every reviewed field is in the digest, including the size.
  const digests = [plain.digest, digest, ...[{ alt: 'Another view.' }, { credit: 'Another Lab' }, { credit_url: 'https://x.com/synthetic' }, { url: 'https://x.com/synthetic/status/2' }, { image_url: VIDEO.image_url.replace('_1', '_2') }, { width: 2001 }, { height: 721 }].map((x) => renderEdition(withMedia(x)).digest)];
  assert.equal(new Set(digests).size, digests.length);
  // A tall image keeps its proportions within the height limit; the label says it is an image.
  const tall = renderEdition(withMedia(IMAGE));
  assert.match(tall.html, /width="400" height="640"/);
  assert.ok(tall.html.includes('>View the original image</a>') && tall.text.includes(`Image: ${IMAGE.alt}\nView the original image: ${IMAGE.url}`));
});

test('lead media: a provider copy whose image, link or credit differs is never scheduled', async () => {
  for (const [field, from, to] of [['html', VIDEO.image_url, VIDEO.image_url.replace('_1', '_2')], ['html', '>Synthetic Lab<', '>Someone else<'], ['text', `Watch the video: ${VIDEO.url}`, 'Watch the video: https://x.com/other/status/1']]) {
    const dir = privateDir(), env = ENV(dir), fake = fakeResend();
    assert.equal((await run(['draft', editionFile(withMedia())], { env, fetch: fake.fetch })).code, 0);
    assert.ok(fake.broadcasts[0][field].includes(from));
    fake.broadcasts[0][field] = fake.broadcasts[0][field].replace(from, to);
    const s = await run(['schedule'], { env, fetch: fake.fetch });
    assert.equal(s.code, 3);
    assert.match(s.out.error, new RegExp(`differs in ${field}`));
    assert.equal(ledgerOf(dir).state, 'blocked');
    assert.ok(!fake.calls.some((c) => c.path.endsWith('/send')));
  }
});

test('editions from before lead media keep the exact bytes and digest of the renderer that preceded it', () => {
  // One SHA-256 over "date digest" of each edition published up to 21 Dec 2026, computed before the field existed.
  const old = readDailyWeb(new URL('../', import.meta.url)).filter((r) => r.edition.date <= '2026-12-21').reverse();
  assert.equal(old.length, 12);
  assert.ok(old.every((r) => !('lead_media' in r.edition)));
  assert.equal(createHash('sha256').update(old.map((r) => `${r.edition.date} ${renderEdition(r.edition).digest}`).join('\n')).digest('hex'), '9efa717fbca308840cbccac6d2fc625e07c3c4d5975c579c194f707987c70192');
});

test('email branding changes on Dec 28 while earlier frozen copy keeps its original identity', () => {
  const historical = renderEdition(edition('2026-12-23'), { now: new Date('2026-12-23T09:00:00Z') });
  const current = renderEdition(edition('2026-12-28'), { now: new Date('2026-12-28T09:00:00Z') });
  assert.match(historical.text, /^WHY HUMANOID\? DAILY/);
  assert.match(historical.text, /Why Humanoid\? by Integrarobot: https:\/\/whyhumanoid\.com\//);
  assert.match(current.text, /^Whyhumanoid Daily/);
  assert.doesNotMatch(current.html + current.text, /Integrarobot/i);
  assert.doesNotMatch(current.html.replace(/alt="Why Humanoid\?"/g, '') + current.text, /Why Humanoid\?/);
  assert.match(current.text, /Whyhumanoid: https:\/\/whyhumanoid\.com\//);
  assert.equal(current.html.split(UNSUBSCRIBE_PLACEHOLDER).length, 2);
  assert.equal(current.text.split(UNSUBSCRIBE_PLACEHOLDER).length, 2);
  assert.equal(current.html.split(ICON_URL).length, 3);
});
