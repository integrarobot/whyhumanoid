// Progressive enhancement for the Simulators chooser and the layer comparison. Without this module every
// experience, route and relation stays listed in the HTML. No score: each result is explained by recorded facts.
const text = (tag, value, className) => Object.assign(document.createElement(tag), { textContent: value, ...(className ? { className } : {}) });

const chooser = document.querySelector('[data-chooser]');
if (chooser) {
  const section = chooser.closest('section');
  const all = section.querySelector('[data-chooser-all]');
  const items = [...all.querySelectorAll('[data-chooser-item]')].map((li) => ({ li, data: JSON.parse(li.dataset.chooserItem) }));
  const results = section.querySelector('[data-chooser-results]');
  const summary = section.querySelector('[data-chooser-summary]');
  const groups = Object.fromEntries([...section.querySelectorAll('[data-chooser-group]')].map((el) => [el.dataset.chooserGroup, el]));
  const labels = (name) => Object.fromEntries([...chooser.elements[name].options].map((o) => [o.value, o.textContent]));
  const L = { goal: labels('goal'), robot: labels('robot'), device: labels('device'), os: labels('os') };
  const modeLabel = { 'browser-local': 'runs in your browser', 'recorded-output': 'replays recorded output', 'external-session': 'opens a provider session or notebook', read: 'is a page to read', 'local-install': 'installs on your computer' };

  function routeVerdict(route, item, v) {
    const unmet = [], notes = [];
    if (route.mode === 'local-install') {
      if (v.device === 'phone') unmet.push('needs a computer');
      if (route.os && !route.os.includes(v.os)) unmet.push(`not documented for ${L.os[v.os]}`);
      if (route.gpu === 'required' && v.device !== 'gpu') unmet.push('needs an NVIDIA GPU');
      if (route.gpu === 'unknown') notes.push('GPU requirement not established');
      if (route.gpu === 'optional' && v.device !== 'gpu') notes.push('runs without a GPU; a GPU is optional');
      if (route.testedOs) notes.push(route.testedOs.includes(v.os) ? `tested here on ${L.os[v.os]}` : `!tested here only on ${route.testedOs.map((o) => L.os[o]).join(', ')}; on ${L.os[v.os]} follow the project's documentation`);
      else if (route.support === 'documented') notes.push('documented by the project; not tested here');
      for (const c of route.caveats ?? []) if (c.os.includes(v.os)) notes.push(`!${L.os[v.os]}: ${c.text} (${c.version})`);
    } else if (v.device === 'phone') {
      if (item.mobile === 'not-supported') unmet.push('needs a computer');
      else if (item.mobile === 'desktop-recommended') notes.push('desktop recommended');
      else if (item.mobile === 'unknown') notes.push('mobile support not established');
    }
    if (route.note) notes.push(route.note);
    if (route.account) notes.push('needs a provider account');
    return { route, unmet, notes };
  }

  function update() {
    const v = Object.fromEntries(new FormData(chooser));
    for (const g of Object.values(groups)) g.replaceChildren();
    let counts = { now: 0, install: 0, blocked: 0 };
    const officialLast = (a, b) => Number(a.data.generated) - Number(b.data.generated);
    for (const { li, data } of items.filter((i) => i.data.goals.includes(v.goal)).sort(officialLast)) {
      const robotFit = v.robot === 'any' || data.classes.includes(v.robot) || data.classes.includes('any');
      const verdicts = data.routes.map((r) => routeVerdict(r, data, v));
      const ok = verdicts.filter((x) => !x.unmet.length);
      const here = ok.find((x) => x.route.mode !== 'local-install');
      const install = ok.find((x) => x.route.mode === 'local-install');
      let group = here && robotFit ? 'now' : install && robotFit ? 'install' : 'blocked';
      const reasons = [`Goal: ${L.goal[v.goal]}`];
      if (!robotFit) reasons.push(`!listed for ${data.classes.map((c) => L.robot[c] ?? c).join(', ')}, not ${L.robot[v.robot]}`);
      else if (v.robot !== 'any') reasons.push(`Robot: ${data.classes.includes(v.robot) ? L.robot[v.robot] : 'not robot-specific'}`);
      const best = here ?? install;
      if (best) reasons.push(`It ${modeLabel[best.route.mode]}`, ...best.notes);
      if (group === 'blocked') for (const x of verdicts) for (const u of x.unmet) reasons.push(`!${modeLabel[x.route.mode]}: ${u}`);
      if (group === 'now' && v.pref === 'install' && install) reasons.push('also installs on your computer');
      if (group === 'install' && v.pref === 'browser') reasons.push('!no browser route listed');
      const copy = li.cloneNode(true);
      copy.removeAttribute('data-chooser-item');
      const box = copy.querySelector('[data-chooser-reasons]');
      box.replaceChildren(...reasons.map((r, i) => { const s = text('span', `${i ? ' · ' : ''}${r.replace(/^!/, '')}`); if (r.startsWith('!')) s.className = 'eco-unmet'; return s; }));
      groups[group].append(copy);
      counts[group] += 1;
    }
    const total = counts.now + counts.install + counts.blocked;
    section.querySelector('[data-chooser-count="blocked"]').textContent = `(${counts.blocked})`;
    section.querySelector('[data-chooser-empty]').hidden = counts.now + counts.install > 0;
    summary.textContent = `${L.goal[v.goal]} · ${L.robot[v.robot]} · ${L.device[v.device]} · ${L.os[v.os]}: ${counts.now} open now, ${counts.install} with installation, ${counts.blocked} not with this setup, out of ${total} listed for this goal.`;
    const url = new URL(location.href);
    for (const [k, value] of Object.entries(v)) url.searchParams.set(`setup_${k}`, value);
    history.replaceState(null, '', url);
  }

  const params = new URLSearchParams(location.search);
  for (const el of chooser.elements) {
    const wanted = params.get(`setup_${el.name}`);
    if (wanted && [...el.options].some((o) => o.value === wanted)) el.value = wanted;
  }
  if (!params.has('setup_device') && /Mobi|Android/i.test(navigator.userAgent)) chooser.elements.device.value = 'phone';
  if (!params.has('setup_os')) chooser.elements.os.value = /Mac/i.test(navigator.platform) ? 'macos' : /Win/i.test(navigator.platform) ? 'windows' : 'linux';
  chooser.addEventListener('change', update);
  section.querySelector('[data-chooser-any]').addEventListener('click', () => { chooser.elements.robot.value = 'any'; update(); chooser.elements.robot.focus(); });
  chooser.hidden = false; summary.hidden = false; results.hidden = false; all.hidden = true;
  update();
}

const layers = document.querySelector('[data-layers]');
if (layers) {
  const items = JSON.parse(layers.dataset.items), relations = JSON.parse(layers.dataset.relations);
  const roles = JSON.parse(layers.dataset.roles), kinds = JSON.parse(layers.dataset.kinds), goals = JSON.parse(layers.dataset.goals);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const out = document.querySelector('[data-layers-verdict]');
  function linked(a, b, seen = new Set()) {
    // A documented path from a to b through built-on, backend, model or implementation relations (layer chain).
    if (a === b) return [];
    seen.add(a);
    for (const r of relations.filter((x) => x.from === a && !['contrasted-in', 'tested-configuration'].includes(x.kind))) {
      if (seen.has(r.to)) continue;
      const rest = linked(r.to, b, seen);
      if (rest) return [r, ...rest];
    }
    return null;
  }
  function update() {
    const a = byId[layers.elements.a.value], b = byId[layers.elements.b.value];
    const lines = [];
    if (a.id === b.id) lines.push(['Choose two different tools.']);
    else {
      const chain = linked(a.id, b.id) ?? linked(b.id, a.id);
      const direct = relations.filter((r) => (r.from === a.id && r.to === b.id) || (r.from === b.id && r.to === a.id));
      const sharedRoles = a.roles.filter((r) => b.roles.includes(r));
      const sharedGoals = a.goals.filter((g) => b.goals.includes(g));
      if (chain) {
        lines.push([`Complementary layers. ${chain.map((r) => `${byId[r.from]?.name ?? r.from} ${kinds[r.kind].toLowerCase()} ${byId[r.to]?.name ?? r.to}`).join('; ')}.`]);
        lines.push(['Use them together; comparing them as rivals would mix layers.']);
      } else if (sharedRoles.length && sharedGoals.length) {
        lines.push([`Candidate alternatives: both are ${sharedRoles.map((r) => roles[r]).join(' and ')} for ${sharedGoals.map((g) => goals[g]).join(', ')}.`]);
        lines.push(['Choose on requirements, licence and access; numbers need the same protocol, model, controller, versions and hardware.']);
      } else if (sharedGoals.length) {
        lines.push([`Different roles for a shared goal (${sharedGoals.map((g) => goals[g]).join(', ')}): ${a.name} is ${a.roles.map((r) => roles[r]).join(', ')}; ${b.name} is ${b.roles.map((r) => roles[r]).join(', ')}.`, 'No documented link between them; they are not interchangeable.']);
      } else lines.push([`Different jobs: ${a.name} is ${a.roles.map((r) => roles[r]).join(', ')}; ${b.name} is ${b.roles.map((r) => roles[r]).join(', ')}. No shared goal is recorded.`]);
      for (const r of direct.filter((x) => ['contrasted-in', 'tested-configuration'].includes(x.kind))) lines.push([`${kinds[r.kind]}: ${r.scope}.`]);
    }
    out.replaceChildren(...lines.flat().map((l) => text('p', l)));
    out.hidden = false;
  }
  layers.addEventListener('change', update);
  const params = new URLSearchParams(location.search);
  for (const k of ['a', 'b']) if (byId[params.get(k)]) layers.elements[k].value = params.get(k);
  layers.hidden = false;
  update();
}

// A step advances one environment. The rate field is the sum over the batch.
const speed = document.querySelector('[data-sim-speed]');
if (speed) {
  const result = document.querySelector('[data-sim-speed-result]');
  const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const factor = (n) => n < 0.01 || n >= 1e12 ? n.toExponential(2) : format.format(n);
  function calculate() {
    const [rate, dt, count] = ['rate', 'dt', 'count'].map(k => speed.elements[k].valueAsNumber);
    const total = rate * (dt / 1000);
    const mean = total / count;
    result.textContent = rate > 0 && dt > 0 && Number.isSafeInteger(count) && count > 0 && Number.isFinite(total) && mean > 0
      ? 'Total ' + factor(total) + '× real time · Average per environment ' + factor(mean) + '× real time'
      : 'Enter a positive rate and time step, and a whole number of environments greater than zero.';
  }
  speed.addEventListener('input', calculate);
  speed.addEventListener('submit', event => { event.preventDefault(); calculate(); });
  speed.addEventListener('reset', () => setTimeout(calculate, 0));
  speed.hidden = false;
  calculate();
}
