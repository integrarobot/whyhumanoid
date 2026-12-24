// Capability relations against the published data, and their sections on Software, For agents and the agent guides
// (node --no-warnings --test tools/test-capabilities.mjs; in CI).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPERATIONS, checkParams, plan } from '../server/src/capabilities/service.js';
import { relationReport, readLive } from './capabilities.mjs';
import { capabilitiesGuide, readRelationFile, renderCapabilities, renderCapabilitiesAgents } from './capabilities-view.mjs';

const API = 'https://api.test';
const live = await readLive();
const profiles = new Set(live.software.profiles.map((p) => p.id));
const copy = () => structuredClone(readRelationFile());

test('the published relations are valid and every reference, page and record date holds', () => {
  assert.deepEqual(relationReport(readRelationFile(), live).problems, []);
});

test('a missing record, a missing page and a date the record does not give are problems; a changed record is a notice', () => {
  const gone = { ...live, other_robots: { ...live.other_robots, models: live.other_robots.models.filter((m) => m.model_id !== 'OR-M-BD-SPOT') } };
  assert.ok(relationReport(copy(), gone).problems.some((p) => p.includes('OR-M-BD-SPOT is not in the published data')));
  assert.ok(relationReport(copy(), live, { pageExists: () => false }).problems.some((p) => p.includes('no page for')));
  const wrong = copy();
  wrong.capabilities.find((c) => c.id === 'cap-stretch-container-unloading').claims.find((k) => k.id === 'clm-stretch-figure').as_of.date = '2025-09-18';
  assert.ok(relationReport(wrong, live).problems.some((p) => p.startsWith('clm-stretch-figure')));
  const stale = copy();
  stale.capabilities.find((c) => c.id === 'cap-spot-gemini-demo').refs[0].reviewed = '2026-01-01';
  const report = relationReport(stale, live);
  assert.deepEqual(report.problems, []);
  assert.ok(report.notices.some((n) => n.includes('cap-spot-gemini-demo') && n.includes('changed')));
});

test('Software section: every capability with its stage, sources, dates and unknowns; a planned profile is not linked', () => {
  const file = readRelationFile();
  const html = renderCapabilities(file, API, profiles);
  for (const c of file.capabilities) {
    assert.equal(html.split(`id="${c.id}"`).length, 2, c.id);
    assert.ok(html.includes(`op=get_capability_history&amp;capability=${c.id}`), c.id);
  }
  for (const t of file.tasks) assert.ok(html.includes(`op=assess_task_feasibility&amp;task=${t.id}`), t.id);
  for (const s of file.sources) assert.ok(html.includes(`href="${s.url}"`), s.id);
  const orbit = html.slice(html.indexOf('id="cap-orbit-agent-missions"'), html.indexOf('id="cap-spot-gemini-demo"'));
  for (const label of ['Documented actions', 'Documented observations', 'Permission and version', 'Not established']) assert.ok(orbit.includes(`<h5>${label}</h5>`), label);
  assert.ok(!html.includes('class="sw-pc"'), 'profile cards stay countable on their own');
  assert.ok(!html.includes('<script'));
  const without = renderCapabilities(file, API, new Set(['unitree-robotskills']));
  assert.ok(!without.includes('/software/model-hardware-standard/'));
  assert.ok(renderCapabilities(file, API, new Set(['unitree-robotskills', 'model-hardware-standard'])).includes('/software/model-hardware-standard/'));
});

test('Software section: one step on to the deployment report, beside the assessments and the agent link; the targets exist', () => {
  const file = readRelationFile();
  const html = renderCapabilities(file, API, profiles);
  assert.equal(html.split('Full assessment with requirements, offers and sources (JSON)</a>').length - 1, file.tasks.length);
  assert.ok(html.includes('<a href="/agents/#capabilities">Use this from your agent</a>'));
  assert.ok(html.includes('none establishes that a task is feasible at your site'));
  const report = readFileSync(new URL('../robot-deployment-report/index.html', import.meta.url), 'utf8');
  for (const [id, label] of [['example', 'See a deployment report example'], ['enquiry', 'Request a deployment report']]) {
    assert.equal(html.split(`<a href="/robot-deployment-report/#${id}">${label}</a>`).length, 2, label);
    assert.equal(report.split(`<section id="${id}"`).length, 2, `#${id} on the report page`);
  }
  // One note, between the assessment of the inspection task and the next task.
  assert.equal(html.split('id="capabilities-next"').length, 2);
  const note = html.indexOf('id="capabilities-next"'), next = html.indexOf('<section id="task-', html.indexOf('id="task-industrial-inspection-rounds-v1"'));
  assert.ok(html.indexOf('op=assess_task_feasibility&amp;task=task_industrial_inspection_rounds_v1') < note && note < next);
  // The example is named as fictional and as another task, so it is never read as evidence for the tasks above.
  assert.ok(html.includes('fictional packing company, Envases del Tajo, with illustrative figures and a palletising task'));
  assert.ok(report.includes('Envases del Tajo · Fictional company'));
});

test('text from the relation file is escaped', () => {
  const file = copy();
  file.capabilities[0].summary = 'A & B "quoted"';
  assert.ok(renderCapabilities(file, API, profiles).includes('A &amp; B &quot;quoted&quot;'));
});

test('For agents and the guides document every operation, and each linked example is an accepted request', () => {
  const file = readRelationFile();
  const page = renderCapabilitiesAgents(file, API);
  const guide = capabilitiesGuide('https://site.test', API);
  for (const op of Object.keys(OPERATIONS)) { assert.ok(page.includes(`<code>${op}</code>`), op); assert.ok(guide.includes(`\`${op}\``), op); }
  const urls = [...page.matchAll(/href="(https:\/\/api\.test\/v1\/capabilities\?[^"]+)"/g)].map((m) => new URL(m[1].replaceAll('&amp;', '&')));
  assert.equal(urls.length, 8);
  // MHS: the maker-level check and both forms of the entry, on the page and in the text guides.
  for (const query of ['op=check_agent_compatibility&interface=mhs&robot=Universal+Robots', 'op=find_capabilities&interface=mhs', 'op=find_capabilities&interface=mhs&detail=full']) {
    assert.ok(urls.some((u) => u.search === `?${query}`), query);
    assert.ok(guide.includes(`${API}/v1/capabilities?${query}\n`), query);
  }
  for (const text of [page, guide]) assert.ok(text.includes('detail=full') && text.includes('model_not_identified_by_source'));
  for (const u of urls) {
    const { op, ...params } = Object.fromEntries(u.searchParams);
    assert.doesNotThrow(() => { checkParams(op, params); plan(file, op, params); }, u.href);
  }
});
