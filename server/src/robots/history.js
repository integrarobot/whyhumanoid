// Robot History (Javier, 7 Dec 2026): reader and validator of the optional master tab "Robot History", one dated
// development milestone per row for one catalogue robot page, with the sources that support it on the same row. Shared
// by the static exporter (tools/export-robot-history.mjs), the page renderer (tools/robot-history-view.mjs) and the
// tests; the Worker import does not read this tab, and a workbook without it stays valid everywhere else.
//
// A history may span a programme (Tesla Bot / Optimus) while the page keeps the identity of one model (Optimus Gen 2):
// HISTORY_SCOPE says so on every row, and GENERATION names what each milestone is about, so a later prototype feature is
// never read as a property of the page's model.
//
// Rules, enforced here rather than read from prose:
// - Exact headers; event ids unique; closed vocabularies; https sources without credentials; checked date.
// - Three dates kept apart: EVENT_DATE (when it happened, at the precision a source establishes), each source's own
//   publication date, and ARTICLE_UPDATE_DATE (when an editorial dossier recorded it). An editorial date never stands
//   in for an event date, and no date is later than CHECKED_AT.
// - Every id in SOURCE_IDS_JSON resolves to a source on the same row, and every source on the row is cited.
// - SOURCE_STATUS says how far the event was checked: "primary-source-linked" needs a cited primary source;
//   the editorial and pending statuses need the editorial source and are shown as such.
// - Plans, targets and projections (kinds in PLAN_KINDS) are never shown as demonstrated progress.
// - A milestone that names a generation introduced by a "Generation" row of the same history cannot predate it.
// - One robot id has one page path and one scope; only STATUS "published" reaches a reader.

export const TAB = 'Robot History';
export const HEADERS = Object.freeze([
  'EVENT_ID', 'ROBOT_ID', 'ROBOT_PATH', 'EVENT_DATE', 'DATE_PRECISION', 'TITLE', 'KIND', 'GENERATION', 'SUMMARY',
  'LIMITATIONS', 'SOURCE_IDS_JSON', 'SOURCES_JSON', 'SOURCE_STATUS', 'ARTICLE_UPDATE_DATE', 'CHECKED_AT',
  'HISTORY_SCOPE', 'STATUS',
]);

// What a milestone is. The evidence class decides how the page presents it: shown work, statements, or plans.
export const KINDS = Object.freeze({
  concept: { label: 'Concept', evidence: 'statement' },
  prototype: { label: 'Prototype', evidence: 'shown' },
  generation: { label: 'New generation', evidence: 'shown' },
  demonstration: { label: 'Demonstration', evidence: 'shown' },
  component_demonstration: { label: 'Component demonstration', evidence: 'shown' },
  locomotion_demonstration: { label: 'Locomotion demonstration', evidence: 'shown' },
  public_demonstration: { label: 'Public appearance', evidence: 'shown' },
  engineering: { label: 'Engineering team', evidence: 'statement' },
  recruitment: { label: 'Recruitment', evidence: 'statement' },
  strategy: { label: 'Strategy', evidence: 'statement' },
  patent_application: { label: 'Patent application', evidence: 'statement' },
  manufacturing_statement: { label: 'Manufacturing statement', evidence: 'statement' },
  official_event: { label: 'Official event', evidence: 'statement' },
  official_plan: { label: 'Official plan', evidence: 'plan' },
  historical_target: { label: 'Target or projection', evidence: 'plan' },
});
export const EVIDENCE_CLASSES = Object.freeze({
  shown: 'Shown by the source (selected footage, not a measured result)',
  statement: 'Statement or disclosure',
  plan: 'Plan, target or projection (not an achieved result)',
});
export const PLAN_KINDS = Object.freeze(Object.keys(KINDS).filter((k) => KINDS[k].evidence === 'plan'));

export const PRECISIONS = Object.freeze({ day: /^\d{4}-\d{2}-\d{2}$/, month: /^\d{4}-\d{2}$/, quarter: /^\d{4}-Q[1-4]$/, year: /^\d{4}$/ });

// Source kinds: primary (the maker, its executives, its filings), editorial (the dossier that recorded the event) and
// secondary (third-party coverage). A primary source is still the maker's own statement, not an independent test.
export const SOURCE_KINDS = Object.freeze({
  'official-video': { label: 'Official video', tier: 'primary' },
  'official-post': { label: 'Official post', tier: 'primary' },
  'official-investor-update': { label: 'Official investor update', tier: 'primary' },
  'official-strategy': { label: 'Official strategy document', tier: 'primary' },
  'official-event': { label: 'Official event or call', tier: 'primary' },
  'executive-statement': { label: 'Executive statement', tier: 'primary' },
  'patent-application': { label: 'Published patent application', tier: 'primary' },
  'editorial-dossier': { label: 'Editorial dossier', tier: 'editorial' },
  'secondary-video': { label: 'Third-party video', tier: 'secondary' },
  'secondary-report': { label: 'Third-party report', tier: 'secondary' },
});
export const SOURCE_STATUSES = Object.freeze({
  'primary-source-linked': 'Original source linked',
  'event-metadata-verified-content-pending': 'Official event confirmed; content not yet reviewed',
  'editorial-transcription-primary-replay-pending': 'Recorded by the editorial dossier; original not yet replayed',
  'editorial-only-primary-pending': 'Editorial source only; original not yet found',
});
export const STATUSES = Object.freeze({ published: 'Published', draft: 'Draft' });

const EVENT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Catalogue ids are newId("hum"): 12 random bytes in base64url, so 16 characters of letters, digits, "-" and "_".
const ROBOT_ID = /^hum_[A-Za-z0-9_-]{16}$/;
const ROBOT_PATH = /^\/humanoids\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;
const SOURCE_ID = /^[A-Za-z0-9_-]{2,40}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MARKUP = /<[a-z!/]|\]\(|&[a-z]+;/i;
const PRIVATE = /docs\.google\.com|drive\.google\.com|\/spreadsheets\/d\/|mailto:|@[a-z0-9-]+\.[a-z]{2,}/i;
const SOURCE_FIELDS = ['id', 'title', 'url', 'kind', 'publisher', 'published_at', 'locator', 'checked_at'];
const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const own = (vocab, key) => typeof key === 'string' && Object.hasOwn(vocab, key);
const realDay = (s) => ISO_DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

// The first and last calendar day an event date at its precision can mean (for ordering and the checked-date bound).
export function dateRange(date, precision) {
  if (precision === 'day') return [date, date];
  if (precision === 'month') {
    const [y, m] = date.split('-').map(Number);
    return [`${date}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
  }
  if (precision === 'quarter') {
    const y = Number(date.slice(0, 4)), q = Number(date.slice(6));
    return [`${y}-${String(q * 3 - 2).padStart(2, '0')}-01`, new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10)];
  }
  return [`${date}-01-01`, `${date}-12-31`];
}
const validDate = (date, precision) => {
  if (!own(PRECISIONS, precision) || !PRECISIONS[precision].test(date)) return false;
  if (precision === 'day') return realDay(date);
  if (precision === 'month') return Number(date.slice(5)) >= 1 && Number(date.slice(5)) <= 12;
  return true;
};
const httpsUrl = (u) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && !url.username && !url.password && !PRIVATE.test(u);
  } catch { return false; }
};
const parseJson = (cell) => { try { return { ok: true, value: JSON.parse(cell) }; } catch { return { ok: false }; } };

// Rows of the tab as objects keyed by header, with their sheet row. null when the tab is absent (valid).
export function readRobotHistory(values) {
  const tab = values?.[TAB];
  if (!tab) return { rows: null, problems: [] };
  const [head = [], ...body] = tab;
  const headers = head.map(text);
  if (JSON.stringify(headers.slice(0, HEADERS.length)) !== JSON.stringify(HEADERS) || headers.slice(HEADERS.length).some(Boolean)) {
    return { rows: null, problems: [`${TAB}: headers must be exactly ${HEADERS.join(', ')}`] };
  }
  const rows = [];
  body.forEach((cells, i) => {
    if (!cells.some((c) => text(c))) return;
    rows.push({ sheet_row: i + 2, ...Object.fromEntries(HEADERS.map((h, j) => [h, text(cells[j])])) });
  });
  return { rows, problems: [] };
}

// All problems of the rows, each naming its sheet row and field. refs.robotPaths: the published humanoid page paths;
// refs.robotIdentities: the reviewed catalogue id of each page path (Map).
export function robotHistoryProblems(rows, refs = {}) {
  const problems = [];
  const seen = new Set();
  const robotPath = new Map(), robotScope = new Map();
  const sourcesById = new Map();
  const introduced = new Map(); // `${robot}|${generation}` -> first day of its Generation row
  for (const r of rows) {
    const at = `${TAB} row ${r.sheet_row}`;
    const p = (msg) => problems.push(`${at}: ${msg}`);
    if (!own(STATUSES, r.STATUS)) p(`STATUS must be one of ${Object.keys(STATUSES).join(', ')}`);
    if (!EVENT_ID.test(r.EVENT_ID) || r.EVENT_ID.length > 80) p('EVENT_ID must be lowercase letters, digits and hyphens');
    else if (seen.has(r.EVENT_ID)) p(`duplicate EVENT_ID ${r.EVENT_ID}`);
    seen.add(r.EVENT_ID);
    if (!ROBOT_ID.test(r.ROBOT_ID)) p('ROBOT_ID must be a catalogue id hum_ followed by 16 letters or digits');
    if (!ROBOT_PATH.test(r.ROBOT_PATH)) p('ROBOT_PATH must be a /humanoids/<slug>/ page');
    else if (refs.robotPaths && !refs.robotPaths.has(r.ROBOT_PATH)) p(`ROBOT_PATH ${r.ROBOT_PATH} is not a published humanoid page`);
    // The catalogue identity of the page (Codex review, 7 Dec 2026): a syntactically valid id must be the one the catalogue
    // serves for that page, not merely the only id in the tab. refs.robotIdentities: page path -> catalogue id.
    if (refs.robotIdentities && ROBOT_PATH.test(r.ROBOT_PATH) && ROBOT_ID.test(r.ROBOT_ID)) {
      const expected = refs.robotIdentities.get(r.ROBOT_PATH);
      if (!expected) p(`ROBOT_PATH ${r.ROBOT_PATH} has no reviewed catalogue identity (tools/robot-identities.json)`);
      else if (expected !== r.ROBOT_ID) p(`ROBOT_ID ${r.ROBOT_ID} is not the catalogue id of ${r.ROBOT_PATH} (${expected})`);
    }
    if (robotPath.has(r.ROBOT_ID) && robotPath.get(r.ROBOT_ID) !== r.ROBOT_PATH) p(`ROBOT_ID ${r.ROBOT_ID} names two pages (${robotPath.get(r.ROBOT_ID)} and ${r.ROBOT_PATH})`);
    robotPath.set(r.ROBOT_ID, robotPath.get(r.ROBOT_ID) ?? r.ROBOT_PATH);
    for (const [id, path] of robotPath) if (id !== r.ROBOT_ID && path === r.ROBOT_PATH) p(`ROBOT_PATH ${r.ROBOT_PATH} belongs to ${id}, not ${r.ROBOT_ID}`);
    if (!r.HISTORY_SCOPE || r.HISTORY_SCOPE.length > 300 || MARKUP.test(r.HISTORY_SCOPE)) p('HISTORY_SCOPE is required plain text up to 300 characters');
    else if (robotScope.has(r.ROBOT_ID) && robotScope.get(r.ROBOT_ID) !== r.HISTORY_SCOPE) p('HISTORY_SCOPE differs from the other rows of this robot');
    robotScope.set(r.ROBOT_ID, robotScope.get(r.ROBOT_ID) ?? r.HISTORY_SCOPE);

    const checkedOk = realDay(r.CHECKED_AT);
    if (!checkedOk) p('CHECKED_AT must be a real day YYYY-MM-DD');
    if (refs.exportedAt && checkedOk && r.CHECKED_AT > refs.exportedAt.slice(0, 10)) p('CHECKED_AT is after the export');
    if (!validDate(r.EVENT_DATE, r.DATE_PRECISION)) p(`EVENT_DATE "${r.EVENT_DATE}" does not match DATE_PRECISION "${r.DATE_PRECISION}" (day YYYY-MM-DD, month YYYY-MM, quarter YYYY-Qn, year YYYY)`);
    else if (checkedOk && dateRange(r.EVENT_DATE, r.DATE_PRECISION)[0] > r.CHECKED_AT) p('EVENT_DATE is after CHECKED_AT');
    if (r.ARTICLE_UPDATE_DATE) {
      if (!realDay(r.ARTICLE_UPDATE_DATE)) p('ARTICLE_UPDATE_DATE must be empty or a real day YYYY-MM-DD');
      else if (checkedOk && r.ARTICLE_UPDATE_DATE > r.CHECKED_AT) p('ARTICLE_UPDATE_DATE is after CHECKED_AT');
    }
    for (const [f, max] of [['TITLE', 90], ['GENERATION', 90], ['SUMMARY', 700], ['LIMITATIONS', 700]]) {
      if (!r[f]) p(`${f} is required`);
      else if (r[f].length > max) p(`${f} is longer than ${max} characters`);
      else if (MARKUP.test(r[f])) p(`${f} contains markup`);
    }
    if (!own(KINDS, r.KIND)) p(`KIND must be one of ${Object.keys(KINDS).join(', ')}`);
    if (!own(SOURCE_STATUSES, r.SOURCE_STATUS)) p(`SOURCE_STATUS must be one of ${Object.keys(SOURCE_STATUSES).join(', ')}`);

    const ids = parseJson(r.SOURCE_IDS_JSON || 'null');
    const sources = parseJson(r.SOURCES_JSON || 'null');
    const idList = ids.ok && Array.isArray(ids.value) && ids.value.length && ids.value.every((x) => typeof x === 'string') ? ids.value : null;
    if (!idList) p('SOURCE_IDS_JSON must be a non-empty JSON array of source ids');
    else if (new Set(idList).size !== idList.length) p('SOURCE_IDS_JSON repeats a source id');
    const srcList = sources.ok && Array.isArray(sources.value) && sources.value.length ? sources.value : null;
    if (!srcList) { p('SOURCES_JSON must be a non-empty JSON array of sources'); continue; }
    const rowIds = new Set();
    for (const [k, s] of srcList.entries()) {
      const sp = (msg) => p(`source ${k + 1}${s?.id ? ` (${s.id})` : ''}: ${msg}`);
      if (!s || typeof s !== 'object' || Array.isArray(s)) { sp('must be an object'); continue; }
      const extra = Object.keys(s).filter((x) => !SOURCE_FIELDS.includes(x));
      if (extra.length) sp(`unknown fields ${extra.join(', ')}`);
      if (!SOURCE_ID.test(s.id ?? '')) sp('id must be 2-40 letters, digits, _ or -');
      else if (rowIds.has(s.id)) sp('id repeated on this row');
      rowIds.add(s.id);
      if (!text(s.title) || MARKUP.test(s.title)) sp('title is required plain text');
      if (!httpsUrl(s.url ?? '')) sp('url must be https, without credentials or private links');
      if (!own(SOURCE_KINDS, s.kind)) sp(`kind must be one of ${Object.keys(SOURCE_KINDS).join(', ')}`);
      if (!text(s.publisher)) sp('publisher is required (who published the source, as identified)');
      if (!text(s.locator)) sp('locator is required (page, timestamp, section or what was checked)');
      if (s.published_at !== null && !(typeof s.published_at === 'string' && realDay(s.published_at))) sp('published_at must be a real day YYYY-MM-DD or null');
      if (!realDay(s.checked_at ?? '')) sp('checked_at must be a real day YYYY-MM-DD');
      else if (s.published_at && s.published_at > s.checked_at) sp('published_at is after checked_at');
      if (checkedOk && realDay(s.checked_at ?? '') && s.checked_at > r.CHECKED_AT) sp('checked_at is after the row CHECKED_AT');
      // One id, one source across the whole tab, so the public source list is unambiguous.
      if (SOURCE_ID.test(s.id ?? '')) {
        const norm = JSON.stringify(SOURCE_FIELDS.map((f) => s[f] ?? null));
        if (sourcesById.has(s.id) && sourcesById.get(s.id) !== norm) sp('differs from another row\'s source with the same id');
        if (!sourcesById.has(s.id)) sourcesById.set(s.id, norm);
      }
    }
    if (idList) {
      for (const id of idList) if (!rowIds.has(id)) p(`SOURCE_IDS_JSON cites ${id}, which is not among this row's SOURCES_JSON`);
      for (const id of rowIds) if (!idList.includes(id)) p(`SOURCES_JSON lists ${id}, which SOURCE_IDS_JSON does not cite`);
      const tiers = new Set(srcList.filter((s) => idList.includes(s?.id)).map((s) => SOURCE_KINDS[s?.kind]?.tier));
      if (r.SOURCE_STATUS === 'primary-source-linked' && !tiers.has('primary')) p('primary-source-linked needs a cited primary source');
      if (r.SOURCE_STATUS === 'event-metadata-verified-content-pending' && !tiers.has('primary')) p('event-metadata-verified-content-pending needs the cited official event source');
      if (r.SOURCE_STATUS.startsWith('editorial-') && !tiers.has('editorial')) p(`${r.SOURCE_STATUS} needs the cited editorial source`);
      if (r.SOURCE_STATUS === 'editorial-only-primary-pending' && tiers.has('primary')) p('editorial-only-primary-pending cites a primary source: use primary-source-linked or a replay-pending status');
    }
    if (r.KIND === 'generation' && validDate(r.EVENT_DATE, r.DATE_PRECISION)) {
      const key = `${r.ROBOT_ID}|${r.GENERATION}`;
      const first = dateRange(r.EVENT_DATE, r.DATE_PRECISION)[0];
      if (!introduced.has(key) || introduced.get(key) > first) introduced.set(key, first);
    }
  }
  // Cross-generation scope: a milestone about a generation cannot predate that generation's introduction row.
  for (const r of rows) {
    const intro = introduced.get(`${r.ROBOT_ID}|${r.GENERATION}`);
    if (intro && r.KIND !== 'generation' && validDate(r.EVENT_DATE, r.DATE_PRECISION) && dateRange(r.EVENT_DATE, r.DATE_PRECISION)[1] < intro) {
      problems.push(`${TAB} row ${r.sheet_row}: GENERATION "${r.GENERATION}" is dated before that generation's introduction (${intro}); a milestone of an earlier robot cannot be attributed to it`);
    }
  }
  return problems;
}

// Public projection: published rows only, grouped by robot, events in chronological order, each source once.
export function publicHistory(rows) {
  const published = rows.filter((r) => r.STATUS === 'published');
  const byRobot = new Map();
  for (const r of published) {
    if (!byRobot.has(r.ROBOT_ID)) byRobot.set(r.ROBOT_ID, { robot_id: r.ROBOT_ID, robot_path: r.ROBOT_PATH, scope: r.HISTORY_SCOPE, events: [], sources: new Map() });
    const h = byRobot.get(r.ROBOT_ID);
    const sources = JSON.parse(r.SOURCES_JSON);
    for (const s of sources) if (!h.sources.has(s.id)) h.sources.set(s.id, Object.fromEntries(SOURCE_FIELDS.map((f) => [f, s[f] ?? null])));
    const [from, to] = dateRange(r.EVENT_DATE, r.DATE_PRECISION);
    h.events.push({
      id: r.EVENT_ID, date: r.EVENT_DATE, date_precision: r.DATE_PRECISION, date_from: from, date_to: to,
      title: r.TITLE, kind: r.KIND, kind_label: KINDS[r.KIND].label, evidence: KINDS[r.KIND].evidence,
      generation: r.GENERATION, summary: r.SUMMARY, limitations: r.LIMITATIONS,
      source_ids: JSON.parse(r.SOURCE_IDS_JSON), source_status: r.SOURCE_STATUS,
      article_update_date: r.ARTICLE_UPDATE_DATE || null, checked_at: r.CHECKED_AT,
      _row: r.sheet_row,
    });
  }
  return [...byRobot.values()].map((h) => {
    const events = h.events.sort((a, b) => a.date_from.localeCompare(b.date_from) || a.date_to.localeCompare(b.date_to) || a._row - b._row).map(({ _row, ...e }) => e);
    const cited = new Set(events.flatMap((e) => e.source_ids));
    return {
      robot_id: h.robot_id, robot_path: h.robot_path, scope: h.scope,
      checked_at: events.map((e) => e.checked_at).sort().at(-1),
      counts: { events: events.length, primary_linked: events.filter((e) => e.source_status === 'primary-source-linked').length, pending: events.filter((e) => e.source_status !== 'primary-source-linked').length },
      events,
      sources: [...h.sources.values()].filter((s) => cited.has(s.id)).sort((a, b) => a.id.localeCompare(b.id)),
    };
  }).sort((a, b) => a.robot_path.localeCompare(b.robot_path));
}
