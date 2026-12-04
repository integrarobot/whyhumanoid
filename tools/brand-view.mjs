// The approved mark (Javier, 30 Nov 2026), shared by the homepage, public pages and subscriber app.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderServiceNav, SERVICE_NAV_CSS } from './service-nav-view.mjs';

const asset = 'assets/whyhumanoid-logo.svg';
const version = createHash('sha256').update(readFileSync(new URL(`../${asset}`, import.meta.url))).digest('hex').slice(0, 12);
export const BRAND_LOGO_URL = `/${asset}?v=${version}`;
const CSS = '.brand .wh-logo{display:block;width:32px;height:32px;max-width:none;flex:0 0 32px;object-fit:contain}';
const favicon = `<link rel="icon" type="image/svg+xml" href="${BRAND_LOGO_URL}">`;
const navigationVersion = createHash('sha256').update(readFileSync(new URL('../assets/service-nav.js', import.meta.url))).digest('hex').slice(0, 12);
const navigationScript = `<script id="wh-service-nav-script" src="/assets/service-nav.js?v=${navigationVersion}" defer></script>`;
const style = (app = false) => `<style id="wh-brand-style">${CSS}${SERVICE_NAV_CSS}${app ? '@media(max-width:400px){.brand .sub{padding-left:42px}}' : ''}</style>`;
export const BRAND_HEAD = `${favicon}\n${style()}\n${navigationScript}`;
export const renderBrandMark = () => `<img class="wh-logo" src="${BRAND_LOGO_URL}" width="32" height="32" alt="" aria-hidden="true">`;

// index.html retains its presentation shell; the app retains server/public as its source. Apply the shared
// identity during each build, including repeat builds, rather than hand-editing either generated result.
export function applyBrand(html, { app = false } = {}) {
  let found = 0;
  // Flatten the previous build before inserting the shared navigation again.
  html = html.replace(/<div class="brand-services">(<a\b[^>]*\bclass="[^"]*\bbrand\b[^>]*>[\s\S]*?<\/a>)[\s\S]*?<\/div>/g, '$1');
  html = html.replace(/<a\b[^>]*\bclass="[^"]*\bbrand\b[^"]*"[^>]*>[\s\S]*?<\/a>/g, (anchor) => {
    const mark = /<span class="(?:sq|mark)"(?: aria-hidden="true")?><\/span>|<img class="wh-logo"[^>]*>/;
    if (!mark.test(anchor)) throw new Error('Brand link has no recognised mark');
    found += 1;
    return `<div class="brand-services">${anchor.replace(mark, renderBrandMark())}${renderServiceNav()}</div>`;
  });
  if (found !== 1) throw new Error(`Expected one brand link, found ${found}`);
  if (!/<link\b[^>]*\brel="icon"[^>]*>/.test(html)) throw new Error('Page has no favicon link');
  html = html.replace(/<link\b[^>]*\brel="icon"[^>]*>/g, favicon)
    .replace(/<style id="wh-brand-style">[\s\S]*?<\/style>\n?/g, '')
    .replace(/<script id="wh-service-nav-script"[^>]*><\/script>\n?/g, '');
  if (!html.includes('</head>')) throw new Error('Page has no head closing tag');
  return html.replace('</head>', `${style(app)}\n${navigationScript}\n</head>`);
}
