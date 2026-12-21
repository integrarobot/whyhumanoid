/* Industrial Diversification Planner: the workspace inside the subscriber app (#industrial). Loaded on demand by
   premium.js after the shared core (text, model, calc, report, examples). Private plans live on the server: this file
   keeps nothing in the browser except the chosen language. The two synthetic plants work without an account, in memory.
   Every stored or imported value is escaped before drawing. */
(function () {
  'use strict';
  const Ms = window.IDPModel, Cs = window.IDPCalc, Rs = window.IDPReport, Xs = window.IDPExamples, Ls = window.IDPText;
  const API = '/v1/industrial-planner';
  const LANG_KEY = 'wh_idp_lang';
  let lang = 'en';
  try { if (localStorage.getItem(LANG_KEY) === 'es') lang = 'es'; } catch { /* default language */ }
  let M, C, R, L;
  const use = (l) => { lang = l; M = Ms[l]; C = Cs[l]; R = Rs[l]; L = Ls[l]; };
  use(lang);
  const tx = (en, es) => (lang === 'es' ? es : en);
  const esc = (v) => Rs.en.esc(v);
  const fmt = (v, d) => C.fmt(v, d);
  const today = () => M.localToday();

  // deps: { api, signedIn, price, notice }. open: every plan with changes still on this page, by id.
  let deps = null, root = null, S = null, token = 0, openSec = { part: 1, econ: 1 }, assistant = null;
  const open = new Map(), examples = new Map(), talks = new Map(), openTalk = () => talks.get(S.id) ?? {};
  const TABS = () => [['priorities', tx('Priorities', 'Prioridades')], ['plant', tx('Plant', 'Planta')], ['cards', tx('Cards', 'Fichas')], ['plan', tx('90-day plan', 'Plan de 90 días')], ['versions', tx('Versions', 'Versiones')], ['report', tx('Report', 'Informe')], ['tracking', tx('Tracking', 'Seguimiento')], ['assistant', tx('Assistant', 'Asistente')]];
  // Icons: the Deployment Planner's outline set (plIco in premium.js), extended with the plant's own subjects. Always
  // decorative: the text beside each one carries the meaning.
  const ICONS = {
    priorities: '<path d="M3 20h18"/><path d="M4.5 20v-6h5v6M9.5 20V5h5v15M14.5 20v-9h5v9"/>',
    plant: '<path d="M3 21V10l6 4v-4l6 4V4h5v17z"/><path d="M7.5 17.5h.01M11.5 17.5h.01M15.5 17.5h.01"/>',
    cards: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="3.5"/>',
    plan: '<rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>',
    versions: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/>',
    report: '<path d="M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6"/>',
    tracking: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M10 2.5h4"/>',
    assistant: '<path d="M4 5h16v11h-9l-4 4v-4H4z"/><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01"/>',
    machining: '<path d="M2 12h3M19 12h3"/><path d="M5 8.5h6v7H5zM11 6h5v12h-5zM16 9h3v6h-3M5 10.8h6M5 13.2h6"/>',
    plastics: '<path d="M3 6h6v3H7v6h2v5H3zM21 6h-6v3h2v6h-2v5h6z"/><path d="M12 2v5M10.5 11h3v3h-3zM12 7v4"/>',
    calculator: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
    caliper: '<path d="M3 4h18v4H3zM6 8v9l3-3V8M14 8v6l3 3V8M7.5 4v1.5M12 4v1.5M16.5 4v1.5"/>',
    demand: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M16 5.2a3 3 0 0 1 0 5.6M18 13.8a5 5 0 0 1 3 4.2v2"/>',
    scales: '<path d="M12 4v16M8 20h8"/><path d="M5 8h14"/><path d="M5 8l-3 6h6zM19 8l-3 6h6z"/>',
    test: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9"/>',
    unknown: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .8-1 1.7M12 17h.01"/>',
    decision: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    price: '<path d="M3 11V4h7l11 11-7 7z"/><path d="M7.5 8.5h.01"/>',
    invest: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0"/>',
    rating: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11M12 15v2.5"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
    open: '<path d="M12 15V3"/><path d="M7 8l5-5 5 5"/><path d="M4 17v3h16v-3"/>',
    print: '<path d="M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z"/>',
    go: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  };
  const ico = (k) => `<svg class="pl-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k]}</svg>`;
  const tile = (k) => `<span class="idp-tile" aria-hidden="true">${ico(k)}</span>`;
  const h4 = (k, t) => `<h4 class="idp-h">${ico(k)}<span>${t}</span></h4>`;
  const BTN_ICO = { 'add-card': 'add', 'add-row': 'add', 'add-action': 'add', 'add-track': 'add', export: 'download', 'csv-rank': 'download', 'csv-plan': 'download', html: 'download', import: 'open', print: 'print', issue: 'versions', ask: 'assistant' };
  const PAID = new Set(['priorities', 'plan', 'versions', 'report', 'tracking']);
  const url = (tab, sub) => `#industrial/${S.id}${tab ? '/' + tab : ''}${sub ? '/' + encodeURIComponent(sub) : ''}`;
  const evaluate = (p = S.project) => C.evaluate(p, today());

  // ---------- saving ----------
  function say(text, bad) { if (S) S.status = [text, bad]; const el = root?.querySelector('#idp-save'); if (el) { el.textContent = text; el.classList.toggle('bad', Boolean(bad)); } }
  const dirty = (s) => !s.example && s.edits !== s.savedEdits;
  function touch() {
    S.edits += 1;
    if (S.example) return say(tx('Example: changes stay on this page and are not saved.', 'Ejemplo: los cambios se quedan en esta página y no se guardan.'));
    open.set(S.id, S);
    if (S.blocked) return;
    say(tx('Saving…', 'Guardando…')); clearTimeout(S.timer); const s = S; S.timer = setTimeout(() => save(s), 900);
  }
  const bodyOf = (p) => ({ ...p, snapshots: [] });
  function save(s) {
    clearTimeout(s.timer);
    s.queue = (s.queue ?? Promise.resolve()).then(() => send(s)).catch(() => {});
    return s.queue;
  }
  const mine = (s) => S === s;
  async function send(s) {
    if (!dirty(s) || s.blocked) return;
    const edits = s.edits, tell = (t, bad) => { s.status = [t, bad]; if (mine(s)) say(t, bad); };
    const { status, data } = await deps.api(`${API}/plans/${s.id}`, { method: 'POST', body: { revision: s.plan.revision, language: lang, project: bodyOf(s.project) } });
    if (status === 200) {
      s.plan.revision = data.revision; s.savedEdits = edits;
      if (!dirty(s)) { open.delete(s.id); tell(tx('Saved in your account', 'Guardado en tu cuenta')); } else return send(s);
      return;
    }
    if (status === 409 && data.error === 'revision_conflict') { s.blocked = true; tell(tx('This plan changed in another window.', 'El plan ha cambiado en otra ventana.'), true); if (mine(s)) conflict(s); return; }
    if (status === 409) return tell(tx('This plan is archived. Restore it to save changes.', 'El plan está archivado. Restáuralo para guardar cambios.'), true);
    if (status === 422) return tell(tx('Not saved: ', 'Sin guardar: ') + (data.problems?.[0] ?? ''), true);
    if (status === 413) return tell(tx('Not saved: the plan is too large. Shorten some texts or remove records.', 'Sin guardar: el plan es demasiado grande. Acorta textos o quita registros.'), true);
    if (status === 401) return tell(tx('Your session has ended. Sign in again; your changes are still on this page.', 'Tu sesión ha terminado. Vuelve a entrar; los cambios siguen en esta página.'), true);
    tell(tx('Could not save. Your changes are still on this page; trying again shortly.', 'No se ha podido guardar. Los cambios siguen en esta página y se volverá a intentar en breve.'), true);
    clearTimeout(s.timer); s.timer = setTimeout(() => save(s), 6000);
  }
  const flush = () => Promise.all([...open.values()].map((s) => save(s)));
  const busy = () => [...open.values()].some(dirty);
  async function conflict(s) {
    const v = await ask(tx('This plan changed in another window', 'El plan ha cambiado en otra ventana'), `<p>${tx('Choose what to do with the changes on this page.', 'Elige qué hacer con los cambios de esta página.')}</p>`, [['copy', tx('Save them as a copy', 'Guardarlos como copia')], ['reload', tx('Discard them and load the saved plan', 'Descartarlos y cargar el plan guardado')], ['', tx('Decide later', 'Decidir después')]]);
    if (v === 'copy') {
      const { status, data } = await deps.api(`${API}/plans`, { method: 'POST', body: { copy_of: s.id, project: bodyOf(s.project), language: lang } });
      if (status !== 201) return toast(errorText(status, data), true);
      open.delete(s.id); if (mine(s)) S = null; location.hash = `#industrial/${data.plan.id}/cards`;
    } else if (v === 'reload') { open.delete(s.id); if (mine(s)) { S = null; await mount(root.parentNode, deps, last); } }
  }
  // Before an action the server runs on the saved plan, every change on this page must be there.
  async function saved() { if (S.example) return true; const s = S; await save(s); if (dirty(s)) { toast(tx('Save the pending changes first.', 'Guarda antes los cambios pendientes.'), true); return false; } return true; }
  const ERR = {
    planner_entitlement_required: () => tx('This part opens with an active Planner.', 'Esta parte se abre con un Planner activo.'),
    plan_limit_reached: () => tx('You have the maximum number of open plans. Archive one to add another.', 'Has llegado al máximo de planes abiertos. Archiva uno para añadir otro.'),
    version_limit_reached: () => tx('This plan has reached the maximum number of versions.', 'El plan ha llegado al máximo de versiones.'),
    versions_too_large: () => tx('The versions of this plan have reached the maximum size.', 'Las versiones del plan han llegado al tamaño máximo.'),
    plan_too_large: () => tx('The plan is too large.', 'El plan es demasiado grande.'),
    payload_too_large: () => tx('The file is too large.', 'El archivo es demasiado grande.'),
    revision_conflict: () => tx('This plan changed in another window. Reload it.', 'El plan ha cambiado en otra ventana. Vuelve a cargarlo.'),
    case_archived: () => tx('This plan is archived. Restore it first.', 'El plan está archivado. Restáuralo antes.'),
    session_required: () => tx('Sign in to continue.', 'Entra en tu cuenta para continuar.'),
  };
  const errorText = (status, data) => (data?.problems?.length ? data.problems.join(' ') : ERR[data?.error] ? ERR[data.error]() : status === 401 ? tx('Your session has ended. Sign in again.', 'Tu sesión ha terminado. Vuelve a entrar.') : status ? tx('This could not be completed. Try again.', 'No se ha podido completar. Inténtalo de nuevo.') : tx('No connection. Try again.', 'Sin conexión. Inténtalo de nuevo.'));

  // ---------- small helpers ----------
  function toast(text) { const el = root?.querySelector('#idp-toast'); if (!el) return; el.textContent = text; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 7000); }
  let dlg = null;
  function ask(title, html, buttons) {
    return new Promise((done) => {
      dlg?.remove(); const d = dlg = document.createElement('dialog');
      d.className = 'idp-dlg'; d.setAttribute('aria-labelledby', 'idp-dlg-t'); d.lang = lang;
      d.innerHTML = `<h3 id="idp-dlg-t">${esc(title)}</h3>${html}<div class="idp-bar">${buttons.map(([v, l], i) => `<button type="button" class="btn${i ? ' ghost' : ''}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
      let value = ''; const values = {};
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; value = b.dataset.v; d.querySelectorAll('[name]').forEach((i) => { values[i.name] = i.value; }); d.close(); });
      d.addEventListener('close', () => { d.remove(); if (dlg === d) dlg = null; ask.values = values; done(value); });
      document.body.append(d); d.showModal();
    });
  }
  const confirmThen = async (title, text, label, fn) => { if ((await ask(title, `<p>${esc(text)}</p>`, [['yes', label], ['', tx('Cancel', 'Cancelar')]])) === 'yes') fn(); };
  function download(text, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'plan';
  const show = (v) => (v === null || v === undefined ? '' : v.toLocaleString(M.LOCALE, { maximumFractionDigits: 6, useGrouping: 'always' }));
  const btn = (act, label, attrs = '', cls = 'ghost') => `<button type="button" class="btn ${cls}" data-act="${act}" ${attrs}>${BTN_ICO[act] ? ico(BTN_ICO[act]) : ''}${label}</button>`;
  const months = (v) => `${fmt(v, 1)} ${L('meses')}`;
  const money = (v) => R.money(v, S.project.currency);
  const when = (iso) => new Date(iso).toLocaleString(M.LOCALE, { dateStyle: 'medium', timeStyle: 'short' });
  function control(f, path, v, extra = '') {
    const a = `data-path="${esc(path)}" data-t="${f.kind}" aria-label="${esc(f.label)}" ${extra}`;
    if (f.kind === 'select') return `<select ${a}>${f.def === '' ? `<option value="">${tx('Choose', 'Elige')}</option>` : ''}${f.options.map((o) => `<option value="${esc(o[0])}"${o[0] === v ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    if (f.kind === 'paragraph') return `<textarea rows="2" maxlength="${M.LIMITS.paragraph}" ${a}>${esc(v)}</textarea>`;
    if (f.kind === 'number') return `<input type="text" inputmode="decimal" autocomplete="off" value="${esc(show(v))}" ${a}>`;
    return `<input type="${f.kind === 'date' ? 'date' : f.kind === 'url' ? 'url' : 'text'}" maxlength="${f.kind === 'url' ? M.LIMITS.url : M.LIMITS.text}"${f.kind === 'url' ? ' placeholder="https://"' : ''} value="${esc(v)}" ${a}>`;
  }
  const field = (f, path, v, extra) => `<label class="idp-f"><span>${esc(f.label)}</span>${control(f, path, v, extra)}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>`;
  const fields = (spec, base, o) => spec.map((f) => field(f, `${base}.${f.id}`, o[f.id])).join('');
  const bar = (s) => (s ? `<div class="idp-score" aria-hidden="true"><i style="width:${s.low.toFixed(1)}%"></i><u style="left:${s.low.toFixed(1)}%;width:${(s.high - s.low).toFixed(1)}%"></u></div>` : '');
  const table = (heads, rows) => `<div class="idp-tbl"><table><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

  // ---------- list ----------
  const switcher = `<nav class="pl-tabs" aria-label="Planners"><a href="#planner">Deployment Planner</a><a href="#industrial" aria-current="page">Industrial Diversification Planner</a></nav>`;
  const langs = () => `<div class="idp-lang" role="group" aria-label="${tx('Language', 'Idioma')}">${[['en', 'English'], ['es', 'Español']].map(([l, n]) => `<button type="button" class="pl-vw" data-act="lang" data-lang="${l}" lang="${l}" aria-pressed="${l === lang}">${n}</button>`).join('')}</div>`;
  const exampleCards = () => [['machining', tx('Machining plant', 'Planta de mecanizado'), tx('A splined shaft and a bearing housing: a measured sample, a price that does not pay back and a capacity limit.', 'Un eje estriado y un alojamiento de rodamientos: una muestra medida, un precio que no recupera la inversión y un límite de capacidad.')], ['plastics', tx('Plastics plant', 'Planta de plásticos'), tx('A cable guide and a fingertip cover: a mould to justify and a card where key data are still missing.', 'Una guía de cables y una funda de yema de dedo: un molde que justificar y una ficha a la que le faltan datos.')]]
    .map(([k, t, d]) => `<li class="panel idp-link">${tile(k)}<div><span class="idp-syn">${tx('Synthetic example', 'Ejemplo sintético')}</span><h3><a href="#industrial/example-${k}">${t}</a></h3><p>${d}</p></div>${ico('go')}</li>`).join('');
  const report = () => `<section class="panel idp-offer">${tile('report')}<div><h3>${tx('Prefer us to do the research?', '¿Prefieres que hagamos nosotros la investigación?')}</h3><p>${tx('The Industrial diversification report studies one company: EUR 1,000, excluding applicable taxes. You complete a questionnaire by email; once it is accepted we invoice you, you pay by bank transfer, and we deliver within 7 days of the completed questionnaire. It is separate from the Planner subscription.', 'El informe de diversificación industrial estudia una empresa: 1.000 EUR, sin incluir los impuestos aplicables. Rellenas un cuestionario por correo; una vez aceptado te enviamos la factura, pagas por transferencia y lo entregamos en los 7 días siguientes al cuestionario completo. Es independiente de la suscripción del Planner.')}</p><p><a href="https://whyhumanoid.com/industrial-diversification/">${tx('About the report', 'Sobre el informe')}</a></p></div></section>`;
  // What one plan holds, in the order a plant fills it: the names of the plan's own sections.
  const steps = () => { const names = new Map(TABS()); return `<ol class="pl-agente-steps idp-steps">${['plant', 'cards', 'priorities', 'plan', 'versions', 'report'].map((k) => `<li><span class="pl-agente-label"><span class="pl-agente-icon" aria-hidden="true">${ico(k)}</span><span>${names.get(k)}</span></span></li>`).join('')}</ol>`; };
  function homeHtml(data) {
    const signed = deps.signedIn(), plans = data?.plans ?? [];
    return `<div class="db-panel-head"><div><h2 id="db-title">${tx('Industrial Diversification Planner', 'Planner de diversificación industrial')}</h2><p>${tx('For a plant that wants to know which robot parts it could make. One plan per plant and one card per candidate part: evidence, buyers, costs, the next test and a 90-day plan.', 'Para una planta que quiere saber qué piezas de robot podría fabricar. Un plan por planta y una ficha por pieza candidata: evidencia, compradores, costes, la siguiente prueba y un plan de 90 días.')}</p></div>${langs()}</div>${steps()}` +
      (signed ? `<form class="pl-add" id="idp-new"><label><span class="lbl">${tx('Plant name', 'Nombre de la planta')}</span><input name="name" type="text" maxlength="300" required></label><button class="btn" type="submit">${tx('New plan', 'Plan nuevo')}</button>${data?.active ? btn('import', tx('Open a plan file', 'Abrir un archivo de plan')) : ''}</form>` +
        (data === null ? `<p class="db-empty">${tx('Your plans could not be loaded. Reload the page to try again.', 'No se han podido cargar tus planes. Recarga la página para volver a intentarlo.')}</p>` : plans.length ? `<h3>${tx('Your plans', 'Tus planes')}</h3><ul class="pl-cases">${plans.map((p) => `<li class="panel idp-link">${tile('plant')}<div>${p.synthetic ? `<span class="idp-syn">${tx('Synthetic example', 'Ejemplo sintético')}</span>` : ''}<h3><a href="#industrial/${p.id}">${esc(p.name)}</a></h3><p class="lbl">${p.cards} ${p.cards === 1 ? tx('card', 'ficha') : tx('cards', 'fichas')}${p.versions !== null ? ` · ${p.versions} ${p.versions === 1 ? tx('version', 'versión') : tx('versions', 'versiones')}` : ''}${p.archived ? ` · ${tx('archived', 'archivado')}` : ''} · ${esc(when(p.updated_at * 1000))}</p>${p.first_option ? `<p>${tx('First option', 'Primera opción')}: ${esc(p.first_option)}</p>` : ''}</div>${ico('go')}</li>`).join('')}</ul>` : `<p class="db-empty">${tx('No plans yet. A plant name is enough to start.', 'Todavía no hay planes. Basta el nombre de la planta para empezar.')}</p>`) +
        (data && !data.active ? `<p class="rel-note">${tx('Plant data and cards are free with your account.', 'Los datos de la planta y las fichas son gratis con tu cuenta.')} ${paidNote()}</p>` : '')
        : `<p>${tx('Sign in with your email to keep private plans for your plant. No subscription is needed to start.', 'Entra con tu correo para guardar planes privados de tu planta. No hace falta suscripción para empezar.')} ${paidNote()}</p>`) +
      `<h3>${tx('Two example plants', 'Dos plantas de ejemplo')}</h3><p>${tx('Every company, figure and source in them is fictional. Change anything: nothing is saved.', 'Todas las empresas, cifras y fuentes son ficticias. Cambia lo que quieras: no se guarda nada.')}</p><ul class="pl-cases idp-two">${exampleCards()}</ul>${report()}`;
  }
  const paidNote = () => `${tx('Costs, priorities, the 90-day plan, versions, reports and exports open with the subscription', 'Los costes, las prioridades, el plan de 90 días, las versiones, los informes y las exportaciones se abren con la suscripción')} (${esc(deps.price())}). <a href="#subscribe">${tx('See the subscription', 'Ver la suscripción')}</a>.`;
  const locked = (what) => `<div class="panel pl-locked idp-offer">${tile('lock')}<div><h3>${tx('Opens with an active Planner', 'Se abre con un Planner activo')}</h3><p>${what} ${paidNote()}</p><p>${tx('What you enter in the plant and the cards stays yours either way.', 'Lo que introduces en la planta y en las fichas sigue siendo tuyo en cualquier caso.')}</p></div></div>`;
  const WHAT = () => ({ priorities: tx('The order of your cards by evidence, payback and investment.', 'El orden de tus fichas por evidencia, recuperación e inversión.'), plan: tx('Dated actions from the gaps in your cards.', 'Acciones con fecha a partir de lo que falta en tus fichas.'), versions: tx('Fixed versions of the plan and comparison with the current data.', 'Versiones fijas del plan y comparación con los datos actuales.'), report: tx('A printable report and downloads.', 'Un informe para imprimir y descargas.'), tracking: tx('Preparation time and follow-up.', 'Tiempo de preparación y seguimiento.') });
  // The header of a section, as in the Deployment Planner: its icon, its name and what it is for.
  const LEAD = () => ({
    priorities: WHAT().priorities, report: WHAT().report,
    plan: tx('Actions come from the cards and change with them. Assign an owner, date and status, or add your own.', 'Las acciones salen de las fichas y cambian con ellas. Asigna responsable, fecha y estado, o añade otras.'),
    versions: tx('An issued version keeps its data and results while you continue editing the plan. It cannot be changed.', 'Una versión emitida conserva sus datos y resultados aunque sigas editando el plan. No se puede cambiar.'),
    tracking: tx('Record preparation time and whether the team comes back to the plan with new data after reading the report.', 'Registra el tiempo de preparación y si el equipo vuelve al plan con un dato nuevo después de leer el informe.'),
    assistant: tx('Finds missing information, words questions and tests, and looks up the catalogue. It never changes your plan.', 'Encuentra la información que falta, redacta preguntas y pruebas y consulta el catálogo. Nunca cambia tu plan.'),
  });
  const tabName = (tab) => TABS().find(([k]) => k === tab)[1];
  function header(tab, card) {
    const name = card ? card.title || tabName(tab) : tab === 'assistant' ? tx('Planning assistant', 'Asistente de planificación') : tabName(tab), lead = PAID.has(tab) && !S.active ? '' : LEAD()[tab];
    return `<div class="pl-sec noprint">${ico(tab)}<div><h3 class="pl-sec-h"${card ? ' id="idp-card-h"' : ''}>${esc(name)}</h3>${lead ? `<p class="pl-sec-p">${lead}</p>` : ''}</div></div>`;
  }

  // ---------- plan views ----------
  function shell(tab, inner, card) {
    const p = S.project, arch = S.plan?.archived;
    return `<p class="lbl noprint"><a href="#industrial">${S.example ? tx('Industrial Diversification Planner', 'Planner de diversificación industrial') : tx('Your plans', 'Tus planes')}</a> / ${esc(p.plant.name)}</p><div class="db-panel-head noprint"><div><h2 id="db-title">${esc(p.plant.name || tx('Unnamed plant', 'Planta sin nombre'))}</h2>${p.synthetic ? `<span class="idp-syn">${tx('Synthetic example, fictional data', 'Ejemplo sintético, datos ficticios')}</span>` : ''}</div>${langs()}</div>` +
      (S.example ? `<div class="notice noprint"><p>${tx('Changes here are not saved.', 'Los cambios de aquí no se guardan.')} ${deps.signedIn() ? btn('keep', tx('Copy to my plans', 'Copiar a mis planes'), '', 'ghost') : tx('Sign in to copy this example to your own plans.', 'Entra en tu cuenta para copiar este ejemplo a tus planes.')}</p></div>` : '') +
      (arch ? `<div class="notice noprint"><p>${tx('This plan is archived and read-only.', 'Este plan está archivado y es de solo lectura.')} ${btn('restore', tx('Restore', 'Restaurar'))}</p></div>` : '') +
      `<nav class="pl-tabs noprint" aria-label="${tx('Plan sections', 'Secciones del plan')}">${TABS().map(([k, l]) => `<a href="${url(k)}"${k === tab ? ' aria-current="page"' : ''}>${ico(k)}<span>${l}</span></a>`).join('')}</nav>${header(tab, card)}<p id="idp-save" class="lbl pl-save noprint${S.status?.[1] ? ' bad' : ''}" role="status" aria-live="polite">${esc(S.status?.[0] ?? '')}</p>` +
      `<fieldset class="idp-fs"${arch && !['report', 'assistant'].includes(tab) ? ' disabled' : ''}>${inner}</fieldset>`;
  }
  function ranking() {
    const ev = evaluate(), rows = ev.opportunities;
    if (!rows.length) return `<p>${tx('Add a part to start comparing.', 'Añade una pieza para empezar a comparar.')}</p>`;
    return table(['Orden', 'Pieza', 'Puntuación', 'Recomendación', 'Inversión', 'Recuperación'].map((x) => L(x)), rows.map((r) => [r.rank || '', `<a href="${url('cards', r.id)}">${esc(r.title)}</a>${r.status !== 'active' ? `<small>${esc(M.optionLabel(M.DECISION, r.status))}. ${esc(r.reason || L('Falta el motivo.'))}</small>` : ''}`, R.score(r.score) + bar(r.score), esc(r.assessment.label) + r.assessment.blocks.map((b) => `<small>${esc(b)}</small>`).join(''), R.result(r.economics.initial, money), R.result(r.economics.payback, months)])) +
      `<h3 class="idp-h">${ico('scales')}<span>${tx('Comparison by criterion', 'Comparación por criterio')}</span></h3>` + table([tx('Criterion', 'Criterio'), ...rows.map((r) => esc(r.title))], M.CRITERIA.map((c) => [c[1], ...rows.map((r) => (r.scores[c[0]] === null ? `<span class="na">${L('Sin dato')}</span>` : `${r.scores[c[0]]} ${tx('of', 'de')} 4`))]));
  }
  const vPriorities = () => `<div class="idp-bar">${btn('add-card', tx('Add a part', 'Añadir pieza'), '', '')}${btn('csv-rank', tx('Export CSV', 'Exportar CSV'))}${btn('export', tx('Export plan file', 'Exportar archivo del plan'))}</div><div id="idp-rank">${ranking()}</div><h3 class="idp-h">${ico('rating')}<span>${L('Pesos')}</span></h3><p>${tx('The order uses the score the evidence supports. The striped part shows how far it could go once missing data are completed. A score orders your own cards; it does not predict orders.', 'El orden usa la puntuación acreditada. La zona rayada muestra hasta dónde podría llegar al completar los datos. La puntuación ordena tus fichas; no predice pedidos.')}</p><div class="idp-weights">${M.CRITERIA.map((c) => field({ label: c[1], kind: 'number' }, `weights.${c[0]}`, S.project.weights[c[0]], 'data-check="percent"')).join('')}</div>`;
  function vPlant() {
    const p = S.project;
    return `<div class="idp-grid">${fields(M.PLANT, 'plant', p.plant)}</div>` + (S.active ? `<h3 class="idp-h">${ico('calculator')}<span>${tx('Limits for the calculation', 'Límites para el cálculo')}</span></h3><div class="idp-grid">${field({ label: `${L('Techo de inversión')}, ${p.currency}`, kind: 'number', hint: tx('Maximum amount the plant accepts per part.', 'Cantidad máxima que acepta la planta por pieza.') }, 'investment_ceiling', p.investment_ceiling, 'data-check="nonneg"')}${field({ label: L('Moneda'), kind: 'text', hint: tx('Three-letter code. Changing it does not convert amounts.', 'Código de tres letras. Cambiarlo no convierte importes.') }, 'currency', p.currency, 'data-t2="currency"')}</div>` : '') +
      (S.example || S.plan.archived ? '' : `<div class="idp-bar">${btn('copy', tx('Duplicate plan', 'Duplicar plan'))}${btn('archive', tx('Archive plan', 'Archivar plan'))}</div>`) + historyHtml();
  }
  const historyHtml = () => (S.history?.length ? `<details class="idp-sec"><summary>${ico('versions')}<span>${tx('Change history', 'Historial de cambios')}</span></summary><div><ul>${S.history.map((e) => `<li><span class="lbl">${esc(when(e.at * 1000))}</span> ${esc(e.summary)}</li>`).join('')}</ul></div></details>` : '');
  function vCards() {
    const p = S.project, add = `<div class="idp-bar">${btn('add-card', tx('Add a part', 'Añadir pieza'), '', '')}</div>`;
    if (!p.opportunities.length) return `<p>${tx('No cards yet.', 'Todavía no hay fichas.')}</p>${add}`;
    const list = S.active ? evaluate().opportunities : p.opportunities.map((o) => ({ id: o.id, title: o.title, status: o.decision.status }));
    return `${add}<ul class="pl-cases">${list.map((r) => `<li class="panel idp-link">${tile('cards')}<div><h3><a href="${url('cards', r.id)}">${esc(r.title)}</a></h3><p>${S.active ? `${r.rank ? `${tx('Position', 'Puesto')} ${r.rank}. ` : ''}${esc(r.assessment.label)}` : esc(M.optionLabel(M.DECISION, r.status))}</p>${S.active ? bar(r.score) : ''}</div>${ico('go')}</li>`).join('')}</ul>`;
  }
  function live(id) {
    const r = evaluate().opportunities.find((x) => x.id === id), names = { technical: L('Fabricación'), demand: L('Demanda') };
    const ev = `<dl>${['technical', 'demand'].map((t) => { const s = r.scores[t]; return `<dt>${ico(t === 'demand' ? 'demand' : 'caliper')}${names[t]}</dt><dd>${s === null ? `<span class="na">${tx('No traceable evidence', 'Sin evidencia trazable')}</span>` : `${s} ${tx('of', 'de')} 4<small>${esc(M.LADDER[t][s][1])}</small>`}</dd>`; }).join('')}`;
    if (!S.active) return `<h3>${L('Evidencia')}</h3>${ev}</dl><p><small>${paidNote()}</small></p>`;
    return `<p class="lbl">${r.rank ? `${tx('Position', 'Puesto')} ${r.rank}` : esc(M.optionLabel(M.DECISION, r.status))}</p><h3>${esc(r.assessment.label)}</h3><p>${L('Puntuación')} ${R.score(r.score)}</p>${bar(r.score)}${r.assessment.blocks.map((b) => `<p class="notice">${esc(b)}</p>`).join('')}${ev}${R.results(r.economics, S.project.currency).map((x) => `<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('')}</dl>${r.economics.notes.map((n) => `<p><small>${esc(n)}</small></p>`).join('')}`;
  }
  const costs = (id) => R.costTable(evaluate().opportunities.find((x) => x.id === id).economics, S.project.currency);
  function rows(o, base, list, type) {
    const h = o[list].map((r, i) => (type && r.type !== type ? '' : `<div class="idp-row" data-row="${esc(r.id)}"><div class="idp-grid">${fields(M.LISTS[list].fields.filter((f) => f.id !== 'type').map((f) => (f.id === 'level' ? { id: 'level', label: f.label, kind: 'select', options: M.LADDER[type], def: '' } : f)), `${base}.${list}.${i}`, r)}</div>${btn('del-row', tx('Remove', 'Quitar'), `data-list="${list}" data-row-id="${esc(r.id)}"`)}</div>`)).join('');
    return h || `<p class="na">${tx('No records.', 'Sin registros.')}</p>`;
  }
  const add = (list, label, type) => btn('add-row', label, `data-list="${list}"${type ? ` data-type="${type}"` : ''}`);
  const SEC_ICO = { part: 'cards', econ: 'calculator', evidence: 'caliper', market: 'people', test: 'test', decision: 'decision', report: 'report' };
  const section = (id, title, inner) => `<details class="idp-sec" data-sec="${id}"${openSec[id] ? ' open' : ''}><summary>${ico(SEC_ICO[id])}<span>${title}</span></summary><div>${inner}</div></details>`;
  function vCard(o) {
    const p = S.project, b = `opportunities.${p.opportunities.indexOf(o)}`, of = (a, x) => `${a} ${tx('of', 'de')} ${x}`;
    const econ = () => M.ECON_GROUPS.map((g) => `${h4({ buy: 'price', make: 'machining', invest: 'invest' }[g[0]], g[1])}<div class="idp-econ head"><span>${L('Dato')}</span><span>${L('Valor')}</span><span>${L('Base')}</span><span>${L('Fuente')}</span><span>${L('Fecha')}</span></div>${M.ECON.filter((f) => f.group === g[0]).map((f) => {
      const x = o.econ[f.id], q = `${b}.econ.${f.id}`;
      return `<div class="idp-econ"><span>${f.label}${f.optional ? ` (${tx('optional', 'opcional')})` : ''}${f.hint ? `<small>${f.hint}</small>` : ''}</span><span><span class="idp-num">${control({ label: f.label, kind: 'number' }, `${q}.value`, x.value, `data-check="${f.check}"`)}<i>${esc(R.unit(f, p.currency))}</i></span></span>${control({ label: of(L('Base'), f.label), kind: 'select', options: M.BASIS, def: 'unknown' }, `${q}.basis`, x.basis)}${control({ label: of(L('Fuente'), f.label), kind: 'text' }, `${q}.source`, x.source)}${control({ label: of(L('Fecha'), f.label), kind: 'date' }, `${q}.date`, x.date)}</div>`;
    }).join('')}`).join('') + `${h4('priorities', L('Coste por volumen'))}${field({ label: tx('Volumes to compare, separated by semicolons', 'Volúmenes que comparar, separados por punto y coma'), kind: 'text' }, `${b}.volumes`, o.volumes.map(show).join('; '), 'data-t2="volumes"')}<div id="idp-costs" class="idp-tbl">${costs(o.id)}</div>`;
    const scale = [['0', tx('0, no advantage', '0, sin ventaja')], ['1', tx('1, low', '1, baja')], ['2', tx('2, medium', '2, media')], ['3', tx('3, high', '3, alta')], ['4', tx('4, very high', '4, muy alta')]];
    const rating = M.RATINGS.map((r) => { const x = o.ratings[r[0]], q = `${b}.ratings.${r[0]}`; return `<div>${field({ label: r[1], kind: 'select', def: '', options: scale }, `${q}.score`, x.score === null ? '' : String(x.score), 'data-rating="1"')}${field({ label: L('Motivo'), kind: 'paragraph', hint: r[0] === 'competition' ? tx('Scores with a reason and at least one competitor with a source and date.', 'Puntúa con motivo y al menos un competidor con fuente y fecha.') : tx('Scores when there is a reason.', 'Puntúa cuando hay motivo.') }, `${q}.rationale`, x.rationale)}</div>`; }).join('');
    return `<div class="idp-bar"><a href="${url('cards')}">${tx('All cards', 'Todas las fichas')}</a><a href="${url('assistant', o.id)}">${tx('Ask the assistant about this card', 'Preguntar al asistente por esta ficha')}</a><span class="grow"></span>${btn('del-card', tx('Delete card', 'Eliminar ficha'), `data-id="${esc(o.id)}"`)}</div><div class="idp-card"><div>` +
      section('part', L('La pieza'), `<div class="idp-grid">${fields(M.OPP, b, o)}</div>`) +
      section('econ', tx('Terms, costs and investment', 'Condiciones, costes e inversión'), S.active ? econ() : locked(tx('Prices, costs, investment and payback.', 'Precios, costes, inversión y recuperación.'))) +
      section('evidence', L('Evidencia'), `<p>${tx('Evidence scores with a fact, level, source and date. An inference scores 1 at most.', 'Puntúa con hecho, nivel, fuente y fecha. Una inferencia puntúa 1 como máximo.')}</p>${h4('caliper', L('Pruebas de fabricación'))}${rows(o, b, 'evidence', 'technical')}${add('evidence', tx('Add manufacturing evidence', 'Añadir prueba'), 'technical')}${h4('demand', L('Demanda'))}${rows(o, b, 'evidence', 'demand')}${add('evidence', tx('Add demand evidence', 'Añadir señal'), 'demand')}`) +
      section('market', tx('Competitors and buyers', 'Competidores y compradores'), `${h4('scales', L('Competidores'))}${rows(o, b, 'competitors')}${add('competitors', tx('Add competitor', 'Añadir competidor'))}${h4('people', L('Compradores posibles'))}${rows(o, b, 'buyers')}${add('buyers', tx('Add buyer', 'Añadir comprador'))}${h4('rating', tx('Your rating', 'Tu valoración'))}<div class="idp-grid">${rating}</div>`) +
      section('test', tx('Unknowns and next test', 'Incógnitas y siguiente prueba'), `${h4('unknown', M.LISTS.unknowns.label)}${rows(o, b, 'unknowns')}${add('unknowns', tx('Add unknown', 'Añadir incógnita'))}${h4('test', L('Siguiente prueba'))}<div class="idp-grid">${fields(M.TEST, `${b}.test`, o.test)}</div>`) +
      section('decision', L('Decisión del equipo'), `<div class="idp-grid">${field({ label: L('Estado'), kind: 'select', options: M.DECISION, def: 'active' }, `${b}.decision.status`, o.decision.status)}${field({ label: L('Fecha'), kind: 'date' }, `${b}.decision.date`, o.decision.date)}</div>${field({ label: L('Motivo'), kind: 'paragraph', hint: tx('Needed to issue a version with discarded parts.', 'Necesario para emitir una versión con piezas descartadas.') }, `${b}.decision.reason`, o.decision.reason)}`) +
      `</div><aside id="idp-live" class="panel" aria-label="${tx('Result', 'Resultado')}">${live(o.id)}</aside></div>`;
  }
  function vPlan() {
    const p = S.project, ev = evaluate();
    let out = `<div class="idp-bar">${field({ label: tx('Plan start', 'Inicio del plan'), kind: 'date' }, 'plan_start', p.plan_start, 'data-redraw="1"')}${btn('add-action', tx('Add action', 'Añadir acción'), '', '')}${btn('csv-plan', tx('Export CSV', 'Exportar CSV'))}</div>`;
    for (const ph of R.PHASES) {
      const l = ev.actions.filter((a) => a.phase === ph[0]); if (!l.length && !/^\d/.test(ph[0])) continue;
      out += `<section class="idp-phase"><h3 class="idp-h">${ico('plan')}<span>${ph[1]}</span></h3>${l.length ? l.map((a) => {
        const i = p.actions.findIndex((z) => z.id === a.key), base = a.manual ? `actions.${i}` : `action_overrides.${a.key}`, ov = a.manual ? '' : `data-ov="${esc(a.key)}" data-title="${esc(a.title)}" `;
        return `<div class="idp-act${a.status === 'done' ? ' done' : ''}" data-row="${esc(a.key)}"><div>${a.manual ? field({ label: L('Acción'), kind: 'text' }, `${base}.title`, p.actions[i].title) + field({ label: L('Detalle'), kind: 'paragraph' }, `${base}.details`, p.actions[i].details) + field({ label: L('Ficha'), kind: 'select', options: [['', tx('Whole plant', 'Toda la planta')], ...p.opportunities.map((o) => [o.id, o.title])] }, `${base}.opportunity`, a.opportunity) + btn('del-action', tx('Remove', 'Quitar'), `data-id="${esc(a.key)}"`) : `<b>${esc(a.title)}</b><br><small>${esc(a.reason)}</small>`}${a.overdue ? `<br><span class="bad">${L('Fuera de plazo')}</span>` : ''}</div>${field({ label: L('Responsable'), kind: 'text' }, `${base}.owner`, a.owner, ov)}${field({ label: L('Fecha límite'), kind: 'date' }, `${base}.due`, a.due, `${ov}data-redraw="1"`)}${field({ label: L('Estado'), kind: 'select', options: M.ACTION_STATUS, def: 'todo' }, `${base}.status`, a.status, `${ov}data-redraw="1"`)}</div>`;
      }).join('') : `<p class="na">${tx('No actions.', 'Sin acciones.')}</p>`}</section>`;
    }
    if (ev.retired_actions.length) out += `<h3>${tx('No longer needed', 'Ya no aplican')}</h3><p>${tx('Actions you were following that the cards no longer ask for.', 'Acciones con seguimiento que las fichas han dejado de pedir.')}</p><ul>${ev.retired_actions.map((a) => `<li>${esc(a.title)}. ${esc(M.optionLabel(M.ACTION_STATUS, a.status))}${a.owner ? `, ${esc(a.owner)}` : ''}</li>`).join('')}</ul>`;
    return out;
  }
  // A version is evaluated and read in the language it was issued in; labels follow the page.
  async function fullVersion(id) {
    if (S.full.has(id)) return S.full.get(id);
    const s = S, { status, data } = await deps.api(`${API}/plans/${S.id}/versions/${encodeURIComponent(id)}`);
    if (status !== 200 || !Ms.en.verifySnapshot(data.version)) return null;
    s.full.set(id, data.version); return data.version;
  }
  const vName = (v) => `${L('Versión {0}', v.number)}${v.label ? `, ${esc(v.label)}` : ''}`;
  async function vVersions(id) {
    const p = S.project;
    if (id) {
      const v = await fullVersion(id); if (!v) return `<p class="notice error">${tx('This version could not be opened.', 'No se ha podido abrir esta versión.')}</p>`;
      const vl = Rs.languageOf(v), now = evaluate(), c = M.compare(v.content, p, now), plan = Ms[vl].compare(v.content, p, Cs[vl].evaluate(p, today())).plan;
      const to = (x, y) => (x === y ? x : `${x} → <b>${y}</b>`), li = (t, a) => (a.length ? `<h4>${t}</h4><ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
      const pay = (r) => { const x = r.economics.payback; return x.status === 'ok' ? months(x.value) : x.status === 'no_initial_capital' ? L('Sin inversión inicial') : x.status === 'not_reached' ? L('No se alcanza') : L('No estimable'); };
      const out = tx('Not ranked', 'Fuera');
      return `<div class="idp-bar"><a href="${url('versions')}">${tx('All versions', 'Todas las versiones')}</a></div><h3>${tx('Changes since version', 'Cambios desde la versión')} ${v.number}</h3><h4>${tx('Results', 'Resultados')}</h4>` +
        table(['Pieza', 'Orden', 'Puntuación', 'Recomendación', 'Recuperación'].map((x) => L(x)), c.results.map(({ title, before: a, after: b }) => [esc(title), to(String(a.rank || out), String(b.rank || out)), to(R.score(a.score), R.score(b.score)), to(esc(C.ADVICE[a.assessment.key]), esc(C.ADVICE[b.assessment.key])), to(pay(a), pay(b))])) +
        `<h4>${tx('Data changed', 'Datos cambiados')}</h4>${c.changes.length ? table([tx('Where', 'Dónde'), L('Dato'), L('Versión {0}', v.number), tx('Now', 'Ahora')], c.changes.map((x) => [x.scope, x.field, x.before, x.after].map(esc))) : `<p>${tx('No changes in the data.', 'Sin cambios en los datos.')}</p>`}${li(tx('New actions', 'Acciones nuevas'), plan.added)}${li(tx('Changed actions', 'Acciones que cambian'), plan.changed)}${li(tx('Actions no longer needed', 'Acciones que ya no aplican'), plan.removed)}`;
    }
    return `<div class="idp-bar">${S.plan?.archived ? '' : btn('issue', tx('Issue a version', 'Emitir versión'), '', '')}</div>${S.versions.length ? `<ul class="pl-list">${S.versions.slice().reverse().map((v) => `<li>${ico('versions')}<b>${vName(v)}</b> <span class="lbl">${esc(when(v.issued_at))}${v.source === 'imported' ? ` · ${tx('from a file', 'de un archivo')}` : ''}</span><span class="grow"></span><a class="btn ghost" href="${url('report', v.id)}">${tx('Read report', 'Ver informe')}</a><a class="btn ghost" href="${url('versions', v.id)}">${tx('Compare with now', 'Comparar con ahora')}</a></li>`).join('')}</ul>` : `<p>${tx('No versions yet.', 'Todavía no hay versiones.')}</p>`}`;
  }
  async function reportInput(id) {
    const v = id ? await fullVersion(id) : null; if (id && !v) return null;
    return v ? { l: Rs.languageOf(v), input: { project: v.content.project, evaluation: v.content.evaluation, version: v, today: today() } } : { l: lang, input: { project: S.project, evaluation: evaluate(), version: null, today: today() } };
  }
  async function vReport(id) {
    const r = await reportInput(id); if (!r) return `<p class="notice error">${tx('This version could not be opened.', 'No se ha podido abrir esta versión.')}</p>`;
    // Texts the author adds to the draft. An issued version keeps the ones it was issued with.
    const own = id || S.plan?.archived ? '' : (S.project.report ??= M.emptyRecord(M.REPORT), `<div class="noprint">${section('report', tx('Your text for the report', 'Tu texto para el informe'), `<p>${tx('Optional. It opens the matching chapter. State only what your sources support.', 'Opcional. Abre el capítulo correspondiente. Afirma solo lo que acreditan tus fuentes.')}</p>${fields(M.REPORT, 'report', S.project.report)}`)}</div>`);
    return `<style>${R.CSS}</style><div class="idp-bar noprint"><label class="idp-f"><span>${tx('Content', 'Contenido')}</span><select id="idp-rep"><option value="">${tx('Current draft', 'Borrador actual')}</option>${S.versions.map((v) => `<option value="${esc(v.id)}"${v.id === id ? ' selected' : ''}>${vName(v)}</option>`).join('')}</select></label>${btn('print', tx('Print or save PDF', 'Imprimir o guardar PDF'), '', '')}${btn('html', tx('Download HTML', 'Descargar HTML'), `data-id="${esc(id || '')}"`)}</div><p class="noprint"><small>${tx('For a PDF, print from Chrome or Edge with background graphics on.', 'Para obtener un PDF, imprime desde Chrome o Edge con los gráficos de fondo activados.')}</small></p>${own}<div id="idp-doc" lang="${r.l}">${Rs[r.l].body(r.input)}</div>`;
  }
  function vTracking() {
    const p = S.project, prep = p.tracking.reduce((n, t) => n + (t.kind === 'prep' && t.minutes ? t.minutes : 0), 0), lastV = S.versions[S.versions.length - 1], issued = lastV && M.localToday(new Date(lastV.issued_at));
    const resumed = lastV && p.tracking.some((t) => t.kind === 'resume' && t.date >= issued && t.note.trim());
    return `<div class="pl-figs-grid"><div><span class="lbl">${ico('tracking')}${tx('Preparation recorded', 'Preparación registrada')}</span><b>${prep ? `${fmt(prep / 60, 1)} h` : L('Sin dato')}</b></div><div><span class="lbl">${ico('versions')}${tx('Latest version', 'Última versión')}</span><b>${lastV ? `${lastV.number}, ${R.date(issued)}` : tx('None issued', 'Sin emitir')}</b></div><div><span class="lbl">${ico('demand')}${tx('Resumed with new data', 'Retomado con un dato nuevo')}</span><b>${resumed ? L('Sí') : lastV ? tx('Not recorded', 'Sin registrar') : tx('No version yet', 'Pendiente de versión')}</b></div></div>` +
      p.tracking.map((t, i) => `<div class="idp-row" data-row="${esc(t.id)}"><div class="idp-grid">${M.TRACK.map((f) => field(f, `tracking.${i}.${f.id}`, t[f.id], f.kind === 'number' ? 'data-check="nonneg"' : '')).join('')}</div>${btn('del-track', tx('Remove', 'Quitar'), `data-id="${esc(t.id)}"`)}</div>`).join('') + btn('add-track', tx('Add entry', 'Añadir registro'), '', '');
  }

  // ---------- assistant ----------
  const CHIPS = () => ({ missing: tx('What is missing here?', '¿Qué falta aquí?'), buyer_questions: tx('Which questions should we ask a buyer?', '¿Qué preguntas conviene hacer a un comprador?'), test_criteria: tx('Help me define the next test and its criteria', 'Ayúdame a definir la siguiente prueba y sus criterios'), other_parts: tx('Which other robot parts fit these processes?', '¿Qué otras piezas de robot encajan con estos procesos?') });
  const DISCLOSURE_ES = 'Tu pregunta, los últimos mensajes de esta conversación y la información relevante de este plan guardado (planta, fichas, evidencia, competidores, compradores y, con un Planner activo, cifras y acciones) se envían a OpenAI para preparar la respuesta. No se envían las personas anotadas como responsables, las notas de seguimiento ni las versiones emitidas. No se envía nada hasta que pulses Preguntar. Las respuestas son borradores que debes comprobar: no son una revisión profesional y no cambian nada en tu plan.';
  const BASIS_ES = { case_fact: 'De tu plan', operation_observation: 'Observación del equipo', ai_interpretation: 'Interpretación de IA', catalogue_record: 'Registro del catálogo (tal como consta)', provider_claim: 'Afirmación de un proveedor', scenario: 'Escenario', assumption: 'Supuesto', general_advice: 'Consejo general', unknown: 'Sin determinar' };
  const FIELD = (kind, id) => (kind === 'card' ? M.OPP : kind === 'test' ? M.TEST : kind === 'unknown' ? M.LISTS.unknowns.fields : M.ACTION).find((f) => f.id === id)?.label ?? id;
  const KIND = () => ({ card: tx('Card text', 'Texto de la ficha'), test: L('Siguiente prueba'), unknown: tx('Unknown', 'Incógnita'), action: L('Acción') });
  async function vAssistant(cardId) {
    if (S.example) return `<div class="panel"><p>${tx('The assistant works on a plan saved in your account. Copy this example to your plans, or start your own, to use it.', 'El asistente trabaja sobre un plan guardado en tu cuenta. Copia este ejemplo a tus planes, o empieza el tuyo, para usarlo.')}</p></div>`;
    if (!assistant) { const r = await deps.api(`${API}/assistant`); assistant = r.status === 200 ? r.data : null; }
    if (!assistant?.available) return `<div class="notice"><p>${tx('The planning assistant is not available right now. Your plan works as usual.', 'El asistente no está disponible ahora mismo. Tu plan funciona con normalidad.')}</p></div>`;
    const t = openTalk(), u = assistant.usage?.requests;
    return `<section class="panel" id="idp-asst">` +
      `<label class="idp-f"><span>${tx('About', 'Sobre')}</span><select id="idp-about"><option value="">${tx('The whole plan', 'Todo el plan')}</option>${S.project.opportunities.map((o) => `<option value="${esc(o.id)}"${o.id === cardId ? ' selected' : ''}>${esc(o.title)}</option>`).join('')}</select></label><div class="pa-chips">${Object.entries(CHIPS()).map(([k, l]) => `<button type="button" class="pa-chip" data-act="chip" data-chip="${k}">${l}</button>`).join('')}</div>` +
      `<label class="idp-f"><span>${tx('Question', 'Pregunta')}</span><textarea id="idp-q" rows="3" maxlength="2000">${esc(t.draft ?? '')}</textarea></label><label class="idp-ok"><input type="checkbox" id="idp-consent"${t.consent ? ' checked' : ''}> <span>${esc(tx(assistant.disclosure, DISCLOSURE_ES))}</span></label><div class="idp-bar">${btn('ask', tx('Ask', 'Preguntar'), t.pending ? 'disabled' : '', '')}</div>` +
      `<p class="lbl">${u ? `${tx('Assistant calls today', 'Llamadas al asistente hoy')}: ${u.used} / ${u.limit}` : ''}</p><p id="idp-asst-say" role="status" aria-live="polite">${esc(t.say ?? '')}</p>${t.answer ? answerHtml(t.answer) : ''}</section>`;
  }
  const paras = (s) => esc(s).split(/\n{2,}/).map((x) => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('');
  function answerHtml(a) {
    const cite = new Map(a.citations.map((c, i) => [c.ref, i + 1])), names = new Map(S.project.opportunities.map((o) => [o.id, o.title]));
    return `<article class="pa-answer"><p class="lbl">${esc(a.question)}</p>${paras(a.answer)}${a.points.length ? `<ul class="pa-points">${a.points.map((p) => `<li><b>${esc(lang === 'es' ? BASIS_ES[p.basis] ?? p.basis : a.basis_labels[p.basis] ?? p.basis)}.</b> ${esc(p.text)} <span class="lbl">${p.refs.map((r) => (cite.has(r) ? `[${cite.get(r)}]` : esc(names.get(r) ?? ''))).filter(Boolean).join(' ')}</span></li>`).join('')}</ul>` : ''}${a.missing_information.length ? `<h4>${tx('Not established yet', 'Todavía sin determinar')}</h4><ul>${a.missing_information.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}` +
      `${a.citations.length ? `<h4>${tx('Sources', 'Fuentes')}</h4><ol class="pa-cites">${a.citations.map((c) => `<li>${/^https:\/\//.test(c.url) ? `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.title)}</a>` : esc(c.title)}${c.date ? ` <span class="lbl">${esc(c.date)}</span>` : ''}</li>`).join('')}</ol>` : ''}` +
      `${a.proposals.length ? `<h4>${tx('Drafts you can add', 'Borradores que puedes añadir')}</h4>${a.proposals.map((p, i) => `<div class="idp-row"><p><b>${KIND()[p.kind]}</b>${p.card_title ? ` · ${esc(p.card_title)}` : ''}</p><dl>${Object.entries(p.data).map(([k, v]) => `<dt>${esc(FIELD(p.kind, k))}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${p.note ? `<p><small>${esc(p.note)}</small></p>` : ''}${p.added ? `<span class="ok">${tx('Added', 'Añadido')}</span>` : S.plan.archived ? '' : btn('apply', tx('Add to the plan', 'Añadir al plan'), `data-i="${i}"`)}</div>`).join('')}` : ''}<p><small>${tx(esc(a.notice), 'Redactado por un modelo de IA con tu plan y el catálogo. Compruébalo antes de usarlo: no es una revisión profesional y no cambia nada en tu plan.')}</small></p></article>`;
  }
  const ASK_ERR = () => ({
    assistant_unavailable: tx('The assistant is not available right now. Try again in a few minutes.', 'El asistente no está disponible ahora mismo. Inténtalo en unos minutos.'),
    assistant_limit_reached: tx('Today’s limit of assistant calls has been reached. It opens again after 00:00 UTC.', 'Se ha alcanzado el límite de llamadas de hoy. Se abre de nuevo a las 00:00 UTC.'),
    assistant_busy: tx('Another question is still being answered. Wait for it to finish.', 'Todavía se está respondiendo otra pregunta. Espera a que termine.'),
    assistant_timeout: tx('The assistant took too long. Try a shorter question.', 'El asistente ha tardado demasiado. Prueba con una pregunta más corta.'),
    assistant_context_too_large: tx('Too much information for one question. Choose one card under “About”.', 'Hay demasiada información para una pregunta. Elige una ficha en «Sobre».'),
  });
  async function askNow(chip) {
    const s = S, t = openTalk(); talks.set(s.id, t);
    const q = root.querySelector('#idp-q').value.trim(), card = root.querySelector('#idp-about').value;
    t.consent = root.querySelector('#idp-consent').checked; t.draft = q;
    const note = (x) => { t.say = x; if (mine(s)) { const el = root.querySelector('#idp-asst-say'); if (el) el.textContent = x; } };
    if (t.pending) return;
    if (!t.consent) { note(tx('Tick the notice above to accept it before sending a question.', 'Marca el aviso de arriba para aceptarlo antes de enviar una pregunta.')); root.querySelector('#idp-consent').focus(); return; }
    if (!chip && !q) return note(tx('Write a question or choose one.', 'Escribe una pregunta o elige una.'));
    if (!(await saved())) return;
    const text = chip ? CHIPS()[chip] : q; t.pending = true; note(tx('Preparing the answer…', 'Preparando la respuesta…'));
    root.querySelector('[data-act=ask]').disabled = true;
    const { status, data } = await deps.api(`${API}/plans/${s.id}/assistant`, { method: 'POST', body: { ...(chip ? { chip } : { question: q }), section: card ? 'cards' : 'assistant', card_id: card || null, consent: true, language: lang, history: t.history ?? [] } });
    t.pending = false;
    if (status === 200) { t.answer = { ...data, question: text }; t.say = ''; t.draft = ''; t.history = [...(t.history ?? []), { role: 'user', text }, { role: 'assistant', text: data.answer.slice(0, 2400) }].slice(-6); }
    else t.say = ASK_ERR()[data?.error] ?? errorText(status, data);
    assistant = null;
    if (talks.get(s.id) === t && mine(s) && last?.tab === 'assistant') redraw();
  }
  function applyDraft(i) {
    const p = openTalk().answer?.proposals[i]; if (!p || p.added) return;
    const o = p.card_id ? S.project.opportunities.find((x) => x.id === p.card_id) : null;
    if (p.kind !== 'action' && !o) return toast(tx('That card is no longer in the plan.', 'Esa ficha ya no está en el plan.'));
    if (p.kind === 'unknown') { if (o.unknowns.length >= M.LIMITS.list) return toast(tx('This card has the maximum number of records.', 'La ficha ha llegado al máximo de registros.')); o.unknowns.push(M.newRow('unknowns', p.data)); }
    else if (p.kind === 'action') S.project.actions.push({ ...M.emptyRecord(M.ACTION), ...p.data, id: M.uid('act'), opportunity: o?.id ?? '', due: '' });
    else { const target = p.kind === 'test' ? o.test : o; let n = 0; for (const [k, v] of Object.entries(p.data)) if (!target[k].trim()) { target[k] = v; n += 1; } if (!n) return toast(tx('Those fields already have a text. Nothing was changed.', 'Esos campos ya tienen texto. No se ha cambiado nada.')); }
    p.added = true; touch(); redraw();
  }

  // ---------- drawing ----------
  let last = null;
  async function draw(focus) {
    const t = token, s = S, r = last, p = S.project, tab = TABS().some((x) => x[0] === r.tab) ? r.tab : S.active ? 'priorities' : 'cards';
    let inner, card = null;
    if (PAID.has(tab) && !S.active) inner = locked(WHAT()[tab]);
    else if (tab === 'plant') inner = vPlant();
    else if (tab === 'cards') { const o = p.opportunities.find((x) => x.id === r.sub); card = o; inner = o ? vCard(o) : vCards(); }
    else if (tab === 'plan') inner = vPlan();
    else if (tab === 'versions') inner = await vVersions(r.sub);
    else if (tab === 'report') inner = await vReport(r.sub);
    else if (tab === 'tracking') inner = vTracking();
    else if (tab === 'assistant') inner = await vAssistant(r.sub);
    else inner = vPriorities();
    if (t !== token || s !== S) return;
    const main = root.querySelector('#idp-main');
    main.innerHTML = shell(tab, inner, card);
    focus?.(main);
  }
  function redraw(row) {
    const y = scrollY, path = document.activeElement?.dataset?.path;
    return draw((main) => { scrollTo(0, y); const e = row ? main.querySelector(`[data-row="${CSS.escape(row)}"] :is(input,select,textarea)`) : path && main.querySelector(`[data-path="${CSS.escape(path)}"]`); e?.focus({ preventScroll: !row }); });
  }

  // ---------- editing ----------
  function fail(el, text) {
    const box = el.closest('.idp-f') || el.closest('.idp-num')?.parentNode || el.parentNode; let e = box.querySelector('.err');
    if (!text) { el.removeAttribute('aria-invalid'); e?.remove(); return; }
    el.setAttribute('aria-invalid', 'true'); if (!e) { e = document.createElement('span'); e.className = 'err'; e.setAttribute('role', 'alert'); box.append(e); } e.textContent = text;
  }
  // { value } or { error } for one control. A refused entry never replaces the stored value.
  function read(el) {
    let v = el.value; const d = el.dataset, not = tx(' Not saved.', ' No se ha guardado.');
    if (d.t2 === 'currency') { v = v.trim().toUpperCase(); return /^[A-Z]{3}$/.test(v) ? { value: v } : { error: tx('Use three letters, for example EUR.', 'Usa tres letras, por ejemplo EUR.') }; }
    if (d.t2 === 'volumes') {
      const list = v.split(';').filter((x) => x.trim()).map(M.parseNumber);
      return list.length > 8 || list.some((x) => x.error || !M.checkValue('posint', x.value)) ? { error: tx('Use up to 8 whole numbers separated by semicolons.', 'Usa hasta 8 números enteros separados por punto y coma.') } : { value: [...new Set(list.map((x) => x.value))] };
    }
    if (d.rating) return { value: v === '' ? null : Number(v) };
    if (d.t === 'number') {
      const r = M.parseNumber(v); if (r.error) return { error: tx('Enter a number, for example 1,250.5.', 'Escribe un número, por ejemplo 1.250,5.') + not };
      if (r.value === null) return /^weights\./.test(d.path) ? { error: tx('Enter a weight between 0 and 100.', 'Escribe un peso entre 0 y 100.') } : r;
      return M.checkValue(d.check, r.value) ? r : { error: `${tx('It must be', 'Debe ser')} ${M.CHECK_TEXT[d.check]}.${not}` };
    }
    if (d.t === 'url' && v.trim()) return M.httpsUrl(v.trim()) ? { value: v.trim() } : { error: tx('The link must start with https://.', 'El enlace debe empezar por https://.') + not };
    if (d.t === 'date' && (el.validity.badInput || (v && !M.validDate(v)))) return { error: tx('Invalid date.', 'Fecha no válida.') };
    if (d.path === 'plan_start' && !v) return { error: tx('The plan needs a start date.', 'El plan necesita una fecha de inicio.') };
    return { value: v };
  }
  function edit(el) {
    if (!S || !el.dataset.path) return false;
    const v = read(el); fail(el, v.error); if (v.error) return false;
    const p = S.project, d = el.dataset;
    if (d.ov) { const o = p.action_overrides[d.ov] ??= M.emptyRecord(M.OVERRIDE); o.title = d.title; o[d.path.split('.').pop()] = v.value; }
    else { const keys = d.path.split('.'), k = keys.pop(); keys.reduce((o, x) => o[x], p)[k] = v.value; }
    touch();
    const lv = root.querySelector('#idp-live'), id = last.sub;
    if (lv) { lv.innerHTML = live(id); const c = root.querySelector('#idp-costs'); if (c) c.innerHTML = costs(id); }
    const ch = root.querySelector('#idp-card-h'); if (ch) ch.textContent = cardOf()?.title || tabName('cards');
    const rk = root.querySelector('#idp-rank'); if (rk) rk.innerHTML = ranking();
    return true;
  }

  // ---------- actions ----------
  const without = (list, id) => list.filter((x) => x.id !== id);
  const go = (h) => { location.hash = h; };
  const cardOf = () => S.project.opportunities.find((x) => x.id === last.sub);
  async function create(body, tab = 'plant') { const { status, data } = await deps.api(`${API}/plans`, { method: 'POST', body: { language: lang, ...body } }); if (status === 201) go(`#industrial/${data.plan.id}/${tab}`); else if (data?.problems) ask(tx('The file cannot be opened', 'No se puede abrir el archivo'), `<ul>${data.problems.slice(0, 8).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, [['', tx('Close', 'Cerrar')]]); else toast(errorText(status, data)); }
  async function archive(restore) { if (!(await saved())) return; const s = S, { status, data } = await deps.api(`${API}/plans/${s.id}/archive`, { method: 'POST', body: { revision: s.plan.revision, restore } }); if (status !== 200) return toast(errorText(status, data)); S = null; if (restore) mount(root.parentNode, deps, last); else go('#industrial'); }
  const ACT = {
    async lang(d) { if (d.lang === lang) return; await flush(); use(d.lang); try { localStorage.setItem(LANG_KEY, lang); } catch { /* this visit only */ } mount(root.parentNode, deps, last); },
    import() { const f = root.querySelector('#idp-file'); f.value = ''; f.click(); },
    keep() { const example = S.id.slice(8), go2 = () => create({ example }); if (S.edits) confirmThen(tx('Copy the example', 'Copiar el ejemplo'), tx('The copy starts from the original example, without the changes you made here.', 'La copia parte del ejemplo original, sin los cambios que has hecho aquí.'), tx('Copy', 'Copiar'), go2); else go2(); },
    async copy() { if (await saved()) create({ copy_of: S.id }); },
    archive() { confirmThen(tx('Archive this plan', 'Archivar este plan'), tx('It becomes read-only. You can restore it from your list.', 'Pasa a ser de solo lectura. Puedes restaurarlo desde tu lista.'), tx('Archive', 'Archivar'), () => archive(false)); },
    restore() { archive(true); },
    async export() {
      if (!(await saved())) return;
      let text;
      if (S.example) text = M.exportJson({ ...S.project, snapshots: S.versions.map((v) => S.full.get(v.id)) });
      else { const { status, data } = await deps.api(`${API}/plans/${S.id}/export.json`); if (status !== 200) return toast(errorText(status, data)); text = JSON.stringify(data, null, 2); }
      download(text, `industrial-plan-${slug(S.project.plant.name)}-${today()}.json`, 'application/json');
    },
    'add-card'() { const p = S.project; if (p.opportunities.length >= M.LIMITS.opportunities) return toast(tx('A plan holds up to 30 cards.', 'Un plan admite hasta 30 fichas.')); const o = M.newOpportunity(); p.opportunities.push(o); touch(); go(url('cards', o.id)); },
    'del-card'(d) { confirmThen(tx('Delete this card', 'Eliminar la ficha'), tx('To keep what you learned, mark it as discarded and note the reason instead. Deleting removes its data from the current plan.', 'Para conservar lo aprendido, márcala como descartada y anota el motivo. Eliminarla borra sus datos del plan actual.'), tx('Delete', 'Eliminar'), () => { const p = S.project; p.opportunities = without(p.opportunities, d.id); p.actions.forEach((a) => { if (a.opportunity === d.id) a.opportunity = ''; }); touch(); go(url('cards')); }); },
    'add-row'(d) { const o = cardOf(); if (o[d.list].length >= M.LIMITS.list) return toast(tx('This card has the maximum number of records.', 'La ficha ha llegado al máximo de registros.')); const n = M.newRow(d.list, d.type ? { type: d.type, level: '' } : {}); o[d.list].push(n); touch(); redraw(n.id); },
    'del-row'(d) { confirmThen(tx('Remove this record', 'Quitar el registro'), tx('It is removed from the current plan. Issued versions keep it.', 'Se borra del plan actual. Las versiones emitidas lo conservan.'), tx('Remove', 'Quitar'), () => { const o = cardOf(); o[d.list] = without(o[d.list], d.rowId); touch(); redraw(); }); },
    'add-action'() { const a = { ...M.emptyRecord(M.ACTION), id: M.uid('act'), due: M.addDays(S.project.plan_start, 30) }; S.project.actions.push(a); touch(); redraw(a.id); },
    'del-action'(d) { confirmThen(tx('Remove this action', 'Quitar la acción'), tx('It is removed from the current plan.', 'Se borra del plan actual.'), tx('Remove', 'Quitar'), () => { S.project.actions = without(S.project.actions, d.id); touch(); redraw(); }); },
    'add-track'() { const t = { ...M.emptyRecord(M.TRACK), id: M.uid('trk'), date: today() }; S.project.tracking.push(t); touch(); redraw(t.id); },
    'del-track'(d) { confirmThen(tx('Remove this entry', 'Quitar el registro'), tx('It is removed from the tracking.', 'Se borra del seguimiento.'), tx('Remove', 'Quitar'), () => { S.project.tracking = without(S.project.tracking, d.id); touch(); redraw(); }); },
    async issue() {
      const stop = (list) => ask(tx('Data missing to issue a version', 'Faltan datos para emitir'), `<ul>${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, [['', tx('Close', 'Cerrar')]]);
      const problems = M.issueProblems(S.project); if (problems.length) return stop(problems);
      const v = await ask(tx('Issue a version', 'Emitir versión'), `<label class="idp-f"><span>${tx('Name', 'Nombre')}</span><input name="label" maxlength="300"></label><label class="idp-f"><span>${L('Nota')}</span><textarea name="note" maxlength="4000"></textarea></label>`, [['yes', tx('Issue', 'Emitir')], ['', tx('Cancel', 'Cancelar')]]);
      if (v !== 'yes' || !(await saved())) return;
      const { label = '', note = '' } = ask.values;
      if (S.example) { const p = { ...S.project, snapshots: S.versions.map((x) => ({ number: x.number })) }, s = M.createSnapshot(p, evaluate(), label, note); S.full.set(s.id, s); S.versions.push({ id: s.id, number: s.number, label: s.label, note: s.note, issued_at: s.issued_at, source: 'issued' }); }
      else { const { status, data } = await deps.api(`${API}/plans/${S.id}/versions`, { method: 'POST', body: { revision: S.plan.revision, label, note, language: lang } }); if (status !== 201) return data?.problems ? stop(data.problems) : toast(errorText(status, data)); S.plan.revision = data.revision; S.versions.push(data.version); }
      await redraw(); toast(tx('Version issued.', 'Versión emitida.'));
    },
    print() { print(); },
    async html(d) { const r = await reportInput(d.id); if (r) download(Rs[r.l].documentHtml(r.input), `industrial-report-${slug(S.project.plant.name)}${r.input.version ? `-v${r.input.version.number}` : '-draft'}.html`, 'text/html'); },
    'csv-rank'() { download(R.prioritiesCsv(S.project, evaluate()), `priorities-${slug(S.project.plant.name)}.csv`, 'text/csv;charset=utf-8'); },
    'csv-plan'() { download(R.planCsv(S.project, evaluate()), `90-day-plan-${slug(S.project.plant.name)}.csv`, 'text/csv;charset=utf-8'); },
    chip(d) { askNow(d.chip); },
    ask() { askNow(null); },
    apply(d) { applyDraft(Number(d.i)); },
  };
  function listen(el) {
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && Object.hasOwn(ACT, b.dataset.act)) ACT[b.dataset.act](b.dataset); });
    el.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'idp-new') create({ name: e.target.elements.name.value }); });
    el.addEventListener('input', (e) => { if (e.target.id === 'idp-q') { const t = openTalk(); t.draft = e.target.value; talks.set(S.id, t); } else if (e.target.dataset.path && e.target.dataset.t !== 'date') edit(e.target); });
    el.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'idp-rep') return go(url('report', t.value));
      if (t.id === 'idp-consent') { const k = openTalk(); k.consent = t.checked; talks.set(S.id, k); return; }
      if (t.id === 'idp-file') { const f = t.files[0]; if (!f) return; if (f.size > M.LIMITS.bytes) return toast(tx('The file is larger than 8 MB.', 'El archivo supera los 8 MB.')); f.text().then((x) => { const r = M.parseImport(x); return r.errors.length ? ask(tx('The file cannot be opened', 'No se puede abrir el archivo'), `<ul>${r.errors.slice(0, 8).map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`, [['', tx('Close', 'Cerrar')]]) : create({ file: r.project }, 'priorities'); }).catch(() => toast(tx('The file could not be read.', 'No se ha podido leer el archivo.'))); return; }
      if (!t.dataset.path || !edit(t)) return;
      if (t.dataset.t === 'number') t.value = show(read(t).value);
      if (t.dataset.redraw) redraw();
      const doc = /^report\./.test(t.dataset.path) && root.querySelector('#idp-doc'); if (doc) doc.innerHTML = R.body({ project: S.project, evaluation: evaluate(), version: null, today: today() });
    });
    el.addEventListener('toggle', (e) => { if (e.target.dataset?.sec) openSec[e.target.dataset.sec] = e.target.open; }, true);
  }

  // ---------- entry points for premium.js ----------
  // route: { id, tab, sub }. Resolves once the view is drawn; a newer call wins over an older one still loading.
  async function mount(panel, d, route) {
    deps = d; last = route; const t = token += 1;
    dlg?.close();
    const el = document.createElement('div'); el.className = 'idp'; el.lang = lang;
    el.innerHTML = `<div class="noprint">${switcher}</div><div id="idp-main"><p class="lbl">${tx('Loading…', 'Cargando…')}</p></div><p id="idp-toast" class="idp-toast" role="status" aria-live="polite" hidden></p><input id="idp-file" type="file" accept=".json,application/json" hidden>`;
    listen(el);
    const place = () => { root = el; panel.replaceChildren(el); };
    const m = /^example-(machining|plastics)$/.exec(route.id ?? '');
    if (!route.id) {
      place(); S = null;
      const r = deps.signedIn() ? await deps.api(`${API}/plans`) : { status: 0 };
      if (t === token) el.querySelector('#idp-main').innerHTML = homeHtml(r.status === 200 ? r.data : null);
      return;
    }
    if (m) {
      let s = examples.get(m[1]);
      if (!s || (!s.edits && s.lang !== lang)) examples.set(m[1], s = { id: route.id, example: true, active: true, lang, project: { ...Xs[lang][m[1]](), plan_start: today() }, versions: [], full: new Map(), edits: 0, savedEdits: 0 });
      S = s; place(); return draw();
    }
    if (S?.id !== route.id) S = null;
    if (open.has(route.id)) S = open.get(route.id); // changes not saved yet: the page's own copy, never the older one
    if (!S || !dirty(S)) {
      if (!S) place();
      const r = await deps.api(`${API}/plans/${route.id}`);
      if (t !== token) return;
      if (r.status !== 200) { S = null; place(); el.querySelector('#idp-main').innerHTML = r.status === 401 || !deps.signedIn() ? homeHtml(null) : `<h2 id="db-title">${tx('Plan not found', 'Plan no encontrado')}</h2><p>${r.status === 404 ? tx('This plan is not in your account.', 'Este plan no está en tu cuenta.') : errorText(r.status, r.data)} <a href="#industrial">${tx('Your plans', 'Tus planes')}</a></p>`; return; }
      // The same plan with typing that arrived while this was loading keeps the page's copy.
      if (!(S && dirty(S))) S = { ...r.data, id: route.id, example: false, active: r.data.access.active, full: S?.full ?? new Map(), edits: 0, savedEdits: 0, status: S?.status };
    }
    place(); await draw();
    if (S?.blocked) conflict(S);
  }
  window.IDPApp = {
    mount, flush, busy,
    leave() { token += 1; dlg?.close(); },
    // Nothing of an account survives its sign-out in this page.
    reset() { token += 1; for (const s of open.values()) clearTimeout(s.timer); open.clear(); talks.clear(); examples.clear(); assistant = null; S = null; dlg?.close(); },
  };
})();
