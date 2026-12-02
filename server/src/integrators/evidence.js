import { publicText } from '../public/text.js';
// Integrators linked evidence, version 1 (Javier, 1 Dec 2026). Two optional native tabs of the master workbook next to
// Integrators, both public and free, written by Codex from primary sources:
//
//   Integrator Capabilities: one row per source-backed capability statement (CAPABILITY ID cap_...). A statement says
//     what one source says a provider offers or has done for one service; it is not a verified performance claim and
//     not a verified service territory. A headquarters never establishes coverage: only SERVICE TERRITORY, as the
//     source states it, does.
//   Integrator Projects: one row per project (PROJECT ID proj_...), even when several providers share it. PARTICIPANTS
//     is a JSON array of {provider_id, role}. A shared project is one row and is counted once.
//
// Shared by the build tools (tools/export-integrator-evidence.mjs, tools/export-integrators.mjs) and available to the
// Worker, so every layer reads and validates the tabs the same way. The tabs are optional: a workbook without them is
// valid and the Integrators catalogue (26 columns, server/src/integrators/catalogue.js) is unchanged.
//
// Strict reading of the agreed contract: exact headers; stable lowercase ids; every reference points to a provider in
// Integrators; the two closed vocabularies (EVIDENCE STAGE, project STAGE); PARTICIPANTS as a JSON array of
// {provider_id, role}, each provider once; https sources without credentials, keys or private hosts, with locators; ISO
// check dates; a statement, a source and a check date on every row. Anything else fails, so nothing is published by
// accident. Raw workbook identifiers, private customer briefs and personal contact details are refused.
//
// SERVICE, TASK, DELIVERY, the participant role and DATES are the sources' own words, shown in full. As with the 26
// catalogue cells, tags (tasks, lead / OEM-led / specialist) are read from those words with fixed vocabularies below; a
// term outside the vocabularies is not tagged, and a clause that says something is not established is not tagged.

export const EVIDENCE_VERSION = 1;
export const CAPABILITIES_TAB = 'Integrator Capabilities';
export const PROJECTS_TAB = 'Integrator Projects';

export const CAPABILITY_HEADERS = Object.freeze([
  'CAPABILITY ID', 'PROVIDER ID', 'SERVICE', 'TASK', 'PLATFORM', 'SERVICE TERRITORY', 'DELIVERY', 'INTERFACES', 'SUPPORT',
  'EVIDENCE STAGE', 'STATEMENT', 'SOURCE URL', 'SOURCE LOCATOR', 'CHECKED AT', 'LIMITATIONS',
]);
export const PROJECT_HEADERS = Object.freeze([
  'PROJECT ID', 'NAME', 'CUSTOMER', 'SITE', 'COUNTRY', 'PLATFORMS', 'TASK', 'STAGE', 'PARTICIPANTS', 'DATES', 'RESULTS',
  'CONDITIONS', 'SOURCE URLS', 'SOURCE LOCATORS', 'CHECKED AT', 'LIMITATIONS',
]);
const key = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_');
export const CAPABILITY_FIELDS = Object.freeze(CAPABILITY_HEADERS.map(key));
export const PROJECT_FIELDS = Object.freeze(PROJECT_HEADERS.map(key));

// ---- Closed vocabularies (labels as readers see them). Extended only by review, here.

// Who said it. Order is strength of the source relationship, not a quality score.
export const EVIDENCE_STAGES = Object.freeze({
  offered: { label: 'Offered', note: 'The provider offers it. Not evidence that it was delivered.' },
  provider_documented: { label: 'Provider-documented', note: 'The provider documents delivered work. Not confirmed by a partner or customer.' },
  partner_documented: { label: 'Partner-documented', note: 'A partner (for example the robot maker) documents it.' },
  customer_documented: { label: 'Customer-documented', note: 'The customer documents it, alone or jointly.' },
});
export const PROJECT_STAGES = Object.freeze({
  announced: { label: 'Announced', note: 'Announced or planned. Not evidence that work took place.' },
  demonstration: { label: 'Demonstration', note: 'A demonstration, not operational work.' },
  trial: { label: 'Trial', note: 'A short trial or proof of concept.' },
  pilot: { label: 'Pilot', note: 'A pilot at a customer site. Not production.' },
  deployment: { label: 'Deployment', note: 'Stated as deployed in operation. Scale and duration as the sources state.' },
});
// Delivery kinds: who leads the work. A specialist complements a lead unless the evidence shows it leads.
export const DELIVERY_KINDS = Object.freeze({ lead: 'Lead or system integration', oem: 'OEM-led delivery', specialist: 'Specialist' });
const NOT_ESTABLISHED = /\bnot (established|stated|published|disclosed)\b|^not_established$/i;
const words = (v) => text(v).replace(/_/g, ' ');
// The delivery kind a role or delivery text states, or null. Order matters: "OEM-led" first, then specialist wording
// ("software ... with a system-integrator partner" is a specialist), then integration.
export function deliveryKindOf(v) {
  const t = words(v);
  if (!t || NOT_ESTABLISHED.test(t)) return null;
  if (/\boem[- ]led\b/i.test(t)) return 'oem';
  if (/specialist|technology partner|hardware supplier|\bsoftware\b|\bcloud\b|orchestration platform|data infrastructure|programming and performance|system-integrator partner/i.test(t)) return 'specialist';
  if (/integrat|lead integration/i.test(t)) return 'lead';
  return null;
}
// OEM context (Codex review, 1 Dec 2026). When the provider's reviewed Roles cell in Integrators states "OEM-led", a role
// or statement that reads as integration is OEM-led delivery, not an independent system-integrator lead; a project role
// that names no kind is the OEM's own delivery. An explicit specialist role (a robot maker supplying hardware to another
// integrator) stays specialist. Without that context nothing changes, and an unknown kind stays unknown. The source's
// words are never rewritten: the reading and its basis are published next to them. No company names are used.
export const hasOemContext = (roles) => /\boem[- ]led\b/i.test(text(roles));
export function contextualKind(base, roles, { participant = false } = {}) {
  const oem = hasOemContext(roles);
  if (oem && base === 'lead') return { kind: 'oem', basis: 'Reads as integration; the provider’s Roles cell states OEM-led delivery' };
  if (oem && base === null && participant) return { kind: 'oem', basis: 'Project role names no kind; the provider’s Roles cell states OEM-led delivery' };
  return { kind: base, basis: base ? 'Read from the source’s words' : null };
}

// The project a capability statement belongs to: same provider among the participants and a shared source address.
export const linkedProjectOf = (c, projects) => projects.find((p) => p.participants.some((x) => x.provider_id === c.provider_id) && p.sources.some((s) => s.url === c.source.url)) ?? null;
// Task evidence status of a statement. The EVIDENCE STAGE stays as the source states it; this only says whether its task
// was done: "offered" (an offer), "planned" (tied to an announced project: not yet done, whoever reports it) or
// "documented" (a statement beyond an offer, not tied to an announced project).
export function taskStatusOf(c, projects) {
  if (c.evidence_stage === 'offered') return 'offered';
  return linkedProjectOf(c, projects)?.stage === 'announced' ? 'planned' : 'documented';
}
export const TASK_STATUSES = Object.freeze({ documented: 'Documented', planned: 'Announced or planned', offered: 'Offered' });

// Tasks read from TASK: fixed patterns over the source's words.
export const TASKS = Object.freeze({
  part_handling: { label: 'Part and material handling', definition: 'Picking up, feeding, loading or placing parts and materials at stations or fixtures.', re: /\bparts?\b|\bfeed(ing)?\b|housings?|\bload(ing)?\b|\bunload|material handling|fixtures?|\bmaterials?\b/i },
  machine_tending: { label: 'Machine and station tending', definition: 'Loading and unloading machines or test stations.', re: /machine tending|testing stations?|test stations?|load\/unload/i },
  tote_handling: { label: 'Tote, bin and parcel handling', definition: 'Moving totes, bins, cartons or parcels in warehouses and logistics.', re: /\btotes?\b|\bbins?\b|cartons?|parcels?|mailer bags?/i },
  picking: { label: 'Picking', definition: 'Picking items for orders or replenishment.', re: /\bpick(ing)?\b|replenish/i },
  kitting_packing: { label: 'Kitting, packing and sorting', definition: 'Assembling kits, packing, sorting or palletising.', re: /kitting|\bpack(ing)?\b|\bsort(ing)?\b|palletis|depalletis|stacking/i },
  assembly: { label: 'Assembly', definition: 'Assembly or fastening operations.', re: /assembl|fasten/i },
  inspection: { label: 'Inspection', definition: 'Visual or sensor inspection, quality checks, audits and patrols.', re: /inspection|quality check|\baudit|patrol|barcode recognition/i },
  transport: { label: 'Internal transport', definition: 'Carrying items between areas of a site.', re: /transport|transfer|\bcarry|\bdelivery robots?\b/i },
  guidance_reception: { label: 'Guidance and reception', definition: 'Visitor guidance, reception, guest and customer interaction.', re: /reception|\bguests?\b|concierge|visitor|customer service|elder-service/i },
  data_collection: { label: 'Data collection and teleoperation', definition: 'Teleoperated work or data recorded for robot learning.', re: /data collection|teleoperat|simulation-data|training infrastructure|data capture/i },
  research_education: { label: 'Research and education', definition: 'Research platforms, teaching and laboratory work.', re: /research|education|universit|laborator/i },
  events: { label: 'Events and performances', definition: 'Shows, events and choreography.', re: /\bevents?\b|choreograph|performance/i },
});
export function tasksOf(v) {
  const t = words(v);
  if (!t || NOT_ESTABLISHED.test(t)) return [];
  const ok = t.split(/\s*[;\n]\s*/).filter((c) => c && !NOT_ESTABLISHED.test(c)).join('; ');
  return Object.entries(TASKS).filter(([, x]) => x.re.test(ok)).map(([id]) => id);
}

// ---- Value checks.
const ID = { capability: /^cap_[a-z0-9]+(?:_[a-z0-9]+)*$/, project: /^proj_[a-z0-9]+(?:_[a-z0-9]+)*$/, provider: /^int_[a-z0-9]+(?:_[a-z0-9]+)*$/ };
const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const lines = (v) => text(v).split(/\s*\n\s*/).map((s) => s.trim()).filter(Boolean);

export function isIsoDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(v));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
// A date the source gives, at the precision it gives: YYYY, YYYY-MM or YYYY-MM-DD.
export function isPartialIsoDate(v) {
  const s = text(v);
  if (/^\d{4}$/.test(s)) return true;
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return +m[2] >= 1 && +m[2] <= 12;
  return isIsoDate(s);
}

// Hosts that hold the private workbook, private documents or customer briefs. Never a public source.
const PRIVATE_HOSTS = /(^|\.)(docs\.google\.com|drive\.google\.com|sheets\.google\.com|dropbox\.com|wetransfer\.com|onedrive\.live\.com|sharepoint\.com)$/i;
const SECRET_PARAM = /[?&](key|api[_-]?key|token|access[_-]?token|auth|sig|signature|x-amz-[a-z-]+|password|pwd|secret)=/i;

// Why a source address is refused, or null. https only, no credentials, no secrets in the query, no private hosts.
export function urlProblem(u) {
  let url;
  try { url = new URL(u); } catch { return 'is not a valid address'; }
  if (url.protocol !== 'https:') return 'is not https';
  if (url.username || url.password) return 'carries credentials';
  if (!url.hostname.includes('.') || /\s/.test(u)) return 'is malformed';
  if (PRIVATE_HOSTS.test(url.hostname)) return 'points to a private document host';
  if (SECRET_PARAM.test(url.search)) return 'carries a key or token in the query';
  return null;
}

// Personal contacts and raw workbook identifiers that must never reach a public cell.
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /(?<![\w+])\+\d[\d\s().-]{7,}\d/;
// A Google-style document id: a 40+ character token of mixed case and digits, not a hyphenated slug.
const LONG_TOKEN = /(?<![\w/.-])[A-Za-z0-9_-]{40,}(?![\w-])/g;
const looksLikeDocId = (t) => /[A-Z]/.test(t) && /[a-z]/.test(t) && /\d/.test(t) && (t.match(/-/g) ?? []).length < 3;
const WORKBOOK_REF = /spreadsheets\/d\/|\bsheetId\b|[?&#]gid=\d+/;
export function privateContentProblem(v, { url = false } = {}) {
  const s = text(v);
  if (!url && EMAIL.test(s)) return 'contains an email address';
  if (PHONE.test(s)) return 'contains a phone number';
  if (WORKBOOK_REF.test(s) || (!url && (s.match(LONG_TOKEN) ?? []).some(looksLikeDocId))) return 'contains a workbook or document identifier';
  return null;
}

// PARTICIPANTS: a JSON array of {provider_id, role}, each provider once.
export function parseParticipants(v) {
  let list;
  try { list = JSON.parse(text(v)); } catch { return { list: [], problem: 'is not valid JSON' }; }
  if (!Array.isArray(list) || !list.length) return { list: [], problem: 'must be a non-empty JSON array of {provider_id, role}' };
  const out = [];
  for (const [i, p] of list.entries()) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return { list: [], problem: `entry ${i + 1} is not an object` };
    const keys = Object.keys(p).sort().join(',');
    if (keys !== 'provider_id,role') return { list: [], problem: `entry ${i + 1} must have exactly provider_id and role` };
    if (!ID.provider.test(text(p.provider_id))) return { list: [], problem: `entry ${i + 1}: provider_id "${p.provider_id}" is not of the form int_<name>` };
    if (typeof p.role !== 'string' || !text(p.role)) return { list: [], problem: `entry ${i + 1}: role must be a non-empty text` };
    out.push({ provider_id: text(p.provider_id), role: text(p.role) });
  }
  const ids = out.map((p) => p.provider_id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) return { list: [], problem: `names ${dup} twice (one provider, one role per project; record a disagreement in LIMITATIONS)` };
  return { list: out };
}

const normName = (s) => text(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Header check: a tab that is present must have exactly the version-1 headers.
function headerProblem(tab, header, expected) {
  const h = (header ?? []).map(text);
  while (h.length && h[h.length - 1] === '') h.pop();
  if (h.length !== expected.length || h.some((x, i) => x !== expected[i])) return `${tab}: the header row must be exactly ${expected.join(' | ')}`;
  return null;
}

const rowsOf = (values, fields) => values.slice(1).map((row, i) => ({ sheetRow: i + 2, row: row ?? [] }))
  .filter(({ row }) => row.some((v) => text(v) !== ''))
  .map(({ sheetRow, row }) => ({ sheetRow, d: Object.fromEntries(fields.map((f, c) => [f, text(row[c])])) }));

// Read both tabs from a workbook export ({ "<tab name>": [[header...], [row...]...] }) and validate them against the
// provider ids of the Integrators tab. Returns { present, capabilities, projects, problems }: problems empty means valid.
export function readIntegratorEvidence(values, providerIds) {
  const ids = providerIds instanceof Set ? providerIds : new Set(providerIds);
  const problems = [];
  const capValues = values?.[CAPABILITIES_TAB];
  const projValues = values?.[PROJECTS_TAB];
  const present = { capabilities: Array.isArray(capValues), projects: Array.isArray(projValues) };
  const capabilities = [];
  const projects = [];

  const common = (where, d, fields, { urls, locators }) => {
    for (const f of fields) {
      const p = privateContentProblem(d[f], { url: /^source_url/.test(f) });
      if (p) problems.push(`${where}: ${f.toUpperCase().replace(/_/g, ' ')} ${p}`);
    }
    if (!urls.length) problems.push(`${where}: no source address`);
    for (const u of urls) { const p = urlProblem(u); if (p) problems.push(`${where}: source "${u}" ${p}`); }
    if (!locators.length) problems.push(`${where}: no source locator (page, section or quoted heading)`);
    else if (locators.length > 1 && locators.length !== urls.length) problems.push(`${where}: ${urls.length} source address(es) but ${locators.length} locators; give one locator for all, or one per source in the same order`);
    if (!isIsoDate(d.checked_at)) problems.push(`${where}: CHECKED AT "${d.checked_at}" is not an ISO date (YYYY-MM-DD)`);
  };

  if (present.capabilities) {
    const hp = headerProblem(CAPABILITIES_TAB, capValues[0], CAPABILITY_HEADERS);
    if (hp) problems.push(hp);
    else {
      const seen = new Map();
      for (const { sheetRow, d } of rowsOf(capValues, CAPABILITY_FIELDS)) {
        const where = `${CAPABILITIES_TAB} row ${sheetRow}`;
        if (!ID.capability.test(d.capability_id)) { problems.push(`${where}: CAPABILITY ID "${d.capability_id}" is not of the form cap_<lowercase_words>`); continue; }
        if (seen.has(d.capability_id)) { problems.push(`${where}: CAPABILITY ID ${d.capability_id} repeats row ${seen.get(d.capability_id)}`); continue; }
        seen.set(d.capability_id, sheetRow);
        if (!ids.has(d.provider_id)) problems.push(`${where}: PROVIDER ID "${d.provider_id}" is not a provider in Integrators`);
        if (!d.service) problems.push(`${where}: SERVICE is empty`);
        if (!EVIDENCE_STAGES[d.evidence_stage]) problems.push(`${where}: EVIDENCE STAGE "${d.evidence_stage}" is not one of ${Object.keys(EVIDENCE_STAGES).join(', ')}`);
        if (!d.statement) problems.push(`${where}: STATEMENT is empty`);
        if (!d.limitations) problems.push(`${where}: LIMITATIONS is empty (write what the source does not establish)`);
        const urls = d.source_url ? [d.source_url] : [];
        if (lines(d.source_url).length > 1) problems.push(`${where}: SOURCE URL holds more than one address; one statement, one source`);
        common(where, d, CAPABILITY_FIELDS, { urls, locators: d.source_locator ? [d.source_locator] : [] });
        capabilities.push({ ...d, sheet_row: sheetRow });
      }
    }
  }

  if (present.projects) {
    const hp = headerProblem(PROJECTS_TAB, projValues[0], PROJECT_HEADERS);
    if (hp) problems.push(hp);
    else {
      const seen = new Map();
      const byName = new Map();
      const bySite = new Map();
      for (const { sheetRow, d } of rowsOf(projValues, PROJECT_FIELDS)) {
        const where = `${PROJECTS_TAB} row ${sheetRow}`;
        if (!ID.project.test(d.project_id)) { problems.push(`${where}: PROJECT ID "${d.project_id}" is not of the form proj_<lowercase_words>`); continue; }
        if (seen.has(d.project_id)) { problems.push(`${where}: PROJECT ID ${d.project_id} repeats row ${seen.get(d.project_id)}`); continue; }
        seen.set(d.project_id, sheetRow);
        if (!d.name) problems.push(`${where}: NAME is empty`);
        const n = normName(d.name);
        if (n && byName.has(n)) problems.push(`${where}: NAME repeats ${byName.get(n)}; a project shared by several providers is one row with several PARTICIPANTS`);
        else if (n) byName.set(n, d.project_id);
        if (!PROJECT_STAGES[d.stage]) problems.push(`${where}: STAGE "${d.stage}" is not one of ${Object.keys(PROJECT_STAGES).join(', ')}`);
        const siteKey = [normName(d.customer), normName(d.site), normName(d.task)].join('|');
        if (normName(d.customer) && normName(d.site) && normName(d.task)) {
          if (bySite.has(siteKey)) problems.push(`${where}: same customer, site and task as ${bySite.get(siteKey)}; one project, one row`);
          else bySite.set(siteKey, d.project_id);
        }
        const parts = parseParticipants(d.participants);
        if (parts.problem) problems.push(`${where}: PARTICIPANTS ${parts.problem}`);
        for (const p of parts.list) {
          if (!ids.has(p.provider_id)) problems.push(`${where}: participant ${p.provider_id} is not a provider in Integrators`);
          const q = privateContentProblem(p.role);
          if (q) problems.push(`${where}: PARTICIPANTS role of ${p.provider_id} ${q}`);
        }
        if (!d.limitations) problems.push(`${where}: LIMITATIONS is empty (write what the sources do not establish)`);
        common(where, d, PROJECT_FIELDS.filter((f) => f !== 'participants'), { urls: lines(d.source_urls), locators: lines(d.source_locators) });
        projects.push({ ...d, participants: parts.list, source_urls: lines(d.source_urls), source_locators: lines(d.source_locators), sheet_row: sheetRow });
      }
    }
  }
  return { present, capabilities, projects, problems };
}

// ---- Public shape (the snapshot data/integrators/evidence.json and the atlas). Every field here is public.
export const CAPABILITY_PUBLIC = Object.freeze(['id', 'provider_id', 'service', 'task', 'tasks', 'platform', 'service_territory', 'delivery', 'delivery_kind', 'interfaces', 'support', 'evidence_stage', 'statement', 'source', 'checked_at', 'limitations']);
export const PROJECT_PUBLIC = Object.freeze(['id', 'name', 'customer', 'site', 'country', 'platforms', 'task', 'tasks', 'stage', 'participants', 'dates', 'results', 'conditions', 'sources', 'checked_at', 'limitations', 'unknown']);
// Optional fields listed as gaps when empty or stated as not established, so the dossier states what is unknown.
export const PROJECT_OPTIONAL = Object.freeze(['customer', 'site', 'country', 'platforms', 'task', 'dates', 'results', 'conditions']);
const unstated = (v) => !text(v) || /^not (established|stated|published|disclosed|specified)\b|\b(undisclosed|not specified)\b/i.test(text(v));
const orNull = (v) => (text(v) ? text(v) : null);

// delivery_kind: from DELIVERY, else from SERVICE (a role description); null when neither states it.
export const publicCapability = (c) => ({
  id: c.capability_id, provider_id: c.provider_id, service: c.service, task: orNull(c.task), tasks: tasksOf(c.task), platform: orNull(c.platform),
  service_territory: orNull(c.service_territory), delivery: orNull(c.delivery), delivery_kind: deliveryKindOf(c.delivery) ?? deliveryKindOf(c.service),
  interfaces: orNull(c.interfaces), support: orNull(c.support),
  evidence_stage: c.evidence_stage, statement: c.statement, source: { url: c.source_url, locator: c.source_locator },
  checked_at: c.checked_at, limitations: publicText(c.limitations),
});
export function publicProject(p) {
  const out = {
    id: p.project_id, name: p.name, customer: orNull(p.customer), site: orNull(p.site), country: orNull(p.country),
    platforms: orNull(p.platforms), task: orNull(p.task), tasks: tasksOf(p.task), stage: p.stage,
    participants: p.participants.map((x) => ({ ...x, kind: deliveryKindOf(x.role) })),
    dates: orNull(p.dates), results: orNull(p.results), conditions: orNull(p.conditions),
    // One locator for every source, or one per source in order.
    sources: p.source_urls.map((url, i) => ({ url, locator: p.source_locators.length === 1 ? p.source_locators[0] : p.source_locators[i] })),
    checked_at: p.checked_at, limitations: publicText(p.limitations),
  };
  out.unknown = PROJECT_OPTIONAL.filter((f) => unstated(out[f]));
  return out;
}

export function evidenceVocab() {
  return {
    evidence_stages: Object.entries(EVIDENCE_STAGES).map(([id, v]) => ({ id, ...v })),
    project_stages: Object.entries(PROJECT_STAGES).map(([id, v]) => ({ id, ...v })),
    delivery_kinds: Object.entries(DELIVERY_KINDS).map(([id, label]) => ({ id, label })),
    tasks: Object.entries(TASKS).map(([id, v]) => ({ id, label: v.label, definition: v.definition })),
  };
}

// The public snapshot from validated rows. exportedAt: the time of the workbook export.
export function buildEvidenceSnapshot({ capabilities, projects, present }, { exportedAt }) {
  const caps = capabilities.map(publicCapability).sort((a, b) => a.provider_id.localeCompare(b.provider_id) || a.id.localeCompare(b.id));
  const projs = projects.map(publicProject).sort((a, b) => a.id.localeCompare(b.id));
  return {
    title: 'Integrators linked evidence',
    version: EVIDENCE_VERSION,
    note: 'Source-backed capability statements and project dossiers for the providers in Integrators, from two public tabs of the Why Humanoid? master workbook. A capability is what one source says; it is not verified performance and not a verified service territory. A headquarters never establishes coverage. A shared project is one record. Free.',
    exported_at: exportedAt,
    source: { tabs: [CAPABILITIES_TAB, PROJECTS_TAB], present },
    counts: {
      capabilities: caps.length,
      projects: projs.length,
      providers_with_capabilities: new Set(caps.map((c) => c.provider_id)).size,
      providers_in_projects: new Set(projs.flatMap((p) => p.participants.map((x) => x.provider_id))).size,
    },
    vocab: evidenceVocab(),
    capabilities: caps,
    projects: projs,
  };
}

// Problems of a committed snapshot: shape, allowlisted fields, vocabularies, references to current provider ids.
export function evidenceSnapshotProblems(snap, providerIds) {
  const ids = providerIds instanceof Set ? providerIds : new Set(providerIds);
  const problems = [];
  if (!snap || snap.version !== EVIDENCE_VERSION) return [`version must be ${EVIDENCE_VERSION}`];
  if (!Array.isArray(snap.capabilities) || !Array.isArray(snap.projects)) return ['capabilities and projects must be arrays'];
  const seen = new Set();
  for (const c of snap.capabilities) {
    const w = `capability ${c.id}`;
    const extra = Object.keys(c).filter((k) => !CAPABILITY_PUBLIC.includes(k));
    if (extra.length) problems.push(`${w}: fields outside the allowlist: ${extra.join(', ')}`);
    if (!ID.capability.test(c.id ?? '') || seen.has(c.id)) problems.push(`${w}: missing, malformed or repeated id`);
    seen.add(c.id);
    if (!ids.has(c.provider_id)) problems.push(`${w}: provider ${c.provider_id} is not in Integrators`);
    if (!text(c.service)) problems.push(`${w}: no service`);
    if (c.delivery_kind !== null && !DELIVERY_KINDS[c.delivery_kind]) problems.push(`${w}: unknown delivery kind ${c.delivery_kind}`);
    if (!EVIDENCE_STAGES[c.evidence_stage]) problems.push(`${w}: unknown evidence stage ${c.evidence_stage}`);
    if (!Array.isArray(c.tasks) || c.tasks.some((t) => !TASKS[t])) problems.push(`${w}: unknown task`);
    if (privateContentProblem(c.source?.url, { url: true })) problems.push(`${w}: source ${privateContentProblem(c.source.url, { url: true })}`);
    if (privateContentProblem(c.source?.locator)) problems.push(`${w}: source locator ${privateContentProblem(c.source.locator)}`);
    if (!text(c.statement) || !text(c.limitations) || !isIsoDate(c.checked_at)) problems.push(`${w}: statement, limitations and check date are required`);
    const up = urlProblem(c.source?.url ?? '');
    if (up || !text(c.source?.locator)) problems.push(`${w}: source ${up ?? 'has no locator'}`);
    for (const [k, v] of Object.entries(c)) { const p = typeof v === 'string' ? privateContentProblem(v) : null; if (p) problems.push(`${w}: ${k} ${p}`); }
  }
  const pseen = new Set();
  for (const p of snap.projects) {
    const w = `project ${p.id}`;
    const extra = Object.keys(p).filter((k) => !PROJECT_PUBLIC.includes(k));
    if (extra.length) problems.push(`${w}: fields outside the allowlist: ${extra.join(', ')}`);
    if (!ID.project.test(p.id ?? '') || pseen.has(p.id)) problems.push(`${w}: missing, malformed or repeated id`);
    pseen.add(p.id);
    if (!PROJECT_STAGES[p.stage]) problems.push(`${w}: unknown stage ${p.stage}`);
    if (!Array.isArray(p.tasks) || p.tasks.some((t) => !TASKS[t])) problems.push(`${w}: unknown task`);
    const parts = parseParticipants(JSON.stringify((p.participants ?? []).map(({ provider_id, role }) => ({ provider_id, role }))));
    if ((p.participants ?? []).some((x) => x.kind !== null && !DELIVERY_KINDS[x.kind])) problems.push(`${w}: unknown participant kind`);
    if (parts.problem) problems.push(`${w}: participants ${parts.problem}`);
    for (const x of parts.list) {
      if (!ids.has(x.provider_id)) problems.push(`${w}: participant ${x.provider_id} is not in Integrators`);
      if (privateContentProblem(x.role)) problems.push(`${w}: participant role of ${x.provider_id} ${privateContentProblem(x.role)}`);
    }
    if (!Array.isArray(p.sources) || !p.sources.length) problems.push(`${w}: no sources`);
    for (const s of p.sources ?? []) {
      const up = urlProblem(s.url ?? '') ?? privateContentProblem(s.url, { url: true });
      if (up || !text(s.locator)) problems.push(`${w}: source ${up ?? 'has no locator'}`);
      if (privateContentProblem(s.locator)) problems.push(`${w}: source locator ${privateContentProblem(s.locator)}`);
    }
    if (!text(p.name) || !text(p.limitations) || !isIsoDate(p.checked_at)) problems.push(`${w}: name, limitations and check date are required`);
    for (const [k, v] of Object.entries(p)) { const q = typeof v === 'string' ? privateContentProblem(v) : null; if (q) problems.push(`${w}: ${k} ${q}`); }
  }
  if (snap.counts?.capabilities !== snap.capabilities.length || snap.counts?.projects !== snap.projects.length) problems.push('counts do not match the rows');
  return problems;
}
