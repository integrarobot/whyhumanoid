// Deployments visual story (22 Dec 2026): three short chapters at the top of /deployments/, computed only from the
// public cases the page already lists (server/src/public/cases.js over the public Deployments fields). No paid field is
// read: status (latest dated source), sector, reporter of the latest source and the case links. Static HTML and SVG,
// readable without JavaScript; assets/deployments.js only turns the three figures into a sticky graphic on wide screens.
// Counts are cases, not robots, and never a share of the market.

import { STATUS_KEYS, STATUS_LABELS } from '../server/src/public/projection.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const sectorLabel = (v) => cap(String(v ?? '').replace(/_/g, ' '));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayText = (d) => { const [y, m, day] = String(d ?? '').split('-'); return day ? `${Number(day)} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : y || 'date not recorded'; };
const orgName = (c) => c.organisations.map((o) => o.name).filter(Boolean).join(' and ') || 'Organisation not recorded';
const filterHref = (key, value, dated = false) => `?${key}=${encodeURIComponent(value)}${dated ? '&amp;status=dated' : ''}#cases`;

// Reporters in reading order: the closer to the operation, the earlier. Anything else is grouped at the end.
const REVIEW_ORDER = ['customer_confirmed', 'partner_reported', 'media_reported', 'vendor_reported'];
const REVIEW_SHORT = { customer_confirmed: 'Customer or operator', partner_reported: 'Partner', media_reported: 'Media', vendor_reported: 'Vendor' };
const reviewKey = (c) => (REVIEW_ORDER.includes(c.review?.key) ? c.review.key : c.review?.key ? 'other' : 'none');
const REVIEW_REST = { other: 'Other or unresolved', none: 'Reporter not recorded' };

export function storyModel(cases) {
  const dated = cases.filter((c) => c.status.dated);
  const undated = cases.filter((c) => !c.status.dated);
  const op = dated.filter((c) => c.status.key === 'op');
  const status = STATUS_KEYS.map((key) => ({ key, label: STATUS_LABELS[key], cases: dated.filter((c) => c.status.key === key) }));
  const latest = dated.map((c) => String(c.status.as_of ?? '')).filter(Boolean).sort().at(-1) ?? null;
  const sectors = new Map();
  for (const c of cases) for (const s of new Set(c.sectors)) {
    const row = sectors.get(s) ?? { key: s, label: sectorLabel(s), total: 0, op: 0 };
    row.total += 1;
    if (c.status.dated && c.status.key === 'op') row.op += 1;
    sectors.set(s, row);
  }
  const sectorRows = [...sectors.values()].sort((a, b) => b.total - a.total || b.op - a.op || a.label.localeCompare(b.label));
  const reviewers = [...REVIEW_ORDER, 'other', 'none'].map((key) => ({
    key, label: REVIEW_SHORT[key] ?? REVIEW_REST[key],
    all: dated.filter((c) => reviewKey(c) === key).length, op: op.filter((c) => reviewKey(c) === key).length,
  })).filter((r) => r.all);
  return { total: cases.length, dated, undated, op, status, latest, sectors: sectorRows, reviewers };
}

// Chapter 01: one mark per case, grouped by the status of its latest dated source; undated cases apart.
function statusFigure(m) {
  const row = (key, label, list, href) => `<li class="ds-row ds-${esc(key)}"><a class="ds-lab" href="${href}"><span>${esc(label)}</span> <b>${list.length}</b></a><span class="ds-dots" aria-hidden="true">${list.map((c) => `<i title="${esc(`${orgName(c)}: ${STATUS_LABELS[c.status.key]}`)}"></i>`).join('')}</span></li>`;
  return `<figure class="ds-fig" data-step="0" aria-labelledby="ds-cap-0">
<ol class="ds-plot">${m.status.map((s) => row(s.key, s.label, s.cases, filterHref('status', s.key))).join('')}</ol>
${m.undated.length ? `<ol class="ds-plot ds-apart">${row('undated', 'Undated', m.undated, filterHref('status', 'undated'))}</ol>` : ''}
<figcaption id="ds-cap-0">One mark per case. Status follows the latest dated source.</figcaption>
</figure>`;
}

// Chapter 02: the largest sectors, every case against the subset in operation. Widths are SVG attributes (no inline style).
function sectorFigure(m, n = 6) {
  const rows = m.sectors.slice(0, n);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const w = (v) => Math.round((v / max) * 1000) / 10;
  return `<figure class="ds-fig" data-step="1" aria-labelledby="ds-cap-1">
<ol class="ds-bars">${rows.map((r) => `<li><a class="ds-lab" href="${filterHref('sector', r.key)}">${esc(r.label)}</a><svg class="ds-bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="ds-all" x="0" y="0" width="${w(r.total)}" height="10"/><rect class="ds-op" x="0" y="0" width="${w(r.op)}" height="10"/></svg><span class="ds-val"><b>${r.op}</b> in operation of <b>${r.total}</b></span></li>`).join('')}</ol>
<p class="ds-legend" aria-hidden="true"><span class="ds-k-all">All cases</span> <span class="ds-k-op">In operation (latest dated source)</span></p>
<figcaption id="ds-cap-1">Sector totals include undated cases. One case can span several sectors.</figcaption>
</figure>`;
}

// Chapter 03: who reports the latest source, for every dated case and for the cases in operation. Each bar is its own 100%.
function sourceFigure(m) {
  const bar = (label, total, pick) => {
    let x = 0;
    const segs = m.reviewers.filter((r) => pick(r)).map((r) => { const v = (pick(r) / Math.max(1, total)) * 100; const s = `<rect class="ds-rv ds-rv-${esc(r.key)}" x="${Math.round(x * 10) / 10}" y="0" width="${Math.round(v * 10) / 10}" height="10"/>`; x += v; return s; }).join('');
    return `<li><span class="ds-lab">${esc(label)} <b>${total}</b></span><svg class="ds-bar ds-stack" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">${segs}</svg></li>`;
  };
  return `<figure class="ds-fig" data-step="2" aria-labelledby="ds-cap-2">
<ol class="ds-bars ds-stacks">${bar('All dated cases', m.dated.length, (r) => r.all)}${bar('In operation', m.op.length, (r) => r.op)}</ol>
<ul class="ds-keys">${m.reviewers.map((r) => { const label = `<span class="ds-sw ds-rv-${esc(r.key)}" aria-hidden="true"></span>${esc(r.label)}`; return `<li>${r.key === 'other' ? `<span>${label}</span>` : `<a href="${filterHref('review', r.key, true)}">${label}</a>`} <span class="dim"><b>${r.all}</b> dated · <b>${r.op}</b> in operation</span></li>`; }).join('')}</ul>
<figcaption id="ds-cap-2">Each bar shows the share of reports by source within that group.</figcaption>
</figure>`;
}


export function renderDeploymentStory(cases, { snapshot } = {}) {
  if (!cases?.length) return '';
  const m = storyModel(cases);
  const top = m.sectors[0];
  const second = m.sectors[1];
  const closest = m.reviewers.find((r) => r.key === 'customer_confirmed');
  const steps = [
    { n: '01', q: 'How many are in operation?', big: `<b>${m.op.length}</b> <span>of ${m.dated.length} dated cases</span>`,
      text: 'A trial shows what a robot can do. Here we count cases where the latest dated source reports operational use.',
      act: `<a href="${filterHref('status', 'op')}">Explore reported operations →</a>`, fig: statusFigure(m) },
    { n: '02', q: 'Which sectors have moved beyond trials?', big: top ? `<b>${esc(top.label)}</b> <span>${top.op} of ${top.total} cases in operation</span>` : '<span>Sector not recorded</span>',
      text: top ? `${second ? `In ${esc(second.label.toLowerCase())}, the latest sources report operational use in ${second.op} of ${second.total} cases. ` : ''}Select a sector to explore its cases.` : 'No sector is recorded in the public cases.',
      act: top ? `<a href="${filterHref('sector', top.key)}">Browse ${esc(top.label.toLowerCase())} →</a>` : '', fig: sectorFigure(m) },
    { n: '03', q: 'Who reported operational use?', big: m.op.length ? `<b>${closest?.op ?? 0}</b> <span>of ${m.op.length} cases in operation</span>` : '<span>No reported operations</span>',
      text: 'The customer or operator reported the work in these cases. To assess autonomy, look for evidence of human intervention.',
      act: closest?.op ? `<a href="?status=op&amp;review=customer_confirmed#cases">See operator and customer reports →</a>` : '', fig: sourceFigure(m) },
  ];
  return `<section class="ds" id="deployment-story" aria-label="Deployment evidence">
<p class="ds-kicker"><span>Updated ${esc(dayText(String(snapshot ?? m.latest ?? '').slice(0, 10)))}</span> <a href="#cases">Browse all ${m.total} cases</a></p>
<div class="ds-wrap">
<div class="ds-steps">${steps.map((s, i) => `
<article class="ds-step" data-step="${i}" aria-labelledby="ds-q-${i}">
<div class="ds-text"><p class="ds-n">${s.n}</p><h3 id="ds-q-${i}">${s.q}</h3><p class="ds-big">${s.big}</p><p>${s.text}</p>${s.act ? `<p class="ds-act">${s.act}</p>` : ''}</div>
${s.fig}
</article>`).join('')}
</div>
<div class="ds-stage" hidden></div>
</div>
<details class="ds-method"><summary>How these numbers are counted</summary>
<p>Each case groups the public evidence records about one deployment. Its status is the one stated by its most recent dated source. When the latest sources disagree, the most advanced status is shown. Cases with no dated source are counted apart and never placed by date. A case can span several sectors. The reporter is whoever stands behind the latest dated source.</p>
<p>The catalogue covers published reports. It cannot establish market share, fleet size or whether a robot is still working today. We attribute claims to their sources. Open a case for its public summary and sources, or <a href="/subscribe/">subscribe</a> for the full task, site, timeline and reported results. Definitions: <a href="/method/#deployments">method</a>.</p>
</details>
</section>`;
}

// A short native disclosure around a long tool or essay. The ids inside stay as they were; assets/deployments.js opens
// the drawer when an address or link points inside it (browsers that expand details on fragment navigation do it alone).
export const drawer = (title, blurb, content) => (content && content.trim() ? `<details class="dk-drawer"><summary><span class="dk-t">${esc(title)}</span> <span class="dk-s">${esc(blurb)}</span></summary>
${content}
</details>` : '');
