import assert from 'node:assert/strict';
import test from 'node:test';
import { siteVisitsHandler } from '../src/public/site-visits.js';

const now = Date.parse('2026-12-01T08:00:00Z') / 1000;
const url = 'https://worker.example/v1/site-visits';
const config = { account: 'account', site: 'site', token: 'test-secret' };
const analytics = (groups) => Response.json({
  data: { viewer: { accounts: [{ rumPageloadEventsAdaptiveGroups: groups }] } },
});

test('publishes the last 30 complete UTC days of visits and caches the aggregate', async () => {
  const values = new Map();
  const cache = {
    match: async (key) => values.get(key.url)?.clone(),
    put: async (key, response) => values.set(key.url, response),
  };
  let requests = 0;
  const handler = siteVisitsHandler({ ...config, cache, fetchAnalytics: async (endpoint, init) => {
    requests += 1;
    assert.equal(endpoint, 'https://api.cloudflare.com/client/v4/graphql');
    assert.equal(init.headers.authorization, 'Bearer test-secret');
    const { query, variables } = JSON.parse(init.body);
    assert.match(query, /sum \{ visits \}/);
    assert.match(query, /requestHost_in: \["whyhumanoid\.com", "www\.whyhumanoid\.com"\]/);
    assert.deepEqual(variables, {
      account: 'account', site: 'site',
      start: '2026-11-01T00:00:00.000Z', end: '2026-12-01T00:00:00.000Z',
    });
    return analytics([{ sum: { visits: 1234 }, details: 'private' }]);
  } });
  for (const suffix of ['', '?ignored=anything']) {
    const response = await handler(new Request(url + suffix), now);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /max-age=3600/);
    assert.deepEqual(await response.json(), { visits: 1234, days: 30, through: '2026-11-30' });
  }
  assert.equal(requests, 1);
});

test('a valid empty result is zero, while missing configuration and API errors stay unavailable', async () => {
  const request = new Request(url);
  const empty = siteVisitsHandler({ ...config, fetchAnalytics: async () => analytics([]) });
  assert.equal((await (await empty(request, now)).json()).visits, 0);
  const unavailable = siteVisitsHandler({});
  assert.equal((await unavailable(request, now)).status, 503);
  const denied = siteVisitsHandler({ ...config, fetchAnalytics: async () => Response.json({
    errors: [{ message: 'Not authorized' }],
  }) });
  assert.equal((await denied(request, now)).status, 503);
});
