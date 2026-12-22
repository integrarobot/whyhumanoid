// Technical radar (22 Dec 2026): deployment-first technical checks for selected humanoid robot profiles, from the
// reviewed public file data/robots/technical-radar.json. Each check cites one public source, names the kind of evidence
// and says what it changes for a deployment and what to verify next. Static HTML, no script, no inline style; styles in
// assets/technical-radar.css. A check is never an installation record: factory options, measured tests, simulations and
// research results stay labelled as what they are; installations live in the profile's Deployment records.
//
// validateTechnicalRadar(data, { knownPaths, today }) -> { version: 1, profiles: [...] }
//   data        parsed JSON of data/robots/technical-radar.json
//   knownPaths  Set or array of existing robot page paths (e.g. "/humanoids/unitree-g1-138/"); required, every profile
//               path must be one of them
//   today       optional "YYYY-MM-DD"; when given, a check date after it is rejected
// Throws an Error whose message lists every problem; the same list is on error.problems. The returned object is a
// normalised, frozen copy (trimmed strings, no extra keys). Unknown keys are rejected so the contract stays exact.

export const TECHNICAL_RADAR_KINDS = Object.freeze({
  manufacturer: 'Manufacturer documentation',
  operator: 'Operator report',
  measurement: 'Measured test',
  research: 'Research result',
  service: 'Service documentation',
  repository: 'Code repository',
});

const PROFILE_KEYS = ['path', 'name', 'question', 'scope', 'checks'];
const CHECK_KEYS = ['system', 'variant', 'kind', 'fact', 'impact', 'verify', 'url', 'locator', 'checked'];
const MAX_TEXT = 1200;
const PATH_RE = /^\/humanoids\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;
const BLOCKED_HOSTS = /(^|\.)(docs\.google\.com|drive\.google\.com|sheets\.google\.com)$/i;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function isoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function safeUrl(u) {
  if (typeof u !== 'string' || u !== u.trim() || /\s/.test(u)) return 'must be a URL without spaces';
  let p;
  try { p = new URL(u); } catch { return 'is not a valid URL'; }
  if (p.protocol !== 'https:') return 'must use https';
  if (p.username || p.password) return 'must not carry credentials';
  if (!p.hostname || !p.hostname.includes('.')) return 'must have a public host name';
  if (BLOCKED_HOSTS.test(p.hostname)) return 'must not point to a Google Docs, Sheets or Drive document';
  return null;
}

export function validateTechnicalRadar(data, { knownPaths, today } = {}) {
  const problems = [];
  const known = knownPaths instanceof Set ? knownPaths : new Set(knownPaths ?? []);
  if (!known.size) problems.push('knownPaths is required and must list the existing robot page paths');
  if (today != null && !isoDate(today)) problems.push(`today "${today}" is not a valid YYYY-MM-DD date`);
  const text = (where, key, v) => {
    if (typeof v !== 'string' || !v.trim()) { problems.push(`${where}: ${key} is required and must be non-empty text`); return ''; }
    const t = v.trim();
    if (t.length > MAX_TEXT) problems.push(`${where}: ${key} is longer than ${MAX_TEXT} characters`);
    if (/[<>]/.test(t)) problems.push(`${where}: ${key} must be plain text without markup`);
    if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(t)) problems.push(`${where}: ${key} contains control characters`);
    return t;
  };
  const extra = (where, obj, allowed) => {
    for (const k of Object.keys(obj)) if (!allowed.includes(k)) problems.push(`${where}: unknown field "${k}"`);
  };

  if (!isObj(data)) throw Object.assign(new Error('technical radar: the file must be a JSON object'), { problems: ['the file must be a JSON object'] });
  extra('file', data, ['version', 'profiles']);
  if (data.version !== 1) problems.push('file: version must be 1');
  if (!Array.isArray(data.profiles)) problems.push('file: profiles must be an array');

  const seen = new Set();
  const profiles = (Array.isArray(data.profiles) ? data.profiles : []).map((p, i) => {
    const where = `profiles[${i}]`;
    if (!isObj(p)) { problems.push(`${where}: must be an object`); return null; }
    extra(where, p, PROFILE_KEYS);
    const path = typeof p.path === 'string' ? p.path : '';
    if (!PATH_RE.test(path)) problems.push(`${where}: path "${path}" must look like /humanoids/<slug>/`);
    else if (!known.has(path)) problems.push(`${where}: path "${path}" is not an existing robot page`);
    if (seen.has(path)) problems.push(`${where}: path "${path}" appears more than once`);
    seen.add(path);
    const out = { path, name: text(where, 'name', p.name), question: text(where, 'question', p.question), scope: text(where, 'scope', p.scope) };
    if (!Array.isArray(p.checks) || !p.checks.length) { problems.push(`${where}: checks must be a non-empty array`); out.checks = []; }
    else out.checks = p.checks.map((c, j) => {
      const w = `${where}.checks[${j}]`;
      if (!isObj(c)) { problems.push(`${w}: must be an object`); return null; }
      extra(w, c, CHECK_KEYS);
      const chk = {};
      for (const k of ['system', 'variant', 'fact', 'impact', 'verify', 'locator']) chk[k] = text(w, k, c[k]);
      if (typeof c.kind !== 'string' || !Object.hasOwn(TECHNICAL_RADAR_KINDS, c.kind)) problems.push(`${w}: kind "${c.kind}" must be one of ${Object.keys(TECHNICAL_RADAR_KINDS).join(', ')}`);
      chk.kind = c.kind;
      const bad = safeUrl(c.url);
      if (bad) problems.push(`${w}: url ${bad}`);
      chk.url = c.url;
      if (!isoDate(c.checked)) problems.push(`${w}: checked "${c.checked}" must be a valid YYYY-MM-DD date`);
      else if (today && isoDate(today) && c.checked > today) problems.push(`${w}: checked ${c.checked} is after ${today}`);
      chk.checked = c.checked;
      return Object.freeze(chk);
    });
    const ids = out.checks.filter(Boolean).map(checkId);
    if (ids.includes('radar-') || new Set(ids).size !== ids.length) problems.push(where + ': system anchors must be unique and nonempty');
    return out;
  });

  if (problems.length) throw Object.assign(new Error(`technical radar: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`), { problems });
  return Object.freeze({ version: 1, profiles: Object.freeze(profiles.map((p) => Object.freeze({ ...p, checks: Object.freeze(p.checks) }))) });
}

const checkId = (c) => 'radar-' + c.system.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const lastChecked = (p) => p.checks.reduce((m, c) => (c.checked > m ? c.checked : m), '');
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// One profile section, placed right after #deployment-records on the robot page.
export function renderTechnicalRadarSection(profile, esc) {
  if (!profile) return '';
  const checks = profile.checks.map((c, i) => `<li class="tr-check" id="${checkId(c)}"><details open><summary><span class="tr-sys">${esc(c.system)}</span> <span class="tr-var">${esc(c.variant)}</span> <span class="tr-kind tr-kind-${esc(c.kind)}">${esc(TECHNICAL_RADAR_KINDS[c.kind])}</span> <time class="tr-date" datetime="${esc(c.checked)}">checked ${esc(c.checked)}</time></summary>
<dl class="tr-dl"><dt>What the source states</dt><dd>${esc(c.fact)}</dd><dt>Deployment implications</dt><dd>${esc(c.impact)}</dd><dt>Next check</dt><dd>${esc(c.verify)}</dd><dt>Source</dt><dd><a href="${esc(c.url)}" rel="noopener noreferrer">${esc(hostOf(c.url))} ↗</a> <span class="tr-loc">${esc(c.locator)}</span></dd></dl></details></li>`).join('\n');
  return `<section id="technical-radar" class="tr" aria-labelledby="technical-radar-h">
<h2 id="technical-radar-h">Technical radar <span class="dim">(${profile.checks.length} check${profile.checks.length === 1 ? '' : 's'})</span></h2>
<p class="tr-q">${esc(profile.question)}</p>
<p class="tr-scope">${esc(profile.scope)}</p>
<p class="tr-note">Compare these sources with <a href="#deployment-records">deployment records</a> and <a href="#hardware">internal hardware</a>. Confirm the installed configuration before applying a result to another site.</p>
<ol class="tr-checks">
${checks}
</ol>
<p class="tr-foot"><a href="/humanoids/#technical-radar">Search all technical checks</a></p>
</section>
`;
}

// The compact index on /humanoids/, after the directory.
export function renderTechnicalRadarIndex(profiles, esc) {
  if (!profiles?.length) return '';
  const items = profiles.map((p) => `<li><a href="${esc(p.path)}#technical-radar">${esc(p.name)}</a> <span class="dim">(${p.checks.length} check${p.checks.length === 1 ? '' : 's'}, latest review <time datetime="${esc(lastChecked(p))}">${esc(lastChecked(p))}</time>)</span><p>${esc(p.question)}</p><ul class="tr-systems">${p.checks.map(c => `<li data-evidence="${esc([p.name,p.question,p.scope,c.system,c.variant,c.fact,c.impact,c.verify,c.locator].join(' '))}"><a href="${esc(p.path)}#${checkId(c)}">${esc(c.system)}</a></li>`).join('')}</ul></li>`).join('\n');
  return `<section id="technical-radar" class="tr tr-index" aria-labelledby="technical-radar-index-h">
<h2 id="technical-radar-index-h">Technical radar</h2>
<p class="tr-note">Explore ${profiles.reduce((sum,p) => sum + p.checks.length, 0)} technical checks across ${profiles.length} selected profiles. Each links a documented configuration to a decision about deployment or service.</p>
<div class="tr-search" hidden><label for="tr-query">Find a part, version or task</label><input id="tr-query" type="search" placeholder="Try B6802ZZ, firmware or conveyor"><output for="tr-query" aria-live="polite"></output></div>
<ol class="tr-list">
${items}
</ol>
<p class="tr-foot"><a href="/data/robots/technical-radar.json">Source data (JSON)</a></p>
</section>
`;
}

export const technicalRadarHead = (assetVersion) => `<link rel="stylesheet" href="/assets/technical-radar.css?v=${assetVersion('assets/technical-radar.css')}">\n`;
