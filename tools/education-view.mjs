// Education under Other Robots (/other-robots/education/): a curated resource index in two separate sections.
//   1. Open projects: data/education/projects.json, as recorded by OpenRobotz (cost as the source states it, six file
//      statuses, ecosystems, hardware and software licence ids, dated maintenance, specs and sources).
//   2. Archive: the educational entries of the earlier Other Robots list, linked to their existing pages.
// The two sections are not a count of distinct robots and may overlap. Everything is static HTML that works without
// JavaScript; assets/education.js only adds search, filters and the compare selection. No inline styles or scripts.
import { OR_PATH, OR_PATHS, fmtDate } from './other-robots-view.mjs';

export const EDUCATION_PATH = OR_PATHS.education;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export const EDU_CATEGORIES = Object.freeze({ arm: 'Robot arm', hand: 'Robot hand', biped: 'Biped', humanoid: 'Humanoid', mobile: 'Mobile robot', quadruped: 'Quadruped', rover: 'Rover', drone: 'Drone', other: 'Other' });
export const EDU_FILES = Object.freeze({ cad: ['CAD', 'CAD files'], bom: ['BOM', 'Bill of materials'], pcb: ['PCB', 'Circuit boards'], code: ['Code', 'Source code'], sim: ['Sim', 'Simulation'], guide: ['Guide', 'Build guide'] });
const STATES = Object.freeze({ yes: 'Yes', partial: 'Partial', na: 'N/A', unknown: 'Unknown' });
const STATE_LONG = Object.freeze({ yes: 'published', partial: 'partly published', na: 'not applicable', unknown: 'not established' });
const UPKEEP = Object.freeze({ active: 'Active', quiet: 'Quiet', dormant: 'Dormant' });
const QUALIFIER = Object.freeze({ exact: '', about: 'About ', under: 'Under ' });
// Ids used by the page itself: a project slug can never take one of them.
const PAGE_IDS = new Set(['projects', 'archive', 'reading', 'projects-h', 'archive-h', 'reading-h', 'edu-tools', 'edu-q', 'edu-cat', 'edu-count', 'edu-cmp', 'cat-toggle', 'cat-menu']);

// ---- Validation: the file is reviewed data, so anything malformed fails the build with the field that broke.
function fail(where, msg) { throw new Error(`data/education/projects.json ${where}: ${msg}`); }
function httpsOrNull(v, where) {
  if (v == null || v === '') return null;
  let u;
  try { u = new URL(String(v)); } catch { fail(where, `not a URL: ${v}`); }
  if (u.protocol !== 'https:') fail(where, `links must be https: ${v}`);
  if (u.username || u.password) fail(where, 'links must not carry credentials');
  return u.href;
}
const dateOrNull = (v, where) => {
  if (v == null || v === '') return null;
  const s = String(v);
  if (!/^\d{4}(-\d{2}(-\d{2})?)?(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(s)) fail(where, `not an ISO date: ${s}`);
  return s.slice(0, 10);
};
const textOrNull = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());
const countOrNull = (v, where) => {
  if (v == null || v === '') return null;
  if (!Number.isFinite(Number(v)) || Number(v) < 0) fail(where, `not a count: ${v}`);
  return Number(v);
};

export function normaliseProjects(input, { knownPath = () => true } = {}) {
  const raw = Array.isArray(input) ? input : Array.isArray(input?.projects) ? input.projects : fail('root', 'expected an array of projects');
  const seen = new Set();
  return raw.map((p, i) => {
    const at = `project ${i + 1}${p?.slug ? ` (${p.slug})` : ''}`;
    if (!p || typeof p !== 'object') fail(at, 'not an object');
    const slug = String(p.slug ?? '');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail(at, `slug must be lower-case words joined by hyphens: "${slug}"`);
    if (PAGE_IDS.has(slug)) fail(at, `slug "${slug}" is reserved by the page`);
    if (seen.has(slug)) fail(at, `duplicate slug "${slug}"`);
    seen.add(slug);
    const name = textOrNull(p.name) ?? fail(at, 'name is required');
    if (!EDU_CATEGORIES[p.category]) fail(at, `category must be one of ${Object.keys(EDU_CATEGORIES).join(', ')}`);
    let cost = null;
    if (p.cost != null) {
      const c = p.cost;
      if (!Number.isFinite(Number(c.amount)) || Number(c.amount) < 0) fail(at, 'cost.amount must be a number');
      if (!/^[A-Z]{3}$/.test(String(c.currency ?? ''))) fail(at, 'cost.currency must be an ISO 4217 code');
      if (!(c.qualifier in QUALIFIER)) fail(at, 'cost.qualifier must be exact, about or under');
      cost = { amount: Number(c.amount), currency: c.currency, qualifier: c.qualifier, scope: textOrNull(c.scope), sourceUrl: httpsOrNull(c.sourceUrl, `${at} cost.sourceUrl`) };
    }
    const openness = Object.fromEntries(Object.keys(EDU_FILES).map((k) => {
      const o = p.openness?.[k] ?? null;
      const state = o?.state ?? 'unknown';
      if (!(state in STATES)) fail(at, `openness.${k}.state must be yes, partial, na or unknown`);
      return [k, { state, sourceUrl: httpsOrNull(o?.sourceUrl, `${at} openness.${k}.sourceUrl`) }];
    }));
    const lic = p.licensing ?? null;
    const licensing = { hardware: textOrNull(lic?.hardware), software: textOrNull(lic?.software), sourceUrl: httpsOrNull(lic?.sourceUrl, `${at} licensing.sourceUrl`) };
    const a = p.activity ?? null;
    let weekly = null;
    if (a?.weeklyCommits != null) {
      if (!Array.isArray(a.weeklyCommits) || a.weeklyCommits.some((n) => !Number.isFinite(Number(n)) || Number(n) < 0)) fail(at, 'activity.weeklyCommits must be a list of counts or null');
      weekly = a.weeklyCommits.slice(-52).map(Number);
      if (!weekly.length) weekly = null;
    }
    const activity = { weekly, contributors: countOrNull(a?.contributors, `${at} activity.contributors`), stars: countOrNull(a?.stars, `${at} activity.stars`), capturedAt: dateOrNull(a?.capturedAt, `${at} activity.capturedAt`) };
    let upkeep = null;
    if (p.upkeep != null) {
      if (!(p.upkeep.level in UPKEEP)) fail(at, 'upkeep.level must be active, quiet or dormant');
      upkeep = { level: p.upkeep.level, latestAt: dateOrNull(p.upkeep.latestAt, `${at} upkeep.latestAt`), capturedAt: dateOrNull(p.upkeep.capturedAt, `${at} upkeep.capturedAt`), stale: p.upkeep.stale === true };
    }
    const specs = (Array.isArray(p.specs) ? p.specs : []).map((s, j) => ({ label: textOrNull(s?.label) ?? fail(at, `specs[${j}].label is required`), value: textOrNull(s?.value) ?? fail(at, `specs[${j}].value is required`), sourceUrl: httpsOrNull(s?.sourceUrl, `${at} specs[${j}].sourceUrl`) }));
    const ecosystemNames = { python: 'Python', arduino: 'Arduino', raspberry_pi: 'Raspberry Pi', mujoco: 'MuJoCo', esp32: 'ESP32', ros2: 'ROS 2', lerobot: 'LeRobot', isaac: 'Isaac', ros1: 'ROS 1', gazebo: 'Gazebo', pybullet: 'PyBullet' };
    const ecosystems = (Array.isArray(p.ecosystems) ? p.ecosystems : []).map(textOrNull).filter(Boolean).map(e => ecosystemNames[e] || e);
    let relatedPath = null;
    if (p.relatedPath != null && p.relatedPath !== '') {
      relatedPath = String(p.relatedPath);
      if (!/^\/[a-z0-9][a-z0-9/-]*\/$/.test(relatedPath)) fail(at, `relatedPath must be a site path like /humanoids/name/: ${relatedPath}`);
      if (!knownPath(relatedPath)) fail(at, `relatedPath ${relatedPath} is not a page of this build`);
    }
    return {
      slug, name, revision: p.repoCommit, maker: textOrNull(p.maker), category: p.category,
      url: httpsOrNull(p.url, `${at} url`), repoUrl: httpsOrNull(p.repoUrl, `${at} repoUrl`), guideUrl: httpsOrNull(p.guideUrl, `${at} guideUrl`),
      checkedAt: dateOrNull(p.checkedAt, `${at} checkedAt`), ecosystems, cost, openness, licensing, activity, upkeep, specs, relatedPath,
    };
  }).sort((x, y) => x.name.localeCompare(y.name, 'en', { sensitivity: 'base' }) || x.slug.localeCompare(y.slug));
}

// ---- Small pieces.
const time = (d) => (d ? `<time datetime="${esc(d)}">${esc(fmtDate(d))}</time>` : '');
const na = (t) => `<span class="edu-na">${esc(t)}</span>`;
const src = (u, label = 'source') => (u ? ` <a class="edu-src" href="${esc(u)}" rel="noopener noreferrer">${esc(label)}<span class="edu-vh"> (${esc(host(u))})</span></a>` : '');
const lbl = (t) => `<span class="edu-lbl">${esc(t)}</span>`;
function money(c) {
  let s;
  try { s = new Intl.NumberFormat('en-GB', { style: 'currency', currency: c.currency, currencyDisplay: 'code', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(c.amount); }
  catch { s = `${c.currency} ${c.amount}`; }
  return `${QUALIFIER[c.qualifier]}${s.replace(/ /g, ' ')}`;
}
const plural = (n, w, ws = `${w}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? w : ws}`;

function costCell(p) {
  if (!p.cost) return `${lbl('Maker cost')}${na('Not stated')}`;
  return `${lbl('Maker cost')}<span class="edu-cost">${esc(money(p.cost))}</span>${p.cost.scope ? `<span class="edu-scope">${esc(p.cost.scope)}</span>` : `<span class="edu-scope">${na('Scope not stated')}</span>`}${p.cost.sourceUrl ? `<span class="edu-scope">${src(p.cost.sourceUrl).trim()}</span>` : ''}`;
}
function filesCell(p) {
  const chips = Object.entries(EDU_FILES).map(([k, [short, long]]) => {
    const o = p.openness[k];
    return `<li class="edu-st edu-st-${o.state}" title="${esc(`${long}: ${STATE_LONG[o.state]}`)}"><span class="edu-mk" aria-hidden="true"></span><abbr class="edu-st-k" title="${esc(long)}">${esc(short)}</abbr> <span class="edu-st-v">${esc(STATES[o.state])}</span><span class="edu-vh">, ${esc(long)} ${esc(STATE_LONG[o.state])}</span></li>`;
  }).join('');
  const available = Object.values(p.openness).filter(o => o.state === 'yes').length;
  return `${lbl('Files')}<strong class="edu-total">${available} of 6 available</strong><ul class="edu-files">${chips}</ul>`;
}
function licenceCell(p) {
  const l = p.licensing;
  const one = (k, v) => `<span class="edu-lic"><span class="edu-lic-k">${k}</span> ${v ? `<code>${esc(v)}</code>` : na('Not stated')}</span>`;
  return `${lbl('Licences')}${one('HW', l.hardware)}${one('SW', l.software)}`;
}
function ecoCell(p) {
  return `${lbl('Ecosystems')}${p.ecosystems.length ? `<ul class="edu-eco">${p.ecosystems.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : na('Not stated')}`;
}
// 52 weekly bars as an inline SVG drawn with attributes only (no style attribute), with a text equivalent.
function bars(weekly, capturedAt) {
  const max = Math.max(...weekly);
  const total = weekly.reduce((a, b) => a + b, 0);
  const active = weekly.filter((n) => n > 0).length;
  const w = 3, h = 22;
  const rects = weekly.map((n, i) => {
    if (!n) return '';
    const bh = Math.max(2, Math.round((n / max) * h));
    return `<rect x="${i * w}" y="${h - bh}" width="${w - 1}" height="${bh}"/>`;
  }).join('');
  const text = `${plural(total, 'commit')} in the ${weekly.length} weeks${capturedAt ? ` to ${fmtDate(capturedAt)}` : ''}, ${active} of them with activity${max ? `, at most ${max} in one week` : ''}`;
  return `<svg class="edu-bars" viewBox="0 0 ${weekly.length * w} ${h}" width="${weekly.length * w}" height="${h}" role="img" aria-label="${esc(text)}" focusable="false"><title>${esc(text)}</title><rect class="z" x="0" y="21" width="100%" height="1"/>${rects}</svg>`;
}
function upkeepCell(p) {
  const u = p.upkeep;
  const a = p.activity;
  const head = u
    ? `<span class="edu-up edu-up-${u.level}"><span class="edu-mk" aria-hidden="true"></span>${esc(UPKEEP[u.level])}</span>${u.stale ? ' <span class="edu-stale">Reading may be out of date</span>' : ''}`
    : na('Maintenance not captured');
  const latest = u?.latestAt ? `<span class="edu-dim">Latest change ${time(u.latestAt)}</span>` : u ? `<span class="edu-dim">${na('Latest change not captured')}</span>` : '';
  const graph = a.weekly ? bars(a.weekly, a.capturedAt ?? u?.capturedAt) : `<span class="edu-dim">${na('No weekly activity captured')}</span>`;
  const when = u?.capturedAt ? `<span class="edu-dim">Read ${time(u.capturedAt)}</span>` : '';
  return `${lbl('Maintenance')}${head}${latest}${graph}${when}`;
}
function nameCell(p) {
  return `<h3 class="edu-name"><a href="#${esc(p.slug)}">${esc(p.name)}</a></h3>${p.maker ? `<span class="edu-maker">${esc(p.maker)}</span>` : ''}<span class="edu-cat">${esc(EDU_CATEGORIES[p.category])}</span>`;
}
function linksList(p) {
  const out = [];
  if (p.url) out.push(`<li><a href="${esc(p.url)}" rel="noopener noreferrer">${/openrobotz/i.test(host(p.url)) ? 'OpenRobotz page' : 'Project page'}</a>${p.checkedAt ? ` <span class="edu-dim">reviewed ${time(p.checkedAt)}</span>` : ''}</li>`);
  if (p.repoUrl) out.push(`<li><a href="${esc(p.repoUrl)}" rel="noopener noreferrer">Upstream repository</a> <span class="edu-dim">${esc(host(p.repoUrl))}</span></li>`);
  if (p.repoUrl && p.revision) out.push(`<li><a href="${esc(p.repoUrl)}/tree/${esc(p.revision)}" rel="noopener noreferrer">Reviewed version · ${esc(p.revision.slice(0, 7))}</a></li>`);
  if (p.guideUrl && p.guideUrl !== p.url) out.push(`<li><a href="${esc(p.guideUrl)}" rel="noopener noreferrer">Build guide</a> <span class="edu-dim">${esc(host(p.guideUrl))}</span></li>`);
  if (p.relatedPath) out.push(`<li><a href="${esc(p.relatedPath)}">Related entry on whyhumanoid</a></li>`);
  return out.length ? `<ul class="edu-links">${out.join('')}</ul>` : na('No links recorded');
}
function detailsBlock(p) {
  const specs = p.specs.length
    ? `<dl class="edu-specs">${p.specs.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}${src(s.sourceUrl)}</dd></div>`).join('')}</dl>`
    : `<p>${na('No specifications recorded.')}</p>`;
  const files = `<ul class="edu-ev">${Object.entries(EDU_FILES).map(([k, [, long]]) => { const o = p.openness[k]; return `<li><b>${esc(long)}</b>: ${esc(STATE_LONG[o.state])}${o.sourceUrl ? src(o.sourceUrl, 'where') : o.state === 'unknown' ? '' : ` ${na('no link recorded')}`}</li>`; }).join('')}</ul>`;
  const a = p.activity;
  const nums = [a.contributors != null ? plural(a.contributors, 'contributor') : null, a.stars != null ? plural(a.stars, 'star') : null].filter(Boolean);
  const act = `<p>${nums.length ? esc(nums.join(', ')) : na('Contributors and stars not captured')}${a.capturedAt ? `, read ${time(a.capturedAt)}` : ''}. Repository activity is a reading of the public repository, not a measure of quality or support.</p>`;
  const lic = `<p>Hardware ${p.licensing.hardware ? `<code>${esc(p.licensing.hardware)}</code>` : na('not stated')}, software ${p.licensing.software ? `<code>${esc(p.licensing.software)}</code>` : na('not stated')}${src(p.licensing.sourceUrl)}. Licence identifiers as the source states them; we give no view on commercial use.</p>`;
  return `<details class="edu-more"><summary>Specs, evidence and sources</summary><div class="edu-more-b">
<section><h4>Specifications</h4>${specs}</section>
<section><h4>Files</h4>${files}</section>
<section><h4>Licences</h4>${lic}</section>
<section><h4>Activity</h4>${act}</section>
<section><h4>Links</h4>${linksList(p)}</section>
</div></details>`;
}
function projectRow(p) {
  const q = norm([p.name, p.maker, EDU_CATEGORIES[p.category], ...p.ecosystems, p.licensing.hardware, p.licensing.software, ...p.specs.map((s) => `${s.label} ${s.value}`)].filter(Boolean).join(' '));
  const open = Object.keys(EDU_FILES).filter((k) => ['yes', 'partial'].includes(p.openness[k].state)).join(' ');
  return `<li class="edu-row" id="${esc(p.slug)}" data-edu-row data-q="${esc(q)}" data-cat="${esc(p.category)}" data-open="${esc(open)}">
<div class="edu-c edu-c-name">${nameCell(p)}</div>
<div class="edu-c edu-c-cost">${costCell(p)}</div>
<div class="edu-c edu-c-files">${filesCell(p)}</div>
<div class="edu-c edu-c-lic">${licenceCell(p)}</div>
<div class="edu-c edu-c-eco">${ecoCell(p)}</div>
<div class="edu-c edu-c-up">${upkeepCell(p)}</div>
<div class="edu-c edu-c-pick"><label class="edu-pick" hidden><input type="checkbox" data-edu-pick value="${esc(p.slug)}"><span>Compare<span class="edu-vh"> ${esc(p.name)}</span></span></label></div>
${detailsBlock(p)}
</li>`;
}
function archiveItem(r) {
  const q = norm(`${r.label ?? r.name} ${r.description ?? ''}`);
  const d = textOrNull(r.description);
  return `<li data-edu-arch data-q="${esc(q)}"><a href="${esc(r.path)}">${esc(r.label ?? r.name)}</a>${d ? ` <span class="edu-arch-d">${esc(d)}</span>` : ''}</li>`;
}

// ---- Page body (inside the article). projects: the raw file; archive: legacy edubot entries {name, label, path, description}.
export function renderEducation({ projects: input, archive = [], knownPath } = {}) {
  const projects = normaliseProjects(input, { knownPath });
  const arch = [...archive].sort((a, b) => String(a.label ?? a.name).localeCompare(String(b.label ?? b.name), 'en', { sensitivity: 'base' }));
  const catCounts = Object.keys(EDU_CATEGORIES).map((k) => [k, projects.filter((p) => p.category === k).length]).filter(([, n]) => n);
  const checked = projects.map((p) => p.checkedAt).filter(Boolean).sort();
  const span = checked.length ? (checked[0] === checked.at(-1) ? `on ${fmtDate(checked[0])}` : `between ${fmtDate(checked[0])} and ${fmtDate(checked.at(-1))}`) : '';
  const tools = `<form class="edu-tools" id="edu-tools" role="search" aria-label="Search and filter" data-edu-tools hidden>
<div class="edu-tools-r">
<label class="edu-field edu-field-q"><span>Search both lists</span><input type="search" id="edu-q" name="q" autocomplete="off" spellcheck="false" placeholder="Name, maker, ecosystem, licence" data-edu-q></label>
<label class="edu-field"><span>Project type</span><select id="edu-cat" name="cat" data-edu-cat><option value="">All types (${projects.length})</option>${catCounts.map(([k, n]) => `<option value="${k}">${esc(EDU_CATEGORIES[k])} (${n})</option>`).join('')}</select></label>
</div>
<fieldset class="edu-avail"><legend>Project files · includes partial releases</legend>${Object.entries(EDU_FILES).map(([k, [, long]]) => `<label><input type="checkbox" name="open" value="${k}" data-edu-open><span>${esc(long)}</span></label>`).join('')}</fieldset>
<div class="edu-tools-f"><output id="edu-count" class="edu-count" aria-live="polite" data-edu-count></output><button type="reset" class="edu-btn" data-edu-reset>Reset</button></div>

</form>
<div class="edu-cmpbar" id="edu-cmp" data-edu-cmpbar hidden><span data-edu-cmpcount>Select up to 4 projects to compare</span><button type="button" class="edu-btn edu-btn-hi" data-edu-compare disabled>Compare selected</button><button type="button" class="edu-btn" data-edu-clear>Clear selection</button></div>`;
  const legend = `<ul class="edu-legend" aria-label="File status marks">${Object.entries(STATES).map(([k, v]) => `<li class="edu-st edu-st-${k}"><span class="edu-mk" aria-hidden="true"></span><span class="edu-st-v">${esc(v)}</span></li>`).join('')}</ul>`;
  const head = `<div class="edu-thead" aria-hidden="true"><span>Project</span><span>Maker cost</span><span>Files</span><span>Licences</span><span>Ecosystems</span><span>Maintenance</span><span></span></div>`;
  return `<header class="edu-head">

<h1>Education</h1>
<p><a href="/other-robots/so-arm101/#build">Build the SO-101 base →</a> &nbsp; Interactive lesson · Stage 01</p>
<p class="lede">Compare costs, build files and activity across robot projects.</p>
</header>
<aside class="edu-caution" role="note">Projects and educational entries can overlap. Check suitability and safety for your group before building.</aside>
<nav class="edu-jump" aria-label="On this page"><a href="#projects">Open projects <span class="edu-dim">${projects.length}</span></a><a href="#archive">Educational collection <span class="edu-dim">${arch.length}</span></a><a href="#reading">How to read</a></nav>
<div class="edu-wrap" data-edu>
<section id="projects" class="edu-sec" aria-labelledby="projects-h">
<h2 class="edu-vh" id="projects-h">Open projects</h2>
<p class="edu-key">Projects from <a href="https://openrobotz.com/">OpenRobotz</a>. <span data-edu-tip hidden>Select up to four to compare.</span></p>
${tools}
${legend}
${projects.length ? `${head}<ol class="edu-list" data-edu-list>${projects.map(projectRow).join('\n')}</ol>` : `<p>${na('No open project has been reviewed yet.')}</p>`}
<p class="edu-empty" data-edu-empty-projects hidden>No open project matches. <button type="button" class="edu-btn" data-edu-reset>Reset</button></p>
</section>
<section id="archive" class="edu-sec" aria-labelledby="archive-h">
<h2 id="archive-h">Educational collection <span class="edu-dim">${arch.length}</span></h2>
<p class="edu-key">Each entry keeps its own page, with its description as recorded. Some name a maker, a kit or a programme rather than one robot, and these entries have not been reviewed like the open projects above.</p>
${arch.length ? `<ol class="edu-arch" data-edu-archlist>${arch.map(archiveItem).join('\n')}</ol>` : `<p>${na('No entries.')}</p>`}
<p class="edu-empty" data-edu-empty-archive hidden>No educational entry matches your search.</p>
</section>
</div>
<section id="reading" class="edu-sec edu-reading" aria-labelledby="reading-h">
<h2 id="reading-h">How to read this page</h2>
<ul>
<li>OpenRobotz reviewed project sources ${esc(span)}. Repository activity dates are shown separately.</li>
<li><b>Maker cost</b> is the figure the source gives, in its currency and for the scope it names (for example parts only, or a full kit). It is not converted, compared or a price you will pay.</li>
<li><b>Files</b> show six statuses: CAD files, bill of materials, circuit boards, source code, simulation and a build guide. Partial means some of it is published. N/A means the project has none to publish, for example no custom board. Unknown means OpenRobotz did not document it. Only fully available resources count towards the total.</li>
<li><b>Licences</b> are quoted separately for hardware and software. A missing identifier is shown as not stated.</li>
<li><b>Maintenance</b> is a dated reading of the public repository: its level, the latest change, and when available one bar per week of commits over a year. Bar heights are relative to each project’s busiest week. Activity does not establish quality, support or safety.</li>
</ul>
</section>`;
}

export const educationDescription = (projects, archive) => `Explore ${projects} projects from OpenRobotz and ${archive} educational resources. Compare costs, files, licences and recent activity.`;
