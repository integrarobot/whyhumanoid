// Synthetic world for the tests: two D1 databases running the real migrations, API route and importer, a model of the
// site destination and a reviewer key. No network, workbook, credentials or real rows.
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../../server/src/app.js';
import { importFromWorkbook } from '../../server/src/worker.js';
import { runImport } from '../../server/src/import/run.js';
import { DATASETS_BY_ID } from '../../server/src/datasets.js';
import { createTestDb, fixtureWorkbook, T0 } from '../../server/test/helpers.js';
import { installAdmission } from '../../server/test/admission-fixtures.js';
import { tabTags } from '../cloud/pages-admission.mjs';
import { coordinator, importPayload, schema, sign, snapshotId, snapshotIndex } from './coordinator.mjs';
import { archive, manifestOf, sha256 } from './package.mjs';
import { pointerSchema, pointerSite } from './sites.mjs';

export const TARGET = 'pages-production';
const SHA = 'a'.repeat(40);
const TABS_KEY = 'synthetic-tabs-key-of-32-bytes-or-more';
export const keys = { review: Buffer.alloc(32, 1), tabs: Buffer.from(TABS_KEY) };
export const page = (over = {}) => Object.entries({ 'index.html': 'home', 'data/a.json': '{"v":1}', 'news/index.html': 'news 1',
  'companies/x/index.html': 'x', 'assets/site.css': 'a{}', 'sitemap.xml': '<x/>', ...over }).filter(([, v]) => v !== null).map(([path, v]) => ({ path, bytes: Buffer.from(v) }));
const stocks = DATASETS_BY_ID.get('stocks');
export const book = (description) => {
  const values = fixtureWorkbook({ rowsPerTab: 3 });
  if (description) { const at = stocks.headers.indexOf('DESCRIPTION'); values[stocks.tab] = values[stocks.tab].map((r, i) => (i === 2 ? r.map((v, k) => (k === at ? description : v)) : r)); }
  return values;
};
export const tabsOf = (values) => Object.entries(values);

export async function world({ file = ':memory:' } = {}) {
  const db = new DatabaseSync(file);
  db.exec(schema + pointerSchema);
  const co = coordinator(db, { target: TARGET });
  const site = pointerSite(db, (target, generation, approval, digest) => Boolean(db.prepare(
    "SELECT 1 FROM publication p JOIN step s ON s.generation=p.generation WHERE p.target=? AND p.generation=? AND p.approval=? AND p.artifact=? AND p.state='pending' AND s.state='pending'").get(target, generation, approval, digest)));
  site.synthetic = true;
  const live = book(), first = page();
  const digest = site.baseline(TARGET, archive(first), 1);
  co.adopt({ digest, snapshot: snapshotId(snapshotIndex(tabsOf(live))), generation: 1 });
  const w = { db, co, site, live, files: first, runs: 100, now: 1000, env: {}, served: () => sha256(archive(w.files)) };
  for (const environment of ['test', 'production']) {
    const d1 = createTestDb();
    const seeded = await runImport(d1, live, T0);
    if (!seeded.ok) throw Error(seeded.error);
    await installAdmission(d1, ['stocks']);
    w.env[environment] = { d1, description: async () => {
      const rows = (await d1.prepare("SELECT data FROM premium_rows WHERE dataset='stocks' ORDER BY position").all()).results.map((r) => r.data);
      if (rows.length < 2) throw Error('no stocks rows');
      return rows.some((r) => r.includes('A reviewed description')) ? 'new' : rows.some((r) => r.includes('typed') || r.includes('old values')) ? 'other' : 'old';
    } };
  }
  return w;
}

// The workflow run: the real route with the real importer; only the token check and the Google response are synthetic.
export function dispatch(w, { environment, run, body, values, attempt = '1', event = 'workflow_dispatch', sha = SHA, loseAnswer = false }) {
  const { d1 } = w.env[environment];
  const env = { WORKBOOK_ID: 'book', IMPORT_ENVIRONMENT: environment, IMPORT_MAC_KEY: TABS_KEY, DB: d1 };
  const app = createApp({
    db: d1, config: { allowedOrigins: [], guardWorkbook: true, workbookId: 'book', importEnvironment: environment }, gateway: {}, mailer: {},
    importAuth: async () => ({ ok: true, claims: { ref: 'refs/heads/main', run_id: run, run_attempt: attempt, event_name: event, sha } }),
    clock: () => T0 + 9, log: { error() {}, warn() {} },
    importNow: async (token, relations, scoped) => {
      const real = globalThis.fetch;
      globalThis.fetch = async (url) => Response.json({ valueRanges: new URL(url).searchParams.getAll('ranges').map((r) => ({ values: values[r.replace(/^'|'.*$/g, '')] })) });
      let result;
      try { result = await importFromWorkbook(env, T0 + 9, token, relations, scoped); } finally { globalThis.fetch = real; }
      if (loseAnswer) throw Error('connection lost');
      return result;
    },
  });
  return app(new Request('https://api.test/v1/admin/import', { method: 'POST', body: JSON.stringify(body),
    headers: { authorization: 'Bearer fixture', 'x-google-access-token': 'fixture', 'content-type': 'application/json' } })).then(async (r) => ({ status: r.status, ...(await r.json()) }));
}

// What the independent reviewer does, with a key the compiler, the runs and the adapter never hold.
export function reviewImport(w, step, values, over = {}) {
  const index = snapshotIndex(tabsOf(values)), datasets = JSON.parse(step.scope), run = String(++w.runs);
  const tabs = datasets.map((d) => { const { tab } = DATASETS_BY_ID.get(d); return [tab, values[tab]]; });
  const body = { datasets, dry_run: step.action === 'dry' };
  const bodyHash = sha256(JSON.stringify(body)), sourceHash = sha256('book');
  const signature = sign(keys.review, importPayload(step, w.co.turn(step.turn), { run, sha: SHA, bodyHash, sourceHash,
    tags: tabTags(keys.tabs, step.environment, step.generation, tabs), issued: w.now, expires: w.now + 600 }));
  return { run, sha: SHA, body, workbook: 'book', index, tabs, issued: w.now, expires: w.now + 600, signature, ...over };
}
export function reviewSite(w, step, files, values) {
  const turn = w.co.turn(step.turn), bytes = archive(files), tabs = tabsOf(values), run = String(++w.runs);
  const signature = sign(keys.review, ['wh-pages-v1', TARGET, 'production', step.generation, SHA, run, turn.prior, step.scope,
    tabTags(keys.tabs, 'production', step.generation, tabs), sha256(bytes), bytes.length, w.now, w.now + 600]);
  const ctx = { target: TARGET, environment: 'production', generation: step.generation, sha: SHA, run, attempt: 1, now: w.now, prior: turn.prior, approval: sha256(signature), scope: step.scope };
  return { ctx, grant: { issued: w.now, expires: w.now + 600, signature }, files, previous: manifestOf(w.files), tabs, keys, clock: () => w.now + 5 };
}
export const proposal = (w, id, kind, files, values, more = {}) => ({ id, kind, snapshot: snapshotId(snapshotIndex(tabsOf(values))), manifest: sha256(JSON.stringify(manifestOf(files))), ...more });
