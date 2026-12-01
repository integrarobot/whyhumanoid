// Structured data (JSON-LD) and sitemap dates for the public site (1 Dec 2026). Methodology and per-type reasoning:
// ops/seo/structured-data.md and ops/seo/sitemap-lastmod.md.
//
// Every value describes visible public content of the page that carries it. One publisher identity everywhere:
// Integrarobot, as About states ("Why Humanoid? is made by Integrarobot, founded by Javier Martín"), with Why Humanoid?
// as its brand and the approved logo (assets/whyhumanoid-icon-256.png, the raster of assets/whyhumanoid-logo.svg).
// Never Product, offers, ratings, reviews, availability, certifications or subscriber fields; dates only where the
// page itself states them.

export const SITE_URL = 'https://whyhumanoid.com';
export const ORG_ID = `${SITE_URL}/#integrarobot`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const LOGO_URL = `${SITE_URL}/assets/whyhumanoid-icon-256.png`;
export const SITE_NAME = 'Why Humanoid?';
export const ORG_NAME = 'Integrarobot';
export const ORG_URL = 'https://integrarobot.com';
export const FOUNDER_NAME = 'Javier Martín';

// The publisher, the same object (and @id) on every page that names it.
export const organization = () => ({
  '@type': 'Organization',
  '@id': ORG_ID,
  name: ORG_NAME,
  url: ORG_URL,
  founder: { '@type': 'Person', name: FOUNDER_NAME },
  brand: { '@type': 'Brand', name: SITE_NAME, logo: LOGO_URL },
});
// The same publisher, by reference, where it appears again inside one page (an original edition, a roundup's author).
export const organizationRef = () => ({ '@type': 'Organization', '@id': ORG_ID, name: ORG_NAME, url: ORG_URL });
// A reference to the site from an article (isPartOf); the full WebSite node lives on the home page only.
export const websiteRef = () => ({ '@type': 'WebSite', '@id': WEBSITE_ID, name: SITE_NAME, url: `${SITE_URL}/` });
export const websiteNode = () => ({ '@context': 'https://schema.org', ...websiteRef(), inLanguage: 'en', publisher: organization() });

// A breadcrumb trail as shown: [[href | null, label]]; the current page (no link) has no item URL.
export const breadcrumbList = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([href, name], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(href ? { item: new URL(href, `${SITE_URL}/`).href } : {}) })),
});

// JSON inside <script type="application/ld+json">: no "<" (so no "</script" or "<!--"), ">" or "&" reaches the HTML
// parser, and the line separators U+2028 and U+2029 are escaped as well. JSON.parse returns the same value.
export const jsonLdText = (value) => JSON.stringify(value)
  .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
  .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
export const jsonLdScript = (value) => `<script type="application/ld+json">${jsonLdText(value)}</script>`;

// The breadcrumb nav that tools/build-pages.mjs crumbs() writes, read back so that the BreadcrumbList is exactly the
// visible trail. A crumbs nav in any other shape fails the build instead of being skipped.
const NAV = /<nav class="crumbs" aria-label="Breadcrumb">([\s\S]*?)<\/nav>/g;
const PART = /^(?:<a href="([^"<>]*)">([^<]*)<\/a>|<span aria-current="page">([^<]*)<\/span>)$/;
const SEP = ' <span aria-hidden="true">/</span> ';
const unescape = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
export function visibleCrumbs(html) {
  const navs = [...html.matchAll(NAV)];
  if (navs.length === 0) { if (/class="crumbs"/.test(html)) throw new Error('breadcrumb nav in an unknown shape'); return null; }
  if (navs.length > 1) throw new Error('more than one breadcrumb nav on a page');
  return navs[0][1].split(SEP).map((part) => {
    const m = PART.exec(part);
    if (!m) throw new Error(`breadcrumb part in an unknown shape: ${part.slice(0, 80)}`);
    return m[1] !== undefined ? [unescape(m[1]), unescape(m[2])] : [null, unescape(m[3])];
  });
}

// ---------- sitemap lastmod (ops/seo/sitemap-lastmod.md) ----------
// A page gets <lastmod> only from a date in the repository that is the date of its main content, as the page states
// it. Every other page has none: a catalogue snapshot, a build, an import, a source check, a translation or its
// review is not the date the page's content last changed.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isW3cDate = (d) => ISO_DATE.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
// The Terms of use state their own "Last updated" date; tools/build-pages.mjs prints this constant.
export const TERMS_UPDATED = '2026-11-26';
export function sitemapLastmods({ wiki, articlePath, wikiBase }) {
  const out = new Map();
  // Wiki article: "Content checked <reviewedOn>". A content change needs a new technical review (AGENTS.md, Wiki).
  for (const a of wiki.articles) out.set(articlePath(a.slug), a.reviewedOn);
  // Wiki main page: it states the latest content check of the articles it lists.
  if (wiki.articles.length) out.set(wikiBase, wiki.articles.map((a) => a.reviewedOn).sort().at(-1));
  out.set('/terms/', TERMS_UPDATED);
  for (const [path, d] of out) if (!isW3cDate(d)) throw new Error(`sitemap lastmod for ${path} is not a W3C date: ${d}`);
  return out;
}
