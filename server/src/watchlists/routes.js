// Watchlist HTTP routes (WH-WATCHLISTS-20261207). Private: every response is private, no-store and varies on the
// credential. Browser sessions read and write; agent API keys need an explicit grant (server/src/watchlists/service.js).
// OAuth tokens are bound to the MCP resource and use the MCP tools instead.
import { HttpError, privateJson, readJson } from '../http.js';
import {
  createWatchlist, deleteWatchlist, getWatchlist, listAgentAccess, listWatchlists, markReviewed, requireWatch, setAgentAccess,
  updateWatchlist, watchTargets, watchlistChanges,
} from './service.js';

const ID = '(wl_[A-Za-z0-9_-]{6,64})';
const single = (url, allowed) => {
  const out = {};
  for (const [k, v] of url.searchParams) {
    if (!allowed.includes(k)) throw Object.assign(new HttpError(400, 'unsupported_parameter'), { body: { detail: `unsupported parameter ${k}; use ${allowed.join(', ')}` } });
    if (k in out) throw Object.assign(new HttpError(400, 'repeated_parameter'), { body: { detail: k } });
    out[k] = v;
  }
  return out;
};

// requireAuth: the app's credential check (session cookie with CSRF checks, Bearer session, API key with fair use).
// contentScope(account, now): 'full' or 'public' from the one access decision.
export function watchlistRoutes({ db, requireAuth, requireSession, contentScope, fetchPublic = null }) {
  const read = async (request, now) => { const account = await requireAuth(request, now); await requireWatch(db, account, 'read'); return account; };
  const write = async (request, now) => { const account = await requireAuth(request, now); await requireWatch(db, account, 'write'); return account; };
  const opts = async (account, now) => ({ scope: await contentScope(account, now), now, fetchPublic });
  return [
    ['GET', /^\/v1\/watchlists$/, async (request, now, _m, url) => {
      const account = await read(request, now);
      single(url, []);
      return privateJson(200, await listWatchlists(db, account, await opts(account, now)));
    }],
    ['POST', /^\/v1\/watchlists$/, async (request, now) => {
      const account = await write(request, now);
      return privateJson(201, await createWatchlist(db, account, await readJson(request, 16_384), await opts(account, now)));
    }],
    ['GET', /^\/v1\/watchlists\/targets$/, async (request, now, _m, url) => {
      await read(request, now);
      const p = single(url, ['type', 'q']);
      return privateJson(200, await watchTargets(db, p, { fetchPublic }));
    }],
    // Agent access to watchlists, per API key (browser session only): none, read or write. Default none.
    ['GET', /^\/v1\/watchlists\/agents$/, async (request, now) => privateJson(200, await listAgentAccess(db, await requireSession(request, now)))],
    ['POST', /^\/v1\/watchlists\/agents\/([0-9a-f]{12})$/, async (request, now, m) => {
      const account = await requireSession(request, now);
      return privateJson(200, await setAgentAccess(db, account, m[1], await readJson(request, 1_024), now));
    }],
    ['GET', new RegExp(`^/v1/watchlists/${ID}$`), async (request, now, m, url) => {
      const account = await read(request, now);
      single(url, []);
      return privateJson(200, await getWatchlist(db, account, m[1], await opts(account, now)));
    }],
    ['PATCH', new RegExp(`^/v1/watchlists/${ID}$`), async (request, now, m) => {
      const account = await write(request, now);
      return privateJson(200, await updateWatchlist(db, account, m[1], await readJson(request, 16_384), await opts(account, now)));
    }],
    ['DELETE', new RegExp(`^/v1/watchlists/${ID}$`), async (request, now, m) => {
      const account = await write(request, now);
      return privateJson(200, await deleteWatchlist(db, account, m[1]));
    }],
    ['GET', new RegExp(`^/v1/watchlists/${ID}/changes$`), async (request, now, m, url) => {
      const account = await read(request, now);
      return privateJson(200, await watchlistChanges(db, account, m[1], single(url, ['view', 'from', 'to', 'limit', 'cursor']), await opts(account, now)));
    }],
    ['POST', new RegExp(`^/v1/watchlists/${ID}/review$`), async (request, now, m) => {
      const account = await write(request, now);
      return privateJson(200, await markReviewed(db, account, m[1], await readJson(request, 1_024), await opts(account, now)));
    }],
  ];
}
