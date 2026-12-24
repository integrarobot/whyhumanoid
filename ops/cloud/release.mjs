import {isDeepStrictEqual} from "node:util"
import assert from 'node:assert/strict'
// No network adapter shipped. Adapter must throw on incomplete API results.
export async function rehearse(api, env, sha, previous, testReceipt) {
  assert.match(sha, /^[a-f0-9]{40}$/)
  assert.match(previous,/^[0-9a-f-]{36}$/)
  assert.ok(['test','production'].includes(env))
  if (env === 'production') {
    assert.equal(testReceipt?.env,'test')
    assert.equal(testReceipt.sha,sha)
    assert.equal(testReceipt.status,'verified')
    assert.equal(await api.testStillActive(testReceipt),true)
  }
  const evidence=await api.evidence(env,sha)
  assert.equal(evidence.target.env,env)
  authorize(evidence.target,evidence.inventory,evidence.review)
  const guard = async version => {
    assert.equal(await api.approvedMainGreen(env,sha),true)
    assert.equal(await api.activeSingle(env),version)
  }
  await guard(previous)
  const baseline = await api.profile(env,previous)
  for (const k of ['runtime','bindings','vars','secretNames']) assert.ok(baseline[k])
  assert.equal(await api.matchesReviewedConfig(env,baseline),true)
  const next = await api.uploadWithoutTraffic(env,sha)
  assert.match(next,/^[0-9a-f-]{36}$/)
  assert.notEqual(next,previous)
  if (!isDeepStrictEqual(await api.profile(env,next),baseline)) throw Error("profile drift")
  await guard(previous)
  await api.activate(env,next)
  const receipt = status => ({env,sha,previous,next,status})
  try {
    await guard(next)
    assert.equal(await api.probe(env),true)
    await guard(next)
    return receipt('verified')
  } catch {
    if (await api.activeSingle(env) !== next) throw Error('drift: manual reconciliation')
    await api.activate(env,previous)
    if (await api.activeSingle(env) !== previous || await api.probe(env) !== true)
      throw Error('rollback unverified')
    return receipt('rolled-back')
  }
}

// Only independently inventoried metadata is a trust root. Never accept a URL input.
export function authorize(target, inventory, review) {
  const {test,production}=inventory
  assert.ok(test.synthetic === true && test.db && production.db && test.db !== production.db)
  assert.ok(test.worker && production.worker && test.worker !== production.worker)
  assert.ok(test.origin !== production.origin)
  assert.ok(['test','production'].includes(target.env))
  const expected=inventory[target.env]
  assert.ok(expected.origin && new URL(expected.origin).protocol==='https:')
  assert.ok(!new URL(expected.origin).hostname.endsWith('.workers.dev'))
  for(const k of ['origin','worker','db','account','bindings']) {
    if(!expected[k] || !isDeepStrictEqual(expected[k],target[k])) throw Error('inventory mismatch')
  }
  assert.ok(review.owner && review.initiator && review.reviewer === review.owner &&
    review.initiator !== review.reviewer && review.preventSelfReview === true)
}
