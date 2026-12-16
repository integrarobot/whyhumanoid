// Validation of the diversification campaign (casos-es.json, casos-en.json, the logo provenance and offer.mjs). Pure: no
// network, no build output. casos-es.json holds Javier's final texts (Codex writes the cases); casos-en.json their
// translation; fecha_prevista is internal and never rendered.
import { existsSync, readFileSync } from 'node:fs';
import { COPY, GATES, PATHS, PDF_PATHS, SAMPLE_PDF } from './offer.mjs';

export const LANGS = ['en', 'es'];
const TEXT_FIELDS = ['empresa', 'pais', 'titular', 'entrada', 'contexto', 'cambio', 'prueba_propuesta', 'evidencia', 'pregunta'];
// House style (AGENTS.md): no long dashes and never the word «crucial» in any language version.
const STYLE = [[/\u2014/, 'em dash'], [/\u2013/, 'en dash'], [/\bcrucial\b/i, 'the word crucial']];
const here = (p) => new URL(p, import.meta.url);
const styleProblems = (where, t) => STYLE.filter(([re]) => re.test(t)).map(([, what]) => `${where}: ${what}`);
// Figures, ignoring the thousands separator, so "1.000" and "1,000" or "70 %" and "70%" compare equal.
const numbers = (t) => (String(t).replace(/(\d)[.,](\d{3})\b/g, '$1$2').match(/\d+(?:[.,]\d+)?/g) ?? []).sort();
const isHttps = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password; } catch { return false; } };

export const loadCasos = (lang) => JSON.parse(readFileSync(here(`./casos-${lang}.json`), 'utf8'));
export const loadLogos = () => JSON.parse(readFileSync(here('./logos/provenance.json'), 'utf8'));
const slug = (empresa) => empresa.toLowerCase().replace(/[^a-z0-9]+/g, '');

export function casebookProblems(es = loadCasos('es'), en = loadCasos('en'), logos = loadLogos()) {
  const p = [];
  if (es.length !== 10 || en.length !== 10) p.push(`expected ten cases, got ${es.length} es and ${en.length} en`);
  if (es[0]?.empresa !== 'Schaeffler') p.push('Schaeffler must open the series');
  es.forEach((c, i) => {
    const e = en[i] ?? {};
    const id = `case ${c.numero}`;
    if (c.numero !== i + 1 || e.numero !== c.numero || e.empresa !== c.empresa) p.push(`${id}: order or company differs between es and en`);
    for (const f of TEXT_FIELDS) for (const [l, x] of [['es', c], ['en', e]]) {
      if (typeof x[f] !== 'string' || !x[f].trim()) p.push(`${id}.${f}: missing ${l}`);
      else p.push(...styleProblems(`${id}.${f}.${l}`, x[f]));
    }
    const figures = (x) => numbers([...TEXT_FIELDS.map((f) => x[f]), ...(x.franja ?? [])].join(' ')).join();
    if (figures(c) !== figures(e)) p.push(`${id}: figures differ between es and en`);
    if (c.franja?.length !== 3 || e.franja?.length !== 3) p.push(`${id}: the band needs three items in each language`);
    if (!c.fuentes?.length || JSON.stringify(c.fuentes) !== JSON.stringify(e.fuentes)) p.push(`${id}: sources missing or different`);
    for (const u of c.fuentes ?? []) if (!isHttps(u)) p.push(`${id}: source is not https: ${u}`);
    if ('fecha_prevista' in e) p.push(`${id}: fecha_prevista is internal and stays out of the translation`);
    const logo = logos[slug(c.empresa)];
    if (!logo) p.push(`${id}: no logo provenance`);
    else if (!isHttps(logo.source_page) || logo.modified !== false) p.push(`${id}: logo provenance incomplete`);
  });
  return p;
}

// Logos still missing as files (provenance recorded, file not yet received).
export const missingLogos = (logos = loadLogos()) => Object.entries(logos).filter(([, l]) => !existsSync(here(`./logos/${l.file}`))).map(([k]) => k);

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
  if (!existsSync(new URL(`../..${SAMPLE_PDF}`, import.meta.url))) p.push('the sample PDF is missing');
  {
  }
  for (const [k, v] of Object.entries(GATES)) if (typeof v !== 'boolean') p.push(`gate ${k} is not boolean`);
  return p;
}
