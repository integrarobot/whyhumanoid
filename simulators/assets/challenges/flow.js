// Shared flow for the robotics challenges: Predict → Test → Explain → Take away. Engine rules stay in each lab's own
// modules; an adapter reads the lab's numeric records and reports what was compared and whether the task passed.
// Progress lives only in this tab's memory. Nothing is sent, stored or put in the URL.
import { STAGES, UNSURE, CHALLENGE_SCHEMA, CHALLENGE_VERSION, fill, nextChallenge, challengeUrl, canonicalUrl } from './content.js?v=1.0.0';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (v, digits = 0) => { if (!Number.isFinite(v)) return 'n/a'; let s = Number(v).toFixed(digits); if (/^-0(\.0+)?$/.test(s)) s = s.slice(1); return s.replace(/^-/, '−'); };
const plainNum = (v, digits = 0) => (Number.isFinite(v) ? Number(v).toFixed(digits) : '');
export const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = (header, rows) => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
export { plainNum };

export function download(filename, text, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The UTF-8 test brief. Every value comes from the adapter's validated records. */
export function briefText(challenge, b) {
  const lines = [
    'whyhumanoid robotics challenge: test brief',
    `Format: ${CHALLENGE_SCHEMA} ${CHALLENGE_VERSION}`,
    `Challenge: ${challenge.title}`,
    `Lab: ${canonicalUrl(challenge)}`,
    `Generated: ${b.generatedAt} in this browser from the results below. Nothing was sent or stored.`,
    `Data mode: ${b.mode}`,
    `Engine or model: ${b.engine}`,
    '',
    'Acceptance rule',
    ...[b.rule].flat().map((l) => `- ${l}`),
    '',
    'Compared inputs',
    ...b.compared.map((l) => `- ${l}`),
    '',
    'Results',
    ...b.results.map((l) => `- ${l}`),
  ];
  if (b.prediction) lines.push('', 'Prediction', `- ${b.prediction}`);
  if (b.assumptions?.length) lines.push('', 'Editable assumptions (illustrative, set by you; they never change recorded or calculated outcomes)', ...b.assumptions.map((l) => `- ${l}`));
  lines.push('', 'Limitations', `- ${b.limits}`, '', 'Next physical test (ask the supplier)', ...b.nextTest.map((l) => `- ${l}`));
  if (b.fieldSheet) lines.push('', b.fieldSheet.title, b.fieldSheet.header.join(' | '), ...b.fieldSheet.rows.map((r) => r.join(' | ')));
  lines.push('', 'This brief describes a simulation or an illustrative model. It is not a measurement of a real robot, site or supplier.');
  return lines.join('\n') + '\n';
}

const memory = new Map(); // challenge id -> { completed, completions } for this tab only

/**
 * adapter = {
 *   values(): copy placeholders, exploreTab, renderTest(el, ctx), progress(): {comparison, task, waiting?},
 *   reveal(prediction): html, interpretation(): [[id,label,feedback]], summary(): [html], renderTakeaway?(el, ctx),
 *   brief(): object for briefText, downloads?(): [{label, filename, type, content()}], reset(), filename,
 * }
 */
export function mountChallenge({ challenge, adapter }) {
  const section = document.getElementById('challenge');
  if (!section) return null;
  const values = adapter.values?.() ?? {};
  const evidence = section.querySelector('[data-chl-evidence]');
  const state = { stage: 'predict', reached: new Set(['predict']), prediction: null, answer: null, correct: false, exportBlocked: null };
  const mem = memory.get(challenge.id) ?? memory.set(challenge.id, { completed: false, completions: 0 }).get(challenge.id);
  const app = document.createElement('div');
  app.className = 'chl'; app.dataset.chlApp = challenge.id;
  const next = nextChallenge(challenge.id);
  app.innerHTML = `<p class="chl-eyebrow">Robotics challenge · ${esc(challenge.minutes)} · ${esc(challenge.mode)}</p>
<h2 class="chl-title" id="challenge-title" tabindex="-1">${esc(challenge.title)}</h2>
<ol class="chl-stages" aria-label="Challenge steps">${STAGES.map(([id, label], i) => `<li><button type="button" data-chl-goto="${id}"${i ? ' disabled' : ''}><span class="chl-n">${i + 1}</span> ${label}<span class="chl-mark" data-chl-mark="${id}"></span></button></li>`).join('')}</ol>
<div class="chl-stage" data-chl-stage="predict"><h3 tabindex="-1">Predict</h3>
<fieldset class="chl-choices"><legend>${esc(fill(challenge.prediction.question, values))}</legend>
${[...challenge.prediction.options, UNSURE].map(([id, label]) => `<label><input type="radio" name="chl-${challenge.id}-prediction" value="${id}"> ${esc(label)}</label>`).join('')}</fieldset>
<button type="button" class="chl-primary" data-chl-predict disabled>Lock in my prediction</button>
<p class="chl-note">Any answer is fine, including a wrong one. The comparison is shown after you choose.</p>
<p>${esc(fill(challenge.task, values))}</p>
<p class="chl-rule"><strong>Acceptance rule:</strong> ${esc(challenge.rule)}</p>
${(challenge.definitions ?? []).map((d) => `<details class="chl-def"><summary>${esc(d.summary)}</summary><p>${esc(fill(d.text, values))}</p></details>`).join('')}</div>
<div class="chl-stage" data-chl-stage="test" hidden><h3 tabindex="-1">Test</h3><p class="chl-you" data-chl-you></p><div data-chl-test></div>
<p class="chl-remaining" data-chl-remaining></p><button type="button" class="chl-primary" data-chl-to-explain disabled>Continue to Explain</button></div>
<div class="chl-stage" data-chl-stage="explain" hidden><h3 tabindex="-1">Explain</h3><div data-chl-reveal></div>
<fieldset class="chl-choices" data-chl-interpret><legend>${esc(challenge.interpretation.question)}</legend><div data-chl-options></div></fieldset>
<button type="button" class="chl-primary" data-chl-check-answer disabled>Check my answer</button><div class="chl-feedback" data-chl-answer-feedback></div>
<button type="button" class="chl-primary" data-chl-to-takeaway hidden>Continue to Take away</button></div>
<div class="chl-stage" data-chl-stage="takeaway" hidden><h3 tabindex="-1">Take away</h3><p class="chl-done" data-chl-done></p><ul class="chl-summary" data-chl-summary></ul><div data-chl-takeaway></div>
<p class="chl-blocked" id="chl-${challenge.id}-blocked" data-chl-blocked hidden></p>
<div class="chl-actions"><button type="button" data-chl-brief>Download test brief</button><span data-chl-downloads></span><button type="button" data-chl-again>Try again</button><button type="button" data-chl-explore>Explore freely</button></div>
<p class="chl-next">${next ? `Next challenge: <a href="${challengeUrl(next)}">${esc(next.title)}</a> · ` : ''}<a href="/simulators/#challenges">All robotics challenges</a></p></div>
<div class="chl-error" data-chl-error hidden></div>
<p class="chl-live" role="status" aria-live="polite" data-chl-live></p>`;
  const $ = (s) => app.querySelector(s), $$ = (s) => [...app.querySelectorAll(s)];
  const intro = section.querySelector('[data-chl-static]');
  if (intro) intro.hidden = true;
  section.prepend(app);
  section.setAttribute('aria-labelledby', 'challenge-title');
  section.dataset.chlReady = 'true';

  const ctx = {
    root: app, challenge, values,
    say(text) { $('[data-chl-live]').textContent = text; },
    update() { refresh(); },
    fail(message) {
      const box = $('[data-chl-error]'); box.hidden = false;
      box.innerHTML = `<p><strong>This step cannot be checked:</strong> ${esc(message)}</p><p>Your earlier valid results are kept. <button type="button" data-chl-error-explore>Back to the lab</button> or <a href="${esc(location.pathname)}">reload the lab without the challenge</a>.</p>`;
      box.querySelector('[data-chl-error-explore]').addEventListener('click', explore);
    },
    clearError() { const box = $('[data-chl-error]'); box.hidden = true; box.replaceChildren(); },
    evidence,
    showPanel: (id) => workbench()?.simulatorWorkbench?.showPanel(id),
    /** Blocks the brief while an input it quotes is invalid; null restores it. The other downloads are independent. */
    blockExport(reason) {
      state.exportBlocked = reason || null;
      const b = $('[data-chl-brief]'), note = $('[data-chl-blocked]');
      b.disabled = Boolean(reason); note.hidden = !reason; note.textContent = reason ? `Test brief unavailable: ${reason}` : '';
      if (reason) b.setAttribute('aria-describedby', note.id); else b.removeAttribute('aria-describedby');
    },
  };

  function workbench() { return section.closest('[data-sim-workbench]'); }
  function go(stage, { focus = true } = {}) {
    state.stage = stage; state.reached.add(stage);
    for (const el of $$('[data-chl-stage]')) el.hidden = el.dataset.chlStage !== stage;
    for (const b of $$('[data-chl-goto]')) { b.disabled = !state.reached.has(b.dataset.chlGoto); if (b.dataset.chlGoto === stage) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }
    if (stage === 'explain') renderExplain();
    if (stage === 'takeaway') renderTakeaway();
    if (focus) $(`[data-chl-stage="${stage}"] h3`).focus({ preventScroll: true });
    refresh();
  }
  function refresh() {
    const p = adapter.progress();
    const marks = { predict: state.prediction != null, test: p.comparison && p.task, explain: state.correct, takeaway: mem.completed && state.correct };
    for (const [id] of STAGES) { const m = $(`[data-chl-mark="${id}"]`); m.innerHTML = marks[id] ? ' ✓<span class="chl-sr"> done</span>' : ''; }
    const missing = [!p.comparison && 'make the comparison', !p.task && 'solve the task'].filter(Boolean);
    $('[data-chl-remaining]').textContent = missing.length ? `Still to do: ${missing.join(' and ')}.` : 'Comparison and task done.';
    $('[data-chl-to-explain]').disabled = Boolean(missing.length);
  }
  for (const r of $$('[data-chl-stage="predict"] input[type=radio]')) r.addEventListener('change', () => { const b = $('[data-chl-predict]'); b.disabled = false; b.scrollIntoView({ block: 'nearest' }); });
  $('[data-chl-predict]').addEventListener('click', () => {
    const picked = $('[data-chl-stage="predict"] input:checked');
    if (!picked) return;
    const all = [...challenge.prediction.options, UNSURE];
    state.prediction = { id: picked.value, label: all.find(([id]) => id === picked.value)[1] };
    $('[data-chl-you]').textContent = `Your prediction: ${state.prediction.label}. ${fill(challenge.comparisonPrompt, values)}`;
    go('test');
    ctx.say(`Prediction saved: ${state.prediction.label}. Now run the comparison.`);
  });
  adapter.renderTest($('[data-chl-test]'), ctx);
  $('[data-chl-to-explain]').addEventListener('click', () => go('explain'));
  for (const b of $$('[data-chl-goto]')) b.addEventListener('click', () => { if (state.reached.has(b.dataset.chlGoto)) go(b.dataset.chlGoto); });

  function renderExplain() {
    $('[data-chl-reveal]').innerHTML = adapter.reveal(state.prediction);
    const box = $('[data-chl-options]');
    const opts = adapter.interpretation();
    box.innerHTML = opts.map(([id, label]) => `<label><input type="radio" name="chl-${challenge.id}-answer" value="${id}"${state.answer === id ? ' checked' : ''}> ${esc(label)}</label>`).join('');
    $('[data-chl-check-answer]').disabled = !state.answer;
    for (const r of box.querySelectorAll('input')) r.addEventListener('change', () => { state.answer = r.value; $('[data-chl-check-answer]').disabled = false; });
  }
  $('[data-chl-check-answer]').addEventListener('click', () => {
    const opts = adapter.interpretation();
    const chosen = opts.find(([id]) => id === state.answer);
    if (!chosen) return;
    const p = adapter.progress();
    const ok = chosen[0] === challenge.interpretation.correct;
    const fb = $('[data-chl-answer-feedback]');
    fb.dataset.result = ok ? 'correct' : 'retry';
    fb.innerHTML = `<p><strong>${ok ? 'Correct.' : 'Not quite.'}</strong> ${chosen[2]}</p>${ok ? '' : '<p>Choose another answer and check again.</p>'}`;
    state.correct = ok;
    if (ok && p.comparison && p.task) {
      if (!mem.completed) mem.completions += 1;
      mem.completed = true;
      $('[data-chl-to-takeaway]').hidden = false;
      ctx.say('Correct. The challenge is complete in this tab.');
    } else {
      $('[data-chl-to-takeaway]').hidden = true;
      ctx.say(ok ? 'Correct, but the comparison or task is no longer complete.' : 'Not quite. Read the explanation and try another answer.');
    }
    refresh();
  });
  $('[data-chl-to-takeaway]').addEventListener('click', () => go('takeaway'));

  function renderTakeaway() {
    $('[data-chl-done]').textContent = mem.completed ? 'Challenge complete in this tab. Progress is kept only in this tab and disappears when you close or reload it.' : 'Finish the comparison, the task and the explanation to complete this challenge.';
    $('[data-chl-summary]').innerHTML = adapter.summary().map((l) => `<li>${l}</li>`).join('');
    const extra = $('[data-chl-takeaway]');
    extra.replaceChildren();
    adapter.renderTakeaway?.(extra, ctx);
    const holder = $('[data-chl-downloads]');
    holder.replaceChildren(...(adapter.downloads?.() ?? []).map((d) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = d.label; b.dataset.chlDownload = d.id; b.addEventListener('click', () => download(d.filename, d.content(), d.type)); return b; }));
  }
  $('[data-chl-brief]').addEventListener('click', () => {
    if (state.exportBlocked) { ctx.say(`Test brief unavailable: ${state.exportBlocked}`); return; }
    let b;
    try { b = adapter.brief(); } catch (error) { ctx.blockExport(error.message); ctx.say(`Test brief unavailable: ${error.message}`); return; }
    b.generatedAt = new Date().toISOString();
    b.prediction = state.prediction ? `${state.prediction.label}. ${b.predictionResult ?? ''}`.trim() : null;
    download(`whyhumanoid-challenge-${challenge.id}-brief.txt`, briefText(challenge, b));
    ctx.say('Test brief downloaded. It was generated in this browser from your results.');
  });
  function explore() {
    ctx.showPanel(adapter.exploreTab);
    ctx.say('Free exploration. Your challenge progress is kept in the Challenge tab.');
  }
  $('[data-chl-explore]').addEventListener('click', explore);
  $('[data-chl-again]').addEventListener('click', () => {
    state.prediction = null; state.answer = null; state.correct = false;
    state.reached = new Set(['predict']);
    for (const r of $$('input[type=radio]')) r.checked = false;
    $('[data-chl-predict]').disabled = true;
    $('[data-chl-to-takeaway]').hidden = true;
    const fb = $('[data-chl-answer-feedback]'); fb.replaceChildren(); delete fb.dataset.result;
    ctx.clearError(); ctx.blockExport(null);
    adapter.reset();
    go('predict');
    ctx.say('Exercise reset. The lab, its loaded runs and its settings are unchanged.');
  });

  // Deep link: #challenge opens the Challenge tab and focuses the heading, once the workbench has arranged the page.
  function open() {
    const shell = workbench();
    shell?.simulatorWorkbench?.showPanel('challenge');
    const target = shell ?? section;
    const header = document.querySelector('header.top');
    const offset = header && getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().height : 0;
    window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset - 8), behavior: 'auto' });
    $('#challenge-title').focus({ preventScroll: true });
  }
  function whenArranged(fn) {
    const lab = section.parentElement?.closest('[data-skills-lab],[data-browser-lab],[data-palletizing-lab]');
    let tries = 0;
    const wait = () => { if (workbench() || !lab || tries++ > 100) fn(); else setTimeout(wait, 50); };
    wait();
  }
  if (location.hash === '#challenge') whenArranged(open);
  window.addEventListener('hashchange', () => { if (location.hash === '#challenge') whenArranged(open); });
  refresh();
  return { ctx, state, open, go, memory: mem };
}
