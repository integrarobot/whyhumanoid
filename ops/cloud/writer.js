// Single writer of a reviewed queue, for Apps Script V8 (also loaded by the tests). SYNTHETIC USE ONLY: no trigger, no
// endpoint and no adapter for the real workbook. A job is {batch, digest}; the digest covers the approved plan, its
// private payload and the resolved cell map.
//
//   ready ──write──> pending ──read back──> publication-hold ──reviewed release──> ready (next job)
//
// Nothing else moves the queue. A job that stays pending is held for a person and is never sent again on its own.
var QUEUE_KEY = 'queue.v1'
var NEXT_PHASE = { ready: 'pending', pending: 'publication-hold', 'publication-hold': 'ready' }

// The first job of a queue, by exact identity and digest. The real one has no approved digest yet, so no real queue can
// exist; approving it is a reviewed change of this line. A synthetic job can never pass for a real one, or the reverse.
var FIRST_JOB = {
  synthetic: { batch: 'synthetic-atlas-fixture', digest: '0a085db751009e61fbf87c73bd8d4593de0ef41dcbb908f3fe1041e53978efe0' },
  real: { batch: 'atlas-hmgma', digest: null }
}
// Every process that can write the real workbook today. Null until that list is reviewed, and null blocks a real queue.
var REAL_WRITERS = null

function checkFirst(kind, job) {
  var first = Object.prototype.hasOwnProperty.call(FIRST_JOB, kind) ? FIRST_JOB[kind] : null
  if (!first) throw Error('unknown kind of queue')
  if (first.digest === null) throw Error('blocked: no approved digest for ' + first.batch)
  if (!job || job.batch !== first.batch || job.digest !== first.digest) throw Error('the first job must be the approved ' + first.batch)
}

/** Proof that every known writer stopped: disabled, then drained, nothing pending or offline, and a resume refused. */
function provesStopped(writers, proof) {
  var name = /^[a-z0-9][a-z0-9-]*$/
  var unique = function (list) { return list.every(function (x) { return typeof x === 'string' && name.test(x) }) && new Set(list).size === list.length }
  if (!Array.isArray(writers) || !writers.length) throw Error('blocked: the list of current writers is not reviewed')
  if (!unique(writers)) throw Error('blocked: the list of current writers has a repeated or malformed name')
  // One proof per writer, matched name by name. Names are never joined: 'cloud,mac' is not 'cloud' and 'mac'.
  var proved = Array.isArray(proof) ? proof.map(function (p) { return p && p.writer }) : []
  if (proved.length !== writers.length || !unique(proved) || !writers.every(function (w) { return proved.indexOf(w) !== -1 })) throw Error('a writer without proof, a repeated one or an unknown one')
  proof.forEach(function (p) {
    var ok = Date.parse(p.disabledAt) <= Date.parse(p.drainedAt) && p.pendingRuns === 0 && p.offlineRetries === 0 && p.resumeAttempt === 'refused' && p.reviewer
    if (!ok) throw Error('not proved stopped: ' + p.writer)
  })
  return true
}

function createQueue(kind, epoch, jobs) {
  if (!epoch || !jobs.length || jobs.some(function (j) { return !/^[a-z0-9-]+$/.test(j.batch) || !/^[a-f0-9]{64}$/.test(j.digest) })) throw Error('queue')
  checkFirst(kind, jobs[0])
  if (jobs.some(function (j) { return (j.batch.indexOf('synthetic-') === 0) !== (kind === 'synthetic') })) throw Error('synthetic and real jobs do not mix')
  if (new Set(jobs.map(function (j) { return j.digest })).size !== jobs.length || new Set(jobs.map(function (j) { return j.batch })).size !== jobs.length) throw Error('repeated job')
  return { kind: kind, enabled: false, epoch: epoch, stopped: null, jobs: jobs, done: [], phase: 'ready' }
}

function saveQueue(store, state) {
  var data = JSON.stringify(state)
  if (data.length > 8000 || /[^ -~]/.test(data)) throw Error('archive required')
  store.setProperty(QUEUE_KEY, data)
  if (store.getProperty(QUEUE_KEY) !== data) throw Error('uncertain ledger')
}

function move(store, state, to) {
  if (NEXT_PHASE[state.phase] !== to) throw Error('transition ' + state.phase + ' to ' + to)
  state.phase = to
  saveQueue(store, state)
}

function withQueue(lock, store, epoch, work) {
  if (!lock.tryLock(1000)) throw Error('busy')
  try {
    var state = JSON.parse(store.getProperty(QUEUE_KEY))
    if (!state || !epoch || state.epoch !== epoch) throw Error('writer fence')
    if (state.enabled !== true) throw Error('disabled')
    // Checked on every run, so a queue edited by hand gets no further than a new one.
    if (!state.done.length) checkFirst(state.kind, state.jobs[0])
    else if (state.done[0] !== (FIRST_JOB[state.kind] || {}).digest) throw Error('the first job was not the approved one')
    // The synthetic spreadsheet is new and private, so it has no earlier writer. A real queue must prove it.
    if (state.kind !== 'synthetic') provesStopped(REAL_WRITERS, state.stopped)
    return work(state)
  } finally { lock.releaseLock() }
}

// io.read() classifies every cell as before, after or conflict once headers, keys, blanks and formulas are checked.
function matches(io, type) {
  var cells = io.read()
  return io.count > 0 && cells.length === io.count && cells.every(function (c) { return c === type })
}

/** Writes the first job, or finishes one whose answer was lost after Google had applied it. */
function advance(lock, store, io, digest) {
  return withQueue(lock, store, io.epoch, function (state) {
    if (!/^[a-f0-9]{64}$/.test(digest)) throw Error('digest')
    if (state.done.indexOf(digest) !== -1) return 'already verified'
    if (state.phase === 'publication-hold') throw Error('hold: the previous batch is not released')
    if (!state.jobs[0] || state.jobs[0].digest !== digest || io.validateAndHash() !== digest) throw Error('order or hash')
    if (state.phase === 'ready') {
      if (!matches(io, 'before') || io.receipt() !== '') throw Error('rebase')
      move(store, state, 'pending') // on record before the write, so a lost answer can be recognised
      io.atomicBatch(digest) // exactly one spreadsheets.batchUpdate: the cells and the receipt, or nothing
    }
    if (!matches(io, 'after') || io.receipt() !== digest) throw Error('hold for reconciliation')
    state.done.push(state.jobs.shift().digest)
    move(store, state, 'publication-hold')
    return { digest: digest, cells: io.count, status: 'verified' }
  })
}

/** Lets the next job in, only with evidence that the written batch was read back and published by someone else. */
function releaseHold(lock, store, epoch, evidence) {
  return withQueue(lock, store, epoch, function (state) {
    var last = state.done[state.done.length - 1]
    if (state.phase !== 'publication-hold' || evidence.digest !== last) throw Error('nothing to release for that digest')
    if (evidence.independentReadback !== true || evidence.publicChecks !== true || !evidence.reviewer) throw Error('release needs an independent readback, public checks and a reviewer')
    move(store, state, 'ready')
    return state.jobs.length ? state.jobs[0].batch : 'queue finished'
  })
}
if (typeof module !== 'undefined') module.exports = { advance: advance, createQueue: createQueue, provesStopped: provesStopped, FIRST_JOB: FIRST_JOB, releaseHold: releaseHold, QUEUE_KEY: QUEUE_KEY }
