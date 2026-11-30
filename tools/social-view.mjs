// The shared social card (Open Graph and X/Twitter), used by the homepage and every generated public page.
// Its source and render command: tools/og-card/whyhumanoid-og-v2.svg and tools/og-card.mjs. v1 stays in assets/og as history.
export const SOCIAL_IMAGE = Object.freeze({
  url: 'https://whyhumanoid.com/assets/og/whyhumanoid-og-v2.png',
  type: 'image/png',
  width: 1200,
  height: 630,
  alt: 'Why Humanoid? Humanoid robots & their ecosystem. Robots, software, deployments and companies. whyhumanoid.com',
});

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FIELDS = [
  ['property', 'og:image', SOCIAL_IMAGE.url],
  ['property', 'og:image:secure_url', SOCIAL_IMAGE.url],
  ['property', 'og:image:type', SOCIAL_IMAGE.type],
  ['property', 'og:image:width', String(SOCIAL_IMAGE.width)],
  ['property', 'og:image:height', String(SOCIAL_IMAGE.height)],
  ['property', 'og:image:alt', SOCIAL_IMAGE.alt],
  ['name', 'twitter:image', SOCIAL_IMAGE.url],
  ['name', 'twitter:image:alt', SOCIAL_IMAGE.alt],
];
const tag = ([attr, key, value]) => `<meta ${attr}="${key}" content="${esc(value)}">`;

// Generated pages: the card's Open Graph image fields, and the X card with its explicit image.
export const SOCIAL_IMAGE_OG = FIELDS.filter(([, k]) => k.startsWith('og:')).map(tag).join('\n');
export const SOCIAL_IMAGE_TWITTER = ['<meta name="twitter:card" content="summary_large_image">', ...FIELDS.filter(([, k]) => k.startsWith('twitter:')).map(tag)].join('\n');

// The homepage keeps its own head (index.html): replace each image field in place, on every build.
export function applySocialImage(html) {
  if ((html.match(/<meta name="twitter:card" content="summary_large_image">/g) ?? []).length !== 1) throw new Error('Expected one summary_large_image twitter:card');
  for (const field of FIELDS) {
    const re = new RegExp(`<meta ${field[0]}="${field[1]}" content="[^"]*">`, 'g');
    const n = (html.match(re) ?? []).length;
    if (n !== 1) throw new Error(`Expected one ${field[1]}, found ${n}`);
    html = html.replace(re, tag(field));
  }
  return html;
}
