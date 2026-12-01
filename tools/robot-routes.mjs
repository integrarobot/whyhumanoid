// Robot routes (Javier, 1 Dec 2026): for every humanoid robot page, how a reader reaches the maker and the providers the
// Integrators directory establishes. A pure model over validated inputs only; tools/robot-routes-view.mjs renders it.
//
// Derivation, with no reading of prose:
// - Maker: the catalogue Web field when it is a safe https URL, labelled as the maker's general website (never as an
//   order or contact page), with the recorded Price / availability text and the record's last-checked date. When the
//   model is not identified (Robot "Not disclosed" or a reviewed "uncertain" classification) the site is labelled as
//   the company's site, not a product route.
// - Specific actions (order, reserve, quote, sales, pilot) come only from reviewed rows of the master tab Robot
//   Commercial Links (data/robots/commercial-links.json), already validated for availability, action and scope.
// - Providers: humanoid-scope providers of the Integrators atlas with a supply or integration role. "This model" when a
//   reviewed citation names the robot, or a reviewed platform mapping (tools/integrators-review.json) names it and the
//   provider's confirmed platforms (capability_platforms: no roadmap or evaluation qualifier) include it. "Maker" when
//   the confirmed platforms name only other models or the maker in general: support for this model is to be confirmed.
//   Excluded: exception and unconfirmed providers, software-, support- or training-only roles, references without a
//   confirmed platform, and the maker's own listing (shown with the maker instead).
// - Order is alphabetical. Nothing is ranked or preferred.

import { readFileSync } from 'node:fs';
import { PLATFORMS } from '../server/src/integrators/catalogue.js';
import { ACTION, AVAILABILITY, ROLE, SCOPE, TRANSACTIONAL, safeUrl } from '../server/src/robots/commercial-links.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const host = (u) => new URL(u).hostname.replace(/^www\./, '');
const SUPPLY_ROLES = ['distribution', 'integration'];
export const HERO_ACTIONS = ['buy', 'reserve', 'request_quote', 'contact_sales', 'apply_pilot'];

// Inputs read once: the atlas, its reviewed platform-to-robot mapping, the commercial links snapshot.
export function routeInputs({ atlas = read('data/integrators/atlas.json'), review = read('tools/integrators-review.json'), links = read('data/robots/commercial-links.json'), catalogue = read('data/humanoids-catalogue.json') } = {}) {
  const robotByLabRobot = new Map(catalogue.records.map((r) => [`${r.Lab}|${r.Robot}`, r.id]));
  const platformRobot = new Map();
  for (const l of review.robot_links ?? []) if (l.platform) { const id = robotByLabRobot.get(`${l.lab}|${l.robot}`); if (id !== undefined) platformRobot.set(l.platform, id); }
  const roleLabel = new Map(atlas.vocab.roles.map((r) => [r.id, r.label]));
  const groupLabel = new Map(atlas.groups.map((g) => [g.id, g.label]));
  return { atlas, links, platformRobot, roleLabel, groupLabel };
}

// robot: { id, name, displayName, lab, record, maker: { name, path } | null, checked, uncertain }
// ctx: { providerCompany: id -> { path } , companyByName: name -> company, known: value -> boolean }
export function robotRoutes(robot, inputs, ctx) {
  const r = robot.record;
  const curated = inputs.links.links.filter((l) => l.robot_id === Number(robot.id));
  const website = safeUrl(r.Web ?? '');
  const recordedAvail = ctx.known(r['Price / availability']) ? String(r['Price / availability']).trim() : null;
  const action = (l) => ({
    id: l.link_id, action: l.action, label: ACTION[l.action], availability: l.availability, availabilityLabel: AVAILABILITY[l.availability],
    scope: l.scope, scopeLabel: SCOPE[l.scope], role: l.role, roleLabel: ROLE[l.role], url: l.target_url, host: host(l.target_url),
    redirect: l.target_redirect || null, source: l.source_url, sourceHost: host(l.source_url), locator: l.source_locator,
    sourceDate: l.source_date || null, reviewed: l.reviewed_at, territory: l.territory || null, limitations: l.limitations,
    transactional: TRANSACTIONAL.includes(l.action),
  });
  const makerActions = curated.filter((l) => l.role === 'maker').map(action);
  const maker = {
    name: robot.maker?.name ?? robot.lab, path: robot.maker?.path ?? null,
    website: website ? { url: website, host: host(website) } : null,
    websiteState: website ? 'recorded' : (/^http:\/\//i.test(r.Web ?? '') ? 'insecure' : 'missing'),
    uncertain: Boolean(robot.uncertain),
    availability: recordedAvail, checked: robot.checked || null,
    actions: makerActions,
    hero: robot.uncertain ? null : makerActions.find((a) => HERO_ACTIONS.includes(a.action)) ?? null,
    own: [],
  };

  // Providers from the atlas.
  const exact = [];
  const byMaker = [];
  for (const p of inputs.atlas.providers) {
    const company = ctx.providerCompany(p.id);
    const isMaker = robot.maker && company && company === robot.makerCompany;
    if (p.status !== 'humanoid') continue;
    const confirmed = p.tags.capability_platforms ?? [];
    const reviewedExact = p.links.robots.some((x) => x.id === Number(robot.id) && x.excerpt);
    const platformExact = [...inputs.platformRobot].some(([pl, id]) => id === Number(robot.id) && confirmed.includes(pl));
    const makerPlatforms = robot.makerCompany ? PLATFORMS.filter((pl) => pl.maker && confirmed.includes(pl.id) && ctx.companyByName(pl.maker) === robot.makerCompany) : [];
    if (!reviewedExact && !platformExact && !makerPlatforms.length) continue;
    const item = {
      id: p.id, name: p.display_name || p.name, path: company?.path ?? null, website: safeUrl(p.url ?? '') ? { url: p.url, host: host(p.url) } : null,
      roles: p.tags.roles.map((x) => inputs.roleLabel.get(x)).filter(Boolean),
      territory: p.fields.service_coverage || null, evidence: inputs.groupLabel.get(p.group) ?? null,
      reviewed: p.fields.reviewed_at || null, limitations: p.fields.limitations || null,
      names: reviewedExact ? [p.links.robots.find((x) => x.id === Number(robot.id)).excerpt] : platformExact ? [...inputs.platformRobot].filter(([pl, id]) => id === Number(robot.id) && confirmed.includes(pl)).map(([pl]) => PLATFORMS.find((x) => x.id === pl).label) : makerPlatforms.map((pl) => pl.label),
      actions: curated.filter((l) => l.provider_id === p.id).map(action),
    };
    if (isMaker) { maker.own.push(item); continue; }
    if (!p.tags.roles.some((x) => SUPPLY_ROLES.includes(x))) continue;
    (reviewedExact || platformExact ? exact : byMaker).push(item);
  }
  // Reviewed provider rows for providers the atlas does not already place here keep their reviewed scope.
  for (const l of curated.filter((x) => x.role !== 'maker')) {
    if ([...exact, ...byMaker, ...maker.own].some((x) => x.id === l.provider_id)) continue;
    const p = inputs.atlas.providers.find((x) => x.id === l.provider_id);
    const company = ctx.providerCompany(p.id);
    const item = { id: p.id, name: p.display_name || p.name, path: company?.path ?? null, website: safeUrl(p.url ?? '') ? { url: p.url, host: host(p.url) } : null, roles: p.tags.roles.map((x) => inputs.roleLabel.get(x)).filter(Boolean), territory: p.fields.service_coverage || null, evidence: inputs.groupLabel.get(p.group) ?? null, reviewed: p.fields.reviewed_at || null, limitations: p.fields.limitations || null, names: [], actions: curated.filter((x) => x.provider_id === p.id).map(action) };
    (l.scope === 'exact_model' ? exact : byMaker).push(item);
  }
  const alpha = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  exact.sort(alpha); byMaker.sort(alpha); maker.own.sort(alpha);
  return { robotId: Number(robot.id), name: robot.displayName, maker, providers: { exact, maker: byMaker } };
}

// Coverage over all robot pages, for the build log, tests and the release receipt.
export function routeCoverage(all) {
  const c = { robots: all.length, maker_website: 0, maker_website_missing: 0, maker_website_insecure: 0, model_uncertain: 0, availability_recorded: 0, availability_missing: 0, curated_maker_actions: 0, providers_exact: 0, providers_maker_scope: 0, no_provider: 0 };
  for (const r of all) {
    if (r.maker.website) c.maker_website += 1; else if (r.maker.websiteState === 'insecure') c.maker_website_insecure += 1; else c.maker_website_missing += 1;
    if (r.maker.uncertain) c.model_uncertain += 1;
    if (r.maker.availability) c.availability_recorded += 1; else c.availability_missing += 1;
    if (r.maker.actions.length) c.curated_maker_actions += 1;
    if (r.providers.exact.length) c.providers_exact += 1;
    if (!r.providers.exact.length && r.providers.maker.length) c.providers_maker_scope += 1;
    if (!r.providers.exact.length && !r.providers.maker.length) c.no_provider += 1;
  }
  return c;
}

// The head button of a robot (robot page and homepage dossier): the first reviewed maker row whose action is a
// purchase, reservation, quote, sales or programme action. Never for a model the record does not identify.
export function makerHeroLinks(links = read('data/robots/commercial-links.json')) {
  const out = new Map();
  for (const l of links.links) if (l.role === 'maker' && HERO_ACTIONS.includes(l.action) && !out.has(l.robot_id)) out.set(l.robot_id, l);
  return out;
}
export const heroOrder = (l, name) => ({
  url: l.target_url,
  label: `${ACTION[l.action]}${TRANSACTIONAL.includes(l.action) ? ` ${name}` : ''}`,
  note: `${AVAILABILITY[l.availability]}. On ${host(l.target_url)}, reviewed ${l.reviewed_at}.`,
});
