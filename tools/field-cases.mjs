// Deployment section of the robot-first profile: renderFieldCases(profile) returns static HTML
// <section id="field-cases">, readable without JavaScript, styled by assets/field-cases.css and
// enhanced by assets/field-cases.js. Every hook and class uses the fc- prefix. Input:
// profile = {id, name, cases: [{id, path, status, rows}]}, where status is the strongest stage the
// public sources record for the case ('operation' | 'pilot' | 'demo' | 'plan' | 'other') and rows
// are that case's public Deployments rows. Only public row fields are read; every value is escaped.

const STAGES = [
  ['operation', 'Operation reported', 'A source records operation. Current volume may be unknown.'],
  ['pilot', 'Pilot or test', 'Sources describe a pilot or test. Conditions vary.'],
  ['plan', 'Plan or announcement', 'Announced, agreed or planned, with no reported operation.'],
  ['other', 'Other or unclear', 'The sources do not settle the stage.'],
];
const STAGE_KEYS = STAGES.map((s) => s[0]);
const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s[0], s[1]]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NONE = '__none';
const TOP = 8;
const MAX_TEXT = 300;

const LABELS = {
  customer_confirmed: 'Customer confirmed',
  vendor_reported: 'Vendor reported',
  vendor_claimed_operational: 'Operation claimed by the vendor',
  customer_operator: 'Customer and operator',
  customer_investor: 'Customer and investor',
  material_handling: 'Material handling',
  machine_tending: 'Machine tending',
  internal_transport: 'Internal transport',
  operational: 'Operational',
  planned: 'Planned',
  pilot: 'Pilot',
};

const UNKNOWN = /^(?:unknown|unspecified|not specified|not recorded|not disclosed|undisclosed|n\/?a|none|null|tbd|-|–|—)$/i;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function clean(value) {
  if (value == null || typeof value === 'object') return '';
  let s = String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || UNKNOWN.test(s)) return '';
  if (s.length > MAX_TEXT) s = `${s.slice(0, MAX_TEXT - 1).trimEnd()}…`;
  return s;
}

function humanize(value) {
  const s = clean(value);
  if (!s) return '';
  if (LABELS[s]) return LABELS[s];
  if (/^[a-z0-9]+(?:_[a-z0-9]+)+$|^[a-z]+$/.test(s)) {
    const t = s.replace(/_/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  return s;
}

function keyOf(label) {
  return label ? label.toLowerCase().replace(/\|/g, '/') : NONE;
}

function safeHref(value) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    return u.href;
  } catch {
    return '';
  }
}

function safePath(value) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (/^\/(?!\/)[^\s\\"'<>]*$/.test(s)) return s;
  return safeHref(s);
}

function parseDate(value) {
  const s = typeof value === 'string' ? value.trim() : '';
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?(?:$|T)/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = m[2] ? Number(m[2]) : 0;
  const d = m[3] ? Number(m[3]) : 0;
  if (y < 1900 || y > 2200 || mo > 12 || (m[2] && mo < 1) || d > 31 || (m[3] && d < 1)) return null;
  const iso = [m[1], m[2], m[3]].filter(Boolean).join('-');
  const text = d ? `${d} ${MONTHS[mo - 1]} ${y}` : mo ? `${MONTHS[mo - 1]} ${y}` : String(y);
  return { iso, text, year: m[1] };
}

function timeTag(date, fallback) {
  return date ? `<time datetime="${esc(date.iso)}">${esc(date.text)}</time>` : `<span class="fc-unknown">${esc(fallback)}</span>`;
}

function uniqueCount(values) {
  const map = new Map();
  for (const v of values) {
    if (!v) continue;
    map.set(v, (map.get(v) || 0) + 1);
  }
  return [...map].map(([label, n]) => ({ label, n }));
}

function tally(cases, field) {
  const map = new Map();
  for (const c of cases) {
    const labels = c[field].length ? c[field] : [''];
    for (const label of labels) {
      const key = keyOf(label);
      const item = map.get(key) || { key, label: label || 'Not recorded', n: 0 };
      item.n += 1;
      map.set(key, item);
    }
  }
  return [...map.values()].sort((a, b) => (a.key === NONE) - (b.key === NONE) || b.n - a.n || a.label.localeCompare(b.label));
}

function pct(n, base) {
  if (!base || !n) return 0;
  return Math.max(1, Math.min(100, Math.round((n / base) * 100)));
}

function robotLabel(row) {
  const maker = clean(row.manufacturer);
  const model = clean(row.robot_model);
  const version = clean(row.robot_version);
  let label = '';
  if (model) label = maker && !model.toLowerCase().startsWith(maker.toLowerCase()) ? `${maker} ${model}` : model;
  else if (maker) label = `${maker}, model not recorded`;
  if (label && version) label += ` (${version})`;
  return label;
}

function listText(items, limit = 3) {
  if (!items.length) return '';
  if (items.length <= limit) return items.join(', ');
  return `${items.slice(0, limit).join(', ')} and ${items.length - limit} more`;
}

function caseModel(input, index, ids) {
  const rows = (Array.isArray(input.rows) ? input.rows : []).filter((r) => r && typeof r === 'object');
  const stage = STAGE_KEYS.includes(input.status) ? input.status : 'other';
  let slug = String(input.id ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || `case-${index + 1}`;
  while (ids.has(slug)) slug = `${slug}-${index + 1}`;
  ids.add(slug);

  const operatorRows = rows.filter((r) => /customer|operator|user|site/i.test(String(r.organization_role || '')));
  const orgSource = operatorRows.length ? operatorRows : rows;
  const orgs = [...new Set(orgSource.map((r) => clean(r.organization_name)).filter(Boolean))];
  const countries = [...new Set(rows.map((r) => clean(r.country)).filter(Boolean))];
  const sectors = [...new Set(rows.map((r) => humanize(r.sector)).filter(Boolean))];
  const tasks = [...new Set(rows.map((r) => humanize(r.task_category)).filter(Boolean))];
  const robots = [...new Set(rows.map(robotLabel).filter(Boolean))];
  const verification = uniqueCount(rows.map((r) => humanize(r.verification_status))).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));

  const events = rows.map((r, order) => ({ r, order, date: parseDate(r.publication_date) }));
  events.sort((a, b) => {
    if (a.date && b.date) return a.date.iso < b.date.iso ? -1 : a.date.iso > b.date.iso ? 1 : a.order - b.order;
    if (a.date || b.date) return a.date ? -1 : 1;
    return a.order - b.order;
  });
  const dated = events.filter((e) => e.date);
  const first = dated.length ? dated[0].date : null;
  const latest = dated.length ? dated[dated.length - 1].date : null;

  return {
    index,
    slug,
    stage,
    path: safePath(input.path),
    rows,
    events,
    orgs,
    orgsAreOperators: operatorRows.length > 0,
    countries,
    sectors,
    tasks,
    robots,
    verification,
    first,
    latest,
    year: first ? first.year : '',
  };
}

function statusLine(total) {
  return `Showing all ${total} ${total === 1 ? 'case' : 'cases'}.`;
}

function renderTotals(cases) {
  const records = cases.reduce((sum, c) => sum + c.rows.length, 0);
  const countries = new Set(cases.flatMap((c) => c.countries.map((x) => x.toLowerCase()))).size;
  const years = cases.map((c) => c.year).filter(Boolean).sort();
  const item = (key, value, label) =>
    `<div class="fc-total"><dt class="fc-total-label">${esc(label)}</dt><dd class="fc-total-num" data-fc-total="${key}">${esc(value)}</dd></div>`;
  return `<dl class="fc-totals">${[
    item('cases', cases.length, cases.length === 1 ? 'Case' : 'Cases'),
    item('records', records, 'Source records'),
    item('countries', countries || 'Unknown', countries===1?'Country recorded':'Countries recorded'),
    item('first', years[0] || '—', 'Earliest public mention'),
  ].join('')}</dl>`;
}

function renderStages(cases, interactive) {
  const counts = Object.fromEntries(STAGE_KEYS.map((k) => [k, 0]));
  for (const c of cases) counts[c.stage] += 1;
  const total = cases.length;
  const segments = STAGES.filter(([k]) => counts[k])
    .map(([k]) => `<span class="fc-seg fc-s-${k} fc-p${pct(counts[k], total)}" data-fc-seg="${k}"></span>`)
    .join('');
  const buttons = STAGES.map(([k, label, hint]) => {
    const n = counts[k];
    const share = total ? Math.round((n / total) * 100) : 0;
    const tag = interactive ? 'button' : 'div';
    const attrs = interactive
      ? ` type="button" data-fc-filter="stage" data-fc-val="${k}" aria-pressed="false" disabled${n ? '' : ' data-fc-zero'}`
      : '';
    return `<li><${tag} class="fc-stage fc-s-${k}${n ? '' : ' fc-zero'}"${attrs}>`
      + '<span class="fc-swatch" aria-hidden="true"></span>'
      + `<span class="fc-stage-name">${esc(label)}</span>`
      + `<span class="fc-stage-n" data-fc-count>${n}</span>`
      + `<span class="fc-stage-pct" data-fc-pct>${share}%</span>`
      + `<span class="fc-stage-hint">${esc(hint)}</span>`
      + `</${tag}></li>`;
  }).join('');
  return `<div class="fc-block fc-stages">`
    + '<h3 class="fc-h">Strongest recorded stage</h3>'
    + `<div class="fc-stack" aria-hidden="true">${segments}</div>`
    + `<ul class="fc-stage-list">${buttons}</ul>`
    + '<p class="fc-caption">Each case counts once, at the strongest stage its sources record. This is not a statement that work is happening today.</p>'
    + '</div>';
}

function barButton(dim, item, max) {
  return `<li><button type="button" class="fc-bar" data-fc-filter="${dim}" data-fc-val="${esc(item.key)}" aria-pressed="false" disabled>`
    + `<span class="fc-bar-label">${esc(item.label)}</span>`
    + `<span class="fc-bar-track" aria-hidden="true"><span class="fc-bar-fill fc-p${pct(item.n, max)}" data-fc-fill></span></span>`
    + `<span class="fc-bar-n" data-fc-count>${item.n}</span>`
    + '</button></li>';
}

function renderBars(dim, title, items, noun, caption) {
  if (!items.length) return '';
  const max = Math.max(...items.map((i) => i.n));
  const head = items.slice(0, TOP).map((i) => barButton(dim, i, max)).join('');
  const rest = items.slice(TOP);
  const more = rest.length
    ? `<details class="fc-more"><summary>All ${items.length} ${noun}</summary><ul class="fc-bars">${rest.map((i) => barButton(dim, i, max)).join('')}</ul></details>`
    : '';
  return `<div class="fc-block fc-dist-${dim}"><h3 class="fc-h">${esc(title)}</h3><ul class="fc-bars" data-fc-group="${dim}">${head}</ul>${more}`
    + (caption ? `<p class="fc-caption">${esc(caption)}</p>` : '') + '</div>';
}

function yearItems(cases) {
  const known = [...new Set(cases.map((c) => Number(c.year)).filter(Boolean))].sort((a, b) => a - b);
  let years = known;
  if (known.length && known[known.length - 1] - known[0] <= 20) {
    years = [];
    for (let y = known[0]; y <= known[known.length - 1]; y += 1) years.push(y);
  }
  const items = years.map((y) => ({ key: String(y), label: String(y), n: cases.filter((c) => c.year === String(y)).length }));
  const undated = cases.filter((c) => !c.year).length;
  if (undated) items.push({ key: NONE, label: 'Undated', n: undated });
  return items;
}

function renderYears(cases) {
  const items = yearItems(cases);
  if (!items.length) return '';
  const max = Math.max(...items.map((i) => i.n));
  const cols = items.map((i) => `<li><button type="button" class="fc-col${i.key === NONE ? ' fc-col-none' : ''}${i.n ? '' : ' fc-zero'}" data-fc-filter="year" data-fc-val="${esc(i.key)}" aria-pressed="false" disabled${i.n ? '' : ' data-fc-zero'}>`
    + `<span class="fc-col-n" data-fc-count>${i.n}</span>`
    + `<span class="fc-col-track" aria-hidden="true"><span class="fc-col-fill fc-p${pct(i.n, max)}" data-fc-fill></span></span>`
    + `<span class="fc-col-label">${esc(i.label)}</span>`
    + '</button></li>').join('');
  return '<div class="fc-block fc-dist-year"><h3 class="fc-h">First public mention, by year</h3>'
    + `<ol class="fc-cols" data-fc-group="year">${cols}</ol>`
    + '<p class="fc-caption">Year of the earliest source about each case. It is not the year work began, which the public record does not hold.</p></div>';
}

function options(items, all) {
  return `<option value="">${esc(all)}</option>`
    + items.filter((i) => i.n).map((i) => `<option value="${esc(i.key)}" data-fc-label="${esc(i.label)}">${esc(i.label)} (${i.n})</option>`).join('');
}

function renderTools(countries, sectors, years) {
  const yearsDesc = [...years].filter((i) => i.n).sort((a, b) => (a.key === NONE) - (b.key === NONE) || b.key.localeCompare(a.key));
  const select = (dim, label, items, all) =>
    `<label class="fc-field"><span class="fc-field-label">${esc(label)}</span><select data-fc-select="${dim}">${options(items, all)}</select></label>`;
  return '<div class="fc-tools" data-fc-tools hidden>'
    + select('country', 'Country', countries, 'All countries')
    + select('sector', 'Sector', sectors, 'All sectors')
    + select('year', 'First mention', yearsDesc, 'Any year')
    + '<button type="button" class="fc-reset" data-fc-reset disabled>Reset filters</button>'
    + '</div>';
}

function renderEvent(e) {
  const r = e.r;
  const title = clean(r.source_title);
  const publisher = clean(r.source_publisher);
  const href = safeHref(r.source_url);
  const label = title || publisher || 'Source';
  const link = href
    ? `<a class="fc-ev-src" href="${esc(href)}" rel="noopener noreferrer external">${esc(label)}</a>`
    : `<span class="fc-ev-src">${esc(label)} <span class="fc-unknown">(link not recorded)</span></span>`;
  const meta = [];
  const status = humanize(r.operational_status);
  const verification = humanize(r.verification_status);
  const org = clean(r.organization_name);
  const robot = robotLabel(r);
  if (status) meta.push(`Reported status: ${status}`);
  if (verification) meta.push(`Verification: ${verification}`);
  if (org) meta.push(`Organization: ${org}`);
  if (robot) meta.push(`Robot: ${robot}`);
  return '<li class="fc-ev">'
    + `<span class="fc-ev-when"><span class="fc-ev-kind">Source published</span>${timeTag(e.date, 'Undated')}</span>`
    + '<span class="fc-ev-body">'
    + link
    + (publisher && title ? ` <span class="fc-ev-pub">${esc(publisher)}</span>` : '')
    + (meta.length ? `<span class="fc-ev-meta">${meta.map((m) => `<span>${esc(m)}</span>`).join('')}</span>` : '')
    + '</span></li>';
}

function fact(label, value, unknown = 'Not recorded') {
  return `<div class="fc-fact"><dt>${esc(label)}</dt><dd>${value || `<span class="fc-unknown">${esc(unknown)}</span>`}</dd></div>`;
}

function renderCase(c) {
  const titleText = c.orgs[0] || 'Organization not recorded';
  const titleHtml = c.path ? `<a href="${esc(c.path)}">${esc(titleText)}</a>` : esc(titleText);
  const sub = [c.tasks[0] || 'Task not recorded', c.countries.length ? listText(c.countries, 2) : 'Location not recorded'];
  const verification = c.verification
    .map((v) => esc(c.rows.length > 1 ? `${v.label} (${v.n} ${v.n === 1 ? 'record' : 'records'})` : v.label))
    .join('<br>');
  const countryKeys = (c.countries.length ? c.countries : ['']).map(keyOf);
  const sectorKeys = (c.sectors.length ? c.sectors : ['']).map(keyOf);
  const recordWord = c.rows.length === 1 ? 'source record' : 'source records';
  const firstText = c.first ? ` · first public mention ${c.first.text}` : '';
  return `<li class="fc-case fc-s-${c.stage}" data-fc-case data-fc-stage="${c.stage}"`
    + ` data-fc-country="|${esc(countryKeys.join('|'))}|" data-fc-sector="|${esc(sectorKeys.join('|'))}|"`
    + ` data-fc-year="${esc(c.year || NONE)}" data-fc-records="${c.rows.length}">`
    + `<article class="fc-card" aria-labelledby="fc-c-${c.slug}">`
    + '<header class="fc-card-head">'
    + `<span class="fc-badge"><span class="fc-swatch" aria-hidden="true"></span>${esc(STAGE_LABEL[c.stage])}</span>`
    + `<h3 class="fc-card-title" id="fc-c-${c.slug}">${titleHtml}</h3>`
    + `<p class="fc-card-sub">${esc(sub.join(' · '))}</p>`
    + '</header>'
    + '<dl class="fc-facts">'
    + fact(c.orgsAreOperators ? 'Operator or customer' : 'Organizations named', esc(listText(c.orgs)))
    + fact('Task', esc(listText(c.tasks)))
    + fact('Location', esc(listText(c.countries)))
    + fact('Sector', esc(listText(c.sectors)))
    + fact('Robot', esc(listText(c.robots, 2)))
    + fact('Verification', verification)
    + fact('First public mention', c.first ? timeTag(c.first) : '', 'Undated')
    + fact('Latest source', c.latest ? timeTag(c.latest) : '', 'Undated')
    + '</dl>'
    + (c.events.length
      ? `<details class="fc-tl"><summary>Source timeline <span class="fc-tl-n">${c.rows.length} ${recordWord}${esc(firstText)}</span></summary><ol class="fc-evs">${c.events.map(renderEvent).join('')}</ol></details>`
      : '<p class="fc-caption">No public source records are attached to this case.</p>')
    + (c.path ? `<p class="fc-card-link"><a href="${esc(c.path)}">Open the full case<span class="fc-sr"> for ${esc(titleText)}</span></a></p>` : '')
    + '</article></li>';
}

function renderNotes() {
  return '<footer class="fc-notes"><h3 class="fc-h">How to read this</h3><ul>'
    + '<li>Stage is the strongest stage the public sources record for each case. It does not say whether the work continues today.</li>'
    + '<li>Dates are source publication dates. The first public mention is the earliest of them, not the date work began; check each case for observed dates.</li>'
    + '<li>Counts are cases and source records, not robots. Check unit counts in the original evidence.</li>'
    + '<li>Records are claims as their sources state them, not verified facts. The list covers the cases linked to this robot in the catalogue, not every deployment that may exist.</li>'
    + '</ul></footer>';
}

export function renderFieldCases(profile = {}) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const name = clean(p.name) || 'this robot';
  const ids = new Set();
  const cases = (Array.isArray(p.cases) ? p.cases : [])
    .filter((c) => c && typeof c === 'object')
    .map((c, i) => caseModel(c, i, ids));
  cases.sort((a, b) => {
    const s = STAGE_KEYS.indexOf(a.stage) - STAGE_KEYS.indexOf(b.stage);
    if (s) return s;
    const la = a.latest ? a.latest.iso : '';
    const lb = b.latest ? b.latest.iso : '';
    if (la !== lb) return la < lb ? 1 : -1;
    return a.index - b.index;
  });

  const family = Boolean(p.familyOf && cases.length);
  if(family) for(const c of cases)c.slug='family-'+c.slug;
  const titleId = family ? 'fc-family-title' : 'fc-title';
  const head = `<header class="fc-head"><p class="fc-kicker">${family?'Family deployments':'Deployments'}</p>`
    + `<h2 class="fc-title" id="${titleId}">${esc(name)} in the field</h2>`;

  if (!cases.length) {
    return `<section id="field-cases" class="fc fc-empty" aria-labelledby="fc-title">${head}`
      + `<p class="fc-lede">No model-specific cases are linked to ${esc(name)} in the public catalogue yet. That does not mean none exist; it means that no specific match has been established here.</p></header>`
      + `${renderNotes()}</section>`;
  }

  const many = cases.length > 1;
  const countries = tally(cases, 'countries');
  const sectors = tally(cases, 'sectors');
  const years = yearItems(cases);
  const lede = many
    ? `${cases.length} cases from public sources, grouped by the strongest stage each source records. Select a stage, country, sector or year to narrow the list.`
    : 'One case from public sources, with every source behind it.';

  return `<section id="${family?'rf-family':'field-cases'}" class="fc" data-fc-root aria-labelledby="${titleId}">${head}`
    + (family ? `<p class="fc-lede">All generations are included. ${p.modelCount||'None'} of these cases explicitly identify ${esc(p.familyOf)}. <a href="#digit-field">See the work at each site and which generation was used</a> · <a href="#rf-spec">${esc(p.familyOf)} specifications</a></p>` : '')
    + `<p class="fc-lede">${esc(lede)}</p></header>`
    + renderTotals(cases)
    + `<div class="fc-overview${many ? '' : ' fc-overview-one'}">`
    + renderStages(cases, many)
    + (many
      ? renderBars('country', 'Where', countries, 'countries', 'Country of the deployment as recorded. A case can appear in more than one country.')
        + renderBars('sector', 'Sector', sectors, 'sectors', '')
        + renderYears(cases)
      : '')
    + '</div>'
    + (many ? renderTools(countries, sectors, years) : '')
    + `<p class="fc-status" data-fc-status aria-live="polite">${esc(statusLine(cases.length))}</p>`
    + `<ol class="fc-list" data-fc-list>${cases.map(renderCase).join('')}</ol>`
    + '<p class="fc-none" data-fc-none hidden>No cases match these filters. <button type="button" class="fc-reset" data-fc-reset>Reset filters</button></p>'
    + renderNotes()
    + '</section>';
}

export default renderFieldCases;
