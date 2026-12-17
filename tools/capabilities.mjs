#!/usr/bin/env node
// Check of the reviewed capability relations (data/capabilities/relations.json) against the published records they cite.
//   node --no-warnings tools/capabilities.mjs --check
// Problems fail: an invalid file, a missing record or page, or a record claim whose date the unchanged record does not
// give. Notices do not: a planned profile, or a record that changed after the review and has to be read again.
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readOfferIndex } from '../server/src/offers/public.js';
import { readPublicOtherRobots } from '../server/src/other-robots/public.js';
import { readPublicSoftware } from '../server/src/catalogue/software-public.js';
import { capabilityProblems } from '../server/src/capabilities/contract.js';
import { linkState } from '../server/src/capabilities/service.js';
import { FILE, refPath } from './capabilities-view.mjs';

const root = new URL('../', import.meta.url);
// The Worker's own readers over the files of this checkout, with the same validation as production.
export const localFetch = async (path) => new Response(readFileSync(new URL(path.slice(1), root)), { headers: { 'content-type': 'application/json' } });
export async function readLive(fetcher = localFetch) {
  const [offers, other_robots, software] = await Promise.all([readOfferIndex(fetcher), readPublicOtherRobots(fetcher), readPublicSoftware(fetcher)]);
  return { offers, other_robots, software };
}
export const pageOnDisk = (path) => existsSync(new URL(`${path.split('#')[0].slice(1)}index.html`, root));

// Dates a record gives for each basis of a claim.
const recordDates = (r) => ({
  record_reported: [r.reported_date],
  record_source_published: (r.sources ?? []).map((s) => s.published_at),
  record_checked: [r.reviewed_at, ...(r.sources ?? []).map((s) => s.checked_at)],
});

export function relationReport(file, live, { pageExists = pageOnDisk } = {}) {
  const problems = capabilityProblems(file);
  const notices = [];
  if (problems.length) return { problems, notices };
  for (const c of file.capabilities) {
    const links = new Map(c.refs.map((r) => [r.ref, linkState(live, r)]));
    for (const r of c.refs) {
      const { state, record } = links.get(r.ref);
      if (state === 'missing') problems.push(`${c.id}: ${r.ref} is not in the published data`);
      else if (state === 'pending_publication') notices.push(`${c.id}: ${r.ref} is not published yet`);
      else if (state === 'changed_since_review') notices.push(`${c.id}: ${r.ref} changed since it was reviewed; read it again and update its marker`);
      if (record && r.pending) notices.push(`${c.id}: ${r.ref} is published; set pending to false`);
      if (record && !pageExists(refPath(r.ref))) problems.push(`${c.id}: no page for ${r.ref}`);
    }
    for (const k of c.claims) {
      const link = k.record && links.get(k.record);
      if (link?.state === 'resolved' && !recordDates(link.record)[k.as_of.basis].includes(k.as_of.date)) problems.push(`${k.id}: ${k.as_of.date} is not a date its record gives`);
    }
  }
  return { problems, notices };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== '--check') { console.error('Usage: node --no-warnings tools/capabilities.mjs --check'); process.exit(2); }
  const { problems, notices } = relationReport(JSON.parse(readFileSync(new URL(FILE, root), 'utf8')), await readLive());
  for (const n of notices) console.log(`Notice: ${n}`);
  if (problems.length) { console.error(`Capability relations FAILED:\n- ${problems.join('\n- ')}`); process.exit(1); }
  console.log('Capability relations are valid and every published reference resolves.');
}
