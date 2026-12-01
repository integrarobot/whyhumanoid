// Robot model explorer (1 Dec 2026). Opens CodePawl's hosted Open Robots GLB viewer in an iframe only after the
// visitor presses "Open 3D explorer": no request reaches the viewer host before that. The only value passed to the
// viewer is a dataset id from the reviewed list, as the URL hash it reads once on load. Generated markup:
// tools/robot-model-explorer-view.mjs. Browser check: tools/verify-robot-model-explorer.mjs.
const root = document.querySelector('[data-rme]');
if (root) init(root);

function init(section) {
  const VIEWER = section.dataset.rmeViewer;
  const TIMEOUT_MS = 20000;
  const select = section.querySelector('[data-rme-select]');
  const open = section.querySelector('[data-rme-open]');
  const close = section.querySelector('[data-rme-close]');
  const stage = section.querySelector('[data-rme-stage]');
  const holder = section.querySelector('[data-rme-frame]');
  const msg = section.querySelector('[data-rme-msg]');
  const hint = section.querySelector('[data-rme-hint]');
  const fullLinks = [...section.querySelectorAll('[data-rme-full]')];
  const allowed = new Set([...select.options].map((o) => o.value).filter(Boolean));
  const label = (id) => [...select.options].find((o) => o.value === id)?.textContent ?? '';
  let frame = null, timer = 0, attempt = 0, probe = null;

  const target = (id) => (allowed.has(id) ? `${VIEWER}#${id}` : VIEWER);
  const setState = (state, text) => { section.dataset.rmeState = state; msg.textContent = text; };
  const syncLinks = () => { for (const a of fullLinks) a.href = target(select.value); };

  // Deep link: /simulators/?model=<dataset id>#robot-explorer preselects a model; anything else is ignored.
  const requested = new URLSearchParams(location.search).get('model');
  if (requested !== null) {
    if (allowed.has(requested)) select.value = requested;
    else { hint.hidden = false; hint.textContent = 'That model is not in the explorer list. Choose one below or browse all models.'; }
  }
  syncLinks();
  section.querySelector('[data-rme-js]').hidden = false;
  select.addEventListener('change', () => { syncLinks(); hint.hidden = true; if (frame) load(); });

  // Reachability probe: an iframe fires "load" even for a browser error page, so it cannot show that the viewer is
  // reachable. A CORS request (the host allows it) shows the HTTP status; an opaque retry covers a missing CORS header.
  async function reachable(signal) {
    const opts = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal };
    try { const res = await fetch(VIEWER, { ...opts, mode: 'cors' }); return res.ok; }
    catch { if (signal.aborted) return false; try { await fetch(VIEWER, { ...opts, mode: 'no-cors' }); return true; } catch { return false; } }
  }

  // Every unload ends the current attempt: a late probe, load event or timer of that attempt can no longer change the
  // state or bring a removed frame back.
  function unload() {
    attempt++;
    clearTimeout(timer);
    probe?.abort();
    probe = null;
    if (frame) { frame.src = 'about:blank'; frame.remove(); frame = null; }
  }

  function unavailable() {
    unload();
    setState('unavailable', 'The 3D explorer could not be reached. Hugging Face may be unavailable or blocked on this network. Use "Open on Hugging Face" or open the viewer in a new tab.');
  }

  function load() {
    unload();
    const id = allowed.has(select.value) ? select.value : '';
    const name = id ? label(id) : 'the model list';
    const mine = attempt;
    const controller = probe = new AbortController();
    let loaded = false, ok = null;
    const settle = () => {
      if (mine !== attempt || !frame || controller.signal.aborted) return;
      if (ok === false) return unavailable();
      if (loaded && ok) {
        clearTimeout(timer);
        setState('opened', `Explorer page opened for ${name}. If no model appears, open it on Hugging Face.`);
      }
    };
    setState('loading', `Opening the third-party explorer for ${name}…`);
    const f = frame = document.createElement('iframe');
    frame.title = `Robot model explorer: ${id ? label(id) : 'all models'}, third-party viewer by CodePawl`;
    frame.loading = 'eager';
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads');
    f.addEventListener('load', () => { if (f === frame) { loaded = true; settle(); } });
    frame.src = target(id);
    holder.append(frame);
    timer = setTimeout(() => { if (mine === attempt && !(loaded && ok)) unavailable(); }, TIMEOUT_MS);
    reachable(controller.signal).then((r) => { ok = r; settle(); });
  }

  open.addEventListener('click', () => {
    stage.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    load();
    stage.scrollIntoView({ block: 'nearest' });
  });

  close.addEventListener('click', () => {
    unload();
    stage.hidden = true;
    delete section.dataset.rmeState;
    msg.textContent = '';
    open.setAttribute('aria-expanded', 'false');
    open.focus();
  });
}
