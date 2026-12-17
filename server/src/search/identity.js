// Explicit robot versions in a query ("Stretch Gen 2", "second-generation Proxie", "Stretch 2"). The words of such a
// query are not independent: a record that mentions "stretch" and, elsewhere, another robot's "Gen 2" is not a Stretch
// Gen 2. A result must name the version itself, or hold the exact phrase as text. A model number is never read as a
// generation, or the reverse: Stretch 3 is not "Stretch Gen 3" unless the record says so.

import { likeEscape, norm } from './normalize.js';
import { COUNTRY_KEYS, STOPWORDS, SYNONYMS } from './vocabulary.js';
import { GEO_ALIASES } from './geo.js';

const ORDINALS = [null, ['first', 'primera'], ['second', 'segunda'], ['third', 'tercera'], ['fourth', 'cuarta'], ['fifth', 'quinta']];
const ORDINAL_OF = new Map(ORDINALS.flatMap((words, n) => (words ?? []).map((w) => [w, n])));
const MAX_GENERATION = 20;
const GENERATION = new RegExp(`(?:^| )(?:(?:gen|generation|generacion) ?(\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th) (?:gen|generation)|(${[...ORDINAL_OF.keys()].join('|')}) (?:gen|generation|generacion))(?= |$)`);
// Words that describe a robot without naming it, and words of the search vocabulary: never the subject of a version.
const NOT_A_NAME = new Set(['robot', 'robots', 'model', 'models', 'modelo', 'modelos', 'version', 'versions', 'humanoid', 'humanoids', 'new', 'next',
  ...[...SYNONYMS].flatMap(([k, v]) => [k, ...v]).flatMap((x) => x.split(' ')),
  ...COUNTRY_KEYS.flatMap(([k]) => k.split(' ')), ...[...GEO_ALIASES.keys()].flatMap((k) => k.split(' '))]);
// D1 rejects LIKE patterns over 50 bytes: the longest form adds 23 to the name.
const MAX_NAME_BYTES = 24;
const namesSomething = (w) => w.length > 1 && new TextEncoder().encode(w).length <= MAX_NAME_BYTES && !/^\d+$/.test(w) && !STOPWORDS.has(w) && !NOT_A_NAME.has(w);

const suffix = (n) => ({ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th');
function generationForms(n) {
  const ordinals = [`${n}${suffix(n)} generation`, `${n}${suffix(n)} gen`];
  if (ORDINALS[n]) ordinals.push(`${ORDINALS[n][0]} generation`, `${ORDINALS[n][0]} gen`, `${ORDINALS[n][1]} generacion`);
  return { ordinals, forms: [`gen ${n}`, `gen${n}`, `generation ${n}`, `generacion ${n}`, ...ordinals] };
}

// { requested, subject, forms, phrases, tokens, mentions } or null when the query states no generation of a named thing.
export function explicitGeneration(q) {
  const text = norm(String(q ?? '').slice(0, 200));
  const m = GENERATION.exec(text);
  if (!m) return null;
  const n = m[3] ? ORDINAL_OF.get(m[3]) : Number(m[1] ?? m[2]);
  if (n < 1 || n > MAX_GENERATION) return null;
  const before = text.slice(0, m.index).split(' ').filter(namesSomething);
  const after = text.slice(m.index + m[0].length).split(' ').filter(namesSomething);
  const subject = before.at(-1) ?? after[0];
  if (!subject) return null;
  const { forms, ordinals } = generationForms(n);
  return {
    requested: `${subject} gen ${n}`, subject, forms,
    phrases: [...forms.map((f) => `${subject} ${f}`), ...ordinals.map((f) => `${f} ${subject}`)],
    tokens: new Set(m[0].trim().split(' ')), mentions: true,
  };
}

// "Stretch 2": a number after a family name that the atlas itself numbers. Without an exact model only a record's own
// name counts, because a count next to a model name ("Stretch", "2") reads the same in free text.
export const numberedModel = (family, n, exact) => ({
  requested: `${family} ${n}`, subject: family, forms: [`${family} ${n}`], phrases: [`${family} ${n}`], tokens: new Set(), mentions: exact,
});

const nameText = (doc) => ` ${doc.names.replaceAll('|', ' ')} `;
export const textStates = (text, identity) => identity.forms.some((f) => text.includes(` ${f} `));
export const matchesIdentity = (doc, identity) => {
  const names = nameText(doc);
  return (names.includes(` ${identity.subject} `) && textStates(names, identity)) ||
    (identity.mentions && identity.phrases.some((p) => doc.haystack.includes(` ${p} `)));
};

// The same rules as SQL over search_docs. Each returns { sql, params }.
const NAMES = "(' ' || replace(names, '|', ' ') || ' ')";
const any = (column, values) => ({ sql: `(${values.map(() => `${column} LIKE ? ESCAPE '\\'`).join(' OR ')})`, params: values.map((v) => `% ${likeEscape(v)} %`) });
export const subjectSql = (identity) => any(NAMES, [identity.subject]);
export const versionSql = (identity) => any(NAMES, identity.forms);
export function identitySql(identity) {
  const parts = [subjectSql(identity), versionSql(identity)];
  const named = { sql: `(${parts[0].sql} AND ${parts[1].sql})`, params: parts.flatMap((p) => p.params) };
  if (!identity.mentions) return named;
  const mention = any('haystack', identity.phrases);
  return { sql: `(${named.sql} OR ${mention.sql})`, params: [...named.params, ...mention.params] };
}
