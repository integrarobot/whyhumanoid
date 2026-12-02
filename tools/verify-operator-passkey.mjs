// Real-browser check of operator passkeys (security CY-07) against local staging, with Chromium's virtual WebAuthn
// authenticator (CDP). Test-only: the enrollment code comes from the environment and is a throwaway for this run.
//   CODE=$(openssl rand -hex 24); HASH=$(printf %s "$CODE" | sha256sum | cut -c1-64)
//   node tools/build-staging.mjs --origin http://localhost:8790
//   PORT=8790 STAGING_OPERATOR_CODE_SHA256=$HASH node server/scripts/staging-local.mjs &
//   STAGING_OPERATOR_CODE=$CODE node tools/verify-operator-passkey.mjs --base http://localhost:8790
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const BASE = (arg('--base') ?? 'http://localhost:8790').replace(/\/$/, '');
const CODE = process.env.STAGING_OPERATOR_CODE;
if (!CODE) { console.error('STAGING_OPERATOR_CODE is required (a throwaway test code)'); process.exit(2); }
const OP = 'operator@example.com';
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };

async function signIn(page) {
  await page.goto(`${BASE}/app/`, { waitUntil: 'networkidle' });
  await page.evaluate(async (email) => fetch('/v1/auth/magic-link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) }), OP);
  const link = await (await fetch(`${BASE}/dev/magic?email=${encodeURIComponent(OP)}`)).text();
  await page.goto('about:blank');
  await page.goto(`${BASE}/app/#login=${link.split('#login=')[1]}`, { waitUntil: 'networkidle' });
  await page.click('#confirm-login-btn');
  await page.waitForFunction(() => document.getElementById('who')?.textContent.includes('@'), null, { timeout: 10000 });
}
async function authenticator(page, { uv = true } = {}) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: uv, automaticPresenceSimulation: true } });
  return { cdp, authenticatorId };
}
const opsText = (page) => page.locator('#db-panel').innerText();

const browser = await chromium.launch();
for (const [w, h] of [[390, 844], [1366, 900]]) {
  // Fresh server state per width is not possible with one server: the first width enrolls, the second verifies.
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page);
  let { cdp, authenticatorId } = await authenticator(page);
  await page.goto(`${BASE}/app/#ops`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  if (w === 390) {
    check(/Register your operator passkey/.test(await opsText(page)), `${w}: closed queue offers enrollment (${(await opsText(page)).slice(0, 80)})`);
    // A wrong code is refused and nothing is registered.
    await page.fill('#pk-code', 'wrong-code-wrong-code-0000');
    await page.click('#pk-enroll button[type=submit]');
    await page.waitForTimeout(400);
    check(/not accepted/.test(await page.textContent('#pk-msg')), `${w}: a wrong code is refused`);
    check((await page.inputValue('#pk-code')) === '', `${w}: the code field is cleared after submitting`);
    // Without user verification the registration fails.
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
    await page.fill('#pk-code', CODE);
    await page.click('#pk-enroll button[type=submit]');
    await page.waitForTimeout(1200);
    check(/could not be registered|cancelled/.test(await page.textContent('#pk-msg')), `${w}: no user verification, no passkey (${await page.textContent('#pk-msg')})`);
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });
    await page.fill('#pk-code', CODE);
    await page.click('#pk-enroll button[type=submit]');
    await page.waitForSelector('#pk-prompt [data-pk="go"]', { timeout: 10000 }).catch(() => {});
    check((await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length === 1, `${w}: the passkey is registered on the authenticator`);
    check(await page.evaluate((code) => !JSON.stringify(localStorage).includes(code) && !JSON.stringify(sessionStorage).includes(code) && !document.body.innerHTML.includes(code), CODE), `${w}: the code is not kept in the page or storage`);
  } else {
    // Another browser profile of the same operator: the passkey is copied to its authenticator (as a synced passkey).
    await cdp.send('WebAuthn.addCredential', { authenticatorId, credential: globalThis.saved });
    await page.goto(`${BASE}/app/#ops`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#pk-prompt [data-pk="go"]', { timeout: 10000 }).catch(() => {});
    check(!/Register your operator passkey/.test(await opsText(page)), `${w}: enrolled: no second enrollment offered`);
  }
  check(await page.locator('#pk-prompt [data-pk="go"]').isVisible(), `${w}: the queue asks for the passkey`);
  const before = await page.evaluate(async () => (await fetch('/v1/ops/orders', { credentials: 'same-origin' })).status);
  check(before === 403, `${w}: the queue answers 403 before the assertion (${before})`);
  await page.click('#pk-prompt [data-pk="go"]');
  await page.waitForFunction(() => /Information to review before payment/.test(document.getElementById('db-panel')?.innerText ?? ''), null, { timeout: 10000 }).catch(() => {});
  check(/Information to review before payment/.test(await opsText(page)), `${w}: after the passkey the queue opens`);
  // Scope the step-up probe to an unguessable nonexistent notification, so this verifier never retries the real queue.
  const change = await page.evaluate(async (probeId) => { const r = await fetch('/v1/ops/outbox/retry', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: [probeId] }), credentials: 'same-origin' }); return r.status; }, `ntf_security_${crypto.randomUUID().replaceAll('-', '')}`);
  check(change === 200, `${w}: a change within 5 minutes of the assertion passes (${change})`);
  await page.waitForSelector('#pk-list [data-pk-remove]');
  const firstKey = await page.locator('#pk-list [data-pk-remove]').first().getAttribute('data-pk-remove');
  check(await page.locator('#pk-list li').count() === 1, `${w}: visible management lists the registered passkey`);
  await page.locator('#pk-list [data-pk-remove]').first().click();
  await page.waitForFunction(() => /Add a backup/.test(document.querySelector('#pk-manage-msg')?.textContent ?? ''));
  check(await page.locator('#pk-list li').count() === 1, `${w}: the last passkey cannot be removed and feedback explains why`);
  // Model a separate backup device: remove the current virtual authenticator, then attach a fresh one. Its original
  // passkey remains registered at the server until the explicit removal below.
  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
  ({ cdp, authenticatorId } = await authenticator(page));
  await page.click('#pk-add');
  await page.waitForFunction(() => document.querySelectorAll('#pk-list li').length === 2, null, { timeout: 10000 });
  check((await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length === 1, `${w}: backup registered through visible controls on a separate authenticator`);
  check(/Backup passkey registered/.test(await page.textContent('#pk-manage-msg')), `${w}: backup success is reported`);
  await page.locator(`[data-pk-remove="${firstKey}"]`).click();
  await page.waitForSelector('#pk-prompt [data-pk="go"]');
  check(await page.evaluate(async () => (await fetch('/v1/ops/orders')).status) === 403, `${w}: removal ends the earlier operator assertion`);
  await page.click('#pk-prompt [data-pk="go"]');
  await page.waitForFunction(() => document.querySelectorAll('#pk-list li').length === 1, null, { timeout: 10000 });
  check((await page.locator('#pk-list [data-pk-remove]').getAttribute('data-pk-remove')) !== firstKey, `${w}: remaining backup reopens the queue after original removal`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, `${w}: no horizontal overflow (${overflow})`);
  const second = await page.evaluate(async (code) => (await (await fetch('/v1/ops/mfa/bootstrap/options', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }), credentials: 'same-origin' })).json()).error, CODE);
  check(second === 'bootstrap_used', `${w}: the enrollment code works once (${second})`);
  check(errors.length === 0, `${w}: no page errors ${errors.join('; ')}`);
  // The passkey as it is now (its signature counter moved forward), for the next profile; a copy taken earlier would
  // go back in the counter and be refused as a possible clone.
  if (w === 390) globalThis.saved = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials[0];
  await ctx.close();
}
await browser.close();
const failed = results.filter(([ok]) => !ok).length;
console.log(`Operator passkey check ${failed ? 'FAILED' : 'passed'}: ${results.length - failed}/${results.length} at ${BASE}. Virtual authenticator only; no real credential.`);
process.exit(failed ? 1 : 0);
