// Headless check of the Components product pages (26 Nov 2026). Run from tools/: node verify-components.mjs
//   1. Every product and software page names the API it asks for the full passport (data-api = BROWSER_API, the site's
//      own origin since security CY-06): without it the
//      browser would ask this static site, which has no API, and a subscriber's passport would stay locked.
//   2. On a product page, a signed-in subscriber (the HttpOnly session cookie, signalled to scripts only by the readable
//      __Host-wh_signed_in hint with no secret) fetches the complete rows from that API with the cookie
//      (credentials same-origin, no Bearer header), and the public summary is replaced by the full passport.
//   3. Without the hint nothing is fetched and the public summary stays; an old localStorage token is never used.
//   4. /components/ shows the evolution chart, then the explorer, then the offer.
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { BROWSER_API } from './build-app.mjs';
import { componentsCore } from './export-components.mjs';

const root = new URL('../', import.meta.url);
const failures = [];
const fail = (m) => failures.push(m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Every review figure on the homepage and Components opens only the public products with that review state.
{
  const read = (file) => readFileSync(new URL(file, root), 'utf8');
  const coverage = JSON.parse(read('data/components/coverage.json'));
  const snapshot = [coverage.snapshot.exported_at, ...(coverage.snapshot.additions ?? []).map((a) => a.exported_at)]
    .filter((date) => Number.isFinite(Date.parse(date))).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1).slice(0, 10);
  const products = JSON.parse(read('data/preview/hardware.json')).rows;
  const W = componentsCore();
  const home = new JSDOM(read('index.html'));
  const components = new JSDOM(read('components/index.html'));
  try {
    const homeCard = home.window.document.querySelector('.component-reviews');
    const categoryCard = components.window.document.querySelector('.component-reviews');
    for (const card of [homeCard, categoryCard]) {
      if (card?.querySelector('time')?.dateTime !== snapshot) fail('Component review card cutoff differs from the public coverage snapshot');
    }
    for (const key of ['checked', 'partial', 'pending']) {
      const expected = new Map(products.filter((r) => W.reviewState(r) === key || (key === 'pending' && W.reviewState(r) === 'unknown'))
        .map((r) => [W.pathOf(r.component_id), r]));
      const id = `component-review-${key}`;
      const sizes = [homeCard?.querySelector(`a[href="/components/#${id}"] strong`), categoryCard?.querySelector(`a[href="#${id}"] strong`)]
        .map((el) => Number(el?.textContent.replaceAll(',', '')));
      const section = components.window.document.getElementById(id);
      if (section?.querySelector('time')?.dateTime !== snapshot) fail(`${id}: list cutoff differs from the public coverage snapshot`);
      const items = [...(section?.querySelectorAll('ol > li') ?? [])];
      if (sizes.some((n) => n !== expected.size) || items.length !== expected.size) fail(`${id}: figures and list should match ${expected.size} records`);
      for (const item of items) {
        const path = item.querySelector('a')?.getAttribute('href');
        const record = expected.get(path);
        if (!record) { fail(`${id}: unexpected or repeated component ${path}`); continue; }
        expected.delete(path);
        const links = [...item.querySelectorAll('p a')].map((a) => a.getAttribute('href'));
        if (record.main_source_url && !links.includes(record.main_source_url)) fail(`${path}: review list is missing its public main source`);
        if (key === 'pending' && !item.textContent.includes('Source listed in the record')) fail(`${path}: the pending source is not distinguished from reviewed evidence`);
        if ((item.querySelector('p time')?.dateTime ?? null) !== (record.checked_at?.slice(0, 10) ?? null)) fail(`${path}: review date differs from the public record`);
      }
      if (expected.size) fail(`${id}: ${expected.size} expected records are missing`);
    }
  } finally {
    home.window.close();
    components.window.close();
  }
}

const pages = readdirSync(new URL('components/', root)).filter((d) => /^cmp-[a-z]{3}-\d{3,}$/.test(d)).map((d) => new URL(`components/${d}/index.html`, root)).filter((u) => existsSync(u));
if (!pages.length) fail('no component pages found');
for (const u of pages) {
  const html = readFileSync(u, 'utf8');
  const m = html.match(/<div class="cx cx-prod[^"]*" id="cx"[^>]*>/);
  if (!m) { fail(`${u.pathname}: no product root`); continue; }
  if (!m[0].includes(`data-api="${BROWSER_API}"`)) fail(`${u.pathname}: product root does not name the API (${m[0]})`);
}

// 4. The category page keeps its order (27 Nov 2026): evolution chart, then the explorer, then the offer.
{
  const html = readFileSync(new URL('components/index.html', root), 'utf8');
  const at = (id) => html.indexOf(`id="${id}"`);
  const [evo, exp, off] = ['evolution', 'explore', 'offer'].map(at);
  if (evo < 0 || exp < 0 || off < 0 || !(evo < exp && exp < off)) fail(`components/index.html: order must be evolution < explore < offer (${evo}, ${exp}, ${off})`);
}

const core = readFileSync(new URL('assets/components-core.js', root), 'utf8');
const app = readFileSync(new URL('assets/components.js', root), 'utf8');
const SPEC = 'peak_torque | 22 | N·m | peak, not continuous | https://maker.example.com/sheet.pdf | p. 1 | 2026-11-26';

async function open(id, session) {
  const html = readFileSync(new URL(`components/${id.toLowerCase()}/index.html`, root), 'utf8').replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: `https://whyhumanoid.com/components/${id.toLowerCase()}/`, runScripts: 'outside-only' });
  const w = dom.window;
  const calls = [];
  w.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), auth: init.headers?.authorization ?? null, credentials: init.credentials ?? null });
    if (!String(url).startsWith(`${BROWSER_API}/v1/datasets/`)) return { status: 404, json: async () => ({ error: 'not_found' }) };
    const ds = String(url).includes('/component-software') ? 'component-software' : 'hardware';
    const rows = ds === 'hardware' ? [{ component_id: id, name: 'Full row', group: 'Commercial', family: 'Actuator', component_class: 'actuator', function: 'Drives a joint.', technical_specifications: SPEC, sources: 'Datasheet\nhttps://maker.example.com/sheet.pdf\nAccessed: 26 Nov 2026', review_status: 'Original sources checked 2026-11-26', evidence_scope: 'manufacturer_datasheet', checked_at: '2026-11-26' }] : [];
    return { status: 200, json: async () => ({ rows }) };
  };
  if (session === 'cookie') w.document.cookie = '__Host-wh_signed_in=1; Path=/; Secure; SameSite=Lax';
  if (session === 'legacy') w.localStorage.setItem('wh_session', 'whs_old');
  w.eval(core);
  w.eval(app);
  await wait(50);
  return { w, d: w.document, calls };
}

const id = 'CMP-ACT-001';
if (existsSync(new URL(`components/${id.toLowerCase()}/index.html`, root))) {
  const sub = await open(id, 'cookie');
  const hw = sub.calls.find((c) => c.url.includes('/v1/datasets/hardware'));
  if (!hw) fail('subscriber: the complete rows were not requested');
  else {
    if (!hw.url.startsWith(`${BROWSER_API}/v1/datasets/hardware`)) fail(`subscriber: rows requested from ${hw.url}, not the site's API`);
    if (hw.auth !== null || hw.credentials !== 'same-origin') fail(`subscriber: rows must use the same-origin cookie, no Bearer (${JSON.stringify(hw)})`);
  }
  const pp = sub.d.querySelector('.pp');
  if (!pp || pp.classList.contains('pp-summary')) fail('subscriber: the public summary was not replaced by the full passport');
  if (!sub.d.querySelector('table.specs') || !/22<\/b> N·m/.test(sub.d.querySelector('table.specs')?.innerHTML ?? '')) fail('subscriber: specifications are not shown');
  if (sub.d.querySelector('.pp-lockbox') && !sub.d.querySelector('.pp-lockbox').hidden) fail('subscriber: the lock box is still shown');
  const visitor = await open(id, null);
  if (visitor.calls.length) fail('visitor: something was fetched without a session');
  const legacy = await open(id, 'legacy');
  if (legacy.calls.length) fail('an old localStorage token is never used by the page');
  if (!visitor.d.querySelector('.pp.pp-summary')) fail('visitor: the public summary is missing');
} else fail(`${id}: page missing`);

if (failures.length) {
  console.error(`Components page check FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`Components page check passed: ${pages.length} product and software pages name the API; a subscriber's session upgrades a product page to the full passport; visitors fetch nothing.`);
