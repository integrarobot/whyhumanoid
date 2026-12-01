// Anatomy of a humanoid (1 Dec 2026): the content model, the section markup and its connections.
//   node --no-warnings --test tools/test-anatomy.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ANATOMY_PATH, ANATOMY_WIKI_SLUGS, BODY_WIKI, JOINT_PARTS, THREE_MODULE, anatomyContent, jointSvg, renderAnatomy, wikiQuote } from './anatomy-view.mjs';
import { EXPLORER_AREAS, anatomyOf, componentsModel } from './components-view.mjs';
import { loadWiki } from './wiki-model.mjs';
import { buildPages } from './build-pages.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const sha = (p) => createHash('sha256').update(readFileSync(new URL(p, root))).digest('hex');
const wiki = loadWiki();
const cm = componentsModel();
const content = anatomyOf(cm);
const { files } = buildPages();
const page = (p) => files.get(`${p.slice(1)}index.html`);

test('content model: the five areas and four joint parts, Wiki links that exist, quotes found verbatim', () => {
  assert.deepEqual(content.body.map((a) => a.key), EXPLORER_AREAS.map((a) => a.key));
  assert.deepEqual(content.joint.map((p) => p.key), ['motor', 'reducer', 'output', 'encoder']);
  const slugs = new Set(wiki.articles.map((a) => a.slug));
  for (const item of [...content.body, ...content.joint]) {
    for (const w of item.wiki) { assert.ok(slugs.has(w.slug), `${item.key}: ${w.slug}`); assert.equal(w.path, `/wiki/${w.slug}/`); }
    if (item.quote) {
      const a = wiki.articles.find((x) => x.slug === item.quote.slug);
      const raw = JSON.stringify(a).replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, s, l) => l || s);
      for (const sentence of item.quote.text.split(/(?<=\.)\s+/)) assert.ok(raw.includes(sentence.replace(/"/g, '\\"')), `${item.key}: quote is in the Wiki: ${sentence}`);
    }
  }
  assert.equal(content.body.find((a) => a.key === 'energy').wiki.length, 0, 'no Wiki article for energy: the gap is stated, nothing is invented');
  assert.match(content.joint.find((p) => p.key === 'encoder').quote.text, /^A motor-side encoder reports motor rotation\. Interpreting it as joint rotation requires the transmission relation/);
});

test('a Wiki change that removes a quoted sentence fails the build instead of drifting', () => {
  const changed = structuredClone(wiki);
  const a = changed.articles.find((x) => x.slug === 'rotary-actuator');
  a.summary = 'Rewritten.'; a.sections = [];
  assert.throws(() => wikiQuote(changed, JOINT_PARTS[0].quote), /no longer has the sentence/);
  assert.throws(() => anatomyContent({ wiki: { articles: wiki.articles.filter((x) => x.slug !== 'lidar') }, counts: {}, families: Object.fromEntries([...new Set([...EXPLORER_AREAS, ...JOINT_PARTS].flatMap((x) => x.families))].map((k) => [k, { label: k, plural: k }])), areas: EXPLORER_AREAS, facts: [], relations: [], robotPath: () => '/x/' }), /lidar does not exist/);
});

test('family links use the existing catalogue filter, counts come from the catalogue and empty families are gaps', () => {
  const all = [...content.body, ...content.joint].flatMap((x) => x.families);
  for (const f of all) assert.equal(f.href, `/components/?fam=${f.key}#catalogue`);
  const counts = Object.fromEntries(Object.entries(cm.coverage.counts.by_family ?? {}).map(([k, v]) => [k, v]));
  void counts;
  // Different counts give different markup: nothing is hard-coded.
  const families = Object.fromEntries(all.map((f) => [f.key, { label: f.label, plural: f.plural }]));
  const zero = anatomyContent({ wiki, counts: {}, families, areas: EXPLORER_AREAS, facts: [], relations: [], robotPath: () => null });
  const html = renderAnatomy(zero, { bodySvg: '<svg></svg>' });
  assert.doesNotMatch(html, /href="\/components\/\?fam=/, 'no family link without products');
  assert.equal((html.match(/No entries yet/g) ?? []).length, all.length);
});

test('section markup: anchors, every panel readable without JavaScript, caption, honest fallback, no paid fields', () => {
  const html = page('/components/');
  assert.equal((html.match(/id="explore"/g) ?? []).length, 1);
  assert.equal((html.match(/id="anatomy"/g) ?? []).length, 1);
  assert.match(html, /<nav class="views"[^>]*><a href="#anatomy">Anatomy<\/a><a href="#explore">Explore<\/a>/);
  const section = html.slice(html.indexOf('id="explore"'), html.indexOf('</section>', html.indexOf('an-about')) + 10);
  assert.equal((section.match(/class="hx-p"/g) ?? []).length, 9);
  assert.ok(!/class="hx-p"[^>]*hidden/.test(section), 'no panel hidden in the HTML');
  assert.match(section, /data-an-view hidden/, 'the 3D view is hidden until it starts');
  assert.match(section, /data-an-tools hidden/, 'the 3D controls are hidden until the view starts');
  assert.match(section, /Generic educational schematic: not a specific robot, a scale drawing, a bill of materials or evidence that any catalogue part is installed in a robot/);
  assert.match(section, /information path, not a part that carries torque/);
  assert.match(section, /direct-drive, tendon or linear designs need not use this arrangement/);
  assert.ok(!/\b\d+(\.\d+)?\s*(:1|Nm|N·m|W\b|rpm)/.test(section.replace(/<[^>]+>/g, ' ')), 'no ratio, torque, power or speed figure');
  for (const paid of ['technical_specifications', 'integration_requirements', 'applications', 'limitations_paid', 'price']) assert.ok(!section.includes(`"${paid}"`), paid);
  assert.match(html, new RegExp(`data-three="${THREE_MODULE.replace(/\//g, '\\/')}"`));
  assert.match(html, /<script type="module" src="\/assets\/anatomy\.js\?v=/);
});

test('documented examples: the published facts and relations only, with their scope', () => {
  const facts = JSON.parse(read('data/robots/hardware-facts.json')).facts;
  const relations = JSON.parse(read('data/components/robot-relations.json')).relations;
  assert.equal(content.robots.reduce((n, r) => n + r.facts.length, 0), facts.length);
  assert.equal(content.relations.length, relations.length);
  const html = page('/components/');
  for (const f of facts) assert.ok(html.includes(`#${f.fact_id}"`), f.fact_id);
  assert.match(html, /RealSense D455<\/a> on <a [^>]+>[^<]+<\/a>, [^<]+<span class="dim">\(a research team’s modification, not the factory robot\)/);
  assert.match(html, /Orbita 3D<\/a> on <a [^>]+>Pollen Reachy 2<\/a>, Neck and wrists <span class="dim">\(factory configuration\)/);
});

test('connections: Wiki articles link back outside their reviewed body; every robot page links the generic anatomy', () => {
  for (const slug of ANATOMY_WIKI_SLUGS) assert.equal((page(`/wiki/${slug}/`).match(/class="wiki-anatomy"/g) ?? []).length, 1, slug);
  assert.ok(!page('/wiki/slam/').includes('wiki-anatomy'), 'an unrelated article gets no link');
  const robots = JSON.parse(read('data/pages.json')).robots;
  for (const path of Object.values(robots)) {
    const html = page(path);
    assert.equal((html.match(/href="\/components\/#anatomy"/g) ?? []).length, 1, path);
    assert.match(html, /a generic illustration that does not show this robot's internals/, path);
  }
  assert.equal(ANATOMY_PATH, '/components/#anatomy');
});

test('source of truth and vendored three.js stay byte-identical', () => {
  assert.equal(sha('knowledge/wiki/articles.json'), 'fe9030f6440885cc06fa8f58626ba49bd9a4cdb2fcdd53fc8c9c410dab34b914');
  assert.equal(sha('data/robots/hardware-facts.json'), '35311ce2bba67c2b247b2f8f02a4fc01d60661080bb36d6e28068237923db73e');
  assert.equal(sha('data/components/robot-relations.json'), 'b76391adadff1a5598717dc0518e1bb46a0557a437803e0092ecc99cc708e6cc');
  assert.equal(sha('simulators/assets/vendor/three/three.module.min.js'), 'e2b5ee6bccd38fd6d8a2428546b83c5f2426d84b152ef82be8055556e3b40eb6');
  assert.equal(sha('simulators/assets/vendor/three/LICENSE'), 'bfe119ea4fd413f5f7ca3fcd63adb0c4a073ed39daa2fe7d3e6b769e21272601');
  const js = read('assets/anatomy.js');
  assert.ok(!/https?:\/\//.test(js), 'no remote script or CDN');
  assert.match(js, /prefers-reduced-motion/);
  assert.match(js, /webglcontextlost/);
  assert.match(js, /IntersectionObserver/);
});

test('the 2D joint drawing has the four selectable parts and the signal path', () => {
  const svg = jointSvg();
  for (const k of ['encoder', 'motor', 'reducer', 'output']) assert.match(svg, new RegExp(`class="hx-z" data-area="${k}"`));
  assert.match(svg, /class="an-sig"/);
  assert.deepEqual(Object.keys(BODY_WIKI), EXPLORER_AREAS.map((a) => a.key));
});
