// Robot Simulator Builder: the published ZIP, its page and its entry in Simulators. Run: node --test tools/test-simulator-builder.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { JSDOM } from 'jsdom';
import { builderReleases, simulatorBuilderPage } from './simulator-builder-view.mjs';
import { simulatorLanding, simulatorsAtlas } from './simulators-view.mjs';

const root = new URL('../', import.meta.url), dom = (html) => new JSDOM(html).window.document;

export function unzip(bytes) {
  const out = new Map(), end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50, 'The ZIP has a plain ending.');
  for (let n = bytes.readUInt16LE(end + 10), p = bytes.readUInt32LE(end + 16); n--;) {
    const length = bytes.readUInt16LE(p + 28), name = bytes.toString('utf8', p + 46, p + 46 + length), at = bytes.readUInt32LE(p + 42);
    const start = at + 30 + bytes.readUInt16LE(at + 26) + bytes.readUInt16LE(at + 28), raw = bytes.subarray(start, start + bytes.readUInt32LE(p + 20));
    out.set(name, bytes.readUInt16LE(p + 10) ? inflateRawSync(raw) : raw);
    p += 46 + length + bytes.readUInt16LE(p + 30) + bytes.readUInt16LE(p + 32);
  }
  return out;
}

test('every release keeps its bytes and contains what the page offers', () => {
  for (const r of builderReleases()) {
    const files = unzip(readFileSync(new URL(`simulators/builder/${r.file}`, root))), names = [...files.keys()];
    assert.ok(names.every((n) => !n.startsWith('/') && !n.includes('\\') && !n.split('/').includes('..')), 'Every path stays inside the folder.');
    const top = names.some((n) => n === 'START.md') ? '' : `${names[0].split('/')[0]}/`, has = (n) => files.has(top + n);
    for (const n of ['START.md', 'EMPIEZA-AQUI.md', 'AGENTS.md', 'CLAUDE.md', 'README.md', 'LICENSE.md', 'THIRD-PARTY.md', 'rsim', 'rsim.cmd', 'docs/01-requirements.md', 'docs/02-checklist.md', 'docs/03-operation.md', 'docs/diagram.svg', 'tests/RESULTS.md', 'examples/lens-inspection/scene/lens-inspection.blend', 'examples/lens-inspection/simulator/index.html']) assert.ok(has(n), `${r.file} lacks ${n}`);
    assert.equal(names.filter((n) => n.startsWith(`${top}skills/`) && n.endsWith('/SKILL.md')).length, 7);
    assert.equal(JSON.parse(files.get(`${top}agent.json`)).version, r.version);
    for (const [name, data] of files) assert.doesNotMatch(data.toString('latin1'), /\/Users\/|drive\.google\.com|docs\.google\.com\/document|gh[pousr]_[A-Za-z0-9]{30}|sk-ant-/, `${name} contains private data`);
  }
});

test('the page states scope, requirements, evidence and licence, and its local links exist', () => {
  const r = builderReleases()[0], d = dom(simulatorBuilderPage().body), text = d.body.textContent;
  for (const word of [r.version, r.sha256, 'Node.js 20', 'Blender 4.2', 'No AI subscription is included', 'MIT', 'CC BY 4.0', 'Unitree G1', 'pilot']) assert.ok(text.includes(word), `The page lacks “${word}”`);
  assert.deepEqual([...d.querySelectorAll('#b-tested ~ .builder-table')].at(-1).textContent.match(/Pending/g).length >= 2, true);
  for (const a of d.querySelectorAll('[href^="/"], [src^="/"]')) { const p = (a.getAttribute('href') ?? a.getAttribute('src')).slice(1).split(/[?#]/)[0]; assert.ok(existsSync(new URL(p.endsWith('/') || !p ? `${p}index.html` : p, root)), `Missing ${p}`); }
  for (const img of d.querySelectorAll('img')) assert.ok(img.alt && img.getAttribute('width') && img.getAttribute('height'));
  assert.equal(d.querySelectorAll('script, [style], [onclick]').length, 0);
});

test('Simulators offers the download after the G1 and Asimov labs', () => {
  const d = dom(simulatorLanding(simulatorsAtlas())), entry = d.querySelector('#create-your-own'), r = builderReleases()[0];
  assert.ok(d.querySelector('#robot-labs').compareDocumentPosition(entry) & 4);
  assert.ok(entry.compareDocumentPosition(d.querySelector('#engines')) & 4);
  assert.ok(d.querySelector('.simulator-jumps a[href="#create-your-own"]'));
  const link = entry.querySelector('[data-builder-download]');
  assert.equal(link.getAttribute('href'), `/simulators/builder/${r.file}`);
  assert.ok(link.hasAttribute('download'));
  assert.equal(createHash('sha256').update(readFileSync(new URL(link.getAttribute('href').slice(1), root))).digest('hex'), r.sha256);
});

test('a release with a known defect says so on the page and in Simulators, before its download', () => {
  const r = builderReleases()[0], pages = [dom(simulatorBuilderPage().body).querySelector('.builder-hero'), dom(simulatorLanding(simulatorsAtlas())).querySelector('#create-your-own')];
  for (const box of pages) {
    const note = box.querySelector('[data-builder-notice]');
    assert.equal(Boolean(note), Boolean(r.notice));
    if (!note) continue;
    assert.ok(note.textContent.includes(r.notice.text));
    assert.ok(note.compareDocumentPosition(box.querySelector('[data-builder-download]')) & 4);
  }
});

test('an older release with a known defect stays available and says so in the list of versions', () => {
  const d = dom(simulatorBuilderPage().body);
  for (const r of builderReleases()) {
    const item = d.querySelector(`#b-licence ~ ul a[href$="${r.file}"]`)?.closest('li');
    assert.ok(item, `${r.version} is not listed`);
    if (r.notice) assert.ok(item.textContent.includes(r.notice.short));
  }
});
