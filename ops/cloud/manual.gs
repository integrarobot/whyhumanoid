// Bound ONLY to a new, empty, private spreadsheet of the owner named WH-SYNTHETIC-ONLY with one tab, Synthetic.
// Advanced Sheets API v4. No trigger and no other destination. Run setUpFixture once, then manualCopy twice.
var EPOCH = 'fixture-v1'
var IDS = ['atlas-fixture', 'robot-fixture']

function fixtureBook() {
  var book = SpreadsheetApp.getActiveSpreadsheet()
  var owner = Session.getActiveUser().getEmail()
  if (!owner || owner !== Session.getEffectiveUser().getEmail() || owner !== book.getOwner().getEmail() ||
      book.getEditors().some(function (u) { return u.getEmail() !== owner }) || book.getViewers().some(function (u) { return u.getEmail() !== owner }) ||
      book.getName() !== 'WH-SYNTHETIC-ONLY' || book.getSheets().length !== 1 || book.getSheets()[0].getName() !== 'Synthetic') throw Error('fixture only')
  return book
}

function fixtureDigest() {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([EPOCH, IDS]))
    .map(function (x) { return (x & 255).toString(16).padStart(2, '0') }).join('')
}

/** Ties the script to this spreadsheet and creates the one-job queue. Refuses a used book or an existing queue. */
function setUpFixture() {
  var book = fixtureBook(), props = PropertiesService.getScriptProperties()
  if (props.getProperty(QUEUE_KEY) || props.getProperty('fixtureId')) throw Error('already set up')
  if (book.getSheets()[0].getLastRow() !== 0) throw Error('the tab is not empty')
  // createQueue accepts only the approved synthetic job, so a changed fixture stops here.
  var queue = createQueue('synthetic', EPOCH, [{ batch: 'synthetic-atlas-fixture', digest: fixtureDigest() }])
  queue.enabled = true
  props.setProperty('fixtureId', book.getId())
  saveQueue(props, queue)
  return report('ready')
}

function manualCopy() {
  var book = fixtureBook(), props = PropertiesService.getScriptProperties()
  if (book.getId() !== props.getProperty('fixtureId')) throw Error('fixture only')
  var digest = fixtureDigest(), marker = JSON.stringify({ digest: digest, ids: IDS })
  // Only a missing value or an empty string is a blank cell. 0, false or anything else is somebody's data: stop.
  var blank = function (v) { return v === undefined || v === '' }
  var row = function () { return (Sheets.Spreadsheets.Values.get(book.getId(), 'Synthetic!A1:C1', { valueRenderOption: 'FORMULA' }).values || [[]])[0] }
  var io = {
    epoch: EPOCH, count: IDS.length, validateAndHash: function () { return digest },
    read: function () { var r = row(); return IDS.map(function (x, i) { return r[i] === x ? 'after' : blank(r[i]) ? 'before' : 'conflict' }) },
    receipt: function () { var m = row()[2]; return m === marker ? digest : blank(m) ? '' : 'conflict' },
    atomicBatch: function () {
      Sheets.Spreadsheets.batchUpdate({ requests: [{ updateCells: {
        start: { sheetId: book.getSheets()[0].getSheetId(), rowIndex: 0, columnIndex: 0 },
        rows: [{ values: IDS.concat(marker).map(function (v) { return { userEnteredValue: { stringValue: v } } }) }],
        fields: 'userEnteredValue'
      } }] }, book.getId())
    }
  }
  return report(advance(LockService.getScriptLock(), props, io, digest))
}

// The editor shows only what is logged. Synthetic ids and a digest, nothing else.
function report(result) { console.log(JSON.stringify(result)); return result }
