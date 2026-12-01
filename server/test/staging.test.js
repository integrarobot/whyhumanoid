// Staging site of the test Worker (server/src/staging/site.js): Pages semantics, staging changes, nothing private.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { siteResponse, PRODUCTION_API_ORIGIN } from '../src/staging/site.js';
import { API_ORIGIN } from '../../tools/build-app.mjs';

const root = new URL('../../', import.meta.url);
const ORIGIN = 'https://whyhumanoid-premium-test.javier-198.workers.dev';
// The repository at this checkout stands in for the public repository at the pinned commit.
const getFile = async (path) => {
  const u = new URL(path, root);
  const ok = existsSync(u) && statSync(u).isFile();
  return { ok, status: ok ? 200 : 404, text: async () => readFileSync(u, 'utf8'), arrayBuffer: async () => readFileSync(u) };
};
const get = (p) => siteResponse(new URL(p, ORIGIN), getFile);

test('staging serves the site like Pages: directories, redirects, 404', async () => {
  assert.equal(PRODUCTION_API_ORIGIN, API_ORIGIN);
  for (const p of ['/', '/humanoids/', '/deployments/', '/components/', '/investment/', '/other-robots/', '/companies/tesla/', '/humanoids/agibot-x1-4/', '/app/', '/data/preview/index.json', '/assets/pages.css']) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
  }
  const slash = await get('/humanoids');
  assert.equal(slash.status, 307);
  assert.equal(slash.headers.get('location'), '/humanoids/');
  assert.equal((await get('/no-such-page/')).status, 404);
  assert.match(await (await get('/no-such-page/')).text(), /Page not found/);
});

test('staging never serves code, tooling, operations or docs, and asks robots to stay away', async () => {
  for (const p of ['/server/src/app.js', '/tools/build-pages.mjs', '/ops/brief.md', '/AGENTS.md', '/README.md', '/.github/workflows/ci.yml', '/_config.yml', '/CNAME', '/data/../server/wrangler.toml']) {
    assert.equal((await get(p)).status, 404, p);
  }
  assert.equal(await (await get('/robots.txt')).text(), 'User-agent: *\nDisallow: /\n');
  const home = await get('/');
  assert.equal(home.headers.get('x-robots-tag'), 'noindex, nofollow');
  const html = await home.text();
  assert.match(html, /Staging for review/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
});

test('the staging app calls the API on its own origin, never production', async () => {
  const app = await (await get('/app/')).text();
  assert.ok(!app.includes(PRODUCTION_API_ORIGIN));
  // Since security CY-06 the app calls /v1/ on whatever origin serves it (the cookie is first-party), so staging needs no
  // rewrite: the API base is empty and the CSP allows only 'self'.
  assert.equal((app.match(/<meta name="wh-api" content="([^"]*)">/) ?? [])[1], '', 'the API base is the page origin');
  const csp = app.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)?.[1] ?? '';
  assert.match(csp, /(?:^|; )connect-src 'self'(?:;|$)/, 'the app may connect to its own origin only');
  assert.doesNotMatch(app, /https?:\/\/[^"'\s]*workers\.dev/, 'no absolute API host in the app');
  // The app script calls /v1/ relative to that empty base, with the cookie on same-origin requests.
  const js = await (await get(`/app/${app.match(/src="([^"]*premium[^"]*\.js)"/)?.[1]?.replace(/^\/?app\//, '') ?? 'premium.js'}`)).text();
  assert.match(js, /fetch\(API \+ path, \{[^}]*credentials: auth \? 'same-origin' : 'omit'/);
  const page = await (await get('/humanoids/agibot-x1-4/')).text();
  assert.ok(!page.includes('https://whyhumanoid.com/app/'), 'links to the production app become relative');
});

// TEST public files for the API (1 Dec 2026): on TEST SITE_ORIGIN is the Worker itself, so the atlas reader must read the
// pinned commit's files, never fetch its own origin.
import { stagingPublicFetcher, STAGING_INTERNAL_ORIGIN } from '../src/staging/site.js';
import { readPublicOtherRobots } from '../src/other-robots/public.js';
import staging, { stagingFetchPublic } from '../scripts/staging-entry.js';

const atlasBytes = () => readFileSync(new URL('data/other-robots/atlas.json', root));

test('staging public fetcher: published JSON with its MIME type, init forwarded, the atlas reader accepts it', async () => {
  const seen = [];
  const fileResponse = async (p) => { const f = await getFile(p); return new Response(f.ok ? await f.arrayBuffer() : 'not found', { status: f.status }); };
  const fetcher = stagingPublicFetcher(async (path, init) => { seen.push({ path, init }); return fileResponse(path); });
  const controller = new AbortController();
  const r = await fetcher('/data/other-robots/atlas.json', { signal: controller.signal, redirect: 'manual' });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), atlasBytes());
  assert.equal(seen[0].path, 'data/other-robots/atlas.json');
  assert.equal(seen[0].init.signal, controller.signal);
  assert.equal(seen[0].init.redirect, 'manual');
  const atlas = await readPublicOtherRobots(stagingPublicFetcher(async (p) => fileResponse(p)));
  assert.equal(atlas.content_sha256, JSON.parse(atlasBytes()).content_sha256);
  // A missing file is a 404 the reader rejects; an aborted signal never fetches.
  assert.equal((await fetcher('/data/no-such/atlas.json')).status, 404);
  // The upstream body is passed through as a stream and its status is kept: never buffered, never turned into a 200.
  let pulled = 0;
  const stream = new ReadableStream({ pull(c) { pulled += 1; if (pulled > 3) c.close(); else c.enqueue(new Uint8Array(4)); } });
  const streamed = await stagingPublicFetcher(async () => new Response(stream, { status: 200 }))('/data/other-robots/atlas.json');
  assert.ok(pulled <= 1, 'the body is not read before the caller reads it');
  assert.equal((await streamed.arrayBuffer()).byteLength, 12);
  for (const status of [301, 302, 404, 500]) {
    const r2 = await stagingPublicFetcher(async () => new Response(status < 400 ? null : 'x', { status, headers: status < 400 ? { location: '/elsewhere' } : {} }))('/data/other-robots/atlas.json');
    assert.equal(r2.status, status);
  }
  await assert.rejects(readPublicOtherRobots(stagingPublicFetcher(async () => new Response(null, { status: 302, headers: { location: '/x' } }))), (e) => e.status === 503);
  // Directories, excluded and parent paths never fetch.
  let fetched = 0;
  const counting = stagingPublicFetcher(async () => { fetched += 1; return new Response('{}'); });
  for (const p of ['/data/', '/server/src/app.js', '/data/../server/wrangler.toml', '/data']) assert.equal((await counting(p)).status, 404, p);
  assert.equal(fetched, 0);
  const aborted = new AbortController(); aborted.abort();
  await assert.rejects(fetcher('/data/other-robots/atlas.json', { signal: aborted.signal }));
  assert.ok(STAGING_INTERNAL_ORIGIN.endsWith('.invalid'));
});

test('TEST entry: /v1/atlases/other-robots reads the pinned commit, never its own origin; an unpinned Worker fails closed', async () => {
  const sha = 'a'.repeat(40);
  const env = { STAGING_SITE_COMMIT: sha, SITE_ORIGIN: ORIGIN, STRIPE_MODE: 'test', ALLOWED_ORIGINS: ORIGIN };
  const realFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    urls.push({ url, redirect: init.redirect, hasSignal: Boolean(init.signal) });
    const prefix = `https://raw.githubusercontent.com/integrarobot/whyhumanoid/${sha}/`;
    if (!url.startsWith(prefix)) throw new Error(`unexpected fetch ${url}`);
    const f = await getFile(decodeURIComponent(url.slice(prefix.length)));
    return new Response(f.ok ? await f.arrayBuffer() : 'not found', { status: f.status });
  };
  try {
    const res = await staging.fetch(new Request(`${ORIGIN}/v1/atlases/other-robots`), env, { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.content_sha256, JSON.parse(atlasBytes()).content_sha256);
    assert.deepEqual(urls.map((u) => u.url), [`https://raw.githubusercontent.com/integrarobot/whyhumanoid/${sha}/data/other-robots/atlas.json`]);
    assert.equal(urls[0].redirect, 'manual');
    assert.equal(urls[0].hasSignal, true);
    assert.ok(!urls.some((u) => u.url.startsWith(ORIGIN)), 'no self-fetch');
    urls.length = 0;
    const unpinned = await staging.fetch(new Request(`${ORIGIN}/v1/atlases/other-robots`), { ...env, STAGING_SITE_COMMIT: '' }, { waitUntil() {} });
    assert.equal(unpinned.status, 503);
    assert.deepEqual(urls, [], 'an unpinned TEST Worker fetches nothing');
    assert.equal((await stagingFetchPublic({ STAGING_SITE_COMMIT: 'nope' })('/data/other-robots/atlas.json')).status, 503);
  } finally {
    globalThis.fetch = realFetch;
  }
});
