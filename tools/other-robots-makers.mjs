// Reviewed manufacturer companies for Other Robots (Javier, 2 Dec 2026): a maker of Other Robots models that has no
// company page from Humanoids, Deployments, Investment, Components or Integrators gets one only through an explicit
// entry of tools/other-robots-makers.json. Each entry names one manufacturer provider of the atlas and the stable
// company id, slug, name and official website of its page. Nothing is inferred from a maker name, a distributor, a
// corporate parent or a research author. A maker that already has a company page needs no entry: its provider's
// documented related_page points to that page.
//
// The maker can also be a provider of the Integrators catalogue (24 Dec 2026): its entry then names that provider in
// integrator_provider_id, and the profile is shown on the maker's page, under the same company id and address. It is one
// organisation with two records, declared here, never joined by a similar name.
//
// Shared by tools/build-pages.mjs (creates the pages) and tools/export-other-robots.mjs (accepts the declared routes
// as related_page targets, so a snapshot can be validated before the page is published).
import { readFileSync } from 'node:fs';

export const MAKERS_FILE = 'tools/other-robots-makers.json';
export const MAKERS_VERSION = 1;
const ENTRY_KEYS = ['provider_id', 'company_id', 'slug', 'name', 'url', 'aliases', 'source_url', 'checked_at', 'integrator_provider_id'];
const REQUIRED = ['provider_id', 'company_id', 'slug', 'name', 'url', 'source_url', 'checked_at'];
const PROVIDER_ID = /^OR-P-[A-Z0-9-]+$/;
const COMPANY_ID = /^orm_[a-z0-9]+(?:[_-][a-z0-9]+)*$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = (s) => typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= 120 && !/[<>{}\u0000-\u001f]/.test(s);
function httpsUrl(u) {
  try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password && Boolean(x.hostname.includes('.')); } catch { return false; }
}

export const companyRoute = (slug) => `/companies/${slug}/`;

export function readMakersConfig(root = new URL('../', import.meta.url)) {
  return JSON.parse(readFileSync(new URL(MAKERS_FILE, root), 'utf8'));
}

// Shape problems of the reviewed file, all at once.
export function makersConfigProblems(cfg) {
  const out = [];
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return [`${MAKERS_FILE}: must be an object`];
  if (cfg.version !== MAKERS_VERSION) out.push(`${MAKERS_FILE}: version must be ${MAKERS_VERSION}`);
  if (!Array.isArray(cfg.makers)) return [...out, `${MAKERS_FILE}: makers must be a list`];
  const seen = { provider_id: new Map(), company_id: new Map(), slug: new Map() };
  cfg.makers.forEach((e, i) => {
    const at = `${MAKERS_FILE} makers[${i}]`;
    if (!e || typeof e !== 'object' || Array.isArray(e)) { out.push(`${at}: must be an object`); return; }
    for (const k of Object.keys(e)) if (!ENTRY_KEYS.includes(k)) out.push(`${at}: unknown field ${k}`);
    for (const k of REQUIRED) if (e[k] === undefined || e[k] === null || e[k] === '') out.push(`${at}: ${k} is required`);
    if (e.provider_id !== undefined && !PROVIDER_ID.test(e.provider_id)) out.push(`${at}: provider_id must be an Other Robots provider id (OR-P-...)`);
    if (e.company_id !== undefined && !COMPANY_ID.test(e.company_id)) out.push(`${at}: company_id must be orm_ and a lowercase slug`);
    if (e.slug !== undefined && !SLUG.test(e.slug)) out.push(`${at}: slug must be a lowercase slug`);
    if (e.name !== undefined && !text(e.name)) out.push(`${at}: name must be plain text`);
    if (e.url !== undefined && !httpsUrl(e.url)) out.push(`${at}: url must be an https address without credentials`);
    if (e.source_url !== undefined && !httpsUrl(e.source_url)) out.push(`${at}: source_url must be an https address without credentials`);
    if (e.checked_at !== undefined && !(DAY.test(e.checked_at) && !Number.isNaN(Date.parse(`${e.checked_at}T00:00:00Z`)))) out.push(`${at}: checked_at must be YYYY-MM-DD`);
    if (e.integrator_provider_id !== undefined && !/^int_[a-z0-9]+(?:_[a-z0-9]+)*$/.test(e.integrator_provider_id)) out.push(`${at}: integrator_provider_id must be an Integrators provider id (int_...)`);
    if (e.aliases !== undefined && !(Array.isArray(e.aliases) && e.aliases.every(text))) out.push(`${at}: aliases must be a list of plain names`);
    for (const k of Object.keys(seen)) {
      if (e[k] === undefined) continue;
      if (seen[k].has(e[k])) out.push(`${at}: ${k} ${e[k]} repeats makers[${seen[k].get(e[k])}]`);
      else seen[k].set(e[k], i);
    }
  });
  return out;
}

// Routes the reviewed file declares; throws when the file is invalid, so nothing unreviewed is ever accepted.
export function declaredMakerRoutes(cfg) {
  const p = makersConfigProblems(cfg);
  if (p.length) throw new Error(`Reviewed Other Robots makers are not valid:\n- ${p.join('\n- ')}`);
  return new Set(cfg.makers.map((e) => companyRoute(e.slug)));
}

// The manufacturer chain each entry must have in a snapshot: the provider exists with the manufacturer role and at
// least one platform among the snapshot's models, and it has exactly one documented related_page to a company page,
// the declared route.
export function makerChainProblems(cfg, snap) {
  const out = [];
  const providers = new Map((snap?.providers ?? []).map((p) => [p.provider_id, p]));
  const models = new Set((snap?.models ?? []).map((m) => m.model_id));
  for (const e of cfg.makers ?? []) {
    const at = `${MAKERS_FILE} ${e.company_id}`;
    const p = providers.get(e.provider_id);
    if (!p) { out.push(`${at}: provider ${e.provider_id} is not in the Other Robots snapshot`); continue; }
    if (!(p.roles ?? []).includes('manufacturer')) out.push(`${at}: provider ${e.provider_id} is not a manufacturer`);
    if (!(p.platforms ?? []).some((id) => models.has(id))) out.push(`${at}: provider ${e.provider_id} lists no published model`);
    const links = (snap.links ?? []).filter((l) => l.relation === 'related_page' && l.from_id === e.provider_id && /^\/companies\//.test(l.to_id_or_url ?? ''));
    const documented = links.filter((l) => l.evidence_status === 'documented');
    if (documented.length !== 1 || documented[0].to_id_or_url !== companyRoute(e.slug)) out.push(`${at}: provider ${e.provider_id} needs exactly one documented related_page to ${companyRoute(e.slug)} (found ${documented.map((l) => l.to_id_or_url).join(', ') || 'none'})`);
    if (links.length !== documented.length) out.push(`${at}: provider ${e.provider_id} has a non-documented company link`);
  }
  return out;
}
