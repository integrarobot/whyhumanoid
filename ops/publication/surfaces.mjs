// Where a reader meets Atlas (Deployments and everything built from it), taken from the code and the published tree.
//   node --no-warnings ops/publication/surfaces.mjs [full commit id]
// A new API route, MCP tool, CLI command or bundled data file nobody has classified is a problem, not a silent gap.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { fromCommit } from './package.mjs';

// d1: imported rows. site: a published file, read directly or through the Worker. worker: data inside the deployed
// Worker. private: a customer's record that quotes Atlas; it must never be rewritten.
export const API = {
  '/v1/datasets': 'worker', '/v1/datasets/<id>': 'd1', '/v1/datasets/<id>/preview': 'd1', '/v1/deployments/<id>/scope': 'd1',
  '/v1/relations': 'd1', '/v1/relations/preview': 'd1', '/v1/search': 'd1 worker', '/v1/evidence/query': 'd1', '/v1/evidence/contract': 'worker',
  '/v1/agent/task-plan': 'd1', '/v1/verification': 'worker', '/v1/release': 'worker', '/v1/access': 'worker', '/v1/atlases': 'worker',
  '/v1/atlases/commercial-evidence': 'worker', '/v1/atlases/deployment-data-pilot': 'worker',
  '/v1/atlases/deployment-programs': 'site', '/v1/atlases/deployment-robot-types': 'site', '/v1/atlases/other-robots': 'site',
  '/v1/atlases/commercial-offers': 'site', '/v1/atlases/manufacturing': 'site', '/v1/offers': 'site', '/v1/offers/compare': 'site',
  '/v1/offers/changes': 'site', '/v1/offers/<id>': 'site', '/v1/capabilities': 'site',
  '/v1/watchlists': 'd1 site private', '/v1/planner': 'd1 site private', '/v1/industrial': 'd1 site private',
};
// Same Worker, no Deployments content.
export const OTHER_API = ['/v1/atlases/datasets', '/v1/atlases/software', '/v1/atlases/actuation-supply-chain', '/v1/atlases/tactile-sensing-supply-chain',
  '/v1/atlases/battery-supply-chain', '/v1/atlases/force-torque-sensing-supply-chain', '/v1/atlases/power-electronics-motor-control-supply-chain',
  '/v1/news', '/v1/contact', '/v1/newsletter', '/v1/reports', '/v1/site-visits', '/v1/community', '/v1/admin', '/v1/ops', '/v1/billing', '/v1/me',
  '/v1/auth', '/v1/api-keys', '/v1/account', '/v1/stripe', '/v1/checkout', '/v1/orders'];
export const MCP = {
  list_categories: 'worker', search_catalogue: 'd1 worker', get_rows: 'd1', get_atlas: 'site worker', get_relations: 'd1', query_evidence: 'd1',
  find_offers: 'site', get_offer: 'site', compare_offers: 'site', offer_changes: 'site', robot_capabilities: 'site',
  list_watchlists: 'private', find_watch_targets: 'd1 site', get_watchlist_changes: 'd1 site private', create_watchlist: 'private', update_watchlist: 'private',
  mark_watchlist_reviewed: 'private', delete_watchlist: 'private', get_deployment_plan: 'private', get_deployment_plan_gaps: 'private',
};
export const OTHER_MCP = ['account_status', 'get_evaluated_configurations', 'compare_evaluated_results', 'benchmark_evidence_events',
  // Private drafts about benchmark results, and the separate Planner intake server (/mcp/planner).
  'get_acceptance_trial_drafts', 'create_acceptance_trial_draft', 'update_acceptance_trial_draft', 'delete_acceptance_trial_draft',
  'get_deployment_plan_schema', 'edit_deployment_plan', 'prepare_deployment_report', 'attach_chatgpt_project_file', 'begin_deployment_media',
  'upload_deployment_media_chunk', 'complete_deployment_media', 'request_deployment_report'];
export const CLI = { categories: 'worker', search: 'd1 worker', rows: 'd1', atlas: 'site worker', offers: 'site', offer: 'site', 'compare-offers': 'site', 'offer-changes': 'site', capabilities: 'site', watchlists: 'd1 site private' };
export const OTHER_CLI = ['evaluations', 'compare-results', 'evidence-events', 'account'];
// Data files compiled into the Worker: they change only when the Worker is deployed, whatever D1 and the site say.
export const BUNDLED = {
  'data/verification/claims.json': 'verification notes beside rows', 'data/humanoids-catalogue.json': 'verification scope', 'data/pages.json': 'page links in verification',
  'data/companies/search.json': 'company search', 'data/datasets/atlas.json': 'dataset search', 'data/reports/atlas.json': 'report search',
  'tools/permalinks.json': 'links in search results', 'tools/commercial-evidence.json': 'commercial-evidence atlas',
  'tools/investment-review.json': 'search labels', 'tools/display-translations.json': 'search labels',
};

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { maxBuffer: 1e9 }).toString();
// The path a route pattern answers, with its variable parts named.
export const pathOf = (pattern) => pattern.replace(/^\^|\$$/g, '').replace(/\\\//g, '/').replace(/\\\./g, '.').replace(/\((?:[^()]|\([^()]*\))*\)/g, '<id>');
export function routesIn(source) {
  return [...source.matchAll(/'(?:GET|POST|PUT|PATCH|DELETE)',\s*\/((?:\\.|[^/\\])+)\//g)].map((m) => pathOf(m[1])).filter((p) => p.startsWith('/v1/'));
}
const under = (path, list) => list.some((p) => path === p || path.startsWith(`${p}/`));
export function unclassified({ routes, tools, commands, bundled }) {
  const groups = ['/v1/watchlists', '/v1/planner', '/v1/industrial'];
  return [
    ...routes.filter((p) => !(p in API) && !under(p, OTHER_API) && !under(p, groups)).map((p) => `route ${p}`),
    ...tools.filter((t) => !(t in MCP) && !OTHER_MCP.includes(t)).map((t) => `tool ${t}`),
    ...commands.filter((c) => !(c in CLI) && !OTHER_CLI.includes(c)).map((c) => `command ${c}`),
    ...bundled.filter((f) => !(f in BUNDLED)).map((f) => `bundled ${f}`),
  ].filter((x, i, all) => all.indexOf(x) === i);
}
export function codeSurfaces(dir, commit) {
  const files = git(dir, 'ls-tree', '-r', '--name-only', commit, 'server/src').split('\n').filter((f) => f.endsWith('.js'));
  const text = files.map((f) => git(dir, 'show', `${commit}:${f}`));
  const mcp = git(dir, 'show', `${commit}:server/src/mcp.js`), cli = git(dir, 'show', `${commit}:agents/whyhumanoid.mjs`);
  return {
    routes: text.flatMap(routesIn), tools: [mcp, ...text.filter((t) => t.includes('registerTool('))].flatMap((t) => [...t.matchAll(/(?:registerTool|\btool|\bregister)\('([a-z_]+)'/g)]).map((m) => m[1]),
    commands: [...cli.matchAll(/command === '([a-z-]+)'/g)].map((m) => m[1]),
    bundled: text.flatMap((t) => [...t.matchAll(/from '(?:\.\.\/)+((?:data|tools)\/[^']+\.json)'/g)].map((m) => m[1])),
  };
}
// Published files that name a case, link its page or read its data.
export function siteSurfaces(files) {
  const read = (p) => JSON.parse(files.find((f) => f.path === p).bytes);
  const ids = new Set(read('data/preview/deployments.json').rows.flatMap((r) => [r.record_id, r.deployment_id]));
  const pages = new Set(files.map((f) => /^deployments\/([^/]+)\/index\.html$/.exec(f.path)?.[1]).filter((s) => s && !['safety', 'document-a-deployment', 'buyers', 'humanoids'].includes(s)));
  const groups = {};
  for (const { path, bytes } of files) {
    if (!/\.(html|json|csv|m?js|md|txt|xml|svg)$/.test(path)) continue;
    const text = bytes.toString('utf8'), found = [];
    if ([...text.matchAll(/\/deployments\/([a-z0-9-]+)\//g)].some((m) => pages.has(m[1]))) found.push('links');
    if ((text.match(/\b(?:dep|rec)_[a-z0-9_]+/g) ?? []).some((x) => ids.has(x)) || /\bdu_[0-9a-f]{12}\b/.test(text)) found.push('ids');
    if (/data\/(deployments\/|robot-deployments|public\/projection|preview\/(deployments|entities|evidence-links))|v1\/(relations|datasets\/(deployments|entities|evidence-links|deployment-updates)|atlases\/(deployment|commercial-evidence))/.test(text)) found.push('reads');
    if (!found.length) continue;
    const root = path.includes('/') ? path.split('/')[0] : path, g = groups[root] ??= { files: 0, links: 0, ids: 0, reads: 0 };
    g.files++; for (const f of found) g[f]++;
  }
  return groups;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const commit = process.argv[2] ?? git('.', 'rev-parse', 'HEAD').trim(), code = codeSurfaces('.', commit), problems = unclassified(code);
  console.table(siteSurfaces(fromCommit('.', commit)));
  console.log(problems.length ? `Not classified:\n${problems.join('\n')}` : `Classified: ${new Set(code.routes).size} routes, ${new Set(code.tools).size} MCP tools, ${new Set(code.commands).size} commands, ${new Set(code.bundled).size} bundled files.`);
  process.exitCode = problems.length ? 1 : 0;
}
