// Single-file entry for the TEST Worker (whyhumanoid-premium-test) when it is deployed through the Cloudflare dashboard
// editor, where static assets cannot be uploaded (23 Nov 2026). The API is the regular Worker; every other path serves
// the public site of the commit in STAGING_SITE_COMMIT (40 hex characters), read from the public repository and
// changed only as server/src/staging/site.js says (same-origin API, staging banner, noindex). Never for production.
import worker, { handleFetch } from '../src/worker.js';
import { MUSE_CHALLENGE_PATH } from '../src/muse-challenge.js';
import { siteResponse, stagingPublicFetcher } from '../src/staging/site.js';

const REPO = 'integrarobot/whyhumanoid';
const pinned = (sha) => (path, init = {}) => fetch(`https://raw.githubusercontent.com/${REPO}/${sha}/${path.split('/').map(encodeURIComponent).join('/')}`, {
  cf: { cacheTtl: 300, cacheEverything: true },
  ...(init.signal ? { signal: init.signal } : {}),
  ...(init.redirect ? { redirect: init.redirect } : {}),
});
// The API's public-file reader on TEST: the pinned commit's files, never a fetch of this Worker's own origin
// (SITE_ORIGIN is the TEST Worker here). Without a valid pin it answers 503, so the atlas reader fails closed.
const unpinned = async () => new Response('STAGING_SITE_COMMIT is not set to a full commit id', { status: 503 });
export const stagingFetchPublic = (env) => {
  const sha = String(env.STAGING_SITE_COMMIT ?? '');
  return /^[0-9a-f]{40}$/.test(sha) ? stagingPublicFetcher(pinned(sha)) : unpinned;
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // The Muse challenge is answered by the Worker on TEST too (exact path only), so the route can be checked before production.
    if (['/.well-known/oauth-authorization-server','/.well-known/oauth-protected-resource','/.well-known/oauth-protected-resource/mcp','/.well-known/oauth-protected-resource/mcp/planner'].includes(url.pathname) || url.pathname === '/health' || (url.pathname === '/mcp' || url.pathname === '/mcp/planner') || url.pathname.startsWith('/v1/') || url.pathname === MUSE_CHALLENGE_PATH) return handleFetch(request, env, ctx, { fetchPublic: stagingFetchPublic(env) });
    if (env.STRIPE_MODE === 'live') return new Response('the staging entry never runs with live Stripe', { status: 503 });
    const sha = String(env.STAGING_SITE_COMMIT ?? '');
    if (!/^[0-9a-f]{40}$/.test(sha)) return new Response('STAGING_SITE_COMMIT is not set to a full commit id', { status: 503 });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('method not allowed', { status: 405 });
    return siteResponse(url, pinned(sha));
  },
  scheduled: worker.scheduled,
};
