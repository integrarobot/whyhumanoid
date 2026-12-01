// A software WebAuthn authenticator for tests only (security CY-07): a P-256 key, "none" attestation, user presence
// and user verification flags. Every key is generated in memory per run; nothing is stored or published.
import { isoCBOR, isoBase64URL } from '@simplewebauthn/server/helpers';

const enc = new TextEncoder();
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const u32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
// ECDSA raw (r||s) to ASN.1 DER, as WebAuthn requires for ES256.
function der(raw) {
  const int = (b) => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; b = b.slice(i); return b[0] & 0x80 ? concat(new Uint8Array([0]), b) : b; };
  const r = int(raw.slice(0, 32)), s = int(raw.slice(32));
  const body = concat(new Uint8Array([2, r.length]), r, new Uint8Array([2, s.length]), s);
  return concat(new Uint8Array([0x30, body.length]), body);
}

export async function createAuthenticator({ uv = true } = {}) {
  const keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
  const credId = crypto.getRandomValues(new Uint8Array(32));
  let counter = 0;
  const flags = (extra, withUv = uv) => (0x01 | (withUv ? 0x04 : 0) | extra);
  const cose = isoCBOR.encode(new Map([[1, 2], [3, -7], [-1, 1], [-2, isoBase64URL.toBuffer(jwk.x)], [-3, isoBase64URL.toBuffer(jwk.y)]]));
  return {
    id: isoBase64URL.fromBuffer(credId),
    // A registration response for creation options (challenge, rp.id) at origin.
    async register(options, origin, { type = 'webauthn.create' } = {}) {
      const clientDataJSON = enc.encode(JSON.stringify({ type, challenge: options.challenge, origin, crossOrigin: false }));
      const authData = concat(await sha256(enc.encode(options.rp.id)), new Uint8Array([flags(0x40)]), u32(counter), new Uint8Array(16), new Uint8Array([0, credId.length]), credId, cose);
      const attestationObject = isoCBOR.encode(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]));
      return { id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform', response: { clientDataJSON: isoBase64URL.fromBuffer(clientDataJSON), attestationObject: isoBase64URL.fromBuffer(attestationObject), transports: ['internal'] } };
    },
    // An assertion for request options (challenge, rpId) at origin.
    // overrides: uv (user verification this time), counter (force a value, e.g. a cloned authenticator going back).
    async assert(options, origin, { rpId = options.rpId, uv: thisUv = uv, counter: forced } = {}) {
      counter = forced ?? counter + 1;
      const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge: options.challenge, origin, crossOrigin: false }));
      const authData = concat(await sha256(enc.encode(rpId)), new Uint8Array([flags(0, thisUv)]), u32(counter));
      const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, concat(authData, await sha256(clientDataJSON))));
      return { id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform', response: { clientDataJSON: isoBase64URL.fromBuffer(clientDataJSON), authenticatorData: isoBase64URL.fromBuffer(authData), signature: isoBase64URL.fromBuffer(der(sig)), userHandle: null } };
    },
  };
}
