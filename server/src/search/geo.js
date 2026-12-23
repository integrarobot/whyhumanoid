// Geographic search (Javier, 1 Dec 2026): regions in English and Spanish resolved against RECORDED geography only, at
// query time, over the country tags the index already holds. Nothing here reads prose, source URLs or customer names,
// so a US or Chinese row whose text mentions Europe is never European.
//
// Convention (documented, not guessed):
// - Continents and sub-regions follow the UN M49 standard (https://unstats.un.org/unsd/methodology/m49/).
//   Transcontinental cases as M49 places them: Russia in Eastern Europe (Europe), Türkiye and Israel in Western Asia
//   (Asia). Taiwan and Hong Kong in Eastern Asia. North America (003) includes Northern America (021), Central
//   America (013) and the Caribbean (029), so Mexico is in North America and Latin America. Northern America is a
//   separate, narrower grouping. "South America" is the M49 sub-region; "Latin America" is M49 Latin America and the
//   Caribbean.
// - The European Union is a separate grouping: the 27 member states
//   (https://european-union.europa.eu/principles-countries-history/eu-countries_en). The United Kingdom, Norway,
//   Switzerland, Andorra and Russia are in Europe and not in the EU. A coverage stated only as "Europe" is Europe, not
//   the EU.
// - Which recorded field counts, kept distinct and shown with each result:
//   company country (index tag hq), deployment country (index tag site), a provider's stated service coverage
//   (Integrators SERVICE COVERAGE, read with the atlas rules of server/src/integrators/catalogue.js) and a report
//   finding's geography field. A company's country never stands for a deployment site or a provider's coverage.
// - A row with several recorded countries matches every region they belong to; an unknown or unrecorded country
//   matches none.

import { norm } from './normalize.js';
import { tagsOf as integratorTagsOf, TERRITORIES } from '../integrators/catalogue.js';

export const GEO_SOURCES = Object.freeze({
  m49: 'https://unstats.un.org/unsd/methodology/m49/',
  eu: 'https://european-union.europa.eu/principles-countries-history/eu-countries_en',
});

// Every country of the search vocabulary (server/src/search/vocabulary.js slugs) with its M49 region, sub-region and EU
// membership. A test fails if a vocabulary country has no entry here.
export const COUNTRY_GEO = Object.freeze({
  united_states: ['americas', 'north_america', 'northern_america'], canada: ['americas', 'north_america', 'northern_america'],
  brazil: ['americas', 'south_america', 'latin_america'], uruguay: ['americas', 'south_america', 'latin_america'],
  cyprus: ['asia', 'eu'], // UN M49 Western Asia, EU member.
  czechia: ['europe', 'eu'],
  united_kingdom: ['europe'], switzerland: ['europe'], norway: ['europe'], russia: ['europe'],
  germany: ['europe', 'eu'], france: ['europe', 'eu'], sweden: ['europe', 'eu'], finland: ['europe', 'eu'], italy: ['europe', 'eu'],
  spain: ['europe', 'eu'], poland: ['europe', 'eu'], netherlands: ['europe', 'eu'], hungary: ['europe', 'eu'], luxembourg: ['europe', 'eu'],
  denmark: ['europe', 'eu'], austria: ['europe', 'eu'], belgium: ['europe', 'eu'], portugal: ['europe', 'eu'], ireland: ['europe', 'eu'],
  malta: ['europe', 'eu'],
  china: ['asia'], japan: ['asia'], south_korea: ['asia'], taiwan: ['asia'], hong_kong: ['asia'], singapore: ['asia'],
  vietnam: ['asia'], india: ['asia'], malaysia: ['asia'], indonesia: ['asia'], israel: ['asia'], turkiye: ['asia'], united_arab_emirates: ['asia'],
  australia: ['oceania'], south_africa: ['africa'], tunisia: ['africa'],
});

// Integrators service-coverage territories (server/src/integrators/catalogue.js TERRITORIES) to regions. A stated
// broad region counts for that region only ("Europe (stated)" is Europe, not the EU); worldwide and not established
// count for none. A test fails if a territory has no entry here.
export const TERRITORY_GEO = Object.freeze({
  spain: ['europe', 'eu'], portugal: ['europe', 'eu'], andorra: ['europe'], france: ['europe', 'eu'], germany: ['europe', 'eu'],
  finland: ['europe', 'eu'], poland: ['europe', 'eu'], romania: ['europe', 'eu'], europe: ['europe'], italy: ['europe', 'eu'],
  'united-kingdom': ['europe'], ireland: ['europe', 'eu'], netherlands: ['europe', 'eu'], belgium: ['europe', 'eu'],
  switzerland: ['europe'], austria: ['europe', 'eu'], czechia: ['europe', 'eu'], sweden: ['europe', 'eu'], denmark: ['europe', 'eu'],
  norway: ['europe'], 'united-states': ['americas', 'north_america', 'northern_america'], canada: ['americas', 'north_america', 'northern_america'],
  mexico: ['americas', 'north_america', 'latin_america'], 'north-america': ['americas', 'north_america'], china: ['asia'], 'south-korea': ['asia'],
  singapore: ['asia'], japan: ['asia'], australia: ['oceania'], 'new-zealand': ['oceania'], worldwide: [], 'not-established': [],
});

export const REGIONS = Object.freeze({
  europe: 'Europe',
  eu: 'European Union',
  asia: 'Asia',
  africa: 'Africa',
  oceania: 'Oceania',
  americas: 'Americas',
  north_america: 'North America',
  northern_america: 'Northern America',
  south_america: 'South America',
  latin_america: 'Latin America and the Caribbean',
});

// Query words and phrases (normalised) for each region, English and Spanish. Phrases are matched before words, so
// "European Union" is the EU and "América del Norte" is North America.
const ALIAS_LIST = [
  ['eu', ['european union', 'union europea', 'eu', 'ue', 'eu27', 'eu 27', 'ue27', 'ue 27']],
  ['north_america', ['north america', 'north american', 'north americans', 'norteamerica', 'america del norte', 'norteamericano', 'norteamericana', 'norteamericanos', 'norteamericanas']],
  ['northern_america', ['northern america']],
  ['south_america', ['south america', 'south american', 'sudamerica', 'suramerica', 'america del sur', 'sudamericano', 'sudamericana', 'sudamericanos', 'sudamericanas']],
  ['latin_america', ['latin america', 'latinoamerica', 'america latina', 'latam']],
  ['europe', ['europe', 'europa', 'european', 'europeo', 'europea', 'europeos', 'europeas']],
  ['asia', ['asia', 'asian', 'asiatico', 'asiatica', 'asiaticos', 'asiaticas']],
  ['africa', ['africa', 'african', 'africano', 'africana', 'africanos', 'africanas']],
  ['oceania', ['oceania']],
  ['americas', ['americas', 'america']],
];
export const GEO_ALIASES = new Map(ALIAS_LIST.flatMap(([region, words]) => words.map((w) => [norm(w), region])));

export const countriesIn = (region) => Object.entries(COUNTRY_GEO).filter(([, rs]) => rs.includes(region)).map(([c]) => c);
export const territoriesIn = (region) => Object.entries(TERRITORY_GEO).filter(([, rs]) => rs.includes(region)).map(([t]) => t);

// SQL condition over the index tags for one region: a company or deployment country of the region. Slugs come from
// the fixed tables above (checked against a strict pattern), so they are inlined instead of bound: a region can name
// dozens of countries and D1 binds at most 100 parameters per statement.
export function regionTagSql(region, integratorRowIds = []) {
  const slug = /^[a-z_]+$/;
  const parts = countriesIn(region).filter((c) => slug.test(c)).flatMap((c) => [`instr(tags, '|hq:${c}|') > 0`, `instr(tags, '|site:${c}|') > 0`]);
  const ids = integratorRowIds.map(String).filter((id) => /^[A-Za-z0-9_-]+$/.test(id));
  if (ids.length) parts.push(`(dataset = 'integrators' AND CAST(row_id AS TEXT) IN (${ids.map((id) => `'${id}'`).join(', ')}))`);
  return parts.length ? `(${parts.join(' OR ')})` : '(0)';
}

// Territories an Integrators row states in SERVICE COVERAGE, with the atlas rules (never its headquarters).
export const integratorTerritories = (data) => integratorTagsOf(data ?? {}).territories.filter((t) => TERRITORY_GEO[t]);
export const integratorInRegion = (data, region) => integratorTerritories(data).some((t) => TERRITORY_GEO[t].includes(region));

// A report finding's geography field: countries (countryWords: [normalised name, vocabulary slug]) and stated regions it
// names, as whole words. "Global" names none.
export function reportRegions(geography, countryWords) {
  const text = ` ${norm(geography)} `;
  const out = new Set();
  for (const [word, slug] of countryWords) if (text.includes(` ${word} `)) for (const r of COUNTRY_GEO[slug] ?? []) out.add(r);
  for (const [alias, region] of GEO_ALIASES) if (text.includes(` ${alias} `)) out.add(region);
  if (out.has('northern_america')) out.add('north_america');
  if (out.has('north_america') || out.has('south_america') || out.has('latin_america')) out.add('americas');
  return [...out];
}

// Why a document matched a region, from the same recorded fields: shown with each result.
export function geoReasons(doc, region, { data = null, tagLabel }) {
  const reasons = [];
  const regionLabel = REGIONS[region];
  for (const t of String(doc.tags ?? '').split('|')) {
    const [facet, slug] = t.split(':');
    if ((facet === 'hq' || facet === 'site') && (COUNTRY_GEO[slug] ?? []).includes(region)) reasons.push({ basis: facet === 'hq' ? 'Company country' : 'Deployment country', value: tagLabel(t), region: regionLabel });
  }
  if (doc.dataset === 'integrators' && data) {
    for (const t of integratorTerritories(data)) if (TERRITORY_GEO[t].includes(region)) reasons.push({ basis: 'Service coverage (as stated by the provider)', value: TERRITORIES.find((x) => x.id === t)?.label ?? t, region: regionLabel });
  }
  if (doc.dataset === 'reports' && data?.geography) reasons.push({ basis: 'Report geography', value: String(data.geography), region: regionLabel });
  return reasons;
}
