// Robot Agent Lab paths below the workbench. Watch an agent: step through recorded decisions one at a time.
// Each step shows only what the actor could see before deciding, then the action, the observation and the verdict.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mm = (n) => `${n < 0 && n > -0.5 ? '≈0' : n.toFixed(2)} mm`;

export async function mountPaths({ fixture }) {
  const claude = await fetch(new URL('./fixtures/grip-claude-bridge.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const host = document.querySelector('[data-ral-watch-live]');
  if (!host || !fixture) return;
  const episodes = [['codex', 'Codex · recorded decisions'], ['fixed', 'Fixed 10 N rule'], ['interval', 'Interval search']].map(([k, label]) => ({ k, label, ep: fixture.episodes[k] }));
  if (claude) episodes.splice(1, 0, { k: 'claude', label: 'Claude · live decisions, hidden case', ep: claude });
  host.innerHTML = `<h3>Step through an episode</h3><div class="ral-row"><label>Episode<select data-watch-ep>${episodes.map((e) => `<option value="${e.k}">${esc(e.label)}</option>`).join('')}</select></label><button type="button" data-watch-prev>Previous decision</button><button type="button" data-watch-next>Next decision</button></div><div class="ral-card" data-watch-card aria-live="polite"></div>`;
  host.hidden = false;
  const sel = host.querySelector('[data-watch-ep]'), card = host.querySelector('[data-watch-card]');
  const prev = host.querySelector('[data-watch-prev]'), next = host.querySelector('[data-watch-next]');
  let k = 0;
  const render = () => {
    const { ep } = episodes.find((e) => e.k === sel.value);
    const n = ep.attempts.length;
    k = Math.max(0, Math.min(n, k));
    const t = ep.task, f = t.actionSpace.fields[0];
    if (k === n) {
      card.innerHTML = `<p><strong>Episode ended after ${n} attempt${n === 1 ? '' : 's'}.</strong> ${ep.outcome.success ? `Lowest successful force tried: ${ep.outcome.bestSuccessfulForceN} N.` : 'No hold within the budget.'} Revealed now: friction ${ep.revealed.friction} on ${esc(ep.revealed.appliesTo)}.</p><p class="ral-meta">${esc(ep.actor.name)} · ${esc(ep.actor.type)} · identity ${esc(ep.actor.identity)}${ep.actor.source ? ` · ${esc(ep.actor.source)}` : ''}</p>`;
    } else {
      const a = ep.attempts[k], earlier = ep.attempts.slice(0, k);
      card.innerHTML = `<dl class="ral-steps">
<div><dt>Task</dt><dd>${esc(t.purpose)} ${esc(t.acceptance.rule)}</dd></div>
<div><dt>Visible before decision ${k + 1}</dt><dd>Mass ${t.params.massKg.toFixed(3)} kg · offset ${t.params.offsetMm} mm · ${f.min} to ${f.max} N · ${t.budget.attempts - k} attempts left · friction hidden${earlier.length ? `<br>Earlier: ${earlier.map((e) => `${e.action.forceN} N → min lift ${mm(e.measurements.minLiftMm)}, ${e.verdict.pass ? 'held' : 'not held'}`).join('; ')}` : ''}</dd></div>
<div><dt>Chosen action</dt><dd>${a.action.forceN} N per jaw</dd></div>
<div><dt>Observation</dt><dd>Jaws rose ${a.measurements.jawRiseMm[0].toFixed(1)} mm · minimum cube lift ${mm(a.measurements.minLiftMm)} · minimum contact ${Math.min(...a.measurements.minContactN).toFixed(3)} N${a.measurements.firstFailure ? ` · first failure at ${a.measurements.firstFailure.tS.toFixed(3)} s` : ''}</dd></div>
<div><dt>Independent verdict</dt><dd class="${a.verdict.pass ? 'ral-pass' : 'ral-fail'}">${a.verdict.pass ? '✓' : '✗'} ${esc(a.verdict.reason)}</dd></div></dl>`;
    }
    prev.disabled = k === 0; next.disabled = k === n;
  };
  sel.addEventListener('change', () => { k = 0; render(); });
  prev.addEventListener('click', () => { k--; render(); });
  next.addEventListener('click', () => { k++; render(); });
  render();
}
