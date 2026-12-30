// The tests' database on Cloudflare's own D1 engine (workerd, run locally by miniflare) instead of node:sqlite.
// Only with WH_D1_ENGINE=<folder holding node_modules/miniflare>; it is not a dependency of this repository. No account, no network, no charge. Statements wait for
// the engine, so createTestDb() stays synchronous for its callers.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { after } from 'node:test';

const LIMIT = 128;
let shared;
const opened = [];
const engine = () => (shared ??= (async () => {
  const { Miniflare } = createRequire(`${process.env.WH_D1_ENGINE}/package.json`)('miniflare');
  const mf = new Miniflare({ modules: true, script: 'export default {}', d1Databases: Object.fromEntries(Array.from({ length: LIMIT }, (_, i) => [`DB${i}`, `db${i}`])) });
  return mf;
})());
// Registered while the file loads: inside a test it would stop the engine at the end of that test.
if (process.env.WH_D1_ENGINE) after(async () => { await Promise.allSettled(opened); if (shared) await (await shared).dispose(); });

// Whole statements of a migration file: comments out, and a trigger body kept in one piece.
export function statementsOf(sql) {
  const out = []; let now = '';
  for (const part of sql.replace(/^\s*--.*$/gm, '').replace(/\s--[^\n']*$/gm, '').split(';')) {
    now += now ? `;${part}` : part;
    if (/^\s*CREATE\s+TRIGGER/i.test(now) && !/\bEND\s*$/i.test(now)) continue;
    if (now.trim()) out.push(now.trim());
    now = '';
  }
  return out;
}

export function engineDb(files) {
  if (opened.length >= LIMIT) throw Error('more test databases than the engine was started with');
  const name = `DB${opened.length}`;
  const ready = engine().then(async (mf) => {
    const db = await mf.getD1Database(name);
    for (const f of files) await db.batch(statementsOf(readFileSync(f, 'utf8')).map((s) => db.prepare(s)));
    return db;
  });
  opened.push(ready);
  const statement = (sql, params) => {
    const real = async () => { const s = (await ready).prepare(sql); return params ? s.bind(...params) : s; };
    return { real, bind: (...p) => statement(sql, p), first: async () => (await real()).first(), all: async () => (await real()).all(), run: async () => (await real()).run() };
  };
  return { prepare: (sql) => statement(sql), batch: async (list) => (await ready).batch(await Promise.all(list.map((s) => s.real()))) };
}
