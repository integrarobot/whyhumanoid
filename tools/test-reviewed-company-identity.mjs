import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { publicModel } from './build-pages.mjs';

test('engineering partner identity is sourced and discoverable without products or deployment claims', () => {
  const c = publicModel().companies.find(c => c.id === 'org_hardin_robotics_partners');
  assert(c);
  assert.equal(c.path, '/companies/hardin-robotics-partners/');
  assert.equal(c.robotList.length, 0);
  assert.equal(c.components?.length ?? 0, 0);
  assert.equal(c.as_organisation?.records ?? 0, 0);
  assert.equal(c.as_maker?.records ?? 0, 0);
  assert.equal(c.integrator, null);
  const dom = new JSDOM(readFileSync(new URL('../' + c.path.slice(1) + 'index.html', import.meta.url), 'utf8'));
  try {
    const doc = dom.window.document, text = doc.body.textContent;
    assert(text.includes('engineering and manufacturing partner network'));
    assert(doc.querySelector('a[href="https://hardinrobotics.com/"]'));
    assert(text.includes('2026-12-10'));
    assert(!/javier@|identity_scope|source_rows|No complete robot, component SKU/.test(text));
    const index = readFileSync(new URL('../companies/index.html', import.meta.url), 'utf8');
    assert(index.includes('href="' + c.path + '"'));
  } finally { dom.window.close(); }
});
