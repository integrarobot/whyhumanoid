// Why Humanoid? Wiki (Javier, 30 Nov 2026): a public encyclopedia of robotics concepts with Wikipedia's article
// structure (lead, contents, infobox, sections, numbered references, see also, categories) inside the existing site
// and its native black design. Free to read, without an account or JavaScript.
//
// Source: knowledge/wiki/articles.json, outside the published site (_config.yml), byte-identical to the packet
// ops/wiki/2026-12-18-concepts/articles.en.json (robotics concepts glossary: 29 articles appended to the 33 reviewed in
// ops/wiki/2026-12-14-simulation-evaluation/, which stay unchanged; 62 articles). The first collection's packet,
// ops/wiki/2026-11-30/articles.en.json (10 actuation articles), stays as history; its articles and sources are unchanged
// in the combined corpus. This module loads and validates it; tools/wiki-view.mjs renders it.
// Validation is separate from rendering and fails on anything a reader could not follow: invalid or duplicate slugs and
// section ids, unknown or empty citations, unsafe source URLs, unknown concept links, related articles or categories.
// The wiki is general technical explanation with its own sources; it never carries catalogue data.

import { readFileSync } from 'node:fs';

export const WIKI_SOURCE = 'knowledge/wiki/articles.json';
export const WIKI_PACKET = 'ops/wiki/2026-12-18-concepts/articles.en.json';
// The first reviewed collection (10 actuation articles, 17 sources), kept as history.
export const WIKI_FIRST_PACKET = 'ops/wiki/2026-11-30/articles.en.json';
// The ten articles of the first collection, whose topics follow the editorial seed (the main page says so).
export const WIKI_FIRST_SLUGS = Object.freeze(['actuator', 'rotary-actuator', 'linear-actuator', 'mechanical-transmission', 'gear-ratio', 'strain-wave-gearing', 'planetary-gearbox', 'planetary-roller-screw', 'cycloidal-drive', 'backdrivability']);
export const WIKI_CATEGORIES_PACKET = 'ops/wiki/2026-12-18-concepts/categories.en.json';
// The six categories reviewed with the course expansion, kept as history; the concepts glossary appends a seventh.
export const WIKI_COURSE_CATEGORIES_PACKET = 'ops/wiki/2026-11-30-course/categories.en.json';
export const WIKI_BASE = '/wiki/';

// Category identities: the name the articles use, its permanent slug and a one-line description for its page. The first
// two identities are stable since the first collection; the course expansion adds four (ops/wiki/2026-11-30-course/
// categories.en.json) and the concepts glossary of 18 Dec 2026 appends Deployment and operations
// (ops/wiki/2026-12-18-concepts/categories.en.json, which tools/test-wiki.mjs checks this list against).
export const WIKI_CATEGORIES = Object.freeze([
  { name: 'Actuation', slug: 'actuation', description: 'How robots produce force and motion: actuators and the mechanical transmissions that adapt torque, speed and force to a joint.' },
  { name: 'Humanoid robotics', slug: 'humanoid-robotics', description: 'Foundations of humanoid robot bodies, perception, movement, control and learning.' },
  { name: 'Robot mechanics', slug: 'robot-mechanics', description: 'Robot configurations, mechanical freedoms and the tools that interact with objects.' },
  { name: 'Perception and sensing', slug: 'perception-and-sensing', description: 'How robots measure their own motion and estimate properties of their surroundings.' },
  { name: 'Locomotion and control', slug: 'locomotion-and-control', description: 'How legged robots coordinate contact, body motion and balance.' },
  { name: 'Robot learning', slug: 'robot-learning', description: 'How robot policies and predictive models are trained, demonstrated and transferred to physical systems.' },
  { name: 'Deployment and operations', slug: 'deployment-and-operations', description: 'How robots are specified, supervised, bought and measured in real operations: ratings, reliability, utilization, service contracts and human involvement.' },
]);

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LINK = /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;
// Ids the renderer and the shared page shell own on an article page; a section may not take one of them, nor any id with
// a renderer prefix (cite-N-M, ref-N, wiki-…, wh-…). tools/test-wiki.mjs checks every generated fixed id is covered.
export const RESERVED_IDS = new Set(['top', 'contents', 'see-also', 'references', 'categories', 'content', 'infobox-title', 'cat-toggle', 'cat-menu']);
export const RESERVED_PREFIX = /^(cite|ref|wiki|wh)-/;
const BLOCK_TYPES = new Set(['paragraph']);

const root = new URL('../', import.meta.url);
export const readWikiModel = (path = WIKI_SOURCE) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

// A source URL a reader can follow safely: https only, no embedded credentials.
export function safeUrl(value) {
  let u;
  try { u = new URL(value); } catch { return null; }
  return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
}

// Plain text of a string with concept links: the label, or the linked article's title.
export const plainText = (text, titles) => String(text).replace(LINK, (_, slug, label) => label || titles.get(slug) || slug);

export function validateWiki(model) {
  const problems = [];
  const p = (m) => problems.push(m);
  if (model?.schemaVersion !== 1) p('schemaVersion must be 1');
  if (model?.language !== 'en') p('language must be en');
  if (model?.basePath !== WIKI_BASE) p(`basePath must be ${WIKI_BASE}`);
  const sources = Array.isArray(model?.sources) ? model.sources : [];
  const articles = Array.isArray(model?.articles) ? model.articles : [];
  if (!sources.length) p('no sources');
  if (!articles.length) p('no articles');

  const sourceIds = new Set();
  const sourceUrls = new Map();
  for (const s of sources) {
    const at = `source ${s?.id ?? '?'}`;
    if (!s || typeof s.id !== 'string' || !SLUG.test(s.id)) { p(`${at}: invalid id`); continue; }
    if (sourceIds.has(s.id)) p(`${at}: duplicate id`);
    sourceIds.add(s.id);
    sourceUrls.set(s.id, safeUrl(s.url));
    for (const f of ['title', 'author', 'kind']) if (typeof s[f] !== 'string' || !s[f].trim()) p(`${at}: missing ${f}`);
    if (!safeUrl(s.url)) p(`${at}: unsafe or invalid URL`);
    if (!DATE.test(s.accessed ?? '')) p(`${at}: accessed must be YYYY-MM-DD`);
    if (s.published !== undefined && !DATE.test(s.published)) p(`${at}: published must be YYYY-MM-DD`);
    for (const f of ['locator', 'accessNote']) if (s[f] !== undefined && (typeof s[f] !== 'string' || !s[f].trim())) p(`${at}: empty ${f}`);
  }
  if (!sourceIds.has(model?.seedSourceId)) p('seedSourceId is not a source');

  const slugs = new Set();
  for (const a of articles) {
    if (!a || typeof a.slug !== 'string' || !SLUG.test(a.slug)) { p(`article ${a?.slug ?? '?'}: invalid slug`); continue; }
    if (slugs.has(a.slug)) p(`article ${a.slug}: duplicate slug`);
    slugs.add(a.slug);
  }
  const categoryNames = new Set(WIKI_CATEGORIES.map((c) => c.name));
  const used = new Set([model?.seedSourceId]);
  const cites = (at, ids) => {
    if (!Array.isArray(ids) || !ids.length) { p(`${at}: no citation`); return; }
    if (new Set(ids).size !== ids.length) p(`${at}: repeated citation`);
    for (const id of ids) { if (!sourceIds.has(id)) p(`${at}: unknown source ${id}`); used.add(id); }
  };
  const links = (at, text, self) => {
    if (typeof text !== 'string' || !text.trim()) { p(`${at}: empty text`); return; }
    if (/[<>]/.test(text)) p(`${at}: markup is not accepted`);
    for (const [, slug, label] of text.matchAll(LINK)) {
      if (!slugs.has(slug)) p(`${at}: concept link to unknown article "${slug}"`);
      if (slug === self) p(`${at}: an article links to itself`);
      if (label !== undefined && !label.trim()) p(`${at}: empty link label`);
    }
    if (/\[\[|\]\]/.test(text.replace(LINK, ''))) p(`${at}: malformed concept link`);
  };
  for (const a of articles) {
    if (!a || !SLUG.test(a.slug ?? '')) continue;
    const at = `article ${a.slug}`;
    if (a.id !== a.slug) p(`${at}: id must equal the slug`);
    if (typeof a.title !== 'string' || a.title.trim().length < 2) p(`${at}: missing title`);
    if (!DATE.test(a.reviewedOn ?? '')) p(`${at}: reviewedOn must be YYYY-MM-DD`);
    if (!Array.isArray(a.aliases) || a.aliases.some((x) => typeof x !== 'string' || !x.trim())) p(`${at}: aliases must be non-empty strings`);
    if (!Array.isArray(a.categories) || !a.categories.length) p(`${at}: no category`);
    else for (const c of a.categories) if (!categoryNames.has(c)) p(`${at}: unknown category "${c}"`);
    links(`${at} summary`, a.summary, a.slug);
    cites(`${at} summary`, a.summarySourceIds);
    if (!Array.isArray(a.infobox) || !a.infobox.length) p(`${at}: no infobox`);
    for (const [i, row] of (a.infobox ?? []).entries()) {
      if (typeof row?.label !== 'string' || !row.label.trim() || typeof row?.value !== 'string' || !row.value.trim()) p(`${at} infobox ${i + 1}: label and value required`);
      if (/\[\[|[<>]/.test(`${row?.label}${row?.value}`)) p(`${at} infobox ${i + 1}: plain text only`);
      cites(`${at} infobox ${i + 1}`, row?.sourceIds);
    }
    if (!Array.isArray(a.sections) || !a.sections.length) p(`${at}: no sections`);
    const sectionIds = new Set();
    for (const s of a.sections ?? []) {
      const sat = `${at}#${s?.id ?? '?'}`;
      if (typeof s?.id !== 'string' || !SLUG.test(s.id) || RESERVED_IDS.has(s.id) || RESERVED_PREFIX.test(s.id)) p(`${sat}: invalid or reserved section id`);
      if (sectionIds.has(s?.id)) p(`${sat}: duplicate section id`);
      sectionIds.add(s?.id);
      if (typeof s?.title !== 'string' || !s.title.trim()) p(`${sat}: missing title`);
      if (s?.level !== undefined && s.level !== 2 && s.level !== 3) p(`${sat}: level must be 2 or 3`);
      for (const k of ['paragraphs', 'sourceIds']) if (k in (s ?? {})) p(`${sat}: legacy field ${k} is not accepted`);
      if (!Array.isArray(s?.blocks) || !s.blocks.length) { p(`${sat}: no blocks`); continue; }
      for (const [i, b] of s.blocks.entries()) {
        if (!BLOCK_TYPES.has(b?.type)) { p(`${sat} block ${i + 1}: unsupported type ${b?.type}`); continue; }
        links(`${sat} block ${i + 1}`, b.text, a.slug);
        cites(`${sat} block ${i + 1}`, b.citations);
      }
      if (s.resourceLink !== undefined) {
        const { sourceId, text } = s.resourceLink ?? {};
        const url = sourceUrls.get(sourceId);
        if (!url || !url.startsWith('https://whyhumanoid.com/simulators/') || !s.blocks.some((b) => b.citations?.includes(sourceId))) p(`${sat}: resource link must cite a simulator source from this section`);
        if (typeof text !== 'string' || !text.trim() || /[<>]/.test(text)) p(`${sat}: resource link label must be plain text`);
      }
    }
    if (!Array.isArray(a.relatedSlugs) || !a.relatedSlugs.length) p(`${at}: no related articles`);
    else {
      if (new Set(a.relatedSlugs).size !== a.relatedSlugs.length) p(`${at}: repeated related article`);
      for (const r of a.relatedSlugs) { if (!slugs.has(r)) p(`${at}: related article "${r}" does not exist`); if (r === a.slug) p(`${at}: related to itself`); }
    }
  }
  for (const id of sourceIds) if (!used.has(id)) p(`source ${id}: never cited`);
  for (const c of WIKI_CATEGORIES) if (!SLUG.test(c.slug) || !articles.some((a) => a.categories?.includes(c.name))) p(`category ${c.name}: invalid slug or no article`);
  return problems;
}

// The validated model, or an error naming every problem.
export function loadWiki(path = WIKI_SOURCE) {
  const model = readWikiModel(path);
  const problems = validateWiki(model);
  if (problems.length) throw new Error(`Wiki: ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n- ${problems.join('\n- ')}`);
  return model;
}

export const articlePath = (slug) => `${WIKI_BASE}${slug}/`;
export const categoryPath = (slug) => `${WIKI_BASE}category/${slug}/`;
export const categoriesOf = (model) => WIKI_CATEGORIES.filter((c) => model.articles.some((a) => a.categories.includes(c.name)));
// Every public wiki address: the main page, each article and each category.
export const wikiUrls = (model) => [WIKI_BASE, ...model.articles.map((a) => articlePath(a.slug)), ...categoriesOf(model).map((c) => categoryPath(c.slug))];
