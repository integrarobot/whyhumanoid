// Regulations and CE (Javier, 22 Dec 2026): the model behind the Regulations section of every humanoid page
// (/humanoids/<slug>/#regulations) and the public reference page /regulations/. Pure functions over the two build
// inputs data/regulations/ce-register.json (one CE screening record per catalogue model, as reviewed) and
// data/regulations/frameworks.json (the screening references). Both files are refreshed independently with reviewed
// records; this module never changes them and keeps their shape.
//
// Rules built into the model:
// - A record reaches a robot page only by its canonical profile path, or by its catalogue id when the record has no
//   path. When both are present they must name the same page. No fuzzy, family or name matching, so nothing leaks
//   from one model or variant to another.
// - Any non-empty status string is allowed and shown as recorded. Review pending means not reviewed yet. Unknown is
//   never a negative.
// - Internal screening columns (screen, screen_url, link checks) never reach a reader.
// - The references are screening prompts, not a list of obligations for every robot. Topics come from a reviewed map
//   keyed by each reference's stable discovery anchor; a reference without a mapped anchor stays listed under Other.

export const REG_PATH = '/regulations/';
export const REG_ANCHOR = 'regulations';
export const REG_REGISTER = 'data/regulations/ce-register.json';
export const REG_FRAMEWORKS = 'data/regulations/frameworks.json';
export const SITE_ORIGIN = 'https://whyhumanoid.com';

// The only fields of a CE record a reader can see. screen and screen_url are internal and are never copied.
export const PUBLIC_RECORD_FIELDS = Object.freeze(['id', 'maker', 'robot', 'path', 'status', 'variant', 'evidence', 'request', 'sources', 'physical_mark', 'shared_task', 'reviewed']);
export const PENDING_STATUS = 'Review pending';

// Reader notes for the statuses the review uses today. Any other safe status string is shown as recorded, without a note.
export const STATUS_NOTES = Object.freeze({
  'EU declaration located': 'An EU declaration was located. It covers only the legislation and product codes it lists, and it is not an approval of the robot as machinery.',
  'Maker reports CE': 'The maker states CE marking in its own material. No signed declaration for the supplied unit was established by this review.',
  'Seller offers document': 'A seller offers a document on request. Its content was not reviewed.',
  'Third-party listing': 'A third party lists the product. A listing is not a declaration from the maker.',
  'Partial evidence': 'Some evidence was found, but not enough to identify the declaration for a supplied unit.',
  'Variant unresolved': 'The product code or generation could not be matched to a declaration.',
  'Different product': 'The evidence found concerns a different product and does not establish the status of this one.',
  'Source changed': 'A source used earlier changed or moved, so the earlier reading could not be confirmed.',
  'Planned': 'The maker describes CE work as planned. A plan is not a declaration.',
  'In progress, reported': 'The maker reports CE work in progress. Work in progress is not a declaration.',
  'Review pending': 'This model has not been reviewed yet. Nothing about its CE status should be read from this entry.',
  'No declaration located': 'The review looked and did not locate a declaration. That does not show that none exists.',
  'Review incomplete': 'The review started but could not be completed, so no conclusion is recorded.',
});

// Reference topics, in reading order.
export const TOPICS = Object.freeze([
  ['site-risk', 'Site risk assessment', 'How hazards of the task, the place and the people around the robot are identified and reduced.'],
  ['mobility', 'Stability and mobility', 'Falls, balance and moving bases, which classic industrial robot standards do not cover on their own.'],
  ['load', 'Movable load and handling', 'What the robot carries, holds against gravity or moves through shared space.'],
  ['stopping', 'Stopping and control safety', 'Safety functions, their required performance and what happens on a stop or a loss of power.'],
  ['electrical', 'Electrical and radio', 'Electrical equipment, radio modules and the finished configuration.'],
  ['cyber', 'Cybersecurity, privacy and AI', 'Connected software, updates, remote access and AI functions.'],
  ['market', 'Market access and product law', 'Which product rules apply where the robot is placed on the market or bought.'],
  ['logistics', 'Batteries, transport and export', 'Battery rules, shipping and export control, which answer different questions from product safety.'],
  ['performance', 'Performance testing', 'Test methods for accuracy and repeatability, which do not establish safe interaction.'],
  ['other', 'Other references', 'References not yet assigned to a topic.'],
]);
const TOPIC_KEYS = new Set(TOPICS.map(([k]) => k));

// Reviewed topic map, keyed by the stable anchor of each reference's discovery link.
export const TOPIC_BY_ANCHOR = Object.freeze({
  'iso-25785-1': ['mobility', 'site-risk'],
  'iso-10218-2025': ['site-risk'],
  'eu-machinery-2023-1230': ['market'],
  'eu-ai-act-2024-1689': ['cyber', 'market'],
  'ansi-a3-r1506-r1508': ['site-risk'],
  'ndaa-sec-889-848-1823': ['market'],
  'fcc-rf-equipment-rules': ['electrical'],
  'ul-3100-3300': ['market'],
  'osha-29-cfr-1910': ['site-risk', 'stopping'],
  'bis-ear-export-controls': ['logistics'],
  'iso-13482': ['site-risk'],
  'china-miit-humanoid-standards': ['market'],
  'japan-korea-robot-acts': ['market'],
  'iso-12100-risk-assessment': ['site-risk'],
  'iso-13849-1-control-design': ['stopping'],
  'iso-13849-2-control-validation': ['stopping'],
  'iec-60204-1-machine-electrical': ['electrical', 'stopping'],
  'iec-61800-5-2-drive-functional-safety': ['stopping', 'load'],
  'iso-3691-4-driverless-trucks': ['mobility', 'load'],
  'us-49cfr-173-185-lithium-transport': ['logistics'],
  'eu-batteries-2023-1542': ['logistics'],
  'eu-cra-2024-2847': ['cyber'],
  'eu-red-2014-53': ['electrical', 'cyber'],
  'eu-gpsr-2023-988': ['market'],
  'en-1175-electrical-trucks': ['load', 'electrical'],
  'iec-62443-4-2-component-security': ['cyber'],
  'iso-9283-industrial-robot-performance': ['performance'],
});
// References that only concern one kind of base. Shown on a robot page only when the recorded platform matches, or
// when the platform is not recorded clearly.
export const PLATFORM_BY_ANCHOR = Object.freeze({
  'iso-3691-4-driverless-trucks': 'wheeled',
  'en-1175-electrical-trucks': 'wheeled',
});
// The checks shown on every robot page, in this order.
export const ROBOT_CHECK_TOPICS = Object.freeze(['site-risk', 'mobility', 'load', 'stopping', 'electrical', 'cyber', 'market', 'logistics', 'performance']);

export const slug = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isHttps = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password; } catch { return false; } };
const anchorOf = (u) => { try { return new URL(u).hash.replace(/^#/, ''); } catch { return ''; } };
// Statuses are free text from the review: any printable string up to 80 characters, without markup.
const SAFE_STATUS = /^[^<>\u0000-\u001f]{1,80}$/;

// Canonical site path of a profile URL, or null when it is not a page of this site.
export function profilePath(profile) {
  const p = str(profile);
  if (!p) return null;
  let u;
  try { u = new URL(p, SITE_ORIGIN); } catch { return null; }
  if (u.origin !== SITE_ORIGIN || u.search || u.hash) return null;
  return u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`;
}

// Validates the CE register and keeps only public fields. Structural errors throw; records that cannot be placed are
// returned as problems so a refresh never breaks the build silently or leaks a record onto the wrong page.
export function validateRegister(rows) {
  if (!Array.isArray(rows)) throw new Error('CE register: expected an array of records');
  const records = [];
  const problems = [];
  const byPath = new Map();
  const byId = new Map();
  rows.forEach((row, i) => {
    const at = `record ${i + 1}`;
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`CE register: ${at} is not an object`);
    const status = str(row.status);
    if (!SAFE_STATUS.test(status)) throw new Error(`CE register: ${at} has no usable status`);
    const id = row.id === undefined || row.id === null || row.id === '' ? null : String(row.id).trim();
    if (id !== null && !/^\d+$/.test(id)) throw new Error(`CE register: ${at} has an invalid catalogue id`);
    const hasProfile = str(row.profile) !== '';
    const path = profilePath(row.profile);
    if (hasProfile && !path) { problems.push(`${at}: profile is not a page of this site`); return; }
    if (!path && id === null) { problems.push(`${at}: neither a profile path nor a catalogue id`); return; }
    const sourcesIn = row.sources ?? {};
    if (typeof sourcesIn !== 'object' || Array.isArray(sourcesIn)) throw new Error(`CE register: ${at} sources must be an object of label to URL`);
    const sources = Object.entries(sourcesIn).map(([label, url]) => {
      if (!str(label) || !isHttps(url)) throw new Error(`CE register: ${at} has a source that is not a labelled https URL`);
      return { label: str(label), url: String(url) };
    });
    const reviewed = str(row.reviewed);
    if (reviewed && !/^\d{4}-\d{2}-\d{2}$/.test(reviewed)) throw new Error(`CE register: ${at} has an invalid review date`);
    const rec = {
      id, maker: str(row.maker), robot: str(row.robot), path, status, variant: str(row.variant), evidence: str(row.evidence), request: str(row.request),
      sources, physical_mark: str(row.physical_mark), shared_task: str(row.shared_task), reviewed,
    };
    if (path && byPath.has(path)) throw new Error(`CE register: two records name ${path}`);
    if (id !== null && byId.has(id)) throw new Error(`CE register: two records name catalogue id ${id}`);
    if (path) byPath.set(path, rec);
    if (id !== null) byId.set(id, rec);
    records.push(rec);
  });
  return { records, problems };
}

// Validates the screening references and keeps only reader fields (never the link-check columns).
export function validateFrameworks(rows) {
  if (!Array.isArray(rows)) throw new Error('Regulation references: expected an array');
  const seen = new Set();
  return rows.map((row, i) => {
    const at = `reference ${i + 1}`;
    if (!row || typeof row !== 'object') throw new Error(`Regulation references: ${at} is not an object`);
    const no = Number(row.no);
    if (!Number.isInteger(no) || no < 1) throw new Error(`Regulation references: ${at} has no number`);
    if (seen.has(no)) throw new Error(`Regulation references: number ${no} is repeated`);
    seen.add(no);
    for (const f of ['title', 'kind', 'market', 'question']) if (!str(row[f])) throw new Error(`Regulation references: ${at} has no ${f}`);
    if (!isHttps(row.source)) throw new Error(`Regulation references: ${at} source is not an https URL`);
    if (row.origin !== undefined && row.origin !== '' && !isHttps(row.origin)) throw new Error(`Regulation references: ${at} discovery link is not an https URL`);
    const environments = Array.isArray(row.environments) ? row.environments.map(str).filter(Boolean) : [];
    const anchor = anchorOf(row.origin);
    const topics = (TOPIC_BY_ANCHOR[anchor] ?? ['other']).filter((t) => TOPIC_KEYS.has(t));
    return {
      no, title: str(row.title), kind: str(row.kind), market: str(row.market), environments, question: str(row.question),
      source: String(row.source), origin: row.origin ? String(row.origin) : '', anchor, topics, platform: PLATFORM_BY_ANCHOR[anchor] ?? null,
    };
  }).sort((a, b) => a.no - b.no);
}

// Builds the lookup used by the pages. knownPaths, when given, is the set of published robot page paths: records whose
// page is not published are kept out of every page and reported.
export function regulationsModel({ register = [], frameworks = [], knownPaths = null, idToPath = null } = {}) {
  const { records, problems } = validateRegister(register);
  const refs = validateFrameworks(frameworks);
  const placed = [];
  for (const rec of records) {
    let path = rec.path;
    if (idToPath && rec.id !== null) {
      const byId = idToPath.get(rec.id) ?? null;
      if (!byId || (path && byId !== path)) { problems.push(`catalogue id ${rec.id} names ${byId}, not ${path}`); continue; }
      if (!path) path = byId;
    }
    if (!path) { problems.push(`catalogue id ${rec.id} has no published page`); continue; }
    if (knownPaths && !knownPaths.has(path)) { problems.push(`${path} is not a published robot page`); continue; }
    placed.push({ ...rec, path });
  }
  const byPath = new Map(placed.map((r) => [r.path, r]));
  return { records: placed, byPath, refs, problems };
}

export const recordFor = (model, path) => model?.byPath.get(path) ?? null;

// The recorded platform, read from the catalogue's Platform / mobility value only.
export function platformOf(text) {
  const t = String(text ?? '');
  const legged = /\b(biped\w*|legged|legs?|walk\w*|quadruped\w*)\b/i.test(t);
  const wheeled = /\bwheel\w*/i.test(t);
  if (legged && wheeled) return 'both';
  return legged ? 'legged' : wheeled ? 'wheeled' : 'unknown';
}

// Conditional checks for one robot: per topic, the references that apply to its recorded platform.
export function robotChecks(refs, platform) {
  return ROBOT_CHECK_TOPICS.map((key) => {
    const [, label, about] = TOPICS.find(([k]) => k === key);
    const items = refs.filter((r) => r.topics.includes(key) && (!r.platform || platform === 'unknown' || platform === 'both' || r.platform === platform));
    return { key, label, about, items };
  }).filter((g) => g.items.length);
}

// Filter options for the reference page, as they occur in the data.
export function referenceFacets(refs) {
  const markets = [...new Map(refs.map((r) => [slug(r.market), r.market])).entries()];
  const settings = [...new Map(refs.flatMap((r) => r.environments).map((e) => [slug(e), e])).entries()];
  const topics = TOPICS.filter(([k]) => refs.some((r) => r.topics.includes(k))).map(([k, l]) => [k, l]);
  return { markets, settings, topics };
}
export function statusFacets(records) {
  return [...new Map(records.map((r) => [slug(r.status), r.status])).entries()];
}
