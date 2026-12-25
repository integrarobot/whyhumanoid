// Release sequence for one Worker environment. It holds no network code: `api` is ops/cloud/cloudflare.mjs in a live run
// and a fake in the tests. Every api method must throw on an incomplete or unexpected answer.
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';

const VERSION = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// What code alone cannot establish. Each needs {reviewer, date, evidence} in inventory.json, by reviewed pull request.
const PROOFS = ['testDatabaseHasNoCustomers', 'leastPrivilegeTokens', 'sharedExclusion', 'otherPublishersStopped'];
/** What a Worker rollback does not bring back. Every receipt that follows a rollback says so. */
export const NOT_REVERTED = ['tags', 'schedules', 'd1'];

/** Compares what is about to be released with the reviewed inventory. `target` is read live, never taken from an input. */
export function authorize(target, inventory, review) {
  const { test, production, proofs } = inventory;
  assert.ok(['test', 'production'].includes(target.env), 'unknown environment');
  for (const name of PROOFS) {
    const proof = proofs?.[name];
    assert.ok(proof && proof.reviewer && proof.evidence && /^\d{4}-\d{2}-\d{2}$/.test(proof.date), `blocked: no reviewed proof of ${name}`);
  }
  for (const key of ['worker', 'origin', 'db']) {
    assert.ok(test[key] && production[key] && test[key] !== production[key], `TEST and production share ${key}`);
  }
  const expected = inventory[target.env];
  // The exact reviewed origin. A version preview (<id>-<worker>.<subdomain>.workers.dev) never equals it.
  assert.equal(new URL(expected.origin).origin, expected.origin);
  assert.ok(expected.origin.startsWith('https://'));
  for (const key of ['worker', 'origin', 'db', 'accountSha256', 'bindings', 'importEnvironment', 'stripeMode']) {
    if (!expected[key] || !isDeepStrictEqual(expected[key], target[key])) throw Error(`inventory mismatch: ${key}`);
  }
  assert.ok(review.owner && review.initiator && review.reviewer === review.owner, 'the owner has not approved this run');
  assert.ok(review.initiator !== review.reviewer && review.preventSelfReview === true, 'self-approved run');
}

/** A later probe is acceptable when it keeps every tool and serves the same number of records. */
export function sameService(before, after) {
  return isDeepStrictEqual(before.counts, after.counts) && before.tools.every((t) => after.tools.includes(t));
}

function checkInput(env, sha, runId) {
  assert.match(sha ?? '', /^[a-f0-9]{40}$/);
  assert.match(runId ?? '', /^\d+$/);
  assert.ok(['test', 'production'].includes(env));
}

/** Everything that must hold right before a write. */
async function clear(api, env, sha, previous) {
  await api.checkBundle(env);
  assert.equal(await api.approvedMainGreen(sha), true, 'main moved or its CI is not green');
  assert.equal(await api.noImportRunning(), true, 'a workbook import is running or waiting');
  assert.equal(await api.activeSingle(env), previous, 'the active version changed');
}

async function authorized(api, env, previous) {
  const { target, inventory, review } = await api.evidence(env, previous);
  assert.equal(target.env, env);
  authorize(target, inventory, review);
  const settings = await api.settings(env);
  assert.deepEqual(settings.schedules, [...inventory.schedules].sort(), 'the schedules differ from the inventory');
  // This Wrangler removes these tags outside versioning, and no rollback brings them back.
  assert.ok(!settings.tags.some((tag) => /^cf:(service|environment)=/.test(tag)), 'blocked: Wrangler would rewrite the tags of this Worker');
  return { inventory, settings };
}

/**
 * First phase: what this run is about to do, before it writes anything. The workflow stores the result as an artifact,
 * so the way back and the mark that identifies our upload survive the loss of the runner or of any answer.
 */
export async function prepare(api, env, { sha, runId } = {}) {
  checkInput(env, sha, runId);
  const previous = await api.activeSingle(env);
  assert.match(previous, VERSION);
  const { inventory } = await authorized(api, env, previous);
  await clear(api, env, sha, previous);
  const mark = `release-${env}-${runId}-${sha.slice(0, 12)}`;
  assert.deepEqual(await api.versionsMarked(env, mark), [], 'this run already uploaded a version');
  return { contract: 2, env, sha, runId, bundle: inventory[env].bundle.sha256, previous, mark, at: new Date().toISOString() };
}

/** Second phase. `intent` is the stored result of prepare() in this same run. */
export async function release(api, env, { sha, runId, intent, testReceipt } = {}) {
  checkInput(env, sha, runId);
  assert.ok(intent, 'no intent was prepared');
  assert.deepEqual([intent.contract, intent.env, intent.sha, intent.runId], [2, env, sha, runId], 'the intent belongs to something else');
  assert.equal(await api.intentStored(env), true, 'the intent is not stored outside this runner');
  if (env === 'production') {
    assert.ok(testReceipt, 'production needs the TEST receipt of this run');
    assert.deepEqual([testReceipt.env, testReceipt.sha, testReceipt.runId, testReceipt.status], ['test', sha, runId, 'verified']);
    assert.equal(await api.testStillActive(testReceipt.next), true, 'TEST no longer runs the version it verified');
  }
  const { previous, mark } = intent;
  assert.match(previous, VERSION);
  assert.equal(await api.activeSingle(env), previous, 'the active version changed');
  const { inventory, settings } = await authorized(api, env, previous);
  assert.equal(intent.bundle, inventory[env].bundle.sha256, 'the intent names other bytes');

  const record = async (status, next = null, more = {}) => {
    const receipt = { contract: 2, env, sha, runId, bundle: intent.bundle, previous, next, status, at: new Date().toISOString(), ...more };
    await api.record(receipt);
    return receipt;
  };
  const stop = async (status, next, message, more) => { await record(status, next, more); throw Error(message); };
  const sameSettings = async () => { try { return isDeepStrictEqual(await api.settings(env), settings); } catch { return false; } };
  const activeNow = async () => { try { return await api.activeSingle(env); } catch { return null; } };

  await clear(api, env, sha, previous);
  const baseline = await api.profile(env, previous);
  assert.equal(api.matchesReviewedRuntime(baseline), true, 'the active runtime differs from the inventory');
  const before = await api.probe(env);
  assert.deepEqual(await api.versionsMarked(env, mark), [], 'this run already uploaded a version');

  // Wrangler repeats a failed upload by itself, so a lost answer can leave none, one or several versions. The mark finds
  // them. Unless exactly one exists and it is the one Wrangler reported, a person decides; no version has traffic yet.
  let next = null;
  try { next = await api.uploadWithoutTraffic(env, { sha, mark }); } catch { /* the marked versions tell */ }
  let candidates = null;
  try { candidates = await api.settledMarked(env, mark); } catch { /* unreadable */ }
  if (next === null || candidates?.length !== 1 || candidates[0] !== next) {
    await stop('upload-uncertain', null, 'upload not confirmed: check the marked versions by hand. Nothing was activated', { candidates });
  }
  assert.match(next, VERSION);
  assert.notEqual(next, previous);
  let profile = null;
  try { profile = await api.profile(env, next); } catch { /* counts as a difference */ }
  if (!isDeepStrictEqual(profile, baseline)) await stop('profile-drift', next, 'profile drift: the new version was not activated');
  if (!await sameSettings()) await stop('settings-drift', next, 'schedules, tags or settings changed: the new version was not activated');
  try { await clear(api, env, sha, previous); } catch (error) { await stop('not-activated', next, error.message); }
  await record('prepared', next);

  // The answer to an activation can be lost after Cloudflare has applied it, so the live state decides, not the answer.
  let refused = false;
  try { await api.activate(env, next); } catch { refused = true; }
  let active = await api.settledActive(env, next);
  if (active !== next) {
    if (active === null) await stop('unknown', next, 'the active version cannot be read: manual reconciliation');
    if (active === previous && refused) await stop('uncertain', next, 'activation not observed: check the active version by hand before any retry');
    await stop('drift', next, 'drift: manual reconciliation');
  }
  let healthy = false;
  try { healthy = sameService(before, await api.probe(env)); } catch { /* unhealthy */ }
  // Read again after the probe: whatever it saw, only our own version may be confirmed or undone.
  active = await activeNow();
  if (active !== next) await stop(active === null ? 'unknown' : 'drift', next, 'drift or unreadable state: manual reconciliation');
  if (healthy) {
    // A rollback would not bring settings back, so a healthy version stays and a person looks at them.
    if (!await sameSettings()) await stop('settings-drift', next, 'schedules, tags or settings changed after the activation');
    return record('verified', next);
  }

  try { await api.activate(env, previous); } catch { /* the live state decides */ }
  active = await api.settledActive(env, previous);
  let restored = false;
  if (active === previous) {
    try { restored = sameService(before, await api.probe(env)); } catch { /* reported below */ }
    active = await activeNow(); // somebody may have activated a third version while the probe ran
  }
  const kept = { notReverted: NOT_REVERTED };
  if (active === null) await stop('unknown', next, 'the active version cannot be read: manual reconciliation', kept);
  if (active === next) await stop('rollback-unverified', next, 'the rollback did not take effect', kept);
  if (active !== previous) await stop('drift', next, 'drift: another version is active, nothing else is done', kept);
  if (!restored) await stop('rollback-unverified', next, 'the previous version is active but the service does not answer as before', kept);
  if (!await sameSettings()) await stop('settings-drift', next, 'the version was rolled back, the settings were not', kept);
  return record('rolled-back', next, kept);
}
