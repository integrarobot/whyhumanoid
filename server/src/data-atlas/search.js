// Dataset providers in the global search and the MCP search tool (Javier, 16 Dec 2026, WH-20261216-ROCKNWOOL-GLOBAL-SEARCH).
// Providers are organisations and services, never corpus rows, so they are not in the D1 search index. Their only
// source is the reviewed, published Robot Learning Data Atlas (data/datasets/atlas.json, data_supply.providers, built
// by tools/export-datasets.mjs), bundled into the Worker at build time like the Reports atlas. Nothing here reads the
// workbook or D1, and nothing upgrades a record: every value is shown as the atlas publishes it, the evidence status
// stays a provider claim, and the limitations and sources travel with every result.
//
// One document per published provider, under the existing Datasets category, the same for both search scopes (the
// data is free). Links go to the canonical public page /datasets/providers/<slug>/. Providers carry no vocabulary tags,
// so a tag filter never lists them, and no recorded geography: collection geography is potential capture, not service
// coverage, so a region term never matches them.

import atlas from '../../../data/datasets/atlas.json' with { type: 'json' };
import { norm } from '../search/normalize.js';
import { CAPTURE_METHODS, PROVIDER_ROLES, PROVIDER_SIGNALS, SERVICE_MODES, providerPath } from './providers.js';

export const PROVIDER_KIND = 'dataset_provider';
export const PROVIDER_KIND_LABEL = 'Data provider';
export const PROVIDER_EVIDENCE_LABELS = Object.freeze({ provider_claim: 'Provider claims, not independently verified' });
// After every D1 row of the category, so a browse of Datasets lists resources first and providers after them.
const POSITION_BASE = 1_000_000;

const nz = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const labels = (list, vocab) => (list ?? []).map((k) => vocab[k] ?? String(k).replace(/_/g, ' '));
const evidenceLabel = (status) => PROVIDER_EVIDENCE_LABELS[status] ?? String(status ?? '').replace(/_/g, ' ');

// Reader values for the snippet: every published claim, lists in reader labels. Limitations and sources are not
// snippet material: they are returned whole in `provider`, never cut into a snippet.
function readerData(p) {
  return {
    summary: p.summary,
    roles: labels(p.roles, PROVIDER_ROLES).join(', '),
    service_modes: labels(p.service_modes, SERVICE_MODES).join(', '),
    capture_methods: labels(p.capture_methods, CAPTURE_METHODS).join(', '),
    signals: labels(p.signals, PROVIDER_SIGNALS).join(', '),
    tasks: (p.tasks ?? []).join(', '),
    collection_geography: p.collection_geography,
    service_coverage: p.service_coverage,
    delivery_formats: (p.delivery_formats ?? []).join(', '),
    access_terms: p.access_terms,
    license_terms: p.license_terms,
    exclusivity_terms: p.exclusivity_terms,
    privacy_terms: p.privacy_terms,
    quality_assurance: p.quality_assurance,
    sample_access: p.sample_access,
    pricing: p.pricing,
  };
}

// The record as published, for machine readers: identity, evidence status, review date, limitations and sources.
function machineRecord(p) {
  return {
    kind: PROVIDER_KIND,
    provider_id: p.provider_id,
    name: p.name,
    website_url: p.website_url,
    evidence_status: p.evidence_status,
    evidence_label: evidenceLabel(p.evidence_status),
    reviewed_at: p.reviewed_at,
    limitations: p.limitations,
    note: atlas.data_supply?.note ?? null,
    sources: (p.sources ?? []).map((s) => ({ id: s.id, title: s.title, url: s.url, publisher: s.publisher, published_at: s.published_at, locator: s.locator, fields: [...(s.fields ?? [])] })),
    related_dataset_ids: [...(p.related_dataset_ids ?? [])],
  };
}

function providerDocs() {
  const providers = (atlas.data_supply?.providers ?? []).filter((p) => p?.status === 'published');
  return providers.map((p, i) => {
    const site = host(p.website_url);
    const data = readerData(p);
    const names = [p.name, p.provider_id, p.provider_id.slice(4), site, site.split('.')[0]];
    const haystack = [p.name, p.provider_id, site, PROVIDER_KIND_LABEL, 'dataset provider', ...Object.values(data), p.limitations, evidenceLabel(p.evidence_status), ...(p.sources ?? []).flatMap((s) => [s.title, s.publisher])];
    return {
      dataset: 'datasets',
      row_id: p.provider_id,
      position: POSITION_BASE + i,
      title: p.name,
      subtitle: [PROVIDER_KIND_LABEL, site].filter(nz).join(' · '),
      names: `|${[...new Set(names.filter(nz).map(norm).filter(Boolean))].join('|')}|`,
      haystack: ` ${norm(haystack.filter(nz).map(String).join(' '))} `,
      tags: '||',
      link: providerPath(p),
      data,
      provider: machineRecord(p),
    };
  });
}

let cached = null;
// The same documents for both scopes: Datasets is free, so a visitor and a subscriber find exactly the same.
export function providerSearchDocs() {
  cached ??= providerDocs();
  return cached;
}

export const PROVIDERS_SNAPSHOT = atlas.snapshot ?? null;
