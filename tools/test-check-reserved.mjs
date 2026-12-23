import test from 'node:test';
import assert from 'node:assert/strict';
import { independentPublicText, INDEPENDENT_PUBLIC_INPUTS, scanReservedValues } from './check-reserved.mjs';

const disclosed = 'Fictional independently published research facility';
const withheld = 'Fictional reserved instruction for an unpublished installation';
const rows = [{ organization_name: 'Fictional Public Operator', site_name: disclosed, claim_text: withheld }];
const scan = (publicText, published) => scanReservedValues([{ id: 'deployments', rows }], { publicText, published });

test('a new reserved value in a published page is still rejected', () => {
  const result = scan('', `<p>${withheld}</p>`);
  assert.equal(result.leaks.get('deployments.claim_text'), 1);
  assert.equal(result.leaks.size, 1);
});

test('independent public projections exempt only their already published text', () => {
  const reads = [];
  const publicText = independentPublicText((path) => {
    reads.push(path);
    return JSON.stringify(path === 'assets/deployment-graphics/task-diagrams.json' ? { items: [{ site: disclosed }] } : {});
  });
  const result = scan(publicText, `<p>${disclosed}</p><p>${withheld}</p>`);
  assert.equal(result.leaks.has('deployments.site_name'), false);
  assert.equal(result.leaks.get('deployments.claim_text'), 1);
  assert.equal(reads.length, 5);
  assert.equal(reads.includes('data/pages.json'), false);
  assert.equal(reads.some((path) => path.startsWith('data/database/')), false);
});

test('unlisted files cannot exempt a reserved value', () => {
  const files = Object.fromEntries(INDEPENDENT_PUBLIC_INPUTS.map((path) => [path, '{}']));
  files['unreviewed-extra.json'] = JSON.stringify({ text: withheld });
  const publicText = independentPublicText((path) => files[path]);
  assert.equal(scan(publicText, withheld).leaks.get('deployments.claim_text'), 1);
});

test('missing or malformed independent inputs fail instead of silently removing the check', () => {
  assert.throws(() => independentPublicText(() => { throw new Error('missing'); }), /missing/);
  assert.throws(() => independentPublicText(() => 'not JSON'), SyntaxError);
  assert.throws(() => independentPublicText(() => 'null'), /Invalid reviewed public input/);
});

test('HTML escaping does not hide a new reserved value', () => {
  const value = 'Fictional protected & restricted work instruction';
  const result = scanReservedValues([{ id: 'deployments', rows: [{ claim_text: value }] }], { publicText: '', published: value.replace('&', '&amp;') });
  assert.equal(result.leaks.get('deployments.claim_text'), 1);
});

test('case changes preserve the existing public-input exemption', () => {
  assert.equal(scan(disclosed.toUpperCase(), disclosed).leaks.has('deployments.site_name'), false);
});

test('public fields remain public and results contain field counts, never reserved values', () => {
  const result = scan('', `Fictional Public Operator ${withheld}`);
  assert.equal(result.leaks.has('deployments.organization_name'), false);
  assert.equal(result.leaks.get('deployments.claim_text'), 1);
  assert.equal(JSON.stringify([...result.leaks]).includes(withheld), false);
});
