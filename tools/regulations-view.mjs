// Regulations and CE (Javier, 22 Dec 2026): renderers for the Regulations section of every humanoid page, the short CE
// evidence line near its overview and the public reference page /regulations/. Static HTML, readable without
// JavaScript; layout in assets/regulations.css, optional filters in assets/regulations.js (no inline script).
//
// Reading rules, built into the markup:
// - The model page is the primary entry. /regulations/ explains the terms and lists the references; it links each
//   reviewed model back to its #regulations section and is not a standalone database.
// - A status is shown as recorded, as plain text: no badge, seal, score or ranking.
// - No physical label was inspected, and the task assessment is separate from any declaration.
// - A located EU declaration covers only what it lists; it is not an approval of the robot as machinery.
// - Unknown is never a negative. Review pending means not reviewed yet.
// - The references are screening prompts for a type of robot and use, not obligations for every robot. Official
//   references come before discovery links.
// - Safety & Standards stays a separate section, cross-linked.

import { PENDING_STATUS, REG_ANCHOR, REG_PATH, STATUS_NOTES, TOPICS, referenceFacets, robotChecks, slug, statusFacets } from './regulations.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ext = (href, label) => `<a href="${esc(href)}" rel="noopener">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDate = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return y && m && d ? `${d} ${MONTHS[m - 1]} ${y}` : esc(iso); };
const topicLabel = (k) => TOPICS.find(([t]) => t === k)?.[1] ?? k;

export const SAFETY_LINK = '/deployments/safety/';
export const refAnchor = (no) => `ref-${no}`;

// Official EU texts the page explains. Fixed reader references, not data.
export const OFFICIAL_EU = Object.freeze([
  ['Directive 2006/42/EC on machinery (EUR-Lex)', 'https://eur-lex.europa.eu/eli/dir/2006/42/oj/eng'],
  ['Regulation (EU) 2023/1230 on machinery (EUR-Lex)', 'https://eur-lex.europa.eu/eli/reg/2023/1230/oj/eng'],
  ['European Commission: machinery', 'https://single-market-economy.ec.europa.eu/sectors/mechanical-engineering/machinery_en'],
  ['European Commission: CE marking', 'https://single-market-economy.ec.europa.eu/single-market/ce-marking_en'],
]);

const SCOPE_NOTE = 'No physical label was inspected for this review. The assessment of a task and a site is separate from any declaration.';
const UNKNOWN_NOTE = 'An unreviewed or unknown status is not evidence that the robot lacks CE marking or a declaration.';

const statusNote = (status) => STATUS_NOTES[status] ?? '';

// The short line near the overview of every humanoid page: the actual status and its scope, linking to the section.
export function renderCeEvidenceLine(rec) {
  if (!rec) return `<p class="reg-line" id="ce-evidence"><span class="reg-line-k">CE evidence</span> No CE review is recorded for this model yet. This is not evidence either way. <a href="#${REG_ANCHOR}">Regulations</a></p>`;
  const scope = rec.variant ? ` · ${esc(rec.variant)}` : '';
  const pending = rec.status === PENDING_STATUS ? ' (not reviewed yet)' : '';
  return `<p class="reg-line" id="ce-evidence"><span class="reg-line-k">CE evidence</span> <b>${esc(rec.status)}</b>${pending}${scope}. <a href="#${REG_ANCHOR}">View evidence</a></p>`;
}

function ceBlock(rec, name) {
  if (!rec) {
    return `<div class="reg-ce"><h3>CE evidence</h3>
<p>No CE review is recorded for ${esc(name)} yet. ${UNKNOWN_NOTE}</p>
<p class="reg-dim">${SCOPE_NOTE}</p></div>`;
  }
  const note = statusNote(rec.status);
  const rows = [
    ['Status as reviewed', `<b>${esc(rec.status)}</b>${note ? `<br><span class="reg-dim">${esc(note)}</span>` : ''}`],
    ...(rec.variant ? [['Variant covered', esc(rec.variant)]] : []),
    ...(rec.evidence ? [['What the evidence shows', esc(rec.evidence)]] : []),
    ...(rec.request ? [['What to request', esc(rec.request)]] : []),
    ['Physical label', esc(rec.physical_mark || 'Not inspected')],
    ['Shared task', esc(rec.shared_task || 'Not established by this review')],
    ...(rec.reviewed ? [['Checked', `<time datetime="${esc(rec.reviewed)}">${fmtDate(rec.reviewed)}</time>`]] : []),
  ];
  const sources = rec.sources.length ? `<h4>Sources</h4><ul class="reg-sources">${rec.sources.map((s) => `<li>${ext(s.url, s.label)}</li>`).join('')}</ul>` : '<p class="reg-dim">No source is linked for this record.</p>';
  return `<div class="reg-ce"><h3>CE evidence</h3>
<dl class="reg-kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
${sources}
<p class="reg-dim">${SCOPE_NOTE} A declaration is limited to the legislation and product codes it lists. A radio declaration is not an approval of the robot as machinery. ${UNKNOWN_NOTE}</p></div>`;
}

const PLATFORM_TEXT = {
  legged: 'For a legged platform, check stability on the actual floor and the fall zone with the intended payload.',
  wheeled: 'For a wheeled base, check stopping distance and stability under load. Only consider truck standards if the base falls within their scope.',
  both: 'The catalogue records both legs and wheels, so the checks for both kinds of base are shown.',
  unknown: 'The catalogue does not record the platform clearly, so the checks for both legged and wheeled bases are shown.',
};

function refItem(r) {
  return `<li><a href="${REG_PATH}#${refAnchor(r.no)}">${esc(r.title)}</a> <span class="reg-dim">${esc(r.kind)} · ${esc(r.market)}</span><br>${esc(r.question)} ${ext(r.source, 'Source')}</li>`;
}

// The Regulations section of a humanoid page (always rendered, next to Deployments).
export function renderRobotRegulations({ rec = null, name, platform = 'unknown', refs = [] }) {
  const groups = robotChecks(refs, platform);
  const checks = groups.length ? `<div class="reg-checks"><h3>Checks for this type of robot and use</h3>
<p>${esc(PLATFORM_TEXT[platform] ?? PLATFORM_TEXT.unknown)} Which references apply depends on where the robot is placed on the market, the setting and the task. These are screening prompts, not a list of obligations for this robot.</p>
${groups.map((g) => `<details class="reg-group"${g.key === 'site-risk' ? ' open' : ''}><summary>${esc(g.label)} <span class="reg-dim">(${g.items.length})</span></summary><p class="reg-dim">${esc(g.about)}</p><ul class="reg-refs">${g.items.map(refItem).join('')}</ul></details>`).join('\n')}
</div>` : '';
  return `<section class="reg-robot" id="${REG_ANCHOR}"><h2>Regulations</h2>
<p class="reg-lede">Check the evidence for ${esc(name)} against the version being supplied, its market and the work it will do.</p>
${ceBlock(rec, name)}
${checks}
<p class="reg-foot"><a href="${REG_PATH}">How CE, declarations and site assessments fit together</a> · <a href="${REG_PATH}#references">All screening references</a> · <a href="${SAFETY_LINK}">Safety &amp; Standards</a>. This review is informational only.</p>
</section>`;
}

// ---------- /regulations/ ----------
function explainer() {
  return `<section class="reg-section" id="ce-explained"><h2>CE, declarations and the site</h2>
<div class="reg-cards">
<article><h3>Declaration, label and site are three things</h3><p>An EU declaration of conformity is the manufacturer’s signed statement that a named product meets the legislation it lists. The CE marking on the nameplate is the visible sign of that claim. Check integration and workplace risks separately, including the actual task, traffic and people nearby.</p></article>
<article><h3>What a located declaration does not show</h3><p>A declaration covers only the product codes and legislation it lists. A declaration under the radio or substance rules says nothing about the machinery rules unless it lists them. It is not an approval of the robot as machinery, and it never covers a different variant.</p></article>
<article><h3>Partly completed machinery</h3><p>A robot sold to be built into a larger installation can be partly completed machinery. It then comes with a declaration of incorporation and assembly instructions instead of a CE marking under the machinery rules, and the finished installation is assessed and declared when it is completed.</p></article>
<article><h3>Directive 2006/42/EC and Regulation (EU) 2023/1230</h3><p>Directive 2006/42/EC covers in-scope machinery first placed on the EU market or put into service before the transition. Regulation (EU) 2023/1230 replaces it, with general application from 20 January 2027. The date a unit is first placed on the market, and any substantial modification, decide which text applies.</p></article>
<article><h3>ISO/CD 25785-1 is a draft</h3><p>ISO/CD 25785-1, on dynamically stable industrial mobile robots, is still a committee draft. It can concern actively balanced robots with legs, wheels or other forms of locomotion. A draft gives no presumption of conformity. Its absence does not prevent a manufacturer from demonstrating compliance with applicable law.</p></article>
<article><h3>Unknown is not a negative</h3><p>A missing public document leaves the question open. Ask for the declaration and a photo of the plate before relying on a claim. No physical label was inspected for any model.</p></article>
</div>
<h3 class="reg-sub">Official EU sources</h3>
<ul class="reg-sources">${OFFICIAL_EU.map(([l, u]) => `<li>${ext(u, l)}</li>`).join('')}</ul>
<p class="reg-foot">Documented safety functions, standards and site assessments for each maker are in <a href="${SAFETY_LINK}">Safety &amp; Standards</a>, a separate section.</p>
</section>`;
}

const option = ([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`;
const filterSelect = (name, label, opts) => `<label>${esc(label)} <select name="${esc(name)}"><option value="">All</option>${opts.map(option).join('')}</select></label>`;

function modelsSection(records) {
  const sorted = [...records].sort((a, b) => a.maker.localeCompare(b.maker, 'en') || a.robot.localeCompare(b.robot, 'en'));
  const rows = sorted.map((r) => `<li data-text="${esc(`${r.maker} ${r.robot} ${r.variant}`.toLowerCase())}" data-status="${esc(slug(r.status))}"><a href="${esc(r.path)}#${REG_ANCHOR}"><b>${esc(r.robot || r.path)}</b> <span class="reg-dim">by ${esc(r.maker)}</span></a><br><span>${esc(r.status)}</span>${r.variant ? ` <span class="reg-dim">· ${esc(r.variant)}</span>` : ''}${r.reviewed ? ` <span class="reg-dim">· checked <time datetime="${esc(r.reviewed)}">${fmtDate(r.reviewed)}</time></span>` : ''}</li>`).join('');
  return `<section class="reg-section" id="models"><h2>CE evidence by model</h2>
<p>Each entry opens the Regulations section of the model’s page, where the evidence, the variant it covers, what to request and the sources are shown. Statuses are as reviewed. ${esc(UNKNOWN_NOTE)}</p>
<form class="reg-filters" data-reg-filter="models" hidden><label>Model <input type="search" name="q" autocomplete="off"></label>${filterSelect('status', 'Evidence state', statusFacets(records))}<p class="reg-count" aria-live="polite"></p></form>
<ul class="reg-list" id="models-list">${rows}</ul>
</section>`;
}

function referencesSection(refs) {
  const f = referenceFacets(refs);
  const items = refs.map((r) => `<article class="reg-ref" id="${refAnchor(r.no)}" data-topic="${esc(r.topics.join(' '))}" data-market="${esc(slug(r.market))}" data-setting="${esc(r.environments.map(slug).join(' '))}">
<h3>${esc(r.title)}</h3>
<p class="reg-dim">${esc(r.kind)} · ${esc(r.market)} · ${esc(r.topics.map(topicLabel).join(', '))}</p>
<p>${esc(r.question)}</p>
${r.environments.length ? `<p class="reg-dim">Settings: ${esc(r.environments.join(', '))}</p>` : ''}
<p class="reg-links">${ext(r.source, 'Source')}${r.origin ? ` · ${ext(r.origin, 'Where it was found')}` : ''}</p>
</article>`).join('\n');
  return `<section class="reg-section" id="references"><h2>Screening references</h2>
<p>${refs.length} references to screen a robot, its use and its market. They are prompts for questions to ask, not law that applies to every robot: the jurisdiction, the setting and the task decide which matter. Check the original text and edition before relying on a reference.</p>
<form class="reg-filters" data-reg-filter="references" hidden>${filterSelect('topic', 'Topic', f.topics)}${filterSelect('market', 'Jurisdiction', f.markets)}${filterSelect('setting', 'Setting', f.settings)}<p class="reg-count" aria-live="polite"></p></form>
<div class="reg-reflist" id="references-list">${items}</div>
</section>`;
}

export function renderRegulationsPage(model) {
  const reviewed = model.records.filter((r) => r.status !== PENDING_STATUS).length;
  const html = `<header class="reg-head"><h1>Regulations and CE</h1>
<p class="lede">How CE marking, EU declarations and site assessments fit together for humanoid robots, the CE evidence found for each model, and the references to screen a robot for its market and use.</p>
<p class="reg-meta">${model.records.length} catalogue records, ${reviewed} screened. Not legal advice or a certification.</p>
<nav class="reg-jump" aria-label="On this page"><a href="#ce-explained">CE explained</a><a href="#deployment-checks">Deployment checks</a><a href="#models">By model</a><a href="#references">References</a><a href="${SAFETY_LINK}">Safety &amp; Standards</a></nav></header>
${explainer()}
<section class="reg-section" id="deployment-checks">
<h2>Before a robot leaves the lab</h2>
<p class="reg-dim">Checked on 23 December 2026. These examples depend on the location, equipment and contract.</p>
<h3>Can you ship it?</h3>
<p>China’s ${ext('https://www.mofcom.gov.cn/zcfb/dwmygl/art/2026/art_4eb550b2111c437ba73954be696bd8f9.html', 'export notice No. 63')} takes effect on 29 December 2026. Check the configuration against 2B905.a. Its note excludes single-legged and bipedal robots that cannot be combined into a controlled system. Check integrated joints, software and technology separately.</p>
<p>${ext('https://www.aa.com/web/i18n/travel-info/baggage/restricted-items.html?locale=en_US', 'American Airlines')} excludes human-like and animal-like robots from both the cabin and checked baggage. Ask the operating carrier about freight and battery requirements before booking.</p>
<h3>Can you put it to work?</h3>
<p>In the US, check the ${ext('https://docs.fcc.gov/public/attachments/DA-26-996A1.pdf', 'FCC notice on conditional approval and exemption')} for the specific device. Separately, a House subcommittee ${ext('https://energycommerce.house.gov/news/documentsingle.aspx?DocumentID=10006', 'forwarded H.R. 9129 to the full committee')} on 1 September 2026. The ${ext('https://www.govinfo.gov/content/pkg/BILLS-119hr9129ih/pdf/BILLS-119hr9129ih.pdf', 'bill as introduced')} concerns communications equipment and services for certain humanoids and quadrupeds. That vote alone did not enact the bill.</p>
<p>For a business in unincorporated San Mateo County, check whether ${ext('https://www.smcgov.org/ceo/news/san-mateo-county-supervisors-pass-new-public-safety-worker-protections-autonomous-robots', 'the local permit rules')} cover the robot’s sensors, degree of autonomy, battery and access to workers or the public. Ask the county about registration, fees and workforce planning before deployment.</p>
<p>For traceability in China, ${ext('https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=47B53F742AD5665C919368CEACB79F51', 'GB/T 48541-2026')} sets out a ${ext('https://www.samr.gov.cn/xw/sj/art/2026/art_b7d2b3db7ce642debcbc6d2970a57129.html', '20-character robot identifier')} from 1 February 2027. This recommended standard does not establish a model’s safety.</p>
<h3>What does home insurance cover?</h3>
<p>In the UK, ${ext('https://www.tmhcc.com/en/news-and-articles/company-news/tokio-marine-hcc-international-and-adrian-flux-partner-to-launch-domestic-humanoid-robot-coverage', 'Tokio Marine HCC and Adrian Flux')} announced domestic humanoid cover on 29 October 2026. ${ext('https://www.adrianflux.co.uk/domestic-humanoid-robot-insurance/', 'The broker')} lists a cover limit of £5,000 for sudden damage the robot causes to the home or insured belongings. Ask separately about the robot’s own value, personal liability, remote operation, exclusions and emergency recovery. Check the wording for your model and ownership arrangement.</p>
</section>
${modelsSection(model.records)}
${referencesSection(model.refs)}`;
  return {
    html,
    title: 'Regulations and CE for humanoid robots: declarations, evidence by model and screening references',
    description: `How CE marking, EU declarations and site assessments differ, the CE evidence found for ${model.records.length} humanoid models and ${model.refs.length} screening references by topic, jurisdiction and setting.`,
  };
}
