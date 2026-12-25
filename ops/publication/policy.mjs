// What may be public, in three independent checks: the area and format, the content behind the extension, and, for
// everything that is not a page, an image or site code, an exact reviewed file with its origin (public-files.json).
// The policy is the reviewer's copy, never the one inside the commit being packaged, and its hash is part of the
// package identity.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const hash = (b) => createHash('sha256').update(b).digest('hex');
const text = readFileSync(new URL('./public-files.json', import.meta.url), 'utf8');
export const REVIEWED = JSON.parse(text);
const origin = new Map(Object.entries(REVIEWED.origins).flatMap(([o, files]) => files.map((f) => [f, o])));
export const POLICY_ID = hash(readFileSync(new URL(import.meta.url), 'utf8') + text);

// Generated or authored with the site, so new files are expected. Nothing else is accepted without a listed path.
const PAGES = /^(?!assets\/|data\/|simulators\/assets\/).*\.html$/;
const COMPANION = /^(robots|other-robots|answers)\/.+\.md$/;
const ASSETS = /^assets\/.+\.(css|js|png|jpe?g|webp|svg)$/;
// Dated ETF cuts have a closed naming rule, the same as in tools/check-public.mjs.
const DATED = /^data\/investment\/etf-overlap\/(\d{4}-\d{2}-\d{2}|groups\/\d{4}-\d{2}-\d{2}\/[a-z]+(-[a-z]+)+)\.json$/;
export const originOf = (path) => origin.get(path) ?? (PAGES.test(path) ? 'page' : COMPANION.test(path) ? 'page companion'
  : ASSETS.test(path) ? 'site asset' : DATED.test(path) ? 'dated public cut' : null);

const starts = (hex) => (b) => b.toString('hex', 0, hex.length / 2) === hex;
const FORMAT = {
  png: starts('89504e470d0a1a0a'), jpg: starts('ffd8ff'), jpeg: starts('ffd8ff'), pdf: starts('255044462d'), zip: starts('504b0304'),
  gz: starts('1f8b'), glb: starts('676c5446'), wasm: starts('0061736d'), parquet: starts('50415231'),
  webp: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
  mp4: (b) => b.toString('latin1', 4, 8) === 'ftyp',
};
const TEXT = new Set(['html', 'css', 'js', 'mjs', 'json', 'jsonl', 'csv', 'md', 'txt', 'xml', 'svg', 'yaml', 'urdf', 'py', 'sha256']);
const PRIVATE = /docs\.google\.com\/(spreadsheets|document)\/d\/|drive\.google\.com\/(file|drive|open)|\b(sk|rk)_live_\w|\bwhsec_\w|-----BEGIN [A-Z ]*PRIVATE KEY/;
// Office files and old spreadsheets, whatever their name says.
const OFFICE = ['xl/workbook', 'word/document', 'ppt/presentation', 'vbaProject.bin'];
const OLE = starts('d0cf11e0a1b11ae1');

// Returns the reason to refuse a file, or null.
export function notPublic(path, bytes) {
  const from = originOf(path);
  if (!from) return 'no reviewed public origin';
  const pinned = REVIEWED.sha256[path];
  if (pinned && pinned !== hash(bytes)) return 'differs from the reviewed bytes';
  if (OLE(bytes) || (bytes.toString('latin1', 0, 2) === 'PK' && OFFICE.some((o) => bytes.includes(o)))) return 'office document';
  const ext = /\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? '';
  if (FORMAT[ext] && !pinned && !FORMAT[ext](bytes)) return `content is not ${ext}`;
  if (TEXT.has(ext)) {
    const t = bytes.toString('utf8');
    if (bytes.includes(0) || Buffer.byteLength(t) !== bytes.length) return 'content is not text';
    if (PRIVATE.test(t)) return 'private marker';
    if (ext === 'html' && !/^\s*<!doctype html/i.test(t)) return 'content is not html';
    if (ext === 'json') try { JSON.parse(t); } catch { return 'content is not json'; }
  } else if (!FORMAT[ext] && !origin.has(path)) return 'format not reviewed';
  return null;
}
