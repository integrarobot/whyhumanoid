// Why Humanoid? Daily: the ready-edition contract (Javier, 2 Dec 2026). Pure: no file, network or clock access; the
// caller passes `now` for every time-relative rule. Codex produces one reviewed "ready edition" JSON per weekday; the
// sender (tools/daily-send.mjs) validates it with editionProblems, renders it (tools/daily-edition-render.mjs), freezes
// it in a private directory outside Git and schedules it through Resend Broadcasts for 14:00 Europe/Madrid.
// Procedure: ops/daily-newsletter/sender.md.

export const EDITION_FORMAT = 'wh-daily-edition';
export const EDITION_VERSION = 1;
export const TIME_ZONE = 'Europe/Madrid';
export const SEND_HOUR = 14; // 14:00 Europe/Madrid: 13:00 UTC in winter (CET), 12:00 UTC in summer (CEST)
export const SCHEDULE_LEAD_MINUTES = 10; // a draft or a schedule closer than this to the send time is refused as late

// Six fixed topics, the approved handoff and private-queue vocabulary. The first five are the sections of the reviewed
// pilot preview (tools/daily-preview-view.mjs, DAILY_SECTIONS), in its order; Policy & Geopolitics is the sixth (the
// pilot had no Policy stories, which did not remove the theme). Safety and standards stories go under Policy when
// relevant. Only populated topics are rendered, always in this order.
export const TOPICS = [
  ['research', 'Research & Models'],
  ['industry', 'Industry & Products'],
  ['funding', 'Funding & Deals'],
  ['deployments', 'Deployments & Operations'],
  ['hardware', 'Hardware & Infrastructure'],
  ['policy', 'Policy & Geopolitics'],
];
export const TOPIC_IDS = TOPICS.map(([id]) => id);
export const topicTitle = (id) => TOPICS.find(([k]) => k === id)?.[1];

const TOP_KEYS = ['format', 'version', 'edition_id', 'date', 'subject', 'preheader', 'review', 'lead', 'stories'];
const TOP_OPTIONAL = ['intro', 'glance', 'editorial_note', 'product_update', 'lead_media'];
const REVIEW_KEYS = ['status', 'reviewer', 'reviewed_at'];
const LEAD_KEYS = ['id', 'title', 'summary', 'sources'];
const STORY_KEYS = ['id', 'topic', 'title', 'summary', 'sources'];
const STORY_OPTIONAL = ['intake_id'];
export const LIMITS = { subject: 120, preheader: 160, intro: 400, glance: 3, glanceLine: 160, title: 160, summary: 1200, leadSummary: 2000, reviewer: 80, sources: 4, stories: 24, id: 64, url: 2000 };

// The illustrative pilot (editorial/daily-preview.json) is never an edition.
const PILOT_LABEL = 'Pilot edition · Stories grouped into one illustrative day';
const SAMPLE_WORDS = /\b(?:pilot edition|illustrative day|sample edition|lorem ipsum|placeholder)\b/i;

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Private intake queue ids (Codex): news_ plus 20 lowercase hex characters. A story id is a slug or such an id; the
// optional intake_id keeps the provenance link to the exact intake item.
export const INTAKE_ID = /^news_[0-9a-f]{20}$/;
const STORY_ID = (id) => typeof id === 'string' && id.length <= LIMITS.id && (SLUG.test(id) || INTAKE_ID.test(id));
// C0 and C1 controls, zero-width and bidirectional formatting characters, and the byte order mark.
const CONTROL = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/;
const MARKUP = [
  [/\{\{|\}\}/, 'contains {{ or }} (provider merge syntax is reserved for the template)'],
  [/<\s*[a-z!/?]/i, 'contains markup'],
  [/&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/i, 'contains an HTML entity'],
  [/!\[|\]\(/, 'contains Markdown link or image syntax'],
  [/\bhttps?:\/\/|\bwww\./i, 'contains a web address (sources go in the sources list)'],
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}/i, 'contains an email address'],
];
const PRIVATE_HOST = /(?:^|\.)(?:docs\.google\.com|drive\.google\.com|sheets\.google\.com|localhost|local|internal|test|example|invalid)$/i;

// ---- Dates and the Europe/Madrid clock (Intl only, never a hardcoded offset) ----

const PARTS = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
export function madridParts(instant) {
  const o = Object.fromEntries(PARTS.formatToParts(instant).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
  return { year: o.year, month: o.month, day: o.day, hour: o.hour, minute: o.minute, second: o.second };
}
const pad = (n, w = 2) => String(n).padStart(w, '0');
export const madridDate = (instant) => { const p = madridParts(instant); return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`; };

export function isValidDate(s) {
  const m = DATE.exec(String(s ?? ''));
  if (!m) return false;
  const [y, mo, d] = m.slice(1).map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}
// 0 Sunday ... 6 Saturday, for a calendar date (no time zone involved).
export const weekdayOf = (date) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const isWeekday = (date) => isValidDate(date) && ![0, 6].includes(weekdayOf(date));
export const addDays = (date, n) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

// Offset of Europe/Madrid from UTC at an instant, in milliseconds (+1 h in CET, +2 h in CEST).
function offsetAt(ms) {
  const p = madridParts(new Date(ms));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

// The absolute instant of 14:00 Europe/Madrid on a calendar date. 14:00 is never inside a DST gap or overlap (those
// happen at 02:00 and 03:00), and the result is checked against the Intl clock before it is returned.
export function sendInstant(date, hour = SEND_HOUR) {
  if (!isValidDate(date)) throw new Error(`invalid date: ${date}`);
  const [y, m, d] = date.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d, hour, 0, 0);
  let t = wall - offsetAt(wall);
  const second = wall - offsetAt(t);
  if (second !== t) t = second;
  const p = madridParts(new Date(t));
  if (madridDate(new Date(t)) !== date || p.hour !== hour || p.minute !== 0 || p.second !== 0) throw new Error(`no single ${hour}:00 ${TIME_ZONE} instant on ${date}`);
  return new Date(t);
}

// Problems with sending the edition of `date` at 14:00 Europe/Madrid, judged at `now`: a weekday, today, and not late.
export function scheduleProblems(date, now) {
  if (!isValidDate(date)) return [`date: ${JSON.stringify(date)} is not a valid YYYY-MM-DD date`];
  const out = [];
  if (!isWeekday(date)) out.push(`date: ${date} is a ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekdayOf(date)]}; the daily is sent on weekdays only`);
  const today = madridDate(now);
  if (date !== today) out.push(`date: ${date} is not today in ${TIME_ZONE} (${today}); a stale or future edition is never sent`);
  const at = sendInstant(date);
  if (now.getTime() > at.getTime() - SCHEDULE_LEAD_MINUTES * 60_000) out.push(`time: too late to schedule ${date} for 14:00 ${TIME_ZONE} (${at.toISOString()}); the cut-off is ${SCHEDULE_LEAD_MINUTES} minutes before`);
  return out;
}

// ---- The edition ----

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const keysProblem = (at, v, keys, optional = []) => {
  const extra = Object.keys(v).filter((k) => !keys.includes(k) && !optional.includes(k));
  const missing = keys.filter((k) => !(k in v));
  return [
    ...(extra.length ? [`${at}: unknown field${extra.length > 1 ? 's' : ''} ${extra.join(', ')}`] : []),
    ...(missing.length ? [`${at}: missing ${missing.join(', ')}`] : []),
  ];
};

function textProblems(at, v, max) {
  if (typeof v !== 'string') return [`${at}: must be a string`];
  const out = [];
  if (!v.trim()) out.push(`${at}: is empty`);
  else if (v !== v.trim()) out.push(`${at}: has leading or trailing spaces`);
  if (/\s{2,}/.test(v)) out.push(`${at}: has repeated spaces or a line break`);
  if (v.length > max) out.push(`${at}: longer than ${max} characters`);
  if (CONTROL.test(v)) out.push(`${at}: contains a control, zero-width or bidirectional character`);
  for (const [re, why] of MARKUP) if (re.test(v)) out.push(`${at}: ${why}`);
  return out;
}

export function urlProblems(at, u) {
  if (typeof u !== 'string' || !u) return [`${at}: must be a non-empty string`];
  if (u.length > LIMITS.url) return [`${at}: longer than ${LIMITS.url} characters`];
  if (CONTROL.test(u) || /\s/.test(u)) return [`${at}: contains spaces or control characters`];
  if (/\{\{|\}\}/.test(u)) return [`${at}: contains {{ or }} (provider merge syntax is reserved for the template)`];
  if (/["'<>\\`]/.test(u)) return [`${at}: contains a quote, angle bracket, backslash or backtick`];
  let url;
  try { url = new URL(u); } catch { return [`${at}: not a valid URL`]; }
  const out = [];
  if (url.protocol !== 'https:' || !/^https:\/\//i.test(u)) out.push(`${at}: must be https`);
  if (url.username || url.password) out.push(`${at}: must not carry credentials`);
  if (/^[\d.]+$/.test(url.hostname) || url.hostname.startsWith('[')) out.push(`${at}: must name a public host, not an IP address`);
  else if (!url.hostname.includes('.') || PRIVATE_HOST.test(url.hostname)) out.push(`${at}: must be a public source (${url.hostname})`);
  if (url.port) out.push(`${at}: must not name a port`);
  return out;
}

// ---- Lead media (Javier, 21 Dec 2026): one reviewed image, or a video shown as its official still, for the lead only ----

export const LEAD_MEDIA_KEYS = ['type', 'image_url', 'url', 'alt', 'credit', 'credit_url', 'width', 'height'];
export const LEAD_MEDIA_LIMITS = { alt: 300, credit: 80, minSide: 200, maxSide: 8192, minRatio: 0.5, maxRatio: 4 };
const youtubeId = (url) => {
  if (url.hostname === 'www.youtube.com' && url.pathname === '/watch') return /^\?v=([\w-]{11})$/.exec(url.search)?.[1] ?? null;
  return url.hostname === 'youtu.be' ? /^\/([\w-]{11})$/.exec(url.pathname)?.[1] ?? null : null;
};
const isXPost = (url) => url.hostname === 'x.com' && /^\/\w{1,15}\/status\/\d{1,20}$/.test(url.pathname);
// The only image origins, each with its exact path shape (JPEG or PNG, which every email client draws), the media types
// it may carry, and the link it must point to, so a platform's image always leads to the post or video it came from.
const LEAD_IMAGE_SOURCES = [
  { host: 'pbs.twimg.com', path: /^\/media\/[\w-]+\.(?:jpe?g|png)$/, types: ['image', 'video'], link: isXPost, linkRule: 'must be the X post the image comes from (https://x.com/<account>/status/<id>)' },
  { host: 'pbs.twimg.com', path: /^\/(?:amplify_video_thumb\/\d+|ext_tw_video_thumb\/\d+\/pu)\/img\/[\w-]+\.(?:jpe?g|png)$/, types: ['video'], link: isXPost, linkRule: 'must be the X post the video comes from (https://x.com/<account>/status/<id>)' },
  { host: 'i.ytimg.com', path: /^\/vi\/([\w-]{11})\/(?:maxres|sd|hq|mq)default\.jpg$/, types: ['video'], link: (url, m) => youtubeId(url) === m[1], linkRule: 'must be the YouTube video of the thumbnail (https://www.youtube.com/watch?v=<id> or https://youtu.be/<id>)' },
  { host: 'whyhumanoid.com', path: /^\/assets\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png)$/, types: ['image', 'video'], link: () => true },
];

// A media link is a plain canonical address: no fragment, and no query (so no tracking) except a YouTube video's own id.
function mediaUrlProblems(at, u) {
  const out = urlProblems(at, u);
  if (out.length) return out;
  const url = new URL(u);
  if (url.href !== u) out.push(`${at}: must be written in its canonical form (${url.href})`);
  if (u.includes('#') || (u.includes('?') && !youtubeId(url))) out.push(`${at}: must not carry a query, tracking parameters or a fragment`);
  return out;
}

function leadMediaProblems(m) {
  const at = 'lead_media';
  if (!isObj(m)) return [`${at}: must be an object`];
  const out = keysProblem(at, m, LEAD_MEDIA_KEYS);
  if (!['image', 'video'].includes(m.type)) out.push(`${at}.type: must be image or video`);
  out.push(...textProblems(`${at}.alt`, m.alt, LEAD_MEDIA_LIMITS.alt), ...textProblems(`${at}.credit`, m.credit, LEAD_MEDIA_LIMITS.credit));
  const image = mediaUrlProblems(`${at}.image_url`, m.image_url);
  const link = mediaUrlProblems(`${at}.url`, m.url);
  out.push(...image, ...link, ...mediaUrlProblems(`${at}.credit_url`, m.credit_url));
  if (!image.length) {
    const url = new URL(m.image_url);
    const source = LEAD_IMAGE_SOURCES.find((s) => s.host === url.hostname && s.path.test(url.pathname));
    if (!source) out.push(`${at}.image_url: not an accepted image origin and path (JPEG or PNG on ${[...new Set(LEAD_IMAGE_SOURCES.map((s) => s.host))].join(', ')})`);
    else {
      if (!source.types.includes(m.type)) out.push(`${at}.type: this image is a video still, so the type must be video`);
      if (!link.length && !source.link(new URL(m.url), source.path.exec(url.pathname))) out.push(`${at}.url: ${source.linkRule}`);
    }
  }
  const { minSide, maxSide, minRatio, maxRatio } = LEAD_MEDIA_LIMITS;
  const sides = ['width', 'height'].filter((k) => !(Number.isInteger(m[k]) && m[k] >= minSide && m[k] <= maxSide));
  for (const k of sides) out.push(`${at}.${k}: must be the image's own size in whole pixels, ${minSide} to ${maxSide}`);
  if (!sides.length && (m.width / m.height < minRatio || m.width / m.height > maxRatio)) out.push(`${at}: the width to height ratio must be between ${minRatio} and ${maxRatio}`);
  return out;
}

// What both surfaces share: the link label, and a display size that keeps the aspect ratio and never enlarges the image.
export const leadMediaLabel = (m) => (m.type === 'video' ? 'Watch the video' : 'View the original image');
export function leadMediaSize(m, maxWidth, maxHeight = 640) {
  const scale = Math.min(1, maxWidth / m.width, maxHeight / m.height);
  return { width: Math.round(m.width * scale), height: Math.round(m.height * scale) };
}

function storyProblems(at, s, keys, maxSummary) {
  if (!isObj(s)) return [`${at}: must be an object`];
  const out = keysProblem(at, s, keys, STORY_OPTIONAL);
  if (!STORY_ID(s.id)) out.push(`${at}.id: must be a lowercase slug of at most ${LIMITS.id} characters or an intake id (news_ and 20 lowercase hex)`);
  if ('intake_id' in s && !(typeof s.intake_id === 'string' && INTAKE_ID.test(s.intake_id))) out.push(`${at}.intake_id: must be an intake id (news_ and 20 lowercase hex)`);
  else if (INTAKE_ID.test(s.id ?? '') && 'intake_id' in s && s.intake_id !== s.id) out.push(`${at}.intake_id: differs from the story id, which is itself an intake id`);
  if (keys.includes('topic') && !TOPIC_IDS.includes(s.topic)) out.push(`${at}.topic: must be one of ${TOPIC_IDS.join(', ')}`);
  out.push(...textProblems(`${at}.title`, s.title, LIMITS.title), ...textProblems(`${at}.summary`, s.summary, maxSummary));
  if (!Array.isArray(s.sources) || !s.sources.length) out.push(`${at}.sources: needs at least one source URL (facts come from sources only)`);
  else {
    if (s.sources.length > LIMITS.sources) out.push(`${at}.sources: at most ${LIMITS.sources}`);
    s.sources.forEach((u, i) => out.push(...urlProblems(`${at}.sources[${i}]`, u)));
    if (new Set(s.sources).size !== s.sources.length) out.push(`${at}.sources: repeats a URL`);
  }
  return out;
}

// Every string anywhere in the value, with its location (merge syntax is refused everywhere, keys included).
function* strings(v, at = '$') {
  if (typeof v === 'string') yield [at, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* strings(v[i], `${at}[${i}]`);
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) { yield [`${at} key`, k]; yield* strings(x, `${at}.${k}`); }
}

// All problems with a ready edition, located. `now` (a Date) enables the time-relative rules: the date must be today in
// Europe/Madrid (or, with `allowFuture`, today or later: preview and validate may run the day before) and the review
// must not be in the future. `sampleUrls` are the source URLs of the illustrative pilot.
export function editionProblems(e, { now, allowFuture = false, sampleUrls = [] } = {}) {
  if (!isObj(e)) return ['$: the edition must be a JSON object'];
  if ('sample' in e || 'label' in e || 'sections' in e || 'kicker' in e || 'note' in e || e.edition === 'Pilot edition') {
    return ['$: this is the illustrative pilot or a sample (editorial/daily-preview.json); it is never sent'];
  }
  const out = [];
  for (const [at, s] of strings(e)) if (/\{\{|\}\}/.test(s)) out.push(`${at}: contains {{ or }} (provider merge syntax is reserved for the template)`);
  out.push(...keysProblem('$', e, TOP_KEYS, TOP_OPTIONAL));
  if (e.format !== EDITION_FORMAT) out.push(`format: must be "${EDITION_FORMAT}"`);
  if (e.version !== EDITION_VERSION) out.push(`version: must be ${EDITION_VERSION}`);
  const dateOk = isValidDate(e.date);
  if (!dateOk) out.push(`date: ${JSON.stringify(e.date)} is not a valid YYYY-MM-DD date (${TIME_ZONE})`);
  else if (!isWeekday(e.date)) out.push(`date: ${e.date} is a weekend day; the daily is sent on weekdays only`);
  if (e.edition_id !== `wh-daily-${e.date}`) out.push(`edition_id: must be "wh-daily-<date>"${dateOk ? ` ("wh-daily-${e.date}")` : ''}`);
  out.push(...textProblems('subject', e.subject, LIMITS.subject), ...textProblems('preheader', e.preheader, LIMITS.preheader));
  if ('intro' in e) out.push(...textProblems('intro', e.intro, LIMITS.intro));
  if ('glance' in e) {
    if (!Array.isArray(e.glance) || !e.glance.length || e.glance.length > LIMITS.glance) out.push(`glance: when present, a list of 1 to ${LIMITS.glance} lines`);
    else e.glance.forEach((g, i) => out.push(...textProblems(`glance[${i}]`, g, LIMITS.glanceLine)));
  }
  // One reviewed first-party editorial announcement, separate from sector news.
  if ('editorial_note' in e) {
    const n = e.editorial_note;
    if (!isObj(n)) out.push('editorial_note: must be an object');
    else {
      out.push(...keysProblem('editorial_note', n, ['title', 'summary', 'url', 'link_label']));
      out.push(...textProblems('editorial_note.title', n.title, LIMITS.title));
      out.push(...textProblems('editorial_note.summary', n.summary, 1000));
      out.push(...textProblems('editorial_note.link_label', n.link_label, 80));
      out.push(...urlProblems('editorial_note.url', n.url));
      try {
        const url = new URL(n.url);
        if ([...url.searchParams.keys()].some(k => /^(?:token|access_token|api_key|key|password|secret|signature|sig|x-amz-.+)$/i.test(k))) out.push('editorial_note.url: must not contain credentials or signed access parameters');
      } catch {} // urlProblems reports malformed URLs.
    }
  }
  // Our own shipped product update is separate from the six news topics and their intake identities.
  if ('product_update' in e) {
    const u = e.product_update;
    if (!isObj(u)) out.push('product_update: must be an object');
    else {
      out.push(...keysProblem('product_update', u, ['title', 'summary', 'url', 'link_label']));
      out.push(...textProblems('product_update.title', u.title, LIMITS.title));
      out.push(...textProblems('product_update.summary', u.summary, 1000));
      out.push(...textProblems('product_update.link_label', u.link_label, 80));
      out.push(...urlProblems('product_update.url', u.url));
      try {
        const url = new URL(u.url);
        if (url.origin !== 'https://whyhumanoid.com' || url.search || url.hash || /^(?:\/(?:app|api|v1|mcp|operator|internal))(?:\/|$)/.test(url.pathname)) out.push('product_update.url: must be a public whyhumanoid page without query or fragment');
      } catch {} // urlProblems reports malformed URLs.
    }
  }
  if ('lead_media' in e) out.push(...leadMediaProblems(e.lead_media));
  if (SAMPLE_WORDS.test([e.subject, e.preheader, e.intro, ...(Array.isArray(e.glance) ? e.glance : [])].filter((x) => typeof x === 'string').join(' '))) out.push('subject: reads as a pilot, sample or placeholder');

  // Review: an unreviewed edition is refused.
  if (!isObj(e.review)) out.push('review: missing; an unreviewed edition is never sent');
  else {
    out.push(...keysProblem('review', e.review, REVIEW_KEYS));
    if (e.review.status !== 'reviewed') out.push(`review.status: must be "reviewed" (found ${JSON.stringify(e.review.status ?? null)}); an unreviewed edition is never sent`);
    out.push(...textProblems('review.reviewer', e.review.reviewer, LIMITS.reviewer));
    const at = e.review.reviewed_at;
    const t = typeof at === 'string' && INSTANT.test(at) ? Date.parse(at) : NaN;
    if (!Number.isFinite(t)) out.push('review.reviewed_at: must be an ISO 8601 instant with Z or an offset');
    else if (dateOk) {
      const day = madridDate(new Date(t));
      if (day !== e.date && day !== addDays(e.date, -1)) out.push(`review.reviewed_at: reviewed on ${day}; a review must be from the edition day or the day before`);
      if (now && t > now.getTime() + 5 * 60_000) out.push('review.reviewed_at: is in the future');
    }
  }

  // Content: a lead and at least one story under a fixed topic.
  const hasLead = isObj(e.lead);
  const stories = Array.isArray(e.stories) ? e.stories : [];
  if (!hasLead && !stories.length) out.push('$: the edition is empty (no lead and no stories)');
  if (!hasLead) out.push('lead: required');
  else out.push(...storyProblems('lead', e.lead, LEAD_KEYS, LIMITS.leadSummary));
  if (!Array.isArray(e.stories)) out.push('stories: must be a list');
  else if (!stories.length) out.push('stories: needs at least one story under a topic besides the lead');
  else if (stories.length > LIMITS.stories) out.push(`stories: at most ${LIMITS.stories}`);
  stories.forEach((s, i) => out.push(...storyProblems(`stories[${i}]`, s, STORY_KEYS, LIMITS.summary)));

  // The lead appears once; story ids and titles never repeat.
  const all = [...(hasLead ? [['lead', e.lead]] : []), ...stories.map((s, i) => [`stories[${i}]`, s])].filter(([, s]) => isObj(s));
  const seenId = new Map();
  const seenTitle = new Map();
  const seenIntake = new Map();
  for (const [at, s] of all) {
    // Each story's effective intake identity: its explicit intake_id and/or an id that is itself an intake id. One
    // intake item backs at most one story, whichever of the two fields names it (conflicts are reported above).
    const intake = new Set([s.intake_id, s.id].filter((v) => typeof v === 'string' && INTAKE_ID.test(v)));
    for (const v of intake) {
      if (seenIntake.has(v)) out.push(`${at}: the intake item "${v}" is already used by ${seenIntake.get(v)}`);
      else seenIntake.set(v, at);
    }
    if (typeof s.id === 'string') {
      if (seenId.has(s.id)) out.push(`${at}.id: duplicate story id "${s.id}" (first at ${seenId.get(s.id)})`);
      else seenId.set(s.id, at);
    }
    if (typeof s.title === 'string') {
      const k = s.title.toLowerCase();
      if (seenTitle.has(k)) out.push(`${at}.title: repeats the title of ${seenTitle.get(k)}`);
      else seenTitle.set(k, at);
    }
  }

  // Derived from the illustrative pilot: half or more of its sources are the pilot's.
  const urls = all.flatMap(([, s]) => (Array.isArray(s.sources) ? s.sources : []));
  const sample = new Set(sampleUrls);
  if (urls.length && sample.size && urls.filter((u) => sample.has(u)).length * 2 >= urls.length) out.push('$: most sources are those of the illustrative pilot (editorial/daily-preview.json); it is never sent');

  if (now && dateOk) {
    const today = madridDate(now);
    if (e.date < today) out.push(`date: ${e.date} is before today in ${TIME_ZONE} (${today}); a stale edition is never sent`);
    else if (e.date > today && !allowFuture) out.push(`date: ${e.date} is not today in ${TIME_ZONE} (${today}); only today's edition is drafted or scheduled`);
  }
  return [...new Set(out)];
}

export function assertEdition(e, opts) {
  const problems = editionProblems(e, opts);
  if (problems.length) {
    const err = new Error(`the edition is not ready (${problems.length} problem${problems.length > 1 ? 's' : ''}):\n- ${problems.join('\n- ')}`);
    err.problems = problems;
    throw err;
  }
  return e;
}

// Populated topics in their fixed order, each with its stories in edition order.
export const populatedTopics = (e) => TOPICS.map(([id, title]) => ({ id, title, stories: e.stories.filter((s) => s.topic === id) })).filter((t) => t.stories.length);

// Canonical JSON: keys sorted at every level, two-space indent, final newline. The frozen edition.json is these bytes.
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
export const canonicalJson = (v) => `${JSON.stringify(sortKeys(v), null, 2)}\n`;

// The deterministic, owned broadcast name: date plus the first 12 hex characters of the content digest.
export const broadcastName = (date, digest) => `wh-daily-${date}-${digest.slice(0, 12)}`;
