#!/usr/bin/env node
// Why Humanoid? command-line tool (25 Nov 2026). One file, no dependencies, Node.js 18 or later.
// Reads the catalogue through the public HTTP API with your agent API key, under the same subscription as the web app:
// complete Deployments with an active subscription, the public catalogue without one.
//
//   curl -fsSLO https://whyhumanoid.com/agents/whyhumanoid.mjs
//   export WHYHUMANOID_API_KEY=whk_...        # from https://whyhumanoid.com/app/#keys (optional for public data)
//   node whyhumanoid.mjs categories
//   node whyhumanoid.mjs search "pallet" --category deployments
//   node whyhumanoid.mjs rows deployments --limit 5
//   node whyhumanoid.mjs atlas reports
//   node whyhumanoid.mjs account
//   node whyhumanoid.mjs watchlists list    # needs a key with a watchlist grant
//
// Output is JSON on stdout. Fair use: 60 requests a minute and 5,000 a day per key. Help: javier@integrarobot.com

const VERSION = '1.1.0';
const HELP = `Why Humanoid? CLI ${VERSION}

Usage: node whyhumanoid.mjs <command> [options]

Commands
  categories                       Tables and published atlases, and what your access reads from each
  search <words> [--category id] [--tags a,b] [--page n]
                                   Search across categories
  rows <table> [--query text] [--limit n] [--offset n]
                                   Rows of one table (e.g. deployments, hardware, humanoids, software)
  atlas <benchmark-models|deployment-programs|deployment-robot-types|software|datasets|benchmarks|simulators|reports|integrators|evolution|other-robots|commercial-offers|manufacturing|actuation-supply-chain|tactile-sensing-supply-chain|battery-supply-chain|force-torque-sensing-supply-chain|power-electronics-motor-control-supply-chain>
                                   A published atlas (public)
  offers [--task id] [--modality m] [--territory CC] [--provider ref] [--model ref] [--query words] [--limit n]
                                   Commercial offers: purchase, rental, RaaS and robot-delivered services (public)
  offer <off_...|ofv_..._vN>       One offer: charges, who does what, sources and gaps (public)
  compare-offers <id,id[,id,id]> [--task id] [--territory CC] [--period-months n] [--robots n]
                 [--output-quantity n --output-unit accepted_inspection] [--operating-hours n]
                                   Fit, eligibility and cost comparability; never a winner (public)
  offer-changes [--basis recorded|published] [--since YYYY-MM-DD]
                                   New offers, versions and withdrawals (public)
  evaluations [--benchmark bm-…|--protocol bp-…|--configuration cfg-…|--result res-…]
                                   Benchmark protocols, evaluated configurations, roles and dependencies, verification methods, derived metrics and source contrasts (public)
  compare-results <res-…> <res-…>  Whether two results may be compared and why; never a ranking (public)
  evidence-events [--benchmark bm-…]
                                   Published changes to benchmark evidence (public)
  capabilities [operation] [--task text] [--capability cap-…] [--interface id] [--robot ref] [--territory CC]
               [--since YYYY-MM-DD] [--detail brief|full]
                                   Robot tasks and agent capabilities: find_capabilities, check_agent_compatibility,
                                   get_capability_history, assess_task_feasibility or get_relevant_changes; without
                                   an operation, the accepted values (public). find_capabilities and
                                   assess_task_feasibility are brief unless you ask for --detail full
  account                          Your access and subscription state (needs a key)
  watchlists list | targets <type> [--query text] | show <wl_id>
             changes <wl_id> [--view since_review|history] [--from d] [--to d] [--limit n] [--cursor c]
             create --name text --criteria type:value[,type:value] [--match any|all]
                                   (criteria types also include benchmark, benchmark_protocol,
                                   evaluated_configuration, evaluation_task, software_profile and commercial_offer)
             edit <wl_id> [--name text] [--criteria ...] [--match any|all] [--revision n]
             review <wl_id> --token <review_token from changes> | delete <wl_id>
                                   Your private watchlists (needs a key with a watchlist grant: read, or write
                                   for create, edit, review and delete). Deployment types: company, robot, deployment, sector,
                                   task_category, country. Reading never marks changes reviewed.

Options
  --api <url>     API origin (default https://whyhumanoid-premium.javier-198.workers.dev)
  --profile <id> Exact software profile, with atlas software
  --node <id>    Exact node asc_n_..., tsc_n_..., bsc_n_..., ftsc_n_... or pesc_n_..., with a supply chain atlas
  --component <id> Exact Components id CMP-..., with a supply chain atlas (actuation, tactile sensing, battery, force/torque sensing or power electronics)
  --site <url>    Site origin for atlases (default https://whyhumanoid.com)
  --key <key>     API key (default: the WHYHUMANOID_API_KEY environment variable)

Fair use: 60 requests a minute and 5,000 a day per key. Help: javier@integrarobot.com`;

const ATLASES = { 'benchmark-models': '/data/benchmarks/model-evidence.json', 'deployment-programs': '/data/deployments/programs.json', 'deployment-robot-types': '/data/deployments/robot-scope.json', software: '/data/software/atlas.json', manufacturing: '/data/companies/manufacturing.json', datasets: '/data/datasets/atlas.json', benchmarks: '/data/benchmarks/atlas.json', simulators: '/data/simulators/atlas.json', reports: '/data/reports/atlas.json', integrators: '/data/integrators/atlas.json', evolution: '/data/evolution/charts.json', 'other-robots': '/data/other-robots/atlas.json', 'commercial-offers': '/data/commercial-offers/atlas.json', 'actuation-supply-chain': '/data/components/actuation-supply-chain.json', 'tactile-sensing-supply-chain': '/data/components/tactile-sensing-supply-chain.json', 'battery-supply-chain': '/data/components/battery-supply-chain.json', 'force-torque-sensing-supply-chain': '/data/components/force-torque-sensing-supply-chain.json', 'power-electronics-motor-control-supply-chain': '/data/components/power-electronics-motor-control-supply-chain.json' };

function parse(argv) {
  const positional = [];
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a.startsWith('--')) { opts[a.slice(2)] = argv[i + 1]; i += 1; }
    else positional.push(a);
  }
  return { positional, opts };
}

async function call(base, path, key, { method = 'GET', body: payload } = {}) {
  const headers = { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(payload !== undefined ? { 'content-type': 'application/json' } : {}) };
  const response = await fetch(new URL(path, base), { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) throw new Error('The API key was refused (unknown, revoked or expired). Create a new one at https://whyhumanoid.com/app/#keys');
  if (response.status === 403 && /^watchlist_/.test(body.error ?? '')) throw new Error(`${body.detail ?? 'This key has no watchlist access.'} Manage it at https://whyhumanoid.com/app/#keys`);
  if (response.status === 403) throw new Error('This needs an active data subscription: https://whyhumanoid.com/subscribe/');
  if (response.status === 429) throw new Error(`Fair-use limit reached; try again in ${response.headers.get('retry-after') ?? 'a few'} seconds.`);
  if (!response.ok) throw new Error(`The API answered ${response.status} (${body.error ?? 'error'}${body.detail ? `: ${typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)}` : ''}). Help: javier@integrarobot.com`);
  return body;
}

export async function run(argv, { env = process.env, out = (s) => process.stdout.write(s) } = {}) {
  const { positional, opts } = parse(argv);
  const [command, ...args] = positional;
  if (opts.help || !command) { out(`${HELP}\n`); return 0; }
  const api = opts.api ?? env.WHYHUMANOID_API ?? 'https://whyhumanoid-premium.javier-198.workers.dev';
  const site = opts.site ?? env.WHYHUMANOID_SITE ?? 'https://whyhumanoid.com';
  const key = opts.key ?? env.WHYHUMANOID_API_KEY ?? '';
  let result;
  if (command === 'categories') {
    const list = await call(api, '/v1/datasets', key);
    result = { tables: list.datasets.filter((d) => d.offer), atlases: Object.keys(ATLASES) };
  } else if (command === 'search') {
    if (!args.length) throw new Error('search needs words to look for');
    const p = new URLSearchParams({ q: args.join(' '), page: opts.page ?? '1' });
    if (opts.category) p.set('category', opts.category);
    if (opts.tags) p.set('tags', opts.tags);
    result = await call(api, `/v1/search?${p}`, key);
  } else if (command === 'rows') {
    const [table] = args;
    if (!/^[a-z0-9-]+$/.test(table ?? '')) throw new Error('rows needs a table id, e.g. deployments');
    const p = new URLSearchParams({ limit: opts.limit ?? '25', offset: opts.offset ?? '0' });
    if (opts.query) p.set('q', opts.query);
    // Free tables and, with a subscription, Deployments and Components in full; otherwise their public rows.
    try {
      result = await call(api, `/v1/datasets/${table}?${p}`, key);
    } catch (error) {
      if (!/subscription|refused/.test(error.message) || key) throw error;
      const preview = await call(api, `/v1/datasets/${table}/preview`, '');
      const offset = Number(opts.offset ?? 0);
      result = { ...preview, rows: preview.rows.slice(offset, offset + Number(opts.limit ?? 25)), note: 'Public fields only. Every field comes with the data subscription.' };
    }
  } else if (command === 'atlas') {
    const [name] = args;
    if (!ATLASES[name]) throw new Error(`atlas needs one of: ${Object.keys(ATLASES).join(', ')}`);
    if (name === 'software') {
      if (opts.node !== undefined || opts.component !== undefined) throw new Error('--node and --component are for atlas actuation-supply-chain, tactile-sensing-supply-chain, battery-supply-chain, force-torque-sensing-supply-chain or power-electronics-motor-control-supply-chain only');
      const p = new URLSearchParams();
      if (opts.profile !== undefined) p.set('profile', opts.profile);
      result = await call(api, `/v1/atlases/software${p.size ? '?' + p : ''}`, key);
    } else if (name === 'actuation-supply-chain' || name === 'tactile-sensing-supply-chain' || name === 'battery-supply-chain' || name === 'force-torque-sensing-supply-chain' || name === 'power-electronics-motor-control-supply-chain') {
      if (opts.profile !== undefined) throw new Error('--profile is for atlas software only');
      if (opts.node !== undefined && opts.component !== undefined) throw new Error('use --node or --component, not both');
      const p = new URLSearchParams();
      if (opts.node !== undefined) p.set('node', opts.node);
      if (opts.component !== undefined) p.set('component', opts.component);
      result = await call(api, `/v1/atlases/${name}${p.size ? '?' + p : ''}`, key);
    } else {
      if (opts.profile !== undefined) throw new Error('--profile is for atlas software only');
      if (opts.node !== undefined || opts.component !== undefined) throw new Error('--node and --component are for atlas actuation-supply-chain, tactile-sensing-supply-chain, battery-supply-chain, force-torque-sensing-supply-chain or power-electronics-motor-control-supply-chain only');
      const response = await fetch(new URL(ATLASES[name], site));
      if (!response.ok) throw new Error(`The site answered ${response.status}`);
      result = await response.json();
    }
  } else if (command === 'offers' || command === 'offer' || command === 'compare-offers' || command === 'offer-changes') {
    // Commercial offers (2 Dec 2026): the same service as /v1/offers and the MCP tools; options map to its parameters.
    const map = { task: 'task', modality: 'modality', territory: 'territory', provider: 'provider', model: 'model', query: 'q', limit: 'limit', offset: 'offset', operation: 'operation', status: 'status', 'period-months': 'period_months', robots: 'robots', 'output-quantity': 'output_quantity', 'output-unit': 'output_unit', 'operating-hours': 'operating_hours', basis: 'basis', since: 'since' };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(opts)) if (map[k] && v !== undefined) p.set(map[k], v);
    if (command === 'offer') {
      if (!/^(off|ofv)_[a-z0-9_-]+$/.test(args[0] ?? '')) throw new Error('offer needs an offer id (off_...) or a version id (ofv_..._vN)');
      result = await call(api, `/v1/offers/${args[0]}`, key);
    } else if (command === 'compare-offers') {
      if (!args[0]) throw new Error('compare-offers needs two to four offer ids separated by commas');
      p.set('offers', args[0]);
      result = await call(api, `/v1/offers/compare?${p}`, key);
    } else {
      result = await call(api, `${command === 'offers' ? '/v1/offers' : '/v1/offers/changes'}${[...p].length ? `?${p}` : ''}`, key);
    }
  } else if (command === 'evaluations' || command === 'compare-results' || command === 'evidence-events') {
    // Evaluated configurations (7 Dec 2026): the same service as the HTTP routes and the MCP tools.
    const p = new URLSearchParams();
    if (command === 'compare-results') {
      if (args.length !== 2) throw new Error('compare-results needs two result ids (res-...)');
      p.set('a', args[0]); p.set('b', args[1]);
      result = await call(api, `/v1/evaluations/compare?${p}`, key);
    } else {
      for (const k of command === 'evaluations' ? ['benchmark', 'protocol', 'configuration', 'result'] : ['benchmark']) if (opts[k] !== undefined) p.set(k, opts[k]);
      result = await call(api, `/v1/atlases/${command === 'evaluations' ? 'evaluated-configurations' : 'benchmark-evidence-events'}${[...p].length ? `?${p}` : ''}`, key);
    }
  } else if (command === 'capabilities') {
    // Robot tasks and agent capabilities (17 Dec 2026): the same service as /v1/capabilities and the MCP tool.
    const p = new URLSearchParams();
    if (args[0] !== undefined) p.set('op', args[0]);
    for (const k of ['task', 'capability', 'interface', 'robot', 'territory', 'since', 'detail']) if (opts[k] !== undefined) p.set(k, opts[k]);
    result = await call(api, `/v1/capabilities${[...p].length ? `?${p}` : ''}`, key);
  } else if (command === 'watchlists') {
    // Private watchlists (7 Dec 2026): the same routes as the web app; the key needs an explicit watchlist grant.
    if (!key) throw new Error('watchlists needs an API key with a watchlist grant (WHYHUMANOID_API_KEY or --key)');
    const [sub, id] = args;
    const wl = (x) => { if (!/^wl_[A-Za-z0-9_-]{6,64}$/.test(x ?? '')) throw new Error(`watchlists ${sub} needs a watchlist id (wl_...)`); return x; };
    const criteria = (raw) => String(raw ?? '').split(',').map((c) => c.trim()).filter(Boolean).map((c) => {
      const i = c.indexOf(':');
      if (i < 1) throw new Error('--criteria is type:value[,type:value], e.g. company:mfr_example,country:Japan');
      return { type: c.slice(0, i), value: c.slice(i + 1) };
    });
    if (sub === 'list' || sub === undefined) result = await call(api, '/v1/watchlists', key);
    else if (sub === 'targets') {
      const p = new URLSearchParams({ type: id ?? '' });
      if (opts.query) p.set('q', opts.query);
      result = await call(api, `/v1/watchlists/targets?${p}`, key);
    } else if (sub === 'show') result = await call(api, `/v1/watchlists/${wl(id)}`, key);
    else if (sub === 'changes') {
      const p = new URLSearchParams();
      for (const k of ['view', 'from', 'to', 'limit', 'cursor']) if (opts[k] !== undefined) p.set(k, opts[k]);
      result = await call(api, `/v1/watchlists/${wl(id)}/changes${[...p].length ? `?${p}` : ''}`, key);
    } else if (sub === 'create') {
      if (!opts.name || !opts.criteria) throw new Error('watchlists create needs --name and --criteria');
      result = await call(api, '/v1/watchlists', key, { method: 'POST', body: { name: opts.name, criteria: criteria(opts.criteria), ...(opts.match ? { match: opts.match } : {}) } });
    } else if (sub === 'edit') {
      const b = {};
      if (opts.name !== undefined) b.name = opts.name;
      if (opts.match !== undefined) b.match = opts.match;
      if (opts.criteria !== undefined) b.criteria = criteria(opts.criteria);
      if (opts.revision !== undefined) b.revision = Number(opts.revision);
      if (!Object.keys(b).length) throw new Error('watchlists edit needs --name, --criteria or --match');
      result = await call(api, `/v1/watchlists/${wl(id)}`, key, { method: 'PATCH', body: b });
    } else if (sub === 'review') {
      if (!opts.token) throw new Error('watchlists review needs --token, the review_token of a since_review page you read');
      result = await call(api, `/v1/watchlists/${wl(id)}/review`, key, { method: 'POST', body: { review_token: opts.token } });
    } else if (sub === 'delete') result = await call(api, `/v1/watchlists/${wl(id)}`, key, { method: 'DELETE' });
    else throw new Error('watchlists needs list, targets, show, changes, create, edit, review or delete');
  } else if (command === 'account') {
    if (!key) throw new Error('account needs an API key (WHYHUMANOID_API_KEY or --key)');
    result = await call(api, '/v1/me', key);
  } else {
    throw new Error(`Unknown command "${command}". Run with --help.`);
  }
  out(`${JSON.stringify(result, null, 2)}\n`);
  return 0;
}

// Run as a program (not when imported by a test).
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('whyhumanoid.mjs')) {
  // exitCode, not exit(): a large JSON written to a pipe must be flushed before the process ends.
  run(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
