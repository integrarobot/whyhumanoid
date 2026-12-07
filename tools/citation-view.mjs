// Copyable citations (Javier, 7 Dec 2026): one accessible component for the /answers/ pages and every humanoid robot
// page. The citation is complete in the HTML (selectable read-only text, plain text and Markdown); assets/citation.js
// only fills in the reader's retrieval date and adds explicit Copy buttons with truthful feedback. Nothing changes the
// global clipboard behaviour or what an ordinary selection copies.
//
// Dates keep their meanings apart: the retrieval date (the day the reader copies), the editorial check date (when a
// person checked the record or answer text) and each input snapshot date (when a dataset was exported). A citation URL
// loads the current page; the snapshot identifier is quoted for reference, not as an archived replay.

export const RETRIEVAL_PLACEHOLDER = '[date you accessed this page]';
const RETRIEVAL_PLACEHOLDER_MD = '\\[date you accessed this page\\]';
export const CITATION_ASSETS = ['assets/citation.css', 'assets/citation.js'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// Markdown inline text: backslash-escape every character that could start markup; Unicode is kept as is.
// Brackets are always escaped, so no link or image syntax can form and parentheses can stay readable.
export const mdText = (s) => oneLine(s).replace(/[\\`*_[\]<>|~]/g, '\\$&').replace(/^([#+-])/, '\\$1');
// A URL inside Markdown link parentheses: angle brackets keep spaces and parentheses safe.
const mdUrl = (u) => `<${String(u).replace(/[<>\s]/g, encodeURIComponent)}>`;

// p: { site, path, title, scope: 'page' | 'value', publisher, snapshots: [{ label, date, meaning, id? }], checked:
// { label, date } | null, record: string | null, claim: { value, configuration, conditions, source_url, source_locator,
// source_kind, checked } | null, note }
export function citationParts(p) {
  const url = `${p.site}${p.path}${p.anchor ? `#${p.anchor}` : ''}`;
  const snaps = (p.snapshots ?? []).filter((s) => s.date || s.id).map((s) => `${s.label}${s.id ? ` ${s.id}` : ''}${s.date ? ` (${s.meaning} ${s.date})` : ''}`);
  return { url, snaps };
}

export function citationText(p, retrieved = RETRIEVAL_PLACEHOLDER) {
  const { url, snaps } = citationParts(p);
  const parts = [`Why Humanoid? (Integrarobot). “${oneLine(p.title)}”. ${p.scope === 'value' ? 'Value citation' : 'Page citation'}.`];
  if (p.scope === 'value' && p.claim) {
    const c = p.claim;
    parts.push(`Value: ${oneLine(c.value)}.`);
    if (c.configuration) parts.push(`Hardware or configuration: ${oneLine(c.configuration)}.`);
    if (c.conditions) parts.push(`Conditions stated: ${oneLine(c.conditions)}.`);
    parts.push(`Original source: ${c.source_url}${c.source_locator ? ` (${oneLine(c.source_locator)})` : ''}${c.source_kind ? `, ${oneLine(c.source_kind)}` : ''}${c.checked ? `, checked ${c.checked}` : ''}.`);
  }
  parts.push(`${url}${p.record ? ` (${oneLine(p.record)})` : ''}.`);
  if (snaps.length) parts.push(`Data: ${snaps.join('; ')}.`);
  if (p.checked?.date) parts.push(`${p.checked.label} ${p.checked.date}.`);
  parts.push(`Retrieved ${retrieved}.`);
  parts.push(oneLine(p.note));
  return parts.join(' ');
}

export function citationMarkdown(p, retrieved = RETRIEVAL_PLACEHOLDER_MD) {
  const { url, snaps } = citationParts(p);
  const parts = [`Why Humanoid? (Integrarobot), [“${mdText(p.title)}”](${mdUrl(url)}), ${p.scope === 'value' ? 'value citation' : 'page citation'}${p.record ? ` (${mdText(p.record)})` : ''}.`];
  if (p.scope === 'value' && p.claim) {
    const c = p.claim;
    parts.push(`Value: ${mdText(c.value)}.`);
    if (c.configuration) parts.push(`Hardware or configuration: ${mdText(c.configuration)}.`);
    if (c.conditions) parts.push(`Conditions stated: ${mdText(c.conditions)}.`);
    parts.push(`Original source: [${mdText(c.source_locator || c.source_url)}](${mdUrl(c.source_url)})${c.source_kind ? `, ${mdText(c.source_kind)}` : ''}${c.checked ? `, checked ${c.checked}` : ''}.`);
  }
  if (snaps.length) parts.push(`Data: ${snaps.map(mdText).join('; ')}.`);
  if (p.checked?.date) parts.push(`${mdText(p.checked.label)} ${p.checked.date}.`);
  parts.push(`Retrieved ${retrieved}.`);
  parts.push(mdText(p.note));
  return parts.join(' ');
}

let seq = 0;
export const resetCitationIds = () => { seq = 0; };
// The component: a heading, a short explanation, both formats as read-only selectable text with a Copy button each, and
// a polite live region for the result. Without JavaScript the buttons stay hidden and the text is still selectable.
export function renderCitation(p, { id = null, heading = 'Cite this page', level = 2, compact = false } = {}) {
  const base = id ?? `cite-${++seq}`;
  const text = citationText(p);
  const md = citationMarkdown(p);
  const rows = (s) => Math.min(8, Math.max(3, Math.ceil(s.length / 70)));
  const h = `h${level}`;
  const block = (fmt, label, value, token) => `<div class="cite-fmt">
<label class="cite-label" for="${base}-${fmt}">${label}</label>
<textarea class="cite-text" id="${base}-${fmt}" readonly rows="${rows(value)}" spellcheck="false" data-retrieval="${esc(token)}">${esc(value)}</textarea>
<button class="cite-copy" type="button" data-copy="${base}-${fmt}" data-format="${label}" hidden>Copy ${label}</button>
</div>`;
  return `<section class="cite${compact ? ' cite-compact' : ''}" id="${base}" aria-labelledby="${base}-h">
<${h} id="${base}-h">${esc(heading)}</${h}>
<p class="cite-about">${p.scope === 'value' ? 'A citation of this one value, with its original source, configuration and stated conditions. Cite the original source as the evidence.' : 'A citation of this page as a whole. It does not mean every value on the page was independently verified; cite the original sources for specific facts.'} The link opens the current page, not an archived copy. The retrieval date is the day you copy; the other dates say when the data were exported or last checked.</p>
${block('text', 'Text', text, RETRIEVAL_PLACEHOLDER)}
${block('md', 'Markdown', md, RETRIEVAL_PLACEHOLDER_MD)}
<p class="cite-status" role="status" aria-live="polite"></p>
</section>`;
}
