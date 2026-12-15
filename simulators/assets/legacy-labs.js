// Deferred controls stay disabled until their actual event handlers are ready.
const details = document.querySelector('#humanoid')?.closest('.secondary-labs');
if (details) {
  const starts = [...details.querySelectorAll('[data-legacy-start]')];
  const notice = details.querySelector('[data-legacy-loading]');
  let loading;
  const load = () => {
    if (!details.open || loading) return;
    starts.forEach((button) => { button.disabled = true; });
    if (notice) { notice.hidden = false; notice.textContent = 'Preparing the additional experiments…'; }
    loading = Promise.all([import('./lab.js?v=3.0.0'), import('./humanoid.js?v=3.0.0'), import('./newton-playback.js?v=3.0.0')]).then(() => {
      starts.forEach((button) => { button.disabled = false; });
      if (notice) notice.hidden = true;
    }).catch(() => {
      if (notice) { notice.setAttribute('role', 'alert'); notice.textContent = 'The additional experiments could not load. Reload this page to try again.'; }
    });
  };
  details.addEventListener('toggle', load);
  load();
}
