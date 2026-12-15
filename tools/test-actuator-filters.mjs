// Actuator filters of /components/ (15 Dec 2026): derived from the structured figures only, with explicit bands.
// Run: node --no-warnings --test tools/test-actuator-filters.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { componentsCore } from './export-components.mjs';
import { COMPONENT_CLASSES } from '../server/src/components/catalogue.js';

const W = componentsCore();
const URL_ = 'https://maker.example.com/a';
const spec = (metric, value, unit = '', conditions = '', rest = '') => `${metric} | ${value} | ${unit} | ${conditions} | ${URL_} | Table 1 | 2026-12-15${rest}`;
const actuator = (lines, o = {}) => ({ component_id: 'CMP-ACT-900', name: 'Example', family: 'Integrated rotary actuator', component_class: 'actuator', group: 'Commercial', technical_specifications: lines.join('\n'), ...o });

test('bands: each figure falls in one reviewed band, limits included in the lower one', () => {
  const f = (lines) => W.actuatorFacets(actuator(lines));
  assert.deepEqual(f([spec('gear_ratio', '12:1')]).ratio, ['r1']);
  assert.deepEqual(f([spec('gear_ratio', '38:3')]).ratio, ['r2']);
  assert.deepEqual(f([spec('gear_ratio', '48:1')]).ratio, ['r3']);
  assert.deepEqual(f([spec('peak_torque', '10', 'N·m')]).torque, ['t1']);
  assert.deepEqual(f([spec('peak_torque', '150.5', 'N·m')]).torque, ['t4']);
  assert.deepEqual(f([spec('mass', '0.9', 'kg')]).mass, ['m3']);
});

test('voltage: a rated value, alternatives or a stated range; a version name is never read as a number', () => {
  const v = (lines) => W.actuatorFacets(actuator(lines)).volt;
  assert.deepEqual(v([spec('operating_voltage', '48', 'V')]), ['v48']);
  assert.deepEqual(v([spec('operating_voltage', '24 / 48', 'V')]), ['v24', 'v48']);
  assert.deepEqual(v([spec('supply_voltage_range', '15 to 60', 'V')]), ['v24', 'v36', 'v48']);
  assert.deepEqual(v([spec('supply_voltage_range', '12 to 30 (GDS48)', 'V')]), ['v24']);
});

test('missing figures never match, and other families carry no actuator facet', () => {
  const none = W.actuatorFacets(actuator([]));
  assert.ok(Object.values(none).every((x) => x.length === 0));
  const reducer = W.actuatorFacets(actuator([spec('gear_ratio', '100:1'), spec('mass', '100', 'g')], { component_class: 'reducer', component_id: 'CMP-RED-900' }));
  assert.ok(Object.values(reducer).every((x) => x.length === 0));
  // A value kept in the notes (secondary compilation) does not feed a filter.
  assert.deepEqual(W.actuatorFacets(actuator([], { notes: 'peak torque 120 N·m; IP52' })).torque, []);
  assert.doesNotMatch(W.cardHtml({ ...actuator([]), component_class: 'reducer' }), /data-torque/);
  assert.match(W.cardHtml(actuator([spec('peak_torque', '22', 'N·m')])), /data-torque="t2"/);
});

test('interfaces: CAN covers CAN FD and CANopen; CAN FD, EtherCAT, RS485 and UART are their own options', () => {
  assert.deepEqual(W.interfacesOf('CAN FD; CANopen'), ['can', 'canfd']);
  assert.deepEqual(W.interfacesOf('EtherCAT; CAN'), ['can', 'ethercat']);
  assert.deepEqual(W.interfacesOf('CAN; RS485; UART'), ['can', 'rs485', 'uart']);
  assert.deepEqual(W.interfacesOf('USB 2.0'), ['usb']);
});

test('one vocabulary: the browser and the importer keep the same actuator metrics, every one with a label', () => {
  assert.deepEqual([...W.FAMILIES.actuator.metrics], [...COMPONENT_CLASSES.actuator.metrics]);
  for (const m of W.FAMILIES.actuator.metrics) assert.ok(W.METRIC_LABEL[m], m);
});

test('published actuators: every option shown on the page belongs to a published figure', () => {
  const rows = JSON.parse(readFileSync(new URL('../data/preview/hardware.json', import.meta.url), 'utf8')).rows.filter((r) => r.component_class === 'actuator');
  const known = new Map(W.ACTUATOR_FILTERS.map((f) => [f.key, new Set(f.options.map(([id]) => id))]));
  for (const r of rows) for (const [k, vs] of Object.entries(W.actuatorFacets(r))) for (const x of vs) assert.ok(known.get(k).has(x), `${r.component_id} ${k} ${x}`);
});
