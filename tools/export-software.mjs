#!/usr/bin/env node
// Software explorer, profiles and comparison (Javier, 30 Nov 2026): the public snapshot of the Software tab's additive
// enrichment block H:W (task and type classification, the ten reviewed resource profiles) joined to the published
// directory (data/preview/software.json) and to the reviewed reading in tools/software-review.json (task definitions and
// the comparison). Software is free in full.
//
//   node --no-warnings tools/export-software.mjs --from <private export> [--exported-at <ISO>]
//       Read the enrichment block of the workbook export, validate it against the canonical directory of the same export
//       (which must equal the committed data/preview/software.json: run export-database --only software first), and
//       write data/software/enrichment.json (the block's cells, all public) and data/software/atlas.json.
//   node --no-warnings tools/export-software.mjs
//       Rebuild data/software/atlas.json from the committed enrichment.json (no workbook needed).
//   node --no-warnings tools/export-software.mjs --check
//       Rebuild in memory and fail if the committed atlas differs or any invariant breaks (CI).
//   node --no-warnings tools/export-software.mjs --check --from <private export>
//       Fail if the workbook's directory (A:F) or enrichment block (H:W) differs from what is published, so a source
//       correction cannot stay invisible behind a green CI. Writes nothing. D1 does not store H:W.
//
// Matching is by exact list, name and URL, never by a row position. A task or type is an editorial classification of a
// catalogue description, not a primary-source verification; a profile's sources are citations, not an independent
// performance verification. The catalogue entry keeps its own type (a company stays a company); a reviewed profile has
// its own type, and type filters may use either.

import { existsSync, readFileSync, realpathSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DATASETS } from '../server/src/datasets.js';
import { normalizeTab } from '../server/src/import/normalize.js';
import { exactAddress } from '../server/src/catalogue/directory.js';
import {
  ACCESS_TAGS, ENRICHMENT_HEADERS, FACT_KINDS, FACT_SECTIONS, RELATION_CLASSES, RESOURCE_TYPES, ROBOT_RELATIONSHIPS,
  SCOPE_RELATIONSHIPS, TASK_IDS, enrichmentRowsFromValues, readSoftwareEnrichment,
} from '../server/src/catalogue/software-enrichment.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const ENRICHMENT = 'data/software/enrichment.json';
const ATLAS = 'data/software/atlas.json';
// The ten profiles reviewed on 30 Nov 2026 (the historical fixture). Reviewed profiles are added, never substituted:
// every baseline profile must remain, and an added one (Qualia, the eleventh, 30 Nov 2026) passes the same structural
// validation as the ten (server/src/catalogue/software-enrichment.js). The fixture keeps its ten.
export const BASELINE_PROFILE_IDS = Object.freeze(['foxglove', 'gazebo', 'genesis', 'groot', 'isaac-sim', 'lerobot', 'openpi', 'osmo', 'protomotions', 'ros-2']);
// Every public directory field counts (other names, descriptions and groups, the canonical pointer of a membership);
// only the list position (_row) is left out, so a correction anywhere in A:F is a difference.
const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v ?? null);
const publicRow = ({ _row, ...r }) => JSON.stringify(stable(r));
export const sameDirectory = (fresh, published) => fresh.length === published.length && fresh.every((r, i) => publicRow(r) === publicRow(published[i]));

// The atlas from its three inputs. Throws on any broken invariant.
export function buildSoftwareAtlas({ preview, enrichment, review }) {
  const entries = preview.rows;
  const rows = enrichment ? enrichment.rows.map((cells, i) => ({ sheetRow: null, cells, index: i })) : [];
  if (enrichment && JSON.stringify(enrichment.headers) !== JSON.stringify(ENRICHMENT_HEADERS)) throw new Error(`${ENRICHMENT}: headers differ from the contract`);
  const { records, byEntry } = readSoftwareEnrichment(rows, entries);
  const problems = [];

  // Review file: the tasks are exactly the contract's, in its order.
  if (JSON.stringify(review.tasks.map((t) => t.id)) !== JSON.stringify(TASK_IDS)) problems.push('tools/software-review.json: tasks differ from the contract task ids');
  for (const t of review.tasks) if (!t.label || !t.definition) problems.push(`task ${t.id}: label and definition are required`);

  const profilesById = new Map();
  const outEntries = entries.map((e, i) => {
    const r = byEntry.get(i) ?? null;
    const p = r?.profile ?? null;
    if (p) profilesById.set(p.id, { record: r, entry: e });
    return {
      key: r?.id ?? null,
      list: e.list,
      name: e.name,
      url: e.url,
      description: e.description ?? null,
      group: e.group ?? null,
      canonical: e.canonical !== false,
      ...(e.canonical === false ? { canonical_list: e.canonical_list, canonical_name: e.canonical_name } : {}),
      also_listed_as: e.also_listed_as ?? [],
      other_names: e.other_names ?? [],
      other_descriptions: e.other_descriptions ?? [],
      other_groups: e.other_groups ?? [],
      classified: Boolean(r),
      task_ids: r ? r.task_ids : [],
      resource_type: r ? r.resource_type : null,
      basis: r ? r.basis : null,
      classified_at: r?.reviewed_at ?? null,
      profile: p ? p.id : null,
      profile_type: p ? p.filter_type : null,
      profile_task_ids: p ? p.task_ids : [],
      access_tags: p ? p.access_tags : [],
      robots: p ? p.robot_relations.map((x) => ({ robot: x.robot, relationship: x.relationship, classes: ROBOT_RELATIONSHIPS[x.relationship].classes })) : [],
    };
  });

  // One identity per canonical entry: a membership row (the same entry in a second list) shares its canonical entry's
  // identity, matched by list, name and exact address. Counts are of identities, whichever of their rows matches.
  outEntries.forEach((e, i) => {
    if (e.canonical) { e.identity = `e${i}`; return; }
    const at = outEntries.findIndex((c) => c.canonical && c.list === e.canonical_list && c.name === e.canonical_name && exactAddress(c.url) === exactAddress(e.url));
    if (at < 0) problems.push(`membership ${e.list} "${e.name}": no canonical entry ${e.canonical_list} "${e.canonical_name}" at the same address`);
    e.identity = `e${at}`;
  });
  // "No task established" belongs to the identity: none of its rows, in either list, establishes a task.
  const withTask = new Set(outEntries.filter((e) => e.task_ids.length || e.profile_task_ids.length).map((e) => e.identity));
  for (const e of outEntries) e.no_task = !withTask.has(e.identity);
  const profiles = [...profilesById.values()].map(({ record, entry }) => ({
    ...record.profile,
    enrichment_id: record.id,
    reviewed_at: record.reviewed_at,
    catalogue: { list: entry.list, name: entry.name, url: entry.url, description: entry.description ?? null, group: entry.group ?? null, resource_type: record.resource_type, task_ids: record.task_ids },
  })).sort((a, b) => a.name.localeCompare(b.name));
  const moved = new Set(review.moved_simulator_profiles ?? []);
  const movedToSimulators = moved.size > 0 && [...moved].every((id) => !profilesById.has(id));
  if (enrichment) {
    const ids = new Set(profiles.map((p) => p.id));
    for (const id of BASELINE_PROFILE_IDS) if (!ids.has(id) && !(movedToSimulators && moved.has(id))) problems.push(`reviewed profile ${id} is missing: profiles are added, never dropped`);
  }

  // Comparisons: profiles of one reviewed group; every cited source resolves to a profile source or a listed one.
  // Without the enrichment block there are no profiles, so no comparison can be built: the directory is still complete.
  const groups = enrichment ? (review.comparison_groups ?? []).filter((group) => !movedToSimulators || !group.profile_ids.every((id) => moved.has(id))) : [];
  for (const g of groups) for (const id of g.profile_ids) if (!profilesById.has(id)) problems.push(`comparison group ${g.id}: no profile ${id}`);
  const comparisons = (enrichment ? review.comparisons ?? [] : [])
    .filter((comparison) => !movedToSimulators || !comparison.profile_ids.every((id) => moved.has(id))).map((c) => {
    const g = groups.find((x) => x.id === c.group);
    if (!g) problems.push(`comparison ${c.id}: unknown group ${c.group}`);
    if (c.profile_ids.length < 2 || c.profile_ids.length > 3) problems.push(`comparison ${c.id}: compares 2 or 3 profiles`);
    for (const id of c.profile_ids) if (!g?.profile_ids.includes(id)) problems.push(`comparison ${c.id}: ${id} is outside the ${c.group} group`);
    const own = new Map((c.sources ?? []).map((s) => [s.id, s]));
    const resolve = ([owner, id], where) => {
      const s = owner === 'comparison' ? own.get(id) : profilesById.get(owner)?.record.profile.sources.find((x) => x.id === id);
      if (!s) { problems.push(`comparison ${c.id}, ${where}: source ${owner}/${id} does not resolve`); return null; }
      return { owner, id, url: s.url, title: s.title, accessed: s.accessed, locator: s.locator };
    };
    const cites = (list, where) => (list ?? []).map((x) => resolve(x, where)).filter(Boolean);
    for (const r of c.rows) {
      for (const id of c.profile_ids) {
        const cell = r.cells[id];
        if (!cell?.text) problems.push(`comparison ${c.id}: row "${r.criterion}" has no cell for ${id}`);
        else if (!r.editorial && !cell.cites?.length) problems.push(`comparison ${c.id}: row "${r.criterion}", ${id} cites no source`);
      }
      for (const id of Object.keys(r.cells)) if (!c.profile_ids.includes(id)) problems.push(`comparison ${c.id}: row "${r.criterion}" has a cell for ${id}, outside the comparison`);
    }
    return {
      ...c,
      decision: c.decision.map((d, i) => ({ ...d, cites: cites(d.cites, `decision ${i + 1}`) })),
      rows: c.rows.map((r) => ({ ...r, cells: Object.fromEntries(c.profile_ids.map((id) => [id, { text: r.cells[id]?.text ?? '', cites: cites(r.cells[id]?.cites, `${r.criterion}/${id}`) }])) })),
      version_notes: c.version_notes.map((n, i) => ({ ...n, cites: cites(n.cites, `version note ${i + 1}`) })),
    };
  });

  const canon = outEntries.filter((e) => e.canonical);
  const taskSet = (e) => new Set([...e.task_ids, ...e.profile_task_ids]);
  // Identities with at least one row matching: the same count the explorer shows for that filter.
  const identities = (test) => new Set(outEntries.filter(test).map((e) => e.identity)).size;
  const countBy = (ids, test) => ids.map((id) => ({ id, count: identities((e) => test(e, id)) }));
  const tasks = review.tasks.map((t) => ({ ...t, count: identities((e) => taskSet(e).has(t.id)) }));
  const types = countBy(Object.keys(RESOURCE_TYPES), (e, id) => e.resource_type === id || e.profile_type === id).map((t) => ({ ...t, label: RESOURCE_TYPES[t.id] }));
  const robots = [...new Set(outEntries.flatMap((e) => e.robots.map((r) => r.robot)))].sort().map((robot) => ({ robot, count: identities((e) => e.robots.some((r) => r.robot === robot)) }));
  if (problems.length) throw new Error(`Software atlas: ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n- ${problems.join('\n- ')}`);

  return {
    note: 'Public snapshot of the Software category (tools/export-software.mjs): every directory entry as published, with its editorial task and type classification and the reviewed resource profiles. Classifications are editorial readings of the catalogue descriptions, not primary-source verification. Profile sources are citations, not independent performance verification. A catalogue entry keeps its own type; a reviewed profile has its own. Free.',
    snapshot: enrichment?.snapshot ?? null,
    directory_snapshot: preview.snapshot,
    reviewed_at: review.reviewed_at,
    counts: {
      memberships: outEntries.length,
      entries: canon.length,
      classified: outEntries.filter((e) => e.classified).length,
      not_classified: outEntries.filter((e) => !e.classified).length,
      with_task: identities((e) => taskSet(e).size > 0),
      without_task: identities((e) => e.no_task),
      type_unknown: identities((e) => !e.resource_type || e.resource_type === 'unknown'),
      profiles: profiles.length,
    },
    tasks,
    types,
    access_tags: Object.entries(ACCESS_TAGS).map(([id, label]) => ({ id, label, count: identities((e) => e.access_tags.includes(id)) })),
    relation_classes: Object.entries(RELATION_CLASSES).map(([id, label]) => ({ id, label, count: identities((e) => e.robots.some((r) => r.classes.includes(id))) })),
    relationships: Object.entries(ROBOT_RELATIONSHIPS).map(([id, v]) => ({ id, ...v })),
    robots,
    fact_sections: Object.entries(FACT_SECTIONS).map(([id, label]) => ({ id, label })),
    fact_kinds: Object.entries(FACT_KINDS).map(([id, label]) => ({ id, label })),
    scope_relationships: Object.entries(SCOPE_RELATIONSHIPS).map(([id, label]) => ({ id, label })),
    groups,
    entries: outEntries,
    profiles,
    comparisons,
  };
}

const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
const readInputs = () => ({ preview: read('data/preview/software.json'), enrichment: read(ENRICHMENT), review: read('tools/software-review.json') });

// Run as a command (not imported): compare file URLs, so a checkout path with spaces, "?" or non-ASCII letters still runs.
const isMain = (() => { try { return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { return false; } })();
if (isMain) {
  if (arg('--from')) {
    const exported = JSON.parse(readFileSync(arg('--from'), 'utf8'));
    const spec = DATASETS.find((d) => d.id === 'software');
    const values = exported[spec.tab];
    if (!values) throw new Error(`--from: no "${spec.tab}" tab in the export`);
    const preview = read('data/preview/software.json');
    // The directory of this export must be the published one, row for row.
    const tab = normalizeTab(spec, values);
    const fresh = tab.rows.map((r) => r.data);
    const differ = !sameDirectory(fresh, preview.rows);
    if (differ) throw new Error('The directory of this export differs from data/preview/software.json: run export-database --only software with the same export first.');
    const rows = enrichmentRowsFromValues(values);
    if (!rows) throw new Error('This export has no Software enrichment block (H:W).');
    if (process.argv.includes('--check')) {
      // Drift check against a workbook export (weekly flow): a change to A:F or H:W that is not yet published fails here
      // even when data/preview/software.json and CI are unchanged. Nothing is written.
      const committed = existsSync(new URL(ENRICHMENT, root)) ? read(ENRICHMENT).rows : null;
      const cells = rows.map((r) => r.cells);
      if (JSON.stringify(committed) !== JSON.stringify(cells)) {
        const changed = committed ? cells.filter((c, i) => JSON.stringify(c) !== JSON.stringify(committed[i])).length + Math.max(0, committed.length - cells.length) : cells.length;
        console.error(`The workbook Software block H:W differs from ${ENRICHMENT} (${changed} row${changed === 1 ? '' : 's'}): run export-database --only software, then export-software --from with the same export and --exported-at, then build-pages and build-site.`);
        process.exit(1);
      }
      buildSoftwareAtlas({ preview, enrichment: read(ENRICHMENT), review: read('tools/software-review.json') });
      console.log(`Software is current with this export: directory row for row and all ${cells.length} enrichment rows (H:W) as published.`);
      process.exit(0);
    }
    const enrichment = { note: 'Cells of the Software tab enrichment block (columns H:W of the research workbook), as written, in workbook order. All public: classifications and profiles from the public catalogue and official public documentation.', snapshot: arg('--exported-at') ?? new Date().toISOString(), headers: ENRICHMENT_HEADERS, rows: rows.map((r) => r.cells) };
    const atlas = buildSoftwareAtlas({ preview, enrichment, review: read('tools/software-review.json') });
    mkdirSync(new URL('data/software/', root), { recursive: true });
    writeFileSync(new URL(ENRICHMENT, root), json(enrichment));
    writeFileSync(new URL(ATLAS, root), json(atlas));
    console.log(`Software: ${rows.length} enrichment rows, ${atlas.counts.classified} of ${atlas.counts.memberships} memberships with an editorial classification, ${atlas.counts.profiles} profiles, ${atlas.comparisons.length} comparison.`);
  } else if (!existsSync(new URL(ENRICHMENT, root)) && !existsSync(new URL(ATLAS, root))) {
    // Two-phase migration (Codex, 30 Nov 2026): the reader ships first; the snapshot follows once the workbook block is
    // restored and read with --from. Until then nothing is published and there is nothing to check.
    console.log(`${ENRICHMENT} and ${ATLAS} are not published yet: nothing to check (the workbook enrichment block is read with --from).`);
  } else {
    const atlas = buildSoftwareAtlas(readInputs());
    if (process.argv.includes('--check')) {
      const committed = readFileSync(new URL(ATLAS, root), 'utf8');
      if (committed !== json(atlas)) { console.error(`${ATLAS} is out of date: run node --no-warnings tools/export-software.mjs`); process.exit(1); }
      console.log(`${ATLAS} is current: ${atlas.counts.entries} entries (${atlas.counts.memberships} list memberships), ${atlas.counts.classified} with an editorial classification, ${atlas.counts.profiles} profiles, ${atlas.comparisons.length} comparison.`);
    } else {
      writeFileSync(new URL(ATLAS, root), json(atlas));
      console.log(`Wrote ${ATLAS}.`);
    }
  }
}
