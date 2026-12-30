// Synthetic Deployment Planner fixtures: three fictional companies in unrelated contexts, described with the same
// generic model (no special case for any sector). Every value is invented; no real company, person or site.
import assert from 'node:assert/strict';
import { signIn } from './helpers.js';

const common = (lang = 'en') => ({
  respondent: 'Operations lead (fictional respondent)',
  report_language: lang,
  people: 'Unknown',
  pain_points: 'Unknown',
  safety: 'Unknown',
  budget: 'Unknown',
  rules_and_exceptions: 'Unknown',
  context_sources: 'Experience of the team; no written procedure yet.',
  process_evidence: 'No recording is available.',
  permissions: 'Unknown',
  team_readiness: 'Unknown',
  decision_rights: 'The operations lead proposes; the managing director approves.',
  simulation_and_tests: 'Unknown',
  review_triggers: 'Unknown',
  cost_basis: 'Unknown',
  learning_and_gaps: 'Unknown',
});

export const FIXTURES = {
  // Agricultural handling: crates of produce moved from a sorting line to pallets.
  agriculture: {
    name: 'Crate handling at the packing shed',
    objective: 'Find out whether moving full crates from the sorting line to pallets can be automated before next season.',
    context: {
      ...common('en'),
      company_name: 'Example Orchards Cooperative (fictional)',
      activity: 'Fruit growing, sorting and packing for wholesale buyers.',
      country: 'Spain', site: 'Packing shed 1',
      decision: 'Whether to run a pilot for crate handling and with which kind of system.',
      process_problem: 'Crate handling at the end of the sorting line is heavy repetitive work and limits line speed in peak weeks.',
      workflow: 'Sorted fruit falls into crates; a worker lifts each full crate (about 18 kg) onto a pallet; full pallets go to the cold room.',
      workspace: 'Covered shed, uneven concrete floor, dust, temperatures from 5 to 35 °C.',
      existing_systems: 'A sorting line with conveyors. No robots.',
      flexibility: 'Pallet position can change; the sorting line must stay as it is.',
      owner: 'Shed supervisor; basic mechanical maintenance in-house.',
      pilot_criteria: 'Crates per hour without damaged fruit; stop if fruit damage rises.',
    },
    tasks: [{ title: 'Move full crates to pallets', process: 'Lift and stack crates in a fixed pattern.', inputs: 'Full crates, about 18 kg, 60 × 40 cm', outputs: 'Stacked pallets', accepted_result: 'Pallet stacked to pattern, no fruit damaged', frequency: 'Continuous in season', volume: 900, volume_unit: 'crates per shift', variability: 'Crate weight varies with the fruit', characteristics: ['handling', 'environment', 'continuity'] }],
  },
  // Healthcare internal service: supplies carried between a store room and wards, without any patient contact.
  healthcare: {
    name: 'Supply runs between store and wards',
    objective: 'Decide whether internal supply runs can be automated without affecting clinical staff.',
    context: {
      ...common('es'),
      company_name: 'Clínica Ejemplo (ficticia)',
      activity: 'Servicios hospitalarios privados de corta estancia.',
      country: 'Spain', site: 'Edificio principal',
      decision: 'Saber si conviene probar un sistema para el transporte interno de suministros.',
      process_problem: 'El personal auxiliar dedica muchas horas a llevar suministros del almacén a las plantas.',
      workflow: 'Se preparan carros en el almacén, se llevan en ascensor a cada planta y se dejan en el control de enfermería.',
      workspace: 'Pasillos estrechos, ascensores compartidos con pacientes y visitas, puertas cortafuegos.',
      existing_systems: 'Ninguna automatización. Programa de gestión de almacén.',
      flexibility: 'Los horarios de reparto pueden cambiar; los ascensores no pueden reservarse.',
      owner: 'Responsable de servicios generales.',
      pilot_criteria: 'Entregas a tiempo sin incidencias con personas; parar ante cualquier incidente de seguridad.',
    },
    tasks: [{ title: 'Deliver supply carts to wards', process: 'Push a prepared cart to each ward twice a day.', inputs: 'Supply carts up to 80 kg', outputs: 'Carts at the nursing station', accepted_result: 'Cart delivered on time to the right ward', frequency: 'Twice a day, every day', volume: 14, volume_unit: 'deliveries per day', variability: 'Urgent requests outside the schedule', characteristics: ['motion', 'interaction', 'hygiene', 'continuity'] }],
  },
  // A small company with no robots or automation at all.
  noRobots: {
    name: 'First look at automating order packing',
    objective: 'Learn whether any part of order packing is worth automating, or whether another approach fits better.',
    context: {
      ...common('en'),
      company_name: 'Example Crafts Ltd (fictional)',
      activity: 'Online sales of handmade goods.',
      country: 'Portugal', site: 'Warehouse',
      decision: 'Whether to invest in automation at all, and what to prepare first.',
      process_problem: 'Packing orders takes most of the team\'s afternoon.',
      workflow: 'Pick items from shelves, wrap them, box them, print the label.',
      workspace: 'Small warehouse, one floor, shelving.',
      existing_systems: 'None. No robots, no machines, only a label printer.',
      flexibility: 'Everything can change except the products.',
      owner: 'The owner (role: managing director).',
      pilot_criteria: 'Unknown',
    },
    tasks: [{ title: 'Pack online orders', process: 'Wrap and box mixed items.', variability: 'Every order is different', characteristics: ['handling', 'variability', 'precision'] }],
  },
};

export const fromSession = (session) => ({ token: session });

// A signed-in owner with one case built from a fixture (context and tasks), through the real routes.
export async function ownerWithCase(ctx, email, fixture = FIXTURES.agriculture) {
  const owner = await signIn(ctx, email);
  const made = await ctx.call('POST', '/v1/planner/cases', { token: owner.session, body: { name: fixture.name, objective: fixture.objective } });
  assert.equal(made.status, 201);
  const view = await made.json();
  let revision = view.case.revision;
  const saved = await ctx.call('POST', `/v1/planner/cases/${view.case.id}`, { token: owner.session, body: { revision, context: fixture.context } });
  const savedBody = await saved.json();
  assert.equal(saved.status, 200, JSON.stringify(savedBody));
  revision = savedBody.revision;
  const tasks = [];
  for (const t of fixture.tasks) {
    const r = await ctx.call('POST', `/v1/planner/cases/${view.case.id}/items`, { token: owner.session, body: { revision, kind: 'task', data: t } });
    const b = await r.json();
    assert.equal(r.status, 201, JSON.stringify(b));
    revision = b.revision;
    tasks.push(b.item);
  }
  return { ...owner, caseId: view.case.id, revision, tasks };
}

export async function getCase(ctx, owner, caseId = owner.caseId) {
  const r = await ctx.call('GET', `/v1/planner/cases/${caseId}`, { token: owner.session });
  return { status: r.status, body: await r.json() };
}

// Writes with the owner's latest revision, keeping it current; returns { status, body }.
export async function write(ctx, owner, path, body) {
  const r = await ctx.call('POST', `/v1/planner/cases/${owner.caseId}${path}`, { token: owner.session, body: { revision: owner.revision, ...body } });
  const b = await r.json();
  if (b.revision !== undefined && r.status < 300) owner.revision = b.revision;
  return { status: r.status, body: b };
}

// The real purchase of a diagnostic from a case: start, submit, operator approval, Stripe test-mode payment (signed
// webhook). Returns { requestId, orderId }.
export async function purchaseDiagnostic(ctx, owner, op, { sendWebhook, T0 }) {
  const started = await (await ctx.call('POST', `/v1/planner/cases/${owner.caseId}/diagnostic`, { token: owner.session, body: {} })).json();
  const requestId = started.request.id;
  owner.revision = (await getCase(ctx, owner)).body.case.revision;
  const sub = await ctx.call('POST', `/v1/planner/cases/${owner.caseId}/diagnostic/submit`, { token: owner.session, body: { revision: owner.revision, acknowledgement: true } });
  assert.equal(sub.status, 200, await sub.clone().text());
  const rev = (await ctx.db.prepare('SELECT revision FROM report_requests WHERE id = ?').bind(requestId).first()).revision;
  const approved = await ctx.call('POST', `/v1/ops/requests/${requestId}/review`, { token: op, body: { action: 'approve', sufficient: true, revision: rev } });
  assert.equal(approved.status, 200, await approved.clone().text());
  const pay = await (await ctx.call('POST', '/v1/reports/orders', { token: owner.session, body: { service: 'humanoid-adoption-assessment', request_id: requestId } })).json();
  const session = [...ctx.reportSessions.values()].find((s) => s.metadata.wh_order_id === pay.order_id);
  const hook = await sendWebhook(ctx, { id: `evt_paid_${pay.order_id}`, object: 'event', type: 'checkout.session.completed', created: T0, livemode: false, data: { object: { ...session, status: 'complete', payment_status: 'paid', payment_intent: 'pi_fixture' } } });
  assert.equal((await hook.json()).outcome, 'order_paid');
  owner.revision = (await getCase(ctx, owner)).body.case.revision;
  return { requestId, orderId: pay.order_id };
}

// A complete professional release for the agricultural fixture (fictional providers and values).
export const RELEASE_CONTENT = {
  summary: 'Crate handling is a reasonable first candidate. The weight range and the dust need checking on site before any choice.',
  recommendation: 'pilot',
  recommendation_rationale: 'One repetitive task with a clear accepted result and a measurable baseline.',
  priorities: [{ task: 'Move full crates to pallets', priority: 'high', rationale: 'Highest volume and the clearest acceptance criterion.' }],
  alternatives: [
    { title: 'Palletising cobot cell', approach: 'cobot', provider: 'Example Automation (fictional)', source_urls: ['https://example.com/cobot-cell'], constraints: 'Needs a fixed pallet position.', quote_amount: 85000, quote_currency: 'EUR', quote_scope: 'Equipment and installation', quote_basis: 'quoted', quote_date: '2026-11-20' },
    { title: 'Keep manual work with a lift assist', approach: 'process_change', constraints: 'Does not raise line speed.', quote_basis: 'unknown' },
  ],
  providers: [
    { name: 'Example Integrator One (fictional)', role: 'Integrator', confidence: 'medium', rationale: 'Documented palletising projects; service coverage stated for the country.', source_urls: ['https://example.com/integrator-one'] },
    { name: 'Example Integrator Two (fictional)', role: 'Specialist', confidence: 'low', rationale: 'Offers the cell; no documented delivered case found.' },
  ],
  provider_scope_note: 'Only two defensible provider options were found; the buyer agreed in writing to a two-option comparison.',
  economics: { currency: 'EUR', period: 'Per year', notes: 'Accepted throughput of the cell is unknown; no saving is claimed.' },
  preparation: [{ title: 'Measure crate weights for one week', details: 'Record the heaviest and lightest crates.' }],
  requirements: [{ title: 'No fruit damage', level: 'mandatory', source: 'Buyer quality rule', unknowns: 'Damage threshold not measured', fit: 'unknown' }],
  pilot: { scope: 'One line, one shift, four weeks.', measures: 'Crates per hour; damaged fruit per 1,000 crates.', targets: 'Provisional: the current manual rate.', acceptance: 'Rate at or above the manual rate with no increase in damage.', stop_criteria: 'Any safety incident or a rise in damage.', review_criteria: 'Weekly review with the shed supervisor.', next_decisions: 'Extend, change or stop after week four.' },
  actions: [{ title: 'Request two site visits', owner_label: 'Operations lead', priority: 'high', due_on: '2027-02-01' }, { title: 'Agree the pilot measures', due_on: '2027-02-15' }],
  milestones: [{ title: 'Pilot go or no-go', due_on: '2027-04-01' }],
  // Review R1 (24 Dec 2026): every new release carries a scene or a justified absence (synthetic text).
  task_replay_absence: { reason: 'The approved scope includes no authorised measurements of the packing shed (synthetic fixture).', pending_measurements: ['Shed floor area and pallet positions', 'Crate infeed position', 'Cobot base position and stated reach with gripper'] },
};

// A synthetic PDF over one chunk (512 KiB), so storage, hashing and reassembly are exercised.
export function syntheticPdf(size = 700_000) {
  const head = '%PDF-1.4\n% synthetic test document\n';
  const tail = '\n%%EOF\n';
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode(head));
  for (let i = head.length; i < size - tail.length; i += 1) bytes[i] = 32 + (i % 90);
  bytes.set(new TextEncoder().encode(tail), size - tail.length);
  return bytes;
}
export const toBase64 = (bytes) => Buffer.from(bytes).toString('base64');
export async function sha256(bytes) { return Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex'); }

// A case whose diagnostic was bought and delivered through the real routes (operator release with its PDF).
export async function deliveredCase(ctx, email, fixture, { sendWebhook, T0, operatorSignIn }) {
  const o = await ownerWithCase(ctx, email, fixture);
  const op = (await operatorSignIn(ctx)).session;
  const { orderId } = await purchaseDiagnostic(ctx, o, op, { sendWebhook, T0 });
  const rel = (await (await ctx.call('POST', `/v1/ops/planner/orders/${orderId}/release`, { token: op, body: {} })).json()).release;
  const saved = await (await ctx.call('POST', `/v1/ops/planner/releases/${rel.id}`, { token: op, body: { draft_revision: rel.draft_revision, content: RELEASE_CONTENT } })).json();
  const pdf = await (await ctx.call('POST', `/v1/ops/planner/releases/${rel.id}/generate-pdf`, { token: op, body: { draft_revision: saved.draft_revision } })).json();
  const d = await ctx.call('POST', `/v1/ops/planner/releases/${rel.id}/deliver`, { token: op, body: { content_sha256: saved.content_sha256, pdf_sha256: pdf.pdf.sha256, delivery_note: 'PDF emailed (test).' } });
  assert.equal(d.status, 200, await d.clone().text());
  o.revision = (await getCase(ctx, o)).body.case.revision;
  return { ...o, orderId, releaseId: rel.id, op };
}
