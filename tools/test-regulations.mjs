// Regulations and CE (tools/regulations.mjs, tools/regulations-view.mjs): exact matching, no leaks across variants,
// public fields only, safe statuses, conditional checks and the reference page. Synthetic records in memory plus a
// validation pass over the published inputs. Run: node --no-warnings --test tools/test-regulations.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PENDING_STATUS, REG_FRAMEWORKS, REG_PATH, REG_REGISTER, platformOf, profilePath, recordFor, regulationsModel, robotChecks, validateFrameworks, validateRegister } from './regulations.mjs';
import { renderCeEvidenceLine, renderRegulationsPage, renderRobotRegulations } from './regulations-view.mjs';
import { FOOTER_LINKS, renderSiteFooterNav } from './footer-view.mjs';

const root = new URL('../', import.meta.url);
const readJson = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const SITE = 'https://whyhumanoid.com';

const rec = (over = {}) => ({
  id: 10, maker: 'Acme', robot: 'Walker A', profile: `${SITE}/humanoids/acme-walker-a-10/`, status: 'EU declaration located', variant: 'Walker A · type W1',
  evidence: 'Acme signed a declaration for type W1.', request: 'Match the nameplate with the declaration.', sources: { 'Acme · declaration': 'https://acme.example/doc.pdf' },
  physical_mark: 'Not inspected', shared_task: 'Not established by this review', reviewed: '2026-12-22', screen: 'Static page screened', screen_url: 'https://acme.example/internal-screen', ...over,
});
const ref = (no, anchor, over = {}) => ({ no, title: `Ref ${no}`, kind: 'Standard', market: 'European Union', environments: ['Human-Shared Factory'], question: `Question ${no}?`,
  origin: `https://humanoids.org/policy#${anchor}`, source: `https://official.example/${no}`, original_link_http: 200, original_link_title: 'internal title', ...over });
const REFS = [ref(1, 'iso-25785-1'), ref(2, 'iso-12100-risk-assessment'), ref(3, 'iso-3691-4-driverless-trucks'), ref(4, 'iso-13849-1-control-design'), ref(5, 'eu-cra-2024-2847', { market: 'European Union', environments: ['Home & Personal Care'] }), ref(6, 'unmapped-anchor', { market: 'United States' })];
const known = new Set(['/humanoids/acme-walker-a-10/', '/humanoids/acme-walker-a-pro-11/', '/humanoids/other-12/']);
const ids = new Map([['10', '/humanoids/acme-walker-a-10/'], ['11', '/humanoids/acme-walker-a-pro-11/'], ['12', '/humanoids/other-12/']]);

test('a record reaches only the page it names, never a sibling variant', () => {
  const m = regulationsModel({ register: [rec()], frameworks: REFS, knownPaths: known, idToPath: ids });
  assert.equal(recordFor(m, '/humanoids/acme-walker-a-10/').robot, 'Walker A');
  assert.equal(recordFor(m, '/humanoids/acme-walker-a-pro-11/'), null);
  const sibling = renderRobotRegulations({ rec: recordFor(m, '/humanoids/acme-walker-a-pro-11/'), name: 'Walker A Pro', refs: m.refs });
  assert.doesNotMatch(sibling, /type W1|acme\.example/);
  assert.match(sibling, /No CE review is recorded for Walker A Pro yet/);
});

test('path and id must agree; id alone is enough without a path', () => {
  const clash = regulationsModel({ register: [rec({ id: 11 })], frameworks: [], knownPaths: known, idToPath: ids });
  assert.equal(clash.records.length, 0);
  assert.match(clash.problems.join(' '), /catalogue id 11/);
  const byId = regulationsModel({ register: [rec({ profile: '', id: 12 })], frameworks: [], knownPaths: known, idToPath: ids });
  assert.equal(recordFor(byId, '/humanoids/other-12/').id, '12');
  const unpublished = regulationsModel({ register: [rec({ profile: `${SITE}/humanoids/gone-99/`, id: 99 })], frameworks: [], knownPaths: known, idToPath: ids });
  assert.equal(unpublished.records.length, 0);
  assert.equal(profilePath('https://elsewhere.example/humanoids/x/'), null);
  assert.equal(profilePath(`${SITE}/humanoids/x`), '/humanoids/x/');
});

test('internal screening columns never reach the model or the page', () => {
  const { records } = validateRegister([rec()]);
  assert.deepEqual(Object.keys(records[0]).sort(), ['evidence', 'id', 'maker', 'path', 'physical_mark', 'request', 'reviewed', 'robot', 'shared_task', 'sources', 'status', 'variant'].sort());
  const m = regulationsModel({ register: [rec()], frameworks: REFS, knownPaths: known, idToPath: ids });
  const html = renderRobotRegulations({ rec: recordFor(m, '/humanoids/acme-walker-a-10/'), name: 'Walker A', refs: m.refs }) + renderRegulationsPage(m).html;
  assert.doesNotMatch(html, /internal-screen|Static page screened|internal title|original_link/);
  assert.equal(validateFrameworks(REFS).some((r) => 'original_link_http' in r), false);
});

test('any safe status string is allowed; markup or empty statuses are rejected', () => {
  const { records } = validateRegister([rec({ status: 'Notified body named, scope unclear' })]);
  assert.equal(records[0].status, 'Notified body named, scope unclear');
  const html = renderRobotRegulations({ rec: { ...records[0], path: '/humanoids/acme-walker-a-10/' }, name: 'Walker A', refs: [] });
  assert.match(html, /Notified body named, scope unclear/);
  assert.throws(() => validateRegister([rec({ status: '' })]), /status/);
  assert.throws(() => validateRegister([rec({ status: '<b>CE</b>' })]), /status/);
  assert.throws(() => validateRegister([rec({ sources: { Doc: 'http://acme.example/doc.pdf' } })]), /https/);
  assert.throws(() => validateRegister([rec(), rec({ id: 11 })]), /two records/);
});

test('review pending reads as not reviewed; unknown is never a negative', () => {
  const pending = { ...validateRegister([rec({ status: PENDING_STATUS, reviewed: '', sources: {} })]).records[0] };
  const line = renderCeEvidenceLine(pending);
  assert.match(line, /Review pending<\/b> \(not reviewed yet\)/);
  assert.match(line, /href="#regulations"/);
  const section = renderRobotRegulations({ rec: pending, name: 'Walker A', refs: [] });
  assert.match(section, /has not been reviewed yet/);
  assert.match(section, /not evidence that the robot lacks CE marking/);
  assert.doesNotMatch(section, /Checked<\/dt>/);
  const none = renderCeEvidenceLine(null);
  assert.match(none, /No CE review is recorded for this model yet\. This is not evidence either way\./);
});

test('every section states the label and task limits and that a declaration is not machinery approval', () => {
  const r = { ...validateRegister([rec()]).records[0] };
  const html = renderRobotRegulations({ rec: r, name: 'Walker A', refs: [] });
  assert.match(html, /<section class="reg-robot" id="regulations"><h2>Regulations<\/h2>/);
  assert.match(html, /No physical label was inspected/);
  assert.match(html, /assessment of a task and a site is separate/);
  assert.match(html, /not an approval of the robot as machinery/);
  assert.match(html, /Variant covered<\/dt><dd>Walker A · type W1/);
  assert.match(html, /<time datetime="2026-12-22">22 December 2026<\/time>/);
  assert.match(html, /href="\/deployments\/safety\/">Safety &amp; Standards/);
  assert.doesNotMatch(html, /badge|score|certified|seal/i);
});

test('conditional checks follow the recorded platform and keep scope', () => {
  const refs = validateFrameworks(REFS);
  assert.equal(platformOf('Biped, two legs'), 'legged');
  assert.equal(platformOf('Wheeled base'), 'wheeled');
  assert.equal(platformOf(''), 'unknown');
  const titles = (p) => robotChecks(refs, p).flatMap((g) => g.items.map((i) => i.title));
  assert.ok(titles('legged').includes('Ref 1') && !titles('legged').includes('Ref 3'));
  assert.ok(titles('wheeled').includes('Ref 3') && titles('wheeled').includes('Ref 1'));
  assert.ok(titles('unknown').includes('Ref 1') && titles('unknown').includes('Ref 3'));
  const keys = robotChecks(refs, 'unknown').map((g) => g.key);
  assert.deepEqual(keys, ['site-risk', 'mobility', 'load', 'stopping', 'cyber']);
  const html = renderRobotRegulations({ rec: null, name: 'Walker A', platform: 'legged', refs });
  assert.match(html, /href="\/regulations\/#ref-2"/);
  assert.match(html, /href="https:\/\/official\.example\/2"/);
  assert.match(html, /screening prompts, not a list of obligations/);
});

test('reference page: explanations, official links before discovery, filters by progressive enhancement', () => {
  const m = regulationsModel({ register: [rec(), rec({ id: 12, profile: `${SITE}/humanoids/other-12/`, robot: 'Other', status: PENDING_STATUS, reviewed: '' })], frameworks: REFS, knownPaths: known, idToPath: ids });
  const { html, title, description } = renderRegulationsPage(m);
  assert.ok(title && description);
  for (const needle of ['Partly completed machinery', 'declaration of incorporation', 'Directive 2006/42/EC', '20 January 2027', 'ISO/CD 25785-1 is a draft', 'eur-lex.europa.eu/eli/dir/2006/42/oj/eng', 'eur-lex.europa.eu/eli/reg/2023/1230/oj/eng'])
    assert.ok(html.includes(needle), needle);
  assert.match(html, /href="\/humanoids\/acme-walker-a-10\/#regulations"/);
  assert.match(html, /href="\/deployments\/safety\/"/);
  for (const name of ['q', 'status', 'topic', 'market', 'setting']) assert.match(html, new RegExp(`name="${name}"`));
  assert.match(html, /<form class="reg-filters" data-reg-filter="models" hidden>/);
  assert.doesNotMatch(html, /<script/);
  const art = html.slice(html.indexOf('id="ref-6"'));
  assert.ok(art.indexOf('>Source<') < art.indexOf('Where it was found'), 'source before discovery link');
  assert.match(html, /id="ref-6" data-topic="other"/);
  assert.match(html, /data-market="united-states"/);
  assert.match(html, /data-setting="home-and-personal-care"/);
});

test('footer carries Regulations; the header nav does not', () => {
  assert.ok(FOOTER_LINKS.some(([l, h]) => l === 'Regulations' && h === REG_PATH));
  assert.match(renderSiteFooterNav(), /<a href="\/regulations\/">Regulations<\/a>/);
  const build = readFileSync(new URL('tools/build-pages.mjs', root), 'utf8');
  const header = build.match(/<header class="top">[\s\S]*?<\/header>/)[0];
  assert.doesNotMatch(header, /regulations/i);
});

test('the filter script is external, local and sends nothing', () => {
  const js = readFileSync(new URL('assets/regulations.js', root), 'utf8');
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|history\.|location\./);
  const css = readFileSync(new URL('assets/regulations.css', root), 'utf8');
  assert.doesNotMatch(css, /@import|url\(/);
});

test('the published inputs validate and place records on distinct pages', { skip: !existsSync(new URL(REG_REGISTER, root)) }, () => {
  const register = readJson(REG_REGISTER);
  const frameworks = existsSync(new URL(REG_FRAMEWORKS, root)) ? readJson(REG_FRAMEWORKS) : [];
  const { records, problems } = validateRegister(register);
  assert.equal(problems.length, 0, problems.join('; '));
  assert.equal(new Set(records.map((r) => r.path)).size, records.length);
  const refs = validateFrameworks(frameworks);
  assert.equal(new Set(refs.map((r) => r.no)).size, refs.length);
  const unmapped = refs.filter((r) => r.topics.includes('other')).map((r) => r.title);
  assert.deepEqual(unmapped, [], `references without a reviewed topic: ${unmapped.join(', ')}`);
});
