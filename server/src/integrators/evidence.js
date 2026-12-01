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
// Strict reading: exact headers; stable lowercase ids; every reference points to a provider in Integrators; closed
// vocabularies; https sources without credentials; ISO dates; a statement, a source, a locator and a check date on every
// row. Anything else fails, so nothing is published by accident. Raw workbook identifiers, private customer briefs and
// personal contact details never belong in these tabs and are refused.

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
// SERVICE: one service per statement. The ids follow the service tags of the catalogue (catalogue.js SERVICE_CLASSES).
export const CAPABILITY_SERVICES = Object.freeze({
  assessment: 'Assessment and selection',
  design: 'Solution and workflow design',
  integration: 'Integration and commissioning',
  software: 'Software and AI development',
  teleoperation: 'Teleoperation and data collection',
  pilots: 'Pilots and proofs of concept',
  safety: 'Safety integration or assessment',
  training: 'Training of people',
  support: 'Maintenance and support',
  operations: 'Operated service',
  distribution: 'Distribution and supply',
});
// DELIVERY: how the provider delivers this service. A specialist complements a lead unless the evidence shows it leads.
export const DELIVERY_MODES = Object.freeze({
  lead_integration: { label: 'Lead or system integration', note: 'The provider leads the integration at the customer site.' },
  oem_led: { label: 'OEM-led delivery', note: 'Delivered by the robot maker or under its programme.' },
  specialist: { label: 'Specialist', note: 'One part of the work (software, safety, data, training or support). Complements a lead.' },
  not_established: { label: 'Not established', note: 'The source does not say who leads.' },
});
// TASK: what the robot does at the site. One or more ids separated by ";" or new lines, or not_established.
export const TASKS = Object.freeze({
  part_handling: { label: 'Part and material handling', definition: 'Picking, placing, loading or transferring parts or materials between stations.' },
  machine_tending: { label: 'Machine tending', definition: 'Loading and unloading machines.' },
  tote_handling: { label: 'Tote and case handling', definition: 'Moving totes, bins or cases in warehouses and logistics.' },
  kitting_packing: { label: 'Kitting and packing', definition: 'Assembling kits, packing or sorting items.' },
  assembly: { label: 'Assembly', definition: 'Assembly or fastening operations.' },
  inspection: { label: 'Inspection', definition: 'Visual or sensor inspection, quality checks, audits and patrols.' },
  transport: { label: 'Internal transport', definition: 'Carrying items between areas of a site.' },
  guidance_reception: { label: 'Guidance and reception', definition: 'Visitor guidance, reception and customer interaction.' },
  data_collection: { label: 'Data collection and teleoperation', definition: 'Teleoperated work or demonstrations recorded for robot learning.' },
  research_education: { label: 'Research and education', definition: 'Research platforms, teaching and laboratory work.' },
  events: { label: 'Events and demonstrations', definition: 'Shows, events and public demonstrations.' },
});
export const TASK_UNKNOWN = 'not_established';
// PARTICIPANTS role.
export const PARTICIPANT_ROLES = Object.freeze({
  lead_integrator: { label: 'Lead integrator', kind: 'lead' },
  oem_delivery: { label: 'OEM delivery', kind: 'oem' },
  specialist_software: { label: 'Specialist: software and AI', kind: 'specialist' },
  specialist_safety: { label: 'Specialist: safety', kind: 'specialist' },
  specialist_data: { label: 'Specialist: teleoperation and data', kind: 'specialist' },
  specialist_training_support: { label: 'Specialist: training and support', kind: 'specialist' },
  distribution: { label: 'Distribution and supply', kind: 'specialist' },
  research_partner: { label: 'Research partner', kind: 'specialist' },
  operator: { label: 'Operator of the robot', kind: 'specialist' },
});
// Delivery kind of a capability or a project role, for the lead / OEM-led / specialist distinction.
export const DELIVERY_KINDS = Object.freeze({ lead: 'Lead or system integration', oem: 'OEM-led delivery', specialist: 'Specialist' });
export const kindOfDelivery = (mode) => ({ lead_integration: 'lead', oem_led: 'oem', specialist: 'specialist' })[mode] ?? null;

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
const WORKBOOK_ID = /\b1[A-Za-z0-9_-]{40,}\b|spreadsheets\/d\/|sheetId|gid=\d+/;
export function privateContentProblem(v) {
  const s = text(v);
  if (EMAIL.test(s)) return 'contains an email address';
  if (PHONE.test(s)) return 'contains a phone number';
  if (WORKBOOK_ID.test(s)) return 'contains a workbook or document identifier';
  return null;
}

// "a; b\nc" -> [a, b, c]
const items = (v) => text(v).split(/\s*[;\n]\s*/).map((s) => s.trim()).filter(Boolean);
export function parseTasks(v) {
  const ids = items(v);
  if (!ids.length) return { ids: [], problem: 'is empty (write not_established if the source does not say)' };
  if (ids.includes(TASK_UNKNOWN)) return ids.length === 1 ? { ids: [] } : { ids: [], problem: 'mixes not_established with tasks' };
  const unknown = ids.filter((t) => !TASKS[t]);
  if (unknown.length) return { ids: [], problem: `has unknown task ${unknown.map((t) => `"${t}"`).join(', ')} (known: ${Object.keys(TASKS).join(', ')}, ${TASK_UNKNOWN})` };
  if (new Set(ids).size !== ids.length) return { ids: [], problem: 'repeats a task' };
  return { ids };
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
    if (!PARTICIPANT_ROLES[text(p.role)]) return { list: [], problem: `entry ${i + 1}: role "${p.role}" is not one of ${Object.keys(PARTICIPANT_ROLES).join(', ')}` };
    out.push({ provider_id: text(p.provider_id), role: text(p.role) });
  }
  const ids = out.map((p) => p.provider_id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) return { list: [], problem: `names ${dup} twice (one provider, one role per project; record a disagreement in LIMITATIONS)` };
  if (out.filter((p) => p.role === 'lead_integrator').length > 1) return { list: [], problem: 'names more than one lead integrator (record which source says what in LIMITATIONS and keep one lead)' };
  return { list: out };
}

// DATES: one dated line per event, "<YYYY[-MM[-DD]]> <what happened>", or empty when no date is published.
export function parseDates(v) {
  const out = [];
  for (const l of lines(v)) {
    const m = /^(\d{4}(?:-\d{2}){0,2})(?:\s*[:|-]?\s+(.+))?$/.exec(l);
    if (!m || !isPartialIsoDate(m[1])) return { list: [], problem: `line "${l}" does not start with an ISO date (YYYY, YYYY-MM or YYYY-MM-DD)` };
    out.push({ date: m[1], event: m[2]?.trim() || null });
  }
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
      const p = privateContentProblem(d[f]);
      if (p) problems.push(`${where}: ${f.toUpperCase().replace(/_/g, ' ')} ${p}`);
    }
    if (!urls.length) problems.push(`${where}: no source address`);
    for (const u of urls) { const p = urlProblem(u); if (p) problems.push(`${where}: source "${u}" ${p}`); }
    if (!locators.length) problems.push(`${where}: no source locator (page, section or quoted heading)`);
    else if (locators.length !== urls.length) problems.push(`${where}: ${urls.length} source address(es) but ${locators.length} locator(s); give one locator per source, in the same order`);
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
        if (!CAPABILITY_SERVICES[d.service]) problems.push(`${where}: SERVICE "${d.service}" is not one of ${Object.keys(CAPABILITY_SERVICES).join(', ')}`);
        if (!DELIVERY_MODES[d.delivery]) problems.push(`${where}: DELIVERY "${d.delivery}" is not one of ${Object.keys(DELIVERY_MODES).join(', ')}`);
        if (!EVIDENCE_STAGES[d.evidence_stage]) problems.push(`${where}: EVIDENCE STAGE "${d.evidence_stage}" is not one of ${Object.keys(EVIDENCE_STAGES).join(', ')}`);
        const t = parseTasks(d.task);
        if (t.problem) problems.push(`${where}: TASK ${t.problem}`);
        if (!d.statement) problems.push(`${where}: STATEMENT is empty`);
        if (!d.limitations) problems.push(`${where}: LIMITATIONS is empty (write what the source does not establish)`);
        const urls = d.source_url ? [d.source_url] : [];
        if (lines(d.source_url).length > 1) problems.push(`${where}: SOURCE URL holds more than one address; one statement, one source`);
        common(where, d, CAPABILITY_FIELDS, { urls, locators: d.source_locator ? [d.source_locator] : [] });
        capabilities.push({ ...d, tasks: t.ids, sheet_row: sheetRow });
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
        const t = parseTasks(d.task);
        if (t.problem) problems.push(`${where}: TASK ${t.problem}`);
        const siteKey = [normName(d.customer), normName(d.site), t.ids.join('+')].join('|');
        if (normName(d.customer) && normName(d.site) && t.ids.length) {
          if (bySite.has(siteKey)) problems.push(`${where}: same customer, site and task as ${bySite.get(siteKey)}; one project, one row`);
          else bySite.set(siteKey, d.project_id);
        }
        const parts = parseParticipants(d.participants);
        if (parts.problem) problems.push(`${where}: PARTICIPANTS ${parts.problem}`);
        for (const p of parts.list) if (!ids.has(p.provider_id)) problems.push(`${where}: participant ${p.provider_id} is not a provider in Integrators`);
        const dates = parseDates(d.dates);
        if (dates.problem) problems.push(`${where}: DATES ${dates.problem}`);
        if (!d.limitations) problems.push(`${where}: LIMITATIONS is empty (write what the sources do not establish)`);
        common(where, d, PROJECT_FIELDS.filter((f) => f !== 'participants'), { urls: lines(d.source_urls), locators: lines(d.source_locators) });
        projects.push({ ...d, tasks: t.ids, participants: parts.list, dates: dates.list, source_urls: lines(d.source_urls), source_locators: lines(d.source_locators), sheet_row: sheetRow });
      }
    }
  }
  return { present, capabilities, projects, problems };
}

// ---- Public shape (the snapshot data/integrators/evidence.json and the atlas). Every field here is public.
export const CAPABILITY_PUBLIC = Object.freeze(['id', 'provider_id', 'service', 'tasks', 'platform', 'service_territory', 'delivery', 'interfaces', 'support', 'evidence_stage', 'statement', 'source', 'checked_at', 'limitations']);
export const PROJECT_PUBLIC = Object.freeze(['id', 'name', 'customer', 'site', 'country', 'platforms', 'tasks', 'stage', 'participants', 'dates', 'results', 'conditions', 'sources', 'checked_at', 'limitations', 'unknown']);
// Optional project fields shown as "not published" when empty, so the dossier states its gaps.
export const PROJECT_OPTIONAL = Object.freeze(['customer', 'site', 'country', 'platforms', 'dates', 'results', 'conditions']);
const orNull = (v) => (text(v) ? text(v) : null);

export const publicCapability = (c) => ({
  id: c.capability_id, provider_id: c.provider_id, service: c.service, tasks: c.tasks, platform: orNull(c.platform),
  service_territory: orNull(c.service_territory), delivery: c.delivery, interfaces: orNull(c.interfaces), support: orNull(c.support),
  evidence_stage: c.evidence_stage, statement: c.statement, source: { url: c.source_url, locator: c.source_locator },
  checked_at: c.checked_at, limitations: c.limitations,
});
export function publicProject(p) {
  const out = {
    id: p.project_id, name: p.name, customer: orNull(p.customer), site: orNull(p.site), country: orNull(p.country),
    platforms: orNull(p.platforms), tasks: p.tasks, stage: p.stage, participants: p.participants,
    dates: p.dates.length ? p.dates : null, results: orNull(p.results), conditions: orNull(p.conditions),
    sources: p.source_urls.map((url, i) => ({ url, locator: p.source_locators[i] })), checked_at: p.checked_at, limitations: p.limitations,
  };
  out.unknown = PROJECT_OPTIONAL.filter((f) => out[f] === null);
  return out;
}

export function evidenceVocab() {
  return {
    evidence_stages: Object.entries(EVIDENCE_STAGES).map(([id, v]) => ({ id, ...v })),
    project_stages: Object.entries(PROJECT_STAGES).map(([id, v]) => ({ id, ...v })),
    services: Object.entries(CAPABILITY_SERVICES).map(([id, label]) => ({ id, label })),
    delivery_modes: Object.entries(DELIVERY_MODES).map(([id, v]) => ({ id, ...v })),
    delivery_kinds: Object.entries(DELIVERY_KINDS).map(([id, label]) => ({ id, label })),
    tasks: Object.entries(TASKS).map(([id, v]) => ({ id, ...v })),
    participant_roles: Object.entries(PARTICIPANT_ROLES).map(([id, v]) => ({ id, ...v })),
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
    if (!CAPABILITY_SERVICES[c.service]) problems.push(`${w}: unknown service ${c.service}`);
    if (!DELIVERY_MODES[c.delivery]) problems.push(`${w}: unknown delivery ${c.delivery}`);
    if (!EVIDENCE_STAGES[c.evidence_stage]) problems.push(`${w}: unknown evidence stage ${c.evidence_stage}`);
    if (!Array.isArray(c.tasks) || c.tasks.some((t) => !TASKS[t])) problems.push(`${w}: unknown task`);
    if (!text(c.statement) || !text(c.limitations) || !isIsoDate(c.checked_at)) problems.push(`${w}: statement, limitations and check date are required`);
    const up = urlProblem(c.source?.url ?? '');
    if (up || !text(c.source?.locator)) problems.push(`${w}: source ${up ?? 'has no locator'}`);
    for (const v of Object.values(c)) { const p = typeof v === 'string' ? privateContentProblem(v) : null; if (p) problems.push(`${w}: ${p}`); }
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
    const parts = parseParticipants(JSON.stringify(p.participants ?? null));
    if (parts.problem) problems.push(`${w}: participants ${parts.problem}`);
    for (const x of parts.list) if (!ids.has(x.provider_id)) problems.push(`${w}: participant ${x.provider_id} is not in Integrators`);
    if (!Array.isArray(p.sources) || !p.sources.length) problems.push(`${w}: no sources`);
    for (const s of p.sources ?? []) { const up = urlProblem(s.url ?? ''); if (up || !text(s.locator)) problems.push(`${w}: source ${up ?? 'has no locator'}`); }
    if (!text(p.name) || !text(p.limitations) || !isIsoDate(p.checked_at)) problems.push(`${w}: name, limitations and check date are required`);
    for (const v of Object.values(p)) { const q = typeof v === 'string' ? privateContentProblem(v) : null; if (q) problems.push(`${w}: ${q}`); }
  }
  if (snap.counts?.capabilities !== snap.capabilities.length || snap.counts?.projects !== snap.projects.length) problems.push('counts do not match the rows');
  return problems;
}
