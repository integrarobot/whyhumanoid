#!/usr/bin/env node
// Component classification and component-robot relations, public snapshots (30 Nov 2026). Reads the two optional tabs
// of a PRIVATE workbook export (kept outside Git) exactly as the import does (server/src/components/links.js), checks
// them against the PUBLISHED Components catalogue (data/preview/hardware.json and component-software.json) and the
// public Humanoids catalogue (data/humanoids-catalogue.json), and writes only public fields:
//   data/components/classification.json   product type, dominant transmission mechanism, output motion per product
//   data/components/robot-relations.json  documented relations (documented_use, mechanism_only), sources and limits
// Ordered stages, classification sources and check dates are paid passport detail and never written here. Unverified
// and internal relations never leave the workbook.
//
//   node --no-warnings tools/export-component-links.mjs --from <export.json> --exported-at <ISO>
//   node --no-warnings tools/export-component-links.mjs --check                 (CI: the committed files are coherent)
//   node --no-warnings tools/export-component-links.mjs --check --from <export> (fails if the workbook differs)
//   node --no-warnings tools/export-component-links.mjs --from <export> --add-ids CRR-002,CRR-003 --exported-at <ISO>
//     (1 Dec 2026) adds only the named reviewed relations to the published snapshot: the classification file and every
//     published relation stay byte for byte, the snapshot date stays, and the addition is recorded with its own export
//     time under "additions". The whole export is still validated as the import reads it.

import { existsSync, mkdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DATASETS_BY_ID, tabValues } from '../server/src/datasets.js';
import { normalizeTab } from '../server/src/import/normalize.js';
import { catalogueIndex } from './relations.mjs';
import { robotPath } from './build-pages.mjs';
import { CLASSIFICATION_PUBLIC, RELATIONS_PUBLIC } from '../server/src/access/fields.js';
import { CONFIGURATION_KINDS, EVIDENCE_STATUSES, MECHANISMS, OUTPUT_MOTIONS, PRODUCT_TYPES, PUBLISHED_STATUSES, linkProblems, publishedRelation, relationView } from '../server/src/components/links.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
export const CLASSIFICATION_FILE = 'data/components/classification.json';
export const RELATIONS_FILE = 'data/components/robot-relations.json';
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;

// The published catalogues the links point to.
export function publishedCatalogues() {
  const hardware = read('data/preview/hardware.json').rows;
  const software = existsSync(new URL('data/preview/component-software.json', root)) ? read('data/preview/component-software.json').rows : [];
  // The public robot index the robot pages are built from (tools/relations.mjs): canonical slug and display names.
  const humanoids = catalogueIndex();
  return { hardware, software, humanoids };
}
// The permanent robot address, exactly as tools/build-pages.mjs publishes it (robotPath of the canonical slug).
const pathOfRobot = (r) => (r.slug ? robotPath(r.slug) : null);

// The public snapshots from the two tabs' rows (objects with the tab headers as keys).
export function buildLinks({ classification, relations, snapshot }, cat = publishedCatalogues()) {
  const problems = linkProblems({ hardware: cat.hardware, software: cat.software, classification, relations, catalogue: cat.humanoids });
  if (problems.length) throw new Error(`Component links: ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n- ${problems.join('\n- ')}`);
  const products = new Map([...cat.hardware, ...cat.software].map((r) => [r.component_id, r]));
  const robots = new Map(cat.humanoids.map((r) => [String(r.id), { lab: r.lab ?? r.Lab, name: r.robot ?? r.Robot, path: pathOfRobot(r) }]));
  const order = new Map(cat.hardware.map((r, i) => [r.component_id, i]));
  const rows = [...classification].sort((a, b) => (order.get(a.component_id) ?? 1e9) - (order.get(b.component_id) ?? 1e9))
    .map((r) => Object.fromEntries(CLASSIFICATION_PUBLIC.map((f) => [f, r[f]])));
  const published = relations.filter(publishedRelation).map((r) => {
    const v = relationView(r, { components: products, robots });
    const robot = robots.get(v.robot_model_id);
    return { ...v, robot_name: robot ? `${robot.lab} ${robot.name}`.trim() : null, robot_path: robot?.path ?? null, component_path: v.component_id ? `/components/${v.component_id.toLowerCase()}/` : null };
  });
  const vocab = (o) => Object.entries(o).map(([id, label]) => ({ id, label }));
  return {
    classification: {
      note: 'Mechanical classification of reviewed Components products: product type, dominant transmission mechanism and output motion, three independent facets. "unknown" means the source does not say; "not_applicable" that the facet does not apply. Ordered stages, sources and check dates are part of the passport with the data subscription. A product without a row is not classified, not unknown.',
      snapshot,
      vocabulary: { product_type: vocab(PRODUCT_TYPES), transmission_mechanism: vocab(MECHANISMS), output_motion: vocab(OUTPUT_MOTIONS) },
      rows,
    },
    relations: {
      note: 'Documented relations between a Components product and a catalogue robot (documented_use), or a robot and a technology without a named part (mechanism_only), as the cited sources state them. A relation covers what its sources show and nothing more: a robot version or subsystem the sources do not state is null.',
      snapshot,
      vocabulary: { evidence_status: vocab(Object.fromEntries(Object.entries(EVIDENCE_STATUSES).filter(([k]) => PUBLISHED_STATUSES.includes(k)))), configuration_kind: vocab(CONFIGURATION_KINDS), transmission_mechanism: vocab(MECHANISMS) },
      relations: published,
    },
  };
}

// The two tabs of a workbook export, as the import reads them (null when the workbook has no such tab).
export function linksFromExport(exported) {
  const tab = (id) => {
    const spec = DATASETS_BY_ID.get(id);
    const values = tabValues(exported, spec);
    return values ? normalizeTab(spec, values).rows.map((r) => r.data) : null;
  };
  return { classification: tab('component-classification'), relations: tab('component-robot-relations') };
}

// Checks of the committed files on their own (CI): public keys only, published statuses only, every link resolves.
export function committedProblems(cl, rel, cat = publishedCatalogues()) {
  const problems = [];
  const keys = new Set(['relation_id', 'evidence_status', 'component_id', 'component_name', 'component_path', 'robot_model_id', 'robot_name', 'robot_path', 'robot_version', 'configuration_kind', 'joint_or_subsystem', 'transmission_mechanism', 'sources', 'evidence_date', 'checked_at', 'limitations']);
  for (const r of cl.rows) for (const k of Object.keys(r)) if (!CLASSIFICATION_PUBLIC.includes(k)) problems.push(`${CLASSIFICATION_FILE}: ${k} is not public`);
  for (const r of rel.relations) {
    for (const k of Object.keys(r)) if (!keys.has(k)) problems.push(`${RELATIONS_FILE}: ${k} is not a public field`);
    if (!PUBLISHED_STATUSES.includes(r.evidence_status)) problems.push(`${RELATIONS_FILE}: ${r.relation_id} has status ${r.evidence_status}`);
  }
  for (const f of RELATIONS_PUBLIC) if (!['source_url', 'source_locator'].includes(f) && !keys.has(f)) problems.push(`relation field ${f} missing from the projection`);
  const asRows = rel.relations.map((r) => ({ ...r, source_url: r.sources.map((s) => s.url).join('\n'), source_locator: r.sources.map((s) => s.locator).join('\n'), robot_version: r.robot_version ?? '', joint_or_subsystem: r.joint_or_subsystem ?? '', configuration_kind: r.configuration_kind ?? '', transmission_mechanism: r.transmission_mechanism ?? '', evidence_date: r.evidence_date ?? '', limitations: r.limitations ?? '', component_id: r.component_id ?? '' }));
  problems.push(...linkProblems({ hardware: cat.hardware, software: cat.software, relations: asRows, catalogue: cat.humanoids }));
  const products = new Set(cat.hardware.map((r) => r.component_id));
  for (const r of cl.rows) if (!products.has(r.component_id)) problems.push(`${CLASSIFICATION_FILE}: ${r.component_id} is not a published product`);
  for (const r of cl.rows) for (const [f, vocab] of [['product_type', PRODUCT_TYPES], ['transmission_mechanism', MECHANISMS], ['output_motion', OUTPUT_MOTIONS]]) if (!Object.hasOwn(vocab, r[f])) problems.push(`${CLASSIFICATION_FILE}: ${r.component_id} ${f} "${r[f]}"`);
  if (/docs\.google|drive\.google|spreadsheets\/d\//i.test(JSON.stringify([cl, rel]))) problems.push('holds a private link');
  return problems;
}

const isMain = (() => { try { return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { return false; } })();
if (isMain) {
  const from = arg('--from');
  if (from) {
    const exported = JSON.parse(readFileSync(from, 'utf8'));
    const tabs = linksFromExport(exported);
    if (!tabs.classification || !tabs.relations) throw new Error('This export lacks the Component Classification or Component Robot Relations tab.');
    if (arg('--add-ids')) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) throw new Error('--exported-at <ISO time of the workbook export> is required with --add-ids');
      const ids = arg('--add-ids').split(',').map((x) => x.trim()).filter(Boolean);
      const committed = read(RELATIONS_FILE);
      const fresh = buildLinks({ ...tabs, snapshot: committed.snapshot });
      const published = new Set(committed.relations.map((r) => r.relation_id));
      const added = ids.map((id) => {
        if (published.has(id)) throw new Error(`${id} is already published: --add-ids only adds new relations`);
        const r = fresh.relations.relations.find((x) => x.relation_id === id);
        if (!r) throw new Error(`${id} is not a published relation of this export (missing, unverified or internal)`);
        return r;
      });
      // Every relation already published must read the same in this export: an addition never rewrites one.
      for (const r of committed.relations) if (json(fresh.relations.relations.find((x) => x.relation_id === r.relation_id) ?? null) !== json(r)) throw new Error(`${r.relation_id} differs in this export from the published relation; --add-ids does not rewrite it`);
      const next = { ...committed, relations: [...committed.relations, ...added], additions: [...(committed.additions ?? []), { ids, exported_at: new Date(exportedAt).toISOString() }] };
      const problems = committedProblems(read(CLASSIFICATION_FILE), next);
      if (problems.length) throw new Error(`Component links are invalid:\n- ${problems.join('\n- ')}`);
      writeFileSync(new URL(RELATIONS_FILE, root), json(next));
      console.log(`Component links: added ${ids.join(', ')}; ${next.relations.length} published relations; classification unchanged.`);
    } else if (process.argv.includes('--check')) {
      const committed = existsSync(new URL(CLASSIFICATION_FILE, root)) ? read(CLASSIFICATION_FILE) : null;
      const out = buildLinks({ ...tabs, snapshot: committed?.snapshot ?? null });
      const rel = read(RELATIONS_FILE);
      // Relations added by id keep the original snapshot and carry their own export times.
      if (rel.additions) out.relations.additions = rel.additions;
      const same = committed && json(out.classification) === json(committed) && json(out.relations) === json(rel);
      if (!same) { console.error(`The workbook's component classification or relations differ from ${CLASSIFICATION_FILE} / ${RELATIONS_FILE}: run export-component-links --from with this export.`); process.exit(1); }
      console.log(`Component links are current with this export: ${out.classification.rows.length} classified products, ${out.relations.relations.length} published relations.`);
    } else {
      const out = buildLinks({ ...tabs, snapshot: arg('--exported-at') ?? new Date().toISOString() });
      mkdirSync(new URL('data/components/', root), { recursive: true });
      writeFileSync(new URL(CLASSIFICATION_FILE, root), json(out.classification));
      writeFileSync(new URL(RELATIONS_FILE, root), json(out.relations));
      console.log(`Component links: ${out.classification.rows.length} classified products, ${out.relations.relations.length} published relations (${tabs.relations.length - out.relations.relations.length} kept in the workbook).`);
    }
  } else if (!existsSync(new URL(CLASSIFICATION_FILE, root)) && !existsSync(new URL(RELATIONS_FILE, root))) {
    console.log('Component links are not published yet: nothing to check.');
  } else {
    const problems = committedProblems(read(CLASSIFICATION_FILE), read(RELATIONS_FILE));
    if (problems.length) { console.error(`Component links are invalid:\n- ${problems.join('\n- ')}`); process.exit(1); }
    console.log(`Component links are coherent: ${read(CLASSIFICATION_FILE).rows.length} classified products, ${read(RELATIONS_FILE).relations.length} published relations, every link resolves.`);
  }
}
