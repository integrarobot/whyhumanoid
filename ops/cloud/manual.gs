// Synthetic trial of the single writer, in a new, private, standalone Apps Script project. The script creates its own
// spreadsheet and asks only for drive.file: the files this application created, or was given by the user. That is a limit
// per application, not to one id, so the project must be new and never have been given a file. The code adds its own
// limit: it only opens the id it stored. Advanced services Sheets v4 and Drive v3. No trigger, no destination to choose.
// The owner runs trialPart1 and then trialPart2, by hand, following ops/cloud/ensayo-escritor.md.
// CLOSED until Javier approves the trial: a reviewed change of the next line.
var TRIAL_OPEN = false
var EPOCH = 'fixture-v1'
var IDS = ['atlas-fixture', 'robot-fixture']
var TITLE = 'WH-SYNTHETIC-ONLY'

function openTrial() { if (TRIAL_OPEN !== true) throw Error('the trial is not approved') }

/** The spreadsheet this script created, still owned by whoever runs it, unshared and with its single tab. */
function fixtureSheet(id) {
  openTrial()
  if (!id || id === 'creating') throw Error('fixture only')
  var file = Drive.Files.get(id, { fields: 'name,ownedByMe,shared,trashed' })
  var tabs = Sheets.Spreadsheets.get(id, { fields: 'sheets.properties(sheetId,title)' }).sheets
  if (file.name !== TITLE || file.ownedByMe !== true || file.shared !== false || file.trashed !== false || tabs.length !== 1 || tabs[0].properties.title !== 'Synthetic') throw Error('fixture only')
  return { id: id, sheetId: tabs[0].properties.sheetId || 0 }
}

function fixtureDigest() {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([EPOCH, IDS]))
    .map(function (x) { return (x & 255).toString(16).padStart(2, '0') }).join('')
}

function put(props, key, value) {
  props.setProperty(key, value)
  if (props.getProperty(key) !== value) throw Error('uncertain ' + key)
}

/**
 * Creates the spreadsheet and the one-job queue, once, with the lock held from the first check to the last record.
 * 'creating' is stored before Google is asked. If the answer is lost or the run is cut, that mark stays and nothing is
 * created again: trialStatus shows what exists and a person decides.
 */
function setUpFixture() {
  openTrial()
  var lock = LockService.getScriptLock()
  if (!lock.tryLock(1000)) throw Error('busy')
  try {
    var props = PropertiesService.getScriptProperties(), stored = props.getProperty('fixtureId')
    if (stored === 'creating') throw Error('the creation was not confirmed: do not repeat it, run trialStatus')
    if (stored || props.getProperty(QUEUE_KEY) || props.getProperty('part1')) throw Error('already set up')
    // createQueue accepts only the approved synthetic job, so a changed fixture stops here.
    var queue = createQueue('synthetic', EPOCH, [{ batch: 'synthetic-atlas-fixture', digest: fixtureDigest() }])
    put(props, 'fixtureId', 'creating')
    var id = Sheets.Spreadsheets.create({ properties: { title: TITLE }, sheets: [{ properties: { title: 'Synthetic' } }] }).spreadsheetId
    if (!id) throw Error('the creation was not confirmed: do not repeat it, run trialStatus')
    put(props, 'fixtureId', id)
    if (!isBlankRow(fixtureSheet(id))) throw Error('the tab is not empty')
    queue.enabled = true
    saveQueue(props, queue)
    return report('ready')
  } finally { lock.releaseLock() }
}

/** Reads only. How far the trial got, and how many spreadsheets of this application have its name. */
function trialStatus() {
  openTrial()
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('fixtureId'), queue = props.getProperty(QUEUE_KEY)
  var found = Drive.Files.list({ q: "name = '" + TITLE + "'", fields: 'files(id)' }).files || []
  return report({ creation: !id ? 'not started' : id === 'creating' ? 'not confirmed' : 'confirmed', spreadsheets: found.length,
    phase: queue ? JSON.parse(queue).phase : 'no queue', part1: props.getProperty('part1') || 'not run' })
}

// The only place that writes. Every request of one call applies, or none does.
function send(book, requests) { Sheets.Spreadsheets.batchUpdate({ requests: requests }, book.id) }
function cells(sheetId, column, values) {
  return { updateCells: { start: { sheetId: sheetId, rowIndex: 0, columnIndex: column }, rows: [{ values: values }], fields: 'userEnteredValue' } }
}
function readRow(book) { return (Sheets.Spreadsheets.Values.get(book.id, 'Synthetic!A1:C1', { valueRenderOption: 'FORMULA' }).values || [[]])[0] }
// Only a missing value or an empty string is a blank cell. 0, false or anything else is somebody's data: stop.
function blank(v) { return v === undefined || v === '' }

function boundFixture() {
  openTrial()
  var props = PropertiesService.getScriptProperties(), book = fixtureSheet(props.getProperty('fixtureId'))
  var digest = fixtureDigest(), marker = JSON.stringify({ digest: digest, ids: IDS })
  var sheetId = book.sheetId
  var write = cells(sheetId, 0, IDS.concat(marker).map(function (v) { return { userEnteredValue: { stringValue: v } } }))
  var io = {
    epoch: EPOCH, count: IDS.length, validateAndHash: function () { return digest },
    read: function () { var r = readRow(book); return IDS.map(function (x, i) { return r[i] === x ? 'after' : blank(r[i]) ? 'before' : 'conflict' }) },
    receipt: function () { var m = readRow(book)[2]; return m === marker ? digest : blank(m) ? '' : 'conflict' },
    atomicBatch: function () { send(book, [write]) }
  }
  var phase = function () { return JSON.parse(props.getProperty(QUEUE_KEY)).phase }
  return { book: book, props: props, digest: digest, sheetId: sheetId, write: write, io: io, phase: phase,
    run: function () { return advance(LockService.getScriptLock(), props, io, digest) } }
}

function isBlankRow(book) { return readRow(book).every(blank) }
function failure(work) { try { work() } catch (error) { return error || Error('unknown') } return null }
function check(name, ok) { if (ok !== true) throw Error('FAIL ' + name); return name }

/** Only Google saying that the second request, and that one, names a tab that does not exist. Not any other error. */
function refusesMissingTab(error, sheetId) {
  return error.name === 'GoogleJsonResponseException' && !!error.details && error.details.code === 400 &&
    error.details.message === 'Invalid requests[1].updateCells: No grid with id: ' + sheetId
}

/** FAIL is a proved defect. Anything not understood is INCONCLUSIVE, and neither one ever counts as a pass. */
function verdict(work) {
  try { return work() } catch (error) {
    var message = String(error && error.message)
    if (message.indexOf('FAIL ') === 0 || message.indexOf('INCONCLUSIVE ') === 0) throw error
    throw Error('INCONCLUSIVE ' + message)
  }
}

/** First execution: atomicity, conflict, and a write whose answer is dropped after Google has applied it. */
function trialPart1() {
  setUpFixture()
  var props = PropertiesService.getScriptProperties()
  put(props, 'part1', 'started') // part 2 needs 'pass', so a run that is cut, fails or is inconclusive goes no further
  return verdict(function () {
    var f = boundFixture(), done = [], missing = f.sheetId + 1
    // A good request together with one for a tab that does not exist: Google must refuse both, and say so.
    var refusal = failure(function () { send(f.book, [f.write, cells(missing, 0, [{ userEnteredValue: { stringValue: 'x' } }])]) })
    check('atomicity: an invalid request was accepted', refusal !== null)
    if (!refusesMissingTab(refusal, missing)) throw Error('atomicity: not a clear refusal: ' + refusal.message)
    done.push(check('atomicity', isBlankRow(f.book)))
    // A 0 already in a target cell must stop the writer and stay there.
    send(f.book, [cells(f.sheetId, 0, [{ userEnteredValue: { numberValue: 0 } }])])
    var conflict = failure(f.run)
    check('conflict: the writer went on', conflict !== null)
    if (conflict.message !== 'rebase') throw Error('conflict: ' + conflict.message)
    done.push(check('conflict', readRow(f.book)[0] === 0 && f.phase() === 'ready'))
    send(f.book, [cells(f.sheetId, 0, [{}])]) // removes the 0 this trial wrote, checked in the line above
    check('clean again', isBlankRow(f.book))
    var write = f.io.atomicBatch, dropped = 'answer dropped by the trial'
    f.io.atomicBatch = function () { write(); throw Error(dropped) }
    var lost = failure(f.run)
    if (!lost || lost.message !== dropped) throw Error('lost answer: ' + (lost ? lost.message : 'not dropped'))
    done.push(check('lost answer', f.phase() === 'pending'))
    // Positive control: the good half refused above is accepted when it goes alone, so only the bad half was at fault.
    done.push(check('good half accepted alone', f.io.receipt() === f.digest && f.io.read().every(function (c) { return c === 'after' })))
    put(props, 'part1', 'pass')
    return report({ result: 'PART 1 PASS', checks: done })
  })
}

/** Second execution, a separate one: recovers from what was stored, with every write forbidden. */
function trialPart2() {
  openTrial()
  var props = PropertiesService.getScriptProperties(), queue = props.getProperty(QUEUE_KEY)
  if (props.getProperty('part1') !== 'pass' || !queue || JSON.parse(queue).phase !== 'pending') throw Error('part 2 needs part 1 passed, and runs once')
  return verdict(function () {
    var f = boundFixture(), before = JSON.stringify(readRow(f.book)), done = []
    f.io.atomicBatch = function () { throw Error('FAIL second write') }
    var recovered = null
    var problem = failure(function () { recovered = f.run() })
    check('recovery: the spreadsheet is not as written', !problem || problem.message !== 'hold for reconciliation')
    if (problem) throw problem
    done.push(check('recovered without writing', recovered.status === 'verified'))
    done.push(check('repeat does nothing', f.run() === 'already verified'))
    done.push(check('receipt matches', f.io.receipt() === f.digest && JSON.stringify(readRow(f.book)) === before))
    done.push(check('held for review', f.phase() === 'publication-hold'))
    return report({ result: 'PART 2 PASS', checks: done, digest: f.digest })
  })
}

// The editor shows only what is logged. Synthetic ids and a digest, nothing else.
function report(result) { console.log(JSON.stringify(result)); return result }
