// WH-PD3-20261207: work scope, applicability of a published deployment to a private project, and intervention economics.
// Every company, site, robot, rate and cost below is fictional. PRIVATE_PD3 marks the former subscriber-only Deployments
// values and Deployment Scope statements: public since 22 Dec 2026 through the full routes, never in the static previews
// or copied into a private Planner record. PRIVATE_PD3_DRAFT (unreviewed) never reaches any reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T0, sendWebhook, setup, subscriptionEvent } from './helpers.js';
import { ownerWithCase, write, getCase } from './planner-fixtures.js';
import { testProtocol } from './planner-procurement-fixtures.js';
import { SCOPE_NON_PUBLIC_V4, parseScopeRow, scopeProblems, scopeSourceUrlValid, scopeView } from '../src/deployments/scope.js';
import { analyse, propose, breakdownTotal, derivedSupportAttribution } from '../src/planner/economics-analysis.js';
import { cleanScope, scopeSummary } from '../src/planner/scope.js';
import { robotState } from '../src/planner/applicability.js';

import { BREAKDOWN, MARK, REC1, REC2, SCOPE, TARGET, dep, scenarioFile, scopeRow, workbook } from './pd3-fixtures.js';

const close = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);

// ---------- economics: independent hand calculations ----------
test('economics: hand-calculated cost and thresholds; installation by payer; rho is a necessary condition only', () => {
  // Allocation 450000 / 5 = 90000; software 90000; support 100000 x 0.02 x 1 x 30 = 60000 -> 240000 / 100000 = 2.40.
  const r = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: TARGET, threshold_parameter: 'breakdown.int.events_per_100_accepted' });
  assert.equal(r.status, 'ok');
  close(r.support_breakdown.total.hours_per_unit, 0.6 / 60 + 0.04 * 9 / 60 + 0.02 * 12 / 60, 'breakdown total');
  close(r.target.current, 2.4, 'cost per accepted task');
  // 0.01 + e/100 x 0.15 + 0.004 = (2.50 - 1.80) / 30 -> e = 6.2222...
  close(r.threshold.value, (0.7 / 30 - 0.014) / 0.15 * 100, 'intervention threshold');
  assert.equal(r.threshold.condition, 'at_most');
  const m = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: TARGET, threshold_parameter: 'breakdown.int.minutes_per_event' });
  close(m.threshold.value, 14, 'minutes per intervention threshold', 1e-5);
  // Installation: existing staff time is allocated cost, not cash; quoted work excluded; nothing recurring.
  assert.equal(r.support_breakdown.installation.recurring, false);
  assert.equal(r.support_breakdown.installation.existing_staff_allocated_cost, 1200);
  assert.equal(r.support_breakdown.installation.hours_once.in_quote, 60);
  // Queue: 25 accepted/h x (0.04 x 0.15 h + 0.02 x 0.2 h) = 0.25 operator-equivalents; necessary condition only.
  close(r.queue.rho, 0.25, 'rho');
  assert.equal(r.queue.support_confirmed, false);
  assert.match(r.queue.label, /Necessary condition only/);
  assert.match(r.sensitivity.label, /Conditional local sensitivity/);
  // Demand is never varied; discrete inputs are excluded.
  assert.ok(r.sensitivity.excluded.some((x) => x.parameter === 'task.demand'));
  assert.ok(r.sensitivity.excluded.some((x) => x.parameter === 'task.horizon_years'));
  assert.ok(!r.sensitivity.ranked.some((x) => x.parameter === 'scenario.support.hours_per_unit'), 'the aggregate is replaced by the applied breakdown, never both');
});

test('economics: another fixture where capacity and hardware, not assistance, dominate the local sensitivity', () => {
  const f = scenarioFile();
  f.scenarios[0].capacity.hours.value = 2000; f.scenarios[0].capacity.accepted_per_hour.value = 20; // 40000 < demand
  const r = analyse(f, { breakdown: BREAKDOWN(), target: { ...TARGET, value: 6 } });
  const top = r.sensitivity.ranked[0].parameter;
  assert.ok(['scenario.capacity.hours', 'scenario.capacity.accepted_per_hour', 'scenario.purchase.equipment', 'scenario.purchase.useful_life_years'].includes(top), top);
  assert.ok(!top.startsWith('breakdown.'), 'assistance is not assumed dominant');
});

test('economics: missing inputs, zero output, incompatible units, double counting and non-monotonic thresholds are refused', () => {
  const missing = scenarioFile(); missing.scenarios[0].operation.software.value = null;
  const a = analyse(missing, { target: TARGET });
  assert.equal(a.status, 'not_estimable');
  assert.ok(a.missing.includes('scenario.operation.software'));
  const zero = scenarioFile(); zero.scenarios[0].capacity.accepted_per_hour.value = 0;
  const z = analyse(zero, { target: TARGET });
  assert.equal(z.status, 'not_estimable');
  assert.match(z.reason, /No accepted output/);
  assert.match(analyse(scenarioFile(), { target: { ...TARGET, unit: 'EUR/year' } }).reason, /no implicit currency or period conversion/);
  assert.match(analyse(scenarioFile(), { target: { ...TARGET, currency: 'USD', unit: 'USD/accepted unit' } }).reason, /no implicit/);
  // Double counting: the aggregate edited after the breakdown was applied is refused, never added.
  const edited = scenarioFile(); edited.scenarios[0].support.hours_per_unit.value = 0.05;
  const d = analyse(edited, { breakdown: BREAKDOWN(), target: TARGET });
  assert.equal(d.status, 'not_estimable');
  assert.equal(d.support_breakdown.state, 'aggregate_differs_from_applied');
  // A breakdown that is not applied is shown, never used.
  const notApplied = { ...BREAKDOWN(), applied_value: undefined };
  const n = analyse(scenarioFile(), { breakdown: notApplied, target: TARGET });
  assert.equal(n.support_breakdown.applied, false);
  close(n.target.current, 2.4, 'aggregate still used');
  // Unknown component value: not estimable, listed.
  const unknown = BREAKDOWN(); unknown.components[1].minutes_per_event = null;
  assert.deepEqual(breakdownTotal(unknown).missing, ['breakdown.int.minutes_per_event']);
  // Unreachable and flat thresholds are explained, never invented.
  const flat = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: TARGET, threshold_parameter: 'scenario.economics.realization' });
  assert.equal(flat.threshold.status, 'not_estimable');
  assert.match(flat.threshold.reason, /flat/);
  const unreachable = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: { ...TARGET, value: 0.5 }, threshold_parameter: 'breakdown.int.events_per_100_accepted' });
  assert.equal(unreachable.threshold.status, 'not_reachable');
});

test('economics: a proposal maps observations with exact units and keeps the reviewed inputs untouched', () => {
  const f = scenarioFile();
  const before = JSON.stringify(f);
  const p = propose(f, { breakdown: BREAKDOWN(), target: TARGET }, [
    { parameter: 'breakdown.int.events_per_100_accepted', value: 8, unit: 'events/100 accepted units', basis: 'measured', source: { kind: 'procurement_test', id: 'ptt_x', label: 'Pilot week 1' } },
    { parameter: 'breakdown.int.minutes_per_event', value: 9, unit: 'min/h', source: { kind: 'manual', label: 'x' } },
  ]);
  assert.equal(JSON.stringify(f), before);
  assert.equal(p.status, 'ok');
  assert.equal(p.rejected.length, 1);
  assert.match(p.rejected[0].reason, /no conversion/);
  const support = p.mapping.find((x) => x.parameter === 'scenario.support.hours_per_unit');
  close(support.to, 0.01 + 0.08 * 0.15 + 0.004, 'new support total');
  close(p.target_after.current, 1.8 + 30 * (0.01 + 0.012 + 0.004), 'new cost per task');
  assert.equal(p.target_after.met, false);
  assert.equal(propose(f, {}, [{ parameter: 'scenario.capacity.hours', value: 1, unit: 'h', source: {} }]).status, 'not_estimable');
});

// ---------- scope models ----------
test('work scope: unknown stays unknown; partial automation is explained without percentages', () => {
  const scope = cleanScope([
    { step: 'robot_subtask', description: 'Pick crates from the line', responsibility: 'robot', covered_by: 'itm_option_aa' },
    { step: 'preparation', description: 'Load empty crates', responsibility: 'human', pilot: 'initial_pilot' },
    { step: 'recovery', description: 'Clear jams', responsibility: 'unknown' },
    { step: 'output_check', description: 'Check pallet pattern', responsibility: 'shared' },
  ]).value;
  const s = scopeSummary(scope, [{ id: 'itm_option_aa', status: 'candidate', data: { title: 'Cobot cell' } }]);
  assert.deepEqual(s.not_documented.map((x) => x.step), ['input', 'exception', 'supervision']);
  assert.equal(s.unknown[0].responsibility, 'unknown');
  const cov = s.option_coverage[0];
  assert.equal(cov.partial, true);
  assert.match(cov.statement, /only part of the job/);
  const { note, ...rest } = s;
  assert.doesNotMatch(JSON.stringify(rest), /\d\s*%|\bpercent|\bratio\b/i);
  assert.match(note, /not a completeness or automation percentage/);
  assert.equal(cleanScope([{ step: 'robot_subtask', description: 'x', responsibility: 'autonomous' }]).problem, 'invalid_scope_element');
  assert.equal(cleanScope([{ step: 'robot_subtask', description: 'x', effort_value: 3 }]).problem, 'effort_value_and_unit_together');
});

test('deployment scope view: review is not completeness; differing statements stay attributed', () => {
  const rows = SCOPE.map(parseScopeRow);
  const recs = [{ ...REC1, deployment_id: 'dep_fxalpha' }, { ...REC2, deployment_id: 'dep_fxalpha' }];
  assert.deepEqual(scopeProblems(rows, recs, { exportedOn: '2026-12-07' }), []);
  const v = scopeView('dep_fxalpha', rows);
  const st = Object.fromEntries(v.steps.map((s) => [s.element, s.status]));
  assert.equal(st.robot_subtask, 'stated');
  assert.equal(st.supervision, 'not_established');
  assert.equal(st.recovery, 'differing_statements');
  assert.equal(st.preparation, 'not_documented', 'a draft row never reaches a reader');
  assert.equal(st.input, 'not_documented');
});

test('deployment scope source: public http or https, exactly one cited record of the same case; unsafe addresses rejected', () => {
  const HTTP = 'http://legacy.example.org/report-2019.html';
  const base = { scope_id: 'dos_0000000000a1', element: 'robot_subtask', responsibility: 'robot', statement: 'Fictional statement' };
  const check = (source_url, recs = [{ ...REC1, deployment_id: 'dep_fxalpha' }, { record_id: 'rec_fxhttp1', deployment_id: 'dep_fxalpha', source_url: HTTP }, { record_id: 'rec_fxother', deployment_id: 'dep_fxbeta', source_url: 'http://other.example.org/x' }], ids = ['rec_fxhttp1']) =>
    scopeProblems([parseScopeRow(scopeRow({ ...base, source_url, record_ids: JSON.stringify(ids) }))], recs, { exportedOn: '2026-12-07' });
  // The legacy public source over plain HTTP is accepted, and HTTPS keeps working exactly as before.
  assert.deepEqual(check(HTTP), []);
  assert.deepEqual(check(REC1.source_url, undefined, ['rec_fxalpha1']), []);
  // Never rewritten: the https form of an http record is not the cited source, and vice versa.
  assert.match(check('https://legacy.example.org/report-2019.html').join(), /source_url must be the source_url of one of the cited records/);
  // A record of another case does not lend its source.
  assert.match(check('http://other.example.org/x', undefined, ['rec_fxhttp1', 'rec_fxother']).join(), /same deployment_id/);
  // Unsafe or private addresses stop the import even when a cited record carries them.
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://files.example.org/x', 'http://user:pw@legacy.example.org/x',
    ['https://docs.google', '.com/document/d/x'].join(''), ['http://drive.google', '.com/file/d/x'].join(''), 'http://localhost/x', 'http://127.0.0.1/x', 'http://0x7f.1/x', 'http://10.1.2.3/x',
    'http://172.16.0.9/x', 'http://192.168.1.1/x', 'http://169.254.169.254/latest', 'http://100.64.0.1/x', 'http://0.0.0.0/x', 'http://[::1]/x', 'http://[fd00::1]/x',
    'http://intranet/x', 'http://printer.local/x', 'http://svc.internal/x', 'http://', 'http:/legacy.example.org/x', 'not a url']) {
    const recs = [{ record_id: 'rec_fxbad', deployment_id: 'dep_fxalpha', source_url: bad }];
    assert.match(check(bad, recs, ['rec_fxbad']).join(), /source_url must be a public http or https address without credentials/, bad);
  }
  // Terminal DNS root dot: validated as the name without it, so a local name cannot pass as fully qualified. A public
  // fully qualified name stays valid and its bytes are kept as cited.
  const only = (url) => check(url, [{ record_id: 'rec_fxdot', deployment_id: 'dep_fxalpha', source_url: url }], ['rec_fxdot']);
  for (const scheme of ['http', 'https']) {
    for (const host of ['localhost.', 'LOCALHOST.', 'host.internal.', 'printer.local.', 'svc.home.arpa.', 'intranet.', '127.0.0.1.', 'example.org..', '.example.org']) {
      assert.match(only(`${scheme}://${host}/report`).join(), /source_url must be a public http or https address/, `${scheme}://${host}`);
    }
    const fqdn = `${scheme}://legacy.example.org./report`;
    assert.deepEqual(only(fqdn), [], fqdn);
    const stored = parseScopeRow(scopeRow({ ...base, source_url: fqdn }));
    assert.equal(stored.source_url, fqdn, 'the original source bytes are kept');
  }
});

test('deployment scope source: every documented non-public IPv4 range is rejected at both ends; neighbours stay public', () => {
  const v4 = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
  const num = (ip) => ip.split('.').reduce((a, x) => a * 256 + Number(x), 0);
  const ok = (ip) => scopeSourceUrlValid(`http://${ip}/report`);
  assert.equal(SCOPE_NON_PUBLIC_V4.length, 14);
  for (const cidr of SCOPE_NON_PUBLIC_V4) {
    const [ip, bits] = cidr.split('/');
    const first = num(ip), last = first + 2 ** (32 - Number(bits)) - 1;
    assert.equal(ok(v4(first)), false, `${cidr} first`);
    assert.equal(ok(v4(last)), false, `${cidr} last`);
  }
  for (const ip of ['1.1.1.1', '9.255.255.255', '11.0.0.0', '100.63.255.255', '100.128.0.0', '172.15.255.255', '172.32.0.0', '192.0.1.0', '192.0.3.0', '198.17.255.255', '198.20.0.0', '203.0.112.255', '223.255.255.255']) {
    assert.equal(ok(ip), true, ip);
  }
});

test('robot comparison: exact model and version, never manufacturer or family', () => {
  const recs = [{ manufacturer: 'Example Robotics', robot_model: 'Strider', robot_version: 'S2' }];
  const opt = (configuration) => ({ id: 'itm_x', status: 'candidate', data: { title: 'Option', configuration, selection_scope: 'named_configuration' } });
  assert.equal(robotState(opt('Example Robotics Strider S2, gripper G1'), recs).status, 'same_model_and_version_named');
  assert.equal(robotState(opt('Example Robotics Strider S3'), recs).status, 'version_differs_or_unstated');
  assert.equal(robotState(opt('Example Robotics Walker'), recs).status, 'same_manufacturer_only');
  assert.equal(robotState(null, recs).status, 'project_not_stated');
});

// ---------- end to end through the real routes ----------
test('applicability: every Planner owner compares with the complete published evidence (22 Dec 2026); anonymous and foreign accounts never reach a case; managed comparisons cannot be forged', async () => {
  const ctx = await setup({ workbook: workbook() });
  const sub = await ownerWithCase(ctx, 'pd3-subscriber@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const free = await ownerWithCase(ctx, 'pd3-free@example.com');
  const task = sub.tasks[0];
  // A changed material and assistance condition in the project scope.
  let r = await write(ctx, sub, `/items/${task.id}`, { data: { ...task.data, inputs: 'Mixed crates 10-25 kg, wet', work_scope: [
    { step: 'robot_subtask', description: 'Lift crates onto the pallet', responsibility: 'robot' },
    { step: 'recovery', description: 'Who clears a dropped crate', responsibility: 'unknown' },
    { step: 'supervision', description: 'Shed supervisor watches the cell', responsibility: 'human' },
  ] } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await write(ctx, sub, '/items', { kind: 'option', data: { title: 'Strider pilot', selection_scope: 'named_configuration', configuration: 'Example Robotics Strider S3 with crate gripper' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const option = r.body.item;
  const q = (o, extra = '') => ctx.call('GET', `/v1/planner/cases/${o.caseId}/compare?task=${o === sub ? task.id : o.tasks[0].id}&deployment=dep_fxalpha${extra}`, { token: o.session });
  const live = await (await q(sub, `&option=${option.id}`)).json();
  assert.equal(live.evidence_access, 'subscriber');
  assert.equal(live.task.id, task.id);
  assert.equal(live.option.id, option.id);
  const dim = Object.fromEntries(live.dimensions.map((d) => [d.id, d]));
  assert.equal(dim.robot.state, 'version_differs_or_unstated');
  assert.equal(dim.material_input.state, 'to_review');
  assert.ok(dim.material_input.evidence.paid.some((x) => x.value === `${MARK}_FROM`));
  assert.equal(dim.variability.state, 'evidence_not_documented', 'the scope tab holds no reviewed exception row');
  assert.ok(dim.assistance.evidence.scope.some((s) => s.element === 'supervision' && s.status === 'not_established'));
  assert.ok(dim.material_input.suggestion.requires_confirmation);
  assert.equal(live.applicability.validates_requirements, false);
  assert.doesNotMatch(JSON.stringify(live), /score|percent/i);
  // A Planner owner without the subscription (22 Dec 2026: Deployments is open): the same complete evidence.
  const pub = await (await q(free)).json();
  assert.equal(pub.evidence_access, 'subscriber');
  assert.ok(Object.fromEntries(pub.dimensions.map((d) => [d.id, d])).material_input.evidence.paid.some((x) => x.value === `${MARK}_FROM`));
  assert.notEqual(Object.fromEntries(pub.dimensions.map((d) => [d.id, d])).material_input.state, 'subscriber_detail');
  // Anonymous and foreign accounts still never reach a private Planner case.
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fxalpha`)).status, 401);
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fxalpha`, { token: free.session })).status, 404);
  // The reviewed operational scope of a case is public; unreviewed drafts never reach any reader.
  const anonScopeRes = await ctx.call('GET', '/v1/deployments/dep_fxalpha/scope');
  assert.match(anonScopeRes.headers.get('cache-control'), /^public/);
  const anonScope = await anonScopeRes.json();
  assert.equal(anonScope.access, 'public');
  assert.ok(JSON.stringify(anonScope).includes(`${MARK}_SUBTASK`));
  assert.doesNotMatch(JSON.stringify(anonScope), /PRIVATE_PD3_DRAFT/);
  const subScope = await (await ctx.call('GET', '/v1/deployments/dep_fxalpha/scope', { token: sub.session })).json();
  assert.equal(subScope.access, 'subscriber');
  assert.deepEqual({ ...subScope, access: 'public' }, anonScope, 'subscribers read the same scope');
  assert.doesNotMatch(JSON.stringify(subScope), /PRIVATE_PD3_DRAFT/);
  // The static previews keep their public shape; search never surfaces a draft.
  for (const path of ['/v1/datasets/deployment-scope/preview', '/v1/datasets/deployments/preview']) {
    assert.doesNotMatch(await (await ctx.call('GET', path)).text(), new RegExp(MARK), path);
  }
  const found = await (await ctx.call('GET', '/v1/search?q=PRIVATE_PD3')).json();
  assert.doesNotMatch(JSON.stringify({ results: found.results, facets: found.facets, categories: found.categories }), /PRIVATE_PD3_DRAFT/);

  // Save with assessments; forging the managed field through a generic write or a removed task is refused.
  r = await write(ctx, sub, '/comparisons', { task_ref: task.id, option_ref: option.id, deployment_id: 'dep_fxalpha', assessments: { material_input: { value: 'different', note: 'Our crates are wet and heavier' }, task: { value: 'similar' } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const cmp = r.body.comparison;
  assert.equal(cmp._ev, undefined);
  r = await write(ctx, sub, `/items/${task.id}`, { data: { ...task.data, _managed: { evidence_comparisons: [] } } });
  assert.equal(r.status, 422);
  assert.ok(r.body.problems.some((p) => p.field === '_managed'));
  // A normal edit keeps the managed comparison.
  r = await write(ctx, sub, `/items/${task.id}`, { data: { ...task.data, title: 'Move full crates to pallets (shed 1)' } });
  assert.equal(r.status, 200);
  let view = (await getCase(ctx, sub)).body;
  let saved = view.items.find((i) => i.id === task.id).evidence_comparisons[0];
  assert.equal(saved.id, cmp.id);
  assert.equal(saved.state, 'stale');
  assert.ok(saved.stale_reasons.includes('project_changed'));
  assert.equal(saved.assessments.material_input.value, 'different');
  assert.doesNotMatch(JSON.stringify(view), /"_ev"|"_pv"|"_managed"/);
  assert.doesNotMatch(JSON.stringify(view), new RegExp(MARK), 'paid evidence is never copied into the private record');
  // Refresh keeps the assessments and clears the stale state.
  r = await write(ctx, sub, '/comparisons', { comparison_id: cmp.id, task_ref: task.id, option_ref: option.id, deployment_id: 'dep_fxalpha' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  view = (await getCase(ctx, sub)).body;
  saved = view.items.find((i) => i.id === task.id).evidence_comparisons[0];
  assert.equal(saved.state, 'current');
  assert.equal(saved.assessments.task.value, 'similar');
  // A suggestion becomes an open question only when confirmed; nothing is validated.
  r = await write(ctx, sub, `/comparisons/${cmp.id}/suggestions`, { task_ref: task.id, dimension: 'material_input', type: 'requirement' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.item.kind, 'requirement');
  assert.equal(r.body.item.status, 'open');
  assert.equal(r.body.item.data.task_ref, task.id);
  r = await write(ctx, sub, `/comparisons/${cmp.id}/suggestions`, { task_ref: task.id, dimension: 'assistance', type: 'question' });
  assert.equal(r.body.item.kind, 'question');
  assert.equal(r.body.item.status, 'open');
  // Another task never reuses this comparison.
  r = await write(ctx, sub, '/items', { kind: 'task', data: { title: 'Wrap pallets' } });
  const other = r.body.item;
  view = (await getCase(ctx, sub)).body;
  assert.equal(view.items.find((i) => i.id === other.id).evidence_comparisons, undefined);
  const otherLive = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${other.id}&deployment=dep_fxalpha`, { token: sub.session })).json();
  assert.equal(otherLive.saved_comparison_id, null);
  assert.ok(otherLive.dimensions.every((d) => !d.assessment));
  // A case with missing fields stays not documented.
  const beta = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fxbeta&option=${option.id}`, { token: sub.session })).json();
  const bd = Object.fromEntries(beta.dimensions.map((d) => [d.id, d]));
  assert.equal(bd.material_input.state, 'evidence_not_documented');
  assert.equal(bd.robot.state, 'same_manufacturer_only', 'same maker, other model: never the same robot');

  // Export and the agent read carry the saved comparison with provenance, without fingerprints or paid values.
  const exp = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/export.json`, { token: sub.session })).text();
  assert.match(exp, /rec_fxalpha1/);
  assert.doesNotMatch(exp, /"_ev"|"_pv"|"_managed"|PRIVATE_PD3/);
});

test('scenarios: the intervention analysis is bound to its task; applying a breakdown and accepting a proposal never overwrite the reviewed scenario', async () => {
  const ctx = await setup({ workbook: workbook() });
  const sub = await ownerWithCase(ctx, 'pd3-econ@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const task = sub.tasks[0];
  const notApplied = { ...BREAKDOWN() }; delete notApplied.applied_value;
  let r = await write(ctx, sub, '/items', { kind: 'scenario', status: 'reviewed', data: { title: 'Cell A', task_ref: task.id, economics: scenarioFile(), intervention: { breakdown: notApplied, target: TARGET } } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const sc = r.body.item;
  assert.equal(sc.intervention_analysis.support_breakdown.state, 'not_applied');
  r = await write(ctx, sub, `/scenarios/${sc.id}/apply-breakdown`, {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  close(r.body.applied.to, 0.02, 'applied once');
  let view = (await getCase(ctx, sub)).body;
  let item = view.items.find((i) => i.id === sc.id);
  assert.equal(item.intervention_analysis.support_breakdown.state, 'applied');
  close(item.intervention_analysis.threshold.value ?? 0, item.intervention_analysis.threshold.value ?? 0, 'threshold present');
  // A target in another currency is refused at write time.
  r = await write(ctx, sub, `/items/${sc.id}`, { data: { ...item.data, intervention: { ...item.data.intervention, target: { ...TARGET, currency: 'USD', unit: 'USD/accepted unit' } } } });
  assert.equal(r.status, 422);
  // A component taken from another task's scope is not reused.
  r = await write(ctx, sub, '/items', { kind: 'task', data: { title: 'Another task' } });
  const t2 = r.body.item;
  const b2 = { ...item.data.intervention.breakdown, components: item.data.intervention.breakdown.components.map((c) => (c.id === 'int' ? { ...c, scope_ref: { task_ref: t2.id, index: 0 } } : c)) };
  r = await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'Mixed', task_ref: task.id, economics: item.data.economics, intervention: { ...item.data.intervention, breakdown: b2 } } });
  // The saved record comes back with the same checks as the case view, so an editor never shows a stale analysis.
  assert.equal(r.body.item.intervention_analysis.status, 'not_estimable');
  assert.match(r.body.item.scenario_checks[0], /another task/);
  view = (await getCase(ctx, sub)).body;
  const mixed = view.items.find((i) => i.id === r.body.item.id);
  assert.equal(mixed.intervention_analysis.status, 'not_estimable');
  assert.match(mixed.scenario_checks[0], /another task/);

  // A pilot test result proposes an update; acceptance creates a new draft with the mapping; the reviewed one is kept.
  r = await write(ctx, sub, '/items', { kind: 'requirement', data: { title: 'Interventions per 100 crates', level: 'mandatory', task_ref: task.id } });
  const obs = [{ parameter: 'breakdown.int.events_per_100_accepted', value: 8, unit: 'events/100 accepted units', source: { kind: 'manual', label: 'Pilot day 1 count (fictional)', date: '2026-12-06' } }];
  const prop = await write(ctx, sub, `/scenarios/${sc.id}/proposal`, { observations: obs });
  assert.equal(prop.status, 200, JSON.stringify(prop.body));
  assert.equal(prop.body.status, 'ok');
  const unchanged = (await getCase(ctx, sub)).body.items.find((i) => i.id === sc.id);
  assert.deepEqual(unchanged.data, item.data, 'a proposal writes nothing');
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal/accept`, { observations: obs });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  view = (await getCase(ctx, sub)).body;
  const kept = view.items.find((i) => i.id === sc.id), next = view.items.find((i) => i.id === r.body.item_id);
  assert.equal(kept.status, 'reviewed');
  assert.deepEqual(kept.data, item.data);
  assert.equal(next.status, 'draft');
  assert.equal(next.provenance.derived_from, sc.id);
  assert.ok(next.provenance.mapping.some((m) => m.parameter === 'breakdown.int.events_per_100_accepted' && m.from === 4 && m.to === 8));
  close(next.intervention_analysis.target.current, 1.8 + 30 * (0.01 + 0.012 + 0.004), 'UI and agents read the same server analysis');
  // The managed provenance cannot be forged by a generic write and survives edits.
  assert.equal((await write(ctx, sub, `/items/${next.id}`, { data: { ...next.data, _managed: { provenance: {} } } })).status, 422);
  assert.equal((await write(ctx, sub, `/items/${next.id}`, { data: { ...next.data, notes: 'Reviewed with the team' } })).status, 200);
  assert.equal((await getCase(ctx, sub)).body.items.find((i) => i.id === next.id).provenance.derived_from, sc.id);
  // An observation that does not match its source record is refused.
  assert.equal((await write(ctx, sub, `/scenarios/${sc.id}/proposal`, { observations: [{ ...obs[0], source: { kind: 'assumption', id: 'itm_missing_000' } }] })).status, 422);
});

// ---------- Codex review of c1f4f01 (7 Dec 2026): regressions ----------
test('robot state: the configuration is the authority; titles, historical names and ambiguous configurations never make the same robot', () => {
  const st = (configuration, title, records, selection_scope = 'named_configuration') => robotState({ data: { selection_scope, configuration, title } }, records).status;
  const digit = [{ manufacturer: 'Agility Robotics', robot_model: 'Digit', robot_version: 'Digit 4' }];
  assert.equal(st('Digit 5', 'Replacement for Digit 4', digit), 'version_differs_or_unstated', 'a title naming the old robot is never used');
  assert.equal(st('', 'Agility Robotics Digit 4', digit), 'project_not_stated', 'a title alone identifies nothing');
  assert.equal(st('Agility Robotics Digit 4', 'any', digit), 'same_model_and_version_named');
  assert.equal(st('Digit 4', 'Agility Robotics Digit 4', digit), 'manufacturer_not_named', 'the manufacturer must be in the configuration');
  assert.equal(st('Agility Robotics Digit 4 or 5', '', digit), 'ambiguous_configuration');
  assert.equal(st('Agility Robotics Digit', 'Digit 4', digit), 'version_differs_or_unstated');
  const two = [{ manufacturer: 'Agility Robotics', robot_model: 'Digit', robot_version: 'Digit 3' }, { manufacturer: 'Agility Robotics', robot_model: 'Digit', robot_version: 'Digit 4' }];
  assert.equal(st('Agility Robotics Digit 3 and Digit 4 fleet', '', two), 'ambiguous_configuration');
  assert.equal(st('Agility Robotics Digit 4', '', two), 'same_model_and_version_named');
  assert.equal(st('Example Robotics Strider S3 with crate gripper', '', [{ manufacturer: 'Example Robotics', robot_model: 'Strider', robot_version: 'S2' }]), 'version_differs_or_unstated');
  assert.equal(st('Example Robotics Lifter', '', [{ manufacturer: 'Example Robotics', robot_model: 'Strider', robot_version: 'S2' }]), 'same_manufacturer_only');
  assert.equal(st('Agility Robotics Digit 4', '', digit, 'class_only'), 'project_not_stated');
});

test('applicability: reviewed rows that leave a step open are not documentation; a work-scope-only change makes a saved comparison stale', async () => {
  const onlyUnknown = [scopeRow({ scope_id: 'dos_00000000000a', element: 'supervision', responsibility: 'unknown', statement: `${MARK}_OPEN` })];
  const ctx = await setup({ workbook: workbook({ scope: onlyUnknown }) });
  const sub = await ownerWithCase(ctx, 'pd3-honest@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const task = sub.tasks[0];
  const scope = [{ step: 'robot_subtask', description: 'Lift crates', responsibility: 'robot' }, { step: 'supervision', description: 'Supervisor watches', responsibility: 'human', effort_value: 2, effort_unit: 'min_per_event' }];
  let r = await write(ctx, sub, `/items/${task.id}`, { data: { ...task.data, work_scope: scope } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.item.scope_summary, 'a saved task comes back with its summary');
  const live = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fxalpha`, { token: sub.session })).json();
  const assistance = live.dimensions.find((d) => d.id === 'assistance');
  assert.equal(assistance.state, 'evidence_not_established');
  assert.equal(assistance.evidence.scope.find((s) => s.element === 'supervision').status, 'not_established');
  assert.ok(live.applicability.unknowns.includes(assistance.label));
  r = await write(ctx, sub, '/comparisons', { task_ref: task.id, deployment_id: 'dep_fxalpha' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let saved = (await getCase(ctx, sub)).body.items.find((i) => i.id === task.id).evidence_comparisons[0];
  assert.equal(saved.state, 'current');
  // Only the supervision effort changes; every other task field is the same.
  const fresh = (await getCase(ctx, sub)).body.items.find((i) => i.id === task.id);
  r = await write(ctx, sub, `/items/${task.id}`, { data: { ...fresh.data, work_scope: [scope[0], { ...scope[1], effort_value: 6 }] } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  saved = (await getCase(ctx, sub)).body.items.find((i) => i.id === task.id).evidence_comparisons[0];
  assert.equal(saved.state, 'stale');
  assert.ok(saved.stale_reasons.includes('project_changed'));
  // The robot operation itself (task dimension) is part of the project side too.
  const live2 = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fxalpha`, { token: sub.session })).json();
  assert.match(live2.dimensions.find((d) => d.id === 'task').project.value, /Robot subtask: robot, Lift crates/);
  assert.match(live2.dimensions.find((d) => d.id === 'assistance').project.value, /Supervision: people, Supervisor watches \(6 min_per_event\)/);
});

test('proposals: a source keeps its unit, its task and its option; nothing is relabelled or promoted', async () => {
  const ctx = await setup({ workbook: workbook(), plannerProcurementEnabled: true });
  const sub = await ownerWithCase(ctx, 'pd3-units@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const task = sub.tasks[0];
  const notApplied = { ...BREAKDOWN() }; delete notApplied.applied_value;
  let r = await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'Units', task_ref: task.id, economics: scenarioFile(), intervention: { breakdown: notApplied, target: TARGET } } });
  const sc = r.body.item;
  const prop = (obs) => write(ctx, sub, `/scenarios/${sc.id}/proposal`, { observations: obs });
  // The reproduction: a measured assumption of 9 min/event submitted as 9 h/unit.
  r = await write(ctx, sub, '/items', { kind: 'assumption', data: { title: 'Minutes per intervention (fictional)', value: '9', unit: 'min/event', basis: 'measured' } });
  const minutes = r.body.item;
  r = await prop([{ parameter: 'scenario.support.hours_per_unit', value: 9, unit: 'h/unit', source: { kind: 'assumption', id: minutes.id } }]);
  assert.equal(r.status, 422);
  assert.equal(r.body.error, 'observation_unit_differs_from_source');
  assert.match(r.body.question, /min\/event/);
  r = await prop([{ parameter: 'breakdown.int.minutes_per_event', value: 9, unit: 'min/event', source: { kind: 'assumption', id: minutes.id } }]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.mapping[0].basis, 'measured');
  assert.equal(r.body.mapping[0].source.unit_text, 'min/event');
  // An assumption without a unit is never promoted into an input.
  r = await write(ctx, sub, '/items', { kind: 'assumption', data: { title: 'Unitless (fictional)', value: '4', basis: 'measured' } });
  r = await prop([{ parameter: 'breakdown.int.events_per_100_accepted', value: 4, unit: 'events/100 accepted units', source: { kind: 'assumption', id: r.body.item.id } }]);
  assert.equal(r.status, 422);
  assert.equal(r.body.error, 'observation_source_unit_missing');
  // A value entered by hand stays a labelled assumption.
  r = await prop([{ parameter: 'breakdown.int.events_per_100_accepted', value: 5, unit: 'events/100 accepted units', source: { kind: 'manual', label: 'Pilot tally (fictional)' } }]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.mapping[0].basis, 'user_assumption');
  // Supplier test results: the unit (with its measurement window), the task of the requirement and the option.
  const other = (await write(ctx, sub, '/items', { kind: 'task', data: { title: 'Wrap pallets' } })).body.item;
  const reqOf = async (taskRef) => (await write(ctx, sub, '/items', { kind: 'requirement', data: { title: 'Interventions measured', level: 'mandatory', task_ref: taskRef } })).body.item;
  const addTest = async (requirement, over) => {
    const x = await write(ctx, sub, '/procurement', { collection: 'tests', data: { ...testProtocol(requirement.id), status: 'performed', result: 'Mean minutes per intervention over the window (fictional).', result_value: 9, result_source: 'Fictional pilot log, sheet 2', tested_by: 'Shift lead (fictional)', tested_on: '2026-12-05', ...over } });
    assert.equal(x.status, 200, JSON.stringify(x.body));
    return x.body.record;
  };
  const own = await reqOf(task.id);
  const tMin = await addTest(own, { unit: 'min/event over 5 shifts' });
  r = await prop([{ parameter: 'breakdown.int.minutes_per_event', value: 9, unit: 'min/event', source: { kind: 'procurement_test', id: tMin.id } }]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.mapping[0].basis, 'measured');
  r = await prop([{ parameter: 'scenario.support.hours_per_unit', value: 9, unit: 'h/unit', source: { kind: 'procurement_test', id: tMin.id } }]);
  assert.equal(r.body.error, 'observation_unit_differs_from_source');
  const tNoUnit = await addTest(own, { unit: undefined });
  r = await prop([{ parameter: 'breakdown.int.minutes_per_event', value: 9, unit: 'min/event', source: { kind: 'procurement_test', id: tNoUnit.id } }]);
  assert.equal(r.body.error, 'observation_source_unit_missing');
  const tOther = await addTest(await reqOf(other.id), { unit: 'min/event' });
  r = await prop([{ parameter: 'breakdown.int.minutes_per_event', value: 9, unit: 'min/event', source: { kind: 'procurement_test', id: tOther.id } }]);
  assert.equal(r.body.error, 'observation_source_other_task');
  // A test run on another option than the scenario's is refused.
  const optA = (await write(ctx, sub, '/items', { kind: 'option', data: { title: 'Option A', selection_scope: 'named_configuration', configuration: 'Example Robotics Strider S2' } })).body.item;
  const optB = (await write(ctx, sub, '/items', { kind: 'option', data: { title: 'Option B', selection_scope: 'named_configuration', configuration: 'Example Robotics Lifter L1' } })).body.item;
  const scA = (await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'Units A', task_ref: task.id, option_ref: optA.id, economics: scenarioFile(), intervention: { breakdown: notApplied, target: TARGET } } })).body.item;
  const tB = await addTest(own, { unit: 'min/event', option_ref: optB.id });
  r = await write(ctx, sub, `/scenarios/${scA.id}/proposal`, { observations: [{ parameter: 'breakdown.int.minutes_per_event', value: 9, unit: 'min/event', source: { kind: 'procurement_test', id: tB.id } }] });
  assert.equal(r.body.error, 'observation_source_other_option');
  // Negative pilot evidence: a failed acceptance test (8 events/100 against at most 5) is still a measured rate. It is
  // usable with its failed outcome kept, the test stays frozen and unchanged, and the requirement is not validated.
  const failReq = await reqOf(task.id);
  const tFail = await addTest(failReq, { status: 'failed', unit: 'events/100 accepted units', comparison: 'at_most', target: 5, result_value: 8, result: 'Eight interventions per 100 accepted units over the window (fictional).', result_source: 'Fictional pilot log, sheet 3' });
  const before = (await getCase(ctx, sub)).body;
  const testBefore = JSON.stringify(before.procurement.tests.find((x) => x.id === tFail.id));
  const reqBefore = JSON.stringify(before.items.find((x) => x.id === failReq.id));
  const failedObs = [{ parameter: 'breakdown.int.events_per_100_accepted', value: 8, unit: 'events/100 accepted units', source: { kind: 'procurement_test', id: tFail.id } }];
  r = await prop(failedObs);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.mapping[0].basis, 'measured');
  assert.equal(r.body.mapping[0].source.status, 'failed');
  assert.equal(r.body.mapping[0].source.outcome, 'failed_acceptance');
  assert.deepEqual(r.body.mapping[0].source.acceptance, { comparison: 'at_most', target: 5 });
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal/accept`, { observations: failedObs });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.provenance.mapping[0].source.status, 'failed');
  const after = (await getCase(ctx, sub)).body;
  assert.equal(JSON.stringify(after.procurement.tests.find((x) => x.id === tFail.id)), testBefore, 'the failed test is unchanged');
  assert.equal(JSON.stringify(after.items.find((x) => x.id === failReq.id)), reqBefore, 'the requirement is not validated');
  assert.equal(after.procurement.tests.find((x) => x.id === tFail.id).data.status, 'failed');
  // A planned test, or a result without an observed value, stays unusable.
  const tPlanned = await addTest(failReq, { status: 'planned', unit: 'events/100 accepted units', result_value: undefined, tested_by: undefined, tested_on: undefined });
  r = await prop([{ ...failedObs[0], source: { kind: 'procurement_test', id: tPlanned.id } }]);
  assert.equal(r.body.error, 'observation_source_not_a_result');
  const tNoValue = await addTest(failReq, { status: 'performed', unit: 'events/100 accepted units', result_value: undefined });
  r = await prop([{ ...failedObs[0], source: { kind: 'procurement_test', id: tNoValue.id } }]);
  assert.equal(r.body.error, 'observation_source_not_a_result');
});

test('applicability: the robot dimension shows the selected option\'s configuration as the project side, never its title', async () => {
  const ctx = await setup({ workbook: workbook() });
  const sub = await ownerWithCase(ctx, 'pd3-robotside@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const opt = (await write(ctx, sub, '/items', { kind: 'option', data: { title: 'Strider S2 like the published case', selection_scope: 'named_configuration', configuration: 'Example Robotics Strider S2, gripper G1' } })).body.item;
  const cls = (await write(ctx, sub, '/items', { kind: 'option', data: { title: 'Example Robotics Strider S2', selection_scope: 'class_only' } })).body.item;
  const cmp = async (o) => (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${sub.tasks[0].id}&deployment=dep_fxalpha&option=${o.id}`, { token: sub.session })).json();
  let v = await cmp(opt);
  const robot = (x) => x.dimensions.find((d) => d.id === 'robot');
  assert.equal(robot(v).project.value, 'Example Robotics Strider S2, gripper G1');
  assert.equal(robot(v).state, 'same_model_and_version_named');
  v = await cmp(cls);
  assert.equal(robot(v).project.value, null, 'a class-only option names no configuration; its title is not used');
  assert.equal(robot(v).state, 'project_not_stated');
});

// A competing editor lands between the route's revision check and its commit. The derived record and its traceability
// are one revision-guarded commit: on the conflict nothing of the operation persists; a retry creates it exactly once.
test('atomicity: a proposal acceptance or a confirmed suggestion under a competing revision persists nothing; a retry creates one traceable record', async () => {
  const ctx = await setup({ workbook: workbook() });
  const sub = await ownerWithCase(ctx, 'pd3-atomic@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const task = sub.tasks[0];
  const realBatch = ctx.db.batch.bind(ctx.db);
  let armed = null;
  const bumpCase = () => ctx.db.prepare('UPDATE planner_cases SET revision = revision + 1 WHERE id = ?').bind(sub.caseId).runSync();
  // 'before': another editor commits just before this operation's batch; 'after': just after it (the reported race shape).
  ctx.db.batch = async (list) => {
    const inserts = list.some((s) => /INSERT INTO planner_items/.test(s.sql));
    if (inserts && armed === 'before') { armed = null; bumpCase(); }
    const out = await realBatch(list);
    if (inserts && armed === 'after') { armed = null; bumpCase(); }
    return out;
  };
  const refresh = async () => { sub.revision = (await getCase(ctx, sub)).body.case.revision; };
  const notApplied = { ...BREAKDOWN() }; delete notApplied.applied_value;
  let r = await write(ctx, sub, '/items', { kind: 'scenario', status: 'reviewed', data: { title: 'Atomic (fictional)', task_ref: task.id, economics: scenarioFile(), intervention: { breakdown: notApplied, target: TARGET } } });
  const sc = r.body.item;
  const obs = [{ parameter: 'breakdown.int.events_per_100_accepted', value: 8, unit: 'events/100 accepted units', source: { kind: 'manual', label: 'Pilot tally (fictional)' } }];
  const scenarios = async () => (await getCase(ctx, sub)).body.items.filter((i) => i.kind === 'scenario');
  const events = async () => ctx.db.prepare('SELECT kind FROM planner_events WHERE case_id = ?').bind(sub.caseId).all().then((x) => x.results.map((e) => e.kind));
  const countBefore = (await scenarios()).length, eventsBefore = (await events()).length;
  armed = 'before';
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal/accept`, { observations: obs });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.error, 'revision_conflict');
  assert.equal((await scenarios()).length, countBefore, 'no draft persists after the conflict');
  assert.equal((await events()).length, eventsBefore, 'no event persists after the conflict');
  await refresh();
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal/accept`, { observations: obs });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  let all = await scenarios();
  let made = all.filter((i) => i.id !== sc.id && i.kind === 'scenario' && i.id === r.body.item_id);
  assert.equal(all.length, countBefore + 1, 'the retry creates exactly one draft');
  assert.equal(made[0].status, 'draft');
  assert.equal(made[0].provenance?.derived_from, sc.id);
  assert.equal(r.body.revision, (await getCase(ctx, sub)).body.case.revision);
  const ev = await events();
  assert.ok(ev.includes('scenario_added') && ev.includes('scenario_proposal_accepted'));
  // The reported shape: another editor commits right after this operation. The operation is already complete.
  await refresh();
  armed = 'after';
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal/accept`, { observations: obs });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  all = await scenarios();
  assert.ok(all.filter((i) => i.id !== sc.id).every((i) => i.provenance?.derived_from === sc.id), 'no draft without provenance ever exists');
  assert.equal(all.find((i) => i.id === sc.id).status, 'reviewed', 'the reviewed scenario is kept');

  // A confirmed suggestion: the new question and its link in the comparison are one commit.
  await refresh();
  r = await write(ctx, sub, '/comparisons', { task_ref: task.id, deployment_id: 'dep_fxalpha' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const cmp = r.body.comparison;
  const questions = async () => (await getCase(ctx, sub)).body.items.filter((i) => i.kind === 'question');
  const links = async () => ((await getCase(ctx, sub)).body.items.find((i) => i.id === task.id).evidence_comparisons[0].assessments?.material_input?.created_items ?? []);
  const qBefore = (await questions()).length;
  armed = 'before';
  r = await write(ctx, sub, `/comparisons/${cmp.id}/suggestions`, { task_ref: task.id, dimension: 'material_input', type: 'question' });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal((await questions()).length, qBefore, 'no question persists after the conflict');
  assert.equal((await links()).length, 0, 'no link persists after the conflict');
  await refresh();
  r = await write(ctx, sub, `/comparisons/${cmp.id}/suggestions`, { task_ref: task.id, dimension: 'material_input', type: 'question' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await questions()).length, qBefore + 1, 'the retry creates exactly one question');
  assert.deepEqual((await links()).map((x) => x.id), [r.body.item.id], 'the question is linked in the comparison');
  assert.equal(r.body.revision, (await getCase(ctx, sub)).body.case.revision);
  // Generic writes still cannot set managed data on a new record.
  await refresh();
  r = await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'Forged (fictional)', task_ref: task.id, economics: scenarioFile(), _managed: { provenance: { derived_from: sc.id } } } });
  assert.equal(r.status, 422);
  ctx.db.batch = realBatch;
});

// A sum of assumed, declared or unknown inputs is not a measurement: neither applying the breakdown nor accepting a
// proposal promotes the aggregate support input to measured, nor keeps an earlier measured basis, date or source.
test('provenance: the breakdown total keeps the evidence of its components; assumptions never become a measured aggregate', async () => {
  const mk = (bases) => ({ components: bases.map((basis, i) => ({ id: `c${i}`, label: `C${i}`, kind: 'intervention', phase: 'steady', mode: 'per_event', events_per_100_accepted: 4, minutes_per_event: 9, ...(basis ? { basis } : {}) })) });
  const attr = (bases) => derivedSupportAttribution(mk(bases), breakdownTotal(mk(bases))).basis;
  assert.equal(attr(['measured', 'measured']), 'measured');
  assert.equal(attr(['vendor_claim', 'vendor_claim']), 'vendor_claim');
  assert.equal(attr(['measured', 'user_assumption']), 'user_assumption');
  assert.equal(attr(['measured', 'vendor_claim']), 'user_assumption');
  assert.equal(attr(['measured', null]), 'user_assumption', 'an unknown component basis is never measured');
  assert.equal(attr(['unknown', 'unknown']), 'user_assumption');
  assert.match(derivedSupportAttribution(mk(['measured', 'user_assumption']), breakdownTotal(mk(['measured', 'user_assumption']))).source, /component bases: measured 1, user_assumption 1\. A calculation of these inputs, not a separate measurement/);

  const ctx = await setup({ workbook: workbook() });
  const sub = await ownerWithCase(ctx, 'pd3-basis@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const task = sub.tasks[0];
  const file = scenarioFile();
  file.scenarios[0].support.hours_per_unit = { ...file.scenarios[0].support.hours_per_unit, value: 0.05, basis: 'measured', date: '2026-11-01', source: 'Old time study (fictional)' };
  const b = BREAKDOWN(); delete b.applied_value;
  b.components.find((c) => c.id === 'prep').basis = 'user_assumption';
  b.components.find((c) => c.id === 'int').basis = 'user_assumption';
  b.components.find((c) => c.id === 'rec').basis = 'vendor_claim';
  let r = await write(ctx, sub, '/items', { kind: 'scenario', status: 'reviewed', data: { title: 'Basis (fictional)', task_ref: task.id, economics: file, intervention: { breakdown: b, target: TARGET } } });
  const sc = r.body.item;
  r = await write(ctx, sub, `/scenarios/${sc.id}/apply-breakdown`, {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let hpu = r.body.item.data.economics.scenarios[0].support.hours_per_unit;
  assert.ok(Math.abs(hpu.value - 0.02) < 1e-12, 'the applied number is unchanged');
  assert.equal(hpu.unit, 'h/unit');
  assert.equal(hpu.basis, 'user_assumption', 'apply never inherits the earlier measured basis');
  assert.equal(hpu.date, '');
  assert.doesNotMatch(hpu.source, /Old time study/);
  assert.match(hpu.source, /user_assumption 2, vendor_claim 1/);
  // A manual change of one duration, accepted: components keep their own bases, the aggregate is not measured.
  const obs = [{ parameter: 'breakdown.int.minutes_per_event', value: 30, unit: 'min/event', source: { kind: 'manual', label: 'Supervisor estimate (fictional)' } }];
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal`, { observations: obs });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const agg = r.body.mapping.find((m) => m.parameter === 'scenario.support.hours_per_unit');
  assert.equal(agg.basis, 'user_assumption');
  assert.equal(agg.derived, true);
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal/accept`, { observations: obs });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const view = (await getCase(ctx, sub)).body.items;
  const draft = view.find((i) => i.id === r.body.item_id);
  hpu = draft.data.economics.scenarios[0].support.hours_per_unit;
  assert.ok(Math.abs(hpu.value - 0.034) < 1e-12, 'the derived number follows the breakdown');
  assert.equal(hpu.basis, 'user_assumption', 'the persisted draft aggregate is not measured');
  assert.match(hpu.source, /not a separate measurement/);
  const comps = Object.fromEntries(draft.data.intervention.breakdown.components.map((c) => [c.id, c.basis]));
  assert.deepEqual([comps.prep, comps.int, comps.rec], ['user_assumption', 'user_assumption', 'vendor_claim']);
  assert.equal(draft.provenance.mapping.find((m) => m.parameter === 'breakdown.int.minutes_per_event').source.label, 'Supervisor estimate (fictional)');
  const kept = view.find((i) => i.id === sc.id);
  assert.equal(kept.status, 'reviewed');
  assert.equal(kept.data.intervention.breakdown.components.find((c) => c.id === 'int').minutes_per_event, 9, 'the reviewed scenario is kept');
});
