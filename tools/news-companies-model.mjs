// Company news histories (Javier, 2 Dec 2026): which published News items are about, involve or use the robot of a
// company in Why Humanoid?, reviewed item by item and kept in an editorial sidecar, editorial/news-companies.json.
// The sidecar never changes an editorial source file or its hashes; it is keyed by the stable News item id and every
// assessment carries the SHA-256 of the item's effective content (its text plus any correction, newsContentSha in
// tools/editorial-model.mjs), so a changed text or a new correction sends the item back to review.
//
// Contract (ops/editorial/README.md, "Company news histories"):
//   { version: 1, note, review, items: { "<item id>": assessment } }
//   assessment = { content_sha256, reviewer, reviewed_on, disposition, relations?, unmatched_names?, note? }
//   disposition: matched (one or more relations), no_catalogue_match (company-specific, but no named company is in the
//     catalogue: unmatched_names lists them), not_company_specific, needs_review (a note says what is open; nothing is
//     shown until it is resolved).
//   relation = { company, company_path, relation, robot?, note? }: company is a company id of the public model
//     (tools/build-pages.mjs publicModel), company_path the canonical page it resolved to when reviewed, relation one
//     of subject, participant or platform_used (third-party work using the company's robot), robot a catalogue robot
//     id, only for an exact model of that company that the item names.
// Names, aliases and web domains only propose candidates; a reviewer decides. GitHub, X, YouTube and other platforms
// never identify a company, and generic names (Figure, Foundation, Apple, Sunday...) need context.
//
// Commands (tools/news-companies.mjs):
//   node tools/news-companies.mjs check                 the release guard: structural errors and missing or stale
//                                                        assessments fail; needs_review and changed mappings are reported
//   node tools/news-companies.mjs candidates [--all] [--out <file>]   candidate report (JSON) for items to review
//   node tools/news-companies.mjs incremental [--out <file>]          what needs a review now: new or changed items,
//                                                        unmatched names that now resolve, changed canonical mappings
//   node tools/news-companies.mjs coverage [--out <file>]             coverage report (Markdown)
//   node tools/news-companies.mjs apply --from <decisions.json> --reviewer <name> [--date YYYY-MM-DD]
//                                                        record reviewed decisions (hash, path and date added here)
import { existsSync, readFileSync } from 'node:fs';
import { isDate, itemCorrection, madridToday, newsContentSha, newsItemText, readyEditions, readyNewsGroups, reviewedHeadline, urlsIn } from './editorial-model.mjs';

export const NEWS_COMPANIES_FILE = 'editorial/news-companies.json';
export const RELATIONS = ['subject', 'participant', 'platform_used'];
export const DISPOSITIONS = ['matched', 'no_catalogue_match', 'not_company_specific', 'needs_review'];
const ENTRY_KEYS = ['content_sha256', 'reviewer', 'reviewed_on', 'disposition', 'relations', 'unmatched_names', 'note'];
const RELATION_KEYS = ['company', 'company_path', 'relation', 'robot', 'note'];
// Hosts that carry anyone's content: a link there never identifies a company.
export const PLATFORM_HOSTS = ['github.com', 'x.com', 'twitter.com', 'youtube.com', 'youtu.be', 'linkedin.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'medium.com', 'substack.com', 'arxiv.org', 'huggingface.co', 'reddit.com', 'bilibili.com', 'weibo.com', 'threads.net', 'vimeo.com', 'google.com', 'wikipedia.org', 'apple.com'];
// Company names that are ordinary words or names of other things: a mention is a candidate only with context.
export const GENERIC_NAMES = ['figure', 'foundation', 'apple', 'sunday', 'mind', 'nomagic', 'atlas', 'apollo', 'digit', 'one', 'x', 'k', 'persona', 'galaxy', 'kind', 'dexterity', 'mentee', 'fourier', 'standard', 'general', 'path', 'origin', 'reflex', 'bot', 'robot', 'robotics', 'humanoid', 'the humanoid', 'humanoid (the humanoid)', 'sanctuary', 'beyond', 'clone', 'kepler', 'agile', 'agility', 'physical intelligence', 'field ai', 'skild', 'weave', 'matic', 'memo', 'prime', 'neo', 'zeus', 'nova', 'vision', 'spirit', 'unity', 'ace', 'astra', 'physical', 'model', 'strategy', 'shift', 'robo', 'meta', 'rainbow', 'pollen', 'fauna', 'horizon', 'extend', 'serve', 'hexagon', 'genesis', 'motion', 'isaac', 'industrial platform', 'argon', 'eno', 'sprout', 'amazon', 'boston', 'tesla', 'optimus', 'spot', 'g1', 'h1', 'h2', 'r1', 'x1', 'x2', 'a2', 'g2'];

export const readNewsCompanies = (root) => {
  const url = new URL(NEWS_COMPANIES_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
};

// Every ready News item (the same readiness as the News pages: reviewed editions and valid roundups, publication date
// reached), newest first, ties in source order, with its effective content and its hash.
export function newsInventory(store, today = madridToday()) {
  const out = [];
  for (const g of readyNewsGroups(store, readyEditions(store), today)) {
    for (const it of g.items) {
      const correction = itemCorrection(store, g, it);
      out.push({
        id: it.id, order: out.length, position: it.position, published_on: g.published_on,
        group: { id: g.id, title: g.title, publication: g.publication ?? null, items: g.items.length },
        item: it, headline: reviewedHeadline(store, g, it), text: newsItemText(it), correction,
        content_sha256: newsContentSha(it, correction),
      });
    }
  }
  return out;
}

// Company ids (a company's own id and its organisation ids) -> canonical company. An id that reaches two pages is
// ambiguous and never resolves.
export function companyResolver(model) {
  const byId = new Map();
  for (const c of model.companies) for (const id of [c.id, ...(c.organization_ids ?? [])]) {
    if (!byId.has(id)) byId.set(id, new Map());
    byId.get(id).set(c.path, c);
  }
  return (id) => {
    const found = byId.get(id);
    if (!found) return { error: 'unknown' };
    if (found.size > 1) return { error: 'ambiguous', paths: [...found.keys()] };
    return { company: [...found.values()][0] };
  };
}

const nonEmpty = (s) => typeof s === 'string' && s.trim().length > 0 && s === s.trim();

// The release guard. errors fail the build; needsReview and mappingChanges are reported.
export function newsCompanyProblems(sidecar, inventory, model, { today = madridToday() } = {}) {
  const errors = [];
  const needsReview = [];
  const mappingChanges = [];
  if (!sidecar || typeof sidecar !== 'object') return { errors: [`${NEWS_COMPANIES_FILE}: missing`], needsReview, mappingChanges };
  const extra = Object.keys(sidecar).filter((k) => !['version', 'note', 'review', 'items'].includes(k));
  if (sidecar.version !== 1 || extra.length || !sidecar.items || typeof sidecar.items !== 'object' || Array.isArray(sidecar.items)) {
    return { errors: [`${NEWS_COMPANIES_FILE}: expected { version: 1, note, review, items }`], needsReview, mappingChanges };
  }
  const resolve = companyResolver(model);
  const robots = new Map(model.robots.map((rb) => [rb.id, rb]));
  const byId = new Map(inventory.map((x) => [x.id, x]));
  for (const id of Object.keys(sidecar.items)) if (!byId.has(id)) errors.push(`${id}: assessment of an unknown or unpublished News item`);
  for (const x of inventory) {
    const a = sidecar.items[x.id];
    const at = x.id;
    if (!a) { errors.push(`${at}: no assessment (review it: node tools/news-companies.mjs incremental)`); continue; }
    if (typeof a !== 'object' || Array.isArray(a)) { errors.push(`${at}: assessment must be an object`); continue; }
    const unknown = Object.keys(a).filter((k) => !ENTRY_KEYS.includes(k));
    if (unknown.length) errors.push(`${at}: unknown fields ${unknown.join(', ')}`);
    if (a.content_sha256 !== x.content_sha256) errors.push(`${at}: stale assessment, the item text or its correction changed since review`);
    if (!nonEmpty(a.reviewer)) errors.push(`${at}: a named reviewer is required`);
    if (!isDate(a.reviewed_on) || a.reviewed_on > today) errors.push(`${at}: reviewed_on must be a real date, not in the future`);
    if (!DISPOSITIONS.includes(a.disposition)) { errors.push(`${at}: disposition must be one of ${DISPOSITIONS.join(', ')}`); continue; }
    if (a.note !== undefined && !nonEmpty(a.note)) errors.push(`${at}: note must be trimmed text`);
    const rels = a.relations ?? [];
    if (!Array.isArray(rels)) { errors.push(`${at}: relations must be a list`); continue; }
    if (a.disposition === 'matched' && !rels.length) errors.push(`${at}: matched needs at least one relation`);
    if (a.disposition !== 'matched' && rels.length) errors.push(`${at}: only a matched item carries relations`);
    if (a.disposition === 'no_catalogue_match' && (!Array.isArray(a.unmatched_names) || !a.unmatched_names.length || a.unmatched_names.some((n) => !nonEmpty(n)))) errors.push(`${at}: no_catalogue_match lists the companies it names (unmatched_names)`);
    if (a.unmatched_names !== undefined && (!Array.isArray(a.unmatched_names) || a.unmatched_names.some((n) => !nonEmpty(n)))) errors.push(`${at}: unmatched_names must be a list of names`);
    if (a.disposition === 'needs_review') {
      if (!nonEmpty(a.note)) errors.push(`${at}: needs_review says in a note what is open`);
      needsReview.push({ id: x.id, note: a.note ?? '' });
    }
    const seenIds = new Set();
    const seenPaths = new Set();
    rels.forEach((r, i) => {
      const w = `${at} relation ${i + 1}`;
      if (!r || typeof r !== 'object' || Array.isArray(r)) { errors.push(`${w}: must be an object`); return; }
      const bad = Object.keys(r).filter((k) => !RELATION_KEYS.includes(k));
      if (bad.length) errors.push(`${w}: unknown fields ${bad.join(', ')}`);
      if (!RELATIONS.includes(r.relation)) errors.push(`${w}: relation must be one of ${RELATIONS.join(', ')}`);
      if (r.note !== undefined && !nonEmpty(r.note)) errors.push(`${w}: note must be trimmed text`);
      if (!nonEmpty(r.company)) { errors.push(`${w}: company id required`); return; }
      if (seenIds.has(r.company)) errors.push(`${w}: duplicate company ${r.company}`);
      seenIds.add(r.company);
      const res = resolve(r.company);
      if (res.error === 'unknown') { errors.push(`${w}: unknown company id ${r.company}`); return; }
      if (res.error === 'ambiguous') { errors.push(`${w}: company id ${r.company} reaches more than one page (${res.paths.join(', ')})`); return; }
      const c = res.company;
      if (seenPaths.has(c.path)) errors.push(`${w}: ${r.company} reaches ${c.path}, already related to this item`);
      seenPaths.add(c.path);
      if (!nonEmpty(r.company_path)) errors.push(`${w}: company_path (the page it resolved to when reviewed) is required`);
      else if (r.company_path !== c.path) {
        // The company id now reaches another page than the one reviewed: the relation is not moved silently. It fails
        // the release and is not shown until a new review records the new page (apply).
        mappingChanges.push({ id: x.id, company: r.company, reviewed: r.company_path, now: c.path });
        errors.push(`${w}: ${r.company} was reviewed for ${r.company_path} but now reaches ${c.path}; review it again (node tools/news-companies.mjs incremental)`);
      }
      if (r.robot !== undefined) {
        const rb = robots.get(r.robot);
        if (!Number.isInteger(r.robot) || !rb) errors.push(`${w}: robot ${r.robot} is not a catalogue robot`);
        else if (rb.maker?.path !== c.path) errors.push(`${w}: robot ${r.robot} (${rb.name}) is not a robot of ${c.name}`);
      }
    });
  }
  return { errors, needsReview, mappingChanges };
}

export const RELATION_LABEL = {
  subject: () => 'About this company',
  participant: () => 'This company takes part',
  platform_used: (c, rb) => `Third-party work using ${rb ? `the ${c.name} ${rb.name}` : `a ${c.name} robot`}`,
};
const RANK = { subject: 0, participant: 1, platform_used: 2 };

// The reviewed relations, ready to render: per canonical company page (distinct items, newest first, ties in source
// order) and per item (companies by relation, then name). Only current matched assessments count; while the News
// section is not live (switch off or embargo), nothing is shown.
export function companyNews(sidecar, inventory, model, { live = true } = {}) {
  const byCompany = new Map();
  const byItem = new Map();
  if (!live || !sidecar?.items) return { byCompany, byItem };
  const resolve = companyResolver(model);
  const robots = new Map(model.robots.map((rb) => [rb.id, rb]));
  for (const x of inventory) {
    const a = sidecar.items[x.id];
    if (!a || a.disposition !== 'matched' || a.content_sha256 !== x.content_sha256) continue;
    const seen = new Set();
    for (const r of a.relations ?? []) {
      const { company } = resolve(r.company);
      if (!company || company.path !== r.company_path || seen.has(company.path)) continue;
      seen.add(company.path);
      const rb = r.robot !== undefined ? robots.get(r.robot) ?? null : null;
      const link = { news: x, company, relation: r.relation, robot: rb, label: RELATION_LABEL[r.relation](company, rb) };
      if (!byCompany.has(company.path)) byCompany.set(company.path, []);
      byCompany.get(company.path).push(link);
      if (!byItem.has(x.id)) byItem.set(x.id, []);
      byItem.get(x.id).push(link);
    }
  }
  for (const list of byCompany.values()) list.sort((p, q) => q.news.published_on.localeCompare(p.news.published_on) || p.news.order - q.news.order);
  for (const list of byItem.values()) list.sort((p, q) => RANK[p.relation] - RANK[q.relation] || p.company.name.localeCompare(q.company.name));
  return { byCompany, byItem };
}

// ---------- candidates ----------
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; } };
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plain = (md) => String(md ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, ' ').replace(/[*_`>#]/g, '');

// Candidate companies of one item: names and reviewed aliases in the text, catalogue robot names, and the web domains
// of its links (never a platform host). A candidate is only a proposal for the reviewer.
export function candidateIndex(model, aliases = {}) {
  const terms = [];
  const addTerm = (c, term, via, robot = null) => {
    const t = String(term ?? '').trim();
    if (t.length < 2) return;
    const generic = GENERIC_NAMES.includes(t.toLowerCase());
    // Short or generic names match case-sensitively; longer names case-insensitively.
    const flags = t.length <= 4 || generic ? 'u' : 'iu';
    terms.push({ company: c, term: t, via, robot, generic, re: new RegExp(`(?<![\\p{L}\\p{N}])${escRe(t)}(?![\\p{L}\\p{N}])`, flags) });
  };
  const aliasNames = new Map();
  for (const [key, v] of Object.entries(aliases.makers ?? {})) aliasNames.set(v.id ?? null, [key, v.name, ...(v.names ?? [])]);
  for (const c of model.companies) {
    const names = new Set([c.name, ...(c.names ?? []), ...(aliasNames.get(c.id) ?? [])]);
    // A name without its legal form or a trailing "Robotics" is also proposed ("Unitree Robotics" -> "Unitree").
    for (const n of [...names]) {
      const short = String(n).replace(/\s*\((?:[^)]*)\)\s*$/, '').replace(/[,.]?\s+(?:Inc|Ltd|LLC|GmbH|AG|SA|S\.A\.|Co|Corp|Corporation|Limited|Holdings|Group|plc|Robotics|Robot|Technology|Technologies|AI)\.?$/i, '').trim();
      if (short && short !== n && short.length >= 3) names.add(short);
    }
    for (const n of names) addTerm(c, n, 'name');
    for (const rb of c.robotList ?? []) {
      const base = rb.name.replace(/\s*\(.*\)\s*$/, '');
      if (base.length >= 3) addTerm(c, base, 'robot', rb);
    }
  }
  const hosts = new Map();
  // A host proposes a company only from its own web addresses (robot record, listing, integrator, product maker), never
  // from the reference link of its identity record, which may point to someone else's page.
  for (const c of model.companies) {
    const ref = hostOf(c.entity?.reference_url ?? '');
    const own = new Set((c.robotList ?? []).map((rb) => hostOf(rb.record?.Web ?? '')));
    for (const h of c.hosts ?? []) if (h && (h !== ref || own.has(h)) && !PLATFORM_HOSTS.some((p) => h === p || h.endsWith(`.${p}`))) hosts.set(h, c);
  }
  return { terms, hosts };
}

export function itemCandidates(x, index) {
  const text = `${x.headline ?? ''}\n${plain(x.text)}\n${x.correction?.text ?? ''}`;
  const found = new Map();
  const add = (c, via, term, robot, generic) => {
    if (!found.has(c.path)) found.set(c.path, { company: c.id, name: c.name, path: c.path, via: [], robots: [], generic: true });
    const f = found.get(c.path);
    if (!f.via.includes(`${via}:${term}`)) f.via.push(`${via}:${term}`);
    if (robot && !f.robots.some((r) => r.id === robot.id)) f.robots.push({ id: robot.id, name: robot.name });
    if (!generic) f.generic = false;
  };
  for (const t of index.terms) if (t.re.test(text)) add(t.company, t.via, t.term, t.robot, t.generic || t.via === 'robot');
  for (const u of urlsIn(`${x.text}\n${(x.correction?.sources ?? []).join('\n')}`)) {
    const h = hostOf(u);
    if (!h || PLATFORM_HOSTS.some((p) => h === p || h.endsWith(`.${p}`))) continue;
    for (const [host, c] of index.hosts) if (h === host || h.endsWith(`.${host}`)) add(c, 'domain', host, null, false);
  }
  return [...found.values()].sort((a, b) => Number(a.generic) - Number(b.generic) || a.name.localeCompare(b.name));
}

// Items to review now: no assessment, stale hash, unmatched names that now resolve to a company, or a changed mapping.
export function incremental(sidecar, inventory, model, problems) {
  const items = sidecar?.items ?? {};
  const out = { new: [], changed: [], newly_resolvable: [], mapping_changed: problems.mappingChanges, needs_review: problems.needsReview };
  const byName = (n) => model.companyByName?.(n) ?? null;
  for (const x of inventory) {
    const a = items[x.id];
    if (!a) out.new.push(x.id);
    else if (a.content_sha256 !== x.content_sha256) out.changed.push(x.id);
    else if (a.disposition === 'no_catalogue_match' || a.unmatched_names?.length) {
      const now = (a.unmatched_names ?? []).map((n) => [n, byName(n)]).filter(([, c]) => c);
      if (now.length) out.newly_resolvable.push({ id: x.id, names: now.map(([n, c]) => ({ name: n, company: c.id, path: c.path })) });
    }
  }
  return out;
}

export function coverageReport(sidecar, inventory, model, problems, news) {
  const items = sidecar?.items ?? {};
  const count = (d) => inventory.filter((x) => items[x.id]?.disposition === d).length;
  const rel = { subject: 0, participant: 0, platform_used: 0 };
  let withRobot = 0;
  for (const x of inventory) for (const r of items[x.id]?.relations ?? []) { rel[r.relation] += 1; if (r.robot !== undefined) withRobot += 1; }
  const groups = new Set(inventory.map((x) => x.group.id));
  const top = [...news.byCompany].map(([path, list]) => ({ path, name: list[0].company.name, n: list.length, latest: list[0].news.published_on })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const lines = [
    '# Company news histories: coverage',
    '',
    `Ready News items: ${inventory.length}, from ${groups.size} groups (${inventory.filter((x) => !x.group.publication).length} newsletter items, ${inventory.filter((x) => x.group.publication).length} standalone roundup items).`,
    `Assessed and current: ${inventory.filter((x) => items[x.id]?.content_sha256 === x.content_sha256).length}. Missing: ${inventory.filter((x) => !items[x.id]).length}. Stale: ${inventory.filter((x) => items[x.id] && items[x.id].content_sha256 !== x.content_sha256).length}.`,
    '',
    '| Disposition | Items |', '|---|---|',
    ...DISPOSITIONS.map((d) => `| ${d} | ${count(d)} |`),
    '',
    `Relations: ${rel.subject} subject, ${rel.participant} participant, ${rel.platform_used} platform_used; ${withRobot} name an exact catalogue robot.`,
    `Companies with linked news: ${news.byCompany.size} of ${model.companies.length}.`,
    `Structural errors: ${problems.errors.length}. Needs review: ${problems.needsReview.length}. Changed canonical mappings: ${problems.mappingChanges.length}.`,
    '',
    '## Companies with the most linked items',
    '',
    '| Company | Items | Latest publication |', '|---|---|---|',
    ...top.slice(0, 25).map((t) => `| [${t.name}](${t.path}) | ${t.n} | ${t.latest} |`),
    '',
    '## Needs review',
    '',
    ...(problems.needsReview.length ? problems.needsReview.map((r) => `- ${r.id}: ${r.note}`) : ['None.']),
    '',
    '## Names without a catalogue company (no_catalogue_match and partial matches)',
    '',
  ];
  const names = new Map();
  for (const x of inventory) for (const n of items[x.id]?.unmatched_names ?? []) names.set(n, (names.get(n) ?? 0) + 1);
  lines.push(...([...names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n, k]) => `- ${n} (${k})`)));
  return `${lines.join('\n')}\n`;
}

// Applies reviewed decisions: [{ id, disposition, relations: [{ company, relation, robot? }], unmatched_names?, note? }].
// The hash, the resolved page and the review fields are added here, from the current inventory and model.
// Checks proposed decisions before anything is written: their shape, ids, reviewer and date, and every problem the
// guard finds in the items they touch. Items not in the decisions keep their current state, so a partial review can
// be staged; a malformed decision is never recorded. unchanged: the result is byte for byte the current sidecar.
const DECISION_KEYS = ['id', 'disposition', 'relations', 'unmatched_names', 'note'];
const DECISION_RELATION_KEYS = ['company', 'relation', 'robot', 'note'];
export function planApply(sidecar, decisions, inventory, model, { reviewer, date, today = madridToday() }) {
  const problems = [];
  if (!nonEmpty(reviewer)) problems.push('a named reviewer is required (--reviewer)');
  if (!isDate(date) || date > today) problems.push(`review date ${date} must be a real date, not in the future`);
  if (!Array.isArray(decisions) || !decisions.length) problems.push('decisions must be a non-empty list');
  const ready = new Set(inventory.map((x) => x.id));
  const seen = new Set();
  for (const [i, d] of (Array.isArray(decisions) ? decisions : []).entries()) {
    const at = `decision ${i + 1}${d?.id ? ` (${d.id})` : ''}`;
    if (!d || typeof d !== 'object' || Array.isArray(d)) { problems.push(`${at}: must be an object`); continue; }
    const extra = Object.keys(d).filter((k) => !DECISION_KEYS.includes(k));
    if (extra.length) problems.push(`${at}: unknown fields ${extra.join(', ')}`);
    if (!ready.has(d.id)) problems.push(`${at}: not a ready News item`);
    if (seen.has(d.id)) problems.push(`${at}: decided twice`);
    seen.add(d.id);
    if (!DISPOSITIONS.includes(d.disposition)) problems.push(`${at}: disposition must be one of ${DISPOSITIONS.join(', ')}`);
    if (d.relations !== undefined && !Array.isArray(d.relations)) problems.push(`${at}: relations must be a list`);
    for (const r of Array.isArray(d.relations) ? d.relations : []) {
      const bad = Object.keys(r ?? {}).filter((k) => !DECISION_RELATION_KEYS.includes(k));
      if (bad.length) problems.push(`${at}: unknown relation fields ${bad.join(', ')}`);
      if (!RELATIONS.includes(r?.relation)) problems.push(`${at}: relation must be one of ${RELATIONS.join(', ')}`);
      const res = companyResolver(model)(r?.company);
      if (!res.company) problems.push(`${at}: company ${r?.company} is ${res.error}`);
    }
  }
  if (problems.length) return { problems, next: null, unchanged: false };
  const next = applyDecisions(sidecar, decisions, inventory, model, { reviewer, date });
  const touched = new Set(decisions.map((d) => d.id));
  problems.push(...newsCompanyProblems(next, inventory, model, { today }).errors.filter((e) => touched.has(e.split(/[: ]/)[0])));
  const unchanged = JSON.stringify(next) === JSON.stringify(sidecar);
  return { problems, next: problems.length ? null : next, unchanged };
}

export function applyDecisions(sidecar, decisions, inventory, model, { reviewer, date }) {
  const resolve = companyResolver(model);
  const byId = new Map(inventory.map((x) => [x.id, x]));
  const items = { ...(sidecar?.items ?? {}) };
  for (const d of decisions) {
    const x = byId.get(d.id);
    if (!x) throw new Error(`${d.id}: not a ready News item`);
    const relations = (d.relations ?? []).map((r) => {
      const res = resolve(r.company);
      if (!res.company) throw new Error(`${d.id}: company ${r.company} ${res.error}`);
      return { company: r.company, company_path: res.company.path, relation: r.relation, ...(r.robot !== undefined && r.robot !== null ? { robot: r.robot } : {}), ...(r.note ? { note: r.note } : {}) };
    });
    items[d.id] = {
      content_sha256: x.content_sha256, reviewer, reviewed_on: date, disposition: d.disposition,
      ...(relations.length ? { relations } : {}),
      ...(d.unmatched_names?.length ? { unmatched_names: d.unmatched_names } : {}),
      ...(d.note ? { note: d.note } : {}),
    };
  }
  const order = inventory.map((x) => x.id);
  const sorted = Object.fromEntries(Object.keys(items).sort((a, b) => order.indexOf(a) - order.indexOf(b) || a.localeCompare(b)).map((k) => [k, items[k]]));
  return { version: 1, note: SIDECAR_NOTE, review: SIDECAR_REVIEW, ...sidecar, items: sorted };
}
const SIDECAR_NOTE = 'Reviewed company relations of every published News item (/news/<id>/), shown on company pages (#news), in the Companies directory and as Related companies on the item page (Javier, 2 Dec 2026). Keyed by the stable item id. content_sha256 is the SHA-256 of the item content the review read (its text plus any correction): a changed text or correction needs a new review. Names, aliases and domains only propose candidates. Contract: ops/editorial/README.md, "Company news histories".';
const SIDECAR_REVIEW = { relations: 'subject: the item is about the company; participant: the company takes a named part; platform_used: third-party work using the company\'s robot', robot: 'catalogue robot id, only for an exact model of that company that the item names' };

