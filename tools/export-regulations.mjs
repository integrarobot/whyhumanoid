// Reviewed, public projection of the optional Robot CE Evidence tab. Never publish the workbook.
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { REG_REGISTER, REG_FRAMEWORKS, regulationsModel, SITE_ORIGIN, STATUS_NOTES } from './regulations.mjs';

const file = path => new URL('../' + path, import.meta.url);
const read = path => JSON.parse(readFileSync(file(path), 'utf8'));
const header = 'ROBOT ID|MAKER|ROBOT|PROFILE|CE EVIDENCE|TYPE SCOPE|FINDING|REQUEST|PHYSICAL MARK|SHARED TASK|REVIEWED AT|SOURCE 1|URL 1|SOURCE 2|URL 2|SOURCE 3|URL 3'.split('|');
const keys = ['id','maker','robot','profile','status','variant','evidence','request','physical_mark','shared_task','reviewed'];

function fromSheet(path) {
  const [columns, ...rows] = JSON.parse(readFileSync(path, 'utf8'))['Robot CE Evidence'];
  assert.deepEqual(columns, header);
  return rows.filter(row => row.some(Boolean)).map(row => {
    assert(row.length <= header.length);
    const rec = Object.fromEntries(keys.map((k,i) => [k,i ? String(row[i] ?? '').trim() : Number(row[i])]));
    rec.sources = {};
    for (let i=11; i<header.length; i+=2) {
      if (!row[i] && !row[i+1]) continue;
      assert(row[i] && row[i+1] && !Object.hasOwn(rec.sources,row[i]), 'Expected a unique source label and URL');
      rec.sources[row[i]] = row[i+1];
    }
    return rec;
  });
}
const [source, extra] = process.argv.slice(2);
assert(source && !extra, 'Use --check or a private JSON workbook export');
const check = source === '--check';
const register = check ? read(REG_REGISTER) : fromSheet(source);
const frameworks = read(REG_FRAMEWORKS);
const robots = new Map(read('data/humanoids-catalogue.json').records.map(r => [r.id, r]));
const idToPath = new Map(Object.entries(read('data/pages.json').robots));
const model = regulationsModel({register, frameworks, idToPath, knownPaths:new Set(idToPath.values())});
assert.deepEqual(model.problems, []);
assert(register.length && model.records.length === register.length && frameworks.length);
for (const row of register) {
  assert.deepEqual(Object.keys(row).sort(), [...keys, 'sources'].sort());
  const robot = robots.get(row.id);
  assert(robot && robot.Lab === row.maker && robot.Robot === row.robot, 'Check robot identity for '+row.id);
  assert.equal(row.profile,SITE_ORIGIN+idToPath.get(String(row.id)));
  assert(Object.hasOwn(STATUS_NOTES,row.status), 'Review CE label wording before adding a new status');
  assert(keys.slice(1).every(k => typeof row[k] === 'string' && row[k].trim()));
  assert(Object.keys(row.sources).length || row.status === 'Review incomplete' || row.status === 'Variant unresolved');
}
for (const row of frameworks) assert.deepEqual(Object.keys(row).sort(), ['no','title','kind','market','environments','question','origin','source'].sort());
if (!check) {
  const prior = read(REG_REGISTER);
  const ids = new Set(register.map(r=>r.id));
  assert(prior.every(r=>ids.has(r.id)), 'Refusing to drop a reviewed model on refresh');
  writeFileSync(file(REG_REGISTER),JSON.stringify(register,null,2)+'\n');
}
console.log('Regulations:',register.length,'profiles and',frameworks.length,'references');
