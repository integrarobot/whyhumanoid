// Javier's home selection, 14 December 2026. IDs refer to the current public
// catalogue; the named generation remains visible in the selected robot record.
export const HOME_FEATURED = [
  { id: 86, lab: 'Tesla', name: 'Optimus' },
  { id: 16, lab: 'Boston Dynamics', name: 'Atlas' },
  { id: 6, lab: 'Agility', name: 'Digit' },
  { id: 1, lab: '1X', name: 'NEO' },
  { id: 138, lab: 'Unitree', name: 'G1' },
  { id: 7, lab: 'Apptronik', name: 'Apollo' },
  { id: 30, lab: 'Figure', name: 'Figure' },
  { id: 144, lab: 'Agibot', name: 'A3' },
  { id: 58, lab: 'Neura', name: '4NE1' },
  { id: 97, lab: 'Wandercraft', name: 'Calvin' },
];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function homeFeatured(data) {
  const excluded = new Set([...(data.not_robots ?? []), ...(data.uncertain ?? [])]);
  for (const item of HOME_FEATURED) {
    const model = data.models.find((m) => m.id === item.id);
    if (!model || model.lab !== item.lab || excluded.has(item.id)) throw new Error(`Home selection needs review: ${item.lab} ${item.name} (${item.id})`);
  }
  return HOME_FEATURED;
}

function renderHumanoids(data) {
  const total = data.humanoidSummary.records;
  const reviews = Object.fromEntries(HOME_FEATURED.map(({ id }) => [id, data.reviews[id]]));
  return `<section class="bench" id="humanoids">
      <div class="ledger">
        <div class="sec-head">
          <h2 class="h2">Humanoids</h2>
          <p class="lbl" id="count" role="status" hidden></p>
          <p class="lbl h-dates" id="h-dates"></p>
          <p class="lbl h-pages">Every robot and company has its own page: <a href="/humanoids/">all robots</a> · <a href="/companies/">all companies</a> · <a href="/reports/deployment-records/">deployment records report</a> · <a href="/method/">method</a></p>
        </div>
        <p class="featured-note">Ten selected robots. Select a row to explore its record; compare all ${total} models in the full catalogue.</p>
        <div class="filters">
          <div class="fgroup"><span class="lbl">Platform</span><div class="chips" id="f-mob" role="group" aria-label="Filter selected robots by platform"></div></div>
          <div class="selects">
            <label class="sel" for="f-country"><span class="lbl">Country</span><select id="f-country"></select></label>
            <label class="sel" for="f-ver"><span class="lbl">Verification</span><select id="f-ver"><option value="all">All</option><option value="fund">Funding checked</option><option value="spec">Specs reviewed</option><option value="both">Both checked</option><option value="pend">Something pending</option></select></label>
            <label class="sel" for="f-sort"><span class="lbl">Sort</span><select id="f-sort"><option value="featured">Selected order</option><option value="lab">Lab A-Z</option><option value="h">Height, tallest first</option><option value="w">Mass, heaviest first</option><option value="y">Most recently unveiled</option><option value="row">Record order</option></select></label>
            <button class="reset" id="reset" type="button" hidden>Clear filters</button>
          </div>
        </div>
        <div class="thead grid-cols" aria-hidden="true"><span class="lbl">Robot</span><span class="lbl">Country</span><span class="lbl">Platform</span><span class="lbl r">Height cm</span><span class="lbl r">Mass kg</span><span class="lbl r">Payload kg</span><span class="lbl r">Status</span></div>
        <div class="rows" id="rows" data-reviews='${esc(JSON.stringify(reviews))}' role="list" aria-label="Ten selected humanoid robots"></div>
        <p class="featured-more"><a href="/humanoids/">View all ${total} humanoid robots <span aria-hidden="true">→</span></a><span>${total - HOME_FEATURED.length} more in the full catalogue</span></p>
        <p class="preview-note" id="preview-note"></p>
        <p class="empty" id="empty" hidden>No selected robots match. <button type="button" id="empty-reset">Clear filters</button> or <a href="/humanoids/">browse the full catalogue</a>.</p>
      </div>
      <aside class="dossier" id="dossier" aria-label="Selected robot record" aria-live="polite"></aside>
    </section>`;
}

export function platformCounts(data) {
  const excluded = new Set([...(data.not_robots ?? []), ...(data.uncertain ?? [])]);
  const counts = new Map();
  for (const m of data.models.filter((m) => !excluded.has(m.id))) counts.set(m.mob, (counts.get(m.mob) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function renderAtlas(data) {
  const counts = platformCounts(data);
  const max = Math.max(...counts.map(([, n]) => n));
  return `<section class="atlas" id="countries">
      <div>
        <div class="panel-head"><h2 class="h2">Where they are <em>built</em></h2><span class="lbl" id="cty-note">All catalogue models by country</span></div>
        <div class="bars" id="bars"></div>
        <p class="panel-note" id="cty-foot">A record with two countries counts in both.</p>
      </div>
      <div class="atlas-right">
        <div>
          <div class="panel-head"><h2 class="h2">When they were <em>unveiled</em></h2><span class="lbl">All catalogue models by year</span></div>
          <div class="years"><svg id="years" viewBox="0 0 520 220" role="img" aria-label="Models by documented introduction year"></svg></div>
          <p class="panel-note" id="yr-foot"></p>
        </div>
        <div class="platform-chart">
          <div class="panel-head"><h2 class="h2">How they <em>move</em></h2><span class="lbl">All catalogue models by platform</span></div>
          <ul class="platform-bars">${counts.map(([label, n]) => `<li data-platform="${esc(label)}"><span>${esc(label === 'No data' ? 'Platform not recorded' : label)}</span><span class="platform-track" aria-hidden="true"><i style="width:${(100 * n / max).toFixed(2)}%"></i></span><b>${n}</b></li>`).join('')}</ul>
          <p class="panel-note">The catalogue has ${data.models.length} records. This chart counts ${data.humanoidSummary.records} identified models, each once. Missing platforms remain unknown. <a href="/humanoids/">Explore the catalogue →</a></p>
        </div>
      </div>
    </section>`;
}

function renderDatabase(data) {
  return `<section class="db" id="database" aria-labelledby="db-h">
      <header class="home-db-title"><p class="lbl">Explore the robotics catalogue</p><h2 class="h2" id="db-h">Browse the <em>data</em></h2></header>
      <div class="home-db-grid">
        <nav class="db-index" id="db-index" aria-label="Database categories"><div class="grp"><span class="lbl">Categories</span>${data.categoryNavigation.map((c) => `<a href="${c.path}">${esc(c.label)}<span class="n">${c.count}</span></a>`).join('')}</div></nav>
        <div class="home-db-copy">
          <h3>Choose what you want to explore.</h3>
          <p class="db-intro" id="db-intro">Compare robot models, explore the software and data behind them, or investigate the companies and evidence around a deployment. Each category links to its full directory, with sources and the limits of what is known.</p>
          <p class="db-intro">All public catalogue records are free, including full deployment details.</p>
          <p class="lbl db-note" id="db-note">Missing information stays marked as unknown. Deployment records describe sourced claims; a listing is not independent confirmation.</p>
          <div class="db-links"><a href="/insurance/">Explore robot insurance →</a><a href="/agents/">Use the catalogue with your agents →</a><a href="/method/">Understand the evidence →</a></div>
        </div>
      </div>
      <div class="db-panel" id="db-panel" role="tabpanel" aria-live="polite"></div>
    </section>`;
}

export function applyHomeLayout(html, data, version) {
  const sheet = `<link rel="stylesheet" href="/assets/home-layout.css?v=${version}">`;
  html = html.replace(/<link rel="stylesheet" href="\/assets\/home-layout\.css[^\"]*">\s*/g, '');
  html = html.replace('</head>', `${sheet}\n</head>`);
  for (const [id, content] of [['humanoids', renderHumanoids(data)], ['countries', renderAtlas(data)], ['database', renderDatabase(data)]]) {
    const section = new RegExp(`<section\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?<\\/section>`);
    if (!section.test(html)) throw new Error(`Home layout missing ${id}`);
    html = html.replace(section, () => content);
  }
  return html;
}
