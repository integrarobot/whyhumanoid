// Watchlist MCP tools (WH-WATCHLISTS-20261207): the same service, ownership, grants and content scope as the HTTP
// routes. Registered only for a connection with watchlist access: a session token, an API key with an explicit grant,
// or an OAuth connection with watchlists:read or watchlists:write. Write tools only with write access.
import { z } from 'zod';
import { HttpError } from '../http.js';
import { CRITERION_TYPES, LIMITS, MATCH_MODES, REVIEW_TOKEN_MAX } from './model.js';
import {
  createWatchlist, deleteWatchlist, getWatchlist, listWatchlists, markReviewed, updateWatchlist, watchAccessOf, watchTargets, watchlistChanges,
} from './service.js';

const out = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
const failed = (e) => {
  if (e instanceof HttpError) return { ...out({ error: e.code, ...(e.body ?? {}) }), isError: true };
  throw e;
};
const run = (fn) => async (args) => { try { return out(await fn(args)); } catch (e) { return failed(e); } };

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const id = z.string().regex(/^wl_[A-Za-z0-9_-]{6,64}$/).describe('Watchlist id, from list_watchlists');
const criterion = z.object({
  type: z.enum(CRITERION_TYPES).describe('Deployments: company, robot (catalogue robot model), deployment (case), sector, task_category or country (deployment country). Benchmark evidence: benchmark, benchmark_protocol, evaluated_configuration or evaluation_task. Software, agent interfaces and capabilities: software_profile. Offers: commercial_offer. match all cannot mix these four families.'),
  value: z.string().max(200).describe('The id from find_watch_targets (companies, robots, cases, benchmarks, protocols, configurations, benchmark tasks, software profiles and commercial offers) or the exact recorded value (sectors, task categories, countries). Regions are not accepted.'),
}).strict();

// scope: 'full' or 'public' content for this connection (the catalogue access decision).
export async function registerWatchlistTools(server, { db, account, now, scope, fetchPublic = null }) {
  if (!account) return;
  const access = await watchAccessOf(db, account);
  if (access === 'none') return;
  const o = { scope, now, fetchPublic };
  const tool = (name, title, annotations, description, inputSchema, fn) => server.registerTool(name, { title, annotations: { title, ...annotations }, description, inputSchema }, run(fn));

  tool('list_watchlists', 'List my watchlists', READ,
    `Your saved watchlists (at most ${LIMITS.lists}), with their criteria, match rule, review state and counts of matched and unread changes. Coverage: reviewed Deployments case history milestones, published benchmark evidence milestones, reviewed software events and commercial offer versions. Reading never marks anything reviewed.`,
    {}, () => listWatchlists(db, account, o));
  tool('find_watch_targets', 'Find things to follow', READ,
    'Choices for a watchlist criterion, from public catalogue values: companies and robot models (stable ids from the Deployments relations graph), deployment cases, sectors, task categories and deployment countries; benchmarks, benchmark protocols, evaluated configurations and benchmark tasks (ids from the published benchmark evidence); software profiles and commercial offers (exact published ids). Use the returned id as the criterion value.',
    { type: z.enum(CRITERION_TYPES), query: z.string().max(100).optional().describe('Optional text to filter names') },
    ({ type, query }) => watchTargets(db, { type, q: query ?? '' }, { fetchPublic }));
  tool('get_watchlist_changes', 'Read watchlist changes', READ,
    'Matched changes of one watchlist. view since_review (default): changes published after your last explicit review, oldest first, with a review_token for the page. view history: every matched milestone including historical backfill, newest source date first, optional from/to on source publication dates. Each item says what changed, its sources and dates, its evidence status and why it matched. Software and offer items add decision_impact (which conclusions of an assessment to revisit, recheck, hold or leave), missing_evidence and next_check; a withdrawn offer reopens the economics and keeps earlier technical evidence. Impact is guidance: it approves nothing and changes no plan. Never marks anything reviewed.',
    {
      watchlist_id: id,
      view: z.enum(['since_review', 'history']).optional(),
      from: z.string().max(10).optional().describe('history only: YYYY, YYYY-MM or YYYY-MM-DD'),
      to: z.string().max(10).optional().describe('history only: YYYY, YYYY-MM or YYYY-MM-DD'),
      limit: z.number().int().min(LIMITS.page.min).max(LIMITS.page.max).optional(),
      cursor: z.string().max(600).optional().describe('next_cursor of the previous page'),
    },
    ({ watchlist_id: w, ...params }) => watchlistChanges(db, account, w, params, o));
  if (access !== 'write') return;
  tool('create_watchlist', 'Create a watchlist', WRITE,
    'Save a new watchlist for this account. match any = at least one criterion matches; all = every criterion matches. Changes already published become history; only later publications appear as new.',
    { name: z.string().max(LIMITS.name), match: z.enum(MATCH_MODES).optional(), criteria: z.array(criterion).min(1).max(LIMITS.criteria) },
    (args) => createWatchlist(db, account, args, o));
  tool('update_watchlist', 'Edit a watchlist', WRITE,
    'Rename a watchlist or replace its criteria or match rule. Pass revision (from the last read) to refuse the edit if someone else changed it meanwhile. Editing criteria keeps the review boundary and invalidates earlier review tokens and cursors.',
    { watchlist_id: id, name: z.string().max(LIMITS.name).optional(), match: z.enum(MATCH_MODES).optional(), criteria: z.array(criterion).min(1).max(LIMITS.criteria).optional(), revision: z.number().int().min(1).optional() },
    ({ watchlist_id: w, ...body }) => updateWatchlist(db, account, w, body, o));
  tool('mark_watchlist_reviewed', 'Mark watchlist changes reviewed', WRITE,
    'Move the review boundary of one watchlist up to the review_token of a since_review page you read. Only that page and earlier ones are covered; later pages and new publications stay unread for every client.',
    { watchlist_id: id, review_token: z.string().max(REVIEW_TOKEN_MAX).describe('The opaque review_token of a since_review page, as returned') },
    ({ watchlist_id: w, review_token }) => markReviewed(db, account, w, { review_token }, o));
  tool('delete_watchlist', 'Delete a watchlist', { ...WRITE, destructiveHint: true },
    'Delete one of your watchlists and its review state. It cannot be undone. Catalogue data is never affected.',
    { watchlist_id: id },
    ({ watchlist_id: w }) => deleteWatchlist(db, account, w));
}

export { getWatchlist };
