// Progressive enhancement only. The native form owns navigation and URL encoding.
(() => {
  const form = document.getElementById('wh-catalogue-search') || document.getElementById('home-search');
  if (!form) return;
  const input = form.elements.namedItem('q');
  const clear = form.querySelector('.clear');
  const sync = () => { clear.hidden = !input.value; };
  function reset() {
    input.value = '';
    sync();
    input.focus();
  }
  input.addEventListener('input', sync);
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing) reset();
  });
  clear.addEventListener('click', reset);
  form.addEventListener('submit', e => {
    input.value = input.value.trim();
    sync();
    if (!input.value) {
      e.preventDefault();
      input.focus();
    }
  });
  window.addEventListener('pageshow', sync);
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if (active?.isContentEditable || active?.closest('input, textarea, select, [role="textbox"], [role="searchbox"]') ||
        document.querySelector('dialog[open], [aria-modal="true"]:not([hidden]):not([aria-hidden="true"]), #dossier.open')) return;
    e.preventDefault();
    input.focus();
    input.scrollIntoView?.({ block: 'center', behavior: 'instant' });
  });
})();
