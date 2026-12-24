// Synthetic trial of the single writer, in a standalone Apps Script project. The script creates its own new, private
// spreadsheet and holds only the per-file permission drive.file, so Google gives it no other file: not the workbook, not
// even with the owner's account. Advanced services Sheets v4 and Drive v3. No trigger, and no destination to choose.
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

/** Creates the spreadsheet and the one-job queue. Refuses to run twice, even if the first time stopped halfway. */
function setUpFixture() {
  openTrial()
  var props = PropertiesService.getScriptProperties()
  if (props.getProperty(QUEUE_KEY) || props.getProperty('fixtureId')) throw Error('already set up')
  // createQueue accepts only the approved synthetic job, so a changed fixture stops here.
  var queue = createQueue('synthetic', EPOCH, [{ batch: 'synthetic-atlas-fixture', digest: fixtureDigest() }])
  props.setProperty('fixtureId', 'creating')
  var id = Sheets.Spreadsheets.create({ properties: { title: TITLE }, sheets: [{ properties: { title: 'Synthetic' } }] }).spreadsheetId
  props.setProperty('fixtureId', id)
  var book = fixtureSheet(id)
  if (!isBlankRow(book)) throw Error('the tab is not empty')
  queue.enabled = true
  saveQueue(props, queue)
  return report('ready')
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

function manualCopy() { return report(boundFixture().run()) }

function check(name, ok) { if (ok !== true) throw Error('FAIL ' + name); return name }
function failure(work) { try { work() } catch (error) { return String(error.message) } return '' }
function isBlankRow(book) { return readRow(book).every(blank) }

/** First execution: atomicity, conflict, and a write whose answer is dropped after Google has applied it. */
function trialPart1() {
  setUpFixture()
  var f = boundFixture(), done = []
  // A good request together with one for a tab that does not exist: Google must refuse both.
  var refused = failure(function () { send(f.book, [f.write, cells(f.sheetId + 1, 0, [{ userEnteredValue: { stringValue: 'x' } }])]) })
  done.push(check('atomicity', refused !== '' && isBlankRow(f.book)))
  // A 0 already in a target cell must stop the writer and stay there.
  send(f.book, [cells(f.sheetId, 0, [{ userEnteredValue: { numberValue: 0 } }])])
  var conflict = failure(f.run)
  done.push(check('conflict', conflict === 'rebase' && readRow(f.book)[0] === 0 && f.phase() === 'ready'))
  send(f.book, [cells(f.sheetId, 0, [{}])]) // removes the 0 this trial wrote, checked in the line above
  check('clean again', isBlankRow(f.book))
  var write = f.io.atomicBatch
  f.io.atomicBatch = function () { write(); throw Error('answer dropped by the trial') }
  var lost = failure(f.run)
  done.push(check('lost answer', lost === 'answer dropped by the trial' && f.phase() === 'pending'))
  return report({ result: 'PART 1 PASS', checks: done })
}

/** Second execution, a separate one: recovers from what was stored, with every write forbidden. */
function trialPart2() {
  openTrial()
  var props = PropertiesService.getScriptProperties()
  if (!props.getProperty(QUEUE_KEY) || JSON.parse(props.getProperty(QUEUE_KEY)).phase !== 'pending') throw Error('run trialPart1 first, once')
  var f = boundFixture(), before = JSON.stringify(readRow(f.book)), done = []
  f.io.atomicBatch = function () { throw Error('FAIL second write') }
  done.push(check('recovered without writing', f.run().status === 'verified'))
  done.push(check('repeat does nothing', f.run() === 'already verified'))
  done.push(check('receipt matches', f.io.receipt() === f.digest && JSON.stringify(readRow(f.book)) === before))
  done.push(check('held for review', f.phase() === 'publication-hold'))
  return report({ result: 'PART 2 PASS', checks: done, digest: f.digest })
}

// The editor shows only what is logged. Synthetic ids and a digest, nothing else.
function report(result) { console.log(JSON.stringify(result)); return result }
