// Public editorial material only. This module never reads the workbook or a subscriber export.
import { readFileSync, existsSync } from 'node:fs';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
export const NEO = '/neo/';
export const ROBOT = '/humanoids/1x-neo-home-robot-1/';
export const DATA = '/data/robots/1x-neo-home.json';
export const FEED = '/neo/feed.xml';
const check = (v, msg) => { if (!v) throw new Error('NEO · ' + msg); };
const key = /^[a-z][a-z0-9-]*$/;
const iso = date => /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;
const unique = (set, id) => {
  check(!set.has(id), 'duplicate ' + id);
  set.add(id);
};
export const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
function safeLink(url) {
  const u = new URL(url);
  check(u.protocol === 'https:' && !u.username && !u.password && !u.port &&
    !/[\s\\]/.test(url) && !/[?&](?:email|token|key|auth|utm_\w+)=/i.test(url), 'invalid source URL');
  return url;
}
const fields = (row, allow) => {
  const match = Object.keys(row).filter(k => !allow.split(' ').includes(k));
  check(!match.length, 'unexpected fields ' + match.join(', '));
};
function safeCopy(value, max = 350) {
  check(typeof value === 'string' && value.trim() && value.length <= max &&
    !/(?:@|https?:|www\.|[\d (]+[-. ][\d ()-]{7,}|[<>])/i.test(value), 'review the public summary for private data or links');
}
export const controlModes = ['autonomous', 'user_control', 'assisted', 'scripted', 'mixed', 'unknown'];
// Public post IDs survive a display-name change, a short YouTube URL and a different carousel slide.
function sourceKey(u) {
  const host=u.hostname.replace(/^(?:www|m|mobile)\./, '');
  if (host === 'x.com' || host === 'twitter.com') {
    const post=u.pathname.match(/^\/[A-Za-z0-9_]{1,15}\/status\/(\d{15,22})(?:\/video\/[1-4])?\/?$/);
    check(post, 'X permalink');
    return 'x:'+post[1];
  }
  if (host === 'instagram.com') {
    const post=u.pathname.match(/^\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([-\w]{11})\/?$/);
    check(post, 'Instagram permalink');
    return 'instagram:'+post[1];
  }
  if (host === 'youtube.com' || host === 'youtu.be') {
    const id=host==='youtu.be' ? u.pathname.slice(1) : u.pathname==='/watch' ? u.searchParams.get('v') :
      u.pathname.match(/^\/(?:shorts|live)\/([-\w]{11})\/?$/)?.[1];
    check(typeof id==='string' && /^[-\w]{11}$/.test(id),'YouTube permalink');
    return 'youtube:'+id;
  }
  return u.href;
}
const relationships = ['connected','developer','customer','undisclosed'];
function recipientURL(url, urls) {
  const u = new URL(safeLink(url));
  check(!u.hash && (!u.searchParams.size || (u.hostname === 'www.youtube.com' &&
    /^\?v=[-\w]{11}$/.test(u.search))), 'use a public permalink without tracking');
  check(!/%(40|2f|5c)|@/i.test(u.pathname) && !/^(?:www\.)?(?:t\.co|bit\.ly|tinyurl\.com|lnkd\.in)$/.test(u.hostname), 'use the original permalink');
  unique(urls, sourceKey(u));
  check(!/(?:^|\.)1x\.tech$/i.test(u.hostname) && !/^\/(?:1x_tech|radbackwards|1x\.technologies|BerntBornich|Kenny___Rose|_sam_sinha_)\//i.test(u.pathname), 'keep company and staff posts out of the owner count');
}

// A public statement of receipt is a lead for follow-up, never an observation of a home task.
function checkReceipts(items, date, sources, clips, team) {
  const claimed = new Set(items.flatMap(r=>r.sources));
  const otherSources = Object.entries(sources).filter(([id])=>!claimed.has(id)).map(([,s])=>s.url);
  const urls = new Set([...clips,...otherSources].map(url=>sourceKey(new URL(url))));
  const ids = new Set();
  for (const r of items) {
    fields(r, 'id title published reviewed observed evidence relationship programme acquisition home_use control summary limits sources related_staff_post_id control_claim');
    check(/^receipt-[a-z0-9-]+$/.test(r.id), 'receipt id');
    unique(ids,r.id);
    check(r.evidence === 'recipient_account' && relationships.includes(r.relationship), 'first-hand disclosure');
    check(r.control === 'unknown' && r.home_use === null, 'record task evidence separately');
    check([null,'purchase','loan','gift','subscription'].includes(r.acquisition), 'receipt terms');
    check([r.published,r.reviewed].every(iso) && r.published <= r.reviewed && r.reviewed <= date &&
      (r.observed === null || (iso(r.observed) && r.observed <= r.published)), 'receipt dates');
    safeCopy(r.title,90);
    safeCopy(r.summary);
    safeCopy(r.limits);
    if (r.programme !== null) safeCopy(r.programme,60);
    check(Array.isArray(r.sources) && r.sources.length && sources[r.sources[0]]?.published === r.published, 'dated original required');
    for (const k of r.sources) {
      const s = sources[k];
      check(s?.publisher === 'NEO recipient' && iso(s.published) && s.checked <= r.reviewed, 'recipient source');
      recipientURL(s.url,urls);
    }
    if (r.control_claim !== undefined) {
      const c = r.control_claim;
      fields(c, 'mode source scope independently_verified');
      check(controlModes.includes(c.mode) && c.mode !== 'unknown' && c.independently_verified === false &&
        c.scope === 'original_post' && r.sources.slice(1).includes(c.source) &&
        sources[c.source].published >= r.published, 'attribute control to a dated recipient reply');
    }
    check(r.related_staff_post_id === null || team.some(t=>t.id===r.related_staff_post_id), 'unknown team reference');
  }
  return ids.size;
}
// Redacted summaries only. No person, household address, files, raw submission or review notes.
export function checkReports(items, date, archive = []) {
  const ids = new Set(), urls = new Set(archive.map(url=>sourceKey(new URL(url))));
  for (const row of items) {
    fields(row, 'id case_key observed published reviewed url task control version evidence relationship result attempts completed interventions elapsed_minutes human_minutes');
    check(/^obs-[a-z0-9-]+$/.test(row.id) && /^home-[a-z0-9]{6,12}$/.test(row.case_key), 'observation or anonymous case key');
    unique(ids, row.id);
    recipientURL(row.url,urls);
    check([row.observed, row.published, row.reviewed].every(iso) && row.observed <= row.published &&
      row.published <= row.reviewed && row.reviewed <= date, 'observation dates');
    check(['owner_account','independently_corroborated'].includes(row.evidence), 'moderated observation required');
    check(relationships.includes(row.relationship), 'relationship required');
    check(controlModes.includes(row.control), 'control mode required');
    safeCopy(row.task, 90);
    safeCopy(row.result);
    if (row.version !== null) safeCopy(row.version, 50);
    for (const k of ['attempts','completed','interventions','elapsed_minutes','human_minutes']) {
      const n = row[k];
      check(n === null || (Number.isFinite(n) && n >= 0 && (k.endsWith('_minutes') || Number.isInteger(n))), 'missing or invalid ' + k);
    }
    check(row.attempts !== 0 && (row.completed === null || (row.attempts !== null && row.completed <= row.attempts)), 'inconsistent attempts');
    check(row.control !== 'autonomous' || row.interventions === 0, 'autonomy needs evidence of zero interventions');
  }
  return new Set(items.map(x => x.case_key)).size;
}

export function clipURL(clip) {
  const { platform, id, author, slide } = clip;
  check(/^[A-Za-z0-9_.-]+$/.test(author), 'author');
  if (platform === 'X') {
    check(/^\d{15,22}$/.test(id) && author === '1x_tech' && !slide, 'X post');
    return `https://x.com/1x_tech/status/${id}`;
  }
  check(/^[\w-]{11}$/.test(id), 'short code');
  if (platform === 'YouTube') {
    check(author === '1X-tech' && !slide && Number.isInteger(clip.seconds) && clip.seconds > 0, 'YouTube upload');
    return `https://www.youtube.com/watch?v=${id}`;
  }
  check(platform === 'Instagram' && (slide === undefined || (Number.isInteger(slide) && slide >= 1 && slide <= 20)), 'Instagram post');
  return `https://www.instagram.com/${author}/${slide ? 'p' : 'reel'}/${id}/${slide ? '?img_index=' + slide : ''}`;
}

export function assemble(site, record = read('record.json'), media = read('media.json'), photos = read('photos.json')) {
  fields(record, 'schema_version updated robot rollout commercial specifications software lab evidence decisions changes channels coverage sources timeline product_faq');
  const { updated, sources, rollout, commercial, specifications, software, lab, timeline, changes, evidence } = record;
  fields(record.robot, 'id name company model canonical manufacturer');
  fields(rollout, 'status as_of first_delivery_month units_delivered households_served public_delivery_date region eligibility priority phases sources');
  for (const phase of rollout.phases) fields(phase, 'title time status body');
  fields(commercial, 'market currency reservation ownership subscription_per_month advertised_warranty_years_ownership subscription_term_months final_delivered_cost deposit_refund_days_after_invitation_sent terms_updated sources');
  fields(specifications, 'scope sources height_in mass_lb lift_lb carry_lb per_arm_lb walking_m_s max_running_m_s battery_Wh battery_comparison runtime_h charge_minutes_per_hour_claimed ingress hand_dof sensors connectivity compute');
  fields(specifications.ingress, 'body hands');
  const battery = specifications.battery_comparison;
  fields(battery, 'status faq_kWh faq_Wh difference_Wh delivered_unit_Wh');
  check(battery.status === 'conflicting_manufacturer_figures' && battery.delivered_unit_Wh === null &&
    [specifications.battery_Wh,battery.faq_Wh,battery.difference_Wh].every(n=>Number.isSafeInteger(n) && n>0) &&
    Number.isFinite(battery.faq_kWh) && battery.faq_kWh*1000 === battery.faq_Wh &&
    Math.abs(specifications.battery_Wh-battery.faq_Wh) === battery.difference_Wh, 'check battery units, sources and difference');
  const faq = record.product_faq;
  fields(faq, 'evidence checked sources additional_subscription_required_after_purchase subscription_end_options cooking_initially_restricted whole_robot_waterproof use autonomy_default_claimed data_for_requests improvement_sharing_opt_out_claimed opt_out_covers_live_corrections independently_verified');
  check(faq.evidence === 'manufacturer_reported' && faq.independently_verified === false &&
    iso(faq.checked) && faq.checked <= updated && ['product','order'].every(k=>faq.sources.includes(k) &&
      sources[k]?.publisher==='1X' && sources[k].checked===faq.checked), 'dated manufacturer FAQ');
  check(faq.additional_subscription_required_after_purchase === false &&
    Array.isArray(faq.subscription_end_options) && faq.subscription_end_options.join(',') === 'extend,return' &&
    faq.cooking_initially_restricted === true && faq.whole_robot_waterproof === false &&
    faq.autonomy_default_claimed === true && faq.improvement_sharing_opt_out_claimed === true &&
    faq.opt_out_covers_live_corrections === null, 'review buyer copy against the FAQ');
  safeCopy(faq.use);
  safeCopy(faq.data_for_requests);
  fields(specifications.hand_dof, 'product_sheet v3_including_wrist v3_fingers_palm v3_wrist v4');
  fields(software, 'date release os sdk sdk_platform cpp_endpoints control expert_mode_in_core independently_verified sources companion');
  const companion = software.companion;
  fields(companion,'scope response_seconds_claimed previous_response_seconds_claimed context_hours_up_to recognition memory corrections retention_days training_opt_out');
  for(const window of [companion.response_seconds_claimed,companion.previous_response_seconds_claimed]) {
    check(Array.isArray(window) && window.length===2 && window.every(n=>Number.isFinite(n) && n>=0) && window[0]<=window[1], 'response time range');
  }
  check(Number.isFinite(companion.context_hours_up_to) && companion.context_hours_up_to>0 && companion.retention_days===null && companion.training_opt_out===null, 'do not infer data retention or consent');
  fields(lab, 'published model evidence attempts_per_task metric tasks sources');
  for (const item of lab.tasks) {
    fields(item, 'task percent');
    check(Number.isFinite(item.percent) && item.percent >= 0 && item.percent <= 100, 'trial percentage');
  }
  fields(evidence, 'reviewed_through rule unknown owner_reports recipient_reports maker_demo');
  const film = evidence.maker_demo;
  fields(film, 'id published evidence source sources seconds rows columns panels visible claim limit control attempts completed interventions success_rate households');
  check(key.test(film.id) && film.evidence==='manufacturer_reported' && film.control==='unknown' &&
    film.sources[0]===film.source && iso(film.published) && film.published===sources[film.source]?.published &&
    film.published<=evidence.reviewed_through, 'maker footage attribution');
  check([film.seconds,film.rows,film.columns,film.panels].every(n=>Number.isInteger(n) && n>0) &&
    film.rows*film.columns===film.panels, 'maker film layout');
  check([film.attempts,film.completed,film.interventions,film.success_rate,film.households].every(n=>n===null),
    'a video grid cannot supply task statistics');
  for(const text of [film.visible,film.claim,film.limit]) safeCopy(text);
  for (const entry of timeline) fields(entry, 'date title text sources');
  for (const entry of changes) fields(entry, 'date id title text section sources');
  for (const entry of record.decisions) fields(entry, 'title text sources');
  for (const channel of record.channels) fields(channel, 'platform url index');
  for (const k of ['units_delivered','households_served']) {
    check(rollout[k] === null || (Number.isSafeInteger(rollout[k]) && rollout[k] >= 0), 'unknown rollout numbers must be null');
  }
  check(!rollout.public_delivery_date || iso(rollout.public_delivery_date), 'publication date');
  check(changes.length && changes[0].date === updated && changes.every((v,i)=>!i || v.date <= changes[i-1].date), 'newest change first');
  check(specifications.hand_dof.v3_including_wrist === specifications.hand_dof.v3_fingers_palm + specifications.hand_dof.v3_wrist, 'V3 wrist scope');
  check(iso(updated) && record.robot.canonical === site + ROBOT && evidence.reviewed_through <= updated, 'edition');
  const sourceURLs = new Set();
  for (const [k, item] of Object.entries(sources)) {
    fields(item, 'publisher title published url checked');
    check(key.test(k) && iso(item.checked) && item.checked <= updated && (!item.published ||
      (iso(item.published) && item.published <= item.checked)), 'source dates ' + k);
    unique(sourceURLs, safeLink(item.url));
  }
  for (const item of [rollout, commercial, specifications, software, lab, faq, film, ...record.decisions, ...timeline, ...changes]) {
    check(item.sources.length && item.sources.every(k => Object.hasOwn(sources, k)), 'unknown source');
    if (item.date) check(iso(item.date) && item.date <= updated, 'entry date');
  }
  check(iso(evidence.reviewed_through) && iso(rollout.as_of) && rollout.as_of <= updated, 'cut dates');
  const changeIds = new Set();
  for (const entry of changes) {
    check(key.test(entry.id) && ['homes','buyer','lab','story','gallery','films','software','reports','sources'].includes(entry.section), 'update target');
    unique(changeIds, entry.id);
  }
  const clips = new Set(), posts = new Set(), gallery = new Set();
  const videos = media.map(item => {
    fields(item, 'platform id published title topic author seconds slide');
    const url = clipURL(item);
    unique(clips, url);
    posts.add(item.platform + '-' + item.id);
    check(iso(item.published) && item.published <= updated && item.title && item.topic, 'video metadata');
    return { ...item, url, collaboration: item.platform === 'Instagram' && item.author !== '1x.technologies' };
  }).sort((a,b) => b.published.localeCompare(a.published));
  const viewing_guide = [
    ['8HwGn8u5sww', 'Who gets one?', 'Look for the handover. What would you still need to see a week later?'],
    ['QRyXV3csReA', 'What can it hold?', 'Watch the fingers and the wrist. Can you tell how heavy each object is?'],
    ['lS_z60kjVEk', 'How does it learn?', 'Compare the predicted motion with a physical attempt. Then check the success rates by task below.'],
  ].map(([id,question,prompt])=>{
    const clip = videos.find(v=>v.platform==='YouTube' && v.id===id);
    check(clip, 'missing viewing guide film');
    return {id, question, prompt};
  });
  const team = read('designer.json').map(item => {
    fields(item, 'id published topic title note seconds');
    check(/^\d{15,22}$/.test(item.id) && iso(item.published) && item.published <= updated &&
      Number.isInteger(item.seconds) && item.seconds > 0 && item.title && item.topic && item.note, 'team video');
    const url = 'https://x.com/radbackwards/status/' + item.id;
    unique(clips, url);
    return { ...item, url, platform: 'X', author:'radbackwards', relationship:'1X team' };
  });
  const staff_archive = {
    account:'https://x.com/radbackwards', name:'Dar Sleeper', role:'Chief Designer at 1X',
    scope:'Selected public NEO posts and production context. A team account, separate from official channels and household reports.',
    duration_source:'https://x2twitter.com/', checked:'2026-12-30', videos:team
  };
  const images = photos.map(({ id, caption, original }) => {
    const generation = id.split('-')[0];
    check(key.test(id) && caption && original && ['home','gamma','beta'].includes(generation), 'photograph');
    unique(gallery, id);
    for (const size of ['', '-sm']) {
      check(existsSync(new URL(`../../assets/neo/press/${id}${size}.jpg`, import.meta.url)), 'missing image ' + id);
    }
    // Link to the editorial context. The press kit is not a reusable open image dataset.
    return {id, generation, caption, credit: 'Courtesy of 1X', source: sources.press.url, page: site + NEO + '#photo-' + id};
  });
  const recipient_report_count = checkReceipts(evidence.recipient_reports, evidence.reviewed_through, sources, clips, team);
  const reviewed_homes = checkReports(evidence.owner_reports, evidence.reviewed_through, [...clips, ...sourceURLs]);
  for (const channel of record.channels) {
    safeLink(channel.url);
    safeLink(channel.index);
    check(videos.some(v => v.platform === channel.platform), 'missing channel');
  }
  return {
    ...record, article: site + NEO, feed: site + FEED, staff_archive,
    evidence: { ...evidence, recipient_report_count, reviewed_homes, report_count: evidence.owner_reports.length, control_modes: controlModes },
    media: { posts: posts.size, placements: videos.length, videos, images, viewing_guide },
  };
}

export function rss(data) {
  const xml = escape;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>NEO at home | whyhumanoid</title><link>${xml(data.article)}</link>
<atom:link href="${xml(data.feed)}" rel="self" type="application/rss+xml"/>
<description>Reviewed changes to 1X NEO deliveries, home reports and evidence.</description><language>en</language>
${data.changes.map(entry => `<item><title>${xml(entry.title)}</title>
<link>${xml(data.article + '#' + entry.section)}</link>
<guid isPermaLink="false">whyhumanoid-neo-${xml(entry.id)}</guid>
<pubDate>${new Date(entry.date + 'T00:00:00Z').toUTCString()}</pubDate>
<description>${xml(entry.text + ' ' + entry.sources.map(k => data.sources[k].url).join(' '))}</description></item>`).join('\n')}
</channel></rss>\n`;
}
