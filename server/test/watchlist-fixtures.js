// Synthetic Deployments rows and history milestones for watchlist tests and the browser check
// (tools/verify-watchlists.mjs). fx_ ids and example.com only; PRIVATE_FIXTURE marks subscriber-only values.
import { fixtureWorkbook } from './helpers.js';
import { DEPLOYMENT_HEADERS } from '../src/deployments/records.js';
import { UPDATES_TAB, UPDATE_HEADERS } from '../src/deployments/updates.js';
import { robotSlug } from '../src/relations/graph.js';

export const MARK = 'PRIVATE_FIXTURE';
export const REC = {
  fx_rec_a1: { dep: 'dep_fx_alpha', src: 'fx_src_a1', date: '2024-03', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_a2: { dep: 'dep_fx_alpha', src: 'fx_src_a2', date: '2024-03-15', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_a3: { dep: 'dep_fx_alpha', src: 'fx_src_a3', date: '2025-01-10', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_b1: { dep: 'dep_fx_beta', src: 'fx_src_b1', date: '2025', org: 'Example Org Beta', model: 'Lifter', country: 'Japan', sector: 'logistics' },
  fx_rec_b2: { dep: 'dep_fx_beta', src: 'fx_src_b2', date: '2025-06-01', org: 'Example Org Beta', model: 'Lifter', country: 'Japan', sector: 'logistics' },
  fx_rec_g1: { dep: 'dep_fx_gamma', src: 'fx_src_g1', date: '2025-02-02', org: 'Example Org Gamma', model: 'Walker', country: 'Spain' },
};
export const depRow = (id, over = {}, rec = REC) => {
  const r = rec[id];
  const v = {
    record_id: id, organization_id: `fx_org_${r.dep.slice(7)}`, organization_name: r.org, organization_role: 'customer_operator', organization_country: 'Germany',
    deployment_id: r.dep, manufacturer: 'Example Robotics', robot_model: r.model, robot_version: 'Not disclosed', site_name: `${MARK}_SITE`, city: 'Example City',
    country: r.country ?? 'Germany', sector: r.sector ?? 'automotive_manufacturing', operational_status: 'pilot', task_category: 'material_handling',
    task_description: `${MARK}_TASK`, claim_text: `${MARK}_CLAIM_${id}`, verification_status: 'vendor_reported', source_id: r.src,
    source_title: `Synthetic source ${id}`, source_url: `https://news.example.com/${id}`, source_publisher: 'Example News', publication_date: r.date,
    open_questions_notes: `${MARK}_OPEN_${id}`, ...over,
  };
  return DEPLOYMENT_HEADERS.map((h) => v[h] ?? '');
};
export const J = (x) => JSON.stringify(x);
export const upd = (o) => ({
  change_types: '["additional_evidence"]', previous_record_ids: '[]', event_date: '', event_date_basis: 'not_established_for_this_group',
  summary: `${MARK}_SUMMARY_${o.update_id}`, limitations: `${MARK}_LIMITATIONS_${o.update_id}`, origin: 'historical_backfill', review_state: 'reviewed',
  recorded_at: '2026-12-01T10:00:00Z', supersedes_update_id: '', correction_reason: '', prior_revisions: '', ...o,
});
// Base history: backfill for alpha (a1+a2) and beta (b1); product updates for alpha (a3) and beta (b2); gamma backfill.
export const BASE = [
  upd({ update_id: 'du_a00000000001', deployment_id: 'dep_fx_alpha', record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a1', 'fx_src_a2']), source_publication_dates: J(['2024-03', '2024-03-15']) }),
  upd({ update_id: 'du_a00000000002', deployment_id: 'dep_fx_alpha', change_types: J(['reported_results']), record_ids: J(['fx_rec_a3']), previous_record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a3']), source_publication_dates: J(['2025-01-10']), event_date: '2025-01', event_date_basis: 'stated_in_source', origin: 'product_update' }),
  upd({ update_id: 'du_b00000000001', deployment_id: 'dep_fx_beta', change_types: J(['documented_stage_change']), record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b1']), source_publication_dates: J(['2025']) }),
  upd({ update_id: 'du_b00000000002', deployment_id: 'dep_fx_beta', change_types: J(['new_task_or_expansion']), record_ids: J(['fx_rec_b2']), previous_record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b2']), source_publication_dates: J(['2025-06-01']), origin: 'product_update' }),
  upd({ update_id: 'du_c00000000001', deployment_id: 'dep_fx_gamma', record_ids: J(['fx_rec_g1']), source_ids: J(['fx_src_g1']), source_publication_dates: J(['2025-02-02']) }),
];
export const tab = (rows) => [[...UPDATE_HEADERS], ...rows.map((o) => UPDATE_HEADERS.map((h) => o[h] ?? ''))];
export const workbook = ({ updates = BASE, rec = REC, over = {} } = {}) => {
  const v = fixtureWorkbook();
  v.Deployments = [[...DEPLOYMENT_HEADERS], ...Object.keys(rec).map((id) => depRow(id, over[id] ?? {}, rec))];
  if (updates) v[UPDATES_TAB] = tab(updates);
  return v;
};
export const catalogue = [
  { id: 101, Lab: 'Example Robotics', Robot: 'Strider' },
  { id: 102, Lab: 'Example Robotics', Robot: 'Lifter' },
  { id: 103, Lab: 'Example Robotics', Robot: 'Walker' },
].map((r) => ({ ...r, lab: r.Lab, robot: r.Robot, slug: robotSlug(r.id, r.Lab, r.Robot) }));
export const relationsConfig = { aliases: { makers: {}, robots: {} }, catalogue };
// Three more product updates on alpha, for pagination (records a4..a6 each in one new milestone).
export const MORE = { ...REC, fx_rec_a4: { ...REC.fx_rec_a3, src: 'fx_src_a4', date: '2026-01-05' }, fx_rec_a5: { ...REC.fx_rec_a3, src: 'fx_src_a5', date: '2026-02-05' }, fx_rec_a6: { ...REC.fx_rec_a3, src: 'fx_src_a6', date: '2026-03-05' } };
export const more = (ids) => ids.map((n) => upd({ update_id: `du_a0000000000${n}`, deployment_id: 'dep_fx_alpha', record_ids: J([`fx_rec_a${n}`]), source_ids: J([`fx_src_a${n}`]), source_publication_dates: J([MORE[`fx_rec_a${n}`].date]), origin: 'product_update' }));
export const moreRec = (ids) => Object.fromEntries(Object.entries(MORE).filter(([k]) => !/^fx_rec_a[4-6]$/.test(k) || ids.includes(Number(k.slice(-1)))));

export const companyId = 'mfr_example_robotics';
