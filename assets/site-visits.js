(async function () {
  const counters = document.querySelectorAll('[data-visit-count]');
  try {
    const response = await fetch('https://whyhumanoid-premium.javier-198.workers.dev/v1/site-visits', {
      credentials: 'omit',
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return;
    const { visits, days, through } = await response.json();
    const date = document.querySelector('[data-visit-through]');
    if (!Number.isSafeInteger(visits) || visits < 0 || days !== 30 || !/^\d{4}-\d{2}-\d{2}$/.test(through) || through < date.dateTime) return;
    const throughText = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(new Date(`${through}T00:00:00Z`));
    date.dateTime = through;
    date.textContent = throughText;
    for (const counter of counters) {
      counter.textContent = visits.toLocaleString('en-US');
      counter.title = `Cloudflare Web Analytics · 30 days through ${throughText} (UTC)`;
    }
  } catch {
    // The static catalogue remains usable when traffic data is unavailable.
  }
})();
