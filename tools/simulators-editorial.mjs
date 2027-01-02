// Editorial overlay for /simulators (WH-SIMULATORS-COPY-20261216-01). Explanations only: how each page and lab works,
// what to do and how to read the result. Technical facts stay in data/simulators/atlas.json and the ecosystem registry.
// The validator checks coverage (every lab adapter, profile, recipe and pathway), that every control named in a step is
// a visible label of the enhanced interface (never a hidden native button), and the house style.
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const EDITORIAL_PATH = 'tools/simulators/editorial.json';

// Where each workbench adapter's own labels are written: source HTML plus the scripts that render options.
const labSources = {
  pinocchio: ['tools/simulators/pinocchio.html', 'simulators/assets/pinocchio/lab.js'],
  pythonrobotics: ['tools/simulators/pythonrobotics.html', 'simulators/assets/pythonrobotics/lab.js'],
  rapier: ['tools/simulators/rapier.html', 'simulators/assets/rapier/lab.js'],
  g1: ['tools/simulators/humanoid-workcell.html', 'simulators/assets/workcell/workcell.js'],
  asimov: ['tools/simulators/asimov-1.html', 'simulators/assets/locomotion-lab.js'],
  skills: ['tools/simulators/humanoid-skills.html', 'simulators/assets/humanoid-skills/skills.js'],
  physical: ['tools/simulators/physical.html', 'simulators/assets/physical-lab.js'],
  guided: ['tools/simulators/task-lab.html', 'simulators/assets/task-lab.js', 'simulators/assets/task-lab-core.js', 'tools/simulators-view.mjs'],
  calvin: ['tools/simulators/landing.html'], ramp: ['tools/simulators/landing.html'], newton: ['tools/simulators/landing.html', 'simulators/assets/newton-playback.js'],
  bambot: ['tools/simulators/bambot.html', 'simulators/labs/bambot/drive.js'],
  reachy: ['tools/simulators/reachy.html', 'simulators/labs/reachy/reachy.js'],
  uaibot: ['tools/simulators/uaibot.html', 'simulators/labs/uaibot/reach.js'],
  native: ['tools/simulators/native.html', 'simulators/labs/native/native.js'],
  forecast: ['tools/simulators/rwm-lite.html', 'simulators/labs/rwm-lite/app.mjs'],
  palletizing: ['tools/simulators/palletizing-flow.html', 'simulators/assets/palletizing-flow.js'],
  manipulation: ['tools/simulators/manipulation-runs.html', 'simulators/labs/manipulation-runs/manipulation.js'],
};
// Labels the workbench adds or renames (simulator-workbench.js).
const workbenchLabels = ['Run', 'Replay', 'Pause', 'Step', 'Reset', 'Export', 'Speed', '3D', 'Side', 'Top', 'Fit', 'Full screen', 'Info', 'Sideways', 'Turn'];
// Native buttons the workbench hides behind Run, Step, Reset and Export. Instructions must never name them.
export const HIDDEN_NATIVE_LABELS = ['Run policy', 'Play sequence', 'Next step', 'Run solver', 'Reset arm', 'Run drive', 'Play run', 'Play trace', 'Run physics', 'Run experiment', 'Run physical task', 'Run task in MuJoCo', 'Load model (19 MB)', 'Run forecast', 'Download forecast JSON', 'Reset pose', 'Export JSON'];
// Optional practical help on a profile. A profile that has a guide must fill every field.
export const PROFILE_GUIDE_FIELDS = [['how', 'How to start'], ['why', 'Why use it'], ['example', 'Example'], ['decision', 'Team decision'], ['limit', 'Limit']];
const banned = [/—/, /\bcrucial\b/i, /\bguarantee/i, /\bcertif(y|ied)\b/i, /\bROI\b/, /\bproven\b/i];

const plain = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;|&rsquo;/g, "'").replace(/&minus;/g, '−').replace(/\s+/g, ' ');

function strings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

export function editorialProblems(ed, { atlas, profiles }) {
  const problems = [];
  const eco = atlas.ecosystem;
  for (const s of strings(ed)) for (const b of banned) if (b.test(s)) problems.push(`house style: ${b} in "${s.slice(0, 60)}"`);
  const adapters = profiles.map((p) => p.id);
  const missingLabs = adapters.filter((id) => !ed.labs[id]);
  const extraLabs = Object.keys(ed.labs).filter((id) => !adapters.includes(id));
  if (missingLabs.length || extraLabs.length) problems.push(`labs: missing ${missingLabs} extra ${extraLabs}`);
  for (const p of profiles) {
    const lab = ed.labs[p.id];
    if (!lab) continue;
    const tabs = p.panels.map(([, label]) => label);
    const source = (labSources[p.id] ?? []).map((f) => (existsSync(new URL(f, root)) ? read(f) : (problems.push(`labs.${p.id}: missing source ${f}`), ''))).join(' ');
    const text = plain(source) + ' ' + source;
    const allowed = new Set([...workbenchLabels, ...tabs, ...(p.stepLabel ? [p.stepLabel] : [])]);
    if (!(lab.steps?.length >= 3 && lab.steps.length <= 5)) problems.push(`labs.${p.id}: needs 3 to 5 steps`);
    for (const field of ['title', 'computes', 'purpose', 'outcome', 'prerequisites', 'firstChange', 'output', 'export', 'limits']) if (!lab[field]) problems.push(`labs.${p.id}: missing ${field}`);
    if (!lab.next?.length) problems.push(`labs.${p.id}: missing next`);
    for (const step of [lab.quick, ...(lab.steps ?? [])]) {
      if (!step?.text || !step.controls?.length) { problems.push(`labs.${p.id}: a step has no text or controls`); continue; }
      for (const c of step.controls) {
        if (HIDDEN_NATIVE_LABELS.includes(c)) problems.push(`labs.${p.id}: "${c}" is a hidden native button`);
        else if (!allowed.has(c) && !text.includes(c)) problems.push(`labs.${p.id}: control "${c}" is not a label of this lab`);
        if (!step.text.includes(c)) problems.push(`labs.${p.id}: control "${c}" is not named in its step`);
      }
      for (const h of HIDDEN_NATIVE_LABELS) if (new RegExp(`\\b${h.replace(/[()]/g, '\\$&')}\\b`).test(step.text)) problems.push(`labs.${p.id}: step text names hidden "${h}"`);
    }
  }
  const slugs = atlas.simulators.map((s) => s.slug);
  const gaps = (have, want, kind) => { const m = want.filter((x) => !have[x]); const e = Object.keys(have).filter((x) => !want.includes(x)); if (m.length || e.length) problems.push(`${kind}: missing ${m} extra ${e}`); };
  gaps(ed.profiles, slugs, 'profiles');
  gaps(ed.recipes, eco.recipes.map((r) => r.id), 'recipes');
  gaps(ed.pathways, eco.workflows.map((w) => w.id), 'pathways');
  const roles = new Set();
  for (const [slug, p] of Object.entries(ed.profiles)) {
    if (!p.role || !p.useFor || p.next?.length !== 2) problems.push(`profiles.${slug}: role, useFor and next are required`);
    if (p.guide) for (const [field] of PROFILE_GUIDE_FIELDS) if (!p.guide[field]) problems.push(`profiles.${slug}: guide.${field} is required`);
    if (roles.has(p.role)) problems.push(`profiles.${slug}: role repeats another profile`);
    roles.add(p.role);
  }
  for (const [id, r] of Object.entries(ed.recipes)) if (!r.outcome || !r.where || !r.expect) problems.push(`recipes.${id}: outcome, where and expect are required`);
  return problems;
}

let cache;
export function editorial({ atlas, profiles } = {}) {
  const ed = cache ??= JSON.parse(read(EDITORIAL_PATH));
  if (atlas && profiles) {
    const problems = editorialProblems(ed, { atlas, profiles });
    if (problems.length) throw new Error(`Simulators editorial overlay:\n${problems.join('\n')}`);
  }
  return ed;
}

/** Every internal link in the overlay, for the built-site link check. */
export const editorialLinks = (ed) => strings(ed).filter((s) => /^\/[a-z0-9]/.test(s) && !/\s/.test(s));

const link = ([label, href]) => `<a href="${escape(href)}"${/^https?:/.test(href) ? ' rel="noopener"' : ''}>${escape(label)}</a>`;
const fill = (text, count) => escape(text).replaceAll('{count}', String(count));

// ---- Labs ----
export function renderLabQuick(ed, id) {
  const lab = ed.labs[id];
  return `<p class="sim-quick" data-sim-quick="${escape(id)}"><strong>Quick start:</strong> ${escape(lab.quick.text)} <a href="#guide-${escape(id)}">Full guide</a></p>`;
}

export function renderLabGuide(ed, id, { heading = 'h2', challenge = null } = {}) {
  const lab = ed.labs[id];
  const sub = heading === 'h2' ? 'h3' : 'h4';
  return `<section class="sim-guide" id="guide-${escape(id)}" data-sim-guide="${escape(id)}" aria-labelledby="guide-${escape(id)}-title">
<${heading} id="guide-${escape(id)}-title">How to use: ${escape(lab.title)}</${heading}>
<p class="sim-guide-purpose">${escape(lab.purpose)} <span class="sim-guide-outcome">You end with: ${escape(lab.outcome)}</span></p>
${challenge ? `<p class="sim-guide-challenge"><a href="#challenge" data-chl-link>Try the challenge</a>: ${escape(challenge.title)} (${escape(challenge.minutes.toLowerCase())})</p>\n` : ''}<div class="sim-guide-grid">
<div><${sub}>Steps</${sub}><ol>${lab.steps.map((s) => `<li>${escape(s.text)}</li>`).join('')}</ol>
<p><strong>A first change to compare:</strong> ${escape(lab.firstChange)}</p></div>
<dl>
<div><dt>What it computes</dt><dd>${escape(lab.computes)}</dd></div>
<div><dt>You need</dt><dd>${escape(lab.prerequisites)}</dd></div>
<div><dt>Reading the result</dt><dd>${escape(lab.output)}</dd></div>
<div><dt>What Export gives you</dt><dd>${escape(lab.export)}</dd></div>
<div><dt>Not established</dt><dd>${escape(lab.limits)}</dd></div>
<div><dt>Next</dt><dd>${lab.next.map(link).join(' · ')}</dd></div>
</dl></div></section>`;
}

// ---- Landing ----
export function renderHowItWorks(ed) {
  const h = ed.landing.howItWorks;
  const pairs = (items) => `<dl class="sim-terms">${items.map(([t, d]) => `<div><dt>${escape(t)}</dt><dd>${escape(d)}</dd></div>`).join('')}</dl>`;
  return `<section class="method sim-explainer" id="how-it-works" aria-labelledby="how-it-works-title"><p class="eyebrow">Before you choose</p><h2 id="how-it-works-title">${escape(h.title)}</h2>
<h3>How to use it</h3><ol class="sim-brief">${h.flow.map(([t, d]) => `<li><strong>${escape(t)}:</strong> ${escape(d)}</li>`).join('')}</ol>
<p>${escape(h.intro)}</p>
<h3>The building blocks</h3>${pairs(h.blocks)}
<p>${escape(h.combine)} <a href="/simulators/compare/">Alternatives or layers?</a></p>
<h3>Reading a result</h3>${pairs(h.results)}
<details class="sim-glossary"><summary>Glossary</summary>${pairs(h.glossary)}</details></section>`;
}

export function renderUses(ed) {
  const u = ed.landing.uses;
  const b = ed.landing.brief;
  return `<section class="method sim-uses" id="business-uses" aria-labelledby="business-uses-title"><p class="eyebrow">For companies</p><h2 id="business-uses-title">${escape(u.title)}</h2>
<p>${escape(u.intro)}</p>
<div class="sim-use-list">${u.items.map((x) => `<article class="sim-use"><h3>${escape(x.area)}</h3><p class="sim-use-q">${escape(x.question)}</p><dl>
<div><dt>Use</dt><dd>${link(x.feature)}</dd></div><div><dt>You inspect</dt><dd>${escape(x.artefact)}</dd></div><div><dt>It informs</dt><dd>${escape(x.decision)}</dd></div><div><dt>Validate next</dt><dd>${escape(x.validate)}</dd></div></dl></article>`).join('')}</div>
<h3 id="prepare-a-brief">${escape(b.title)}</h3><p>${escape(b.intro)}</p>
<ol class="sim-brief">${b.items.map(([t, d]) => `<li><strong>${escape(t)}:</strong> ${escape(d)}</li>`).join('')}</ol>
<p>${b.links.map(link).join(' · ')}. ${escape(b.close)}</p></section>`;
}

export const renderHero = (ed, count) => fill(ed.landing.hero, count);
export const landingEntries = (ed, count) => ed.landing.entries.map(([h, t, d]) => [h, fill(t, count), fill(d, count)]);

export function renderChooserHelp(ed) {
  const c = ed.landing.chooser;
  return `<p>${escape(c.intro)}</p>
<details class="sim-chooser-help"><summary>How the chooser works</summary><dl class="sim-terms">${c.inputs.map(([t, d]) => `<div><dt>${escape(t)}</dt><dd>${escape(d)}</dd></div>`).join('')}</dl>
<dl class="sim-terms">${c.groups.map(([t, d]) => `<div><dt>${escape(t)}</dt><dd>${escape(d)}</dd></div>`).join('')}</dl><p>${escape(c.recover)}</p></details>`;
}

// ---- Profiles, recipes, pathways, pages ----
export function renderProfileUse(ed, slug) {
  const p = ed.profiles[slug];
  return `<section id="what-it-is-for" class="sim-use-profile"><h2>What it is for</h2><p><strong>Its job:</strong> ${escape(p.role)}</p><p><strong>Use it for:</strong> ${escape(p.useFor)}</p>${p.guide ? `<dl class="sim-terms">${PROFILE_GUIDE_FIELDS.map(([field, name]) => `<div><dt>${name}</dt><dd>${escape(p.guide[field])}</dd></div>`).join('')}</dl>` : ''}<p><strong>Next:</strong> ${link(p.next)}</p></section>`;
}

export function renderRecipeIntro(ed, id) {
  const r = ed.recipes[id];
  return `<dl class="sim-terms sim-recipe-intro"><div><dt>What you get</dt><dd>${escape(r.outcome)}</dd></div><div><dt>Where it runs</dt><dd>${escape(r.where)}</dd></div><div><dt>What you should see</dt><dd>${escape(r.expect)}</dd></div></dl>`;
}

export const pathwayOutcome = (ed, id) => ed.pathways[id];
export const pageIntro = (ed, key) => `<p class="sim-page-intro">${escape(ed.pages[key])}</p>`;
export const setupGuidesLabel = (ed, short = false) => (short ? ed.nav.setupGuidesShort : ed.nav.setupGuides);

/** Lab ids that the given dedicated lab page hosts. */
export function labIdForPage(profiles, name) {
  const map = { 'humanoid-workcell': 'g1', 'asimov-1': 'asimov', 'humanoid-skills': 'skills', 'rwm-lite': 'forecast', 'palletizing-flow': 'palletizing', 'manipulation-runs': 'manipulation' };
  const id = map[name] ?? name;
  if (!profiles.some((p) => p.id === id)) throw new Error(`No workbench adapter for lab page ${name}`);
  return id;
}

export const _test = { plain, labSources, readdirSync };
