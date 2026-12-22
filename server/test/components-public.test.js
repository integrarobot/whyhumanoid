// Javier, 3 Dec 2026: opening Components must also work against snapshots imported before the access change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, signIn } from './helpers.js';
import { OPEN_COMPONENT_DATASETS, OPEN_DEPLOYMENT_DATASETS } from '../src/access/matrix.js';

test('legacy component previews cannot hide full public fields; only the tabs outside the categories stay protected', async () => {
  const ctx = await setup();
  const { session } = await signIn(ctx);
  for (const id of ['hardware', 'component-software']) {
    await ctx.db.prepare("UPDATE premium_rows SET preview_data = json_object('component_id', json_extract(data, '$.component_id'), 'name', json_extract(data, '$.name')) WHERE dataset = ?").bind(id).run();
    const pub = await (await ctx.call('GET', `/v1/datasets/${id}/preview`)).json();
    for (const token of [undefined, session]) {
      const response = await ctx.call('GET', `/v1/datasets/${id}?limit=500`, { token });
      assert.equal(response.status, 200);
      const full = await response.json();
      assert.deepEqual(full.rows, pub.rows);
      assert.ok(full.rows.every(r => 'sources' in r && 'list_price' in r));
      assert.ok(full.rows.every(r => !('source_workbook' in r) && !('no' in r) && !('source_rows' in r)));
    }
  }
  // Since 22 Dec 2026 Deployments is open too; the tabs outside the categories stay behind the subscription.
  assert.equal((await ctx.call('GET', '/v1/datasets/deployments')).status, 200);
  assert.equal((await ctx.call('GET', '/v1/datasets/container-handling')).status, 401);
  assert.equal((await ctx.call('GET', '/v1/datasets/container-handling', { token: session })).status, 403);
  const matrix = await (await ctx.call('GET', '/v1/access')).json();
  for (const id of [...OPEN_COMPONENT_DATASETS, ...OPEN_DEPLOYMENT_DATASETS]) assert.equal(matrix.datasets[id].public_fields, 'all', id);
});

test('public search uses one full component document when its old preview index is incomplete', async () => {
  const ctx = await setup();
  await ctx.db.prepare("UPDATE search_docs SET haystack = ' old component summary ' WHERE dataset = 'hardware' AND scope = 'preview'").run();
  const visitor = await (await ctx.call('GET', '/v1/search?q=Synthetic+dimensions+11')).json();
  assert.equal(visitor.total, 1);
  assert.match(visitor.results[0].title, /Example sensor 11/);
  const { session } = await signIn(ctx);
  const unpaid = await (await ctx.call('GET', '/v1/search?q=Synthetic+dimensions+11', { token: session })).json();
  assert.deepEqual(unpaid, visitor);
  // Since 22 Dec 2026 the full Deployments documents answer visitors too, each once (no stale preview double count).
  const deployment = await (await ctx.call('GET', '/v1/search?q=fx_claim_text_11')).json();
  assert.equal(deployment.scope, 'preview');
  assert.ok(deployment.total > 0);
  assert.equal(new Set(deployment.results.map((r) => `${r.category}|${r.id}`)).size, deployment.results.length);
});
