// Bound ONLY to a new, owner-only, synthetic spreadsheet. Advanced Sheets API v4.
// No triggers. No production destination parameter. Script Properties configured out of band.
function manualCopy() {
  const props=PropertiesService.getScriptProperties()
  const book=SpreadsheetApp.getActiveSpreadsheet()
  const owner=Session.getActiveUser().getEmail()
  if (!owner || owner!==Session.getEffectiveUser().getEmail() ||
      owner!==book.getOwner().getEmail() || book.getEditors().some(u=>u.getEmail()!==owner) ||
      book.getId()!==props.getProperty('fixtureId') || book.getName()!=='WH-SYNTHETIC-ONLY' ||
      book.getSheets().length!==1 || book.getSheets()[0].getName()!=='Synthetic') throw Error('fixture only')
  const ids=['atlas-fixture','robot-fixture']
  const digest=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(['fixture-v1',ids]))
    .map(x=>(x&255).toString(16).padStart(2,'0')).join('')
  const marker=JSON.stringify({digest,ids})
  const read=()=>Sheets.Spreadsheets.Values.get(book.getId(),'Synthetic!A1:C1',{valueRenderOption:'FORMULA'}).values?.[0] || []
  const io={
    epoch:'fixture-v1',count:2,validateAndHash:()=>digest,
    read:()=>{const row=read();return ids.map((x,i)=>row[i]===x?'after':(row[i]??'')===''?'before':'conflict')},
    receipt:()=>{const m=read()[2]??'';return m===marker?digest:m===''?'':'conflict'},
    atomicBatch:()=>Sheets.Spreadsheets.batchUpdate({requests:[{updateCells:{
      start:{sheetId:book.getSheets()[0].getSheetId(),rowIndex:0,columnIndex:0},
      rows:[{values:[...ids,marker].map(stringValue=>({userEnteredValue:{stringValue}}))}],
      fields:'userEnteredValue'
    }}]},book.getId())
  }
  return advance(LockService.getScriptLock(),props,io,digest)
}
