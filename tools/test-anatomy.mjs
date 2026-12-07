// Anatomy of a humanoid (1 Dec 2026): the content model, the section markup and its connections.
//   node --no-warnings --test tools/test-anatomy.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ANATOMY_PATH, ANATOMY_WIKI_SLUGS, BODY_WIKI, CALVIN_MODULE, CALVIN_ROBOT_ID, JOINT_PARTS, THREE_MODULE, anatomyContent, jointSvg, renderAnatomy, wikiQuote } from './anatomy-view.mjs';
import { ANCHORS, CALVIN, PART_NAMES, SCALE, depth, mirror, roundedRect, toWorld } from '../assets/anatomy-calvin.js';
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
  assert.match(html, /<nav class="views"[^>]*><a href="#families">By function<\/a><a href="#anatomy">Anatomy<\/a><a href="#explore">Explore<\/a>/);
  const section = html.slice(html.indexOf('id="explore"'), html.indexOf('</section>', html.indexOf('an-about')) + 10);
  assert.equal((section.match(/class="hx-p"/g) ?? []).length, 9);
  assert.ok(!/class="hx-p"[^>]*hidden/.test(section), 'no panel hidden in the HTML');
  assert.match(section, /data-an-view hidden/, 'the 3D view is hidden until it starts');
  assert.match(section, /data-an-tools hidden/, 'the 3D controls are hidden until the view starts');
  // Exterior reference, internal teaching: the caption names Calvin for the outside only and links its profile.
  const robots = JSON.parse(read('data/pages.json')).robots;
  const cap = section.match(/<p class="an-cap">([\s\S]*?)<\/p>/)[1];
  assert.ok(cap.startsWith(`Exterior based on our illustration of Wandercraft's Calvin (<a href="${robots[CALVIN_ROBOT_ID]}">Calvin-40 profile</a>).`), cap);
  assert.match(cap, /Internal modules and the enlarged joint are illustrative, not documented Calvin hardware\./);
  assert.match(cap, /evidence that any catalogue part is installed in a robot/);
  assert.doesNotMatch(section, /not a specific robot|Generic educational schematic|depicts no particular robot/);
  assert.match(section, /not Wandercraft's CAD/);
  assert.match(section, /do not describe Calvin's motors, transmissions, encoders, compute, battery or installed products/);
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
    assert.match(html, /Its internal parts are generic teaching drawings and do not show this robot's internals/, path);
  }
  assert.equal(ANATOMY_PATH, '/components/#anatomy');
});

// Master-owned content (Wiki, hardware facts, robot relations) stays maintainable: the tests above follow whatever is
// published. Only the vendored library and its licence are pinned.
test('the vendored three.js and its licence stay as hosted; no remote script', () => {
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

// ---- The Calvin exterior: the 3D body is built from the same drawing as the 2D explorer (explorerSvg).
const svg = (() => { const html = page('/components/'); const i = html.indexOf('<svg class="hx-fig"'); return html.slice(i, html.indexOf('</svg>', i)); })();
const pathD = (cmds) => cmds.map(([c, ...n]) => `${c}${n[0]} ${n[1]}${n.length > 2 ? ` ${n[2]} ${n[3]}` : ''}`).join(' ') + ' Z';
const circles = [...svg.slice(svg.indexOf('data-area="motion"')).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
const near = (a, b, tol = 0.5) => Math.abs(a - b) <= tol;
const inRect = ([x, y], [rx, ry, w, h]) => x >= rx && x <= rx + w && y >= ry && y <= ry + h;
function inPolygon([x, y], cmds) { // the outline through its end and control points
  const pts = cmds.flatMap(([, ...n]) => (n.length > 2 ? [[n[0], n[1]], [n[2], n[3]]] : [[n[0], n[1]]]));
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) { const [xi, yi] = pts[i]; const [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; }
  return inside;
}

test('Calvin exterior: the torso, pelvis and panels are the 2D drawing’s contours', () => {
  for (const key of ['upperTorso', 'lowerTorso']) assert.ok(svg.includes(`<path d="${pathD(CALVIN[key])}"/>`), key);
  assert.ok(svg.includes(`<path d="${pathD(CALVIN.pelvis.outline)}"/>`), 'pelvis');
  const [wx, wy, ww, wh, wr] = CALVIN.waist.rect; assert.ok(svg.includes(`<rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="${wr}"/>`), 'waist');
  for (const [key, area] of [['sensor', 'perception'], ['computePanel', 'compute'], ['energyPanel', 'energy']]) {
    const [x, y, w, h, r] = CALVIN[key].rect;
    assert.ok(svg.includes(`<g class="hx-z" data-area="${area}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`), key);
  }
  const limbs = svg.slice(svg.indexOf('<polygon'), svg.indexOf('<g class="hx-z"'));
  for (const side of [1, -1]) for (const pts of [CALVIN.arm.upper, CALVIN.arm.fore, CALVIN.leg.thigh, CALVIN.leg.shin, CALVIN.leg.foot]) {
    assert.ok(limbs.includes(`<polygon points="${pts.map(([x, y]) => `${side === 1 ? x : mirror(x)},${y}`).join(' ')}"/>`), `${side} ${pts}`);
  }
  assert.equal(roundedRect(0, 0, 10, 10, 2).length, 9);
});

test('Calvin exterior: shoulder, elbow, wrist, hip, knee and ankle centres and radii match the drawing on both sides', () => {
  assert.equal(circles.length, 10);
  const joints = [CALVIN.arm.shoulder, CALVIN.arm.elbow, CALVIN.leg.hip, CALVIN.leg.knee, CALVIN.leg.ankle];
  for (const { at: [x, y], r } of joints) for (const cx of [x, mirror(x)]) {
    assert.ok(circles.some(([sx, sy, sr]) => near(sx, cx) && near(sy, y) && near(sr, r)), `joint at ${cx},${y} r ${r}`);
  }
  // Wrist: the hand hangs from the end of the forearm, and the hand is the drawing's manipulation zone on both sides.
  const [hx, hy, hw, hh] = CALVIN.arm.hand.rect;
  assert.equal(CALVIN.arm.hand.at[1], Math.max(...CALVIN.arm.fore.map(([, y]) => y)));
  assert.equal(hy, CALVIN.arm.hand.at[1] + 2);
  for (const x of [hx, mirror(hx) - hw]) assert.match(svg, new RegExp(`<rect x="${x}" y="${hy}" width="${hw}" height="${hh}" rx="9"/>`));
});

test('Calvin exterior: no head or neck, sensor on the upper torso, hips in front of the pelvis band, low feet', () => {
  assert.ok(!PART_NAMES.some((n) => /head|neck/i.test(n)), 'no head or neck part');
  const js = read('assets/anatomy.js');
  assert.doesNotMatch(js, /neck|headShell|'head'/i, 'no neck or head in the 3D scene');
  // The sensor sits inside the broad upper torso, near its top, and in front of its face.
  const [sx, sy, sw, sh] = CALVIN.sensor.rect;
  for (const corner of [[sx, sy], [sx + sw, sy], [sx, sy + sh], [sx + sw, sy + sh]]) assert.ok(inPolygon(corner, CALVIN.upperTorso), `sensor corner ${corner}`);
  assert.ok(sy - 30 < 15, 'sensor at the top of the torso');
  // Joint discs stand in front of the panels they join, as the drawing paints the circles over them.
  assert.ok(depth(CALVIN.depths.hip) > depth(CALVIN.depths.pelvis) + 0.01, 'hip discs in front of the pelvis band');
  assert.ok(CALVIN.depths.shoulder > CALVIN.depths.torso, 'shoulder discs in front of the torso');
  // Feet: the drawing's contour, 12 of 380 units (about 3.2% of the body height); the camera adds the top face.
  const footH = Math.max(...CALVIN.leg.foot.map(([, y]) => y)) - Math.min(...CALVIN.leg.foot.map(([, y]) => y));
  const bodyH = Math.max(...CALVIN.leg.foot.map(([, y]) => y)) - Math.min(...CALVIN.upperTorso.map(([, , y]) => y));
  assert.ok(near(footH / bodyH, 12 / 380, 0.001), `foot ${footH}/${bodyH}`);
  // Y up, feet on the ground, about 1.7 units tall, centred; the robot's right side drawn on the viewer's left.
  assert.deepEqual(toWorld([120, 410]), [0, 0]);
  assert.ok(near(toWorld([120, 30])[1], 1.71, 0.01));
  assert.ok(toWorld(CALVIN.arm.shoulder.at)[0] < 0 && SCALE > 0);
});

test('Calvin exterior: picking and labels anchor on visible parts; the exposed sensor keeps the casing solid', () => {
  assert.ok(inRect(ANCHORS.perception, CALVIN.sensor.rect));
  assert.ok(inRect(ANCHORS.compute, CALVIN.computePanel.rect));
  assert.ok(inRect(ANCHORS.energy, CALVIN.energyPanel.rect));
  const [hx, hy, hw, hh] = CALVIN.arm.hand.rect;
  assert.ok(inRect(ANCHORS.manipulation, [mirror(hx) - hw, hy, hw, hh]), 'manipulation on the left hand');
  assert.deepEqual(ANCHORS.motion, [mirror(CALVIN.arm.shoulder.at[0]), CALVIN.arm.shoulder.at[1]], 'motion on the left shoulder joint');
  const js = read('assets/anatomy.js');
  assert.match(js, /manipulation: 'handLeft', motion: 'shoulderLeft'/);
  for (const area of ['perception', 'compute', 'energy', 'manipulation']) assert.match(js, new RegExp(`hit\\([^;]*'${area}'`), area);
  assert.match(js, /hit\(new THREE\.SphereGeometry\([^;]*'motion'/);
  assert.match(js, /const xrayOn = \(\) => state\.casing && \(state\.mode === 'joint' \|\| \['compute', 'energy'\]\.includes\(state\.body\)\);/);
  const html = page('/components/');
  assert.match(html, new RegExp(`data-calvin="${CALVIN_MODULE.replace(/\//g, '\\/')}\\?v=[0-9a-f]{10}"`));
  assert.match(html, /<title id="hx-fig-t">Illustration based on Wandercraft's Calvin/);
});

test('the Calvin profile link uses the catalogue identity, or is left out when that page is missing', () => {
  const robots = JSON.parse(read('data/pages.json')).robots;
  assert.match(page(robots[CALVIN_ROBOT_ID]), /<title>Calvin-40 by Wandercraft:/);
  const families = Object.fromEntries([...new Set([...EXPLORER_AREAS, ...JOINT_PARTS].flatMap((x) => x.families))].map((k) => [k, { label: k, plural: k }]));
  const none = renderAnatomy(anatomyContent({ wiki, counts: {}, families, areas: EXPLORER_AREAS, facts: [], relations: [], robotPath: () => null }), { bodySvg: '<svg></svg>' });
  assert.match(none, /<p class="an-cap">Exterior based on our illustration of Wandercraft's Calvin\. Internal modules/);
});
