#!/usr/bin/env node
// Publishes the premium app at https://whyhumanoid.com/app/ (Javier, 17 Nov 2026: the paid area lives on the brand's
// own domain). GitHub Pages serves app/; the API stays on the Cloudflare Worker named in API_ORIGIN, called over CORS
// (the Worker allows https://whyhumanoid.com). The source of truth is server/public/: this copies it and adds the API
// origin, the canonical address and a Content-Security-Policy, because GitHub Pages cannot send headers.
// The app holds no data: rows come from the API after a server-side entitlement check.
//
//   node tools/build-app.mjs           write app/index.html and app/premium.js
//   node tools/build-app.mjs --check   fail if app/ differs from what would be written
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { PUBLIC_FIELDS } from '../server/src/access/fields.js';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { pageLinks, publicModel, companySearchProfiles } from './build-pages.mjs';
import { FOOTER_CSS, renderSiteFooterNav } from './footer-view.mjs';
import { applyBrand } from './brand-view.mjs';
import { renderAgenteTemplate } from './agente-view.mjs';

export const APP_URL = 'https://whyhumanoid.com/app/';
// Until whyhumanoid.com's DNS moves to Cloudflare (DEPLOYMENT.md, section 0.1), the API keeps its workers.dev address.
export const API_ORIGIN = 'https://whyhumanoid-premium.javier-198.workers.dev';
// Browser clients that use the signed-in session (the app and the Components pages) call the API on the site's own
// origin: whyhumanoid.com/v1/* is routed to the same Worker, so the session can be an HttpOnly first-party cookie
// (security CY-06, 1 Dec 2026). Agents, the CLI, MCP and the documentation keep API_ORIGIN with Bearer API keys.
export const BROWSER_API = '';

const root = new URL('../', import.meta.url);
const src = (p) => readFileSync(new URL(`server/public/${p}`, root), 'utf8');

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

export function buildApp() {
  const html = applyBrand(src('index.html'), { app: true });
  const anchor = '<meta charset="utf-8">';
  if (!html.includes(anchor)) throw new Error('server/public/index.html: <meta charset="utf-8"> not found');
  const head = [
    anchor,
    `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
    '<meta name="referrer" content="no-referrer">',
    `<meta name="wh-api" content="${BROWSER_API}">`,
    `<link rel="canonical" href="${APP_URL}">`,
    '<!-- Built by tools/build-app.mjs from server/public/index.html. Do not edit here. -->',
  ].join('\n');
  const js = `// Built by tools/build-app.mjs from server/public/premium.js. Do not edit here.\n${src('premium.js')}`;
  // The script URL carries a hash of its content, so a new version is never served from a browser's cached copy.
  const version = createHash('sha256').update(js).digest('hex').slice(0, 12);
  const tag = '<script src="premium.js"></script>';
  if (!html.includes(tag)) throw new Error(`server/public/index.html: ${tag} not found`);
  // Public company pages the app may link to (ids and paths only, all public). A JSON block is data, not script.
  // The public field contract (server/src/access/fields.js), so the app shows visitors the same fields as the site even
  // while an older API still answers with more (it never adds a field).
  const model = publicModel();
  const pages = JSON.stringify({ companies: pageLinks(model).companies, company_profiles: companySearchProfiles(model), public_fields: PUBLIC_FIELDS }).replace(/</g, '\\u003c');
  const companyVersion = createHash('sha256').update(readFileSync(new URL('assets/company-search.js', root))).digest('hex').slice(0, 12);
  // The shared site footer (tools/footer-view.mjs), added here so server/public (and the Worker bundle) stay unchanged.
  const main = '</main>\n';
  if (!html.includes(main)) throw new Error('server/public/index.html: </main> not found');
  const footer = `</main>\n<footer class="site-footer"><style>${FOOTER_CSS}.site-footer{border-top:1px solid var(--line);padding:16px clamp(16px,4vw,40px) calc(20px + env(safe-area-inset-bottom,0px))}.site-footer .site-foot{margin:0}</style>${renderSiteFooterNav()}</footer>\n`;
  return {
    'index.html': html.replace(anchor, head).replace(main, footer).replace(tag, `<script type="application/json" id="wh-pages">${pages}</script>\n${renderAgenteTemplate()}\n<script src="/assets/company-search.js?v=${companyVersion}"></script>\n<script src="premium.js?v=${version}"></script>`),
    'premium.js': js,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const files = buildApp();
  const dir = new URL('app/', root);
  if (process.argv.includes('--check')) {
    const stale = Object.entries(files).filter(([name, body]) => {
      const file = new URL(name, dir);
      return !existsSync(file) || readFileSync(file, 'utf8') !== body;
    });
    if (stale.length) {
      console.error(`app/ is out of date (${stale.map(([n]) => n).join(', ')}): run node tools/build-app.mjs`);
      process.exit(1);
    }
    console.log(`app/ is current: ${Object.keys(files).join(', ')} for ${APP_URL}, API same origin (/v1/)`);
  } else {
    mkdirSync(dir, { recursive: true });
    for (const [name, body] of Object.entries(files)) writeFileSync(new URL(name, dir), body);
    console.log(`wrote app/${Object.keys(files).join(', app/')} for ${APP_URL}`);
  }
}
