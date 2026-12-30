// Robot routes section (Javier, 1 Dec 2026): renders the model of tools/robot-routes.mjs on a humanoid robot page, next
// to Market. Plain HTML, readable without JavaScript, with real links; layout in assets/robot-routes.css.

import { marketplaceName, observedPrice } from '../server/src/robots/commercial-links.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmt = (iso) => { if (!/^\d{4}-\d{2}-\d{2}/.test(iso ?? '')) return esc(iso ?? ''); const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const ext = (url, label, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${esc(url)}" rel="noopener noreferrer external">${label} <span aria-hidden="true">↗</span></a>`;

export function renderPurchaseOptions(listings) {
  if (!listings.length) return '';
  const cards = listings.map((listing) => {
    const seller = esc(marketplaceName(listing.target_url));
    const product = esc(listing.source_locator);
    const quote = listing.action === 'request_quote';
    const reserve = listing.action === 'reserve';
    const label = quote ? `Request a quote from ${seller} for ${product}` : reserve ? `Reserve ${product} with ${seller}` : `Buy ${product} on ${seller}`;
    const price = observedPrice(listing.observed_price);
    const checked = `<time datetime="${esc(listing.reviewed_at)}">${fmt(listing.reviewed_at)}</time>`;
    const observation = price
      ? `<p class="rt-avail"><b>${esc(new Intl.NumberFormat('en-IE', { style: 'currency', currency: price.currency }).format(price.amount))}</b> <span class="rt-dim">observed ${checked}</span></p>\n`
      : '';
    return `<li class="rt-card">
<h3>${product}</h3>
${observation}<p>${esc(listing.limitations)}</p>
${price ? '' : `<p class="rt-src">Listing checked ${fmt(listing.reviewed_at)}</p>\n`}<p>${ext(listing.target_url, label, quote ? 'rt-btn' : 'rt-btn rt-btn-strong')}</p>
</li>`;
  });
  return `<section id="where-to-buy" class="rt"><h2>Where to buy</h2>
<p class="rt-intro">Check the seller’s page for current pricing and delivery options.</p>
<ul class="rt-grid rt-providers">${cards.join('\n')}</ul></section>`;
}

function actionHtml(a, name) {
  const facts = [
    `<span class="rt-state">${esc(a.availabilityLabel)}</span>`,
    a.role !== 'maker' ? `<span>${esc(a.scopeLabel)}</span>` : '',
    a.territory ? `<span>Territory as stated: ${esc(a.territory)}</span>` : '',
  ].filter(Boolean).join('');
  return `<div class="rt-action">
<p>${ext(a.url, `${esc(a.label)} <span class="rt-host">on ${esc(a.host)}</span>`, `rt-btn${a.transactional ? ' rt-btn-strong' : ''}`)}</p>
<p class="rt-facts">${facts}</p>
<p class="rt-limits">${esc(a.limitations)}</p>
<p class="rt-src">Source: ${ext(a.source, esc(a.sourceHost))} · ${esc(a.locator)}${a.sourceDate ? ` · dated ${fmt(a.sourceDate)}` : ''} · reviewed ${fmt(a.reviewed)}${a.redirect ? ` · the link redirects to ${esc(new URL(a.redirect).hostname)}` : ''}</p>
</div>`;
}

function providerHtml(p, name) {
  const facts = [
    p.roles.length ? `<span>${esc(p.roles.join(', '))}</span>` : '',
    p.names.length ? `<span>Names ${esc(p.names.join('; '))}</span>` : '',
    `<span>Territory as stated: ${p.territory ? esc(p.territory) : 'not established'}</span>`,
    p.evidence ? `<span>Evidence: ${esc(p.evidence)}</span>` : '',
    p.reviewed ? `<span>Reviewed ${fmt(p.reviewed)}</span>` : '',
  ].filter(Boolean).join('');
  return `<li class="rt-provider">
<p class="rt-pname">${p.path ? `<a href="${esc(p.path)}">${esc(p.name)}</a>` : esc(p.name)}${p.website ? ` ${ext(p.website.url, `<span class="rt-host">${esc(p.website.host)}</span>`, 'rt-site')}` : ''}</p>
<p class="rt-facts">${facts}</p>
${p.actions.map((a) => actionHtml(a, name)).join('')}${p.limitations ? `<details class="rt-more"><summary>Limits of this record</summary><p>${esc(p.limitations)}</p></details>` : ''}
</li>`;
}

// The section. `name` is the robot's display name.
export function renderRobotRoutes(m, { integratorsPath = '/integrators/' } = {}) {
  const mk = m.maker;
  const makerName = mk.path ? `<a href="${esc(mk.path)}">${esc(mk.name)}</a>` : esc(mk.name);
  const site = mk.website
    ? `<p>${ext(mk.website.url, `${mk.uncertain ? 'Company website' : 'Maker’s website'} <span class="rt-host">${esc(mk.website.host)}</span>`, 'rt-btn')}</p>
<p class="rt-note">${mk.uncertain ? `The model is not identified in our sources, so this is the company’s general site, not a route to this robot.` : `The general website recorded in the catalogue${mk.checked ? `, initial record review ${fmt(mk.checked)}` : ''}. It is not an order or contact page: ${mk.actions.length ? 'see the reviewed routes above, and ' : ''}check current availability there.`}</p>`
    : `<p class="rt-note">${mk.websiteState === 'insecure' ? 'The website recorded in the catalogue is not a secure (https) address, so it is not linked.' : 'No website for this maker is recorded in the catalogue.'}${mk.path ? ` See the <a href="${esc(mk.path)}">${esc(mk.name)} page</a>.` : ''}</p>`;
  const avail = mk.availability
    ? `<p class="rt-avail"><b>Price and availability as recorded:</b> ${esc(mk.availability)}${mk.checked ? ` <span class="rt-dim">(initial record review ${fmt(mk.checked)})</span>` : ''}</p>`
    : `<p class="rt-avail"><b>Price and availability:</b> <span class="rt-dim">not recorded. Unknown until the maker states it.</span></p>`;
  const own = mk.own.length ? `<p class="rt-note">${mk.own.map((p) => (p.path ? `<a href="${esc(p.path)}">${esc(p.name)}</a>` : esc(p.name))).join(', ')} also ${mk.own.length === 1 ? 'appears' : 'appear'} in the Integrators directory as the maker’s own delivery offering.</p>` : '';
  const list = (items) => `<ul class="rt-providers">${items.map((p) => providerHtml(p, m.name)).join('')}</ul>`;
  const { exact, family, maker } = m.providers;
  const refs = m.references ? ` ${m.references === 1 ? 'One provider in the directory references it' : `${m.references} providers in the directory reference it`} without a confirmed supply or integration role.` : '';
  const providers = exact.length || family.length || maker.length
    ? `${exact.length ? `<h4>Providers that name ${esc(m.name)}</h4>${list(exact)}` : ''}
${family.length ? `<h4>Providers of the ${esc(m.name)} model family <span class="rt-dim">(exact variant to be confirmed)</span></h4>${list(family)}` : ''}
${!exact.length && !family.length ? `<p class="rt-note">No eligible commercial route to ${esc(m.name)} itself is established in the Integrators directory.${refs}</p>` : ''}
${maker.length ? `<details class="rt-group"${exact.length || family.length ? '' : ' open'}><summary><h4>Providers of other ${esc(mk.name)} robots (${maker.length}) <span class="rt-dim">support for ${esc(m.name)} to be confirmed</span></h4></summary>${list(maker)}</details>` : ''}
<p class="rt-note">Listed alphabetically, with no ranking or preference. A provider’s record is not a distribution agreement, current stock or service in every country; confirm the model, territory and terms with the provider. <a href="${esc(integratorsPath)}">Browse the Integrators directory</a>.</p>`
    : `<p class="rt-note">No eligible commercial route is established for ${esc(m.name)} or its maker in the Integrators directory.${refs} This does not mean none exist. <a href="${esc(integratorsPath)}">Browse the Integrators directory</a>.</p>`;
  return `<section class="rt" id="routes" aria-labelledby="routes-h"><h2 id="routes-h">Maker and providers</h2>
<p class="rt-intro">Routes from public sources, as reviewed. They are not an endorsement or a ranking; price, stock, delivery and support are confirmed with the maker or provider.</p>
<div class="rt-grid">
<div class="rt-card rt-maker"><h3>Maker: ${makerName}</h3>
${avail}
${mk.actions.map((a) => actionHtml(a, m.name)).join('')}
${site}${own}</div>
<div class="rt-card rt-prov"><h3>Integrators and distributors</h3>
${providers}</div>
</div>
</section>`;
}

// The head button for a reviewed maker action, if any (never for an unidentified model).
export function renderRouteHero(m) {
  const a = m.maker.hero;
  if (!a) return '';
  return `<p class="order"><a class="order-btn" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer external">${esc(a.label)}<span class="sr"> on ${esc(a.host)} (opens in a new tab)</span> <span aria-hidden="true">↗</span></a><span class="order-note">${esc(a.availabilityLabel)}. On ${esc(a.host)}, reviewed ${fmt(a.reviewed)}. <a href="#routes">Details and limits</a></span></p>`;
}
