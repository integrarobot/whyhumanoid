import { leadMediaLabel, leadMediaSize, TOPICS } from './daily-edition-model.mjs';
import { dailyGroupId, dailyPath, dailyStories } from './daily-web-model.mjs';
import { BRAND_LOGO_URL } from './brand-view.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const longDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// The lead's reviewed image or video still, as the same linked static image as in the email. The few styles are inline so
// that the shared stylesheet, and with it every page that links it, does not change.
function leadMedia(m) {
  const { width, height } = leadMediaSize(m, 680);
  return `<figure data-lead-media="${esc(m.type)}" style="margin:0 0 18px"><a href="${esc(m.url)}" rel="noopener noreferrer"><img src="${esc(m.image_url)}" width="${width}" height="${height}" alt="${esc(m.alt)}" decoding="async" referrerpolicy="no-referrer" style="display:block;max-width:100%;height:auto"></a><figcaption class="dp-media-caption" style="margin-top:8px;font-size:12px;line-height:1.6"><a href="${esc(m.url)}" rel="noopener noreferrer">${leadMediaLabel(m)}</a> · Credit: <a href="${esc(m.credit_url)}" rel="noopener noreferrer">${esc(m.credit)}</a></figcaption></figure>`;
}

export function renderDailyWeb({ edition: e }, { latest = false, corrections, renderCorrection } = {}) {
  const story = (s, i, media) => {
    const correction = corrections?.get(`${dailyGroupId(e.date)}/${String(i + 1).padStart(2, '0')}`);
    return `<div data-daily-story="${esc(s.id)}" data-ed-text="${esc((s.title + ' ' + s.summary + (correction ? ' ' + correction.text : '')).toLowerCase())}"><h4>${esc(s.title)}</h4>${correction ? renderCorrection(correction) : ''}${media ? leadMedia(media) : ''}<p>${esc(s.summary)}</p><p class="dp-sources">${s.sources.map((u, n) => `<a href="${esc(u)}" rel="noopener noreferrer">Source ${n + 1}</a>`).join(' · ')} · <a href="/news/${dailyGroupId(e.date)}/${String(i + 1).padStart(2, '0')}/">Permalink</a></p></div>`;
  };
  const sections = TOPICS.map(([id, title]) => {
    const rows = e.stories.map((s, i) => ({ s, i: i + 1 })).filter(({ s }) => s.topic === id);
    return rows.length ? `<section class="dp-sec"><h4>${esc(title)}</h4>${rows.map(({ s, i }) => story(s, i)).join('\n')}</section>` : '';
  }).join('\n');
  return `<section class="dp" id="daily-briefing" aria-labelledby="dp-h">
<div class="dp-intro"><p class="dp-eyebrow">Why Humanoid? Daily</p><h2 id="dp-h">${latest ? 'Latest briefing' : 'Daily briefing'}</h2>
<p class="dp-label"><time datetime="${e.date}">${longDate(e.date)}</time></p>
<p class="dp-about">${esc(e.preheader)}</p><p class="dp-skip"><a href="${latest ? '#news-archive' : '/news/#news-archive'}">News archive</a></p>
${latest ? `<p><a href="${dailyPath(e.date)}">Permanent link to this edition</a></p>` : ''}</div>
<div class="dp-frame"><article class="dp-mail" aria-label="${esc(e.subject)}">
<header class="dp-mast"><img src="${BRAND_LOGO_URL}" width="28" height="28" alt=""><span class="dp-word">Why Humanoid?</span><span class="dp-ed">${longDate(e.date)}</span></header>
<h3 class="dp-subject">${esc(e.subject)}</h3><p class="dp-meta">${dailyStories(e).length} developments</p>
${e.intro ? `<p>${esc(e.intro)}</p>` : ''}
${e.editorial_note ? `<section class="dp-sec" id="editorial-note" aria-label="From whyhumanoid"><p class="dp-num">From whyhumanoid</p><h4>${esc(e.editorial_note.title)}</h4><p>${esc(e.editorial_note.summary)}</p><p><a href="${esc(e.editorial_note.url)}" rel="noopener noreferrer">${esc(e.editorial_note.link_label)} →</a></p></section>\n` : ''}${e.glance?.length ? `<section class="dp-glance"><h4>Today at a glance</h4><ul>${e.glance.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></section>` : ''}
<section class="dp-lead"><p class="dp-num">Lead story</p>${story(e.lead, 0, e.lead_media)}</section>
${sections}${e.product_update ? `<section class="dp-sec" id="product-update"><p class="dp-num">Product update</p><h4>What’s new in whyhumanoid</h4><h5>${esc(e.product_update.title)}</h5><p>${esc(e.product_update.summary)}</p><p><a href="${esc(e.product_update.url)}">${esc(e.product_update.link_label)} →</a></p></section>` : ''}<footer class="dp-foot"><p>Each story summarizes its linked sources. Company statements, targets and plans are reported as such, not as verified results.</p></footer>
</article></div></section>`;
}
