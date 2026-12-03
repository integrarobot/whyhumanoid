// Planning assistant budget (3 Dec 2026): every paid provider call, including each call of a tool loop, is reserved in
// D1 BEFORE it is made, against four daily ceilings (requests and tokens per account, requests and tokens for the whole
// service) and a per-account limit of calls in flight. The reservation and both counter updates are one D1 transaction
// (one batch): the call row is inserted only when every ceiling still holds, and the counters move only if that row
// exists, so concurrent requests on any number of Worker instances can never pass a ceiling together. After the call the
// reservation is settled once (a settle token binds the counter correction to the statement that settled it):
//   - completed: charged the tokens the provider reported (the reserved amount when it reported none);
//   - certainly not processed (401/403/429/4xx, refused before sending): released, no tokens charged;
//   - uncertain (timeout, network failure, 5xx, unreadable body): charged the full reserved amount, never twice.
// "Requests" count provider calls; a released call still counts as a request, so failures cannot be retried endlessly.
// The reservation is an upper bound of the call's tokens (estimateTokens), so settling at the reported usage never takes
// a counter past the ceiling the reservation was checked against. Reported usage is recorded as reported, never clipped.

import { newId } from '../../crypto.js';

export const ASSISTANT_DEFAULTS = Object.freeze({
  model: 'gpt-6.2-sol',
  reasoningEffort: 'low',
  // max_output_tokens covers reasoning and the visible answer together, so it leaves room for both.
  maxOutputTokens: 4000,
  timeoutMs: 40_000,
  deadlineMs: 90_000,
  maxToolRounds: 3,
  accountDailyRequests: 40,
  accountDailyTokens: 400_000,
  serviceDailyRequests: 400,
  serviceDailyTokens: 4_000_000,
  accountConcurrent: 2,
});

// Non-secret settings from the Worker environment (strings), each bounded; anything invalid falls back to the default.
export function assistantConfigFromEnv(env = {}) {
  const int = (name, def, min, max) => {
    const raw = String(env[name] ?? '').trim();
    if (!/^\d{1,9}$/.test(raw)) return def;
    const n = Number(raw);
    return n >= min && n <= max ? n : def;
  };
  const model = String(env.PLANNER_ASSISTANT_MODEL ?? '').trim();
  return {
    enabled: env.PLANNER_ASSISTANT_ENABLED === 'true',
    model: /^[A-Za-z0-9._:-]{1,80}$/.test(model) ? model : ASSISTANT_DEFAULTS.model,
    reasoningEffort: REASONING_EFFORTS.includes(env.PLANNER_ASSISTANT_REASONING_EFFORT) ? env.PLANNER_ASSISTANT_REASONING_EFFORT : ASSISTANT_DEFAULTS.reasoningEffort,
    maxOutputTokens: int('PLANNER_ASSISTANT_MAX_OUTPUT_TOKENS', ASSISTANT_DEFAULTS.maxOutputTokens, 1000, 16000),
    timeoutMs: int('PLANNER_ASSISTANT_TIMEOUT_MS', ASSISTANT_DEFAULTS.timeoutMs, 5_000, 120_000),
    deadlineMs: ASSISTANT_DEFAULTS.deadlineMs,
    maxToolRounds: int('PLANNER_ASSISTANT_MAX_TOOL_ROUNDS', ASSISTANT_DEFAULTS.maxToolRounds, 0, 5),
    accountDailyRequests: int('PLANNER_ASSISTANT_ACCOUNT_DAILY_REQUESTS', ASSISTANT_DEFAULTS.accountDailyRequests, 0, 100_000),
    accountDailyTokens: int('PLANNER_ASSISTANT_ACCOUNT_DAILY_TOKENS', ASSISTANT_DEFAULTS.accountDailyTokens, 0, 100_000_000),
    serviceDailyRequests: int('PLANNER_ASSISTANT_SERVICE_DAILY_REQUESTS', ASSISTANT_DEFAULTS.serviceDailyRequests, 0, 10_000_000),
    serviceDailyTokens: int('PLANNER_ASSISTANT_SERVICE_DAILY_TOKENS', ASSISTANT_DEFAULTS.serviceDailyTokens, 0, 1_000_000_000),
    accountConcurrent: int('PLANNER_ASSISTANT_ACCOUNT_CONCURRENT', ASSISTANT_DEFAULTS.accountConcurrent, 1, 10),
  };
}
export const assistantSettings = (config) => ({ ...ASSISTANT_DEFAULTS, enabled: false, ...(config?.plannerAssistant ?? {}) });

export const dayOf = (now) => Math.floor(now / 86400);
const accountScope = (accountId) => `acct:${accountId}`;
export const REASONING_EFFORTS = Object.freeze(['low', 'medium', 'high']);
// A conservative upper bound of the tokens one call can use, reserved before the call. A model token always stands for
// at least one byte of text, so the input never has more tokens than the UTF-8 bytes of the whole request as sent
// (instructions, tool definitions, the answer schema and every input item, replayed reasoning included: the request's
// JSON is larger than the text it carries). Fixed framing per input item and per tool, plus a request overhead, cover the
// tokens the provider adds around them; max_output_tokens caps reasoning and answer together. This bounds the token
// budget; it is not a guaranteed monetary ceiling (prices are the provider's).
export const FRAMING = Object.freeze({ request: 512, perItem: 32, perTool: 64 });
export function estimateTokens(body, maxOutputTokens) {
  const bytes = new TextEncoder().encode(JSON.stringify(body)).byteLength;
  const items = Array.isArray(body?.input) ? body.input.length : 1;
  const tools = Array.isArray(body?.tools) ? body.tools.length : 0;
  return bytes + FRAMING.request + FRAMING.perItem * items + FRAMING.perTool * tools + maxOutputTokens;
}

// Reserves one provider call. Returns { ok: true, id, reserved } or { ok: false, reason: 'account' | 'service' | 'busy' }.
export async function reserveCall(db, { accountId, caseId, tokens, now, settings }) {
  const day = dayOf(now);
  const acct = accountScope(accountId);
  const id = newId('pac');
  const inflightSince = now - Math.ceil((settings.timeoutMs + 60_000) / 1000);
  const used = (col) => `COALESCE((SELECT ${col} FROM planner_assistant_usage WHERE scope = ? AND day = ?), 0)`;
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO planner_assistant_usage (scope, day, requests, tokens, updated_at) VALUES (?, ?, 0, 0, ?)').bind(acct, day, now),
    db.prepare("INSERT OR IGNORE INTO planner_assistant_usage (scope, day, requests, tokens, updated_at) VALUES ('service', ?, 0, 0, ?)").bind(day, now),
    db.prepare(`INSERT INTO planner_assistant_calls (id, account_id, case_id, day, reserved_tokens, status, created_at)
        SELECT ?, ?, ?, ?, ?, 'reserved', ?
        WHERE ${used('requests')} + 1 <= ? AND ${used('tokens')} + ? <= ?
          AND ${used('requests')} + 1 <= ? AND ${used('tokens')} + ? <= ?
          AND (SELECT COUNT(*) FROM planner_assistant_calls WHERE account_id = ? AND status = 'reserved' AND created_at > ?) < ?`)
      .bind(id, accountId, caseId, day, tokens, now,
        acct, day, settings.accountDailyRequests, acct, day, tokens, settings.accountDailyTokens,
        'service', day, settings.serviceDailyRequests, 'service', day, tokens, settings.serviceDailyTokens,
        accountId, inflightSince, settings.accountConcurrent),
    db.prepare('UPDATE planner_assistant_usage SET requests = requests + 1, tokens = tokens + ?, updated_at = ? WHERE day = ? AND scope IN (?, ?) AND EXISTS (SELECT 1 FROM planner_assistant_calls WHERE id = ?)')
      .bind(tokens, now, day, acct, 'service', id),
  ]);
  if (await db.prepare('SELECT 1 FROM planner_assistant_calls WHERE id = ?').bind(id).first()) return { ok: true, id, reserved: tokens };
  const a = await db.prepare('SELECT requests, tokens FROM planner_assistant_usage WHERE scope = ? AND day = ?').bind(acct, day).first();
  const s = await db.prepare("SELECT requests, tokens FROM planner_assistant_usage WHERE scope = 'service' AND day = ?").bind(day).first();
  if (Number(a?.requests ?? 0) + 1 > settings.accountDailyRequests || Number(a?.tokens ?? 0) + tokens > settings.accountDailyTokens) return { ok: false, reason: 'account' };
  if (Number(s?.requests ?? 0) + 1 > settings.serviceDailyRequests || Number(s?.tokens ?? 0) + tokens > settings.serviceDailyTokens) return { ok: false, reason: 'service' };
  return { ok: false, reason: 'busy' };
}

// Settles a reservation exactly once. charged: tokens to keep on the counters (0 releases them).
export async function settleCall(db, id, { charged, outcome, now }) {
  const token = newId('pst');
  const status = charged > 0 ? 'settled' : 'released';
  await db.batch([
    db.prepare("UPDATE planner_assistant_calls SET status = ?, charged_tokens = ?, outcome = ?, settle_token = ?, settled_at = ? WHERE id = ? AND status = 'reserved'")
      .bind(status, Math.max(0, Math.round(charged)), String(outcome).slice(0, 40), token, now, id),
    db.prepare(`UPDATE planner_assistant_usage SET tokens = MAX(0, tokens - (SELECT reserved_tokens FROM planner_assistant_calls WHERE id = ?) + ?), updated_at = ?
        WHERE day = (SELECT day FROM planner_assistant_calls WHERE id = ?)
          AND scope IN ((SELECT 'acct:' || account_id FROM planner_assistant_calls WHERE id = ?), 'service')
          AND EXISTS (SELECT 1 FROM planner_assistant_calls WHERE id = ? AND settle_token = ?)`)
      .bind(id, Math.max(0, Math.round(charged)), now, id, id, id, token),
  ]);
}

// Today's usage of one account against its ceilings (no provider call, no write).
export async function usageToday(db, accountId, now, settings) {
  const day = dayOf(now);
  const a = await db.prepare('SELECT requests, tokens FROM planner_assistant_usage WHERE scope = ? AND day = ?').bind(accountScope(accountId), day).first();
  return {
    day: new Date(day * 86400 * 1000).toISOString().slice(0, 10),
    requests: { used: Number(a?.requests ?? 0), limit: settings.accountDailyRequests },
    tokens: { used: Number(a?.tokens ?? 0), limit: settings.accountDailyTokens },
    resets_at: (day + 1) * 86400,
  };
}
