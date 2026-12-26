// Company roles and the Companies directory model (26 Dec 2026). One profile per company, several roles each, and
// every role with the record that states it. Nothing is inferred: a role comes only from a catalogue record, a
// reviewed component role (tools/components-makers.json), a documented Other Robots maker, the provider roles of the
// Integrators atlas or the role of a deployment record. A role string this file does not know stops the build.
import { countryNames } from '../server/src/search/vocabulary.js';

export const FILTER_ROLES = Object.freeze([
  { key: 'robot_maker', label: 'Robot maker' },
  { key: 'component_maker', label: 'Component maker' },
  { key: 'integrator', label: 'Integrator' },
]);

// The reviewed product roles, exactly as tools/components-makers.json states them. `made` is true only when the role
// says the company manufactures that product; a designer, a developer or a commercial partner never is its maker.
// `past` marks a maker its own record states no longer exists: it made the product, it does not make it now.
const P = (kind, made = false, past = false) => Object.freeze({ kind, made, past });
export const PRODUCT_ROLES = Object.freeze({
  Manufacturer: P('maker', true),
  'Manufacturer (product family)': P('maker', true),
  'Manufacturer (product catalogue)': P('maker', true),
  'Manufacturer (recorded as Hesai)': P('maker', true),
  'Manufacturer; Ingenia Motion brand': P('maker', true),
  'Manufacturer (platform announced at CES 2026)': P('maker', true),
  'Manufacturer of the announced formed strain-wave gearbox family': P('maker', true),
  'Manufacturer (dissolved in December 2024, as recorded)': P('maker', true, true),
  'Manufacturing and sales': P('maker', true),
  'Designer and product provider': P('designer'),
  Design: P('designer'),
  'Original D400 design': P('designer'),
  'Research design (ORCA project)': P('designer'),
  Developer: P('developer'),
  'Original developer of Iris': P('developer'),
  Research: P('research'),
  'Research collaboration': P('research'),
  'Announced commercialisation partner': P('seller'),
  'Cell supplier (cell reference undisclosed)': P('supplier'),
  'Current catalogue': P('catalogue'),
  'Original part (legacy ams AS5048A)': P('origin'),
  'Current owner (acquired the Iris lidar business from Luminar; Form 10-Q)': P('owner'),
});
export const PRODUCT_KINDS = Object.freeze({
  maker: 'Component maker', designer: 'Component designer', developer: 'Component developer', research: 'Component research',
  seller: 'Commercialisation partner', supplier: 'Component supplier', catalogue: 'Current product catalogue', origin: 'Original part', owner: 'Current product owner',
});
const KIND_HEADING = Object.freeze({
  designer: 'Products it designed', developer: 'Products it developed', research: 'Research prototypes',
  seller: 'Products it is announced to commercialise', supplier: 'Parts it supplies', catalogue: 'Products now in its catalogue', origin: 'Original parts', owner: 'Products it now owns',
});
// What a maker's product record supports: a present product with a manufacturer source classified on it, a product
// attributed to the maker without one, or a product that is no longer made (maker gone, or listed as discontinued).
export const MAKER_STATES = Object.freeze({ documented: 'Products it makes', attributed: 'Products attributed to it, manufacturer source not classified', discontinued: 'Discontinued products' });
export const hasMakerSource = (product) => /(^|;\s*)manufacturer_/.test(String(product?.evidence_scope ?? ''));
export function makerState(part) {
  if (!part.made) return null;
  if (part.past || /\bdiscontinued\b/i.test(part.product?.status ?? '')) return 'discontinued';
  return hasMakerSource(part.product) ? 'documented' : 'attributed';
}
export const kindHeading = (k) => KIND_HEADING[k];
export function productRole(role) {
  const r = PRODUCT_ROLES[role];
  if (!r) throw new Error(`Component role "${role}" is not classified: review it in tools/company-roles.mjs before publishing`);
  return r;
}

const str = (v) => String(v ?? '').trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// "Dexterity, Fortna and Plus One Robotics" is one label for several companies: its page stays, without a maker role,
// and none of the names in it receives one. Text in parentheses is a qualifier of the single name before it.
export const isCompositeMaker = (name) => /;|\s[/+]\s|\s(?:and|y)\s/i.test(str(name).replace(/\([^)]*\)/g, ''));

// Provider statements about upkeep of robots, word for word. Work still in development is not a service.
const MAINTAINS = /\b(?:maintenance|repair)\b/i;
const segments = (roles) => str(roles).split(';').map((s) => s.trim()).filter(Boolean);

// ctx: { otherModels(path) -> documented Other Robots models of the company page, plannedRobot(rb) -> true when its
// own record says the model is not confirmed }.
export function companyRoles(c, ctx = {}) {
  const roles = [];
  const add = (key, label, basis, href) => roles.push({ key, label, basis, href });

  const planned = (c.robotList ?? []).filter((rb) => ctx.plannedRobot?.(rb));
  const robots = (c.robotList ?? []).filter((rb) => !planned.includes(rb));
  const others = ctx.otherModels?.(c.path) ?? [];
  if (robots.length) add('robot_maker', 'Robot maker', `${plural(robots.length, 'humanoid record')} in the catalogue`, '#robots');
  if (others.length || c.orMaker) add('robot_maker', 'Robot maker', others.length ? `${plural(others.length, 'documented model')} in Other Robots` : 'Documented maker in Other Robots', others.length ? '#other-robots-from-this-maker' : null);
  if (c.manufacturingIdentity) add('robot_maker', 'Robot maker', 'Maker identity in the manufacturing evidence', '#manufacturing');
  if (planned.length) add('robot_planned', 'Planned robot, not confirmed', `${plural(planned.length, 'record')} without a confirmed model`, '#robots');
  if (c.roles?.maker) {
    const recorded = [...new Set((c.asMaker ?? []).map((r) => str(r.manufacturer)).filter(Boolean))];
    const odd = recorded.filter((n) => n.toLowerCase() !== c.name.toLowerCase());
    const as = odd.length ? `, written as ${odd.map((n) => `“${n}”`).join(', ')}` : '';
    if (isCompositeMaker(c.name)) add('group_label', 'Several companies under one label', `Named together in ${plural(c.roles.maker, 'deployment record')}; no maker role is assigned`, '#deployment-records');
    else add('robot_maker', 'Robot maker', `Named as the robot’s maker in ${plural(c.roles.maker, 'deployment record')}${as}`, '#deployment-records');
  }

  const kinds = new Map();
  for (const r of (c.components ?? []).filter((x) => !x.software)) { const k = productRole(r.role).kind; kinds.set(k, [...(kinds.get(k) ?? []), r]); }
  for (const [k, label] of Object.entries(PRODUCT_KINDS)) {
    const xs = kinds.get(k);
    if (!xs) continue;
    const own = [...new Set(xs.map((x) => x.role))].filter((r) => r !== 'Manufacturer');
    const unsourced = k === 'maker' && ctx.product ? xs.filter((x) => !hasMakerSource(ctx.product(x.id))).length : 0;
    const past = k === 'maker' && xs.every((x) => productRole(x.role).past);
    add(`component_${k}`, past ? 'Former component maker' : label, `${plural(xs.length, 'product record')}${own.length ? `; as recorded: ${own.join('; ')}` : ''}${unsourced ? `; manufacturer source not classified for ${unsourced === xs.length ? (unsourced === 1 ? 'it' : 'any of them') : unsourced}` : ''}`, '#components');
  }

  const p = c.integrator;
  if (p) {
    const stated = `Stated by the provider: ${str(p.fields.roles)}`;
    if (p.tags.roles.includes('integration')) add('integrator', 'Integrator', `${integratorScope(p).label}. ${stated}`, '#integrator');
    const delivery = { lead: ['delivery_lead', 'Lead integrator'], oem: ['delivery_oem', 'OEM-led delivery'], specialist: ['delivery_specialist', 'Specialist'] };
    for (const [tag, [key, label]] of Object.entries(delivery)) if (p.tags.delivery.includes(tag)) add(key, label, 'Delivery role in the Integrators atlas', '#integrator');
    if (p.tags.roles.includes('distribution')) add('distributor', 'Distributor', stated, '#integrator');
    const upkeep = segments(p.fields.roles).filter((s) => MAINTAINS.test(s) && !/in development/i.test(s));
    if (upkeep.length) add('maintainer', 'Maintenance provider', `Stated by the provider: ${upkeep.join('; ')}`, '#integrator');
    if (p.tags.roles.includes('operations')) add('provider_operator', 'Operates robots for customers', stated, '#integrator');
  }
  const DEP = {
    customer_operator: ['deployment_operator', 'Robot operator or customer'],
    manufacturer_operator: ['deployment_own_operator', 'Operates its own robots'],
    technology_partner: ['deployment_partner', 'Technology partner or integrator in a deployment'],
    customer_investor: ['deployment_investor', 'Customer and investor'],
  };
  for (const [k, [key, label]] of Object.entries(DEP)) if (c.roles?.[k]) add(key, label, plural(c.roles[k], 'deployment record'), '#deployment-records');
  if (c.reviewedCompanyIdentity) add('partner_network', 'Engineering and manufacturing partner network', 'As its own company source describes it', '#company-sources');

  // One line per role: several bases of the same role are read together, each with its own link.
  const merged = new Map();
  for (const r of roles) {
    const m = merged.get(r.key) ?? { key: r.key, label: r.label, bases: [] };
    m.bases.push({ text: r.basis, href: r.href });
    merged.set(r.key, m);
  }
  return [...merged.values()];
}
// Integrators of any robot count. What the source establishes about humanoids is a separate fact, never assumed.
export const INTEGRATOR_SCOPES = Object.freeze([
  { key: 'humanoid', label: 'Humanoid work or offering documented', statuses: ['humanoid'] },
  { key: 'other', label: 'Other robotics', statuses: ['exception', 'general'] },
  { key: 'unconfirmed', label: 'Humanoid scope not confirmed', statuses: ['unconfirmed'] },
]);
export function integratorScope(provider) {
  const s = INTEGRATOR_SCOPES.find((x) => x.statuses.includes(provider.status));
  if (!s) throw new Error(`Integrator status "${provider.status}" has no scope: review it in tools/company-roles.mjs before publishing`);
  return s;
}
export const hasRole = (roles, key) => roles.some((r) => r.key === key);

// ---------- countries ----------
// Countries outside the shared vocabulary, exact names only.
const MORE_COUNTRIES = Object.freeze({ slovenia: 'Slovenia', croatia: 'Croatia' });
const readCountries = (value) => {
  const known = countryNames(value);
  if (known.length) return known;
  return [...new Set(str(value).split(/[;,]/).map((x) => MORE_COUNTRIES[x.trim().toLowerCase()]).filter(Boolean))];
};
// A product record's Country is used only when it speaks of the maker: a bare country, or one qualified as the
// maker's. "Listed country of origin" or an unestablished site says nothing about where the company is.
export function makerCountry(value) {
  const v = str(value);
  const bare = v.match(/^[^(;/.]+$/);
  if (bare) return readCountries(v);
  const q = v.match(/^([^(]+?)\s*\((?:maker|manufacturer|headquarters|THK head office)\b[^)]*\)/);
  return q ? readCountries(q[1]) : [];
}
// A provider's evidenced location can be a project, a pilot or a partner's site. Those are not its country.
const NOT_BASE = /pilot|project|trial|customer|\bsite|case\b|demonstration|announce|market|not established|installation|partner|network|\bteam\b|programme/i;
export function providerCountry(value) {
  const parts = str(value).split(';').map((x) => x.trim()).filter((x) => x && !NOT_BASE.test(x)).map((x) => x.replace(/\([^)]*\)/g, ''));
  return [...new Set(parts.flatMap(readCountries))];
}
export const COUNTRY_BASIS = Object.freeze({ company: 'company record', products: 'product record of its maker', provider: 'location the provider states' });
export function companyCountries(c, products = new Map()) {
  const out = new Map();
  const put = (names, basis) => { for (const n of names) if (!out.has(n)) out.set(n, basis); };
  for (const rb of c.robotList ?? []) put(readCountries(rb.record.Country), 'company');
  for (const v of c.countries ?? []) put(readCountries(v), 'company');
  for (const l of c.listings ?? []) put(readCountries(l.country), 'company');
  // Weaker bases only where no company record names a country.
  if (!out.size) for (const r of c.components ?? []) {
    const p = products.get(r.id);
    if (p && !r.software && r.soleMaker && productRole(r.role).made) put(makerCountry(p.country), 'products');
  }
  if (!out.size && c.integrator) put(providerCountry(c.integrator.fields.evidenced_location), 'provider');
  return [...out].map(([name, basis]) => ({ name, basis }));
}

// ---------- directory ----------
export function directoryModel(model, ctx) {
  const products = new Map(model.cm.products.map((p) => [p.component_id, p]));
  const entries = model.companies.map((c) => {
    for (const r of c.components ?? []) r.soleMaker = (model.cm.makers[r.id] ?? []).length === 1;
    const roles = companyRoles(c, { ...ctx, product: (id) => products.get(id) });
    const planned = (c.robotList ?? []).filter((rb) => ctx.plannedRobot?.(rb));
    const scope = hasRole(roles, 'integrator') ? integratorScope(c.integrator).key : null;
    const parts = (c.components ?? []).filter((r) => !r.software).map((r) => ({ ...r, ...productRole(r.role), product: products.get(r.id) })).map((p) => ({ ...p, state: makerState(p) }));
    const others = ctx.otherModels?.(c.path) ?? [];
    const recorded = (sum) => (sum?.counterparts ?? []).map((x) => str(x.robot_recorded)).filter(Boolean);
    const composite = isCompositeMaker(c.name);
    const made = [...new Set([...(c.robotList ?? []).filter((rb) => !planned.includes(rb)).map((rb) => rb.name), ...others.map((x) => [x.name, x.version].filter(Boolean).join(' ')), ...(composite ? [] : recorded(c.as_maker))])];
    const associated = [...new Set([...planned.map((rb) => rb.name), ...recorded(c.as_organisation), ...(composite ? recorded(c.as_maker) : [])])].filter((n) => !made.includes(n));
    return { c, roles, planned, scope, former: roles.some((r) => r.key === 'component_maker' && r.label !== 'Component maker'), parts, others, made, associated, countries: companyCountries(c, products) };
  });
  const count = Object.fromEntries(FILTER_ROLES.map((r) => [r.key, entries.filter((e) => hasRole(e.roles, r.key)).length]));
  const several = entries.filter((e) => FILTER_ROLES.filter((r) => hasRole(e.roles, r.key)).length > 1).length;
  const scopes = Object.fromEntries(INTEGRATOR_SCOPES.map((s) => [s.key, entries.filter((e) => e.scope === s.key).length]));
  return { entries, count, several, scopes, former: entries.filter((e) => e.former).length, products, byPath: new Map(entries.map((e) => [e.c.path, e])) };
}

// The compact data block the page filters with (assets/companies-core.js expand). Public values only.
export function directoryData(dir, W) {
  const index = () => { const at = new Map(), list = []; return { list, of: (key, value) => { if (!at.has(key)) { at.set(key, list.length); list.push(value); } return at.get(key); } }; };
  const families = index(), products = index(), countries = index(), roles = index();
  const companies = dir.entries.map((e) => {
    const { c } = e;
    const names = [...new Set([c.name, ...(c.names ?? []), c.entity?.canonical_name, c.integrator?.name, c.integrator?.display_name, ...(c.listings ?? []).flatMap((l) => [l.name, l.ticker])].map(str).filter(Boolean))];
    const mask = FILTER_ROLES.reduce((m, r, i) => m | (hasRole(e.roles, r.key) ? 1 << i : 0), 0);
    const out = { n: names.join(' ') };
    if (mask) out.r = mask;
    if (e.scope) out.s = INTEGRATOR_SCOPES.findIndex((s) => s.key === e.scope);
    if (e.countries.length) out.c = e.countries.map((x) => countries.of(x.name, x.name));
    if (e.parts.length) out.p = e.parts.map((p) => {
      const cls = W.familyOf(p.product);
      const f = families.of(p.product.family, [p.product.family, cls, W.familyLabel(cls)]);
      return [products.of(p.id, [p.id, p.name, f]), (({ text }) => roles.of(text, [text, p.made ? 1 : 0]))({ text: `${p.role}${p.state && !hasMakerSource(p.product) ? '; manufacturer source not classified' : ''}${p.state === 'discontinued' && !p.past ? '; discontinued' : ''}` })];
    });
    if (e.made.length) out.m = e.made;
    if (e.associated.length) out.a = e.associated;
    return out;
  });
  return { roles: FILTER_ROLES.map((r) => r.key), scopes: INTEGRATOR_SCOPES.map((s) => s.key), countries: countries.list, families: families.list, product_roles: roles.list, products: products.list, companies };
}
