// Apps Script V8. Private single project. No trigger, endpoint or live Sheets adapter.
// jobs are digests of approved immutable plan+payload+resolved cell map, in FIFO order.
function advance(lock, store, io, digest) {
  if (!lock.tryLock(1000)) throw Error('busy')
  try {
    const key = 'queue.v1'
    const state = JSON.parse(store.getProperty(key))
    const save = () => {
      const data = JSON.stringify(state)
      if (data.length > 8000 || /[^ -~]/.test(data)) throw Error('archive required')
      store.setProperty(key, data)
      if (store.getProperty(key) !== data) throw Error('uncertain ledger')
    }
    if (state.localRetired !== true || state.epoch !== io.epoch || !io.epoch) throw Error('writer fence')
    if (!/^[a-f0-9]{64}$/.test(digest) || state.enabled !== true) throw Error('disabled')
    if (state.done.includes(digest)) return 'already verified'
    if (state.jobs[0] !== digest || io.validateAndHash() !== digest) throw Error('order or hash')
    // read returns exact per-cell classifications after verifying headers, keys,
    // unique identities, expected blanks and no unexpected formulas or extra rows.
    const match = type => {
      const result = io.read()
      return result.length === io.count && io.count > 0 && result.every(x => x === type)
    }
    if (state.phase === 'ready') {
      if (!match('before') || io.receipt() !== '') throw Error('rebase')
      state.phase = 'pending'
      save()
      io.atomicBatch(digest) // one spreadsheets.batchUpdate, never append blindly
    }
    if (state.phase !== 'pending' || !match('after') || io.receipt() !== digest) throw Error('hold for reconciliation')
    state.done.push(state.jobs.shift())
    state.phase = 'publication-hold'
    save()
    return {digest, cells:io.count, status:'verified'}
  } finally { lock.releaseLock() }
}
if (typeof module !== 'undefined') module.exports = advance
