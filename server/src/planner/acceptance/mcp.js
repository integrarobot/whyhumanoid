// MCP tools for Planner acceptance-trial drafts (WH-EVAL3). Reading needs a planner:read grant of the case; writing needs
// the separate planner write scope on that case and is rechecked on every call. Read-only keys never see write tools.
import { z } from 'zod';
import { HttpError } from '../../http.js';
import { intakeEnabled } from '../intake/service.js';
import { createTrial, deleteTrial, listTrials, updateTrial, FIELD_GUIDE } from './service.js';

export async function registerAcceptanceTools(server, { db, config, account, now, cases, fetchPublic }) {
  if (!account || !cases.length) return;
  const id = z.string().regex(/^case_[A-Za-z0-9_-]{6,64}$/);
  const text = (v) => ({ content: [{ type: 'text', text: JSON.stringify(v) }] });
  const safe = (fn) => async (args) => { try { return text(await fn(args)); } catch (e) { if (e instanceof HttpError) return { ...text({ error: e.code ?? e.message, ...(e.body ?? {}) }), isError: true }; throw e; } };
  const opts = { fetchPublic };
  const ann = (write) => ({ readOnlyHint: !write, destructiveHint: write, idempotentHint: !write, openWorldHint: false });
  server.registerTool('get_acceptance_trial_drafts', {
    title: 'Read acceptance-trial drafts', annotations: { title: 'Read acceptance-trial drafts', ...ann(false) },
    description: 'Private acceptance-trial drafts of a granted Deployment Planner case: per task, the frozen reference to the published benchmark result it started from and its status now (unchanged, changed, withdrawn or unavailable), the task context frozen with the draft and its status now (unchanged, changed or removed; a removed task\'s draft is read-only), suggested defaults with their provenance (including how the source verified outcomes), the owner\'s own fields, the versioned acceptance criterion with its history and how it differs from the source verification, the open plan fields and the field guide. A draft never accepts or validates a task, and a source result does not transfer to the customer\'s robot or site. Read-only.',
    inputSchema: { case_id: id },
  }, safe(({ case_id }) => listTrials(db, config, account, case_id, now, opts)));
  if (!intakeEnabled(config)) return;
  const rows = (await db.prepare("SELECT 1 FROM planner_agent_scopes s JOIN planner_grants g ON g.id = s.grant_id WHERE g.account_id = ? AND g.credential_id = ? AND g.revoked_at IS NULL AND s.scope = 'write' LIMIT 1").bind(account.accountId, account.tokenHash).all()).results ?? [];
  if (!rows.length || (account.oauthScopes && !account.oauthScopes.includes('planner:write'))) return;
  const guide = FIELD_GUIDE.map((f) => `${f.id} (${f.prompt})`).join('; ');
  const data = z.string().max(64000).describe(`JSON object of owner fields, only from what the user states: ${guide}. target_time is { value > 0, unit: seconds|minutes|hours }; threshold is { comparator: at_least|at_most, value, unit } and is the customer's own criterion: never copy it from the source result. assessor_kind is human|instrument|model|other; attempt_policy is first_attempt_only|retries_allowed (max_retries and retry_scope per_trial|per_step only with retries). A source value counted after retries (for example pass@8) is never a first-attempt rate. The server versions the criterion on every change and keeps the history; never send a version or history. Unknown stays absent; null clears a field.`);
  const parse = (s) => { if (s === undefined) return undefined; try { return JSON.parse(s); } catch { throw new HttpError(400, 'invalid_json'); } };
  server.registerTool('create_acceptance_trial_draft', {
    title: 'Start an acceptance-trial draft', annotations: { title: 'Start an acceptance-trial draft', ...ann(true) },
    description: 'Start the one acceptance-trial draft of a task in a granted case from a published benchmark result id. The server resolves and freezes the evidence reference; do not send evidence fields. Read the case revision first. Thresholds are entered only from what the user states, never from the source. This is a draft: it is not acceptance, validation, a purchase or a payment.',
    inputSchema: { case_id: id, revision: z.number().int().nonnegative(), task_item_id: z.string().max(80), result_id: z.string().max(220), data_json: data.optional() },
  }, safe(({ case_id, revision, task_item_id, result_id, data_json }) => createTrial(db, config, account, case_id, { revision, task_item_id, result_id, ...(data_json !== undefined ? { data: parse(data_json) } : {}) }, now, opts)));
  server.registerTool('update_acceptance_trial_draft', {
    title: 'Edit an acceptance-trial draft', annotations: { title: 'Edit an acceptance-trial draft', ...ann(true) },
    description: 'Edit the owner fields of an acceptance-trial draft in a granted case. The evidence reference cannot be edited, and a draft whose task was removed cannot be edited (task_removed). When the task changed, set acknowledge_task_change only after the user has reviewed the draft against the task as it is now. Read the case revision first.',
    inputSchema: { case_id: id, trial_id: z.string().max(80), revision: z.number().int().nonnegative(), data_json: data.optional(), acknowledge_task_change: z.literal(true).optional() },
  }, safe(({ case_id, trial_id, revision, data_json, acknowledge_task_change }) => updateTrial(db, config, account, case_id, trial_id, { revision, ...(data_json !== undefined ? { data: parse(data_json) } : {}), ...(acknowledge_task_change ? { acknowledge_task_change } : {}) }, now, opts)));
  server.registerTool('delete_acceptance_trial_draft', {
    title: 'Remove an acceptance-trial draft', annotations: { title: 'Remove an acceptance-trial draft', ...ann(true) },
    description: 'Remove an acceptance-trial draft from a granted case, after the user asks for it. Read the case revision first.',
    inputSchema: { case_id: id, trial_id: z.string().max(80), revision: z.number().int().nonnegative() },
  }, safe(({ case_id, trial_id, revision }) => deleteTrial(db, config, account, case_id, trial_id, { revision }, now)));
}
