// CDP facilitator authentication without Node's Buffer (1 Dec 2026). The official @coinbase/x402 config
// (createFacilitatorConfig) signs its verify, settle and supported requests with generateJwt from @coinbase/cdp-sdk/auth,
// which uses the global Buffer. The deployed Workers run without nodejs_compat (server/deploy/prebuilt.toml), where
// Buffer does not exist, so that signer would fail there. This module keeps the official config (facilitator URL,
// routes and Correlation-Context header from @coinbase/x402) and replaces only the signer with the same JWT, built with
// the same library (jose) and the runtime's WebCrypto: header {alg, kid, typ, nonce}, claims {sub, iss: "cdp", aud,
// uris: ["METHOD host/path"]}, iat = nbf = now, exp = now + 120. server/test/x402-cdp-auth.test.js compares it with the
// official signer field by field and verifies the signatures.
//
// The API key authenticates calls to the facilitator only. It does not control, and cannot move funds from, the receiving
// address. Wallet secrets (CDP_WALLET_SECRET) are never used or accepted here.

import { SignJWT, importJWK, importPKCS8 } from 'jose';
import { createCorrelationHeader, createFacilitatorConfig } from '@coinbase/x402';

const b64ToBytes = (s) => {
  const bin = atob(String(s).replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
};
const bytesToB64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

async function signingKey(apiKeySecret) {
  // EC key in PEM (PKCS#8), as the official signer accepts first.
  try {
    return { alg: 'ES256', key: await importPKCS8(apiKeySecret, 'ES256') };
  } catch { /* not an EC PEM key */ }
  // Ed25519 key: base64 of 64 bytes, 32 of seed and 32 of public key.
  let decoded = null;
  try { decoded = b64ToBytes(apiKeySecret); } catch { decoded = null; }
  if (decoded && decoded.length === 64) {
    const jwk = { kty: 'OKP', crv: 'Ed25519', d: bytesToB64Url(decoded.subarray(0, 32)), x: bytesToB64Url(decoded.subarray(32)) };
    return { alg: 'EdDSA', key: await importJWK(jwk, 'EdDSA') };
  }
  throw new Error('Invalid key format - must be either PEM EC key or base64 Ed25519 key');
}

// The JWT of one REST request, as @coinbase/cdp-sdk/auth generateJwt builds it (expiresIn 120 seconds).
export async function cdpRequestJwt({ apiKeyId, apiKeySecret, requestMethod, requestHost, requestPath, now = Math.floor(Date.now() / 1000), expiresIn = 120 }) {
  if (!apiKeyId) throw new Error('Key name is required');
  if (!apiKeySecret) throw new Error('Private key is required');
  const { alg, key } = await signingKey(apiKeySecret);
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
  return new SignJWT({ sub: apiKeyId, iss: 'cdp', uris: [`${requestMethod} ${requestHost}${requestPath}`] })
    .setProtectedHeader({ alg, kid: apiKeyId, typ: 'JWT', nonce })
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(now + expiresIn)
    .sign(key);
}

// The official CDP facilitator config with a Buffer-free signer. Same shape as createFacilitatorConfig(id, secret):
// { url, createAuthHeaders } where createAuthHeaders() returns the headers of verify, settle, supported and list.
export function cdpFacilitatorConfig(apiKeyId, apiKeySecret) {
  if (!apiKeyId || !apiKeySecret) throw new Error('CDP facilitator credentials are required');
  const official = createFacilitatorConfig(apiKeyId, apiKeySecret);
  const base = new URL(official.url);
  const route = base.pathname.replace(/\/$/, '');
  const auth = (method, op) => cdpRequestJwt({ apiKeyId, apiKeySecret, requestMethod: method, requestHost: base.host, requestPath: `${route}/${op}` }).then((jwt) => `Bearer ${jwt}`);
  return {
    url: official.url,
    async createAuthHeaders() {
      const correlation = { 'Correlation-Context': createCorrelationHeader() };
      return {
        verify: { ...correlation, Authorization: await auth('POST', 'verify') },
        settle: { ...correlation, Authorization: await auth('POST', 'settle') },
        supported: { ...correlation, Authorization: await auth('GET', 'supported') },
        list: { ...correlation },
      };
    },
  };
}
