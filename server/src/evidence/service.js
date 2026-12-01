import { makeEngine, ContractError, contract } from './engine.js';
import { HttpError } from '../http.js';

export async function evidenceEngine(db) {
  // One SQL statement reads both datasets at one SQLite snapshot. Never read paid deployment data.
  const { results = [] } = await db.prepare(`SELECT dataset, row_id, snapshot_id,
    CASE WHEN dataset = 'deployments' THEN preview_data ELSE COALESCE(preview_data, data) END AS public_data
    FROM premium_rows WHERE dataset IN ('deployments', 'humanoids') AND visibility = 'customer' ORDER BY dataset, position`).all();
  if (results.length > 10000) throw new HttpError(503,'evidence_snapshot_too_large');
  const snapshots = {};
  const snapshot = { evidence:[], catalogue:[], snapshots };
  for (const row of results) {
    if (!row.public_data || !row.snapshot_id) throw new HttpError(503,'evidence_public_projection_unavailable');
    if (snapshots[row.dataset] && snapshots[row.dataset] !== row.snapshot_id) throw new HttpError(503,'evidence_mixed_snapshot');
    snapshots[row.dataset] = row.snapshot_id;
    const data = JSON.parse(row.public_data);
    if (row.dataset === 'deployments') snapshot.evidence.push(data);
    else snapshot.catalogue.push({ catalogue_id:row.row_id, manufacturer:data.Lab, robot_label:data.Robot,
      model_checked:data['Model checked'], payload_carry_text:data['Payload/carry (kg)'], battery_hours_text:data['Power (hours)'],
      availability_text:data['Price / availability'], autonomy_text:data['Autonomy / supervision'], sources_checked:data['Sources / checked'] });
  }
  if (!snapshots.deployments || !snapshots.humanoids) throw new HttpError(503,'evidence_snapshot_not_ready');
  try { return await makeEngine(snapshot); }
  catch (error) { if (error instanceof ContractError) throw new HttpError(503,'evidence_snapshot_contract_invalid'); throw error; }
}
export async function queryEvidence(db, request) {
  const engine = await evidenceEngine(db);
  try { return engine.execute(request); }
  catch (error) {
    if (!(error instanceof ContractError)) throw error;
    return { status:'not_evaluated', rows:null, reason_codes:[error.message], explanation:'The request is outside the supported structured contract. No capability conclusion was made.', trace:{...engine.trace} };
  }
}
export async function evidenceContract(db) {
  const engine = await evidenceEngine(db);
  const cases = new Map();
  for (const row of engine.evidence) {
    if (!cases.has(row.deployment_id)) cases.set(row.deployment_id,{deployment_id:row.deployment_id,organization_names:[],records:0});
    const c=cases.get(row.deployment_id);c.records++;if(!c.organization_names.includes(row.organization_name))c.organization_names.push(row.organization_name);
  }
  const case_choices=[...cases.values()].sort((a,b)=>b.records-a.records || a.deployment_id.localeCompare(b.deployment_id));
  return { contract, trace:engine.trace, case_choices, catalogue:engine.catalogue.map(({catalogue_id,robot_label,manufacturer}) => ({catalogue_id,robot_label,manufacturer})),
    values:Object.fromEntries(contract.filter_fields.map((f) => [f,[...new Set(engine.evidence.map((r) => r[f]))].sort()])) };
}
