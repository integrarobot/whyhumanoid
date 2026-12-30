// Scheduled triggers (2 Dec 2026): the dedicated Why Humanoid? Daily cron runs only the bounded newsletter retry; every
// other trigger keeps its earlier behaviour (the reports outbox on every trigger, the import only on IMPORT_CRON).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REPORT_AUTOMATION_CRON } from '../src/reports/automation.js';
import { NEWSLETTER_RETRY_CRON, runScheduled } from '../src/worker.js';

function run(cron, env = {}) {
  const called = [];
  const jobs = [];
  runScheduled({ cron }, env, { waitUntil: (p) => jobs.push(p) }, {
    now: 1_800_000_000,
    outbox: async (now) => { called.push(['outbox', now]); },
    reports: async(now)=>{called.push(['reports',now]);},
    importNow: async () => { called.push(['import']); return { ok: true }; },
    newsletterRetry: async (now) => { called.push(['newsletter', now]); },
  });
  return Promise.all(jobs).then(() => called.map(([name]) => name));
}

test('the newsletter cron runs only the newsletter retry: never the outbox or an import', async () => {
  assert.equal(NEWSLETTER_RETRY_CRON, '*/15 * * * *');
  assert.deepEqual(await run(NEWSLETTER_RETRY_CRON), ['newsletter']);
  assert.deepEqual(await run(NEWSLETTER_RETRY_CRON, { IMPORT_CRON: '0 3 * * *' }), ['newsletter']);
});

test('every other trigger keeps its earlier behaviour: the outbox always, the import only on IMPORT_CRON, no newsletter retry', async () => {
  assert.deepEqual(await run('0 * * * *'), ['outbox']);
  assert.deepEqual(await run(undefined), ['outbox']);
  assert.deepEqual(await run('0 3 * * *', { IMPORT_CRON: '0 3 * * *' }), ['outbox', 'import']);
  assert.deepEqual(await run('0 4 * * *', { IMPORT_CRON: '0 3 * * *' }), ['outbox']);
  assert.deepEqual(await run('0 3 * * *', { IMPORT_CRON: '0 3 * * *', IMPORT_ADMISSION: 'on' }), ['outbox'], 'with admission on, no scheduled import');
});

test('wrangler.toml lists separate newsletter and report crons in both environments', () => {
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  const crons = [...toml.matchAll(/^triggers = \{ crons = (\[.*\]) \}$/gm)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(crons, [[NEWSLETTER_RETRY_CRON,REPORT_AUTOMATION_CRON], [NEWSLETTER_RETRY_CRON,REPORT_AUTOMATION_CRON]]);
});

test('the diagnostic cron runs only reports and delivery outbox, never newsletter or import',async()=>{assert.deepEqual(await run(REPORT_AUTOMATION_CRON,{IMPORT_CRON:REPORT_AUTOMATION_CRON}),['reports','outbox']);});

test('schema installation cron does not send mail or run an import',async()=>{assert.deepEqual(await run(REPORT_AUTOMATION_CRON,{REPORT_AUTOMATION_INSTALL_SCHEMA:'true'}),['reports']);});
