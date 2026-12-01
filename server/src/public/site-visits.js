import { json } from '../http.js';

const DAYS = 30;
const DAY_MS = 86_400_000;
const CACHE_SECONDS = 3600;
const QUERY = `query SiteVisits($account: String!, $site: String!, $start: Time!, $end: Time!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      rumPageloadEventsAdaptiveGroups(
        filter: {
          siteTag: $site,
          requestHost_in: ["whyhumanoid.com", "www.whyhumanoid.com"],
          datetime_geq: $start,
          datetime_lt: $end
        },
        limit: 1
      ) {
        sum { visits }
      }
    }
  }
}`;

export function siteVisitsHandler({
  account, site, token, cache = null, fetchAnalytics = fetch,
}) {
  return async (request, now) => {
    if (!account || !site || !token) return json(503, { error: 'visit_data_unavailable' });
    const midnight = Math.floor(now / 86_400) * DAY_MS;
    const end = new Date(midnight).toISOString();
    const through = new Date(midnight - DAY_MS).toISOString().slice(0, 10);
    // One cache entry per day and Worker origin. Query strings and client headers cannot bypass it.
    const key = new Request(new URL(`/v1/site-visits?through=${through}`, request.url));
    try {
      const cached = await cache?.match(key).catch(() => undefined);
      if (cached) return cached;
      const response = await fetchAnalytics('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          query: QUERY,
          variables: { account, site, start: new Date(midnight - DAYS * DAY_MS).toISOString(), end },
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) throw new Error('analytics request failed');
      const result = await response.json();
      const groups = result.data?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups;
      if (result.errors?.length || !Array.isArray(groups)) throw new Error('analytics data missing');
      const visits = groups.length === 0 ? 0 : groups[0]?.sum?.visits;
      if (!Number.isSafeInteger(visits) || visits < 0) throw new Error('invalid visit count');
      const summary = json(200, { visits, days: DAYS, through }, {
        'cache-control': `public, max-age=${CACHE_SECONDS}`,
      });
      if (cache) await cache.put(key, summary.clone()).catch(() => {});
      return summary;
    } catch {
      return json(503, { error: 'visit_data_unavailable' });
    }
  };
}
