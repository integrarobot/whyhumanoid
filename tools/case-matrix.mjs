import { sourcePeriod, deploymentCountries, CASE_RANK } from '../server/src/public/status.js';
import { statusKey, STATUS_LABELS } from '../server/src/public/projection.js';

export function matrixCase(c, scopes, events, cutoff) {
  const rows = new Map(), dated = [];
  for (const r of c.public_records) {
    const place = deploymentCountries(r.country);
    const countries = [...place.countries];
    if (place.multiple) countries.push('Multiple countries (not named)');
    if (!countries.length) countries.push('Not disclosed or not confirmed');
    const row = [r.manufacturer, r.organization_id, r.organization_name, r.organization_role,
      countries, r.task_category, r.sector];
    rows.set(JSON.stringify(row), row);
    const period = sourcePeriod(r.publication_date);
    if (period && period.start <= cutoff) dated.push({ ...period, key: statusKey(r.operational_status) });
  }
  const peak = dated.sort((a,b) => CASE_RANK[a.key] - CASE_RANK[b.key])[0]?.key;
  const pilots = dated.filter(d => d.key === 'pilot');
  const ops = dated.filter(d => d.key === 'op');
  const later = ops.filter(o => pilots.some(p => p.end < o.start));
  const links = events.filter(e => e.case_ids.includes(c.id) && ['extension','closure'].includes(e.kind)
    && /^https?:\/\//.test(e.source.url) && sourcePeriod(e.source.published)?.start <= cutoff);
  const extended = links.some(e => e.kind === 'extension' && e.case_ids.length === 1 &&
    later.some(o => o.end < sourcePeriod(e.source.published).start));
  return {
    rows: [...rows.values()], types: scopes.length ? scopes : ['unknown'],
    peak: STATUS_LABELS[peak] || 'Unknown',
    latest: c.status.dated ? c.status.label + ' · ' + c.status.as_of + (c.status.tie || c.status.order === 'ambiguous' ? ' (order or status uncertain)' : '') : 'Unknown',
    lower: peak === 'op' && ['pilot','ann'].includes(c.status.key) && !c.status.tie && c.status.order !== 'ambiguous',
    step: extended ? 3 : later.length ? 2 : pilots.length ? 1 : 0,
    links: links.map(e => [e.kind, e.source.published, e.source.url, e.case_ids.length])
  };
}

// Crosswalk only after reviewing both case identities. Shared URLs alone can span several sites.
const projects = { dep_agility_digit_schaeffler_cheraw: 'proj_agility_schaeffler_cheraw' };
export function linkedSite(c, atlas) {
  const d = atlas.projects.find(p => p.id === projects[c.id])?.dossier;
  if (!d?.site || d.unknown.includes('site') || d.stage !== 'deployment') return null;
  const source = d.sources.find(s => /^https?:/.test(s.url) &&
    c.public_records.some(r => r.source_url === s.url && r.country === d.country));
  if (!source) return null;
  return { name: d.site, url: source.url, roles: d.participants.map(p =>
    [atlas.providers.find(a => a.id === p.provider_id)?.display_name, p.role].filter(Boolean).join(' · ')) };
}
