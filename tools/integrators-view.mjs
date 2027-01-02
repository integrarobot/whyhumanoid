// Integrators (Javier, 24 Nov 2026): the static HTML of /integrators/ and of the integrator profile on each provider's
// company page, from the public snapshot data/integrators/atlas.json (tools/export-integrators.mjs). Free in full.
// Every page is complete without JavaScript; assets/integrators.js only filters what is already there.
//
// Rules the pages keep: a value the sources do not establish is shown as the sheet states it, never filled; a service
// offered is not a project delivered; a headquarters is not a service territory; CA3 and the records whose humanoid
// scope is unconfirmed are listed and labelled, never counted as humanoid providers; a shared project is one project.

import { priorResearchCase, renderResearch } from './integrator-research.mjs';
import { intelligenceBoard, intelligenceProfile, searchTerms, signals, teamSummary, accountsSummary, validateIntelligence } from './integrator-intelligence.mjs';
import { readFileSync } from 'node:fs';
import { renderIntegratorDecision } from './integrator-decision-view.mjs';
import { renderIntegratorSelection } from './integrator-selection-view.mjs';

const root = new URL('../', import.meta.url);
export const readIntegratorsAtlas = () => JSON.parse(readFileSync(new URL('data/integrators/atlas.json', root), 'utf8'));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const ext = (u, label) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(label ?? host(u))}</a>`;
const lower = (s) => String(s ?? '').toLowerCase();

export const providerAnchor = (id) => `p-${id.replace(/^int_/, '').replace(/_/g, '-')}`;
const labelOf = (list, id) => list.find((x) => x.id === id)?.label ?? id;

// A cell as the sheet states it; a statement that the sources do not establish it is marked as unknown.
function cellHtml(p, field) {
  const v = p.fields[field];
  if (v === null || v === undefined || String(v).trim() === '') return '<span class="na">Not recorded</span>';
  const body = esc(v).replace(/\n/g, '<br>');
  return p.unknown.includes(field) ? `<span class="na" title="Not established in the reviewed sources">${body}</span>` : body;
}

const STATUS_BADGE = { humanoid: '', exception: 'Specialist exception · not counted', unconfirmed: 'Humanoid scope unconfirmed · not counted', general: 'General robotics · no humanoid scope established' };
const badge = (p) => (STATUS_BADGE[p.status] ? `<span class="ip-badge ip-${esc(p.status)}">${esc(STATUS_BADGE[p.status])}</span>` : '');
const tagList = (ids, vocab, cls = '') => (ids.length ? `<ul class="ip-tags ${cls}">${ids.map((id) => `<li>${esc(labelOf(vocab, id))}</li>`).join('')}</ul>` : '');

function sortProviders(atlas) {
  const byName = (a, b) => a.display_name.localeCompare(b.display_name);
  return {
    counted: atlas.providers.filter((p) => p.status === 'humanoid').sort(byName),
    general: atlas.providers.filter((p) => p.status === 'general').sort(byName),
    others: atlas.providers.filter((p) => p.status !== 'humanoid' && p.status !== 'general').sort((a, b) => (a.status === b.status ? byName(a, b) : a.status === 'exception' ? -1 : 1)),
  };
}

// Tags added by the linked evidence (1 Dec 2026); absent in an atlas built before it.
const ev = (p) => ({ tasks: p.tags.tasks ?? [], tasksPlanned: p.tags.tasks_planned ?? [], tasksOffered: p.tags.tasks_offered ?? [], deliveryDocumented: p.tags.delivery_documented ?? [], priceKinds: p.tags.price_kinds ?? [], delivery: p.tags.delivery ?? [], capTerr: p.tags.capability_territories ?? [], capPlat: p.tags.capability_platforms ?? [], regions: p.tags.regions ?? [], caps: p.capabilities ?? [] });
const uniq = (...l) => [...new Set(l.flat())];
const vocabOf = (atlas, key) => atlas.vocab[key] ?? [];

// ---- project evidence filters (23 Dec 2026): the country and stage of each project dossier, as the dossier states
// them. A project site is where documented work took place; it is never read as service coverage or a headquarters.
// A provider matches the two filters only when one and the same dossier has both the country and the stage.
const COUNTRY_KEEP = new Set(['bosnia and herzegovina', 'trinidad and tobago', 'antigua and barbuda', 'saint kitts and nevis', 'sao tome and principe', 'são tomé and príncipe', 'saint vincent and the grenadines']);
export const countrySlug = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
// The countries a dossier names; none when the dossier marks its country unknown or states that it is not published.
export function dossierCountries(d) {
  if (!d || (d.unknown ?? []).includes('country')) return [];
  const raw = String(d.country ?? '').trim();
  if (!raw || /^(?:not\s|unknown\b|undisclosed\b|n\/a$)/i.test(raw)) return [];
  const parts = COUNTRY_KEEP.has(raw.toLowerCase()) ? [raw] : raw.split(/\s*(?:,|;|\/|&|\band\b)\s*/i);
  const out = new Map();
  for (const label of parts.map((x) => x.trim()).filter(Boolean)) {
    const id = countrySlug(label);
    if (id && !out.has(id)) out.set(id, { id, label });
  }
  return [...out.values()];
}
// Reviewed search projection only. Exact evidence guards invalidate stale associations.
// Each row holds the original country and site, then explicit [country, location] pairs.
// Unreviewed dossiers remain searchable by project country and stage.
const reviewedSites = new Map([
  ["novares-sesena",["Spain","Seseña plant, after first trials at the R&D centre in Lens, France",["Spain","Seseña plant"]]],
  ["vodafone-duisburg",["Germany","Vodafone Germany's warehouse, Duisburg",["Germany","Vodafone Germany's warehouse, Duisburg"]]],
  ["orano-hoxo",["France","Orano Melox Ecole des Métiers, Gard",["France","Orano Melox Ecole des Métiers, Gard"]]],
  ["asahi-kasei",["Japan","Moriyama Works, Production Technology Development Center",["Japan","Moriyama Works, Production Technology Development Center"]]],
  ["jal-ground-service",["Japan","Haneda Airport, Tokyo",["Japan","Haneda Airport, Tokyo"]]],
  ["proj_agibot_asd_retail",["China","100 retail stores; Wenling, Shanghai and Wuxi named",["China","Wenling"],["China","Shanghai"],["China","Wuxi"]]],
  ["proj_agibot_chimelong_zhuhai",["China","Chimelong Spaceship Park, Zhuhai",["China","Chimelong Spaceship Park, Zhuhai"]]],
  ["proj_agibot_huatian_nanjing",["China","Chip-testing workshop, Nanjing plant",["China","Chip-testing workshop, Nanjing plant"]]],
  ["proj_agibot_jcet_shanghai",["China","JCET Shanghai Automotive plant, Lin-gang",["China","JCET Shanghai Automotive plant, Lin-gang"]]],
  ["proj_agibot_longcheer_nanchang",["China","Nanchang manufacturing centre, Jiangxi",["China","Nanchang manufacturing centre, Jiangxi"]]],
  ["proj_agility_schaeffler_cheraw",["United States","Auto-parts plant, Cheraw, South Carolina",["United States","Auto-parts plant, Cheraw, South Carolina"]]],
  ["proj_apptronik_mercedes_kitting",["Hungary and Germany","Production lines in Kecskemét, Hungary and Sindelfingen, Germany",["Hungary","Kecskemét"],["Germany","Sindelfingen"]]],
  ["proj_asylon_robins_digit",["United States","Warner Robins Air Logistics Complex, Robins Air Force Base, Georgia",["United States","Warner Robins Air Logistics Complex, Robins Air Force Base, Georgia"]]],
  ["proj_bmw_figure_03_sequencing",["United States","Plant Spartanburg, assembly and logistics hall, South Carolina",["United States","Plant Spartanburg, assembly and logistics hall, South Carolina"]]],
  ["proj_bmw_figure_spartanburg",["United States","Spartanburg, South Carolina",["United States","Spartanburg, South Carolina"]]],
  ["proj_bravo_cartif",["Spain","CARTIF technology centre, Castilla y León; exact laboratory not stated",["Spain","CARTIF technology centre, Castilla y León"]]],
  ["proj_dart_wallia_devday_g1",["Belgium","Palais des Congrès de Mons",["Belgium","Palais des Congrès de Mons"]]],
  ["proj_dobot_rtj",["Japan","Robot Technology Japan exhibition, Aichi Sky Expo, Aichi Prefecture",["Japan","Robot Technology Japan exhibition, Aichi Sky Expo, Aichi Prefecture"]]],
  ["proj_figure_catalyst_reno",["United States","Distribution Logistics Center, Reno, Nevada",["United States","Distribution Logistics Center, Reno, Nevada"]]],
  ["proj_gxo_agility_flowery_branch",["United States","SPANX facility, Flowery Branch, Georgia",["United States","SPANX facility, Flowery Branch, Georgia"]]],
  ["proj_huawei_shanghai_training",["China","Shanghai innovation-centre programme",["China","Shanghai innovation-centre programme"]]],
  ["proj_humatrix_web_summit_2026",["Portugal","MEO Arena opening and Web Summit exhibition stand, Lisbon",["Portugal","MEO Arena opening and Web Summit exhibition stand, Lisbon"]]],
  ["proj_id_logistics_terra",["Germany","Griesheim and Löhne",["Germany","Griesheim"],["Germany","Löhne"]]],
  ["proj_intbot_otonomus",["United States","Otonomus Hotel, near Russell Road and Decatur Boulevard, Las Vegas",["United States","Otonomus Hotel, near Russell Road and Decatur Boulevard, Las Vegas"]]],
  ["proj_intbot_sjc_airport",["United States","Terminal B, near Gate 24, San José, California",["United States","Terminal B, near Gate 24, San José, California"]]],
  ["proj_isoftstone_shanghai_uni",["China","Shanghai education exhibition",["China","Shanghai education exhibition"]]],
  ["proj_leju_zhaofeng_hangzhou",["China","Intelligent workshop, Xiaoshan, Hangzhou",["China","Intelligent workshop, Xiaoshan, Hangzhou"]]],
  ["proj_pia_joyson_safety",["China","Joyson factory in Ningbo, Zhejiang, according to AGIBOT in a press report; PIA does not name the site",["China","Joyson factory in Ningbo, Zhejiang"]]],
  ["proj_pia_siemens_amberg",["Germany","Amberg relay manufacturing line",["Germany","Amberg relay manufacturing line"]]],
  ["proj_robotera_china_post",["China","11 hubs in Guangzhou, Shenzhen, Dongguan, Jiangmen, Shantou, Shanwei, Jieyang and Heyuan; pilot at the Guangzhou Postal District Center",["China","Guangzhou Postal District Center"],["China","Shenzhen"],["China","Dongguan"],["China","Jiangmen"],["China","Shantou"],["China","Shanwei"],["China","Jieyang"],["China","Heyuan"]]],
  ["proj_robotera_china_post_hangzhou",["China","Hangzhou Postal District Center",["China","Hangzhou Postal District Center"]]],
  ["proj_tekio_aragon_play",["Spain","Palacio de Congresos, Zaragoza",["Spain","Palacio de Congresos, Zaragoza"]]],
  ["proj_terra_rossmann_burgwedel",["Germany","Rossmann logistics, Burgwedel",["Germany","Rossmann logistics, Burgwedel"]]],
  ["proj_tompkins_lt_apparel_greensboro",["United States","Distribution centre, Greensboro, North Carolina",["United States","Distribution centre, Greensboro, North Carolina"]]],
  ["proj_ubtech_dongfeng_liuzhou",["China","Vehicle production facilities, Liuzhou",["China","Vehicle production facilities, Liuzhou"]]],
  ["proj_ubtech_foxconn_zhengzhou",["China","New-energy vehicle R&D centre, Zhengzhou",["China","New-energy vehicle R&D centre, Zhengzhou"]]],
  ["proj_ubtech_loxxess_bor",["Czech Republic","Bor facility",["Czech Republic","Bor facility"]]],
  ["proj_vandri_hotel_bled_rose",["Slovenia","Hotel lobby, Bled",["Slovenia","Hotel lobby, Bled"]]],
  ["proj_vandri_unido_vienna",["Austria","Vienna International Centre",["Austria","Vienna International Centre"]]],
  ["proj_wehumanoid_pfizer_freiburg_g2_demo",["Germany","Pfizer AI Experience Day, Freiburg; exact building or line not disclosed",["Germany","Pfizer AI Experience Day, Freiburg"]]],
  ["proj_x_square_wuhan",["China","Wuhan distribution centre",["China","Wuhan distribution centre"]]],
]);

export function projectSites({ id, dossier: d }) {
  const row = reviewedSites.get(id);
  if (!row || !d || d.unknown?.includes('site') || row[0] !== d.country || row[1] !== d.site) return [];
  const countries = dossierCountries(d);
  return row.slice(2)
    .filter(([country, place]) => countries.some(c => c.label === country) && d.site.includes(place))
    .map(([country, place]) => [countrySlug(country), place]);
}

export const providerDossiers = (p, atlas) => atlas.projects.filter((pr) => pr.dossier && (p.projects ?? []).includes(pr.id));
// One token per dossier and country, `<country>~<stage>`; a dossier without a published country keeps `~<stage>`, so the
// stage filter alone still finds it and the country filter never does.
export function projectTokens(p, atlas) {
  return uniq(providerDossiers(p, atlas).flatMap((pr) => {
    const stage = pr.dossier.stage ?? '';
    const cs = dossierCountries(pr.dossier).map((c) => c.id);
    return (cs.length ? cs : ['']).map((c) => `${c}~${stage}`);
  }));
}
// The same rule the page script applies (assets/integrators.js): both filters hold for one dossier.
export const tokensMatch = (tokens, country, stage) => tokens.some((t) => { const [c, s] = t.split('~'); return (!country || c === country) && (!stage || s === stage); });
const dataAttrs = (p, atlas) => {
  const g = atlas.groups.find((x) => x.id === p.group);
  const e = ev(p);
  const text = [searchTerms(p.id), p.display_name, p.name, ...Object.values(p.fields), g?.label, ...p.tags.platforms.map((t) => labelOf(atlas.vocab.platforms, t)), ...p.tags.territories.map((t) => labelOf(atlas.vocab.territories, t)),
    ...[...e.tasks, ...e.tasksPlanned, ...e.tasksOffered].map((t) => labelOf(vocabOf(atlas, 'tasks'), t)), ...e.delivery.map((t) => labelOf(vocabOf(atlas, 'delivery'), t)), ...e.caps.flatMap((c) => [c.service, c.task, c.statement, c.platform, c.service_territory, c.interfaces])].join(' ');
  const territories = uniq(p.tags.territories.filter((t) => !(t === 'not-established' && e.capTerr.length)), e.capTerr, e.regions);
  return `data-id="${esc(p.id)}" data-status="${esc(p.status)}" data-group="${esc(p.group)}" data-intel="${esc(signals(p.id))}" data-roles="${esc(p.tags.roles.join(' '))}" data-services="${esc(uniq(p.tags.services, e.caps.flatMap((c) => c.services ?? [])).join(' '))}" data-platforms="${esc(uniq(p.tags.platforms, e.capPlat).join(' '))}" data-sectors="${esc(p.tags.sectors.join(' '))}" data-territories="${esc(territories.join(' '))}" data-tasks="${esc(uniq(e.tasks, e.tasksPlanned, e.tasksOffered).join(' '))}" data-delivery="${esc(e.delivery.join(' '))}" data-pjs="${esc(projectTokens(p, atlas).join(' '))}" data-sites="${esc(JSON.stringify(providerDossiers(p, atlas).map(pr => [dossierCountries(pr.dossier).map(c => c.id).join(' '), pr.dossier.stage, projectSites(pr)])))}" data-q="${esc(lower(text).replace(/\s+/g, ' '))}"`;
};

// ---- overview: compact bar lists, every number written out (the bars only repeat it)
function bars(items, total, { cls = '', note = '' } = {}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return `<ul class="ib ${cls}">${items.map((i) => `<li${i.muted ? ' class="muted"' : ''}><span class="ib-l">${esc(i.label)}</span><span class="ib-t" aria-hidden="true"><span style="width:${((i.count / max) * 100).toFixed(1)}%"></span></span><span class="ib-n">${i.count}<span class="sr"> of ${total}</span></span></li>`).join('')}</ul>${note ? `<p class="fine-n">${note}</p>` : ''}`;
}
// One sentence for every place that counts projects, from the merged atlas: reviewed records plus linked dossiers, a
// shared project once, each dossier with its stage and who reports it. No corroboration is implied by a count.
function projectCountSentence(atlas) {
  const n = atlas.counts;
  const total = n.named_projects ?? atlas.projects.length;
  const reviewed = n.reviewed_projects ?? total;
  const linked = n.linked_projects ?? 0;
  const overlap = atlas.projects.filter((p) => p.type !== 'linked' && p.dossier).length;
  const stages = (n.dossier_stages ?? []).filter((x) => x.count).map((x) => `${x.count} ${lower(x.label)}${x.count === 1 ? '' : x.id === 'deployment' ? 's' : x.id === 'announced' ? '' : 's'}`);
  return `${total} named projects and collaborations, each listed once even when providers share it: ${reviewed} from our reviewed reading${linked ? ` and ${linked} project dossier${linked === 1 ? '' : 's'} from linked sources (${stages.join(', ')}), each with its stage and who reports it` : ''}.${overlap ? ` ${overlap} project${overlap === 1 ? ' appears' : 's appear'} in both sets and ${overlap === 1 ? 'is' : 'are'} counted once.` : ''}`;
}
// Prices are of different kinds and are never compared.
function pricingSentence(atlas) {
  const kinds = (atlas.counts.price_kinds ?? []).filter((k) => k.count);
  const n = atlas.counts.priced ?? 0;
  if (!n) return 'No record publishes a humanoid project price.';
  return `${n} record${n === 1 ? '' : 's'} publish${n === 1 ? 'es' : ''} a price, of different kinds (${kinds.map((k) => lower(k.label)).join(', ')}); the amounts are not comparable with each other. Each profile gives the price as stated, with its scope.`;
}
function overview(atlas) {
  const n = atlas.counts;
  const st = Object.fromEntries(atlas.statuses.map((s) => [s.id, s]));
  const groups = atlas.groups.filter((g) => g.status !== 'general').map((g) => ({ label: g.label, count: g.count, muted: g.status !== 'humanoid' }));
  const sorted = (list) => [...list].filter((x) => x.count > 0).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const unitreeAny = n.platforms.find((x) => x.id === 'unitree');
  const platforms = sorted(n.platforms.filter((x) => x.id !== 'unitree' && x.id !== 'none'));
  const none = n.platforms.find((x) => x.id === 'none');
  const terr = sorted(n.territories.filter((x) => x.id !== 'not-established'));
  const terrNone = n.territories.find((x) => x.id === 'not-established');
  const coverage = atlas.coverage.map((c) => `<li><span class="ib-l">${esc(c.label)}</span><span class="ib-t ib-split" aria-hidden="true"><span style="width:${((c.established / n.providers) * 100).toFixed(1)}%"></span></span><span class="ib-n">${c.established}<span class="sr"> of ${n.providers} state it; ${c.unknown} say not established</span></span></li>`).join('');
  return `<section class="atlas-sec" id="overview" aria-labelledby="overview-h">
<div class="sec-h"><h2 id="overview-h">Overview</h2><p>Of ${atlas.providers.length} directory providers, ${atlas.providers.filter(p => p.tags.roles.includes('integration')).length} explicitly list integration as a role. The directory also covers other services. Roles, platforms and territory count the ${n.humanoid} humanoid-specific providers only; the evidence chart and the coverage chart count every record.${n.general ? ` General robotics providers (${n.general.providers}) are listed in the directory and left out of every figure here.` : ''}</p></div>
<div class="ov-grid">
<div class="panel ov"><div class="panel-h"><p class="eyebrow">All ${n.providers} records</p><h3>What the evidence is</h3></div>${bars(groups, n.providers, { note: `Kinds of evidence, not a ranking. ${st.exception.count} requested specialist exception and ${st.unconfirmed.count} records with unconfirmed humanoid scope are shown in grey and are not humanoid providers.` })}</div>
<div class="panel ov"><div class="panel-h"><p class="eyebrow">${n.humanoid} humanoid-specific providers</p><h3>Roles</h3></div>${bars(sorted(n.roles), n.humanoid, { note: 'From the Roles cell. A provider can hold several roles.' })}</div>
<div class="panel ov"><div class="panel-h"><p class="eyebrow">${n.humanoid} humanoid-specific providers</p><h3>Platforms named</h3></div>${bars(platforms, n.humanoid, { note: `${unitreeAny.count} name Unitree robots (any model); ${none.count} name no humanoid platform. Named is not integrated: the platform cell says when a model is only referenced, listed or conditional.` })}</div>
<div class="panel ov"><div class="panel-h"><p class="eyebrow">${n.humanoid} humanoid-specific providers</p><h3>Service territory stated</h3></div>${bars(terr, n.humanoid, { note: `Places named in the Service coverage cell, never taken from a headquarters. ${terrNone.count} state no territory.` })}</div>
${n.capabilities || n.linked_projects ? `<div class="panel ov"><div class="panel-h"><p class="eyebrow">${n.humanoid} humanoid-specific providers</p><h3>Tasks documented</h3></div>${bars(sorted(n.tasks ?? []), n.humanoid, { note: 'Tasks in demonstrations, trials, pilots or deployments, or in statements beyond an offer. Announced or planned work and offers are not counted here; each profile lists them apart.' })}</div>
<div class="panel ov"><div class="panel-h"><p class="eyebrow">${n.humanoid} humanoid-specific providers</p><h3>Delivery role stated</h3></div>${bars(sorted(n.delivery ?? []), n.humanoid, { note: 'Lead integration, OEM-led delivery or specialist, as linked sources and offers state it. Integration by a provider whose Roles cell states OEM-led is OEM-led delivery.' })}</div>` : ''}
<div class="panel ov ov-wide"><div class="panel-h"><p class="eyebrow">All ${n.providers} records</p><h3>What the sources establish</h3></div><ul class="ib">${coverage}</ul><p class="fine-n">Filled bar: records whose cell states something; the rest say “not established”, “not stated” or “not published” in the reviewed sources. ${pricingSentence(atlas)}</p></div>
</div>
</section>`;
}

// ---- directory with filters
function filterForm(atlas) {
  const all = atlas.providers;
  const has = (p, key, id) => {
    const e = ev(p);
    if (key === 'tasks') return e.tasks.includes(id) || e.tasksPlanned.includes(id) || e.tasksOffered.includes(id);
    if (key === 'delivery') return e.delivery.includes(id);
    if (key === 'regions') return e.regions.includes(id);
    if (key === 'territories') return (id === 'not-established' ? p.tags.territories.includes(id) && !e.capTerr.length : p.tags.territories.includes(id) || e.capTerr.includes(id));
    if (key === 'platforms') return p.tags.platforms.includes(id) || e.capPlat.includes(id);
    if (key === 'services') return p.tags.services.includes(id) || e.caps.some((c) => (c.services ?? []).includes(id));
    return p.tags[key].includes(id);
  };
  const opt = (key, vocab) => vocab.map((v) => ({ ...v, n: all.filter((p) => has(p, key, v.id)).length })).filter((v) => v.n > 0).map((v) => `<option value="${esc(v.id)}">${esc(v.label)} (${v.n})</option>`).join('');
  const groupOpts = atlas.groups.filter((g) => g.count > 0).map((g) => `<option value="${esc(g.id)}">${esc(g.label)} (${g.count})</option>`).join('');
  const sel = (id, label, options) => `<label class="if-f" for="if-${id}"><span>${esc(label)}</span><select id="if-${id}" name="${id}"><option value="">Any</option>${options}</select></label>`;
  const regionOpts = opt('regions', vocabOf(atlas, 'regions'));
  const territoryOpts = regionOpts ? `<optgroup label="Regions (a country of the region, or the region, named by a source)">${regionOpts}</optgroup><optgroup label="Places named">${opt('territories', atlas.vocab.territories)}</optgroup>` : opt('territories', atlas.vocab.territories);
  const taskOpts = opt('tasks', vocabOf(atlas, 'tasks'));
  const deliveryOpts = opt('delivery', vocabOf(atlas, 'delivery'));
  return `<form class="if" id="if" role="search" aria-label="Filter providers" hidden>
<label class="if-f if-q" for="if-q"><span>Search</span><input id="if-q" name="q" type="search" autocomplete="off" placeholder="Company, person, customer, task, platform, service, place"></label>
${sel('role', 'Role', opt('roles', atlas.vocab.roles))}
${sel('service', 'Service', opt('services', atlas.vocab.services))}
${taskOpts ? sel('task', 'Task (documented, announced or offered)', taskOpts) : ''}
${deliveryOpts ? sel('delivery', 'Delivery role stated: lead, OEM-led or specialist', deliveryOpts) : ''}
${sel('platform', 'Platform or robot', opt('platforms', atlas.vocab.platforms))}
${sel('sector', 'Sector', opt('sectors', atlas.vocab.sectors))}
${sel('territory', 'Service territory stated', territoryOpts)}
${sel('evidence', 'Evidence', groupOpts)}
<label class="if-f" for="if-intel"><span>People and experience</span><select id="if-intel" name="insight"><option value="">All providers</option><option value="people">Named people</option><option value="founder">Founders</option><option value="leadership">Management</option><option value="team">Team and contributors</option><option value="operator">Operator publications</option><option value="testimonial">Provider-selected testimonials</option><option value="user">User interviews</option><option value="external">Third-party store reviews</option></select></label>
${projectFilterFieldset(atlas)}
<label class="if-c"><input type="checkbox" id="if-counted" name="counted" value="1"> Humanoid-specific providers only</label>
<button type="button" class="if-clear" id="if-clear">Clear filters</button>
</form>
<p class="if-count" id="if-count" aria-live="polite">${all.length} providers</p>`;
}
// Counts are providers with at least one dossier in that country or at that stage.
export function projectFilterOptions(atlas) {
  const countries = new Map();
  const stages = new Map();
  for (const p of atlas.providers) {
    for (const pr of providerDossiers(p, atlas)) {
      for (const c of dossierCountries(pr.dossier)) {
        if (!countries.has(c.id)) countries.set(c.id, { id: c.id, label: c.label, ids: new Set() });
        countries.get(c.id).ids.add(p.id);
      }
      const s = pr.dossier.stage;
      if (s) { if (!stages.has(s)) stages.set(s, new Set()); stages.get(s).add(p.id); }
    }
  }
  const order = (atlas.vocab.evidence?.project_stages ?? []).map((x) => x.id);
  return {
    countries: [...countries.values()].map((c) => ({ id: c.id, label: c.label, n: c.ids.size })).sort((a, b) => a.label.localeCompare(b.label)),
    stages: [...stages].map(([id, ids]) => ({ id, label: projStageLabel(atlas, id), n: ids.size })).sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)),
  };
}
function projectFilterFieldset(atlas) {
  const { countries, stages } = projectFilterOptions(atlas);
  if (!countries.length && !stages.length) return '';
  const opts = (list) => list.map((v) => `<option value="${esc(v.id)}">${esc(v.label)} (${v.n})</option>`).join('');
  const sel = (id, label, list) => `<label class="if-f" for="if-${id}"><span>${esc(label)}</span><select id="if-${id}" name="${id}" aria-describedby="if-pj-help"><option value="">Any</option>${opts(list)}</select></label>`;
  return `<fieldset class="if-pj"><legend>Named project work</legend>
<div class="if-pj-g">
${sel('pcountry', 'Project site country', countries)}
<label class="if-f" for="if-psite"><span>City, state or site</span><input id="if-psite" name="psite" type="search" placeholder="e.g. Nevada" aria-describedby="if-pj-help"></label>
${sel('pstage', 'Project stage', stages)}
<p class="if-pj-n" id="if-pj-help">All three filters apply to the same project. Check service coverage separately. Site search uses reviewed locations only.</p>
</div>
</fieldset>`;
}
// Shown by the page script only while a project filter is set: the dossiers that match, each linked to its project.
function projectMatchBlock(p, atlas) {
  const ds = providerDossiers(p, atlas);
  if (!ds.length) return '';
  const items = ds.map((pr) => {
    const d = pr.dossier;
    const cs = dossierCountries(d);
    const role = pr.providers.find((x) => x.id === p.id)?.role ?? d.participants.find((x) => x.provider_id === p.id)?.role ?? '';
    return `<li data-pc="${esc(cs.map((c) => c.id).join(' '))}" data-ps="${esc(d.stage ?? '')}"><a href="#project-${esc(pr.id)}">${esc(pr.name)}</a>
<span class="ip-pjm-m"><span><b>Project site</b> ${d.site && !d.unknown?.includes('site') ? esc(d.site) + ' · ' : ''}${cs.length ? esc(d.country) : NA('Country not published')}</span><span><b>Stage</b> ${esc(projStageLabel(atlas, d.stage))}</span>${role ? `<span><b>Role</b> ${esc(role)}</span>` : ''}</span></li>`;
  }).join('');
  return `<div class="ip-pjm" data-pjm hidden>
<p class="ip-pjm-h">Matching projects</p>
<ul>${items}</ul>
<p class="ip-pjm-n">Confirm current local support and availability with the provider.</p>
</div>`;
}
function card(p, atlas, companyPath) {
  const g = atlas.groups.find((x) => x.id === p.group);
  const path = companyPath(p.id);
  return `<li class="ip" id="${esc(providerAnchor(p.id))}" ${dataAttrs(p, atlas)}>
<div class="ip-h"><h3>${path ? `<a href="${esc(path)}">${esc(p.display_name)}</a>` : esc(p.display_name)}</h3>${badge(p)}</div>
${p.fields.canonical_name !== p.display_name ? `<p class="ip-cn">${esc(p.fields.canonical_name)}</p>` : ''}
<p class="ip-ev"><span class="ip-g ip-g-${esc(p.status)}">${esc(g?.label ?? '')}</span> <span class="ip-st">${esc(p.fields.evidence_stage)}</span></p>
<p class="ip-d">${esc(p.fields.description)}</p>
<dl class="ip-kv">
<dt>Roles</dt><dd>${cellHtml(p, 'roles')}</dd>
<dt>Platforms</dt><dd>${cellHtml(p, 'humanoid_platforms')}</dd>
<dt>Service coverage</dt><dd>${cellHtml(p, 'service_coverage')}</dd>
<dt>Named project</dt><dd>${cellHtml(p, 'humanoid_project')}</dd>
${ev(p).delivery.length ? `<dt>Delivery role stated</dt><dd>${esc(ev(p).delivery.map((d) => labelOf(vocabOf(atlas, 'delivery'), d)).join(', '))}</dd>` : ''}
${ev(p).tasks.length ? `<dt>Tasks documented</dt><dd>${esc(ev(p).tasks.map((t) => labelOf(vocabOf(atlas, 'tasks'), t)).join(', '))}</dd>` : ''}
${ev(p).tasksPlanned.length ? `<dt>Tasks announced or planned</dt><dd>${esc(ev(p).tasksPlanned.map((t) => labelOf(vocabOf(atlas, 'tasks'), t)).join(', '))}</dd>` : ''}
${ev(p).tasksOffered.length ? `<dt>Tasks offered</dt><dd>${esc(ev(p).tasksOffered.map((t) => labelOf(vocabOf(atlas, 'tasks'), t)).join(', '))}</dd>` : ''}
</dl>
${projectMatchBlock(p, atlas)}
<label class="ip-cmp" hidden><input type="checkbox" class="ip-cmp-in" value="${esc(p.id)}" data-name="${esc(p.display_name)}" aria-describedby="cmp-help"> Compare<span class="sr"> ${esc(p.display_name)}</span></label>
<p class="ip-links">${path ? `<a href="${esc(path)}">Full profile</a>` : ''}${ext(p.url, 'Website ↗')}<span class="dim">${p.sources.length} source${p.sources.length === 1 ? '' : 's'} · reviewed ${esc(p.fields.reviewed_at)}</span></p>
</li>`;
}
function directory(atlas, companyPath) {
  const { counted, others, general } = sortProviders(atlas);
  return `<section class="atlas-sec" id="directory" aria-labelledby="directory-h">
<div class="sec-h"><h2 id="directory-h">Directory</h2><p>Every provider we track, with its evidence stage, roles, platforms, stated service coverage and named project as recorded. Each has a full profile with services, software, support, delivery, limitations and sources.</p></div>
${filterForm(atlas)}
<div class="cmp-tray" id="cmp-tray" hidden>
<p id="cmp-help" class="cmp-help">Tick up to three providers to compare them criterion by criterion.</p>
<p id="cmp-status" class="cmp-status" role="status" aria-live="polite"></p>
<ul id="cmp-chosen" class="cmp-chosen" aria-label="Providers selected for comparison"></ul>
<p class="cmp-actions"><a href="#compare-selected" id="cmp-go" class="cmp-go">Compare selected</a><button type="button" id="cmp-clear" class="if-clear">Clear comparison</button></p>
</div>
${intelligenceBoard(atlas,companyPath,providerDossiers,references,STATUS_BADGE)}
<div id="if-lists">
<h3 class="ip-lh" data-list="counted">Humanoid-specific providers <span class="dim">(${counted.length})</span></h3>
<ul class="ips" data-list="counted">${counted.map((p) => card(p, atlas, companyPath)).join('')}</ul>
<h3 class="ip-lh" data-list="others">Listed, not counted as humanoid providers <span class="dim">(${others.length})</span></h3>
<p class="ip-note" data-list="others">CA3 is a specialist exception included at the editor’s request: provider-reported simulated tests only, no humanoid validation and no completed humanoid integration. Bumerania, Amerevo and RH Bots are earlier records kept for continuity; the reviewed sources do not establish humanoid work.</p>
<ul class="ips" data-list="others">${others.map((p) => card(p, atlas, companyPath)).join('')}</ul>${general.length ? `
<h3 class="ip-lh" data-list="general">General robotics providers <span class="dim">(${general.length})</span></h3>
<p class="ip-note" data-list="general">Integrators, manufacturers, distributors and specialists that work with other robots. The reviewed sources establish no humanoid work, and nothing here suggests it. The Roles line says which kind of provider each one is.</p>
<ul class="ips" data-list="general">${general.map((p) => card(p, atlas, companyPath)).join('')}</ul>` : ''}
</div>
<div class="empty" id="if-empty" hidden><p>No provider matches these filters.</p><button type="button" class="if-clear" data-clear>Clear filters</button></div>
</section>`;
}


// ---- linked evidence: shared pieces for the category page, the comparison and the profiles (1 Dec 2026)
const stageLabel = (atlas, id) => labelOf(atlas.vocab.evidence?.evidence_stages ?? [], id);
const projStageLabel = (atlas, id) => labelOf(atlas.vocab.evidence?.project_stages ?? [], id);
const TASK_STATUS_TEXT = { documented: 'documented', planned: 'announced or planned, not yet done', offered: 'offered only' };
const kindLabel = (atlas, k) => (k ? labelOf(vocabOf(atlas, 'delivery'), k) : null);
const priceNote = (atlas, p) => (ev(p).priceKinds.length ? `<p class="dim">Price kind: ${esc(ev(p).priceKinds.map((k) => labelOf(vocabOf(atlas, 'price_kinds'), k)).join(', '))}. Prices of different kinds (assessment, event, kit, subscription, integration fee) are not comparable.</p>` : '');
const taskLabels = (atlas, ids) => ids.map((t) => labelOf(vocabOf(atlas, 'tasks'), t)).join(', ');
const NA = (t = 'Not established in the linked sources') => `<span class="na">${esc(t)}</span>`;
const srcLink = (src) => `${ext(src.url, host(src.url))} <span class="dim">(${esc(src.locator)})</span>`;

// One capability statement, with its source, locator, check date and limitations next to the claim.
function capabilityHtml(c, atlas) {
  const kv = [
    ['Delivery', `${c.delivery ? esc(c.delivery) : NA('Not stated by this source')}${c.delivery_kind ? ` <span class="dim">(read as ${esc(kindLabel(atlas, c.delivery_kind))}${c.delivery_kind_basis ? `: ${esc(c.delivery_kind_basis)}` : ''})</span>` : ''}`],
    ['Task', c.task ? `${esc(c.task)}${c.tasks.length ? ` <span class="dim">(${esc(taskLabels(atlas, c.tasks))}; ${esc(TASK_STATUS_TEXT[c.task_status] ?? '')})</span>` : ''}` : NA('Not stated by this source')],
    ['Platform', c.platform ? esc(c.platform) : NA('Not stated by this source')],
    ['Territory stated', c.service_territory ? `${esc(c.service_territory)} <span class="dim">(as this source states it; not a verified service territory)</span>` : NA('Not stated by this source')],
    ['Interfaces', c.interfaces ? esc(c.interfaces) : NA('Not stated by this source')],
    ['Support', c.support ? esc(c.support) : NA('Not stated by this source')],
    ['Limitations', esc(c.limitations)],
    ['Source', `${srcLink(c.source)} · checked ${esc(c.checked_at)}`],
  ];
  return `<li class="cap" id="${esc(c.id.replace(/_/g, '-'))}"><p class="cap-h"><span class="ip-g ip-g-ev">${esc(stageLabel(atlas, c.evidence_stage))}</span> ${esc(c.statement)}</p><dl class="ip-kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl></li>`;
}

// A project dossier: who took part and in what role, customer and site where public, stage, dates, results and
// conditions as the sources state them, what is not published, and every source with its locator.
function dossierHtml(d, atlas, plink) {
  const nf = (f, label) => (d[f] && !d.unknown?.includes(f) ? esc(d[f]).replace(/\n/g, '<br>') : d[f] ? NA(d[f]) : NA(`${label} not published`));
  const reported = (d.reported ?? []).filter((r, i, a) => a.findIndex((y) => y.provider_id === r.provider_id && y.evidence_stage === r.evidence_stage) === i);
  return `<dl class="ip-kv pj-dossier">
<dt>Stage</dt><dd>${esc(projStageLabel(atlas, d.stage))}</dd>
<dt>Reported by</dt><dd>${reported.length ? reported.map((r) => `${esc(stageLabel(atlas, r.evidence_stage))} (${plink(r.provider_id)})`).join('; ') : NA('No linked statement says who reports it; read the sources')}</dd>
<dt>Participants</dt><dd>${d.participants.map((x) => `${plink(x.provider_id)}: ${esc(x.role)}${x.kind ? ` <span class="dim">(read as ${esc(kindLabel(atlas, x.kind))}${x.kind_basis && x.kind_basis !== 'Read from the source’s words' ? `: ${esc(x.kind_basis)}` : ''})</span>` : ''}`).join('<br>')}</dd>
<dt>Customer</dt><dd>${nf('customer', 'Customer')}</dd>
<dt>Site</dt><dd>${nf('site', 'Site')}</dd>
<dt>Country</dt><dd>${nf('country', 'Country')}</dd>
<dt>Task</dt><dd>${nf('task', 'Task')}</dd>
<dt>Platforms</dt><dd>${nf('platforms', 'Platform')}</dd>
<dt>Dates</dt><dd>${nf('dates', 'Date')}</dd>
<dt>Results</dt><dd>${nf('results', 'Results')}</dd>
<dt>Conditions</dt><dd>${nf('conditions', 'Conditions')}</dd>
<dt>Limitations</dt><dd>${esc(d.limitations)}</dd>
<dt>Sources</dt><dd>${d.sources.every((x) => x.locator === d.sources[0].locator) && d.sources.length > 1 ? `${d.sources.map((x) => ext(x.url, host(x.url))).join('<br>')} <span class="dim">(${esc(d.sources[0].locator)})</span>` : d.sources.map(srcLink).join('<br>')} <span class="dim">· checked ${esc(d.checked_at)}</span></dd>
</dl>`;
}

// ---- side-by-side comparison of up to three providers chosen by the reader. One row per criterion with the evidence
// and the unknowns of each provider; no score, no ranking, no total. The cells are rendered here, in <template>
// elements, so the comparison shows exactly what the profiles show; assets/integrators.js only assembles them.
export const COMPARE_CRITERIA = Object.freeze([
  { id: 'evidence', label: 'Evidence', hint: 'Kind of evidence and stage as recorded' },
  { id: 'people', label: 'People', hint: 'Roles at the source date. Confirm the delivery team.' },
  { id: 'accounts', label: 'Public experience', hint: 'Operator accounts, interviews and selected testimonials. Separate from verified reviews.' },
  { id: 'delivery', label: 'Delivery role', hint: 'Lead integration, OEM-led delivery or specialist, from linked sources' },
  { id: 'services', label: 'Services', hint: 'Stated in the catalogue; statements from linked sources' },
  { id: 'tasks', label: 'Tasks documented', hint: 'From capability statements and project dossiers' },
  { id: 'platforms', label: 'Platforms', hint: 'Named is not integrated' },
  { id: 'territory', label: 'Service territory', hint: 'As stated; a headquarters is not coverage' },
  { id: 'projects', label: 'Named projects', hint: 'Each project once, with this provider’s role' },
  { id: 'interfaces', label: 'Software and interfaces', hint: 'Software stack and stated interfaces' },
  { id: 'support', label: 'Support', hint: 'As stated' },
  { id: 'pricing', label: 'Pricing', hint: 'As published' },
  { id: 'limitations', label: 'Limitations', hint: 'From the record' },
  { id: 'sources', label: 'Sources', hint: 'Count and review dates' },
]);
function compareCells(p, atlas, companyPath) {
  const e = ev(p);
  const g = atlas.groups.find((x) => x.id === p.group);
  const name = (id) => atlas.providers.find((x) => x.id === id)?.display_name ?? id;
  const plink = (id) => (companyPath(id) ? `<a href="${esc(companyPath(id))}">${esc(name(id))}</a>` : esc(name(id)));
  const capsBy = (pred) => e.caps.filter(pred);
  // The same words in several statements are shown once, with every source that states them.
  const grouped = (list, field, skip = '') => {
    const by = new Map();
    for (const c of list) {
      const t = String(c[field] ?? '').trim();
      if (!t || t === String(skip).trim()) continue;
      by.set(t, [...new Set([...(by.get(t) ?? []), c.source.url])]);
    }
    return [...by].map(([t, urls]) => `<br>${esc(t)} <span class="dim">(${urls.map((u) => ext(u, host(u))).join(', ')})</span>`).join('');
  };
  const capRefs = (list) => list.map((c) => `${esc(c.service)} <span class="dim">(${esc(stageLabel(atlas, c.evidence_stage))}; ${ext(c.source.url, host(c.source.url))})</span>`).join('<br>');
  const projs = atlas.projects.filter((pr) => p.projects.includes(pr.id));
  const cells = {
    people: teamSummary(p.id),
    accounts: accountsSummary(p.id),
    evidence: `<b>${esc(g?.label ?? '')}</b>${p.status !== 'humanoid' ? ` <span class="dim">(${esc(STATUS_BADGE[p.status])})</span>` : ''}<br>${esc(p.fields.evidence_stage)}`,
    delivery: e.delivery.length
      ? `Stated: ${esc(e.delivery.map((d) => labelOf(vocabOf(atlas, 'delivery'), d)).join(', '))}<br>${e.deliveryDocumented.length ? `In done project work: ${esc(e.deliveryDocumented.map((d) => labelOf(vocabOf(atlas, 'delivery'), d)).join(', '))}` : NA('Not documented in done project work')}${/\boem[- ]led\b/i.test(p.fields.roles) ? `<br><span class="dim">Roles cell: “${esc(p.fields.roles)}”. Integration by an OEM is read as OEM-led delivery, not an independent system integrator.</span>` : ''}${capsBy((c) => c.delivery_kind).length ? `<br>${capsBy((c) => c.delivery_kind).map((c) => `${esc(c.service === 'Service scope' ? c.delivery : c.service)} <span class="dim">(${esc(kindLabel(atlas, c.delivery_kind))}; ${esc(stageLabel(atlas, c.evidence_stage))}; ${ext(c.source.url, host(c.source.url))})</span>`).join('<br>')}` : ''}`
      : `${NA()}<br><span class="dim">Roles as recorded: ${esc(p.fields.roles)}</span>`,
    services: `${p.tags.services.length ? esc(p.tags.services.map((t) => labelOf(atlas.vocab.services, t)).join(', ')) : NA('None stated')}${e.caps.length ? `<br><span class="dim">Linked statements:</span><br>${capRefs(e.caps)}` : ''}`,
    tasks: e.tasks.length || e.tasksPlanned.length || e.tasksOffered.length ? `${e.tasks.length ? `Documented: ${esc(taskLabels(atlas, e.tasks))}` : NA('None documented')}${e.tasksPlanned.length ? `<br><span class="dim">Announced or planned, not yet done: ${esc(taskLabels(atlas, e.tasksPlanned))}</span>` : ''}${e.tasksOffered.length ? `<br><span class="dim">Offered only: ${esc(taskLabels(atlas, e.tasksOffered))}</span>` : ''}` : NA(),
    platforms: `${cellHtml(p, 'humanoid_platforms')}${e.capPlat.length ? `<br><span class="dim">In linked statements: ${esc(e.capPlat.map((t) => labelOf(atlas.vocab.platforms, t)).join(', '))}</span>` : ''}`,
    territory: `${cellHtml(p, 'service_coverage')}${grouped(e.caps, 'service_territory', p.fields.service_coverage)}`,
    projects: projs.length ? projs.map((pr) => `${esc(pr.name)} <span class="dim">(${esc(pr.dossier ? projStageLabel(atlas, pr.dossier.stage) : pr.type_label)}; ${esc(pr.providers.find((x) => x.id === p.id)?.role ?? '')}${pr.providers.length > 1 ? `; shared with ${pr.providers.filter((x) => x.id !== p.id).map((x) => plink(x.id)).join(', ')}, one project` : ''})</span>`).join('<br>') : NA('No named project recorded'),
    interfaces: `${cellHtml(p, 'software_stack')}${grouped(e.caps, 'interfaces', p.fields.software_stack)}`,
    support: `${cellHtml(p, 'support')}${grouped(e.caps, 'support', p.fields.support)}`,
    pricing: `${cellHtml(p, 'pricing')}${priceNote(atlas, p)}`,
    limitations: cellHtml(p, 'limitations'),
    sources: `${p.sources.length} catalogue source${p.sources.length === 1 ? '' : 's'}, reviewed ${esc(p.fields.reviewed_at)}${e.caps.length ? `; ${e.caps.length} linked statement${e.caps.length === 1 ? '' : 's'}, last checked ${esc(e.caps.map((c) => c.checked_at).sort().at(-1))}` : ''}${companyPath(p.id) ? `<br><a href="${esc(companyPath(p.id))}#integrator">Full profile</a>` : ''}`,
  };
  return `<template data-cmp="${esc(p.id)}" data-name="${esc(p.display_name)}" data-href="${esc(companyPath(p.id) ?? '')}">${COMPARE_CRITERIA.map((c) => `<div data-c="${c.id}">${cells[c.id]}</div>`).join('')}</template>`;
}
function compareSelected(atlas, companyPath) {
  return `<section class="atlas-sec" id="compare-selected" aria-labelledby="compare-selected-h">
<div class="sec-h"><h2 id="compare-selected-h">Compare up to three providers</h2><p>Choose providers with the Compare boxes in the directory. Each row is one criterion, with each provider’s evidence and what the sources do not establish. There is no score and no ranking: the right provider depends on the task, the site and the platform.</p></div>
<p class="cmp-empty" id="cmp-empty">Comparing needs JavaScript. Without it, every provider’s full profile shows the same criteria, and the table below shows the services each one states.</p>
<div id="cmp-out" class="cmp-out" tabindex="-1"></div>
<script type="application/json" id="cmp-criteria">${JSON.stringify(COMPARE_CRITERIA.map(({ id, label, hint }) => ({ id, label, hint }))).replace(/</g, '\\u003c')}</script>
<div hidden>${atlas.providers.map((p) => compareCells(p, atlas, companyPath)).join('')}</div>
</section>`;
}

// ---- capability comparison: services stated, one row per provider
const SHORT = { assessment: 'Assess', design: 'Design', integration: 'Integrate', software: 'Software, AI', teleoperation: 'Teleop', pilots: 'Pilots, PoC', safety: 'Safety', training: 'Training', support: 'Support', operations: 'Operated' };
function compare(atlas, companyPath) {
  const { counted, others, general } = sortProviders(atlas);
  const cols = atlas.vocab.services;
  const row = (p) => `<tr ${dataAttrs(p, atlas)}><th scope="row">${companyPath(p.id) ? `<a href="${esc(companyPath(p.id))}">${esc(p.display_name)}</a>` : esc(p.display_name)}${p.status !== 'humanoid' ? ` <span class="dim">(${p.status === 'exception' ? 'exception' : p.status === 'general' ? 'general robotics' : 'unconfirmed'})</span>` : ''}</th>${cols.map((c) => (p.tags.services.includes(c.id) ? '<td class="y"><span aria-hidden="true">●</span><span class="sr">Stated</span></td>' : '<td class="n"><span aria-hidden="true">·</span><span class="sr">Not stated</span></td>')).join('')}</tr>`;
  return `<section class="atlas-sec" id="compare" aria-labelledby="compare-h">
<div class="sec-h"><h2 id="compare-h">Services stated, all providers</h2><p>Which services each provider states, read from its Services, Support, Teleoperation and Delivery model cells. ● means the provider states it; a dot means the cells do not. Stated is not proven: the profile shows the exact words, the evidence stage and the limitations. Follows the directory filters.</p></div>
<div class="cmp-wrap" role="region" aria-labelledby="compare-cap" tabindex="0">
<table class="cmp-t"><caption id="compare-cap" class="sr">Services stated by each provider</caption>
<thead><tr><th scope="col">Provider</th>${cols.map((c) => `<th scope="col" title="${esc(c.label)}"><span aria-hidden="true">${esc(SHORT[c.id] ?? c.label)}</span><span class="sr">${esc(c.label)}</span></th>`).join('')}</tr></thead>
<tbody>${counted.map(row).join('')}</tbody>
<tbody class="cmp-others"><tr class="cmp-sep"><th scope="rowgroup" colspan="${cols.length + 1}">Listed, not counted as humanoid providers</th></tr>${others.map(row).join('')}</tbody>${general.length ? `
<tbody class="cmp-others"><tr class="cmp-sep"><th scope="rowgroup" colspan="${cols.length + 1}">General robotics providers, no humanoid scope established</th></tr>${general.map(row).join('')}</tbody>` : ''}
</table></div>
</section>`;
}

// ---- named projects: one row per project, a shared project once
function projects(atlas, companyPath, casePath) {
  function caseLink(pr) {
    const url = pr.deployment_case ? casePath(pr.deployment_case) : priorResearchCase(pr.dossier?.evidence_id, casePath);
    if (!url) return '';
    const label = pr.deployment_case ? 'The same pilot in Deployments' : 'Existing deployment record';
    return `<dt>Deployment case</dt><dd><a href="${esc(url)}">${label}</a></dd>`;
  }
  const name = (id) => atlas.providers.find((p) => p.id === id)?.display_name ?? id;
  const link = (id) => (companyPath(id) ? `<a href="${esc(companyPath(id))}">${esc(name(id))}</a>` : esc(name(id)));
  const items = atlas.projects.map((pr) => `<li class="pj" id="project-${esc(pr.id)}">
<p class="eyebrow">${esc(pr.type_label)}${pr.scope === 'general' ? ' · other robots, not a humanoid project' : ''}</p>
<h3>${esc(pr.name)}</h3>
${pr.summary ? `<p>${esc(pr.summary)}</p>` : ''}
<dl class="ip-kv"><dt>${pr.providers.length > 1 ? 'Providers and roles' : 'Provider and role'}</dt><dd>${pr.providers.map((x) => `${link(x.id)}: ${esc(x.role)}`).join('<br>')}</dd>
${pr.results.length ? `<dt>Figures as each source reports them</dt><dd>${pr.results.map((r) => `${esc(r.text)} <span class="dim">(${esc(name(r.id))} record)</span>`).join('<br>')}${pr.results_note ? `<br><span class="dim">${esc(pr.results_note)}</span>` : ''}</dd>` : ''}
${caseLink(pr)}</dl>
${pr.dossier ? `<details class="pj-d"><summary>Project dossier: participants, site, stage, results and sources</summary>${dossierHtml(pr.dossier, atlas, link)}</details>` : ''}
</li>`).join('');
  const n = atlas.counts;
  return `<section class="atlas-sec" id="projects" aria-labelledby="projects-h">
<div class="sec-h"><h2 id="projects-h">Named projects and collaborations</h2><p>${projectCountSentence(atlas)}${n.general?.projects ? ` ${n.general.projects} more by general robotics providers ${n.general.projects === 1 ? 'is' : 'are'} listed below, labelled and not in that count.` : ''} Pilot and proof-of-concept results are not production results.</p></div>
<ul class="pjs">${items}</ul>
</section>`;
}

function method(atlas) {
  return `<section class="atlas-sec" id="method" aria-labelledby="method-h">
<div class="sec-h"><h2 id="method-h">How to read this</h2></div>
<ul class="fine">
<li><b>Source.</b> Our research on integrators: ${atlas.source.rows} providers, ${atlas.source.columns} fields each, reviewed ${esc([...new Set(atlas.providers.map((p) => p.fields.reviewed_at))].join(', '))}. Values appear as the sources state them; nothing is filled in or recalculated. Data as of ${esc(String(atlas.snapshot ?? '').slice(0, 10))}.</li>
<li><b>Claims, not verified results.</b> Most records are provider or partner statements. Each profile shows its verification note and limitations next to the claims, with its sources.</li>
<li><b>Who counts.</b> ${atlas.counts.humanoid} providers show explicit humanoid work or a humanoid offering. That is not ${atlas.counts.humanoid} validated production integrators: the evidence chart shows what kind of evidence each record has. CA3 (requested specialist exception, simulated tests only) and three historical records with unconfirmed humanoid scope are listed but never counted.${atlas.counts.general ? ` ${atlas.counts.general.providers} general robotics providers are listed apart: other robots, no humanoid work established, and left out of the humanoid figures and of the totals on this page.` : ''}</li>
<li><b>Evidence groups.</b> ${atlas.groups.map((g) => `${esc(g.label)}: ${esc(g.explanation)}`).join(' ')} Each provider’s group cites a phrase of its own Evidence stage cell.</li>
<li><b>Tags.</b> Roles, services, platforms, sectors and service territory are read from the cells with fixed word lists. A term outside the lists is not tagged, and the full cell is always shown. Service territory comes only from the Service coverage cell, never from a headquarters or a project location.</li>
<li><b>Offered is not delivered.</b> A service in the Services cell is an offer. A delivered project appears only under Named project and in the projects list, with its evidence stage.</li>
<li><b>Linked evidence.</b> ${atlas.counts.capabilities ? `${atlas.counts.capabilities} capability statements and ${atlas.counts.linked_projects} project dossiers` : 'Capability statements and project dossiers'} come from two public tabs of our research, each with its source, the page or section it comes from and the date we checked it. A capability is what one source says: offered, documented by the provider, by a partner or by the customer. It is not verified performance and not a verified service territory.</li>
<li><b>Lead, OEM-led or specialist.</b> Lead integration means the provider leads the work at the customer site; OEM-led delivery means the robot maker or its programme delivers; a specialist does one part (software, safety, data, training or support) and complements a lead. Read from the sources’ words with a fixed vocabulary; when the provider’s Roles cell states OEM-led, integration work is read as OEM-led delivery, never as an independent system integrator. “Stated” includes offers and announced work; profiles also say what is documented in done project work.</li>
<li><b>Tasks.</b> Documented: in a demonstration, trial, pilot or deployment, or in a statement beyond an offer. Announced or planned: tied to an announced project, whoever reports it; not yet done. Offered: named only in an offer. The source’s evidence stage is always shown as recorded.</li>
<li><b>Regions.</b> Europe, the United States and China appear only when a source names a country of the region or the region itself. A headquarters, “North America” or “worldwide” never places a provider in one of them, and a regional statement is not coverage of a given country.</li>
<li><b>Project site and stage.</b> Each matching project must meet all selected project filters. Site search uses the published site description. A local project, an office and a current service commitment are separate facts. Check the stage and the provider’s role before requesting a reference.</li>
<li><b>Comparing providers.</b> The side-by-side comparison shows each criterion with its evidence and its unknowns. There is no score, no ranking and no total, and no provider is best in general.</li>
<li><b>Contact.</b> Through each provider’s public website. whyhumanoid publishes no personal contact details.</li>
<li><b>Free.</b> The whole category, every profile and every source are free, with no account.</li>
</ul>
</section>`;
}

export function renderIntegratorsCategory(atlas, { companyPath, casePath, index, total, badgeHtml }) {
  const n = atlas.counts;
  const st = Object.fromEntries(atlas.statuses.map((s) => [s.id, s]));
  return `<div class="atlas integrators">
<header class="atlas-head">
<p class="kicker">Category ${index} of ${total}${badgeHtml}</p>
<h1>Integrators</h1>
<p class="lede">Who can deliver humanoid integration, software, training and support, on which platforms, in which territory and with what evidence. Every provider with its sources and limitations.</p>
<dl class="atlas-counts">
<div><dt>Providers listed</dt><dd>${n.providers}</dd></div>
<div><dt>Humanoid-specific</dt><dd>${n.humanoid}</dd></div>${n.general ? `
<div><dt>General robotics, listed apart</dt><dd>${n.general.providers}</dd></div>` : ''}
<div><dt>Named projects and collaborations</dt><dd>${n.named_projects ?? atlas.projects.length}</dd></div>
<div><dt>Publish a price</dt><dd>${n.priced ?? atlas.coverage.find((c) => c.field === 'pricing').established}<small> of ${n.providers}</small></dd></div>
</dl>
<p class="ip-companies"><a href="/companies/?role=integrator">Browse integrators in Companies</a>, beside robot and component makers.</p>
<p class="ip-caveat"><b>${n.humanoid} providers show explicit humanoid work or a humanoid offering, not ${n.humanoid} validated production integrators.</b> In the reviewed evidence grouping of providers, ${atlas.groups.find((g) => g.id === 'corroborated_project').count} are grouped as “${esc(atlas.groups.find((g) => g.id === 'corroborated_project').label)}”; the rest rely on provider-reported projects, partnerships, technical work or offerings. ${projectCountSentence(atlas)} CA3 (${esc(st.exception.label.toLowerCase())}) and ${st.unconfirmed.count} records with unconfirmed humanoid scope are listed and labelled, not counted.</p>
<nav class="views" aria-label="Sections"><a href="#intelligence" hidden id="ii-nav">Project intelligence</a><a href="#directory">Directory</a><a href="#project-research">Research under review</a><a href="#compare-selected">Compare up to three</a><a href="#decision-framework">Choose an integrator</a><a href="#integrator-selection">Prepare a shortlist</a><a href="#compare">Services stated</a><a href="#projects">Named projects</a><a href="#overview">Overview</a><a href="#method">How to read this</a></nav>
</header>
${directory(atlas, companyPath)}
${compareSelected(atlas, companyPath)}
${renderIntegratorDecision()}
${renderIntegratorSelection()}
${compare(atlas, companyPath)}
${projects(atlas, companyPath, casePath)}
${renderResearch(atlas)}
${overview(atlas)}
${method(atlas)}
</div>`;
}

// ---- profile on the provider's company page
const PROFILE_BLOCKS = [
  ['Who they are', ['canonical_name', 'roles', 'evidenced_location', 'service_coverage']],
  ['What they deliver', ['services', 'humanoid_platforms', 'sectors', 'software_stack', 'teleoperation_and_data', 'support', 'delivery_model', 'pricing']],
  ['Humanoid evidence', ['humanoid_claim_status', 'evidence_stage', 'humanoid_project', 'verification', 'limitations']],
  ['Record', ['catalog_status', 'selection_basis', 'source_dates', 'reviewed_at', 'provider_id']],
];


// Public editorial material only. No client submissions, verification or rating fields.
const referenceKinds = { participant: 'Participant accounts', collaboration: 'Partner-confirmed collaboration' };
const dateOK = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
export function checkReferences(records, providers) {
  const contexts = new Set(), links = new Set();
  const require = (ok) => { if (!ok) throw new Error('Invalid public integrator reference'); };
  const exact = (x, keys) => require(Object.keys(x).sort().join() === keys.split(' ').sort().join());
  const present = (s) => typeof s === 'string' && s.trim().length > 0;
  for (const r of records) {
    exact(r, 'provider context kind title checked status limit sources');
    require(providers.some((p) => p.id === r.provider) && Object.hasOwn(referenceKinds, r.kind));
    require(r.status === 'source checked' && dateOK(r.checked) && present(r.title) && present(r.limit));
    const key = r.provider + '/' + r.context;
    require(/^[a-z0-9-]+$/.test(r.context) && !contexts.has(key));
    contexts.add(key);
    require(Array.isArray(r.sources) && r.sources.length);
    for (const s of r.sources) {
      exact(s, 'url author relationship published summary');
      require([s.author, s.relationship, s.summary].every(present));
      require(s.published === null || (dateOK(s.published) && s.published <= r.checked));
      const url = new URL(s.url);
      require(url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.search && !url.hash);
      const post = url.pathname.match(/^\/posts\/[^/]+-activity-(\d+)-[\w-]+\/?$/);
      const linkedin = url.hostname === 'es.linkedin.com' && post;
      require(linkedin || (url.hostname === 'www.ecija.com' && /^\/actualidad-insights\/[a-z0-9-]+\/$/.test(url.pathname)));
      const id = linkedin ? post[1] : url.href;
      require(!links.has(id));
      links.add(id);
    }
  }
  return records;
}
validateIntelligence(JSON.parse(readFileSync(new URL('./integrator-intelligence.json', import.meta.url))), new Set(readIntegratorsAtlas().providers.map(p=>p.id)));
const references = checkReferences(JSON.parse(readFileSync(new URL('./integrator-references.json', import.meta.url))), readIntegratorsAtlas().providers);
function publicExperience(provider, dossiers) {
  const refs = references.filter((r) => r.provider === provider);
  const date = (d) => `<time datetime="${esc(d)}">${esc(d)}</time>`;
  return `<section aria-labelledby="public-references">
<h3 id="public-references">Public references</h3>
${provider === 'int_bravo' && ['proj_bravo_cartif', 'proj_bravo_aker_openarm'].every((id) => dossiers.some((d) => d.id === id)) ? '<p><strong>Provider accounts</strong> · Bravo describes the <a href="#dossiers">CARTIF and AKER trials</a>. The linked accounts do not include an independent assessment of Bravo’s work by either organisation.</p>' : ''}
${refs.length ? refs.map((r) => `<article aria-labelledby="ref-${esc(r.context)}">
<h4 id="ref-${esc(r.context)}">${esc(r.title)}</h4>
<p class="dim">${esc(referenceKinds[r.kind])} · Sources checked ${date(r.checked)}</p>
<dl class="kv">${r.sources.map((s) => `<dt>${esc(s.author)}<br><span class="dim">${esc(s.relationship)}</span></dt>
<dd>${esc(s.summary)}<br>${ext(s.url, s.author + (s.published ? (r.kind === 'collaboration' ? ' · agreement announcement' : ' · original post') : ' · follow-up report'))} ${s.published ? date(s.published) : '· Publication date uncertain'}</dd>`).join('\n')}</dl>
<p class="note">${esc(r.limit)}</p></article>`).join('\n') : '<p>No participant or partner accounts have been added to this section yet.</p>'}
</section>
<section aria-labelledby="client-reviews"><h3 id="client-reviews">Verified client reviews</h3>
<p class="key">No verified client reviews are published here yet. Public references and provider reports do not count as client reviews.</p></section>`;
}

export function renderIntegratorProfile(p, atlas, { companyPath, casePath, robotPath, makerPath, assessmentHtml = '' }) {
  const label = (f) => atlas.vocab.fields.find((x) => x.id === f)?.label ?? f;
  const g = atlas.groups.find((x) => x.id === p.group);
  const st = atlas.statuses.find((s) => s.id === p.status);
  const extra = {
    roles: tagList(p.tags.roles, atlas.vocab.roles),
    service_coverage: p.tags.territories[0] === 'not-established' ? '' : `<p class="dim">Territory stated: ${esc(p.tags.territories.map((t) => labelOf(atlas.vocab.territories, t)).join(', '))}. A headquarters or project location is not a service territory.</p>`,
    services: tagList(p.tags.services, atlas.vocab.services),
    humanoid_platforms: [
      p.links.robots.length ? `<p class="dim">Robot pages: ${p.links.robots.map((r) => (robotPath(r.id) ? `<a href="${esc(robotPath(r.id))}">${esc(r.name)}</a>` : esc(r.name))).join(', ')}</p>` : '',
      p.links.makers.length ? `<p class="dim">Maker pages: ${p.links.makers.map((m) => (makerPath(m) ? `<a href="${esc(makerPath(m))}">${esc(m)}</a>` : esc(m))).join(', ')}</p>` : '',
    ].join(''),
    sectors: tagList(p.tags.sectors, atlas.vocab.sectors),
    pricing: priceNote(atlas, p),
  };
  const blocks = PROFILE_BLOCKS.map(([h, fields]) => `<h3>${esc(h)}</h3><dl class="kv">${fields.map((f) => `<dt>${esc(label(f))}</dt><dd>${cellHtml(p, f)}${extra[f] ?? ''}</dd>`).join('')}</dl>`).join('');
  const projs = atlas.projects.filter((pr) => p.projects.includes(pr.id));
  const others = (pr) => pr.providers.filter((x) => x.id !== p.id);
  const pname = (id) => atlas.providers.find((x) => x.id === id)?.display_name ?? id;
  const projHtml = projs.length ? `<h3>Named projects and collaborations</h3><ul class="links">${projs.map((pr) => `<li><a href="/integrators/#project-${esc(pr.id)}">${esc(pr.name)}</a> <span class="dim">${esc(pr.type_label)}; role: ${esc(pr.providers.find((x) => x.id === p.id).role)}${others(pr).length ? `; shared with ${others(pr).map((x) => (companyPath(x.id) ? `<a href="${esc(companyPath(x.id))}">${esc(pname(x.id))}</a>` : esc(pname(x.id)))).join(', ')}, one project` : ''}${pr.deployment_case && casePath(pr.deployment_case) ? `; <a href="${esc(casePath(pr.deployment_case))}">deployment case</a>` : ''}</span></li>`).join('')}</ul>` : '';
  const e = ev(p);
  const plink = (id) => (companyPath(id) ? `<a href="${esc(companyPath(id))}">${esc(pname(id))}</a>` : esc(pname(id)));
  const byService = [...new Set(e.caps.map((c) => c.service))].sort((a, b) => (a === 'Service scope' ? -1 : b === 'Service scope' ? 1 : 0));
  const capHtml = e.caps.length ? `<h3 id="capabilities">Capabilities from linked sources</h3>
<p class="dim">${e.caps.length} statement${e.caps.length === 1 ? '' : 's'}, each from one source with its locator and check date. Offered is not delivered; a statement is not verified performance or a verified service territory.${e.delivery.length ? ` Delivery role stated: ${esc(e.delivery.map((d) => labelOf(vocabOf(atlas, 'delivery'), d)).join(', '))}${e.deliveryDocumented.length ? ` (in done project work: ${esc(e.deliveryDocumented.map((d) => labelOf(vocabOf(atlas, 'delivery'), d)).join(', '))})` : ' (none in done project work)'}.` : ''}${e.tasks.length ? ` Tasks documented: ${esc(taskLabels(atlas, e.tasks))}.` : ''}${e.tasksPlanned.length ? ` Tasks announced or planned, not yet done: ${esc(taskLabels(atlas, e.tasksPlanned))}.` : ''}${e.tasksOffered.length ? ` Tasks offered only: ${esc(taskLabels(atlas, e.tasksOffered))}.` : ''}</p>
${byService.map((sv) => `<h4>${esc(sv)}</h4><ul class="caps">${e.caps.filter((c) => c.service === sv).map((c) => capabilityHtml(c, atlas)).join('')}</ul>`).join('')}` : '';
  const dossiers = projs.filter((pr) => pr.dossier);
  const dossierBlock = dossiers.length ? `<h3 id="dossiers">Project dossiers</h3>${dossiers.map((pr) => `<h4>${esc(pr.name)}</h4>${dossierHtml(pr.dossier, atlas, plink)}`).join('')}` : '';
  const sw = p.links.software ? `<p class="key">Also in <a href="/software/">Software</a> as ${esc(p.links.software.name)} (${ext(p.links.software.url)}): the same organisation in another category, not a second provider.</p>` : '';
  return `<section class="ip-profile" id="integrator" aria-labelledby="integrator-h">
<h2 id="integrator-h">Integrator profile</h2>
<p class="ip-ev"><span class="ip-g ip-g-${esc(p.status)}">${esc(st.label)}</span> <span class="ip-g ip-g-${esc(p.status)}">${esc(g?.label ?? '')}</span></p>
<p class="note">${p.status === 'humanoid' ? `${esc(st.note)} ` : ''}${esc(g?.explanation ?? '')}${p.status !== 'humanoid' ? ` ${esc(st.note)}` : ''} Evidence stage as recorded: “${esc(p.fields.evidence_stage)}”.</p>
<p>${esc(p.fields.description)}</p>
${intelligenceProfile(p.id)}
${blocks}
${[capHtml, projHtml, dossierBlock, publicExperience(p.id, dossiers), assessmentHtml, sw].filter(Boolean).join('\n')}
<h3>Sources for this profile</h3>
<ul class="sources">${p.sources.map((u) => `<li>${ext(u, u)}</li>`).join('')}</ul>
<p class="key">Website: ${ext(p.url)}. Contact the provider through its public website. Values as recorded in the <a href="/integrators/">Integrators</a> category, reviewed ${esc(p.fields.reviewed_at)}; claims as stated by the sources, not independently verified. <a href="/integrators/#${esc(providerAnchor(p.id))}">Compare with other providers</a>.</p>
</section>`;
}

// ---- robot and maker pages: the providers whose platform cell names them
export function renderNamedBy(list, atlas, { companyPath, heading, intro }) {
  if (!list.length) return '';
  return `<section><h2>${esc(heading)}</h2><p>${esc(intro)}</p><ul class="links">${list.map((p) => `<li>${companyPath(p.id) ? `<a href="${esc(companyPath(p.id))}#integrator">${esc(p.display_name)}</a>` : esc(p.display_name)} <span class="dim">${esc(p.fields.humanoid_platforms)}${p.status !== 'humanoid' ? ` · ${esc(STATUS_BADGE[p.status])}` : ''}</span></li>`).join('')}</ul><p class="key">From the <a href="/integrators/">Integrators</a> category: a named platform is not a completed integration; each profile gives the evidence stage.</p></section>`;
}
