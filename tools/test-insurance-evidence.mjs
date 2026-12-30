import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {evidenceFiles} from './insurance-evidence.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const book=JSON.parse(read('./insurance-records.json'));
const study=JSON.parse(read('./insurance-research.json'));
const files=evidenceFiles(book,study);
const page=read('../insurance/index.html');

// A cited edition is immutable. A future study may link a newer archive without rewriting this one.
test('the 30 Dec 2026 data edition preserves the 13 public downloads and guide',()=>{
  const file='robot-insurance-data-2026-12-30-v4.zip';
  const data=readFileSync(new URL('../insurance/'+file,import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex'),'c6019e697dabc93d4326912e8012b46ce2400ea0fe88abfe4a4334095ddca3fa');
  assert.equal(data.readUInt32LE(data.length-22),0x06054b50);
  assert.equal(data.readUInt16LE(data.length-12),14);
  assert(data.includes(Buffer.from('README.md')));
  assert.equal(page.split('id="mk-archive"').length,2);
  const match=page.match(/id="mk-archive" href="\.\/([a-z0-9-]+\.zip)" download/);
  assert(match);
  const archive=readFileSync(new URL('../insurance/'+match[1],import.meta.url));
  assert(archive.length>0);
  if(match[1]===file)assert(page.includes('30 Dec 2026 edition · 105 KB · 12 CSV files, the model in JSON and a reading guide'));
});

test('each public CSV is built from the same directory, with distinct units of observation',()=>{
  const counts={
    'coverage.csv':book.records.length,
    'claims-incidents.csv':study.events.length,
    'history.csv':study.histories.reduce((s,h)=>s+h.steps.length,0),
    'risks.csv':study.scenarios.length,
    'adoption.csv':book.models.length,
    'fleet-activity.csv':5,
    'drone-prices.csv':38
  };
  assert.deepEqual(files.map(f=>f.file),Object.keys(counts));
  for(const {file,count,csv} of files){
    assert.equal(count,counts[file]);
    assert.equal(csv,read('../insurance/'+file));
    assert.equal(csv.trimEnd().split('\n').length,count+1);
    assert(page.includes('href="./'+file+'" download'));
    assert(!/undefined|\bnull\b|\bNaN\b|@|gmail|private\/|output[s]?\//i.test(csv));
  }
  for(const event of study.events){
    const row=files[1].csv.split('\n').find(line=>line.startsWith('"'+event.id+'",'));
    assert(row.includes('#case-'+event.id));
    if(event.settlement)assert(row.includes('"'+event.settlement.amount+'","'+event.settlement.currency+'"'));
    if(event.ruling)assert(row.includes('"'+event.ruling.awarded+'"'));
    for(const ref of event.refs)assert(row.includes(study.sources[ref].url));
  }
});

test('protected fields never enter public downloads and formula-like text fails the build',()=>{
  const clone=structuredClone(book),other=structuredClone(study);
  clone.records[0].operatorEmail='example@invalid.example';
  other.events[0].hiddenData='test-only';
  other.histories[0].serial='test-only';
  other.scenarios[0].userNotes='test-only';
  assert.deepEqual(evidenceFiles(clone,other),files);
  for(const bad of ['=1+1','+1','-1','  @example','\tbogus','line\nbreak','example@invalid.example','https://invalid.example/?token=0']){
    clone.records[0].scope=bad;
    assert.throws(()=>evidenceFiles(clone,other));
  }
  clone.records[0].scope='The guide says "repair", subject to limits.';
  assert(evidenceFiles(clone,other)[0].csv.includes('"The guide says ""repair"", subject to limits."'));
});
