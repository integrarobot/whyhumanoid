// Single writer of a reviewed queue, for Apps Script V8 (also loaded by the tests). SYNTHETIC USE ONLY: no trigger, no
// endpoint and no adapter for the real workbook. A job is {batch, digest}; the digest covers the approved plan, its
// private payload and the resolved cell map.
//
//   ready ──write──> pending ──read back──> publication-hold ──reviewed release──> ready (next job)
//
// Nothing else moves the queue. A job that stays pending is held for a person and is never sent again on its own.
var QUEUE_KEY = 'queue.v1'
var NEXT_PHASE = { ready: 'pending', pending: 'publication-hold', 'publication-hold': 'ready' }

function createQueue(epoch, jobs) {
  if (!epoch || !jobs.length || jobs.some(function (j) { return !/^[a-z0-9-]+$/.test(j.batch) || !/^[a-f0-9]{64}$/.test(j.digest) })) throw Error('queue')
  if (new Set(jobs.map(function (j) { return j.digest })).size !== jobs.length) throw Error('repeated job')
  if (jobs[0].batch.indexOf('atlas') !== 0) throw Error('Atlas goes first')
  // Both switches start off: the owner turns them on only after the previous writer is proved stopped.
  return { enabled: false, localRetired: false, epoch: epoch, jobs: jobs, done: [], phase: 'ready' }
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
    if (!state || state.localRetired !== true || !epoch || state.epoch !== epoch) throw Error('writer fence')
    if (state.enabled !== true) throw Error('disabled')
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
if (typeof module !== 'undefined') module.exports = { advance: advance, createQueue: createQueue, releaseHold: releaseHold, QUEUE_KEY: QUEUE_KEY }
