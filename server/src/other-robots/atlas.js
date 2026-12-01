// Node hashing facade for the portable Other Robots contract. Static tools retain their synchronous API.
// The production Worker imports contract.js and uses the existing Web Crypto helper, without Node runtime flags.
import { createHash } from 'node:crypto';
import { buildSnapshotWithHash, snapshotContent, snapshotShapeProblems } from './contract.js';
export * from './contract.js';

export const contentHash = (content) => createHash('sha256').update(JSON.stringify(content)).digest('hex');

export function buildOtherRobotsSnapshot(tabs, { exportedAt }) {
 const snap = buildSnapshotWithHash(tabs, { exportedAt, contentSha256: '' });
 snap.content_sha256 = contentHash(snapshotContent(snap));
 return snap;
}

export function snapshotProblems(snap, opts = {}) {
 const problems = snapshotShapeProblems(snap, opts);
 if (!problems.length && contentHash(snapshotContent(snap)) !== snap.content_sha256) problems.push('snapshot differs from the one its own records produce (hand edits, extra fields or a stale hash)');
 return problems;
}
