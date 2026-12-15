// The public Components guard accepts the real address of a cited source and still rejects prompt notes in prose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { privateNotes } from './components-prose.mjs';

const SOURCE = 'https://actuators.apps.grok.bot/';
const json = (sources) => JSON.stringify({ rows: [{ component_id: 'CMP-ACT-019', sources }] });

test('a cited source keeps its real address', () => {
  assert.deepEqual(privateNotes(json(`Discovery compilation (entry 1 of 181)\n${SOURCE}\nAccessed: 2026-12-15`)), []);
  assert.deepEqual(privateNotes(json(`Main source: ${SOURCE}`)), []);
});

test('the name in prose is still rejected, also next to an address', () => {
  for (const prose of ['Values suggested by Grok', `Grok compilation\n${SOURCE}`, `${SOURCE}\nGrok says 12 Nm`, `${SOURCE} (Grok)`, 'see actuators.apps.grok.bot', 'GROK: rated torque']) {
    assert.notDeepEqual(privateNotes(json(prose)), [], prose);
  }
});

test('the other prompt notes are still rejected, also next to an address', () => {
  for (const note of ['the query asked for tactile sensors', 'Check periodically for a new price', 'Manufacturer verified']) {
    assert.notDeepEqual(privateNotes(json(note)), [], note);
    assert.notDeepEqual(privateNotes(json(`${SOURCE}\n${note}`)), [], note);
  }
});

test('the published Components rows hold no prompt note', () => {
  for (const f of ['hardware', 'component-software']) {
    assert.deepEqual(privateNotes(readFileSync(new URL(`../data/preview/${f}.json`, import.meta.url), 'utf8')), [], f);
  }
});
