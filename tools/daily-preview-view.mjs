// The daily briefing preview (Javier, 2 Dec 2026): a visual mockup of a possible Why Humanoid? daily email, shown at
// the top of /news/ only, before the dated archive. Its content is a small reviewed fixture,
// editorial/daily-preview.json: a pilot edition whose stories are grouped into one illustrative day, so it carries no
// date and never joins the archive, the sitemap, the company histories or any export. It is an illustrative sample,
// not a current issue, and has no form or button of its own: the signup for the real briefing sits above it
// (tools/daily-signup-view.mjs, 2 Dec 2026). Static HTML, readable without JavaScript, styled by
// assets/daily-preview.css.
import { readFileSync } from 'node:fs';
import { BRAND_LOGO_URL } from './brand-view.mjs';
import { esc, inline } from './editorial-view.mjs';
import { findLinks } from './editorial-model.mjs';

export const DAILY_PREVIEW_FILE = 'editorial/daily-preview.json';
export const DAILY_SECTIONS = [
  ['research', 'Research & Models'],
  ['industry', 'Industry & Products'],
  ['funding', 'Funding & Deals'],
  ['deployments', 'Deployments & Operations'],
  ['hardware', 'Hardware & Infrastructure'],
];
export const DAILY_LABEL = 'Pilot edition · Stories grouped into one illustrative day';
export const ARCHIVE_ID = 'news-archive';
const KEYS = ['version', 'note', 'label', 'kicker', 'edition', 'reading_time', 'subject', 'preview', 'greeting', 'glance', 'lead', 'sections', 'closing'];

export const readDailyPreview = (root) => JSON.parse(readFileSync(new URL(DAILY_PREVIEW_FILE, root), 'utf8'));

// Markdown links of a text, in order.
export const dailyLinks = (text) => findLinks(String(text ?? '')).filter((l) => !l.image).map((l) => l.url);
// Every story once: the lead, then each section's stories in order.
export const dailyStories = (p) => [p.lead.paragraphs.join('\n\n'), ...p.sections.flatMap((s) => s.stories)];
export const dailyUrls = (p) => dailyStories(p).flatMap(dailyLinks);

export function dailyPreviewProblems(p) {
  const out = [];
  const extra = Object.keys(p ?? {}).filter((k) => !KEYS.includes(k));
  if (!p || p.version !== 1 || extra.length) return [`${DAILY_PREVIEW_FILE}: expected version 1 with ${KEYS.join(', ')}`];
  for (const k of ['label', 'kicker', 'edition', 'reading_time', 'subject', 'preview', 'greeting', 'closing']) if (typeof p[k] !== 'string' || !p[k].trim()) out.push(`${k} is required`);
  if (p.label !== DAILY_LABEL) out.push(`label must read "${DAILY_LABEL}"`);
  if (!Array.isArray(p.glance) || !p.glance.length) out.push('glance needs its lines');
  if (!p.lead?.heading || !Array.isArray(p.lead?.paragraphs) || !p.lead.paragraphs.length) out.push('lead needs a heading and paragraphs');
  if (!Array.isArray(p.sections) || p.sections.map((s) => [s.id, s.title].join('|')).join(',') !== DAILY_SECTIONS.map((s) => s.join('|')).join(',')) out.push(`sections must be, in order: ${DAILY_SECTIONS.map((s) => s[1]).join(', ')}`);
  for (const s of p.sections ?? []) if (!Array.isArray(s.stories) || !s.stories.length) out.push(`${s.id}: no stories`);
  const stories = Array.isArray(p.sections) && p.lead ? dailyStories(p) : [];
  stories.forEach((t, i) => {
    if (!dailyLinks(t).length) out.push(`story ${i + 1} has no source link`);
    if (/!\[/.test(t)) out.push(`story ${i + 1} has an image`);
  });
  const all = [p.subject, p.preview, p.greeting, ...(p.glance ?? []), p.closing, ...stories].join('\n');
  for (const u of dailyLinks(all)) if (!/^https:\/\//.test(u) || /docs\.google|drive\.google|sheets\.google|localhost|file:/i.test(u)) out.push(`not a public https source: ${u}`);
  if (/\b\d{4}-\d{2}-\d{2}\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(`${p.subject} ${p.preview} ${p.greeting} ${p.kicker} ${p.edition}`)) out.push('the pilot edition carries no date');
  if (/\bpolicy\b/i.test(p.sections?.map((s) => s.title).join(' ') ?? '')) out.push('no Policy section');
  if (/@[a-z0-9-]+\.[a-z]/i.test(all) || /unsubscribe|sign up|subscribe now/i.test(all)) out.push('no address, subscription or sign-up copy');
  return out;
}

// A bold source lead written as **[Company](url)** becomes one bold link.
const md = (text) => inline(String(text).replace(/\*\*\[([^\]]+)\]\(([^)\s]+)\)\*\*/g, '[**$1**]($2)'));
const pad = (n) => String(n).padStart(2, '0');

export function renderDailyPreview(p) {
  const problems = dailyPreviewProblems(p);
  if (problems.length) throw new Error(`${DAILY_PREVIEW_FILE}: ${problems.join('; ')}`);
  const count = dailyStories(p).length;
  const sections = p.sections.map((s, i) => `<section class="dp-sec" aria-labelledby="dp-sec-${s.id}">
<p class="dp-num">${pad(i + 1)} · ${esc(s.stories.length)} ${s.stories.length === 1 ? 'development' : 'developments'}</p>
<h4 id="dp-sec-${s.id}">${esc(s.title)}</h4>
${s.stories.map((t) => `<p class="dp-row">${md(t)}</p>`).join('\n')}
</section>`).join('\n');
  return `<section class="dp" id="daily-briefing" aria-labelledby="dp-h">
<div class="dp-intro">
<p class="dp-eyebrow">The daily briefing</p>
<h2 id="dp-h">An email preview</h2>
<p class="dp-label">${esc(p.label)}</p>
<p class="dp-about">How a daily Why Humanoid? email could look, with ${count} real developments and their sources. It is an illustrative sample, not a current issue: the daily briefing will be sent to confirmed subscribers once it starts, and these stories are not part of the dated archive below.</p>
<p class="dp-skip"><a href="#${ARCHIVE_ID}">Jump to news archive</a></p>
</div>
<div class="dp-frame">
<dl class="dp-envelope">
<div><dt>Subject</dt><dd>${esc(p.subject)}</dd></div>
<div><dt>Preview</dt><dd>${esc(p.preview)}</dd></div>
</dl>
<article class="dp-mail" aria-labelledby="dp-subject">
<header class="dp-mast"><img src="${BRAND_LOGO_URL}" width="28" height="28" alt=""><span class="dp-word">Why Humanoid?</span><span class="dp-ed">${esc(p.edition)}</span></header>
<p class="dp-kicker">${esc(p.kicker)}</p>
<h3 class="dp-subject" id="dp-subject">${esc(p.subject)}</h3>
<p class="dp-meta"><span>${count} developments</span><span>${esc(p.reading_time)}</span></p>
<p class="dp-greet">${md(p.greeting)}</p>
<section class="dp-glance" aria-labelledby="dp-glance-h">
<h4 id="dp-glance-h">Today at a glance</h4>
<ul>${p.glance.map((g) => `<li>${md(g)}</li>`).join('')}</ul>
</section>
<section class="dp-lead" aria-labelledby="dp-lead-h">
<p class="dp-num">Lead story</p>
<h4 id="dp-lead-h">${esc(p.lead.heading)}</h4>
${p.lead.paragraphs.map((t) => `<p>${md(t)}</p>`).join('\n')}
</section>
${sections}
<footer class="dp-foot">
<p>${md(p.closing)}</p>
<p class="dp-sign"><img src="${BRAND_LOGO_URL}" width="18" height="18" alt=""><span>Why Humanoid? · ${esc(p.kicker)} · ${esc(p.edition)}</span></p>
</footer>
</article>
</div>
</section>
<h2 class="dp-archive" id="${ARCHIVE_ID}">News archive</h2>`;
}
