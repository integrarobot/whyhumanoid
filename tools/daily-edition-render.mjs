// Why Humanoid? Daily: the email template (Javier, 2 Dec 2026). Renders a validated ready edition into an email-safe
// HTML part (tables and inline CSS only, no <style>, no script, no SVG) and a plain-text part. Deterministic: the same
// edition always gives the same bytes, so the content digest is stable. The only provider placeholder,
// {{{RESEND_UNSUBSCRIBE_URL}}}, is written by the template footer and never comes from content (the model refuses
// {{ and }} anywhere in an edition). There is no "view online" link: editions are not published on the web.
import { createHash } from 'node:crypto';
import { assertEdition, canonicalJson, populatedTopics, TIME_ZONE } from './daily-edition-model.mjs';

export const RENDERER_VERSION = 1;
export const UNSUBSCRIBE_PLACEHOLDER = '{{{RESEND_UNSUBSCRIBE_URL}}}';
export const ICON_URL = 'https://whyhumanoid.com/assets/whyhumanoid-icon-256.png';
export const SITE_URL = 'https://whyhumanoid.com/';
export const FOOTER_MARK = '<!-- wh-daily-footer -->';
export const TEXT_FOOTER_MARK = '\n-- \n';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const host = (u) => new URL(u).hostname.replace(/^www\./, '');

// "Wednesday, 2 December 2026", from the calendar date alone (noon UTC never crosses a date line in Europe/Madrid).
export const longDate = (date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00Z`));

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";
const C = { ink: '#141414', muted: '#5c5c5c', rule: '#e4e4df', page: '#f2f2ef', card: '#ffffff', band: '#0b0b0c', accent: '#1f5fbf' };

const sourcesHtml = (urls) => `<p style="margin:8px 0 0 0;${FONT}font-size:13px;line-height:20px;color:${C.muted};">Sources: ${urls.map((u) => `<a href="${esc(u)}" style="color:${C.accent};text-decoration:underline;">${esc(host(u))}</a>`).join(' &middot; ')}</p>`;

const storyHtml = (s) => `<tr><td style="padding:0 0 20px 0;">
<h3 style="margin:0 0 6px 0;${FONT}font-size:17px;line-height:24px;font-weight:600;color:${C.ink};">${esc(s.title)}</h3>
<p style="margin:0;${FONT}font-size:15px;line-height:23px;color:${C.ink};">${esc(s.summary)}</p>
${sourcesHtml(s.sources)}
</td></tr>`;

const row = (inner, pad = '24px 32px') => `<tr><td style="padding:${pad};background-color:${C.card};">${inner}</td></tr>`;

export function renderHtml(e) {
  const topics = populatedTopics(e);
  const count = 1 + e.stories.length;
  const body = [
    `<tr><td style="padding:20px 32px;background-color:${C.band};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="44" style="width:44px;vertical-align:middle;"><img src="${ICON_URL}" width="36" height="36" alt="Why Humanoid?" style="display:block;width:36px;height:36px;border:0;outline:none;text-decoration:none;"></td>
<td style="vertical-align:middle;${FONT}font-size:18px;line-height:24px;font-weight:700;color:#ffffff;">Why Humanoid? Daily</td>
<td align="right" style="vertical-align:middle;${FONT}font-size:13px;line-height:20px;color:#c9c9c4;">${esc(longDate(e.date))}</td>
</tr></table>
</td></tr>`,
    row(`<p style="margin:0 0 4px 0;${FONT}font-size:12px;line-height:18px;letter-spacing:1px;text-transform:uppercase;color:${C.muted};">Lead story &middot; ${count} ${count === 1 ? 'development' : 'developments'} today</p>
<h1 style="margin:0 0 10px 0;${FONT}font-size:24px;line-height:31px;font-weight:700;color:${C.ink};">${esc(e.lead.title)}</h1>
<p style="margin:0;${FONT}font-size:16px;line-height:25px;color:${C.ink};">${esc(e.lead.summary)}</p>
${sourcesHtml(e.lead.sources)}`, '28px 32px 24px 32px'),
    ...topics.map((t) => row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="padding:0 0 14px 0;border-top:1px solid ${C.rule};"><h2 style="margin:18px 0 0 0;${FONT}font-size:13px;line-height:18px;letter-spacing:1px;text-transform:uppercase;font-weight:700;color:${C.muted};">${esc(t.title)}</h2></td></tr>
${t.stories.map(storyHtml).join('\n')}
</table>`, '0 32px 4px 32px')),
  ].join('\n');
  const footer = `${FOOTER_MARK}
<tr><td style="padding:20px 32px 28px 32px;background-color:${C.card};border-top:1px solid ${C.rule};">
<p style="margin:0 0 8px 0;${FONT}font-size:12px;line-height:18px;color:${C.muted};">Each story summarizes its linked sources. Company statements, targets and plans are reported as such, not as verified results.</p>
<p style="margin:0 0 8px 0;${FONT}font-size:12px;line-height:18px;color:${C.muted};">You receive Why Humanoid? Daily because you subscribed and confirmed your address. <a href="${UNSUBSCRIBE_PLACEHOLDER}" style="color:${C.muted};text-decoration:underline;">Unsubscribe</a></p>
<p style="margin:0;${FONT}font-size:12px;line-height:18px;color:${C.muted};"><a href="${SITE_URL}" style="color:${C.muted};text-decoration:underline;">Why Humanoid?</a> by Integrarobot</p>
</td></tr>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(e.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.page};">${esc(e.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${C.page};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${C.card};">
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
const storyText = (s) => [s.title, '', wrap(s.summary), '', ...s.sources.map((u) => `Source: ${u}`)].join('\n');

export function renderText(e) {
  const topics = populatedTopics(e);
  const parts = [
    `WHY HUMANOID? DAILY`,
    longDate(e.date),
    '',
    'LEAD STORY',
    '',
    storyText(e.lead),
    ...topics.flatMap((t) => ['', '', t.title.toUpperCase(), '', t.stories.map(storyText).join('\n\n')]),
  ].join('\n');
  const footer = `${TEXT_FOOTER_MARK.slice(1)}Each story summarizes its linked sources. Company statements, targets and plans are reported as such, not as verified results.

You receive Why Humanoid? Daily because you subscribed and confirmed your address.
Unsubscribe: ${UNSUBSCRIBE_PLACEHOLDER}

Why Humanoid? by Integrarobot: ${SITE_URL}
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
