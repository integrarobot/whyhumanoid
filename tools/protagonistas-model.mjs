// Protagonistas: editorial input validator. Fails closed on the first invalid record.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|webp)$/;
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/u;
const HTML = /[<>]|&#?[a-z0-9]+;/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const NOTE = /\b(?:TODO|TBD|FIXME|XXX)\b|\[\[|\]\]/;
const PRIVATE_HOSTS = /(^|\.)(docs|sheets|drive|mail)\.google\.com\.?$/i;
const ROW_KEYS = ['slug', 'published', 'name', 'role', 'organisation', 'topic', 'title', 'summary', 'origin', 'photo', 'questions', 'links'];

const fail = (path, msg) => { throw new Error(`Invalid interview data at ${path}: ${msg}`); };

function exact(v, keys, path) {
  const proto = v && typeof v === 'object' && !Array.isArray(v) ? Object.getPrototypeOf(v) : undefined;
  if (proto !== Object.prototype && proto !== null) fail(path, 'must be a plain object');
  const own = Reflect.ownKeys(v);
  const ok = own.length === keys.length && keys.every((k) => 'value' in (Object.getOwnPropertyDescriptor(v, k) ?? {}));
  if (!ok) fail(path, `must have exactly the keys ${keys.join(', ')}`);
}

function text(v, path) {
  if (typeof v !== 'string' || v.length === 0) fail(path, 'must be a non-empty string');
  if (v !== v.trim()) fail(path, 'must not have leading or trailing whitespace');
  if (!v.isWellFormed() || HIDDEN.test(v)) fail(path, 'contains control or hidden characters');
  if (HTML.test(v)) fail(path, 'must not contain HTML or entities');
  if (EMAIL.test(v)) fail(path, 'must not contain email addresses');
  if (/(?:docs|sheets|drive|mail)\.google\.com|https?:\/\/|\/Users\//i.test(v) && !path.endsWith('.url')) fail(path, 'keep sources in the public links field');
  if (NOTE.test(v)) fail(path, 'looks like an internal note');
}

const slug = (v, path) => { if (typeof v !== 'string' || !SLUG.test(v)) fail(path, 'must be a lowercase ASCII slug with single hyphens'); };
const list = (v, path, nonEmpty) => { if (!Array.isArray(v) || (nonEmpty && v.length === 0)) fail(path, nonEmpty ? 'must be a non-empty array' : 'must be an array'); };
const posInt = (v, path) => { if (!Number.isSafeInteger(v) || v <= 0) fail(path, 'must be a positive integer'); };

function day(v, path) {
  const real = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  if (!real) fail(path, 'must be a real calendar day yyyy-mm-dd');
}

function link(l, path) {
  exact(l, ['label', 'url'], path);
  text(l.label, `${path}.label`);
  text(l.url, `${path}.url`);
  let u;
  try { u = new URL(l.url); } catch { fail(`${path}.url`, 'must be a valid URL'); }
  if (!/^https:\/\/[^\s]+$/.test(l.url) || u.protocol !== 'https:') fail(`${path}.url`, 'must use https');
  if (u.username || u.password) fail(`${path}.url`, 'must not contain credentials');
  if (PRIVATE_HOSTS.test(u.hostname)) fail(`${path}.url`, 'must not link to Google Drive or Docs');
}

export function validateInterviews(rows, hasPhoto) {
  if (typeof hasPhoto !== 'function') fail('hasPhoto', 'must be a function');
  list(rows, 'rows', true);
  const slugs = new Set();
  rows.forEach((r, i) => {
    const p = `rows[${i}]`;
    exact(r, ROW_KEYS, p);
    slug(r.slug, `${p}.slug`);
    if (slugs.has(r.slug)) fail(`${p}.slug`, `duplicate slug "${r.slug}"`);
    slugs.add(r.slug);
    day(r.published, `${p}.published`);
    for (const k of ['name', 'role', 'organisation', 'topic', 'title', 'summary', 'origin']) text(r[k], `${p}.${k}`);
    exact(r.photo, ['file', 'width', 'height', 'alt', 'credit'], `${p}.photo`);
    if (typeof r.photo.file !== 'string' || !FILE.test(r.photo.file)) fail(`${p}.photo.file`, 'must be a lowercase slug ending in .jpg or .webp');
    if (hasPhoto(r.photo.file) !== true) fail(`${p}.photo.file`, `photo "${r.photo.file}" not found`);
    posInt(r.photo.width, `${p}.photo.width`);
    posInt(r.photo.height, `${p}.photo.height`);
    text(r.photo.alt, `${p}.photo.alt`);
    text(r.photo.credit, `${p}.photo.credit`);
    list(r.questions, `${p}.questions`, true);
    const ids = new Set();
    r.questions.forEach((q, j) => {
      const qp = `${p}.questions[${j}]`;
      exact(q, ['id', 'label', 'question', 'answer'], qp);
      slug(q.id, `${qp}.id`);
      if (ids.has(q.id)) fail(`${qp}.id`, `duplicate id "${q.id}"`);
      ids.add(q.id);
      text(q.label, `${qp}.label`);
      text(q.question, `${qp}.question`);
      list(q.answer, `${qp}.answer`, true);
      q.answer.forEach((para, k) => text(para, `${qp}.answer[${k}]`));
    });
    list(r.links, `${p}.links`, false);
    r.links.forEach((l, j) => link(l, `${p}.links[${j}]`));
  });
  return structuredClone(rows).sort((a, b) =>
    a.published !== b.published ? (a.published < b.published ? 1 : -1) : a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
}
