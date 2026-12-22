// Filter the checks already rendered on this page. No fetch, storage or telemetry.
(() => {
  const panel = document.querySelector('.tr-search');
  if (!panel) return;
  const input = panel.querySelector('input');
  const profiles = [...document.querySelectorAll('.tr-list > li')];
  const normal = (s) => s.normalize('NFKC').toLowerCase();
  function filter() {
    const terms = normal(input.value).trim().split(/\s+/);
    let count = 0;
    for (const profile of profiles) {
      let matches = 0;
      for (const check of profile.querySelectorAll('[data-evidence]')) {
        const row = normal(check.dataset.evidence);
        check.hidden = !terms.every(term => row.includes(term));
        if (!check.hidden) matches++;
      }
      profile.hidden = !matches;
      count += matches;
    }
    panel.querySelector('output').textContent = count ? count + (count === 1 ? ' matching check' : ' matching checks') : 'No match in these profiles. Try a shorter term.';
  }
  input.addEventListener('input', filter);
  panel.hidden = false;
  filter();
})();
