#!/usr/bin/env node
// Builds the data block of index.html from the free public catalogue (data/humanoids-catalogue.json) only:
// every customer row of the Humanoids tab with public values. No paid value and no other tab reaches the page.
//
// The page needs presentation facets (country list, mobility class, numeric height and weight, year, listing
// status, check log). They are derived here by rules from the public fields. Where the legacy pipeline made a
// curated call the rules do not reproduce, tools/humanoids-facet-overrides.json pins that value together with a
// hash of its source field; if the source field changes, the override is stale and the build fails.
//
//   node tools/build-site.mjs                    rebuild index.html and run the parity check
//   node tools/build-site.mjs --check            fail if index.html is not exactly the build of data/
//   node tools/build-site.mjs --write-overrides  record rule/legacy disagreements as overrides (review the diff)

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readLegacySnapshot } from './export-humanoids.mjs';
import { LIVE_SALES_OPEN, PLAN } from '../server/src/pricing.js';
import { pageRelations } from './relations.mjs';
import { pageLinks } from './build-pages.mjs';
import { simulatorsAtlas, remainingSoftware } from './simulators-view.mjs';
import { readSoftwareAtlas, softwareAtlasExists } from './software-view.mjs';
import { CATEGORIES, SERVICES, SUBSCRIPTION } from '../server/src/access/matrix.js';
import { BEFORE_PAYMENT, REPORTS_LIVE_OPEN } from '../server/src/orders/services.js';
import { FOOTER_CSS, renderSiteFooterNav } from './footer-view.mjs';
import { applyBrand } from './brand-view.mjs';
import { jsonLdScript, websiteNode } from './structured-data.mjs';
import { applySocialImage } from './social-view.mjs';
import { countryNames } from '../server/src/search/vocabulary.js';
import { deploymentOperationCases, renderHomeAdoption, renderHomeDeploymentOperation } from './deployments-view.mjs';
import { renderHomeBenchmarkResults } from './atlas-view.mjs';
import { publicCases } from '../server/src/public/cases.js';
import { renderEvolutionCarousel } from './evolution-view.mjs';
import { robotDisplayName, robotPresentation } from './robot-presentation.mjs';
import { heroOrder, makerHeroLinks, marketplaceListingsByRobot, purchaseShortcutLabel } from './robot-routes.mjs';
import { homeTasks } from './other-robots-view.mjs';
import { categoryIcon, taskIcon } from './icons.mjs';
import { publication, humanoidSummary } from './publication.mjs';
import { renderDailySignup } from './daily-signup-view.mjs';
import { subscriptionBenefitsHtml, SUBSCRIPTION_NOTE, reportPriceText, DIVERSIFICATION_NOTE } from './offer-view.mjs';
import { PRICE as DV_PRICE } from './diversification/offer.mjs';
const DV_PRICE_EN = DV_PRICE.display.en;
import { applyHomeLayout, homeFeatured } from './home-layout-view.mjs';

// Where the catalogue sends buyers: the premium app on the production backend. Change it here when
// premium.whyhumanoid.com is set up as a custom domain.
// The premium app on the brand's domain (17 Nov 2026), published by tools/build-app.mjs.
export const PREMIUM_APP_URL = 'https://whyhumanoid.com/app/';
// Whether new live subscriptions can be bought (server/src/pricing.js, LIVE_SALES_OPEN; open since 24 Nov 2026).
export const CHECKOUT_OPEN = LIVE_SALES_OPEN;
// Access (Javier, 24 Nov 2026): free tabs in full; Deployments and Components list every entry at its public fields.
export const OPEN_DATABASE = false;

const root = new URL('../', import.meta.url);
const OVERRIDES_FILE = new URL('tools/humanoids-facet-overrides.json', root);
const sha = (v) => createHash('sha256').update(String(v ?? '')).digest('hex').slice(0, 16);

const FACET_SOURCE = {
  lab: 'Lab',
  robot: 'Robot',
  c: 'Country',
  mob: 'Platform / mobility',
  h: 'Height (cm)',
  w: 'Weight (kg)',
  y: 'Release',
  ls: 'Stock',
  chk: 'Sources / checked',
};


function splitClauses(text) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') depth = Math.max(0, depth - 1);
    else if (text[i] === ';' && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((c) => c.trim()).filter(Boolean);
}

export const RULES = {
  lab: (v) => v ?? '',
  robot: (v) => v || 'Unnamed',
  // Country facet (27 Nov 2026): the country only, by the same reading as the search tags (server/src/search/
  // vocabulary.js), so "China (Beijing)" and "China (Shanghai)" count as China; the locality stays in the recorded
  // Country value of the record. A part that names no known country stops the build rather than becoming a country.
  c: (v) => {
    if (!v || /^(not disclosed|not found|no data|unknown)$/i.test(v)) return [];
    const unmapped = [];
    const names = countryNames(v, unmapped);
    if (unmapped.length) throw new Error(`Country "${v}": ${unmapped.map(([, k]) => k).join(', ')} is not a known country; add it to COUNTRY_LIST in server/src/search/vocabulary.js`);
    return names;
  },
  mob: (v) => {
    const t = (v ?? '').split(';')[0].toLowerCase();
    if (!t) return 'No data';
    if (/\bdiy\b/.test(t)) return 'DIY or open';
    if (/bipedal or wheeled|wheeled or bipedal/.test(t)) return 'Bipedal or wheeled';
    if (/wheel|mobile manipulat|omnidirectional/.test(t)) return 'Wheeled';
    if (/bipedal/.test(t)) return 'Bipedal';
    if (/torso|\barms?\b|manipulat|bimanual/.test(t)) return 'Torso or arms';
    if (/^(ai for|robots for space|software)/.test(t)) return 'Software or other';
    return 'No data';
  },
  h: (v) => (/^\d+(\.\d+)?$/.test(v ?? '') ? Number.parseFloat(v) : null),
  w: (v) => (/^\d+(\.\d+)?$/.test(v ?? '') ? Number.parseFloat(v) : null),
  y: (v) => {
    const m = /^((?:19|20)\d{2})\b/.exec(v ?? '');
    return m ? Number(m[1]) : null;
  },
  ls: (v) => {
    if (!v) return 'No data';
    if (/^private/i.test(v)) return 'Private';
    if (/subsidiar|acquired|owned/i.test(v)) return 'Subsidiary or acquired';
    if (/open project|non-?profit/i.test(v)) return 'Open project or non-profit';
    if (/ceased|closed|defunct/i.test(v)) return 'Closed';
    if (/^[A-Z]+:[A-Z0-9.-]+/.test(v)) return 'Listed';
    return 'No data';
  },
  chk: (v) => {
    const [first = ''] = (v ?? '').split('\n');
    const sourceUrl = (candidate) => {
      let url = candidate.replace(/\.+$/, '');
      // Remove prose wrappers while preserving balanced URL characters, such as Wikipedia_(robot).
      for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
        while (url.endsWith(close) && url.split(close).length > url.split(open).length) url = url.slice(0, -1);
      }
      return url;
    };
    const parts = first.split(' | ');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(parts[0] ?? '') ? parts[0] : null;
    const statements = parts[1] ? splitClauses(parts[1]) : [];
    const funding = statements.find((s) => /funding/i.test(s)) ?? '';
    const specs = statements.find((s) => /specification/i.test(s)) ?? '';
    return {
      date,
      statements,
      notes: String(v ?? '').split('\n').slice(1).map((line) => line.trim()).filter((line) => line && !/^https?:\/\/\S+$/.test(line)),
      website: parts[2] ?? '',
      funding: /checked/i.test(funding) ? 'checked' : /pending/i.test(funding) ? 'pending' : 'unknown',
      specs: /reviewed/i.test(specs) ? 'reviewed' : /inherited/i.test(specs) ? 'inherited' : /not published/i.test(specs) ? 'unpublished' : 'unknown',
      // Reviewed provenance may put sources beside a dated note, or separate them with pipes/semicolons.
      // Extract individual public links from the whole field instead of dropping inline sources.
      urls: [...new Set(String(v ?? '').split('\n').flatMap((line) => /^https?:\/\/\S+$/.test(line.trim())
        ? [line.trim()] : (line.match(/https?:\/\/[^\s|;,<>"']+/g) ?? [])).map(sourceUrl).filter((url) => {
        try { const u = new URL(url); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password; }
        catch { return false; }
      }))],
    };
  },
};

export function buildData(exported, overrides, access) {
  const { fields } = exported;
  const models = exported.records.map((record) => {
    const model = { id: record.id, row: record.sheet_row };
    for (const [facet, field] of Object.entries(FACET_SOURCE)) {
      const pinned = overrides[record.id]?.[facet];
      if (pinned) {
        if (pinned.source_hash !== sha(record[field])) {
          throw new Error(`Stale override: record ${record.id} facet ${facet}; "${field}" changed. Review tools/humanoids-facet-overrides.json`);
        }
        // A reviewed label quotes its evidence: the excerpt must still be in the record (PokeBot: "Wheeled", 25 Nov 2026).
        if (pinned.excerpt && !String(record[field] ?? '').includes(pinned.excerpt)) throw new Error(`Override of record ${record.id} facet ${facet}: "${field}" no longer contains "${pinned.excerpt}"`);
        // A reviewed legacy check label must not suppress the source field's appended scope notes.
        model[facet] = facet === 'chk' ? { ...pinned.value, notes: RULES.chk(record[field]).notes } : pinned.value;
      } else model[facet] = RULES[facet](record[field]);
    }
    model.f = fields.map((f) => record[f] ?? '');
    return model;
  });
  const excluded = exported.excluded.map(({ sheet_row: row, lab, robot, reason }) => ({ row, lab, robot, reason }));
  return { cols: fields, models, excluded, snapshot: exported.snapshot, ...(access ? { access } : {}) };
}

// Parity: every facet and field must equal the legacy page, except fields changed by the cleaning step and the
// public values the verified import changed since the legacy snapshot (manifest.verified_import).
const changedFields = (manifest) =>
  new Set([
    ...['stripped', 'excluded_unverified', 'rewritten'].flatMap((k) => (manifest.cleaning[k] ?? []).map((s) => `${s.id}|${s.field}`)),
    ...(manifest.verified_import?.updated ?? []).map((u) => `${u.id}|${u.field}`),
  ]);
const insertedRecords = (manifest) => new Map((manifest.verified_import?.inserted ?? []).map((i) => [i.id, i.sheet_row]));

export function parity(built, legacy, manifest, overrides = {}) {
  const cleaned = changedFields(manifest);
  const inserted = insertedRecords(manifest);
  const legacyById = new Map(legacy.models.map((m) => [m.id, m]));
  const unexpected = [];
  const expected = [];
  const movedIds = new Set((manifest.verified_import?.moved ?? []).map((m) => m.id));
  const legacyRows = [...legacy.models.filter((m) => !movedIds.has(m.id)).map((m) => m.row), ...inserted.values()].sort((a, b) => a - b);
  const builtRows = [...built.models.map((m) => m.row), ...built.excluded.map((e) => e.row)].sort((a, b) => a - b);
  if (!isDeepStrictEqual(builtRows, legacyRows)) unexpected.push('the catalogue does not hold exactly the legacy customer rows plus the verified inserts, minus the records moved out of the tab');
  for (const m of built.models) {
    const old = legacyById.get(m.id);
    if (inserted.has(m.id)) {
      if (old || inserted.get(m.id) !== m.row) unexpected.push(`inserted record ${m.id} clashes with the legacy page`);
      else expected.push(`record ${m.id} inserted by the verified import`);
      continue;
    }
    if (!old) {
      unexpected.push(`record ${m.id} not in legacy page`);
      continue;
    }
    for (const key of ['row', ...Object.keys(FACET_SOURCE)]) {
      // The legacy country facet kept localities ("China (Beijing)"); it is compared after the same normalisation.
      const before = key === 'c' && Array.isArray(old.c) ? [...new Set(old.c.flatMap((x) => countryNames(x)))] : old[key];
      // A reviewed override (with its reason) is an expected, documented difference from the legacy page.
      if (!isDeepStrictEqual(m[key], before) && overrides?.[m.id]?.[key]?.reason) { expected.push(`record ${m.id} ${key} (reviewed override)`); continue; }
      if (!isDeepStrictEqual(m[key], before)) {
        const field = FACET_SOURCE[key];
        (cleaned.has(`${m.id}|${field}`) ? expected : unexpected).push(`record ${m.id} ${key}`);
      }
    }
    built.cols.forEach((field, i) => {
      if ((m.f[i] ?? '') !== (old.f[i] ?? '')) (cleaned.has(`${m.id}|${field}`) ? expected : unexpected).push(`record ${m.id} field ${field}`);
    });
  }
  const insertedRows = new Set(inserted.values());
  for (const e of legacy.excluded.filter((x) => insertedRows.has(x.row))) {
    expected.push(`sheet row ${e.row} was excluded on the legacy page (${e.reason.split(':')[0]}) and is published by the verified import`);
  }
  const legacyExcluded = legacy.excluded.filter((e) => legacyRows.includes(e.row) && !insertedRows.has(e.row));
  if (!isDeepStrictEqual(built.excluded, legacyExcluded)) unexpected.push('excluded rows differ');
  return { unexpected, expected };
}

// The ten categories (nine confirmed plus Reports), in order, as static HTML on the home page (access matrix, 23 Nov 2026): each with
// its real address, what it holds, how many entries the public data has and whether it is free or by subscription.
// Explore by task (Javier, 1 Dec 2026): six task entries into the Other Robots results, from its public atlas
// (data/other-robots/atlas.json) only; absent until that atlas is published.
function renderExploreByTask() {
  const url = new URL('data/other-robots/atlas.json', root);
  if (!existsSync(url)) return '';
  const tasks = homeTasks(JSON.parse(readFileSync(url, 'utf8'))).filter((t) => t.models + t.cases > 0);
  return `<section class="cats-sec" id="explore-by-task" aria-labelledby="tasks-h">
      <div class="cats-head"><h2 class="h2" id="tasks-h">Explore <em>by task</em></h2><p class="lbl">Robot models, documented cases and providers for each task, with sources and limits</p></div>
      <ul class="navstrip">${tasks.map((t) => `<li><a href="${t.href}">${taskIcon(t.key, { size: 40 })}<span class="ns-t">${escHtml(t.label)}</span><span class="ns-d">${escHtml(t.text)}</span><span class="meta"><b>${t.models}</b> model${t.models === 1 ? '' : 's'} · <b>${t.cases}</b> case${t.cases === 1 ? '' : 's'}</span></a></li>`).join('')}</ul>
      <p class="lbl"><a href="/humanoids/">Compare humanoid robots</a> · <a href="/other-robots/">all Other Robots</a></p>
    </section>`;
}
const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Counts of the Robot Learning Data Atlas for the home page (category card, hero and the database panel's link).
export function dataAtlasSummary() {
  const c = JSON.parse(readFileSync(new URL('data/datasets/atlas.json', root), 'utf8')).counts;
  return { resources: c.resources, corpora: c.corpora, quantities: c.quantities, path: '/datasets/' };
}
// The two premium paths (Javier, 24 Nov 2026), first after the hero, then the ten categories. Same words and prices as
// tools/offer-view.mjs; report ordering stays disabled.
const PATHS_CSS = `<style>
.paths-sec{padding:26px 0 22px;border-top:1px solid var(--line)}
.paths-sec .cats-head{margin-bottom:14px}
.paths{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))}
.path{border:1px solid var(--amber);background:var(--ink-1) var(--panel-pattern);box-shadow:inset 0 3px 0 var(--amber);padding:18px;display:flex;flex-direction:column;gap:8px;min-width:0}
.path:hover,.path:focus-within{border-color:var(--amber-hi);background-color:var(--ink-2)}
.path h3{font-family:var(--f-serif);font-weight:400;font-size:clamp(22px,2.6vw,28px);line-height:1.15;margin:0;color:var(--bone)}
.path .pp{margin:0;font-size:15px;color:var(--bone-2)}
.path .pp b{font-family:var(--f-serif);font-weight:400;font-size:30px;color:var(--bone);margin-right:4px}
.path ul{margin:0;padding-left:18px;color:var(--bone-2);font-size:14px;display:grid;gap:4px}
.path .pn{margin:0;font-size:13px;color:var(--bone-3)}
.path .pa{margin:auto 0 0;padding-top:6px;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}
.path .soon{display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border:1px dashed var(--line-2,rgba(234,230,221,.22));font-family:var(--f-mono);font-size:12px;letter-spacing:.04em;color:var(--bone-2)}
</style>`;
// Home navigation (Javier, 1 Dec 2026): "Explore by task" is an open strip of task pictograms and "Browse the catalogue"
// an icon-led directory with hairline rows, both on the page background (tools/icons.mjs). Scoped to .navstrip and
// .navdir so no other block of the page is restyled.
const NAV_CSS = `<style>
.navstrip{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 14px}
@media (min-width:600px){.navstrip{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (min-width:1100px){.navstrip{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:0 20px}}
.navstrip li{min-width:0}
.navstrip a{display:flex;flex-direction:column;align-items:flex-start;gap:5px;height:100%;box-sizing:border-box;min-height:44px;padding:10px 2px 14px;color:var(--bone);text-decoration:none;overflow-wrap:break-word}
.navstrip .nav-ico{flex:none;width:40px;height:40px;margin-bottom:4px;color:var(--bone-2);transition:color .15s}
.navstrip .ns-t{font-weight:600;font-size:16px;line-height:1.25;text-decoration:underline 1px transparent;text-underline-offset:5px}
.navstrip .ns-d{color:var(--bone-2);font-size:var(--fs-small);line-height:1.4;flex:1}
.navstrip a:hover .nav-ico,.navstrip a:focus-visible .nav-ico,.navstrip a:hover .ns-t,.navstrip a:focus-visible .ns-t{color:var(--amber-hi);text-decoration-color:currentColor}
.navstrip a:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.navdir{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);column-gap:36px;border-top:1px solid var(--line-2)}
@media (min-width:700px){.navdir{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1100px){.navdir{grid-template-columns:repeat(3,minmax(0,1fr))}}
.navdir li{position:relative;display:grid;grid-template-columns:32px minmax(0,1fr);gap:14px;align-items:start;padding:16px 2px;border-bottom:1px solid var(--line-2);min-width:0}
.navdir .nav-ico{width:32px;height:32px;color:var(--bone-2);margin-top:1px;transition:color .15s}
.navdir .nd-b{display:flex;flex-direction:column;gap:5px;min-width:0;overflow-wrap:break-word}
.navdir a{color:var(--bone);text-decoration:none;font-weight:600;font-size:17px;line-height:1.25}
.navdir a::after{content:"";position:absolute;inset:0}
.navdir a:focus-visible{outline:none}
.navdir a:focus-visible::after{outline:2px solid var(--amber);outline-offset:-2px}
.navdir li:hover .nav-ico,.navdir li:focus-within .nav-ico,.navdir a:hover,.navdir a:focus-visible{color:var(--amber-hi)}
.navdir p{margin:0;color:var(--bone-2);font-size:14px;line-height:1.45}
.navstrip .meta,.navdir .meta{font-family:var(--f-mono);font-size:var(--fs-label);letter-spacing:var(--track-label);text-transform:uppercase;color:var(--bone-3)}
.navstrip .meta b,.navdir .meta b{color:var(--bone-2);font-weight:500}
.navdir .meta .sub{color:var(--amber)}
.navdir .meta.fresh{font-size:11.5px}
@media (max-width:599px){.navstrip a{padding:8px 0 12px;gap:4px}.navstrip .nav-ico{width:36px;height:36px;margin-bottom:2px}.navstrip .ns-t{font-size:15px}}
@media (prefers-reduced-motion:reduce){.navstrip .nav-ico,.navdir .nav-ico{transition:none}}
</style>`;
export function renderCategories(data) {
  const tabs = new Map((data.database?.tabs ?? []).map((t) => [t.id, t]));
  const reportsAtlas = JSON.parse(readFileSync(new URL('data/reports/atlas.json', root), 'utf8'));
  const count = (c) => publication().counts[c.id];
  const unit = { humanoids: `humanoid robot models${data.uncertain?.length ? ` · ${data.uncertain.length} of uncertain scope` : ''}${data.not_robots?.length ? ` · ${data.not_robots.length} software models listed apart` : ''}`, deployments: 'cases', components: 'products', integrators: 'providers', software: 'entries', simulators: 'profiles', datasets: 'data resources', benchmarks: 'benchmarks in the catalogue', investment: 'listed companies', 'other-robots': 'entries', reports: 'external report editions in the Research library · 1 Why Humanoid? analysis listed separately' };
  // Freshness per module (25 Nov 2026): the date each category's public data says something about, by kind. A source
  // check (Humanoids records, report originals) is not a workbook copy, and neither is the date this page was built.
  const dmy = (iso) => { const d = new Date(String(iso ?? '').length === 10 ? `${iso}T00:00:00Z` : iso); return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  const checked = data.models.map((m) => m.chk?.date).filter(Boolean).sort().at(-1);
  const copyOf = (id) => dmy(tabs.get(id)?.snapshot ?? data.database?.snapshot);
  const benchAtlas = JSON.parse(readFileSync(new URL('data/benchmarks/atlas.json', root), 'utf8')).snapshot;
  const dataAtlasSnap = JSON.parse(readFileSync(new URL('data/datasets/atlas.json', root), 'utf8')).snapshot;
  const fresh = {
    humanoids: checked ? `records checked up to ${dmy(checked)}` : null,
    deployments: `data snapshot of ${copyOf('deployments')}`,
    components: `data snapshot of ${copyOf('hardware')}`,
    integrators: `data snapshot of ${copyOf('integrators')}`,
    software: `data snapshot of ${copyOf('software')}`,
    datasets: `data snapshot of ${dmy(dataAtlasSnap?.exported_at)}`,
    benchmarks: `data snapshot of ${dmy(benchAtlas?.exported_at)}`,
    investment: `data snapshot of ${copyOf('stocks')}`,
    'other-robots': `data snapshot of ${copyOf('other-robots')}`,
    reports: reportsAtlas.snapshot?.exported_at ? `data snapshot of ${dmy(reportsAtlas.snapshot.exported_at)}` : null,
  };
  const items = CATEGORIES.map((c) => `<li data-public-metric="${c.id}">${categoryIcon(c.id, { size: 32 })}<div class="nd-b"><a href="${c.path}">${escHtml(c.label)}</a><p>${escHtml(c.summary)}</p><span class="meta"><b>${count(c)}</b> ${unit[c.id]} · ${c.access === 'subscription' ? 'All listed free · <span class="sub">detail with the subscription</span>' : 'Free'}</span>${fresh[c.id] ? `<span class="meta fresh">${escHtml(fresh[c.id])}</span>` : ''}</div></li>`).join('');
  const reportsList = SERVICES.map((sv) => `<li><b>${escHtml(sv.name)}</b> (${sv.category === 'deployments' ? 'Deployments' : 'Components'}, ${escHtml(reportPriceText(sv))}): ${escHtml(sv.summary)}</li>`).join('');
  return `<!-- categories:start -->
    ${PATHS_CSS}
    ${NAV_CSS}
    <section class="paths-sec" id="paths" aria-labelledby="paths-h">
      <div class="cats-head"><h2 class="h2" id="paths-h">Two ways to <em>go further</em></h2><p class="lbl">Every category stays free to browse</p></div>
      <div class="paths">
        <article class="path p-data"><p class="lbl hi">Planner · Do it yourself</p><h3>Your research, your plan, your agents.</h3>
          <p class="pp"><b>US$100</b> per year · billed annually · no free trial</p>
          <ul>${subscriptionBenefitsHtml()}</ul>
          <p class="pn">${SUBSCRIPTION_NOTE}</p>
          <p class="pa">${CHECKOUT_OPEN ? '<a class="btn primary" href="/planner/">Explore Planner</a>' : '<span class="soon">New subscriptions open soon</span>'} <a href="/planner/">What the subscription includes</a></p></article>
        <article class="path p-rep"><p class="lbl hi">Reports · Let us do the research</p><h3>Your question, our analysis.</h3>
          <p class="pp"><b>EUR 1,000 plus VAT</b> integration diagnostic · <b>${escHtml(DV_PRICE_EN)}</b> per company, ${escHtml(DV_PRICE.tax.en)}, for industrial diversification · one-off payment · no subscription needed</p>
          <ul>${reportsList}</ul>
          <p class="pn">Robot integration diagnostic: ${escHtml(BEFORE_PAYMENT)} Not included in the subscription.</p>
          <p class="pn">${DIVERSIFICATION_NOTE}</p>
          <p class="pa">${REPORTS_LIVE_OPEN ? '<a class="btn primary" href="/reports/">Explore Reports</a>' : '<span class="soon">Not available to order yet</span>'} <a href="/reports/#process">How reports work</a></p></article>
      </div>
    </section>
${renderExploreByTask()}
    <section class="cats-sec" id="categories" aria-labelledby="cats-h">
      <div class="cats-head"><h2 class="h2" id="cats-h">Browse <em>the catalogue</em></h2><p class="lbl">Components and all other catalogue categories are free · Full Deployments, Planner and agent access are premium</p></div>
      <ul class="navdir">${items}</ul>
      <p class="lbl">Also: <a href="/blog/">Blog</a> · <a href="/news/">News</a> · <a href="#database">browse every category as a table</a> · <a href="/companies/">every company</a> · <a href="/reports/deployment-records/">deployment records report</a> · <a href="/method/">method</a></p>
    </section>
    <!-- categories:end -->`;
}

// Compact two paths inside the hero, so both are visible in the first screen on phones too; the full block follows.
export function renderPathsMini() {
  return `<!-- paths-mini:start --><div class="hero-paths" aria-label="Two ways to go further">
          <a class="hp hp-data" href="#paths"><span class="lbl hi">Full data access</span><b>Use the evidence to make your own decisions.</b><span>US$100 per year, billed annually${CHECKOUT_OPEN ? '' : ' · opening soon'}</span></a>
          <a class="hp hp-rep" href="#paths"><span class="lbl hi">Custom company reports</span><b>Our expertise, applied to your company’s decisions.</b><span>Integration diagnostic: EUR 1,000 plus VAT, one-off${REPORTS_LIVE_OPEN ? ', ready to order' : ', not available to order yet'} · Industrial diversification: ${escHtml(DV_PRICE_EN)} per company, ${escHtml(DV_PRICE.tax.en)}, by request</span></a>
        </div><style>.hero-paths{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px;margin:14px 0 18px}.hp{display:grid;gap:3px;padding:10px 12px;border:1px solid var(--amber);box-shadow:inset 3px 0 0 var(--amber);background:var(--ink-1) var(--panel-pattern);text-decoration:none;color:var(--bone-2);font-size:13px;line-height:1.35}.hp b{color:var(--bone);font-weight:600;font-size:14px}.hp:hover,.hp:focus-visible{border-color:var(--amber-hi);background-color:var(--ink-2);box-shadow:inset 3px 0 0 var(--amber-hi)}</style><!-- paths-mini:end -->`;
}
// The home footer's help line (Codex, 25 Nov 2026): the one public support address, as on every other page.
// The shared site footer links (tools/footer-view.mjs, 25 Nov 2026): the same links as every other page, and no email
// address in the footer (Javier, 25 Nov 2026); Contact leads to the About page.
export function renderFooterHelp() {
  return `<!-- footer-help:start --><style>${FOOTER_CSS}.foot .site-foot{margin:0;flex-basis:100%}</style>${renderSiteFooterNav()}<!-- footer-help:end -->`;
}
// Non-catalogue figures retain their source and reporting date. Newsletter
// subscribers are not paying subscribers (Javier, 14 December 2026).
const homeMetricSources = JSON.parse(readFileSync(new URL('tools/home-metrics.json', root), 'utf8'));
const countText = (value) => value.toLocaleString('en-US');

// Cloudflare Web Analytics for the two public hostnames, used if the live lookup is unavailable.
const visitSnapshot = homeMetricSources.visits;
const throughText = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const visitTitle = `Cloudflare Web Analytics · 30 days through ${throughText(visitSnapshot.through)} (UTC)`;

function homeMetrics() {
  const counts = publication().counts;
  return [
    ['humanoids', 'Humanoid robot models', counts.humanoids, '#humanoids'],
    ['deployments', 'Deployment cases', counts.deployments, '/deployments/'],
    ['other-robots', 'Other robot catalogue entries', counts['other-robots'], '/other-robots/'],
    ['software', 'Software entries', counts.software, '/software/'],
    ['simulators', 'Simulator profiles', counts.simulators, '/simulators/'],
    ['components', 'Components', counts.components, '/components/'],
    ['datasets', 'Data resources', counts.datasets, '/datasets/'],
    ['investment', 'Listed companies', counts.investment, '/investment/'],
    ['integrators', 'Integrator directory entries', counts.integrators, '/integrators/'],
    ['benchmarks', 'Benchmarks', counts.benchmarks, '/benchmarks/'],
    ['reports', 'External research reports', counts.reports, '/research/'],
    ['visits', 'Website visits (30 days)', visitSnapshot.visits],
    ['subscribers', 'Newsletter subscribers', homeMetricSources.newsletter_subscribers.value, null, homeMetricSources.newsletter_subscribers.reported_at],
    ['completed-reports', 'Client reports completed', homeMetricSources.completed_reports.value, null, homeMetricSources.completed_reports.reported_at],
  ];
}

function renderStatistics(metrics, visitsScript, evidenceSummaries) {
  const cells = metrics.map(([key, label, value, href, reportedAt]) => {
    const number = `<b${key === 'humanoids' ? ' id="h-n"' : ''}${key === 'visits' ? ` data-visit-count title="${escHtml(visitTitle)}"` : ''}>${countText(value)}</b>`;
    const asOf = key === 'visits'
      ? `<small>Through <time data-visit-through datetime="${visitSnapshot.through}">${throughText(visitSnapshot.through)}</time></small>`
      : reportedAt ? `<small>Reported <time datetime="${reportedAt}">${throughText(reportedAt)}</time></small>` : '';
    const content = `${number}<span>${label}</span>${asOf}`;
    return `<li data-metric="${key}"${href ? '' : ' class="metric-white"'}>${href ? `<a href="${href}">${content}</a>` : `<div>${content}</div>`}</li>`;
  }).join('');
  return `<!-- statistics:start -->
    <ul class="eco" id="eco" aria-label="whyhumanoid statistics">${cells}</ul>
    ${evidenceSummaries}
    ${visitsScript}
    <!-- statistics:end -->`;
}

function renderFooterStatistics(metrics) {
  return `<!-- footer-statistics:start --><ul class="lbl foot-stats" aria-label="whyhumanoid statistics">${metrics.map(([key, label, value, href, reportedAt]) => `<li data-public-metric="${key}"><b${href ? '' : ' class="metric-white"'}${key === 'visits' ? ` data-visit-count title="${escHtml(visitTitle)}"` : ''}>${countText(value)}</b> ${label}${key === 'visits' ? ` <small>through <time data-visit-through datetime="${visitSnapshot.through}">${throughText(visitSnapshot.through)}</time></small>` : reportedAt ? ` <small>reported <time datetime="${reportedAt}">${throughText(reportedAt)}</time></small>` : ''}</li>`).join('')}</ul><!-- footer-statistics:end -->`;
}

// The site's WebSite node with its publisher (tools/structured-data.mjs): on the home page only, replaced on every build.
const LD_BLOCK = /<script type="application\/ld\+json">[\s\S]*?<\/script>\n/g;
export function applyWebsiteLd(html) {
  if (!html.includes('</head>')) throw new Error('index.html has no head closing tag');
  return html.replace(LD_BLOCK, '').replace('</head>', `${jsonLdScript(websiteNode())}\n</head>`);
}

export function renderIndex(html, data) {
  html = applyWebsiteLd(applySocialImage(applyBrand(html)));
  data.humanoidSummary = humanoidSummary(data);
  data.homeFeatured = homeFeatured(data);
  for (const [id, key] of Object.entries({ 'r-n': 'records', 'r-c': 'countries', 'r-hw': 'height_mass', 'r-f': 'funding', 'r-s': 'specs' })) {
    html = html.replace(new RegExp(`(<span class="v" id="${id}">)[\\s\\S]*?(</span>)`), (_, open, close) => open + data.humanoidSummary[key] + (['r-hw', 'r-f', 'r-s'].includes(id) ? `<small> of ${data.humanoidSummary.records}</small>` : '') + close);
  }
  const checkedDate = data.humanoidSummary.checked_up_to;
  if (checkedDate) html = html.replace(/(<span class="age" id="age">)[^<]*(<\/span>)/, (_, open, close) => open + 'Humanoid records checked up to ' + throughText(checkedDate) + close);
  data.publication = publication().manifest;
  data.introductions = publication().introductions;
  data.categoryNavigation = CATEGORIES.map((c) => ({ id: c.id, label: c.label, path: c.path, count: publication().counts[c.id] }));
  html = html.replace(/(<nav class="db-index" id="db-index"[^>]*>)[\s\S]*?(<\/nav>)/, (_, open, close) => open + '<div class="grp"><span class="lbl">Categories</span>' + data.categoryNavigation.map((c) => `<a href="${c.path}">${escHtml(c.label)}<span class="n">${c.count}</span></a>`).join('') + '</div>' + close);
  const links = CATEGORIES.map((category) => `<a href="${category.path}">${escHtml(category.label)}${category.access === 'subscription'
    ? '<span class="nav-lock" aria-label=" (subscription)" title="Complete data with the subscription"></span>' : ''}</a>`).join('');
  html = html.replace(/(<nav class="hud-nav cats" id="cat-menu" aria-label="Categories">)[\s\S]*?(<\/nav>)/,
    (_, open, close) => `${open}\n      ${links}\n    ${close}`);
  html = html.replace(/(>Categories<span class="n">)\d+(<\/span>)/,
    (_, open, close) => `${open}${CATEGORIES.length}${close}`);
  const help = /<!-- footer-help:start -->[\s\S]*?<!-- footer-help:end -->/;
  if (!help.test(html)) throw new Error('index.html has no footer-help block');
  html = html.replace(help, () => renderFooterHelp());
  const mini = /<!-- paths-mini:start -->[\s\S]*?<!-- paths-mini:end -->/;
  if (!mini.test(html)) throw new Error('index.html has no paths-mini block');
  html = html.replace(mini, () => renderPathsMini());
  const block = /(<script[^>]*id="data"[^>]*>)[\s\S]*?(<\/script>)/;
  if (!block.test(html)) throw new Error('index.html has no data block');
  const cats = /<!-- categories:start -->[\s\S]*?<!-- categories:end -->/;
  if (!cats.test(html)) throw new Error('index.html has no categories block');
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  // The hero's featured chart (Javier, 24 Nov 2026): the seven evolution charts in rotation, every 10 seconds, from
  // data/evolution/charts.json. It replaces the static adoption figure; the adoption explorer below stays.
  const adoption = /<!-- (?:adoption|evolution):start -->[\s\S]*?<!-- (?:adoption|evolution):end -->/;
  if (!adoption.test(html)) throw new Error('index.html has no evolution block');
  const evolution = JSON.parse(readFileSync(new URL('data/evolution/charts.json', root), 'utf8'));
  const ver = (f) => createHash('sha256').update(readFileSync(new URL(f, root))).digest('hex').slice(0, 10);
  html = html.replace(/<script src="\/assets\/(home-catalogue|database-browser)\.js(?:\?[^"]*)?"><\/script>/g, (_, name) => `<script src="/assets/${name}.js?v=${ver(`assets/${name}.js`)}"></script>`);
  const carousel = renderEvolutionCarousel({ ...evolution, charts: evolution.charts.filter((c) => c.id !== 'components') }).replace('<!-- evolution:start -->', `<!-- evolution:start -->\n      <link rel="stylesheet" href="/assets/evolution.css?v=${ver('assets/evolution.css')}">`).replace('<!-- evolution:end -->', `<script src="/assets/evolution.js?v=${ver('assets/evolution.js')}" defer></script>\n      <!-- evolution:end -->`);
  // Why Humanoid? Daily (2 Dec 2026): the compact signup band after the hero and its charts, right before the
  // statistics (Javier, 2 Dec 2026: horizontal, across the full width, so the charts keep their place in the hero), with
  // the same shared stylesheet and script as /news/ (tools/daily-signup-view.mjs). The page carries this one form.
  const signup = /<!-- daily-signup:start -->[\s\S]*?<!-- daily-signup:end -->/;
  if (!signup.test(html)) throw new Error('index.html has no daily-signup block');
  const signupBlock = `<!-- daily-signup:start -->\n    <link rel="stylesheet" href="/assets/daily-signup.css?v=${ver('assets/daily-signup.css')}">\n${renderDailySignup({ variant: 'home' })}\n    <script src="/assets/daily-signup.js?v=${ver('assets/daily-signup.js')}" defer></script>\n    <!-- daily-signup:end -->`;
  const projection = JSON.parse(readFileSync(new URL('data/public/projection.json', root), 'utf8'));
  const explorer = /<!-- adoption-explorer:start -->[\s\S]*?<!-- adoption-explorer:end -->/;
  if (!explorer.test(html)) throw new Error('index.html has no adoption explorer block');
  const deploymentData = JSON.parse(readFileSync(new URL('data/preview/deployments.json', root), 'utf8'));
  const cases = publicCases(deploymentData.rows);
  const benchmarks = JSON.parse(readFileSync(new URL('data/benchmarks/atlas.json', root), 'utf8'));
  const evidenceSummaries = [
    `<link rel="stylesheet" href="/assets/deployment-operation.css?v=${ver('assets/deployment-operation.css')}">`,
    renderHomeDeploymentOperation(deploymentOperationCases(cases, deploymentData.snapshot)),
    renderHomeBenchmarkResults(benchmarks),
  ].join('\n');
  const metrics = homeMetrics();
  const counts = /<!-- statistics:start -->[\s\S]*?<!-- statistics:end -->/;
  const footer = /<!-- footer-statistics:start -->[\s\S]*?<!-- footer-statistics:end -->/;
  const adoptionStyles = `<link rel="stylesheet" href="/assets/adoption-summary.css?v=${ver('assets/adoption-summary.css')}">`;
  const visitsScript = `<script src="/assets/site-visits.js?v=${ver('assets/site-visits.js')}" defer></script>`;
  const rendered = html.replace(cats, () => renderCategories(data))
    .replace(adoption, () => carousel)
    .replace(signup, () => signupBlock)
    .replace(explorer, () => `<!-- adoption-explorer:start -->\n${adoptionStyles}\n${renderHomeAdoption(cases, projection.companies, String(deploymentData.snapshot).slice(0, 10))}\n<!-- adoption-explorer:end -->`)
    .replace(counts, () => renderStatistics(metrics, visitsScript, evidenceSummaries))
    .replace(footer, () => renderFooterStatistics(metrics))
    .replace(block, (_, open, close) => `${open}${json}${close}`);
  return applyHomeLayout(rendered, data, ver('assets/home-layout.css'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const exported = JSON.parse(readFileSync(new URL('data/humanoids-catalogue.json', root), 'utf8'));
  const manifest = JSON.parse(readFileSync(new URL('data/manifest.json', root), 'utf8'));
  const legacy = readLegacySnapshot();
  let overrides = JSON.parse(readFileSync(OVERRIDES_FILE, 'utf8')).overrides;

  if (process.argv.includes('--write-overrides')) {
    const fresh = {};
    const rulesOnly = buildData(exported, {}, null);
    const legacyById = new Map(legacy.models.map((m) => [m.id, m]));
    const cleaned = changedFields(manifest);
    const records = new Map(exported.records.map((r) => [r.id, r]));
    for (const m of rulesOnly.models) {
      for (const [facet, field] of Object.entries(FACET_SOURCE)) {
        const raw = legacyById.get(m.id)?.[facet];
        const old = facet === 'c' && Array.isArray(raw) ? [...new Set(raw.flatMap((x) => countryNames(x)))] : raw;
        if (!isDeepStrictEqual(m[facet], old) && !cleaned.has(`${m.id}|${field}`)) {
          fresh[m.id] ??= {};
          fresh[m.id][facet] = { value: old, source_hash: sha(records.get(m.id)[field]) };
        }
      }
    }
    const doc = {
      note: 'Curated presentation facets from the legacy page that the rules in tools/build-site.mjs do not reproduce. Each value is pinned to a hash of its source field; a changed source makes the build fail until the override is reviewed.',
      overrides: fresh,
    };
    writeFileSync(OVERRIDES_FILE, `${JSON.stringify(doc, null, 2)}\n`);
    overrides = fresh;
    console.log(`Wrote ${Object.values(fresh).reduce((n, o) => n + Object.keys(o).length, 0)} overrides for ${Object.keys(fresh).length} records`);
  }

  // The full database lives in the premium app (sign in, subscribe, read). CHECKOUT_OPEN says whether live checkout
  // is enabled in production, so the page never promises a purchase that cannot be made yet.
  const access = {
    free: 'all',
    total_records: exported.records.length,
    price: PLAN.display,
    url: PREMIUM_APP_URL,
    app_url: PREMIUM_APP_URL,
    checkout_open: CHECKOUT_OPEN,
  };
  const data = buildData(exported, overrides, access);
  // The page embeds the index of the 12 other tabs (counts, field names and public fields) and loads each tab's public
  // rows from data/preview/<tab>.json: free tabs in full, Deployments and Components at their public fields (24 Nov
  // 2026). Full rows of those two never reach the site or Git.
  data.database = JSON.parse(readFileSync(new URL('data/preview/index.json', root), 'utf8'));
  data.database.tabs = data.database.tabs.filter((t) => t.offer !== false && CATEGORIES.some((c) => c.id === t.category));
  // Datasets left the previews for its own snapshot (Robot Learning Data Atlas, 23 Nov 2026): the panel links to it.
  data.dataAtlas = dataAtlasSummary();
  data.softwareDirectory = { entries: remainingSoftware(readSoftwareAtlas()).counts.entries };
  data.simulatorDirectory = { entries: simulatorsAtlas().simulators.length };
  // Relations for the free robot panels: the public fields of every Deployments row (tools/relations.mjs).
  data.relations = pageRelations();
  // Addresses of the permanent robot and company pages (tools/build-pages.mjs), for links from the catalogue.
  data.pages = pageLinks();
  data.purchaseShortcuts = Object.fromEntries([...marketplaceListingsByRobot()]
    .filter(([id]) => data.pages.robots[id])
    .map(([id, listings]) => [id, purchaseShortcutLabel(listings)]));
  // Reviewed display names, full-body images and maker order links, by catalogue id (tools/robot-presentation.json).
  data.present = Object.fromEntries(robotPresentation());
  // The dossier's order button comes from a reviewed maker row of Robot Commercial Links (tools/robot-routes.mjs), the
  // same one the robot page shows; never for a model its own record does not identify.
  const unidentified = new Set(JSON.parse(readFileSync(new URL('tools/catalogue-classification.json', root), 'utf8')).records.filter((c) => c.kind === 'uncertain').map((c) => c.id));
  for (const [id, l] of makerHeroLinks()) {
    const model = data.models.find((x) => x.id === id);
    if (!model || unidentified.has(id) || /^not disclosed$/i.test(model.robot)) continue;
    data.present[id] = { ...(data.present[id] ?? { name: null, image: null }), order: heroOrder(l, model.lab) };
  }
  data.shortNames = Object.fromEntries(data.models.flatMap((model) => {
    const recorded = data.present[model.id]?.name ?? model.robot;
    const short = robotDisplayName(recorded);
    return short === recorded ? [] : [[model.id, short]];
  }));
  data.access.open = OPEN_DATABASE;
  // Catalogue records that are software, not robots, by their own record (tools/catalogue-classification.json).
  const classification = JSON.parse(readFileSync(new URL('tools/catalogue-classification.json', root), 'utf8')).records;
  data.not_robots = classification.filter((c) => c.kind === 'software').map((c) => c.id);
  data.uncertain = classification.filter((c) => c.kind === 'uncertain').map((c) => c.id);
  const { unexpected, expected } = parity(data, legacy, manifest, overrides);
  if (unexpected.length) {
    console.error(`Parity FAILED (${unexpected.length}):\n- ${unexpected.slice(0, 40).join('\n- ')}`);
    process.exit(1);
  }
  const indexUrl = new URL('index.html', root);
  const current = readFileSync(indexUrl, 'utf8');
  const next = renderIndex(current, data);
  if (process.argv.includes('--check')) {
    if (current !== next) {
      console.error('index.html is not the build of data/. Run node tools/build-site.mjs');
      process.exit(1);
    }
  } else writeFileSync(indexUrl, next);
  console.log(`Parity passed: ${data.models.length} catalogue records identical to the legacy page except ${expected.length} cleaned or verified-import changes`);
}
