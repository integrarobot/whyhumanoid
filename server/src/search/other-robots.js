// Read-time search documents from the same validated public snapshot as get_atlas. No workbook or D1 writes.
// Models retain their own claims; cases name models only through the reviewed model_ids relation.
import registry from '../../../tools/permalinks.json' with { type: 'json' };
import { CASE_STATUS, CONTROL_MODES, FAMILIES, TASKS } from '../other-robots/contract.js';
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
      identity: { model_ids: c.model_ids, models: models.map(identity) }, task: c.task, case_status: c.status },
    [c.title, c.operator, c.case_id, ...models.flatMap((m) => [m.name, m.manufacturer, modelName(m)])], data,
    [...tagsFor('other-robots', { list: 'other_robot' }), ...tagsFor('deployments', { country: c.country })]);
  }
  return { documents, identity: version?.identity ?? null, exact: (version?.exact ?? []).map(identity), known: (version?.known ?? []).map(identity) };
}
