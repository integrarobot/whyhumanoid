#!/usr/bin/env node
// Local, no network. Publishes only an exact frozen edition whose provider receipt establishes sent.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertEdition, LEAD_MEDIA_KEYS, TOPICS } from './daily-edition-model.mjs';
import { contentDigest } from './daily-edition-render.mjs';
import { dailyWebProblems } from './daily-web-model.mjs';

export function publicationRecord(edition, manifest, receipt, frozen) {
  assertEdition(edition);
  assert.equal(manifest.format, 'wh-daily-frozen'); assert.equal(manifest.version, 1);
  assert.equal(receipt.ok, true); assert.equal(receipt.command, 'status'); assert.equal(receipt.stage, 'sent'); assert.equal(receipt.frozen_integrity, 'ok');
  assert.equal(receipt.provider?.status, 'sent'); assert.ok(receipt.provider.sent_at);
  assert.equal(receipt.date, edition.date); assert.equal(manifest.date, edition.date); assert.equal(manifest.edition_id, edition.edition_id);
  assert.equal(receipt.digest, manifest.digest); assert.equal(receipt.broadcast_name, manifest.broadcast_name); assert.ok(receipt.broadcast_id);
  for (const name of ['edition.json', 'email.html', 'email.txt']) {
    const bytes = Buffer.from(frozen[name]);
    assert.equal(bytes.length, manifest.files[name].bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.files[name].sha256);
  }
  assert.equal(contentDigest(frozen['edition.json'], frozen['email.html'], frozen['email.txt']), manifest.digest);
  assert.deepEqual(JSON.parse(frozen['edition.json']), edition);
  const project = (s, i) => ({ id: `daily-${edition.date}-${String(i + 1).padStart(2, '0')}`, title: s.title, summary: s.summary, sources: s.sources, ...(s.topic ? { topic: s.topic } : {}) });
  const e = { format: edition.format, version: edition.version, date: edition.date, edition_id: edition.edition_id,
    subject: edition.subject, preheader: edition.preheader, review: edition.review,
    ...(edition.intro ? { intro: edition.intro } : {}), ...(edition.glance ? { glance: edition.glance } : {}),
    ...(edition.editorial_note ? { editorial_note: { title: edition.editorial_note.title, summary: edition.editorial_note.summary, url: edition.editorial_note.url, link_label: edition.editorial_note.link_label } } : {}),
    ...(edition.product_update ? { product_update: { title: edition.product_update.title, summary: edition.product_update.summary, url: edition.product_update.url, link_label: edition.product_update.link_label } } : {}),
    ...(edition.lead_media ? { lead_media: Object.fromEntries(LEAD_MEDIA_KEYS.map((k) => [k, edition.lead_media[k]])) } : {}),
    lead: project(edition.lead, 0), stories: TOPICS.flatMap(([topic]) => edition.stories.filter((s) => s.topic === topic)).map((s, i) => project(s, i + 1)) };
  const record = { version: 1, source_digest: manifest.digest, edition: e };
  assert.deepEqual(dailyWebProblems(record), []);
  return record;
}

export function savePublication(record, target, dryRun = false) {
  if (target instanceof URL) target = fileURLToPath(target);
  const body = JSON.stringify(record, null, 2) + '\n';
  if (existsSync(target)) { assert.equal(readFileSync(target, 'utf8'), body, 'Published Daily editions are immutable; use an explicit reviewed correction'); return false; }
  if (!dryRun) { mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, body, { flag: 'wx' }); }
  return true;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (name) => { const at = process.argv.indexOf(name); assert.ok(at >= 0 && process.argv[at + 1], `Required: ${name}`); return process.argv[at + 1]; };
  const dir = resolve(arg('--edition-dir')); const receipt = JSON.parse(readFileSync(arg('--receipt'), 'utf8'));
  const frozen = Object.fromEntries(['edition.json', 'email.html', 'email.txt'].map((name) => [name, readFileSync(join(dir, name), 'utf8')]));
  const record = publicationRecord(JSON.parse(frozen['edition.json']), JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')), receipt, frozen);
  const target = new URL(`../editorial/daily/${record.edition.date}.json`, import.meta.url);
  const changed = savePublication(record, target, process.argv.includes('--dry-run'));
  console.log(JSON.stringify({ date: record.edition.date, changed, dry_run: process.argv.includes('--dry-run'), target: target.pathname }));
}
