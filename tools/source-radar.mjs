import { readDailyWeb, dailyStories } from './daily-web-model.mjs';
import { readFileSync } from 'node:fs';
import { sourcePeriod } from '../server/src/public/status.js';
const canonical = value => {
  const u = new URL(value);
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) throw Error('Invalid public source');
  for (const k of [...u.searchParams.keys()]) if (/^utm_/i.test(k)) u.searchParams.delete(k);
  return u.href;
};

// Score only reviewed outcomes. An editorial citation alone carries no verification points.
export function radar(citations, reviews = []) {
  const links = new Map(), domains = new Map(), facts = new Set(), reviewed = new Set();
  for (const {url,date} of [...citations].sort((a,b) => a.date.localeCompare(b.date))) {
    const link = canonical(url), host = new URL(link).hostname;
    if (!domains.has(host)) domains.set(host,{host,firstCitation:date,firstDetection:null,unique:0,repeats:0,
      additions:0,primary:0,corrections:0,languages:[],duplicateClaims:0,score:null});
    const group = domains.get(host);
    if (links.has(link)) group.repeats++;
    else { group.unique++; links.set(link,group); }
  }
  for (const r of [...reviews].sort((a,b) => String(a.detected).localeCompare(String(b.detected)))) {
    const link = canonical(r.url), g = links.get(link);
    if (!g || !r.claim || !r.reviewer || !r.locator || sourcePeriod(r.detected)?.precision !== 'day' ||
      !['addition','correction','duplicate'].includes(r.outcome) || typeof r.primary !== 'boolean' ||
      !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(r.language || '')) throw Error('Incomplete source review');
    const key = JSON.stringify([link,r.claim,r.outcome]);
    if (reviewed.has(key)) throw Error('Duplicate review');
    reviewed.add(key);
    g.firstDetection ??= r.detected;
    if (!g.languages.includes(r.language)) g.languages.push(r.language);
    if (r.outcome === 'correction') g.corrections++;
    else if (r.outcome === 'duplicate' || facts.has(r.claim)) g.duplicateClaims++;
    else { facts.add(r.claim); g.additions++; if (r.primary) g.primary++; }
    g.score = 2*g.additions + g.primary - g.duplicateClaims - 2*g.corrections;
  }
  return [...domains.values()].sort((a,b) => (b.score ?? -Infinity)-(a.score ?? -Infinity) || a.host.localeCompare(b.host));
}
export function dailyRadar(root,reviewPath) {
  const input = readDailyWeb(root).flatMap(({edition}) => dailyStories(edition)
    .flatMap(story => story.sources.map(url => ({url,date:edition.date}))));
  return radar(input,reviewPath ? JSON.parse(readFileSync(reviewPath,'utf8')) : []);
}
