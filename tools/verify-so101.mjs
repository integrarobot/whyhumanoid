// Real-browser check of the SO-101 follower base lesson at /other-robots/so-arm101/#build (stage 01), locally or against a base URL.
//   node tools/verify-so101.mjs                                serves this checkout on 127.0.0.1 with the general CSP from ops/security/csp-policy.json
//   node tools/verify-so101.mjs --base <url> [--shots <dir>]
// Checks: both entry links reach #build; five families readable without JavaScript; no CSP violation or page error; keyboard
// selection of a family; ordered assembly with undo and reset; experiment gated on assembly; 100 mm at 90° gives (0, 100) and
// arc 157.08 mm; stale results cleared on input; invalid and partial price, date, currency and filament inputs; quiz feedback;
// text and JSON downloads; no horizontal overflow at 360 and 1366 px; no animation or transition, so reduced motion needs no switch.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base');
let server = null;
if (!base) {
  const csp = JSON.parse(readFileSync(join(root, 'ops/security/csp-policy.json'), 'utf8')).general.replace(/;\s*upgrade-insecure-requests/, '');
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
  server = createServer((req, res) => {
    let p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    if (!existsSync(p)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream', 'content-security-policy': csp });
    res.end(readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
base = base.replace(/\/$/, '');
const PAGE = '/other-robots/so-arm101/';
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });

async function open(opts = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...opts });
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy|Refused/.test(m.text())) problems.push('csp ' + m.text()); });
  return { ctx, page, problems };
}
const text = (page, sel) => page.locator(sel).innerText();

try {
  // Entry points
  {
    const { ctx, page } = await open();
    for (const [from, label] of [[PAGE, 'profile'], ['/other-robots/education/', 'education']]) {
      await page.goto(base + from);
      const link = page.locator('a[href$="#build"]', { hasText: 'Build the SO-101 base' }).first();
      check(await link.count() === 1, `${label} has the build link`);
      await link.click();
      await page.waitForURL(/so-arm101\/#build$/);
      check(await page.locator('#build').isVisible(), `${label} link reaches #build`);
    }
    await ctx.close();
  }
  // Static reading
  {
    const { ctx, page } = await open({ javaScriptEnabled: false });
    await page.goto(base + PAGE);
    check(await page.locator('#build .so-family:visible').count() === 5, 'five families readable without JavaScript');
    for (const k of ['role', 'depends', 'process', 'capability', 'inspection']) check(await page.locator(`#build .so-family [data-k="${k}"]`).count() === 5, `static ${k} for each family`);
    check(await page.locator('#so-flow li').count() === 4, 'four assembly steps readable without JavaScript');
    check(/C001/.test(await text(page, '#so-family-1')) && /1\/191/.test(await text(page, '#so-family-1')), 'follower C001 1/345 and leader difference stated');
    await ctx.close();
  }
  // Interaction at desktop width
  {
    const { ctx, page, problems } = await open({ viewport: { width: 1366, height: 900 } });
    await page.goto(base + PAGE + '#build');
    check(await page.locator('#build .so-family:visible').count() === 1, 'one family shown at a time with JavaScript');
    check(await page.locator('#so-test').isDisabled() && await page.locator('#so-controls').evaluate((f) => f.disabled), 'experiment gated before assembly');
    check(await page.locator('#so-brief').isDisabled(), 'export disabled before assembly');
    // Keyboard selection of a schematic part
    await page.locator('.so-diagram [data-part="4"]').focus();
    await page.keyboard.press('Enter');
    check(await page.locator('#so-family-4').isVisible() && await page.locator('.so-diagram [data-part="4"]').getAttribute('aria-pressed') === 'true', 'keyboard Enter inspects fasteners');
    await page.locator('#so-parts button', { hasText: 'Horns' }).click();
    check(await page.locator('#so-family-2').isVisible(), 'button inspects horns');
    // Ordered assembly, undo, reset
    const add = page.locator('#so-add');
    check((await add.innerText()).includes('Prepare base'), 'first step is Prepare base');
    await add.click(); check((await add.innerText()).includes('Fit horns'), 'second step is Fit horns');
    await add.click(); check((await add.innerText()).includes('Seat servo'), 'third step is Seat servo');
    await add.click(); check((await add.innerText()).includes('Fit holder'), 'fourth step is Fit holder');
    check(await page.locator('#so-horns.installed, #so-drive.installed, #so-mount.installed').count() === 3 && !await page.locator('#so-retain.installed').count(), 'motor and horns installed before holder');
    await page.locator('#so-undo').click(); check((await add.innerText()).includes('Seat servo') && (await text(page, '#so-progress')) === '2 / 4 assembled', 'undo returns one step');
    check(await page.locator('#so-horns.loose, #so-drive.loose').count() === 2 && !await page.locator('#so-mount.installed').count(), 'horns move with unseated servo');
    await page.locator('#so-reset').click(); check((await text(page, '#so-progress')) === '0 / 4 assembled' && await page.locator('#so-reset').isDisabled(), 'reset returns to zero');
    for (let i = 0; i < 4; i++) await add.click();
    check(await add.isDisabled() && (await text(page, '#so-progress')) === '4 / 4 assembled', 'assembly completes in four steps');
    check(await page.locator('#so-test').isEnabled(), 'experiment unlocked after assembly');
    if (shots) await page.locator('#so-assembly').screenshot({ path: join(shots, 'desktop-assembly.png') });
    // Reference experiment
    await page.locator('#so-test').click();
    const out = await text(page, '#so-output');
    check(out === 'End (0.00, 100.00) mm · Arc 157.08 mm', `100 mm at 90° → ${out}`);
    await page.fill('#so-angle', '45');
    check((await text(page, '#so-output')) === 'Run the turn to calculate an endpoint.' && await page.locator('#so-frame').isDisabled(), 'changing the angle clears the stale result');
    await page.fill('#so-angle', '-90'); await page.locator('#so-test').click();
    check((await text(page, '#so-output')) === 'End (0.00, -100.00) mm · Arc 157.08 mm', 'negative turn');
    await page.fill('#so-radius', '2.5'); await page.locator('#so-test').click();
    check(/whole numbers/.test(await text(page, '#so-output')), 'non-integer radius rejected');
    await page.fill('#so-radius', '100'); await page.fill('#so-angle', '90'); await page.locator('#so-test').click();
    await page.locator('#so-frame').fill('50');
    check(/^45° · \(70\.71, 70\.71\) mm/.test(await text(page, '#so-instant')), 'replay at half way shows 45°');
    await page.locator('#so-frame').fill('100');
    // Quiz
    await page.locator('#so-quiz fieldset').nth(0).locator('button', { hasText: 'Four' }).click();
    check(/^Not quite/.test(await page.locator('#so-quiz fieldset').nth(0).locator('p').innerText()), 'wrong answer feedback');
    await page.locator('#so-quiz fieldset').nth(0).locator('button', { hasText: 'Six' }).click();
    await page.locator('#so-quiz fieldset').nth(1).locator('button', { hasText: 'Arc length' }).click();
    check(/^Correct/.test(await page.locator('#so-quiz fieldset').nth(1).locator('p').innerText()), 'right answer feedback');
    check(await page.locator('#so-brief').isEnabled(), 'export enabled with assembly, run and quiz');
    // Prices and filament: invalid and partial inputs
    check((await text(page, '#so-total')) === 'Prices unknown · No subtotal', 'no prices, no subtotal');
    const price = (i) => page.locator('#so-list input').nth(i);
    await price(0).fill('3.5');
    check(/quote date/.test(await text(page, '#so-total')) && await page.locator('#so-brief').isDisabled(), 'undated price blocks export');
    await page.fill('#so-date', '2026-12-29');
    check(/^1\/6 lines priced · Partial subtotal EUR 3\.50 · quoted 2026-12-29/.test(await text(page, '#so-total')), 'partial subtotal with date');
    await price(4).fill('0.1');
    check(/^2\/6 lines priced · Partial subtotal EUR 4\.10/.test(await text(page, '#so-total')), 'quantity applied (6 × 0.10)');
    await price(1).fill('-2');
    check(/non-negative/.test(await text(page, '#so-total')) && await page.locator('#so-brief').isDisabled(), 'negative price rejected');
    await price(1).fill('1.234');
    check(/two decimals/.test(await text(page, '#so-total')), 'three decimals rejected');
    await price(1).fill('');
    await page.fill('#so-date', '2999-01-01');
    check(/no later than today/.test(await text(page, '#so-total')), 'future quote date rejected');
    await page.fill('#so-date', '2026-12-29');
    await page.fill('#so-currency', 'E1');
    check(/three-letter/.test(await text(page, '#so-total')), 'invalid currency rejected');
    await page.fill('#so-currency', 'usd');
    check(/USD 4\.10/.test(await text(page, '#so-total')), 'currency normalised to USD, no conversion');
    await page.locator('#so-bom details summary').click();
    check((await text(page, '#so-material')) === '80 g ÷ 1,000 × 25 USD/kg = USD 2.00 (assumption only, not in the subtotal)', 'filament estimate by mass and price');
    await page.fill('#so-rate', '');
    check(/both mass/.test(await text(page, '#so-material')) && await page.locator('#so-brief').isDisabled(), 'half-filled filament estimate blocks export');
    await page.fill('#so-mass', '');
    check((await text(page, '#so-material')) === 'Not estimated.' && await page.locator('#so-brief').isEnabled(), 'blank filament estimate is optional');
    await page.fill('#so-mass', '120'); await page.fill('#so-rate', '22.5');
    // Downloads
    const [txt] = await Promise.all([page.waitForEvent('download'), page.locator('#so-brief').click()]);
    const body = readFileSync(await txt.path(), 'utf8');
    check(txt.suggestedFilename() === 'so101-base-study.txt' && /Arc 157\.08 mm/.test(body) && /Inspection question:/.test(body) && /USD 2\.70/.test(body), 'text brief downloaded with result, questions and filament');
    const [js] = await Promise.all([page.waitForEvent('download'), page.locator('#so-json').click()]);
    const data = JSON.parse(readFileSync(await js.path(), 'utf8'));
    check(data.steps.join(' → ') === 'Prepare base → Fit horns → Seat servo → Fit holder' && body.includes(data.steps.join(' → ')), 'both exports match Joint 1');
    check(js.suggestedFilename() === 'so101-base-study.json' && data.run.arcMm === 157.07963 && data.run.endMm.x === 0 && data.run.endMm.y === 100, 'JSON run values');
    check(data.bom.rows.length === 6 && data.bom.rows.filter((r) => r.unitPrice === null).length === 4 && data.bom.subtotal === 4.1 && data.bom.currency === 'USD' && data.bom.quoteDate === '2026-12-29', 'JSON partial prices kept as null');
    check(data.bom.assumedFilament.estimate === 2.7 && data.bom.assumedFilament.includedInSubtotal === false && !('problem' in data.bom), 'JSON filament separate');
    check(!JSON.stringify(data).match(/\.(stl|step|glb|gltf|obj)\b/i), 'JSON carries no CAD file references');
    // Undo after completion invalidates the run and export
    await page.locator('#so-undo').click();
    check(await page.locator('#so-brief').isDisabled() && (await text(page, '#so-output')) === 'Complete all four assembly steps first.', 'undo after completion invalidates run and export');
    // No motion to reduce
    const anim = await page.evaluate(() => [...document.querySelectorAll('#build, #build *')].some((el) => { const s = getComputedStyle(el); return s.animationName !== 'none' || parseFloat(s.transitionDuration) > 0; }));
    check(!anim, 'no animation or transition in the lesson');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow at 1366 px');
    if (shots) await page.locator('#build').screenshot({ path: join(shots, 'desktop-build.png') });
    check(problems.length === 0, 'no page error or CSP violation on desktop' + (problems.length ? ': ' + problems.join(' | ') : ''));
    await ctx.close();
  }
  // Mobile
  {
    const { ctx, page, problems } = await open({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await page.goto(base + PAGE + '#build');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow at 360 px');
    await page.locator('.so-diagram [data-part="1"] text').tap();
    check(await page.locator('#so-family-1').isVisible(), 'tap inspects the servo');
    for (let i = 0; i < 4; i++) await page.locator('#so-add').tap();
    await page.locator('#so-test').tap();
    check((await text(page, '#so-output')) === 'End (0.00, 100.00) mm · Arc 157.08 mm', 'mobile reference result');
    const small = await page.evaluate(() => [...document.querySelectorAll('#build button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).length);
    check(small === 0, 'touch targets at least 40 px tall');
    if (shots) await page.locator('#build').screenshot({ path: join(shots, 'mobile-build.png') });
    check(problems.length === 0, 'no page error or CSP violation on mobile' + (problems.length ? ': ' + problems.join(' | ') : ''));
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.close();
}
const failed = results.filter(([ok]) => !ok).length;
console.log(`${results.length - failed}/${results.length} SO-101 lesson checks passed at ${base}`);
process.exit(failed ? 1 : 0);
