// Public editorial projection of real Daily editions. No campaign, audience or subscriber data.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { editionProblems } from './daily-edition-model.mjs';

export const dailyPath = (date) => `/news/daily/${date}/`;
export const dailyGroupId = (date) => `roundup-${date}-why-humanoid-daily`;
export const dailyStories = (e) => [e.lead, ...e.stories];
export const dailyStoryText = (s) => `${s.summary}\n\n${s.sources.map((u, i) => `[Source ${i + 1}](${u})`).join(' · ')}`;

export function dailyWebProblems(record) {
  if (!record || Object.keys(record).sort().join(',') !== 'edition,source_digest,version' || record.version !== 1 || !/^[a-f0-9]{64}$/.test(record.source_digest ?? '')) return ['Invalid Daily web publication record'];
  const problems = editionProblems(record.edition);
  if (problems.length) return problems;
  dailyStories(record.edition).forEach((s, i) => {
    if (s?.id !== `daily-${record.edition.date}-${String(i + 1).padStart(2, '0')}` || 'intake_id' in (s ?? {})) problems.push('Only public story identities are allowed');
  });
  return problems;
}

export function readDailyWeb(root, dir = 'editorial/daily') {
  const path = new URL(`${dir}/`, root);
  if (!existsSync(path)) return [];
  return readdirSync(path).filter((f) => f.endsWith('.json')).sort().reverse().map((file) => {
    const r = JSON.parse(readFileSync(new URL(file, path), 'utf8'));
    const problems = dailyWebProblems(r);
    if (file !== `${r.edition?.date}.json`) problems.push('Daily file and date differ');
    if (problems.length) throw new Error(`${dir}/${file}: ${problems.join('; ')}`);
    return r;
  });
}

export function dailyNewsGroup({ edition: e }) {
  return { id: dailyGroupId(e.date), title: e.subject, publication: 'Why Humanoid? Daily',
    published_on: e.date, language: 'en',
    review: { status: 'reviewed', by: e.review.reviewer, evidence: 'Public projection of the exact reviewed, frozen and provider-confirmed sent Daily edition.' },
    items: dailyStories(e).map((s, i) => ({ position: i + 1, headline: s.title, body_markdown: dailyStoryText(s) })) };
}
