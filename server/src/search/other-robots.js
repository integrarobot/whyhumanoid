// Read-time search documents from the same validated public snapshot as get_atlas. No workbook or D1 writes.
// Models retain their own claims; cases name models only through the reviewed model_ids relation.
import registry from '../../../tools/permalinks.json' with { type: 'json' };
import { CASE_STATUS, CONTROL_MODES, EVIDENCE_ORIGIN, FAMILIES, TASKS, safeUrl } from '../other-robots/contract.js';
import { norm } from './normalize.js';
import { numberedModel, textStates } from './identity.js';
import { tagsFor } from './vocabulary.js';

const text = (xs) => xs.filter((x) => x !== null && x !== undefined && String(x).trim()).join(' · ');
const labels = (xs, vocabulary) => (xs ?? []).map((x) => vocabulary[x] ?? x).join(', ');
const identity = (m) => ({ model_id: m.model_id, manufacturer: m.manufacturer, name: m.name, version: m.version ?? null });
const modelName = (m) => [m.manufacturer, m.name].filter(Boolean).join(' ');
const modelPath = (m) => m.canonical_catalogue_url ?? '/other-robots/models/' +
  (registry.other_robot_atlas?.[m.model_id]?.at(-1) ?? m.model_id.replace(/^OR-[A-Z]-/, '').toLowerCase()) + '/';

// A specific maker/model or version in the query constrains identity, even when another version's limitations
// mention it. A lone shared word such as Stretch stays ambiguous and finds both makers. Family-only cases never
// gain a model from their prose, a family name or the robot used by some other case.
function requestedModels(models, phrase) {
  const query = ' ' + norm(phrase) + ' ';
  const matches = models.flatMap((m) => [m.name, modelName(m), m.model_id].map(norm)
    .filter((name) => name.includes(' ') && query.includes(' ' + name + ' '))
    .map((name) => ({ id: m.model_id, length: name.split(' ').length })));
  const longest = Math.max(0, ...matches.map((m) => m.length));
  return longest ? new Set(matches.filter((m) => m.length === longest).map((m) => m.id)) : null;
}

// An explicit version ("Stretch Gen 2", "Stretch 2") selects only models recorded as that version, by name or by the
// version field. exact is empty when the atlas records none; known then lists the models that do carry the name, so a
// gap can be stated without offering another version, or another maker's robot, as the one asked for.
function requestedVersion(models, phrase, generation) {
  const query = ' ' + norm(phrase) + ' ';
  const words = (...xs) => ' ' + norm(xs.filter(Boolean).join(' ')) + ' ';
  const makers = [...new Set(models.map((m) => norm(m.manufacturer)))].filter((n) => n && query.includes(' ' + n + ' '));
  const candidates = makers.length ? models.filter((m) => makers.some((n) => words(m.manufacturer).includes(' ' + n + ' '))) : models;
  if (generation) {
    const subject = ' ' + generation.subject + ' ';
    return {
      identity: generation,
      exact: candidates.filter((m) => words(m.name, m.manufacturer).includes(subject) && textStates(words(m.name, m.version), generation)),
      known: candidates.filter((m) => words(m.name).includes(subject)),
    };
  }
  const families = [...new Set(models.map((m) => /^(.+) \d$/.exec(norm(m.name))?.[1]).filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const family of families) {
    const at = query.indexOf(' ' + family + ' ');
    const number = at < 0 ? null : /^(\d) /.exec(query.slice(at + family.length + 2))?.[1];
    if (!number) continue;
    const exact = candidates.filter((m) => norm(m.name) === family + ' ' + number);
    return {
      identity: numberedModel(family, number, exact.length > 0), exact,
      known: candidates.filter((m) => (norm(m.name) + ' ').startsWith(family + ' ')),
    };
  }
  return null;
}

// generation: the explicit generation of the query (identity.js), or null. The returned identity is that generation or
// the numbered model the atlas recognises, and applies to every other source of the search too.
export function otherRobotSearchIndex(atlas, phrase, generation = null) {
  const byId = new Map(atlas.models.map((m) => [m.model_id, m]));
  const version = requestedVersion(atlas.models, phrase, generation);
  const requested = version ? new Set(version.exact.map((m) => m.model_id)) : requestedModels(atlas.models, phrase);
  const documents = [];
  const add = (doc, names, data, tags) => documents.push({
    dataset: 'other-robots', position: documents.length, ...doc, data,
    names: '|' + [...new Set(names.filter(Boolean).map(norm))].join('|') + '|',
    haystack: ' ' + norm([...names, ...Object.values(data)].filter(Boolean).join(' ')) + ' ',
    tags: '|' + [...new Set(tags)].join('|') + '|',
  });
  for (const m of atlas.models) {
    if (requested && !requested.has(m.model_id)) continue;
    const data = {
      name: m.name, manufacturer: m.manufacturer, version: m.version ?? '',
      families: labels(m.families, FAMILIES), tasks: labels(m.tasks, TASKS),
      description: (m.capabilities ?? []).join('; '),
      environments: (m.environments ?? []).join(', '), human_assistance: m.human_assistance ?? '',
      requirements: (m.requirements ?? []).join('; '),
      commercial_terms: (m.commercial_terms ?? []).map((t) => t.terms).join('; '), limitations: m.limitations,
    };
    add({ row_id: m.model_id, title: modelName(m), subtitle: text(['Robot model', data.families]),
      link: modelPath(m), record_type: 'model', identity: identity(m), legacy_name: m.legacy_name },
    [m.name, m.manufacturer, modelName(m), m.model_id], data, tagsFor('other-robots', { list: 'other_robot' }));
  }
  for (const c of atlas.cases) {
    if (requested && !c.model_ids.some((id) => requested.has(id))) continue;
    const models = c.model_ids.map((id) => byId.get(id));
    const data = {
      name: c.title, operator: c.operator, site: c.site ?? '', models: models.map(modelName).join('; '),
      task: TASKS[c.task] ?? c.task, sector: c.sector, country: c.country ?? '',
      status: CASE_STATUS[c.status], control_mode: CONTROL_MODES[c.control_mode] ?? '',
      reported_date: c.reported_date ?? '', description: c.description, limitations: c.limitations,
    };
    add({ row_id: c.case_id, title: c.title, subtitle: text(['Case', data.models || 'Exact model not established', data.task, data.status]),
      link: '/other-robots/cases/#' + c.case_id, record_type: 'case',
      identity: { model_ids: c.model_ids, models: models.map(identity) }, task: c.task, case_status: c.status,
      case_evidence: caseEvidence(c), case_text: { description: c.description ?? null, limitations: c.limitations ?? null },
      case_keys: { id: norm(c.case_id), site: c.site ? norm(c.site) : '' } },
    [c.title, c.operator, c.case_id, ...models.flatMap((m) => [m.name, m.manufacturer, modelName(m)])], data,
    [...tagsFor('other-robots', { list: 'other_robot' }), ...tagsFor('deployments', { country: c.country })]);
  }
  return { documents, identity: version?.identity ?? null, exact: (version?.exact ?? []).map(identity), known: (version?.known ?? []).map(identity) };
}

// ---- Case evidence on search results (client trials, 18 Dec 2026). Agents could not fetch the whole atlas, so each
// matched atlas case carries its own dates and first sources, copied exactly from the validated public snapshot.
// Nothing is added, inferred or shortened: a value the record lacks is null, and a source that is not a safe public
// https link, or is too long to be compact, is left out rather than clipped.
export const CASE_SOURCE_LIMIT = 2;
const MAX_SOURCE_URL = 600;
const MAX_SOURCE_TEXT = 300;
const compactText = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= MAX_SOURCE_TEXT;

function caseEvidence(c) {
  const all = Array.isArray(c.sources) ? c.sources : [];
  const sources = all
    .filter((s) => s && typeof s.url === 'string' && s.url.length <= MAX_SOURCE_URL && safeUrl(s.url) && compactText(s.title) && compactText(s.publisher))
    .slice(0, CASE_SOURCE_LIMIT)
    .map((s) => ({ url: s.url, title: s.title, publisher: s.publisher, published_at: typeof s.published_at === 'string' ? s.published_at : null }));
  return {
    reported_date: typeof c.reported_date === 'string' && c.reported_date ? c.reported_date : null,
    evidence_origin: EVIDENCE_ORIGIN[c.evidence_origin] ? c.evidence_origin : null,
    evidence_origin_label: EVIDENCE_ORIGIN[c.evidence_origin] ?? null,
    sources,
    sources_recorded: all.length,
  };
}

// A search that names one case's site or ID, and finds exactly that one atlas case, also gets the case's description
// and limitations whole. Both are given unabridged or both are omitted: a description is never served without its caveats.
export const LINKED_EVIDENCE_MAX_CHARS = 8000;

// Named: the whole site or case ID is in the query, the query is part of the site, or the query holds the site's
// leading place name ("Falset" of "Falset plant (Tarragona, Catalonia)"). An operator or task word alone is not a site.
export function namesCaseSiteOrId(doc, phrase) {
  if (!phrase || !doc?.case_keys) return false;
  const q = ' ' + phrase + ' ';
  if (doc.case_keys.id && q.includes(' ' + doc.case_keys.id + ' ')) return true;
  const site = doc.case_keys.site;
  if (!site) return false;
  const lead = site.split(' ')[0];
  return q.includes(' ' + site + ' ') || (' ' + site + ' ').includes(q) || (lead.length >= 4 && q.includes(' ' + lead + ' '));
}

export function linkedCaseEvidence(doc) {
  const { description, limitations } = doc.case_text;
  const characters = (description ?? '').length + (limitations ?? '').length;
  const base = {
    case_id: doc.row_id, link: doc.link,
    scope: 'This record reflects what its sources report. It is not evidence about another site, unit, model or generation.',
  };
  if (characters > LINKED_EVIDENCE_MAX_CHARS) return {
    ...base, status: 'omitted_over_size_bound', max_characters: LINKED_EVIDENCE_MAX_CHARS, characters,
    note: 'The description and limitations are longer than this response allows, so both are omitted rather than shortened. Read them in full at the link.',
  };
  return { ...base, status: 'complete', description, limitations };
}

// ---- Stretch identity disambiguation (client trials, 18 Dec 2026). "Stretch" names robots of different makers, and
// a client read Boston Dynamics' next-generation launch as a Hello Robot version. This notice adds no result and changes
// no ranking, total or identity; it lists the makers and exact models from the validated atlas and keeps the launch
// apart from them. Launch facts are the reviewed source bd-stretch-next-gen and claim clm-stretch-ng-upgrades of
// data/capabilities/relations.json (checked 2026-12-17); server/test/client-evidence.test.js holds them to that file.
export const STRETCH_NEXT_GEN_LAUNCH = Object.freeze({
  manufacturer: 'Boston Dynamics',
  subject: 'Next-generation Stretch',
  names_in_source: Object.freeze(['Next-generation Stretch', 'Stretch Gen 2']),
  kind: 'manufacturer_launch_announcement',
  date: '2026-11-03',
  date_basis: 'source_published',
  // The catalogue models the reviewed mapping links to this launch (robot_scope.refs of cap-stretch-next-gen-upgrades).
  model_refs: Object.freeze([]),
  source: Object.freeze({
    url: 'https://bostondynamics.com/news/boston-dynamics-launches-next-generation-stretch-robot/',
    title: 'Boston Dynamics launches next-generation Stretch robot',
    publisher: 'Boston Dynamics',
    published_at: '2026-11-03',
    checked_at: '2026-12-17',
  }),
});

const NEXT_GENERATION = / (?:next|new) ?gen(?:eration)? | (?:nueva|proxima|siguiente) generacion /;
const isStretchModel = (m) => { const n = norm(m.name); return n === 'stretch' || n.startsWith('stretch '); };
const listNames = (ms) => ms.map((m) => `${modelName(m)} (${m.model_id})`).join(', ');

// models: the validated atlas models. phrase: the normalised query. identity: the generation or numbered model the
// search resolved. matches: the atlas documents this query found. Null unless the query names Stretch and either a
// Stretch maker, a generation, or a result that is (or names) a Stretch model, so "stretch wrapping" gets no notice.
export function stretchDisambiguation(models, phrase, { identity: resolved = null, matches = [] } = {}) {
  const q = ' ' + phrase + ' ';
  if (!q.includes(' stretch ')) return null;
  const stretch = (models ?? []).filter(isStretchModel);
  if (!stretch.length) return null;
  const ids = new Set(stretch.map((m) => m.model_id));
  const makerNamed = stretch.some((m) => norm(m.manufacturer) && q.includes(' ' + norm(m.manufacturer) + ' '));
  const generation = resolved?.subject === 'stretch' || NEXT_GENERATION.test(q);
  const found = matches.some((d) => d.record_type === 'model' ? ids.has(d.row_id) : (d.identity?.model_ids ?? []).some((id) => ids.has(id)));
  if (!makerNamed && !generation && !found) return null;

  const makers = [...new Set(stretch.map((m) => m.manufacturer))];
  const launch = STRETCH_NEXT_GEN_LAUNCH;
  const same = stretch.filter((m) => m.manufacturer === launch.manufacturer);
  const others = stretch.filter((m) => m.manufacturer !== launch.manufacturer);
  const sameNote = !same.length
    ? `The atlas holds no ${launch.manufacturer} Stretch model record.`
    : same.every((m) => m.version === null || m.version === undefined)
      ? `It is not a model record: the indexed ${launch.manufacturer} record ${listNames(same)} states no generation and is not linked to the launch.`
      : `It is not a model record. Whether an indexed ${launch.manufacturer} record is this generation is stated only by that record's own version.`;
  return {
    subject: 'Stretch',
    note: 'Check the manufacturer before using a Stretch record. Each maker\'s models are listed separately by exact ID. A version, generation, announcement or case belongs only to the maker and model its own record names.',
    makers: makers.map((manufacturer) => ({ manufacturer, models: stretch.filter((m) => m.manufacturer === manufacturer).map(identity) })),
    announcements: [{
      manufacturer: launch.manufacturer, subject: launch.subject, names_in_source: [...launch.names_in_source],
      kind: launch.kind, date: launch.date, date_basis: launch.date_basis, source: { ...launch.source },
      note: [
        `${launch.manufacturer} announced the launch of its next-generation Stretch on 3 November 2026 (manufacturer source).`,
        sameNote,
        'An announcement is not evidence of any installation: the generation of an installed unit needs evidence from that site.',
        others.length ? `It is unrelated to ${listNames(others)}, made by ${new Set(others.map((m) => m.manufacturer)).size === 1 ? 'a different company' : 'other companies'}.` : '',
      ].filter(Boolean).join(' '),
      ...(launch.model_refs.length ? {} : { model_id_gap: modelIdGap(launch, same) }),
    }],
  };
}

// Client trials, 18 Dec 2026: a client still summarised a Boston Dynamics Stretch record ID as the launched generation's
// ID. This states the gap of this one reviewed announcement mapping only. It is not a rule for other or later records and
// leaves every record's version as it is: whether a record is a given generation is still stated only by its own version.
function modelIdGap(launch, same) {
  return {
    status: 'no_verified_generation_model_id',
    generation_model_id: null,
    scope: 'this_reviewed_announcement_mapping',
    checked_at: launch.source.checked_at,
    linked_model_ids: [...launch.model_refs],
    same_maker_model_ids_not_linked: same.map((m) => m.model_id),
    source_role: 'launch_announcement_not_model_evidence',
    note: 'The reviewed mapping of this announcement links no catalogue model ID to the announced generation. Do not label any ID in same_maker_model_ids_not_linked as that generation\'s ID. The launch source is not evidence about any model record.',
  };
}
