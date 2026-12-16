// Validation of the diversification campaign drafts (cases.json and offer.mjs). Pure: no network, no build output.
import { readFileSync } from 'node:fs';
import { COPY, GATES, PATHS, PDF_PATHS } from './offer.mjs';

export const LANGS = ['en', 'es'];
export const RELATIONS = ['documented_component', 'announced_supply', 'offer', 'robot_maker'];
const TEXT_FIELDS = ['headline', 'competence', 'adaptation', 'product', 'maturity', 'limits', 'lesson', 'country'];
// House style (AGENTS.md): no long dashes and never the word «crucial» in any language version.
const STYLE = [[/—/, 'em dash'], [/–/, 'en dash'], [/\bcrucial\b/i, 'the word crucial']];

// A company name is one string, or { en, es } where the name carries words to translate.
export const companyName = (c, lang) => (typeof c.company === 'string' ? c.company : c.company[lang]);

export function loadCases() {
  return JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'));
}

const isHttps = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password; } catch { return false; } };
const isDate = (d) => d === null || /^\d{4}-\d{2}(-\d{2})?$/.test(d);
const numbers = (s) => (s.match(/\d[\d.,]*/g) ?? []).map((n) => n.replace(/[.,]/g, '')).filter((n) => n.length > 0).sort();

function styleProblems(where, text) {
  return STYLE.filter(([re]) => re.test(text)).map(([, label]) => `${where}: ${label}`);
}

// Returns a list of problems; empty means the drafts are internally consistent.
export function casebookProblems(book = loadCases()) {
  const p = [];
  if (book.contract !== 'wh-diversification-casebook-1') p.push('unknown contract');
  if (!Array.isArray(book.cases) || book.cases.length !== 10) p.push(`expected ten cases, found ${book.cases?.length}`);
  if (book.cases?.[0]?.id !== 'schaeffler') p.push('the casebook must open with Schaeffler');
  if (book.cases?.[0]?.sources?.[0]?.url !== 'https://www.schaeffler.com/en/technology-innovation/technology/humanoid-robots/') p.push('Schaeffler must cite its humanoid robots page first');
  for (const rel of RELATIONS) for (const l of LANGS) if (!book.relations?.[rel]?.[l]) p.push(`relation ${rel} lacks ${l}`);
  const ids = new Set();
  for (const c of book.cases ?? []) {
    if (ids.has(c.id)) p.push(`duplicate case ${c.id}`);
    ids.add(c.id);
    for (const l of LANGS) if (!companyName(c, l)) p.push(`${c.id}: company name missing in ${l}`);
    if (!RELATIONS.includes(c.relation)) p.push(`${c.id}: unknown relation ${c.relation}`);
    for (const f of TEXT_FIELDS) {
      for (const l of LANGS) {
        const t = c[f]?.[l];
        if (typeof t !== 'string' || !t.trim()) p.push(`${c.id}.${f}: missing ${l}`);
        else p.push(...styleProblems(`${c.id}.${f}.${l}`, t));
      }
      // Translation parity: the same figures and dates in both languages.
      if (c[f]?.en && c[f]?.es && numbers(c[f].en).join() !== numbers(c[f].es).join()) p.push(`${c.id}.${f}: figures differ between en and es`);
    }
    if (!c.sources?.length) p.push(`${c.id}: no sources`);
    for (const s of c.sources ?? []) {
      if (!isHttps(s.url)) p.push(`${c.id}: source is not https: ${s.url}`);
      if (!isDate(s.published)) p.push(`${c.id}: bad publication date ${s.published}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.checked ?? '')) p.push(`${c.id}: source without check date`);
      if (!s.publisher || !s.title) p.push(`${c.id}: source without publisher or title`);
    }
  }
  return p;
}

export function copyProblems() {
  const p = [];
  const shape = (o) => JSON.stringify(o, (k, v) => (typeof v === 'string' ? typeof v : v));
  if (shape({ ...COPY.en, lang: '', other: {} }) !== shape({ ...COPY.es, lang: '', other: {} })) p.push('en and es copy differ in structure');
  for (const l of LANGS) {
    const walk = (v, where) => {
      if (typeof v === 'string') p.push(...styleProblems(where, v));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
    };
    walk(COPY[l], `copy.${l}`);
    const all = JSON.stringify(COPY[l]);
    // Revision 2 prices the package in euros; no US-dollar amount may appear next to it.
    if (/US\$|USD/.test(all)) p.push(`copy.${l}: US-dollar amount in a EUR offer`);
    // The 30-report figure on the live card is unverified and stays out of the campaign pages.
    if (/(more than|más de) 30\b/i.test(all)) p.push(`copy.${l}: unverified report count`);
    if (!PATHS[l] || !PDF_PATHS[l]) p.push(`missing path for ${l}`);
  }
  for (const [k, v] of Object.entries(GATES)) if (typeof v !== 'boolean') p.push(`gate ${k} is not boolean`);
  return p;
}
