// Read-only tools of the planning assistant (3 Dec 2026). Each tool reads one existing, already access-checked source of
// this service and returns a small, bounded summary with references (ref), web addresses and dates:
//   search_catalogue  the shared global search, in the scope the caller's own entitlement allows (a data subscription
//                     or internal access reads every field; anyone else, including a Planner or a paid diagnostic, the
//                     public values only);
//   find_integrators  the free Integrators catalogue (D1 rows), with stated service coverage kept apart from locations;
//   find_other_robots the validated public Other Robots snapshot (models and documented cases);
//   find_offers       the validated public commercial offers snapshot, through the shared offers service.
// No tool writes, sends email, contacts anyone, buys anything, runs SQL from the model or fetches an arbitrary address:
// the model only chooses among these functions and their bounded parameters. Every ref a tool returns is recorded in
// the request's registry; the answer may cite only refs from that registry.

import { search } from '../../search/index.js';
import { queryDatasetRows } from '../../datasets.js';
import { readPublicOtherRobots } from '../../other-robots/public.js';
import { readPublicOffers } from '../../offers/public.js';
import { findOffers, offerIndex, OfferInputError } from '../../offers/service.js';

const MAX_TOOL_OUTPUT = 9_000;
const str = (v, n = 240) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const https = (u) => { try { const x = new URL(String(u).trim()); return x.protocol === 'https:' && !x.username && !x.password ? x.href : null; } catch { return null; } };
const NOT = /^(not\b|n\/?a$|unknown$|none\b)/i;
const known = (v) => (v && !NOT.test(String(v).trim()) ? str(v) : 'not established in the catalogue');

const CATEGORY_IDS = ['', 'companies', 'humanoids', 'deployments', 'hardware', 'integrators', 'software', 'other-robots', 'datasets', 'benchmarks', 'reports', 'stocks', 'entities'];

export const TOOL_DEFS = Object.freeze([
  {
    type: 'function', name: 'search_catalogue', strict: true,
    description: 'Search the Why Humanoid? catalogue (robots, deployment records, components, integrators, software, other robots, reports). Returns records with ref, title, a short snippet and a link. Records are claims as recorded from public sources, not verified facts.',
    parameters: { type: 'object', additionalProperties: false, required: ['query', 'category'], properties: {
      query: { type: 'string', description: 'Words to look for, at most 120 characters' },
      category: { type: 'string', enum: CATEGORY_IDS, description: 'Optional category id; empty string for all' },
    } },
  },
  {
    type: 'function', name: 'find_integrators', strict: true,
    description: 'Providers in the Integrators catalogue (integration, distribution, training, OEM-led delivery). Each result keeps roles, stated service coverage, documented location (never service coverage), humanoid platforms, named projects, review date, sources and limitations. A distributor is not an integrator; a project country is not service coverage.',
    parameters: { type: 'object', additionalProperties: false, required: ['query', 'service_country'], properties: {
      query: { type: 'string', description: 'Words matched against name, roles, services, sectors and platforms; empty for any' },
      service_country: { type: 'string', description: 'Country or region that must appear in the stated service coverage; empty for any' },
    } },
  },
  {
    type: 'function', name: 'find_other_robots', strict: true,
    description: 'Non-humanoid robot models (mobile robots, cobots, cleaning, inspection, etc.) and documented cases from the Other Robots atlas, with sources and limitations. Use it to consider whether another robot class fits better than a humanoid.',
    parameters: { type: 'object', additionalProperties: false, required: ['query', 'task'], properties: {
      query: { type: 'string', description: 'Words matched against model, manufacturer, family, task and environment; empty for any' },
      task: { type: 'string', enum: ['', 'transport', 'manipulate', 'deliver', 'clean', 'inspect', 'interact', 'learn', 'cultivate'], description: 'Task family of the atlas; empty string for any' },
    } },
  },
  {
    type: 'function', name: 'find_offers', strict: true,
    description: 'Commercial offers (purchase, rental, RaaS, robot-delivered services) as their sources state them, with provider, task, territory basis, price status and last check date. Published charges are never the total cost to a company.',
    parameters: { type: 'object', additionalProperties: false, required: ['query', 'territory'], properties: {
      query: { type: 'string', description: 'Words that must all appear in the offer; empty for any' },
      territory: { type: 'string', description: 'ISO 3166-1 alpha-2 country code, or empty' },
    } },
  },
]);
export const TOOL_NAMES = new Set(TOOL_DEFS.map((t) => t.name));

// The registry of everything tools returned in this request: ref -> { kind, title, url, date }.
export function createRegistry() {
  const refs = new Map();
  return {
    refs,
    add(ref, entry) { if (entry.url) refs.set(ref, { ref, ...entry }); return ref; },
    urls() { return new Set([...refs.values()].flatMap((e) => [e.url, ...(e.sources ?? [])]).filter(Boolean)); },
  };
}

function bound(out) {
  let s = JSON.stringify(out);
  for (const key of ['results', 'providers', 'models', 'cases', 'offers']) {
    while (s.length > MAX_TOOL_OUTPUT && Array.isArray(out[key]) && out[key].length > 1) { out[key].pop(); out.truncated = true; s = JSON.stringify(out); }
  }
  return s.length > MAX_TOOL_OUTPUT ? JSON.stringify({ error: 'result_too_large' }) : s;
}

// Runs one tool call. ctx: { db, scope ('full' | 'preview'), fetchPublic, siteOrigin, appUrl, registry }.
export async function runTool(name, rawArgs, ctx) {
  let args;
  try { args = JSON.parse(rawArgs || '{}'); } catch { return JSON.stringify({ error: 'invalid_arguments' }); }
  if (!args || typeof args !== 'object' || Array.isArray(args)) return JSON.stringify({ error: 'invalid_arguments' });
  const q = typeof args.query === 'string' ? args.query.slice(0, 120).trim() : '';
  const site = ctx.siteOrigin.replace(/\/$/, '');
  try {
    if (name === 'search_catalogue') {
      const category = CATEGORY_IDS.includes(args.category) ? args.category : '';
      if (!q && !category) return JSON.stringify({ error: 'query_required' });
      const r = await search(ctx.db, { fetchPublic: ctx.fetchPublic, scope: ctx.scope, q, category, page: '1' });
      const results = r.results.slice(0, 8).map((x) => {
        const url = x.link.startsWith('/') ? `${site}${x.link}` : https(`${ctx.appUrl}#${x.link}`);
        const ref = ctx.registry.add(`cat:${x.category}/${x.id}`, { kind: 'catalogue_record', title: str(x.title, 160), url });
        return { ref, category: x.category_title, title: str(x.title, 160), subtitle: str(x.subtitle, 160), snippet: x.snippet ? str(`${x.snippet.label}: ${x.snippet.text}`, 260) : null, url,
          ...(x.record_type ? { record_type: x.record_type, identity: x.identity,
            ...(x.record_type === 'case' ? { task: x.task, case_status: x.case_status } : {}) } : {}) };
      });
      return bound({ scope: ctx.scope === 'full' ? `all fields (${ctx.fullReason ?? 'data subscription'})` : 'public values only', total: r.total, results,
        ...(r.identity_gap ? { identity_gap: r.identity_gap } : {}),
        ...(r.incomplete ? { incomplete: true, unavailable_sources: r.unavailable_sources } : {}),
        note: 'Records are claims as recorded from public sources, not verified facts.' });
    }
    if (name === 'find_integrators') {
      const country = typeof args.service_country === 'string' ? args.service_country.slice(0, 60).trim().toLowerCase() : '';
      const page = await queryDatasetRows(ctx.db, 'integrators', { limit: 500, offset: 0, q: null, publicValues: false });
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const hay = (d) => [d.name, d.canonical_name, d.roles, d.services, d.sectors, d.humanoid_platforms, d.description].join(' ').toLowerCase();
      const rows = page.rows.map((r) => r.data ?? r).filter((d) => d && d.provider_id && words.every((w) => hay(d).includes(w)) && (!country || String(d.service_coverage ?? '').toLowerCase().includes(country)));
      const providers = rows.slice(0, 8).map((d) => {
        const sources = String(d.source_urls ?? '').split(/\s+/).map(https).filter(Boolean).slice(0, 3);
        const url = https(d.url) ?? sources[0] ?? null;
        const ref = ctx.registry.add(`int:${d.provider_id}`, { kind: 'integrator', title: str(d.name, 120), url, date: d.reviewed_at || null, sources });
        return {
          ref, name: str(d.name, 120), roles: known(d.roles), stated_service_coverage: known(d.service_coverage),
          documented_location_not_service_coverage: known(d.evidenced_location), humanoid_platforms: known(d.humanoid_platforms),
          named_humanoid_project: known(d.humanoid_project), evidence_stage: known(d.evidence_stage), catalogue_status: known(d.catalog_status),
          pricing: known(d.pricing), reviewed_at: d.reviewed_at || null, limitations: str(d.limitations, 300), url, sources,
        };
      });
      return bound({ total: rows.length, providers, directory: `${site}/integrators/`, note: 'Offered is not delivered. Stated service coverage comes only from the provider; a location or a project country is not coverage.' });
    }
    if (name === 'find_other_robots') {
      const atlas = await readPublicOtherRobots(ctx.fetchPublic);
      const task = typeof args.task === 'string' ? args.task.slice(0, 60).trim().toLowerCase() : '';
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const modelsById = new Map(atlas.models.map((m) => [m.model_id, m]));
      const caseTask = (c) => String(c.task ?? '').toLowerCase();
      // Case-model relations (16 Dec 2026): a documented case can find the model it names for the case's task, but the
      // model keeps its own stated tasks, capabilities and availability; the case's task, status and human conditions
      // travel with the case and are never copied onto the model.
      const caseIdsOf = new Map();
      for (const c of atlas.cases) for (const id of c.model_ids ?? []) caseIdsOf.set(id, [...(caseIdsOf.get(id) ?? []), c]);
      const modelHay = (m) => [m.name, m.manufacturer, ...(m.families ?? []), ...(m.tasks ?? []), ...(m.environments ?? []), m.architecture].join(' ').toLowerCase();
      const caseHay = (c) => [c.title, c.operator, c.task, c.sector, ...(c.families ?? []), ...(c.model_ids ?? []).flatMap((id) => [modelsById.get(id)?.name, modelsById.get(id)?.manufacturer])].join(' ').toLowerCase();
      const caseOut = new Map();
      const caseRef = (c) => {
        if (caseOut.has(c.case_id)) return caseOut.get(c.case_id).ref;
        const sources = (c.sources ?? []).map((x) => https(x.url)).filter(Boolean).slice(0, 2);
        const ref = ctx.registry.add(`orc:${c.case_id}`, { kind: 'other_robot_case', title: str(c.title, 120), url: sources[0] ?? null, date: c.reported_date || null, sources });
        caseOut.set(c.case_id, { ref, c, sources });
        return ref;
      };
      const modelOut = new Map();
      const modelRef = (m) => {
        if (modelOut.has(m.model_id)) return modelOut.get(m.model_id).ref;
        const sources = (m.sources ?? []).map((x) => https(x.url)).filter(Boolean).slice(0, 2);
        const url = https(m.official_url) ?? sources[0] ?? null;
        const checked = (m.sources ?? []).map((x) => x.checked_at).filter(Boolean).sort().pop() ?? null;
        const ref = ctx.registry.add(`orm:${m.model_id}`, { kind: 'other_robot_model', title: str(m.name, 120), url, date: checked, sources });
        modelOut.set(m.model_id, { ref, m, sources, url, checked });
        return ref;
      };
      const matchedCases = atlas.cases.filter((c) => words.every((w) => caseHay(c).includes(w)) && (!task || caseTask(c).includes(task))).slice(0, 4);
      const models = [];
      for (const m of atlas.models) {
        if (models.length >= 6) break;
        const byOwnTasks = words.every((w) => modelHay(m).includes(w)) && (!task || (m.tasks ?? []).join(' ').toLowerCase().includes(task));
        const viaCases = matchedCases.filter((c) => (c.model_ids ?? []).includes(m.model_id));
        if (!byOwnTasks && !viaCases.length) continue;
        modelRef(m);
        const { ref, sources, url, checked } = modelOut.get(m.model_id);
        models.push({
          ref, name: str(m.name, 120), manufacturer: str(m.manufacturer, 120), families: m.families,
          match: byOwnTasks ? 'model_stated_tasks' : 'named_in_documented_case',
          tasks_stated_for_model: m.tasks, environments: m.environments, human_assistance: str(m.human_assistance, 200),
          capabilities_as_stated: (m.capabilities ?? []).slice(0, 3).map((c) => str(c, 160)),
          availability: str(typeof m.availability === 'object' ? JSON.stringify(m.availability) : m.availability, 200),
          limitations: str(Array.isArray(m.limitations) ? m.limitations.join(' ') : m.limitations, 240),
          documented_cases: (caseIdsOf.get(m.model_id) ?? []).slice(0, 4).map((c) => ({ case_ref: caseRef(c), task: c.task, status: c.status, reported_date: c.reported_date ?? null })),
          sources_checked_at: checked, url, sources,
        });
      }
      const cases = matchedCases.map((c) => {
        const ref = caseRef(c);
        const { sources } = caseOut.get(c.case_id);
        return {
          ref, title: str(c.title, 160), operator: str(c.operator, 120), project_country_not_service_coverage: c.country ?? null, task: c.task, sector: c.sector,
          status: c.status === 'operation' ? `operation reported on ${c.reported_date ?? 'an unstated date'}` : c.status, reported_date: c.reported_date ?? null,
          models_named: (c.model_ids ?? []).map((id) => modelsById.get(id)).filter(Boolean).map((m) => ({ model_ref: modelRef(m), name: str(`${m.manufacturer} ${m.name}`, 160) })),
          control_mode: c.control_mode ?? 'not stated',
          conditions_as_reported: str(c.description, 700),
          limitations: str(Array.isArray(c.limitations) ? c.limitations.join(' ') : c.limitations, 700), sources,
        };
      });
      return bound({ models, cases, snapshot: atlas.exported_at ?? null, note: 'Manufacturer statements are claims. A case is evidence only for the model it names, for that case: its task, status and human conditions do not change the model\'s stated tasks, capabilities or availability. A pilot is not production or general commercial availability.' });
    }
    if (name === 'find_offers') {
      const ix = offerIndex(await readPublicOffers(ctx.fetchPublic));
      const territory = typeof args.territory === 'string' && /^[A-Za-z]{2}$/.test(args.territory) ? args.territory.toUpperCase() : undefined;
      const r = findOffers(ix, { ...(q ? { q: q.slice(0, 100) } : {}), ...(territory ? { territory } : {}), limit: 6 });
      const offers = r.offers.map((o) => {
        const url = https(`${site}${o.path}`);
        const ref = ctx.registry.add(`off:${o.offer_id}`, { kind: 'commercial_offer', title: str(o.title, 160), url, date: o.last_checked_at || null });
        return { ref, title: str(o.title, 160), provider: o.provider?.name ?? null, modality: o.modality_label, offer_status: o.offer_status, task: o.task_label, territory_basis: o.territory_basis, territory_match: o.territory_match ?? null, published_charges: o.price, last_checked_at: o.last_checked_at, url };
      });
      return bound({ total: r.total, offers, note: 'As the sources state them; not a quotation or availability check. Published charges are not the total cost; costs the customer keeps are not modelled.' });
    }
    return JSON.stringify({ error: 'unknown_tool' });
  } catch (e) {
    if (e instanceof OfferInputError) return JSON.stringify({ error: e.code });
    return JSON.stringify({ error: 'source_unavailable' });
  }
}
