// The Buffer-free CDP facilitator signer (server/src/x402/cdp-auth.js) against the OFFICIAL one (@coinbase/x402
// createCdpAuthHeaders, which calls @coinbase/cdp-sdk/auth generateJwt). Keys are generated for each run and thrown
// away: they are not CDP credentials and authenticate nowhere. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { decodeJwt, decodeProtectedHeader, importJWK, importSPKI, jwtVerify } from 'jose';
import { createCdpAuthHeaders, createFacilitatorConfig } from '@coinbase/x402';
import { cdpFacilitatorConfig, cdpRequestJwt } from '../src/x402/cdp-auth.js';
import { FIXTURE_CDP_KEY_ID } from './x402-fixtures.js';

function ed25519Secret() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const seed = privateKey.export({ format: 'jwk' }).d;
  const x = publicKey.export({ format: 'jwk' }).x;
  const bytes = Buffer.concat([Buffer.from(seed, 'base64url'), Buffer.from(x, 'base64url')]);
  return { secret: bytes.toString('base64'), verify: () => importJWK({ kty: 'OKP', crv: 'Ed25519', x }, 'EdDSA') };
}
function ecSecret() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { secret: privateKey.export({ format: 'pem', type: 'pkcs8' }), verify: () => importSPKI(publicKey.export({ format: 'pem', type: 'spki' }), 'ES256') };
}

test('same facilitator URL, same headers and the same JWT fields as the official signer, for Ed25519 and EC keys', async () => {
  for (const [kind, k] of [['Ed25519', ed25519Secret()], ['EC P-256', ecSecret()]]) {
    const official = await createCdpAuthHeaders(FIXTURE_CDP_KEY_ID, k.secret)();
    const ours = await cdpFacilitatorConfig(FIXTURE_CDP_KEY_ID, k.secret).createAuthHeaders();
    assert.equal(cdpFacilitatorConfig(FIXTURE_CDP_KEY_ID, k.secret).url, createFacilitatorConfig(FIXTURE_CDP_KEY_ID, k.secret).url);
    assert.deepEqual(Object.keys(ours).sort(), Object.keys(official).sort());
    for (const op of Object.keys(official)) {
      assert.deepEqual(Object.keys(ours[op]).sort(), Object.keys(official[op]).sort(), `${kind} ${op}: header names`);
      assert.equal(ours[op]['Correlation-Context'], official[op]['Correlation-Context']);
      if (!official[op].Authorization) continue;
      const [a, b] = [official[op].Authorization, ours[op].Authorization].map((h) => h.replace(/^Bearer /, ''));
      const [ha, hb] = [decodeProtectedHeader(a), decodeProtectedHeader(b)];
      assert.deepEqual({ ...hb, nonce: hb.nonce.length }, { ...ha, nonce: ha.nonce.length }, `${kind} ${op}: protected header`);
      assert.match(hb.nonce, /^[0-9a-f]{32}$/);
      const [ca, cb] = [decodeJwt(a), decodeJwt(b)];
      const rel = (c) => ({ ...c, iat: undefined, nbf: c.nbf - c.iat, exp: c.exp - c.iat });
      assert.deepEqual(rel(cb), rel(ca), `${kind} ${op}: claims`);
      assert.ok(Math.abs(cb.iat - ca.iat) <= 2);
      const { payload } = await jwtVerify(b, await k.verify(), { issuer: 'cdp', subject: FIXTURE_CDP_KEY_ID });
      assert.deepEqual(payload.uris, ca.uris);
    }
  }
});

test('the signer refuses missing or malformed secrets', async () => {
  await assert.rejects(cdpRequestJwt({ apiKeyId: FIXTURE_CDP_KEY_ID, apiKeySecret: '', requestMethod: 'GET', requestHost: 'h', requestPath: '/p' }));
  await assert.rejects(cdpRequestJwt({ apiKeyId: FIXTURE_CDP_KEY_ID, apiKeySecret: 'not-a-key', requestMethod: 'GET', requestHost: 'h', requestPath: '/p' }));
  await assert.rejects(cdpRequestJwt({ apiKeyId: FIXTURE_CDP_KEY_ID, apiKeySecret: Buffer.alloc(32).toString('base64'), requestMethod: 'GET', requestHost: 'h', requestPath: '/p' }), /Invalid key format/);
  assert.throws(() => cdpFacilitatorConfig(FIXTURE_CDP_KEY_ID, ''), /credentials are required/);
});
