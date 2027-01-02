// Why Humanoid? Daily: the email template (Javier, 2 Dec 2026). The visual identity Javier approved in the /news/
// mockup (tools/daily-preview-view.mjs, assets/daily-preview.css), translated to email: ink background, bone text,
// amber rules and links, neon lead and glance labels, a serif headline, numbered sections with a short amber rule. Email
// safe: tables, bgcolor and inline CSS only (no <style>, script, class, webfont or SVG); colours that the site mixes
// with color-mix are given here as their solid equivalents on ink. A plain-text part goes with it.
// Deterministic: the same edition always gives the same bytes, so the content digest is stable. The only provider
// placeholder, {{{RESEND_UNSUBSCRIBE_URL}}}, is written by the template footer and never comes from content (the model
// refuses {{ and }} anywhere in an edition). There is no "view online" link: editions are not published on the web.
import { createHash } from 'node:crypto';
import { assertEdition, canonicalJson, leadMediaLabel, leadMediaSize, populatedTopics, TIME_ZONE } from './daily-edition-model.mjs';

export const RENDERER_VERSION = 2;
export const UNSUBSCRIBE_PLACEHOLDER = '{{{RESEND_UNSUBSCRIBE_URL}}}';
export const ICON_URL = 'https://whyhumanoid.com/assets/whyhumanoid-icon-256.png';
export const SITE_URL = 'https://whyhumanoid.com/';
export const KICKER = 'Robotics & Physical AI Daily';
export const FOOTER_MARK = '<!-- wh-daily-footer -->';
export const TEXT_FOOTER_MARK = '\n-- \n';
export const PRODUCT_UPDATE_LABEL = 'What’s new in whyhumanoid';

// Javier, 28 Dec 2026: email copy uses Whyhumanoid only. Keep earlier frozen
// editions byte-identical; the original logo image and its alternative text stay intact.
const emailBrand = (e) => e.date >= '2026-12-28' ? 'Whyhumanoid' : 'Why Humanoid?';

// assets/pages.css tokens; bone-2, bone-3, line and line-2 are bone mixed over ink-1 at 72, 58, 10 and 22 per cent.
export const COLORS = { ink0: '#0B0C0E', ink1: '#111316', bone: '#EAE6DD', bone2: '#ADABA5', bone3: '#8F8D89', line: '#27282A', line2: '#414142', amber: '#F0A23B', amberHi: '#FFBA5E', neon: '#B9FA69' };
const C = COLORS;
const SERIF = "font-family:Georgia,'Times New Roman',Times,serif;";
const SANS = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";
const MONO = "font-family:ui-monospace,Menlo,Consolas,'Courier New',monospace;";
const WRAP = 'word-wrap:break-word;overflow-wrap:break-word;';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const host = (u) => new URL(u).hostname.replace(/^www\./, '');
const pad = (n) => String(n).padStart(2, '0');

// "Wednesday, 2 December 2026" and "2 Dec 2026", from the calendar date alone (noon UTC never crosses a date line).
const fmt = (date, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(`${date}T12:00:00Z`));
export const longDate = (date) => fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const shortDate = (date) => fmt(date, { day: 'numeric', month: 'short', year: 'numeric' });

// The count and reading time of the edition heading: every story once, about 200 words a minute.
export const developments = (e) => 1 + e.stories.length;
export function readingMinutes(e) {
  const words = [e.subject, e.intro, ...(e.glance ?? []), ...(e.editorial_note ? [e.editorial_note.title, e.editorial_note.summary] : []), e.lead.title, e.lead.summary, ...e.stories.flatMap((s) => [s.title, s.summary]), ...(e.product_update ? [e.product_update.title, e.product_update.summary] : [])].filter(Boolean).join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}
const countLine = (e) => { const n = developments(e); return `${n} ${n === 1 ? 'development' : 'developments'}`; };
const readLine = (e) => { const m = readingMinutes(e); return `About ${m} ${m === 1 ? 'minute' : 'minutes'}`; };

const label = (text, color) => `<p style="margin:0 0 4px 0;${MONO}font-size:11px;line-height:17px;letter-spacing:2px;text-transform:uppercase;color:${color};">${text}</p>`;
const sourcesHtml = (urls) => `<p style="margin:8px 0 0 0;${MONO}font-size:12px;line-height:19px;letter-spacing:0.5px;color:${C.bone3};${WRAP}">Sources: ${urls.map((u) => `<a href="${esc(u)}" style="color:${C.amberHi};text-decoration:underline;">${esc(host(u))}</a>`).join(` <span style="color:${C.amber};">&middot;</span> `)}</p>`;
const para = (text, size = 16, color = C.bone) => `<p style="margin:0;${SANS}font-size:${size}px;line-height:${Math.round(size * 1.65)}px;color:${color};${WRAP}">${esc(text)}</p>`;
const spacer = (h) => `<div style="height:${h}px;line-height:${h}px;font-size:0;">&nbsp;</div>`;
const row = (inner, padding) => `<tr><td style="padding:${padding};">${inner}</td></tr>`;

// A section opens with a hairline across the column and a 64 px amber rule at its start, as in the mockup.
const sectionRule = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="64" height="2" bgcolor="${C.amber}" style="width:64px;height:2px;background-color:${C.amber};font-size:0;line-height:0;">&nbsp;</td><td height="2" style="height:2px;font-size:0;line-height:0;border-top:1px solid ${C.line2};">&nbsp;</td></tr></table>`;

const storyHtml = (s, last) => `<tr><td style="padding:14px 0;${last ? '' : `border-bottom:1px solid ${C.line};`}">
<h3 style="margin:0 0 6px 0;${SANS}font-size:17px;line-height:24px;font-weight:600;color:${C.bone};${WRAP}">${esc(s.title)}</h3>
${para(s.summary)}
${sourcesHtml(s.sources)}
</td></tr>`;

// The lead's image, or a video's official still, as a linked static image: no player, script or embed, which email clients
// drop. The width and height attributes size it in Outlook; the inline style scales it elsewhere. With images blocked
// the styled alt text and the text link and credit below it remain. 531 px is the lead column of the 600 px email.
const LEAD_COLUMN = 531;
const leadMediaHtml = (m) => {
  const { width, height } = leadMediaSize(m, LEAD_COLUMN);
  return `<p style="margin:0 0 8px 0;${SANS}font-size:15px;line-height:23px;"><a href="${esc(m.url)}" style="color:${C.amberHi};text-decoration:underline;"><img src="${esc(m.image_url)}" width="${width}" height="${height}" alt="${esc(m.alt)}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;background-color:${C.ink0};${SANS}font-size:15px;line-height:23px;color:${C.bone};"></a></p>
<p style="margin:0 0 14px 0;${MONO}font-size:12px;line-height:19px;letter-spacing:0.5px;color:${C.bone3};${WRAP}"><a href="${esc(m.url)}" style="color:${C.amberHi};text-decoration:underline;">${leadMediaLabel(m)}</a> <span style="color:${C.amber};">&middot;</span> Credit: <a href="${esc(m.credit_url)}" style="color:${C.amberHi};text-decoration:underline;">${esc(m.credit)}</a></p>`;
};

const glanceHtml = (lines) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ink0}" style="background-color:${C.ink0};border:1px solid ${C.line2};">
<tr><td style="padding:14px 18px 8px 18px;">
${label('Today at a glance', C.neon)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${lines.map((g) => `<tr><td width="18" valign="top" style="width:18px;padding:8px 0 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="7" height="7" bgcolor="${C.neon}" style="width:7px;height:7px;background-color:${C.neon};font-size:0;line-height:0;">&nbsp;</td></tr></table></td><td valign="top" style="padding:0 0 8px 0;${SANS}font-size:15px;line-height:23px;color:${C.bone};${WRAP}">${esc(g)}</td></tr>`).join('\n')}
</table>
</td></tr></table>`;

export function renderHtml(e) {
  const brand = emailBrand(e);
  const topics = populatedTopics(e);
  const body = [
    // Masthead: logo, wordmark, the date in neon, over a 2 px amber rule.
    row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:2px solid ${C.amber};">
<tr>
<td width="38" valign="middle" style="width:38px;padding:0 0 14px 0;"><img src="${ICON_URL}" width="28" height="28" alt="Why Humanoid?" style="display:block;width:28px;height:28px;border:0;outline:none;text-decoration:none;"></td>
<td valign="middle" style="padding:0 0 14px 0;${SANS}font-size:17px;line-height:22px;font-weight:600;color:${C.bone};">${brand}</td>
<td align="right" valign="middle" style="padding:0 0 14px 0;${MONO}font-size:11px;line-height:16px;letter-spacing:1.5px;text-transform:uppercase;color:${C.neon};white-space:nowrap;">${esc(shortDate(e.date))}</td>
</tr></table>`, '24px 24px 0 24px'),
    // The edition heading: kicker, subject in serif, date, count and reading time, intro.
    row(`${label(esc(KICKER), C.amber)}
<h1 style="margin:6px 0 12px 0;${SERIF}font-size:31px;line-height:36px;font-weight:400;color:${C.bone};${WRAP}">${esc(e.subject)}</h1>
<p style="margin:0;${MONO}font-size:11px;line-height:18px;letter-spacing:1.5px;text-transform:uppercase;color:${C.bone3};">${esc(longDate(e.date))} <span style="color:${C.amber};">&middot;</span> ${countLine(e)} <span style="color:${C.amber};">&middot;</span> ${readLine(e)}</p>
${e.intro ? `${spacer(14)}${para(e.intro)}` : ''}`, '22px 24px 14px 24px'),
    e.editorial_note ? row(`${sectionRule}${spacer(14)}${label('From whyhumanoid', C.amber)}
<h2 style="margin:4px 0 8px;${SERIF}font-size:23px;line-height:28px;font-weight:400;color:${C.bone};${WRAP}">${esc(e.editorial_note.title)}</h2>
${para(e.editorial_note.summary)}
<p style="margin:12px 0 0;${SANS}font-size:15px;line-height:23px;"><a href="${esc(e.editorial_note.url)}" style="color:${C.amberHi};text-decoration:underline;">${esc(e.editorial_note.link_label)} &rarr;</a></p>`, '4px 24px 14px 24px') : '',
    Array.isArray(e.glance) && e.glance.length ? row(glanceHtml(e.glance), '4px 24px 8px 24px') : '',
    // The lead: neon rule on the left, neon label, serif heading.
    row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:2px 0 2px 16px;border-left:3px solid ${C.neon};">
${label('Lead story', C.neon)}
<h2 style="margin:2px 0 10px 0;${SERIF}font-size:27px;line-height:32px;font-weight:400;color:${C.bone};${WRAP}">${esc(e.lead.title)}</h2>
${e.lead_media ? `${leadMediaHtml(e.lead_media)}\n` : ''}${para(e.lead.summary, 16.5)}
${sourcesHtml(e.lead.sources)}
</td></tr></table>`, '18px 24px 10px 24px'),
    // Topics: numbered amber label, serif title, compact rows.
    ...topics.map((t, i) => row(`${sectionRule}
${spacer(16)}
${label(`${pad(i + 1)} &middot; ${t.stories.length} ${t.stories.length === 1 ? 'development' : 'developments'}`, C.amber)}
<h2 style="margin:2px 0 2px 0;${SERIF}font-size:24px;line-height:29px;font-weight:400;color:${C.bone};">${esc(t.title)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${t.stories.map((s, j) => storyHtml(s, j === t.stories.length - 1)).join('\n')}
</table>`, '18px 24px 0 24px')),
    e.product_update ? row(`${sectionRule}
${spacer(16)}
${label('Product update', C.neon)}
<h2 style="margin:2px 0 12px 0;${SERIF}font-size:24px;line-height:29px;font-weight:400;color:${C.bone};">${PRODUCT_UPDATE_LABEL}</h2>
<h3 style="margin:0 0 6px 0;${SANS}font-size:17px;line-height:24px;color:${C.bone};${WRAP}">${esc(e.product_update.title)}</h3>
${para(e.product_update.summary)}
<p style="margin:12px 0 0 0;${SANS}font-size:15px;line-height:23px;"><a href="${esc(e.product_update.url)}" style="color:${C.amberHi};text-decoration:underline;">${esc(e.product_update.link_label)} &rarr;</a></p>`, '18px 24px 0 24px') : '',
  ].filter(Boolean).join('\n');
  const footer = `${FOOTER_MARK}
<tr><td style="padding:22px 24px 28px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:18px 0 0 0;border-top:2px solid ${C.amber};">
<p style="margin:0 0 10px 0;${SANS}font-size:13px;line-height:20px;color:${C.bone2};">Each story summarizes its linked sources. Company statements, targets and plans are reported as such, not as verified results.</p>
<p style="margin:0 0 14px 0;${SANS}font-size:13px;line-height:20px;color:${C.bone2};">You receive ${brand} Daily because you subscribed and confirmed your address. <a href="${UNSUBSCRIBE_PLACEHOLDER}" style="color:${C.amberHi};text-decoration:underline;">Unsubscribe</a></p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="26" valign="middle" style="width:26px;"><img src="${ICON_URL}" width="18" height="18" alt="" style="display:block;width:18px;height:18px;border:0;"></td>
<td valign="middle" style="${MONO}font-size:11px;line-height:16px;letter-spacing:1.5px;text-transform:uppercase;color:${C.bone3};"><a href="${SITE_URL}" style="color:${C.bone3};text-decoration:none;">${brand}</a> &middot; ${esc(KICKER)}</td>
</tr></table>
</td></tr></table>
</td></tr>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${esc(e.subject)}</title>
</head>
<body bgcolor="${C.ink0}" style="margin:0;padding:0;background-color:${C.ink0};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.ink0};">${esc(e.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ink0}" style="background-color:${C.ink0};">
<tr><td align="center" style="padding:20px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ink1}" style="width:100%;max-width:600px;background-color:${C.ink1};border:1px solid ${C.line2};">
${body}
${footer}
</table>
</td></tr>
</table>
</body>
</html>
`;
}

const wrap = (text, width = 72) => {
  const lines = [];
  let line = '';
  for (const w of text.split(' ')) {
    if (line && line.length + 1 + w.length > width) { lines.push(line); line = w; } else line = line ? `${line} ${w}` : w;
  }
  if (line) lines.push(line);
  return lines.join('\n');
};
const leadMediaText = (m) => [wrap(`${m.type === 'video' ? 'Video' : 'Image'}: ${m.alt}`), `${leadMediaLabel(m)}: ${m.url}`, `Credit: ${m.credit} (${m.credit_url})`];
const storyText = (s, media) => [s.title, '', ...(media ? [...leadMediaText(media), ''] : []), wrap(s.summary), '', ...s.sources.map((u) => `Source: ${u}`)].join('\n');

export function renderText(e) {
  const brand = emailBrand(e);
  const topics = populatedTopics(e);
  const parts = [
    `${e.date >= '2026-12-28' ? 'Whyhumanoid Daily' : 'WHY HUMANOID? DAILY'} · ${KICKER.toUpperCase()}`,
    `${longDate(e.date)} · ${countLine(e)} · ${readLine(e)}`,
    '',
    wrap(e.subject),
    ...(e.intro ? ['', wrap(e.intro)] : []),
    ...(e.editorial_note ? ['', 'FROM WHYHUMANOID', '', e.editorial_note.title, '', wrap(e.editorial_note.summary), '', `${e.editorial_note.link_label}: ${e.editorial_note.url}`] : []),
    ...(Array.isArray(e.glance) && e.glance.length ? ['', 'TODAY AT A GLANCE', ...e.glance.map((g) => wrap(`- ${g}`))] : []),
    '',
    '',
    'LEAD STORY',
    '',
    storyText(e.lead, e.lead_media),
    ...topics.flatMap((t, i) => ['', '', `${pad(i + 1)} · ${t.title.toUpperCase()}`, '', t.stories.map((s) => storyText(s)).join('\n\n')]),
    ...(e.product_update ? ['', '', PRODUCT_UPDATE_LABEL, '', e.product_update.title, '', wrap(e.product_update.summary), '', `${e.product_update.link_label}: ${e.product_update.url}`] : []),
  ].join('\n');
  const footer = `${TEXT_FOOTER_MARK.slice(1)}Each story summarizes its linked sources. Company statements, targets and plans are reported as such, not as verified results.

You receive ${brand} Daily because you subscribed and confirmed your address.
Unsubscribe: ${UNSUBSCRIBE_PLACEHOLDER}

${e.date >= '2026-12-28' ? 'Whyhumanoid' : 'Why Humanoid? by Integrarobot'}: ${SITE_URL}
`;
  return `${parts}\n\n${footer}`;
}

// The content digest: SHA-256 over the canonical edition JSON, the HTML and the text, each framed by its byte length.
export function contentDigest(json, html, text) {
  const h = createHash('sha256').update(`wh-daily-digest-v${RENDERER_VERSION}\n`);
  for (const part of [json, html, text]) { const b = Buffer.from(part, 'utf8'); h.update(`${b.length}\n`).update(b); }
  return h.digest('hex');
}

// Validate (with the same options as editionProblems), then render. The placeholder must occur exactly once in each
// part, after the footer mark: the content above it can never carry merge syntax.
export function renderEdition(e, opts = {}) {
  assertEdition(e, opts);
  const json = canonicalJson(e);
  const html = renderHtml(e);
  const text = renderText(e);
  for (const [part, s, mark] of [['html', html, FOOTER_MARK], ['text', text, TEXT_FOOTER_MARK]]) {
    const at = s.lastIndexOf(mark);
    if (s.split(UNSUBSCRIBE_PLACEHOLDER).length !== 2 || at < 0 || s.indexOf(UNSUBSCRIBE_PLACEHOLDER) < at || /\{\{|\}\}/.test(s.slice(0, at))) throw new Error(`renderer: the ${part} part must carry ${UNSUBSCRIBE_PLACEHOLDER} once, in the footer only`);
  }
  return { json, html, text, subject: e.subject, digest: contentDigest(json, html, text), timeZone: TIME_ZONE };
}
