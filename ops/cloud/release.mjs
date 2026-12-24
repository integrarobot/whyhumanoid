// Release sequence for one Worker environment. It holds no network code: `api` is ops/cloud/cloudflare.mjs in a live run
// and a fake in the tests. Every api method must throw on an incomplete or unexpected answer.
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';

const VERSION = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Compares what is about to be released with the reviewed inventory. `target` is read live, never taken from an input. */
export function authorize(target, inventory, review) {
  const { test, production } = inventory;
  assert.ok(['test', 'production'].includes(target.env), 'unknown environment');
  assert.ok(test.noCustomerData === true, 'TEST has no attestation that it holds no customer data');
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

export async function release(api, env, { sha, runId, testReceipt } = {}) {
  assert.match(sha ?? '', /^[a-f0-9]{40}$/);
  assert.match(runId ?? '', /^\d+$/);
  assert.ok(['test', 'production'].includes(env));
  if (env === 'production') {
    assert.ok(testReceipt, 'production needs the TEST receipt of this run');
    assert.deepEqual([testReceipt.env, testReceipt.sha, testReceipt.runId, testReceipt.status], ['test', sha, runId, 'verified']);
    assert.equal(await api.testStillActive(testReceipt.next), true, 'TEST no longer runs the version it verified');
  }
  const previous = await api.activeSingle(env);
  assert.match(previous, VERSION);
  const evidence = await api.evidence(env, previous);
  assert.equal(evidence.target.env, env);
  authorize(evidence.target, evidence.inventory, evidence.review);

  const receipt = (status, next = null) => ({ contract: 1, env, sha, runId, bundle: evidence.inventory[env].bundle.sha256, previous, next, status, at: new Date().toISOString() });
  const clear = async () => {
    assert.equal(await api.approvedMainGreen(sha), true, 'main moved or its CI is not green');
    assert.equal(await api.noImportRunning(), true, 'a workbook import is running');
    assert.equal(await api.activeSingle(env), previous, 'the active version changed');
  };
  await clear();
  const baseline = await api.profile(env, previous);
  assert.equal(api.matchesReviewedRuntime(baseline), true, 'the active runtime differs from the inventory');
  const before = await api.probe(env);

  const next = await api.uploadWithoutTraffic(env, sha);
  assert.match(next ?? '', VERSION);
  assert.notEqual(next, previous);
  if (!isDeepStrictEqual(await api.profile(env, next), baseline)) throw Error('profile drift: the new version was not activated');
  await clear();
  await api.record(receipt('prepared', next)); // the way back is on record before anything changes

  // The answer to an activation can be lost after Cloudflare has applied it, so the live state decides, not the answer.
  const activate = async (version) => {
    let failed = false;
    try { await api.activate(env, version); } catch { failed = true; }
    const active = await api.settledActive(env, version);
    if (active === version) return;
    if (failed && active === previous && version === next) {
      await api.record(receipt('uncertain', next));
      throw Error('activation not observed: check the active version by hand before any retry');
    }
    await api.record(receipt(active === null ? 'unknown' : version === previous ? 'rollback-unverified' : 'drift', next));
    throw Error('drift or unreadable state: manual reconciliation');
  };
  await activate(next);
  let healthy = false;
  try {
    healthy = sameService(before, await api.probe(env)) && await api.activeSingle(env) === next;
  } catch { /* handled below: an unreadable state counts as unhealthy */ }
  if (healthy) {
    const done = receipt('verified', next);
    await api.record(done);
    return done;
  }
  // Undo only our own version. Anything else running means somebody else acted.
  if (await api.activeSingle(env) !== next) {
    await api.record(receipt('drift', next));
    throw Error('drift: manual reconciliation');
  }
  await activate(previous);
  let restored = false;
  try { restored = sameService(before, await api.probe(env)); } catch { /* reported below */ }
  const undone = receipt(restored ? 'rolled-back' : 'rollback-unverified', next);
  await api.record(undone);
  if (!restored) throw Error('rollback unverified');
  return undone;
}
