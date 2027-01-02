// Humanoids directory cards, filters, comparator shell and the profile decision panel (Javier, 22 Dec 2026).
// Pure renderers over values prepared by tools/build-pages.mjs: the catalogue record as recorded, its facets and the
// attribute-scoped verification view. Nothing here upgrades, ranks, converts or totals a value. Unknown stays unknown.
// The pages work without JavaScript: every card, value and link is in the HTML; assets/humanoids.js only filters,
// counts and builds the side-by-side comparison from the cards' own markup.
import { METRIC_LABELS, TIER_LABELS, tierBadge } from './verification-view.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nz = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const safeUrl = (s) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; } };
const extLink = (u, label) => (safeUrl(u) ? `<a href="${esc(safeUrl(u))}" rel="noopener noreferrer">${esc(label)}</a>` : esc(label));
const day = (s) => (nz(s) ? esc(String(s).slice(0, 10)) : null);
const listText = (v) => (Array.isArray(v) ? v.join('; ') : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}: ${typeof x === 'object' ? JSON.stringify(x) : x}`).join('; ') : String(v ?? ''));
// A recorded value exactly as recorded; an empty cell says so. Values such as "Not disclosed" stay in their own words.
export const asRecorded = (v, unknownPattern) => (!nz(v) ? '<span class="na">Not recorded</span>' : unknownPattern?.test(String(v).trim()) ? `<span class="na">${esc(v)}</span>` : esc(v).replace(/\n/g, '<br>'));

// ---------- evidence coverage, in the original verification vocabulary ----------
// Four shape families keep groups apart in greyscale: solid (documentation, corroboration, audit), hatched outline
// (manufacturer claim, unverified, value recorded pending audit), dashed outline (not disclosed) and struck through
// (conflicting or retracted). The exact tier is always written in words.
const GROUPS = [
  ['V4_Audited', TIER_LABELS.V4_Audited, 'doc'], ['V3_Corroborated', TIER_LABELS.V3_Corroborated, 'doc'], ['V2_Technical_Doc', TIER_LABELS.V2_Technical_Doc, 'doc'],
  ['V1_OEM_Claim', TIER_LABELS.V1_OEM_Claim, 'claim'], ['V0_Unverified', TIER_LABELS.V0_Unverified, 'claim'], ['Pending_Audit', 'Value recorded · Pending audit', 'claim'],
  ['conflicting_evidence', 'Conflicting evidence: excluded', 'void'], ['retracted', 'Retracted: excluded', 'void'], ['not_disclosed', 'Not disclosed · Pending audit', 'none'],
];
export const COVERAGE_LEGEND = GROUPS.map(([key, label, shape]) => ({ key, label, shape }));
const groupOf = (m) => (m.status === 'conflicting_evidence' ? 'conflicting_evidence' : m.status === 'retracted' ? 'retracted' : m.value === null || m.value === undefined ? 'not_disclosed' : TIER_LABELS[m.verification_tier] ? m.verification_tier : 'Pending_Audit');
export function evidenceCoverage(view) {
  const metrics = Object.entries(view?.metrics ?? {});
  const counts = new Map(GROUPS.map(([k]) => [k, 0]));
  for (const [, m] of metrics) counts.set(groupOf(m), counts.get(groupOf(m)) + 1);
  const groups = GROUPS.map(([key, label, shape]) => ({ key, label, shape, count: counts.get(key) })).filter((g) => g.count);
  const values = metrics.filter(([, m]) => !['conflicting_evidence', 'retracted', 'not_disclosed'].includes(groupOf(m))).map(([field, m]) => ({ field, ...m }));
  const latest = [...metrics, [null, view?.hrl_status]].map(([, m]) => m?.verified_at).filter(nz).map((d) => String(d).slice(0, 10)).sort().at(-1) ?? null;
  return { total: metrics.length, withValue: values.length, groups, latest, values };
}
const coverageWords = (cov) => cov.groups.map((g) => `${g.count} ${g.label}`).join(', ');
export function renderCoverageBar(cov, { compact = false } = {}) {
  if (!cov.total) return '<p class="na">No structured attributes on file.</p>';
  const cells = cov.groups.flatMap((g) => Array.from({ length: g.count }, () => `<i class="hx-c hx-f-${g.shape}"></i>`)).join('');
  const bar = `<span class="hx-bar" role="img" aria-label="${esc(`${cov.total} structured attributes: ${coverageWords(cov)}`)}">${cells}</span>`;
  if (compact) return bar;
  return `${bar}<ul class="hx-legend">${cov.groups.map((g) => `<li><i class="hx-k hx-f-${g.shape}" aria-hidden="true"></i>${esc(g.label)} <b>${g.count}</b></li>`).join('')}</ul>`;
}
export const renderCoverageKey = () => `<div class="hx-key" aria-label="How to read the evidence bars"><p class="hx-label">Evidence bar key</p><ul class="hx-legend">${[['doc', 'V2 to V4: documented, corroborated or audited, for that attribute only'], ['claim', 'V0, V1 or value recorded pending audit'], ['none', 'Not disclosed · Pending audit'], ['void', 'Conflicting or retracted: excluded']].map(([s, t]) => `<li><i class="hx-k hx-f-${s}" aria-hidden="true"></i>${esc(t)}</li>`).join('')}</ul><p class="hx-note">One square per structured attribute. A documented attribute does not verify the robot.</p></div>`;
const hrlText = (hrl) => (hrl?.level ? `${esc(hrl.level)}${hrl.label ? ` · ${esc(hrl.label)}` : ''} ${tierBadge(hrl.verification_tier)}` : 'Pending audit; no HRL assigned.');
const metricValue = (m) => (m.status === 'conflicting_evidence' ? '<span class="na">Conflicting evidence: excluded</span>' : m.status === 'retracted' ? '<span class="na">Retracted: excluded</span>' : `${esc(listText(m.value))}${m.unit && m.unit !== 'text' ? ` ${esc(m.unit)}` : ''}`);
const structuredList = (cov) => (cov.values.length
  ? `<ul class="hx-structured">${cov.values.map((m) => `<li><b>${esc(METRIC_LABELS[m.field] ?? m.field.replaceAll('_', ' '))}</b>: ${metricValue(m)} ${tierBadge(m.verification_tier)}<br><span class="hx-cond">${esc(listText(m.conditions) || 'Conditions not disclosed')}</span>${day(m.verified_at) ? ` <span class="hx-date"><span class="hx-label">Source reviewed</span> ${day(m.verified_at)}</span>` : ''}${m.source_url ? ` · ${extLink(m.source_url, 'Original source')}` : ''}</li>`).join('')}</ul>`
  : '<p class="na">No usable structured measurements on file.</p>');

// ---------- directory ----------
// d: { slug, path, name, lab, makerPath, kind ('humanoid'|'uncertain'), kindLabel, country, countries[], platform,
// platformKind, height, weight, price, release, payload, runtime, walk, checked, h, w, view, deployRecords, deployStatus,
// specsCheck, na (RegExp) }
const FACT_ROWS = [['Platform and mobility', 'platform', true], ['Height (cm)', 'height'], ['Weight (kg)', 'weight'], ['Price and availability', 'price', true]];
function card(d) {
  const cov = evidenceCoverage(d.view);
  const search = [d.name, d.lab, d.platform, d.country, d.release].filter(nz).join(' ').toLowerCase();
  const facts = FACT_ROWS.map(([label, key, clamp]) => `<div><dt>${esc(label)}</dt><dd${clamp ? ' class="hx-description"' : ''}>${clamp && String(d[key] ?? '').length > 76 ? `<details><summary>${esc(String(d[key]).slice(0, 60).replace(/\s+\S*$/, ''))}…</summary>${asRecorded(d[key], d.na)}</details>` : asRecorded(d[key], d.na)}</dd></div>`).join('');
  const checked = day(d.checked);
  return `<li class="hx-card${d.kind === 'uncertain' ? ' hx-uncertain' : ''}" id="r-${esc(d.slug)}" data-slug="${esc(d.slug)}" data-kind="${esc(d.kind)}" data-platform="${esc(d.platformKind)}" data-country="${esc(d.countries.join('|'))}" data-evidence="${cov.withValue ? 'recorded' : 'pending'}" data-deploy="${d.deployRecords ? 'yes' : 'no'}" data-search="${esc(search)}">
<article aria-labelledby="h-${esc(d.slug)}">
${d.image ? `<a class="hx-thumb" href="${esc(d.path)}" aria-hidden="true" tabindex="-1"><img src="${esc(d.image.src)}" width="${esc(d.image.width)}" height="${esc(d.image.height)}" loading="lazy" decoding="async" alt=""></a>` : ''}
<p class="hx-kind">${d.kind === 'uncertain' ? `<span class="hx-flag">${esc(d.kindLabel)}</span>` : 'Humanoid robot model'}</p>
<h3 class="hx-name" id="h-${esc(d.slug)}"><a href="${esc(d.path)}">${esc(d.name)}</a></h3>
<p class="hx-maker">${d.makerPath ? `<a href="${esc(d.makerPath)}">${esc(d.lab)}</a>` : esc(d.lab)}${nz(d.country) ? ` · ${esc(d.country)}` : ''}</p>
<dl class="hx-facts">${facts}<div><dt>Initial review</dt><dd>${checked ? `<span class="hx-date">${checked}</span>` : '<span class="na">Not recorded</span>'}</dd></div></dl>
<div class="hx-ev"><p class="hx-label">Attribute evidence</p>${renderCoverageBar(cov, { compact: true })}<p class="hx-evtext">${cov.withValue ? `${cov.withValue} of ${cov.total} attributes with a recorded value` : `0 of ${cov.total} with usable values`}. Readiness: ${d.view?.hrl_status?.level ? esc(d.view.hrl_status.level) : 'not assigned'}.</p></div>
<p class="hx-dep">${d.deployRecords ? `${d.deployRecords} deployment record${d.deployRecords === 1 ? '' : 's'} · model or series` : 'No matching deployment record'}</p>
<p class="hx-actions"><a href="${esc(d.path)}">Full profile</a><label class="hx-pick"><input type="checkbox" name="compare" value="${esc(d.slug)}" form="hx-compare-form"> Compare</label><a class="hx-selection" href="#compare" hidden>View comparison</a></p>
${compareTemplate(d, cov)}
</article></li>`;
}
// The rows the comparator aligns, inside an inert <template> so they add nothing to the visible page.
const COMPARE_ROWS = [
  ['maker', 'Maker'], ['country', 'Company country'], ['platform', 'Platform and mobility'], ['release', 'Release'],
  ['height', 'Height (cm)'], ['weight', 'Weight (kg)'], ['walk', 'Walking speed (km/h)'],
  ['payload', 'Payload or carry (kg) · separate claims'], ['runtime', 'Runtime (hours) · separate claims'],
  ['price', 'Price and availability'], ['evidence', 'Attribute evidence'], ['structured', 'Structured values, tier, conditions and source'], ['hrl', 'Industrial readiness (HRL)'],
  ['deploy', 'Deployment records'], ['checked', 'Initial review'], ['links', 'Details'],
];
function compareTemplate(d, cov) {
  const v = {
    maker: d.makerPath ? `<a href="${esc(d.makerPath)}">${esc(d.lab)}</a>` : esc(d.lab), country: asRecorded(d.country, d.na), platform: asRecorded(d.platform, d.na), release: asRecorded(d.release, d.na),
    height: asRecorded(d.height, d.na), weight: asRecorded(d.weight, d.na), walk: asRecorded(d.walk, d.na), payload: asRecorded(d.payload, d.na), runtime: asRecorded(d.runtime, d.na), price: asRecorded(d.price, d.na),
    evidence: `${renderCoverageBar(cov, { compact: true })}<br>${esc(coverageWords(cov))}`, structured: structuredList(cov), hrl: hrlText(d.view?.hrl_status),
    deploy: d.deployRecords ? `${d.deployRecords} record${d.deployRecords === 1 ? '' : 's'}${d.deployStatus ? `; status as recorded: ${esc(d.deployStatus)}` : ''}` : '<span class="na">None in the database; not evidence of no deployment</span>',
    checked: day(d.checked) ? `<span class="hx-date">${day(d.checked)}</span>` : '<span class="na">Not recorded</span>',
    links: `<a href="${esc(d.path)}#decide">Decision summary</a> · <a href="${esc(d.path)}#verification">Evidence</a> · <a href="${esc(d.path)}#sources-checks">Sources</a>`,
  };
  return `<template class="hx-cmp" data-name="${esc(d.name)}" data-lab="${esc(d.lab)}" data-path="${esc(d.path)}" data-h="${d.h ?? ''}" data-w="${d.w ?? ''}"><dl>${COMPARE_ROWS.map(([k, label]) => `<dt data-k="${k}">${esc(label)}</dt><dd data-k="${k}">${v[k]}</dd>`).join('')}</dl></template>`;
}
const opt = (value, label, n) => `<option value="${esc(value)}">${esc(label)}${n === undefined ? '' : ` (${n})`}</option>`;
const tally = (xs) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => a[0].localeCompare(b[0]));
// Quick search near the top of the page, before the evolution chart: the same GET parameter as the directory filter.
export const renderQuickFind = (n) => `<form class="hx-quick" action="/humanoids/#directory" method="get" role="search"><label for="hx-quick-q">Find a robot or maker</label><span class="hx-quick-row"><input id="hx-quick-q" name="q" type="search" maxlength="80" autocomplete="off" placeholder="Name, maker, country or platform"><button type="submit">Search</button></span><span class="hx-quick-links"><a href="#directory">Browse ${n} entries</a> · <a href="#compare">Compare up to four</a> · <a href="#verification-comparison">Compare by metric</a> · <a href="#catalogue-table">Full table</a></span></form>`;
export function renderDirectory(cards, { software = 0 } = {}) {
  const humanoid = cards.filter((d) => d.kind === 'humanoid').length;
  const uncertain = cards.length - humanoid;
  const platforms = tally(cards.map((d) => d.platformKind).filter(nz));
  const countries = tally(cards.flatMap((d) => d.countries));
  const recorded = cards.filter((d) => evidenceCoverage(d.view).withValue).length;
  const deployed = cards.filter((d) => d.deployRecords).length;
  const all = `Showing all ${cards.length} entries: ${humanoid} humanoid robot model${humanoid === 1 ? '' : 's'}${uncertain ? ` and ${uncertain} with an uncertain scope` : ''}${software ? `. ${software} software or AI records are listed apart below` : ''}.`;
  return `<section class="hx-dir" id="directory" aria-labelledby="hx-dir-h">
<h2 id="hx-dir-h">Robot cards</h2>
<p>Select up to four models to compare their specifications and sources.</p>
<form id="hx-filter" class="hx-filter" action="/humanoids/#directory" method="get" role="search" aria-label="Filter robot cards">
<p class="hx-search"><label for="hx-q">Search</label><input id="hx-q" name="q" type="search" maxlength="80" autocomplete="off" placeholder="Name, maker, country or platform"></p>
<details class="hx-sheet" id="hx-sheet"><summary>Filters <span class="hx-active" data-active-count></span></summary>
<div class="hx-sheet-body">
<p class="hx-sheet-head"><button type="button" id="hx-close">Close filters</button><span class="hx-sheet-count" data-count-short>${cards.length} results</span></p>
<label>Scope<select name="scope">${opt('', 'All catalogue entries', cards.length)}${opt('humanoid', 'Humanoid robot models', humanoid)}${uncertain ? opt('uncertain', 'Uncertain scope', uncertain) : ''}</select></label>
<label>Platform<select name="platform">${opt('', 'Any platform')}${platforms.map(([k, n]) => opt(k, k, n)).join('')}</select></label>
<label>Company country<select name="country">${opt('', 'Any country')}${countries.map(([k, n]) => opt(k, k, n)).join('')}</select></label>
<label>Attribute evidence<select name="evidence">${opt('', 'Any')}${opt('recorded', 'At least one attribute with a recorded value', recorded)}${opt('pending', 'No usable attribute values', cards.length - recorded)}</select></label>
<label>Deployment records<select name="deploy">${opt('', 'Any')}${opt('yes', 'Named in deployment records', deployed)}${opt('no', 'Not named in deployment records', cards.length - deployed)}</select></label>
<p class="hx-sheet-actions"><button type="submit" class="hx-apply">Show results</button> <a class="hx-reset" href="/humanoids/#directory">Reset filters</a></p>
</div></details>
</form>
<noscript><p class="hx-note">Filtering and comparison need JavaScript. Without it, every card below is listed and the counts are for the full catalogue.</p></noscript>
<p class="hx-count" id="hx-count" role="status" aria-live="polite" data-all="${esc(all)}">${esc(all)}</p>
<p class="hx-showall" hidden><a href="/humanoids/#directory">Clear filters</a></p>
${renderCoverageKey()}
<ul class="hx-grid" id="hx-grid">${cards.map(card).join('\n')}</ul>
<p class="hx-more" hidden><button class="hx-btn" type="button" aria-controls="hx-grid">View all ${cards.length} entries</button></p>
<p class="hx-empty" hidden>No card matches these filters. <a href="/humanoids/#directory">Clear filters</a>.</p>
</section>
<section class="hx-compare" id="compare" aria-labelledby="hx-cmp-h">
<h2 id="hx-cmp-h">Compare up to four robots</h2>
<p>Payload, runtime and test conditions are shown separately for each model. Use the <a href="#verification-comparison">evidence table</a> to isolate an exact metric.</p>
<form id="hx-compare-form" class="hx-compare-form" action="/humanoids/#compare" method="get"><p class="hx-add"><label for="hx-add-model">Add a model</label><select id="hx-add-model"><option value="">Choose by maker and model</option>${cards.map(d => `<option value="${esc(d.slug)}">${esc(d.lab)} · ${esc(d.name)}</option>`).join('')}</select> <a href="#directory">Search cards ↑</a></p><p id="hx-compare-status" role="status" aria-live="polite">Tick “Compare” on up to four cards, then open the comparison. The address can be shared.</p><p><button type="submit">Compare selected</button> <a href="/humanoids/#directory">Clear selection</a></p></form>
<noscript><p class="hx-note">The side-by-side comparison needs JavaScript. Every robot page shows its full record without it.</p></noscript>
<div id="hx-compare-out" class="hx-compare-out" tabindex="-1"></div>
</section>`;
}

// ---------- profile ----------
// p: { slug, path, name, lab, id, kindLabel, modelChecked, release, height, weight, payload, runtime, walk, price,
// listings (bool), checked, snapshot, specsStatements[], view, deployRecords, deployStatus, cases, markdown, historyJson,
// hasHistory, na }
export function renderDecisionPanel(p) {
  const cov = evidenceCoverage(p.view);
  const q = (id, title, body) => `<div class="hx-q" id="${id}"><h3>${esc(title)}</h3><div class="hx-response">${body}</div></div>`;
  const dated = (label, d) => (day(d) ? `<li><span class="hx-label">${esc(label)}</span> <span class="hx-date">${day(d)}</span></li>` : `<li><span class="hx-label">${esc(label)}</span> <span class="na">Not recorded</span></li>`);
  const compareHref = `/humanoids/?compare=${encodeURIComponent(p.slug)}&amp;from=${encodeURIComponent(p.slug)}#compare`;
  return `<section class="hx-decide" id="decide" aria-labelledby="hx-decide-h">
<div class="hx-titlerow"><h2 id="hx-decide-h">Model at a glance</h2><a href="${compareHref}">Compare ${esc(p.name)} →</a><a href="#sources-checks">Sources ↓</a></div>
<div class="hx-qs">
${q('decide-model', 'Model and version', `<p class="hx-verdict">${esc(p.name)} by ${esc(p.lab)}</p><dl class="hx-facts"><div><dt>Record ID</dt><dd>${esc(p.id)}</dd></div><div><dt>Version checked</dt><dd>${asRecorded(p.modelChecked, p.na)}</dd></div><div><dt>Release</dt><dd>${asRecorded(p.release, p.na)}</dd></div></dl>${p.kindLabel ? `<p class="hx-flagline"><span class="hx-flag">${esc(p.kindLabel)}</span> Its place in the catalogue is under review.</p>` : ''}`)}
${q('decide-evidence', 'Evidence by attribute', `<p class="hx-verdict">${cov.withValue ? `${cov.withValue} of ${cov.total} attributes have a recorded value` : `No usable values among ${cov.total} attributes`}</p>${renderCoverageBar(cov)}<p class="hx-note">Evidence applies to individual attributes. Industrial readiness: ${hrlText(p.view?.hrl_status)}</p><p><a href="#verification">Per-attribute evidence and history</a></p>`)}
${q('decide-measures', 'Measurements', `<dl class="hx-facts"><div><dt>Height (cm)</dt><dd>${asRecorded(p.height, p.na)}</dd></div><div><dt>Weight (kg)</dt><dd>${asRecorded(p.weight, p.na)}</dd></div><div><dt>Walking speed (km/h)</dt><dd>${asRecorded(p.walk, p.na)}</dd></div><div><dt>Payload or carry (kg)</dt><dd>${asRecorded(p.payload, p.na)} <span class="hx-cond">Catalogue claim</span></dd></div><div><dt>Runtime (hours)</dt><dd>${asRecorded(p.runtime, p.na)} <span class="hx-cond">Catalogue claim</span></dd></div></dl>${cov.values.length ? `<details class="hx-method"><summary>Test conditions and sources (${cov.values.length})</summary>${structuredList(cov)}</details>` : structuredList(cov)}<p><a href="#key-facts">All key facts</a></p>`)}
${q('decide-market', 'Price and availability', `<p class="hx-verdict hx-verdict-text">${asRecorded(p.price, p.na)}</p><p class="hx-note">Price and availability as recorded, in the original currency and wording. Check current terms with the seller.</p><p>${p.listings ? '<a href="#where-to-buy">Where to buy</a> · ' : ''}<a href="#routes">Maker and providers</a> · <a href="#market">Market</a></p>`)}
${q('decide-recency', 'When was it checked?', `<ul class="hx-dates">${dated('Initial review', p.checked)}${dated('Latest dated source note', p.latestNote)}${dated('Latest attribute review', cov.latest)}${dated('Catalogue snapshot', p.snapshot)}</ul>${p.specsStatements.length ? `<p class="hx-note">Checks recorded: ${esc(p.specsStatements.join('; '))}</p>` : ''}${p.hasHistory ? '<p><a href="#history">Development history</a></p>' : ''}`)}
${q('decide-deploy', 'Where is it used?', `<p class="hx-verdict">${p.deployRecords ? `${p.deployRecords} deployment record${p.deployRecords === 1 ? '' : 's'}` : 'No matching record'}</p><p class="hx-note">${p.deployRecords ? `${p.deployStatus ? `Status as recorded: ${esc(p.deployStatus)}. ` : ''}Records are claims as their sources state them; a record may name the model line rather than this version.` : 'The catalogue may not cover every use of this model.'}</p><p><a href="#deployment-records">Deployment records</a>${p.cases ? ` · ${p.cases} case${p.cases === 1 ? '' : 's'} named below` : ''}</p>`)}
</div>
<p class="hx-actions hx-actions-wide"><a class="hx-btn" href="${compareHref}">Compare with other robots</a><a href="/humanoids/#r-${esc(p.slug)}">Back to its card in the directory</a><a href="${esc(p.markdown)}" type="text/markdown">Markdown copy</a>${p.historyJson ? `<a href="${esc(p.historyJson)}" type="application/json">History JSON</a>` : ''}<a href="/data/humanoids-catalogue.json" data-hx-export="${esc(p.id)}" data-hx-slug="${esc(p.slug)}">Catalogue JSON</a><a href="/agents/">API and MCP access</a><a href="#sources-checks">Sources and checks</a></p>
</section>`;
}
// One jump list for the profile: every anchor listed exists on the page it is rendered on.
export function renderProfileJump(items) {
  return `<nav class="hx-jump" aria-label="On this page"><ul>${items.map(([id, label]) => `<li><a href="#${esc(id)}">${esc(label)}</a></li>`).join('')}</ul></nav>`;
}
