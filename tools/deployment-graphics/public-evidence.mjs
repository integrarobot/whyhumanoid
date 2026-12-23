// Confirm publication independently of the workbook and the generated pages.
// The request has no credentials, no query derived from private data and no redirects.
const endpoint = 'https://whyhumanoid-premium.javier-198.workers.dev/v1/datasets/deployments';
export async function publishedClaims(request = fetch) {
  const values = [], ids = new Set();
  let snapshot, total;
  do {
    const response = await request(endpoint+'?limit=100&offset='+ids.size, {
      credentials:'omit', redirect:'error', signal:AbortSignal.timeout(20000)
    });
    if (!response.ok) throw Error('Cannot verify published deployment evidence');
    const page = await response.json();
    if (!ids.size) { snapshot = page.snapshot; total = page.total; }
    if (!snapshot || snapshot !== page.snapshot || !Number.isSafeInteger(total) || total < 1 ||
        total !== page.total || page.access !== 'free' || !Array.isArray(page.rows) || !page.rows.length) {
      throw Error('Incomplete or inconsistent anonymous deployment snapshot');
    }
    for (const r of page.rows) {
      if (!r.record_id || ids.has(r.record_id) || typeof r.claim_text !== 'string' || !r.source_url) {
        throw Error('Duplicate or incomplete public evidence');
      }
      ids.add(r.record_id);
      values.push(r.claim_text);
    }
  } while (ids.size < total);
  if (ids.size !== total) throw Error('Public evidence count mismatch');
  return values;
}
