// Keep page anchors below the two-level header. No account information or network calls.
(() => {
  const header = document.querySelector('header.hud, header.top, body > header');
  if (!header) return;
  const measure = () => {
    const height = Math.ceil(header.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--site-header-height', `${height}px`);
    if (header.classList.contains('hud')) document.documentElement.style.setProperty('--hud-h', `${height}px`);
  };
  const current = () => {
    if (!location.pathname.startsWith('/app/')) return;
    const service = location.hash.startsWith('#planner') ? 'planner' : location.hash.startsWith('#reports') ? 'reports' : null;
    for (const link of header.querySelectorAll('.service-nav a')) {
      if (link.getAttribute('href') === `/${service}/`) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  };
  measure(); current();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(header);
  else window.addEventListener('resize', measure);
  window.addEventListener('hashchange', current);
})();
