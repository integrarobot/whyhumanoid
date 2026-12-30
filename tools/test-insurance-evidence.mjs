import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evidenceFiles} from './insurance-evidence.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const book=JSON.parse(read('./insurance-records.json'));
const study=JSON.parse(read('./insurance-research.json'));
const files=evidenceFiles(book,study);
const page=read('../insurance/index.html');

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
