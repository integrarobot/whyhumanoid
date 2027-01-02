import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderEdition } from './daily-edition-render.mjs';
import { publicationRecord, savePublication } from './publish-daily-web.mjs';
import { dailyGroupId, dailyNewsGroup, dailyPath, dailyWebProblems, readDailyWeb } from './daily-web-model.mjs';
import { renderDailyWeb } from './daily-web-view.mjs';
import { editorialPages, editorialUrls } from './editorial-view.mjs';

const root = new URL('../', import.meta.url);
const real = () => readDailyWeb(root)[0];
function packet(date = '2026-12-04', transform = () => {}) {
  const e = structuredClone(real().edition);
  e.date = date; e.edition_id = `wh-daily-${date}`; e.review.reviewed_at = `${date}T10:00:00Z`;
  e.lead.id = 'news_' + '1'.repeat(20); e.lead.intake_id = e.lead.id;
  delete e.lead_media; // the latest real edition may carry it; each test adds its own
  e.stories = [e.stories[0]]; e.stories[0].id = 'news_' + '2'.repeat(20); e.stories[0].intake_id = e.stories[0].id;
  transform(e);
  const r = renderEdition(e);
  const frozen = { 'edition.json': r.json, 'email.html': r.html, 'email.txt': r.text };
  const manifest = { format: 'wh-daily-frozen', version: 1, date, edition_id: e.edition_id, digest: r.digest, broadcast_name: 'synthetic-only', files: Object.fromEntries(Object.entries(frozen).map(([name, text]) => [name, { bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') }])) };
  const receipt = { ok: true, command: 'status', stage: 'sent', frozen_integrity: 'ok', date, digest: r.digest, broadcast_name: manifest.broadcast_name, broadcast_id: 'synthetic-only', provider: { status: 'sent', sent_at: `${date}T13:00:00Z` } };
  return { e, frozen, manifest, receipt };
}
const publish = (p) => publicationRecord(p.e, p.manifest, p.receipt, p.frozen);

test('public order follows the sent email topic order even when private input interleaves topics', () => {
  const p = packet('2026-12-04', (e) => {
    e.stories[0].topic = 'research';
    const industry = { ...e.stories[0], topic: 'industry', title: 'Synthetic industry update', id: 'news_' + '3'.repeat(20), intake_id: 'news_' + '3'.repeat(20) };
    e.stories.unshift(industry);
  });
  assert.deepEqual(p.e.stories.map(s => s.topic), ['industry', 'research']);
  assert.deepEqual(publish(p).edition.stories.map(s => s.topic), ['research', 'industry']);
});

test('only the exact frozen and sent edition can be projected; private intake and campaign fields are excluded', () => {
  const p = packet(); const r = publish(p);
  assert.equal(r.edition.lead.summary, p.e.lead.summary);
  assert.deepEqual(r.edition.lead.sources, p.e.lead.sources);
  assert.doesNotMatch(JSON.stringify(r), /news_[a-f0-9]{20}|intake_id|broadcast_id|segment_id|topic_id/);
  for (const change of [p => { p.receipt.stage = 'scheduled'; }, p => { p.receipt.digest = '0'.repeat(64); }, p => { p.frozen['email.html'] += 'changed'; }, p => { p.e.lead.summary += 'changed'; }]) {
    const bad = packet(); change(bad); assert.throws(() => publish(bad));
  }
});

test('publication replay is idempotent and an older published edition cannot be overwritten', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daily-web-'));
  try { const file = join(dir, 'edition.json'); const r = publish(packet());
    assert.equal(savePublication(r, file), true); const before = readFileSync(file, 'utf8');
    assert.equal(savePublication(r, file), false); assert.equal(readFileSync(file, 'utf8'), before);
    const changed = structuredClone(r); changed.edition.subject += ' changed'; assert.throws(() => savePublication(changed, file), /immutable/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('publishing the next edition moves the old stories below the archive without losing old URLs or order', () => {
  const old = publish(packet('2026-12-03')); const next = publish(packet());
  const editions = [next, old];
  const store = { config: { published: true, embargo_until: '2026-11-27', scope: { years: [2025, 2026] } }, inventory: { editions: [] }, editions: new Map(), roundups: new Map(editions.map(r => [dailyGroupId(r.edition.date), dailyNewsGroup(r)])), daily: editions };
  const options = { today: '2026-12-04', page: ({ body }) => body, crumbs: () => '', assetVersion: () => 'x' };
  const make = (r) => editorialPages(store, { ...options, newsTop: { html: renderDailyWeb(r, { latest: true }) + '<h2 id="news-archive">News archive</h2>', omitGroupId: dailyGroupId(r.edition.date) } });
  const before = make(old); const after = make(next); const html = after.get('news/index.html');
  const cut = html.indexOf('<h2 id="news-archive">');
  assert.ok(html.slice(0, cut).includes('datetime="2026-12-04"'));
  assert.ok(html.slice(cut).includes('id="roundup-2026-12-03-why-humanoid-daily"'));
  assert.ok(!html.slice(cut).includes('id="roundup-2026-12-04-why-humanoid-daily"'));
  for (const [file, body] of before) if (file !== 'news/index.html') assert.equal(after.get(file), body, file);
  assert.ok(editorialUrls(store, { today: '2026-12-04' }).includes(dailyPath('2026-12-03')));
  assert.ok(html.indexOf('data-daily-story="daily-2026-12-04-01"') < html.indexOf('data-daily-story="daily-2026-12-04-02"'));
});

test('the real latest edition is complete, dated and escaped, with no email-only footer or pilot copy', () => {
  const record = real(); const html = renderDailyWeb(record, { latest: true });
  assert.equal((html.match(/data-daily-story=/g) ?? []).length, 1 + record.edition.stories.length);
  assert.ok(html.includes('Latest briefing')); assert.ok(html.includes(record.edition.date));
  assert.doesNotMatch(html, /Pilot edition|An email preview|\{\{|unsubscribe|<script|onsubmit=/i);
  for (const s of [record.edition.lead, ...record.edition.stories]) for (const u of s.sources) assert.ok(html.includes(u.replaceAll('&', '&amp;')));
  const hostile = structuredClone(record); hostile.edition.intro = '<script>alert(1)</script>';
  assert.ok(renderDailyWeb(hostile).includes('&lt;script&gt;')); assert.doesNotMatch(renderDailyWeb(hostile), /<script>/);
});

test('a sent product update survives public projection without becoming another sector story', () => {
  const update = { title: 'Try a published simulation', summary: 'A new lab, not a physical robot test.', url: 'https://whyhumanoid.com/simulators/labs/asimov-1/', link_label: 'Try the lab' };
  const p = packet('2026-12-15', e => { e.product_update = update; });
  const record = publish(p); assert.deepEqual(record.edition.product_update, update);
  assert.equal(dailyNewsGroup(record).items.length, 2);
  const html = renderDailyWeb(record); assert.match(html, /What’s new in whyhumanoid/); assert.ok(html.includes(update.summary));
  assert.ok(html.indexOf('id="product-update"') < html.indexOf('<footer'));
  assert.ok(html.includes('href="' + update.url + '"'));
  const altered = structuredClone(p); altered.e.product_update.summary = 'Unreviewed replacement'; assert.throws(() => publish(altered));
  const scheduled = structuredClone(p); scheduled.receipt.stage = 'scheduled'; assert.throws(() => publish(scheduled));
});

test('a sent editorial note retains its exact public copy and link without becoming a news or catalogue item', () => {
  const note = { title: 'Launching on Product Hunt', summary: 'A reviewed first-party editorial announcement.', url: 'https://www.producthunt.com/products/whyhumanoid?launch=whyhumanoid', link_label: 'Explore whyhumanoid on Product Hunt' };
  const p = packet('2026-12-29', e => { e.editorial_note = note; });
  const record = publish(p); assert.deepEqual(record.edition.editorial_note, note);
  const html = renderDailyWeb(record);
  assert.equal(dailyNewsGroup(record).items.length, 2);
  assert.equal((html.match(/data-daily-story=/g) ?? []).length, 2);
  assert.equal(html.split(note.summary).length - 1, 1);
  assert.ok(html.includes('href="' + note.url + '"'));
  assert.ok(html.indexOf('id="editorial-note"') < html.indexOf('class="dp-lead"'));
  assert.ok(html.indexOf('id="product-update"') > html.indexOf('class="dp-lead"'));
  const changed = structuredClone(p); changed.e.editorial_note.summary += ' Changed'; assert.throws(() => publish(changed));
  const scheduled = structuredClone(p); scheduled.receipt.stage = 'scheduled'; assert.throws(() => publish(scheduled));
});

test('sent lead media is projected exactly, shown once in the lead as a linked still, and is not another story', () => {
  const media = { type: 'video', image_url: 'https://pbs.twimg.com/amplify_video_thumb/1234567890/img/SyntheticPoster_1.jpg', url: 'https://x.com/synthetic/status/1234567890', alt: 'Synthetic "bench" view.', credit: 'Synthetic Lab', credit_url: 'https://x.com/synthetic', width: 2000, height: 720 };
  const p = packet('2026-12-22', (e) => { e.lead_media = { ...media }; });
  const record = publish(p);
  assert.deepEqual(record.edition.lead_media, media);
  const plain = structuredClone(record); delete plain.edition.lead_media;
  assert.deepEqual(dailyNewsGroup(record), dailyNewsGroup(plain));
  const html = renderDailyWeb(record);
  const figure = html.match(/<figure data-lead-media="video"[\s\S]*?<\/figure>/)[0];
  assert.equal(html.replace(figure, ''), renderDailyWeb(plain));
  // Media attribution must not be interpreted as another story source by the
  // publication verifier's .dp-sources extraction.
  assert.doesNotMatch(figure, /class="dp-sources"/);
  const sourceBlocks = (s) => s.match(/<[^>]+class="dp-sources"[^>]*>[\s\S]*?<\/p>/g);
  assert.deepEqual(sourceBlocks(html), sourceBlocks(renderDailyWeb(plain)));
  assert.ok(html.indexOf('class="dp-lead"') < html.indexOf(figure) && html.indexOf(figure) < html.indexOf('data-daily-story="daily-2026-12-22-02"'));
  assert.match(figure, /<a href="https:\/\/x\.com\/synthetic\/status\/1234567890"[^>]*><img src="https:\/\/pbs\.twimg\.com\/[^"]+" width="680" height="245" alt="Synthetic &quot;bench&quot; view\."/);
  assert.match(figure, />Watch the video<\/a> · Credit: <a href="https:\/\/x\.com\/synthetic"[^>]*>Synthetic Lab<\/a>/);
  assert.doesNotMatch(html, /<(?:video|iframe|script|object|embed)\b|autoplay/i);
  const altered = structuredClone(p); altered.e.lead_media.alt = 'Unreviewed replacement'; assert.throws(() => publish(altered));
  const scheduled = structuredClone(p); scheduled.receipt.stage = 'scheduled'; assert.throws(() => publish(scheduled));
  const tampered = structuredClone(record); tampered.edition.lead_media.image_url = 'https://cdn.evil.org/a.jpg';
  assert.ok(dailyWebProblems(tampered).some((x) => x.startsWith('lead_media.image_url:')));
});

test('Daily currency clarification stays separate and fails closed on identity or source changes', async () => {
  const { dailyCorrections, readStore, itemCorrection, readyNewsGroups } = await import('./editorial-model.mjs');
  const { correctionNote } = await import('./editorial-view.mjs');
  const store = readStore(root);
  const record = store.daily.find(r => r.edition.date === '2026-12-29');
  const note = JSON.parse(readFileSync(new URL('editorial/daily-corrections.json', root)))[0];
  const group = readyNewsGroups(store, [], '2026-12-30').find(g => g.id === dailyGroupId(record.edition.date));
  const correction = itemCorrection(store, group, group.items[4]);
  assert.match(correction.text, /US\$899 million/);
  assert.equal(itemCorrection(store, group, group.items[3]), null);
  const before = JSON.stringify(record);
  for (const latest of [true, false]) {
    const html = renderDailyWeb(record, {latest, corrections: store.corrections, renderCorrection: correctionNote});
    assert.equal(html.split(correctionNote(correction)).length, 2);
    assert.ok(html.includes('about $840 million'));
  }
  assert.equal(JSON.stringify(record), before);
  for (const bad of [{date:'2026-02-31'}, {story_id:'daily-2026-12-29-04'}, {original_sha256:'a'.repeat(64)},
    {source_digest:'b'.repeat(64)}, {sources:['http://example.org']}, {sources:['https://user@example.org']}, {private:true}])
    assert.throws(() => dailyCorrections([record], [{...note, ...bad}]), /Invalid Daily correction/);
  assert.throws(() => dailyCorrections([record], [note, note]), /Duplicate/);
  assert.ok(!correctionNote({...note, text:'<script>'}).includes('<script>'));
});
