// Component classification and component-robot relations on the static site (30 Nov 2026): the public snapshots carry
// public fields only, the views show the documented limits, and unknown stays apart from not applicable. Synthetic rows
// only; the real snapshots are checked by tools/export-component-links.mjs --check.
// Run: node --no-warnings --test tools/test-component-links.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLinks, committedProblems } from './export-component-links.mjs';
import { classificationHtml, componentRobotsSection, robotComponentsSection } from './components-view.mjs';

const cat = {
  hardware: [
    { component_id: 'CMP-TST-001', name: 'Example camera', group: 'Commercial', main_source_url: 'https://camera.example.com/product' },
    { component_id: 'CMP-TST-002', name: 'Example reducer', group: 'Commercial', main_source_url: 'https://reducer.example.com/product' },
    { component_id: 'CMP-TST-003', name: 'Example actuator', group: 'Commercial', main_source_url: 'https://actuator.example.com/product' },
  ],
  software: [],
  humanoids: [{ id: 7, Lab: 'Example Labs', Robot: 'Walker (in development)', lab: 'Example Labs', robot: 'Walker', slug: 'r-example-labs-walker-7' }],
};
const cls = (o) => ({ component_id: 'CMP-TST-002', product_type: 'reducer', transmission_mechanism: 'cycloidal', output_motion: 'rotary', transmission_stages: '["spur_gear","cycloidal"]', source_url: 'https://reducer.example.com/guide.pdf', source_locator: 'Operating principle', checked_at: '2026-11-30', ...o });
const rel = (o) => ({ relation_id: 'CRR-001', component_id: 'CMP-TST-001', robot_model_id: '7', robot_version: '', configuration_kind: 'research_custom', joint_or_subsystem: 'custom head', evidence_status: 'documented_use', transmission_mechanism: '', source_url: 'https://lab.example.org/project/', source_locator: 'Hardware', evidence_date: '', checked_at: '2026-11-30', limitations: 'One research robot.', ...o });

test('snapshots: classification at its public facets only; only published relations, with their sources and limits', () => {
  const out = buildLinks({ classification: [cls()], relations: [rel(), rel({ relation_id: 'CRR-002', evidence_status: 'unverified', limitations: 'unchecked lead' }), rel({ relation_id: 'CRR-003', evidence_status: 'internal', limitations: 'internal note' })], snapshot: '2026-11-30T12:00:00Z' }, cat);
  assert.deepEqual(out.classification.rows, [cls()]);
  const text = JSON.stringify(out);
  assert.match(text, /guide\.pdf/, 'classification sources are public');
  assert.doesNotMatch(text, /unchecked lead|internal note|CRR-002|CRR-003/, 'unverified and internal never leave the workbook');
  const r = out.relations.relations[0];
  assert.deepEqual([r.relation_id, r.component_id, r.robot_model_id, r.robot_version, r.joint_or_subsystem, r.robot_name, r.robot_path, r.component_path], ['CRR-001', 'CMP-TST-001', '7', null, 'custom head', 'Example Labs Walker', '/humanoids/example-labs-walker-7/', '/components/cmp-tst-001/']);
  assert.deepEqual(committedProblems(out.classification, out.relations, cat), []);
  // A paid field or an unpublished status in a committed file is caught.
  assert.match(committedProblems({ ...out.classification, rows: [{ ...out.classification.rows[0], private_note: 'internal' }] }, out.relations, cat).join(), /private_note is not public/);
  assert.match(committedProblems(out.classification, { ...out.relations, relations: [{ ...r, evidence_status: 'unverified' }] }, cat).join(), /status unverified/);
  // A classification of a product that is not published, or a relation to an unknown robot, stops the export.
  assert.throws(() => buildLinks({ classification: [cls({ component_id: 'CMP-TST-099' })], relations: [], snapshot: null }, cat), /no such product/);
  assert.throws(() => buildLinks({ classification: [], relations: [rel({ robot_model_id: '8' })], snapshot: null }, cat), /no robot 8/);
  assert.throws(() => buildLinks({ classification: [], relations: [rel({ source_url: 'https://camera.example.com/product', source_locator: 'Product page' })], snapshot: null }, cat), /own product or listing page/);
});

test('views: facets with labels, paid detail held back; the limits a source leaves open stay visible', () => {
  const out = buildLinks({ classification: [cls()], relations: [rel()], snapshot: '2026-11-30T12:00:00Z' }, cat);
  const cm = { classification: out.classification, relations: out.relations.relations, linkVocab: { ...out.classification.vocabulary, ...out.relations.vocabulary } };
  const html = classificationHtml(cm, { component_id: 'CMP-TST-002', product_type: 'reducer', transmission_mechanism: 'cycloidal', output_motion: 'rotary' });
  assert.match(html, /Reducer/);
  assert.match(html, /Cycloidal/);
  assert.match(html, /Rotary/);
  assert.doesNotMatch(html, /data subscription/);
  assert.match(html, /guide\.pdf/);
  assert.equal(classificationHtml(cm, {}), '', 'an unclassified product shows no classification, not an unknown one');
  const comp = componentRobotsSection(cm, 'CMP-TST-001');
  assert.match(comp, /Documented use in robots/);
  assert.match(comp, /href="\/humanoids\/example-labs-walker-7\/"/);
  assert.match(comp, /Robot version<\/dt><dd><span class="na">Not documented<\/span>/);
  assert.match(comp, /Evidence date<\/dt><dd><span class="na">Not documented<\/span>/);
  assert.match(comp, /One research robot\./);
  assert.match(comp, /Research team modification/);
  assert.match(componentRobotsSection(cm, 'CMP-TST-003'), /No linked robot record in this section\./);
  const robot = robotComponentsSection(cm, 7);
  assert.match(robot, /Documented components/);
  assert.match(robot, /href="\/components\/cmp-tst-001\/">Example camera<\/a>/);
  assert.equal(robotComponentsSection(cm, 8), '', 'a robot without a documented component gets no section');
  // Mechanism only: the technology, never a part.
  const mech = buildLinks({ classification: [], relations: [rel({ component_id: '', evidence_status: 'mechanism_only', transmission_mechanism: 'planetary_gear', configuration_kind: '' })], snapshot: null }, cat);
  const mcm = { relations: mech.relations.relations, linkVocab: { ...mech.classification.vocabulary, ...mech.relations.vocabulary } };
  assert.match(robotComponentsSection(mcm, 7), /Planetary gear <span class="dim">\(technology only, no part named\)<\/span>/);
});

test('ordered stages read in the vocabulary labels, keep their order and source, and leave unknown codes as recorded', () => {
  const linkVocab = { transmission_mechanism: [{ id: 'planetary_gear', label: 'Planetary gear' }, { id: 'spur_gear', label: 'Spur gear' }, { id: 'cycloidal', label: 'Cycloidal' }] };
  const r = { component_id: 'CMP-TST-002', product_type: 'reducer', transmission_mechanism: 'cycloidal', output_motion: 'rotary' };
  const html = (transmission_stages) => classificationHtml({ linkVocab, classification: { rows: [{ component_id: 'CMP-TST-002', transmission_stages, source_url: 'https://reducer.example.com/product', source_locator: 'Table 2', checked_at: '2026-12-15' }] } }, r);
  const shown = (v) => html(v).match(/Stages and source<\/dt><dd><span class="val">(.*?)<\/span>/)[1];
  assert.equal(shown('["planetary_gear"]'), 'Planetary gear');
  assert.equal(shown('["spur_gear","cycloidal"]'), 'Spur gear → Cycloidal');
  assert.equal(shown('["cycloidal","spur_gear"]'), 'Cycloidal → Spur gear');
  assert.equal(shown('["planetary_gear","planetary_gear"]'), 'Planetary gear → Planetary gear');
  assert.equal(shown('["spur_gear","new_drive"]'), 'Spur gear → new_drive', 'an unknown code gets no invented label');
  assert.equal(shown('not_applicable'), 'Not applicable');
  for (const v of [null, undefined, '', 'unknown']) assert.equal(shown(v), 'Not documented');
  assert.equal(shown('two stages'), 'two stages', 'a value that is not a list stays as recorded');
  assert.equal(shown('["<b>x</b>"]'), '&lt;b&gt;x&lt;/b&gt;');
  assert.equal(shown('<i>x</i>'), '&lt;i&gt;x&lt;/i&gt;');
  assert.match(html('["planetary_gear"]'), /<a href="https:\/\/reducer\.example\.com\/product" rel="noopener noreferrer">Source<\/a>, Table 2; checked 2026-12-15/);
});
