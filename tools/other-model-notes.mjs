// Downloadable model notes, derived exclusively from the same public atlas as the HTML profile.
import { ARCHITECTURES, AVAILABILITY, CONTROL_MODES, ENVIRONMENTS, FAMILIES, HUMANOID_RELATIONSHIP, PURPOSES, TASKS, CASE_STATUS } from '../server/src/other-robots/atlas.js';

const text = v => String(v ?? '').trim().replace(/\s+/gu, ' ').replace(/[\\`*_[\]<>|]/g, '\\$&') || 'Not recorded';
const label = (v, dict) => v ? text(dict[v] ?? v) : 'Not recorded';
const list = (a, dict) => a?.length ? a.map(v => label(v, dict)).join(', ') : 'Not recorded';
const link = (url, name) => {
  try {
    const u = new URL(url);
    if (/^https?:$/.test(u.protocol) && !u.username && !u.password)
      return '[' + text(name) + '](<' + u.href + '>)';
  } catch { /* Missing or malformed source. */ }
  return 'Not recorded';
};

export function modelNotes(site, atlas, x) {
  const cases = atlas.casesOfModel(x.model_id);
  const related = x.humanoid_relationship;
  const lines = [
    '# ' + text(x.name) + ' by ' + text(x.manufacturer), '',
    link(site + x.path, 'whyhumanoid profile') + ' · Other Robots · Atlas snapshot ' + text(atlas.snap.exported_at?.slice(0, 10)), '',
    '## Identification', '',
    '- Version: ' + text(x.version),
    '- Families: ' + list(x.families, FAMILIES),
    '- Architecture: ' + label(x.architecture, ARCHITECTURES),
    '- Website: ' + link(x.official_url, 'Model website'), '',
    '## Tasks and integration', '',
    '- Tasks: ' + list(x.tasks, TASKS),
    '- Purposes: ' + list(x.purposes, PURPOSES),
    '- Environments: ' + list(x.environments, ENVIRONMENTS),
    '- Control: ' + label(x.control_mode, CONTROL_MODES),
    '- Human assistance: ' + text(x.human_assistance),
    '- Relationship to humanoids: ' + label(related?.kind, HUMANOID_RELATIONSHIP) + (related?.note ? '. ' + text(related.note) : ''), '',
    '## Reported capabilities', '',
    ...(x.capabilities?.length ? x.capabilities.map(c => '- ' + text(c)) : ['Not recorded']), '',
    '## Requirements', '',
    ...(x.requirements?.length ? x.requirements.map(c => '- ' + text(c)) : ['Not recorded']), '',
    '## Availability and terms as reported', '',
    label(x.availability, AVAILABILITY), '',
    ...(x.commercial_terms?.length ? x.commercial_terms.map(t => '- ' + text(t.terms) + ' · As of ' + text(t.as_of) + ' · ' + link(t.source_url, 'Source')) : ['No terms recorded.']), '',
    '## Cases in the Other Robots atlas', '',
    ...(cases.length ? cases.map(c => '- ' + link(site + c.path, c.title) + ' · ' + label(c.status, CASE_STATUS) + ' · Report date: ' + text(c.reported_date)) : ['No atlas case explicitly names this model.']), '',
    'See the model profile for additional field reports where available. Overlapping records may describe the same use.', '',
    '## Limits', '', text(x.limitations), '',
    '## Sources', '',
    ...(x.sources ?? []).map(s => '- ' + link(s.url, s.title || s.url) + ' · ' + [s.publisher, s.claim_scope, s.locator, s.published_at && ('Published ' + s.published_at), s.checked_at && ('Checked ' + s.checked_at)].filter(Boolean).map(text).join(' · ')),
  ];
  return lines.join('\n').trimEnd() + '\n';
}
