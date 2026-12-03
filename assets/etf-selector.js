// ETF Holdings & Overlap: the pair selector (tools/etf-overlap-view.mjs, renderPairSelector). No pair figure is in the
// page until two different funds are chosen: each pair's result waits in an inert <template>, and this script clones the
// chosen one into the result region and announces it in the status line. Without JavaScript the form stays hidden and
// the page's fund directory, dated pages and JSON data remain. An older link to #etf-pair-<a>-<b> only scrolls to the
// selector: both choices stay blank and nothing is shown until the visitor chooses two funds.
(() => {
  'use strict';
  const tickerText = (sel) => sel.options[sel.selectedIndex]?.value.toUpperCase() ?? '';
  for (const root of document.querySelectorAll('[data-etf-selector]')) {
    const form = root.querySelector('.etf-sel-form');
    const a = form?.querySelector('select[name="a"]');
    const b = form?.querySelector('select[name="b"]');
    const status = form?.querySelector('.etf-sel-status');
    const out = root.querySelector('.etf-sel-result');
    if (!form || !a || !b || !status || !out) continue;
    const templates = new Map([...root.querySelectorAll('template[data-pair]')].map((t) => [t.dataset.pair, t]));
    const none = root.querySelector('template[data-none]');
    const say = (text) => { status.textContent = text; };

    const show = () => {
      out.replaceChildren();
      const va = a.value;
      const vb = b.value;
      if (!va || !vb) { say(va || vb ? 'Choose a second fund to compare.' : 'Choose two different funds to compare them.'); return false; }
      if (va === vb) { say('Choose two different funds: the same fund is selected twice.'); return false; }
      const t = templates.get(`${va}-${vb}`) ?? templates.get(`${vb}-${va}`);
      const [ta, tb] = [tickerText(a), tickerText(b)];
      let frag;
      if (t) frag = t.content.cloneNode(true);
      else if (none) {
        frag = none.content.cloneNode(true);
        frag.querySelector('[data-fund-a]').textContent = ta;
        frag.querySelector('[data-fund-b]').textContent = tb;
      } else { say(`No comparison of ${ta} and ${tb} on this page.`); return false; }
      const heading = frag.querySelector('h4');
      const announce = frag.querySelector('[data-announce]');
      out.append(frag);
      say(`Showing ${heading ? heading.textContent.trim() : `${ta} and ${tb}`}. ${announce ? announce.textContent.trim() : ''}`.trim());
      return true;
    };

    form.addEventListener('submit', (e) => { e.preventDefault(); });
    a.addEventListener('change', show);
    b.addEventListener('change', show);
    form.hidden = false;
    root.querySelector('.etf-sel-nojs')?.setAttribute('hidden', '');

    // Both selectors start blank, whatever the address says. An older link that names a pair (#etf-pair-koid-botz) or
    // the selector itself brings the selector into view, on load or when the address changes, and chooses nothing.
    const toSelector = () => { if (/^#etf-(pair-[a-z]+-[a-z]+|selector)$/.test(location.hash)) root.scrollIntoView({ block: 'start' }); };
    a.value = '';
    b.value = '';
    show();
    window.addEventListener('hashchange', toSelector);
    toSelector();
  }
})();
