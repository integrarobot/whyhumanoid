// Views over the Simulators ecosystem records (WH-SIMULATORS-ECOSYSTEM-20261216-01). Every view reads the same
// `ecosystem` object embedded in data/simulators/atlas.json: landing entries, chooser, pathways, recipes, the
// layer comparison and the profile sections. Static HTML first; JavaScript only reorders and explains.
import { editorial, landingEntries, pageIntro, pathwayOutcome, renderChooserHelp, renderRecipeIntro, setupGuidesLabel } from './simulators-editorial.mjs';
const ed = () => editorial();
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const PATHWAYS_PATH = '/simulators/pathways/';
export const RECIPES_PATH = '/simulators/recipes/';
export const LAYERS_PATH = '/simulators/compare/';
export const pathwayPath = (id) => `${PATHWAYS_PATH}${id}/`;

const label = (eco, kind, id) => eco.vocabularies[kind].find((item) => item.id === id)?.label ?? id;
const byId = (items) => new Map(items.map((item) => [item.id, item]));
const runnableHere = (e) => e.routes.some((r) => ['browser-local', 'recorded-output'].includes(r.mode) && r.path);
const href = (r) => r.path ?? r.url;
const external = (r) => (r.url ? ' target="_blank" rel="noopener noreferrer"' : '');
const mobileText = { works: 'Works on phones and tablets', 'desktop-recommended': 'Desktop recommended', 'not-supported': 'Needs a computer', unknown: 'Mobile support not established' };
const gpuText = { none: 'No GPU needed', optional: 'GPU optional', required: 'NVIDIA GPU required', unknown: 'GPU requirement not established' };

function routeLinks(eco, e) {
  return e.routes.map((r) => `<a class="eco-route" data-mode="${escape(r.mode)}" href="${escape(href(r))}"${external(r)}><span class="eco-mode">${escape(label(eco, 'accessModes', r.mode))}</span> ${escape(r.label)}${r.url ? ' <span aria-label="opens in a new tab">↗</span>' : ''}</a>`).join('');
}

function names(atlas) {
  return new Map([...atlas.simulators.map((s) => [s.id, { name: s.name, path: `/simulators/${s.slug}/` }]), ...(atlas.resources ?? []).map((r) => [r.id, { name: r.name, path: r.url }])]);
}

function experienceCard(eco, atlas, e, { heading = 'h3', why = '', carry = '' } = {}) {
  const n = names(atlas);
  const projects = e.projectIds.map((id) => n.get(id)).filter(Boolean).map((p) => `<a href="${escape(p.path)}">${escape(p.name)}</a>`).join(', ');
  return `<article class="eco-card" id="exp-${escape(e.id)}" data-experience="${escape(e.id)}">
<p class="eco-kind">${escape(label(eco, 'semanticKinds', e.semanticKind))} · ${escape(e.robot.name)}</p>
<${heading}>${escape(e.title)}</${heading}>
${why ? `<p class="eco-why"><strong>Why this step:</strong> ${escape(why)}</p>` : ''}
<dl class="eco-facts"><div><dt>Question</dt><dd>${escape(e.question)}</dd></div><div><dt>You can change</dt><dd>${escape(e.change)}</dd></div><div><dt>You get</dt><dd>${escape(e.output)}</dd></div><div><dt>Not established</dt><dd>${escape(e.limits)}</dd></div>${carry ? `<div><dt>Carry forward</dt><dd>${escape(carry)}</dd></div>` : ''}</dl>
<p class="eco-routes">${routeLinks(eco, e)}</p>
<p class="eco-meta">${escape(mobileText[e.mobile])}${projects ? ` · Uses ${projects}` : ''}</p>
</article>`;
}

/** Compact goal navigation and the four entries, placed before the featured labs. */
export function renderEcosystemNav(eco, atlas) {
  const entries = landingEntries(ed(), atlas?.simulators.length ?? '');
  return `<nav class="eco-entries" aria-label="Ways to use Simulators">${entries.map(([h, t, d]) => `<a href="${h}"><strong>${t}</strong><span>${d}</span></a>`).join('')}<a href="#how-it-works"><strong>How it works</strong><span>Models, engines, policies and how to read a result.</span></a><a href="#business-uses"><strong>For companies</strong><span>Example uses and how to brief your team.</span></a></nav>
<nav class="eco-goals" aria-label="Start from a goal"><span>Start from a goal:</span> ${eco.workflows.map((w) => `<a href="${pathwayPath(w.id)}">${escape(w.title)}</a>`).join('')}</nav>`;
}

/** Every experience that computes or replays on this site, by goal. */
export function renderTryALab(eco, atlas) {
  const here = eco.experiences.filter(runnableHere);
  const goals = eco.vocabularies.goals.filter((g) => here.some((e) => e.goals[0] === g.id));
  return `<section id="try-a-lab" class="eco-section" aria-labelledby="try-a-lab-title"><p class="eyebrow">Try a lab</p><h2 id="try-a-lab-title">${here.length} experiments you can run or replay here</h2>
<p>${escape(ed().landing.try)}</p>
${goals.map((g) => `<h3>${escape(g.label)}</h3><ul class="eco-list">${here.filter((e) => e.goals[0] === g.id).map((e) => `<li><a href="${escape(href(e.routes[0]))}">${escape(e.title)}</a> <span class="eco-mode">${escape(label(eco, 'semanticKinds', e.semanticKind))} · ${escape(label(eco, 'accessModes', e.routes[0].mode))}</span><br><span>${escape(e.question)}</span></li>`).join('')}</ul>`).join('\n')}
<p><a href="${PATHWAYS_PATH}">Follow a pathway from first experiment to your own tools</a> · <a href="${RECIPES_PATH}">${escape(setupGuidesLabel(ed()))}</a></p></section>`;
}

/** The chooser. Without JavaScript it lists every experience by goal with its requirements. */
export function renderChooser(eco, atlas) {
  const opt = (kind, extra = []) => [...extra, ...eco.vocabularies[kind].map((v) => [v.id, v.label])].map(([id, l]) => `<option value="${escape(id)}">${escape(l)}</option>`).join('');
  const cards = eco.experiences.map((e) => {
    const data = { goals: e.goals, classes: e.robot.classes, mobile: e.mobile, generated: Boolean(e.generated), routes: e.routes.map(({ mode, os, gpu, account, note, caveats, testedOs, support }) => ({ mode, os, gpu, account: Boolean(account), ...(note ? { note } : {}), ...(caveats ? { caveats: caveats.map((c) => ({ os: c.os, text: c.text, version: c.version, url: c.source.url })) } : {}), ...(testedOs ? { testedOs } : {}), ...(support ? { support } : {}) })) };
    const req = e.routes.filter((r) => r.mode === 'local-install').map((r) => `${(r.os ?? []).map((o) => label(eco, 'systems', o)).join(', ')} · ${gpuText[r.gpu]}`);
    const support = e.routes.flatMap((r) => [
      ...(r.testedOs ? [`<span class="eco-support">Tested here on ${escape(r.testedOs.map((o) => label(eco, 'systems', o)).join(', '))}</span>`] : r.support === 'documented' ? ['<span class="eco-support">Documented by the project; not tested here</span>'] : []),
      ...(r.note ? [`<span class="eco-note">${escape(r.note)}</span>`] : []),
      ...(r.caveats ?? []).map((c) => `<span class="eco-caveat">${escape(c.os.map((o) => label(eco, 'systems', o)).join(', '))}: ${escape(c.text)} (<a href="${escape(c.source.url)}" rel="noopener">${escape(c.version)}</a>)</span>`),
    ]);
    return `<li class="eco-option" data-chooser-item='${escape(JSON.stringify(data))}' data-title="${escape(e.title)}"><a href="${escape(e.generated ? e.profile : href(e.routes[0]))}"${e.generated ? '' : external(e.routes[0])}>${escape(e.title)}</a> <span class="eco-mode">${escape(label(eco, 'semanticKinds', e.semanticKind))}</span><span class="eco-reasons" data-chooser-reasons></span><br><span>${escape(e.question)}</span><br><span class="eco-meta">${e.routes.map((r) => escape(label(eco, 'accessModes', r.mode))).join(' · ')}${req.length ? ` · ${escape(req.join('; '))}` : ''} · ${escape(mobileText[e.mobile])}</span>${support.length ? `<br>${support.join(' ')}` : ''}</li>`;
  });
  return `<section id="find-your-setup" class="eco-section" aria-labelledby="find-your-setup-title"><p class="eyebrow">Find your setup</p><h2 id="find-your-setup-title">What can you do with your equipment?</h2>
${renderChooserHelp(ed())}
<form class="eco-chooser" data-chooser hidden>
<label>Goal <select name="goal">${opt('goals')}</select></label>
<label>Robot <select name="robot">${opt('robotClasses')}</select></label>
<label>Equipment <select name="device">${opt('devices')}</select></label>
<label>System <select name="os">${opt('systems')}</select></label>
<label>Preference <select name="pref"><option value="browser">Start in the browser</option><option value="install">Installing is fine</option></select></label>
</form>
<p class="eco-summary" data-chooser-summary role="status" aria-live="polite" hidden></p>
<div class="eco-results" data-chooser-results hidden>
<h3>Open now</h3><p class="eco-meta">Labs that run or replay here, pages to read and provider sessions; a provider session may need an account.</p><ol data-chooser-group="now"></ol>
<h3>With installation on your computer</h3><ol data-chooser-group="install"></ol>
<details><summary>Not with this setup <span data-chooser-count="blocked"></span></summary><ol data-chooser-group="blocked"></ol></details>
<p class="eco-empty" data-chooser-empty hidden>Nothing listed fits this goal, robot and equipment. <button type="button" data-chooser-any>Show every robot for this goal</button>, switch Equipment to a laptop, or <a href="${PATHWAYS_PATH}">browse the pathways</a>.</p>
</div>
<ol class="eco-all" data-chooser-all>${cards.join('\n')}</ol>
<noscript><p>Every lab, guide and official setup route is listed above with its requirements. Enable JavaScript to filter by goal and equipment.</p></noscript></section>`;
}

/** The "Build your own" continuation after the Builder entry. */
export function renderBuildYourOwn(eco) {
  const ex = byId(eco.experiences);
  const pick = ['g1-workcell', 'model-explorer', 'recipe-menagerie', 'recipe-drake'].map((id) => ex.get(id));
  const b = ed().landing.buildYourOwn;
  return `<section id="build-your-own" class="eco-section eco-compact" aria-labelledby="build-your-own-title"><h2 id="build-your-own-title">${escape(b.title)}</h2><p>${escape(b.intro)}</p><ol class="sim-brief">${b.steps.map(([t, d]) => `<li><strong>${escape(t)}:</strong> ${escape(d)}</li>`).join('')}</ol><h3>Where to start</h3><ul class="eco-list">${pick.map((e) => `<li><a href="${escape(href(e.routes[0]))}">${escape(e.title)}</a> · ${escape(e.limits)}</li>`).join('')}</ul><p><a href="${pathwayPath('cell-planning')}">The cell planning pathway</a> explains which check each tool supports and what still needs validating.</p></section>`;
}

export function renderPathwaysIndex(eco) {
  return `<article class="entity simulator-profile eco-page"><p class="kicker">Simulators · Pathways</p><h1>Pathways: from a first experiment to your own tools</h1>
<p class="lede">Each pathway starts with a first step you can open now, says why each step follows and what to carry forward, and names the transitions that are not supported. A pathway is a learning sequence, not an automatic conversion between tools.</p>
${pageIntro(ed(), 'pathwaysIndex')}
<ul class="eco-list">${eco.workflows.map((w) => `<li><a href="${pathwayPath(w.id)}">${escape(w.title)}</a> · ${escape(w.audience)} ${w.steps.length} steps.<br><span>${escape(eco.vocabularies.goals.find((g) => g.id === w.goal).question)}</span><br><span class="eco-meta">Starts with: ${(() => { const first = byId(eco.experiences).get(w.steps[0].experienceId); return `${escape(first.title)} (${escape(label(eco, 'accessModes', first.routes[0].mode).toLowerCase())})`; })()}. ${escape(pathwayOutcome(ed(), w.id))}</span></li>`).join('')}</ul>
<p><a href="/simulators/#find-your-setup">Find your setup</a> · <a href="${RECIPES_PATH}">${escape(setupGuidesLabel(ed()))}</a> · <a href="${LAYERS_PATH}">Alternatives or layers?</a> · <a href="/simulators/">Back to Simulators</a></p></article>`;
}

export function renderPathway(eco, atlas, w) {
  const ex = byId(eco.experiences);
  const n = names(atlas);
  const goal = eco.vocabularies.goals.find((g) => g.id === w.goal);
  return `<article class="entity simulator-profile eco-page"><p class="kicker">Pathway · ${escape(goal.label)}</p><h1>${escape(w.title)}</h1>
<p class="lede">${escape(goal.question)}</p>
<p class="sim-page-intro">${escape(pathwayOutcome(ed(), w.id))}</p>
<p class="meta">For ${escape(w.audience.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase()))}. Before you start: ${escape(w.prerequisites)}</p>
<ol class="eco-steps">${w.steps.map((s) => `<li>${experienceCard(eco, atlas, ex.get(s.experienceId), { why: s.why, carry: s.carry })}</li>`).join('\n')}</ol>
<section><h2>Not supported between these steps</h2><ul>${w.unsupported.map((u) => `<li>${escape(u)}</li>`).join('')}</ul></section>
${w.nextOutside?.length ? `<section><h2>Continue with</h2><p>${w.nextOutside.map((id) => n.get(id)).map((p) => `<a href="${escape(p.path)}">${escape(p.name)}</a>`).join(' · ')}</p></section>` : ''}
<p><a href="${PATHWAYS_PATH}">All pathways</a> · <a href="/simulators/#find-your-setup">Find your setup</a> · <a href="/simulators/">Back to Simulators</a></p></article>`;
}

export function renderRecipes(eco, atlas) {
  const n = names(atlas);
  return `<article class="entity simulator-profile eco-page"><p class="kicker">Simulators · Setup guides</p><h1>Setup guides: tested and documented</h1>
<p class="lede">Concrete first steps for the original tools. A guide marked tested was run by whyhumanoid on the stated date and environment; a guide not executed follows the project's own documentation and says what it needs. A documentation review date is not a test date.</p>
${pageIntro(ed(), 'recipes')}
<p class="eco-meta">${eco.recipes.filter((r) => r.status === 'tested').length} tested: ${eco.recipes.filter((r) => r.status === 'tested').map((r) => `<a href="#${escape(r.id)}">${escape(r.title)}</a>`).join(' · ')}. ${eco.recipes.filter((r) => r.status !== 'tested').length} not executed: ${eco.recipes.filter((r) => r.status !== 'tested').map((r) => `<a href="#${escape(r.id)}">${escape(r.title)}</a>`).join(' · ')}.</p>
${eco.recipes.map((r) => `<section id="${escape(r.id)}" class="eco-recipe" data-status="${escape(r.status)}"><h2>${escape(r.title)}</h2>
<p class="eco-kind">${r.status === 'tested' ? `Tested on ${escape(r.testedAt)}` : 'Not executed by whyhumanoid'} · ${r.projectIds.map((id) => n.get(id)).map((p) => `<a href="${escape(p.path)}">${escape(p.name)}</a>`).join(', ')}</p>
${renderRecipeIntro(ed(), r.id)}
<p><strong>${r.status === 'tested' ? 'Tested environment' : 'Documented environment'}:</strong> ${escape(r.environment)}</p>
<p class="eco-meta">Run these commands in a terminal on your computer${r.status === 'tested' ? '' : '. They have not been run by whyhumanoid'}.</p>
<pre><code>${r.steps.map(escape).join('\n')}</code></pre>
${r.observed ? `<p><strong>Observed:</strong> ${escape(r.observed)}</p>` : ''}${r.blocker ? `<p><strong>Why not executed:</strong> ${escape(r.blocker)}</p>` : ''}
<p><strong>Not tested:</strong> ${escape(r.notTested)}</p>
${r.files.length ? `<p>${r.files.map((f) => `<a href="${escape(f)}" download>${escape(f.split('/').pop())}</a>`).join(' · ')}</p>` : ''}</section>`).join('\n')}
<p><a href="${PATHWAYS_PATH}">Pathways</a> · <a href="/simulators/">Back to Simulators</a></p></article>`;
}

/** Alternatives or complementary layers: documented relations first, then a picker. */
export function renderLayers(eco, atlas) {
  const n = names(atlas);
  const projects = eco.projects.filter((p) => n.has(p.id) && atlas.simulators.some((s) => s.id === p.id));
  const kinds = eco.vocabularies.relationKinds;
  const items = projects.map((p) => ({ id: p.id, name: n.get(p.id).name, roles: p.roles, goals: p.goals }));
  const rels = eco.relations.map((r) => ({ from: r.from, to: r.to, kind: r.kind, scope: r.versionScope, url: r.source.url, locator: r.source.locator }));
  return `<article class="entity simulator-profile eco-page"><p class="kicker">Simulators · Compare</p><h1>Alternatives or complementary layers?</h1>
${pageIntro(ed(), 'compare')}
<p class="lede">Before comparing two tools, check whether they do the same job. robosuite runs on MuJoCo and RoboCasa runs on robosuite: those are layers you combine, not rivals. Numbers are compared only when a study used the same protocol.</p>
<form class="eco-layers" data-layers hidden data-items='${escape(JSON.stringify(items))}' data-relations='${escape(JSON.stringify(rels))}' data-roles='${escape(JSON.stringify(Object.fromEntries(eco.vocabularies.roles.map((r) => [r.id, r.label]))))}' data-kinds='${escape(JSON.stringify(Object.fromEntries(kinds.map((k) => [k.id, k.label]))))}' data-goals='${escape(JSON.stringify(Object.fromEntries(eco.vocabularies.goals.map((g) => [g.id, g.label]))))}'>
<label>First tool <select name="a">${items.map((i) => `<option value="${escape(i.id)}">${escape(i.name)}</option>`).join('')}</select></label>
<label>Second tool <select name="b">${items.map((i, k) => `<option value="${escape(i.id)}"${k === 1 ? ' selected' : ''}>${escape(i.name)}</option>`).join('')}</select></label>
</form>
<div class="eco-verdict" data-layers-verdict role="status" aria-live="polite" hidden></div>
<section><h2>Documented relations</h2>${kinds.filter((k) => eco.relations.some((r) => r.kind === k.id)).map((k) => `<h3>${escape(k.label)}</h3><p>${escape(k.definition)}</p><ul>${eco.relations.filter((r) => r.kind === k.id).map((r) => `<li><a href="${escape(n.get(r.from).path)}">${escape(n.get(r.from).name)}</a> → <a href="${escape(n.get(r.to).path)}">${escape(n.get(r.to).name)}</a> · ${escape(r.versionScope)} · <a href="${escape(r.source.url)}">source</a> (${escape(r.source.locator)})</li>`).join('')}</ul>`).join('\n')}</section>
<section><h2>Roles</h2><p>Tools with the same role and goal are candidate alternatives; check requirements and the comparison protocol before choosing.</p><div class="scroll"><table class="dir"><thead><tr><th scope="col">Role</th><th scope="col">Tools</th></tr></thead><tbody>${eco.vocabularies.roles.map((role) => [role, projects.filter((p) => p.roles.includes(role.id))]).filter(([, ps]) => ps.length).map(([role, ps]) => `<tr><th scope="row">${escape(role.label)}</th><td>${ps.map((p) => `<a href="${escape(n.get(p.id).path)}">${escape(n.get(p.id).name)}</a>`).join(', ')}</td></tr>`).join('')}</tbody></table></div></section>
<p><a href="/simulators/compare/isaac-sim-vs-genesis/">Isaac Sim vs Genesis World: a sourced comparison</a> · <a href="/simulators/#engines">All simulators</a></p></article>`;
}

/** Profile section: role, layer, relations, experiences, pathways and recipes for one catalogue record. */
export function renderProfileEcosystem(eco, atlas, record) {
  const p = eco.projects.find((x) => x.id === record.id);
  if (!p) return '';
  const n = names(atlas);
  const rel = eco.relations.filter((r) => r.from === record.id || r.to === record.id);
  const kind = (id) => eco.vocabularies.relationKinds.find((k) => k.id === id);
  const exps = eco.experiences.filter((e) => e.projectIds.includes(record.id) && !e.generated);
  const paths = eco.workflows.filter((w) => w.steps.some((s) => exps.some((e) => e.id === s.experienceId)) || (w.nextOutside ?? []).includes(record.id));
  const recipes = eco.recipes.filter((r) => r.projectIds.includes(record.id));
  return `<section id="ecosystem"><h2>Role in the ecosystem</h2>
<p><strong>${p.roles.map((r) => escape(label(eco, 'roles', r))).join(' · ')}.</strong> ${escape(p.layer)}</p>
${rel.length ? `<h3>Related tools</h3><ul>${rel.map((r) => { const other = n.get(r.from === record.id ? r.to : r.from); const dir = r.from === record.id ? kind(r.kind).label : `${kind(r.kind).label} (from ${n.get(r.from).name})`; return `<li>${escape(dir)}: <a href="${escape(other.path)}">${escape(other.name)}</a> · ${escape(r.versionScope)} · <a href="${escape(r.source.url)}">source</a></li>`; }).join('')}</ul>` : ''}
${exps.length ? `<h3>Experiences</h3><ul>${exps.map((e) => `<li><a href="${escape(href(e.routes[0]))}">${escape(e.title)}</a> · ${escape(label(eco, 'semanticKinds', e.semanticKind))} · ${e.routes.map((r) => escape(label(eco, 'accessModes', r.mode))).join(' / ')}</li>`).join('')}</ul>` : ''}
${recipes.length ? `<h3>Setup guides</h3><ul>${recipes.map((r) => `<li><a href="${RECIPES_PATH}#${escape(r.id)}">${escape(r.title)}</a> · ${r.status === 'tested' ? `tested on ${escape(r.testedAt)}` : 'not executed by whyhumanoid'}</li>`).join('')}</ul>` : ''}
${paths.length ? `<p>In the pathways: ${paths.map((w) => `<a href="${pathwayPath(w.id)}">${escape(w.title)}</a>`).join(' · ')} · <a href="${LAYERS_PATH}">Alternatives or layers?</a></p>` : `<p><a href="${LAYERS_PATH}">Alternatives or layers?</a></p>`}
</section>`;
}

export const rolesFor = (eco, id) => eco?.projects.find((p) => p.id === id)?.roles ?? [];
export const roleLabel = (eco, id) => label(eco, 'roles', id);

/** Where to go after an experience: its pathway, the next step and why, from the same records as the pathways. No file
 *  is converted between steps; a step is a learning sequence. */
export function renderContinue(eco, ids, { heading = 'h2' } = {}) {
  const ex = byId(eco.experiences);
  const link = (e) => { const r = e.generated ? { path: e.profile } : e.routes[0]; return `<a href="${escape(href(r))}"${external(r)}>${escape(e.title)}</a>`; };
  const items = [];
  const shown = new Set(ids);
  for (const id of ids) {
    const e = ex.get(id);
    if (!e) throw new Error(`continuation: unknown experience ${id}`);
    for (const w of eco.workflows) {
      const i = w.steps.findIndex((s) => s.experienceId === id);
      if (i < 0) continue;
      const step = w.steps[i];
      const next = w.steps[i + 1];
      const where = `<a href="${pathwayPath(w.id)}">${escape(w.title)}</a>, step ${i + 1} of ${w.steps.length}`;
      if (next) {
        shown.add(next.experienceId);
        items.push(`<li>${where}. <strong>Next:</strong> ${link(ex.get(next.experienceId))}. <span class="eco-why">Why: ${escape(next.why)}</span>${step.carry ? ` <span class="eco-carry">Carry forward: ${escape(step.carry)}</span>` : ''}</li>`);
      } else items.push(`<li>${where}: the last step of this pathway.</li>`);
    }
    for (const nextId of e.next ?? []) {
      if (shown.has(nextId)) continue;
      shown.add(nextId);
      const n = ex.get(nextId);
      items.push(`<li><strong>Related:</strong> ${link(n)}. <span class="eco-why">${escape(n.question)}</span></li>`);
      if (items.length >= 4) break;
    }
  }
  if (!items.length) return '';
  return `<aside class="eco-continue" data-eco-continue aria-label="Continue from here"><${heading}>Continue from here</${heading}><ul>${items.join('')}</ul><p class="eco-meta">A next step is a learning sequence: nothing you do here is converted or carried into the next tool automatically. <a href="${PATHWAYS_PATH}">All pathways</a> · <a href="/simulators/#find-your-setup">Find your setup</a></p></aside>`;
}
