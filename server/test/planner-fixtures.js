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
