// Robot model explorer (1 Dec 2026; shown directly since Javier's request of the same day). Embeds CodePawl's hosted
// Open Robots GLB viewer in an iframe that loads by itself, without a click, as soon as the block comes near the
// viewport (the page never scrolls or moves focus to it). The only value passed to the viewer is a dataset id from the
// reviewed list, as the URL hash it reads once on load: none for the full collection. On entry it shows the default
// model of the markup (Unitree H2, Javier, 1 Dec 2026); an allowlisted ?model= id overrides it. Generated markup:
// tools/robot-model-explorer-view.mjs. Browser check: tools/verify-robot-model-explorer.mjs.
const root = document.querySelector('[data-rme]');
if (root) init(root);

function init(section) {
  const VIEWER = section.dataset.rmeViewer;
  const TIMEOUT_MS = 20000;
  const select = section.querySelector('[data-rme-select]');
  const hide = section.querySelector('[data-rme-hide]');
  const show = section.querySelector('[data-rme-show]');
  const retry = section.querySelector('[data-rme-retry]');
  const stage = section.querySelector('[data-rme-stage]');
  const holder = section.querySelector('[data-rme-frame]');
  const msg = section.querySelector('[data-rme-msg]');
  const hint = section.querySelector('[data-rme-hint]');
  const fullLinks = [...section.querySelectorAll('[data-rme-full]')];
  const allowed = new Set([...select.options].map((o) => o.value).filter(Boolean));
  const label = (id) => [...select.options].find((o) => o.value === id)?.textContent ?? '';
  let frame = null, timer = 0, attempt = 0, probe = null, started = false, hidden = false;

  const target = (id) => (allowed.has(id) ? `${VIEWER}#${id}` : VIEWER);
  const setState = (state, text) => { section.dataset.rmeState = state; msg.textContent = text; };
  const syncLinks = () => { for (const a of fullLinks) a.href = target(select.value); };
  const buttons = (state) => { hide.hidden = state !== 'shown'; show.hidden = state !== 'hidden'; retry.hidden = state !== 'failed'; };

  // Deep link: /simulators/?model=<dataset id>#robot-explorer opens that model. Otherwise the default model; an unknown
  // id is never passed on and says what is shown instead.
  const fallback = allowed.has(section.dataset.rmeDefault) ? section.dataset.rmeDefault : '';
  const requested = new URLSearchParams(location.search).get('model');
  select.value = requested !== null && allowed.has(requested) ? requested : fallback;
  if (requested !== null && !allowed.has(requested)) {
    hint.hidden = false;
    hint.textContent = `That model is not in the explorer list. Showing ${fallback ? label(fallback) : 'all models'}.`;
  }
  syncLinks();
  section.querySelector('[data-rme-js]').hidden = false;
  stage.hidden = false;
  buttons('shown');
  setState('waiting', 'The 3D explorer loads as this section comes into view.');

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
    buttons('failed');
    setState('unavailable', 'The 3D explorer could not be reached. Hugging Face may be unavailable or blocked on this network. Try again, or use "Open on Hugging Face".');
  }

  function load() {
    unload();
    started = true;
    buttons('shown');
    holder.hidden = false;
    const id = allowed.has(select.value) ? select.value : '';
    const name = id ? label(id) : 'all models';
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
    setState('loading', `Loading the third-party explorer for ${name}…`);
    const f = frame = document.createElement('iframe');
    frame.title = `Robot model explorer: ${name}, third-party viewer by CodePawl`;
    frame.loading = 'eager';
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads');
    f.addEventListener('load', () => { if (f === frame) { loaded = true; settle(); } });
    frame.src = target(id);
    holder.append(frame);
    timer = setTimeout(() => { if (mine === attempt && !(loaded && ok)) unavailable(); }, TIMEOUT_MS);
    reachable(controller.signal).then((r) => { ok = r; settle(); });
  }

  select.addEventListener('change', () => { syncLinks(); hint.hidden = true; if (started && !hidden) load(); });

  // Hide unloads the frame, so GPU work stops; only then is Show needed. Retry follows a real failure.
  hide.addEventListener('click', () => {
    hidden = true;
    unload();
    holder.hidden = true;
    buttons('hidden');
    setState('hidden', '3D explorer hidden.');
    show.focus();
  });
  show.addEventListener('click', () => { hidden = false; load(); hide.focus(); });
  retry.addEventListener('click', () => { load(); hide.focus(); });

  // Automatic start, no click: when the block nears the viewport (lazy, like loading="lazy", but the timeout only runs
  // once the frame really starts). Without IntersectionObserver it starts at once.
  if (!('IntersectionObserver' in window)) { load(); return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    if (!started && !hidden) load();
  }, { rootMargin: '600px 0px' });
  io.observe(holder);
}
