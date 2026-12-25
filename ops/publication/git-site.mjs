// GitHub Pages served from a branch, used as the pointer it already is: the site is whatever the branch names. No new
// service or credential. Nothing is sent before the promotion, and the push itself carries the expected previous commit:
// Git refuses it if the branch has moved. The fence is a commit with the same files: every push prepared before it is
// then based on an old commit and is refused, however late it arrives.
// Git does not know about approvals. Without a rule on the branch, somebody else with write access can still push to it;
// that is seen by watch(), not prevented (README.md, "Site").
import { execFileSync } from 'node:child_process';
import { archive, fromCommit, sha256, unpack } from './package.mjs';

const refuse = (reason) => { throw Error(`promotion refused: ${reason}`); };
const TRAILERS = ['Publication-Generation', 'Publication-Fence'];

// repo: a local clone. remote: the repository that serves the site. release(digest): the reviewed commit. deployed():
// the commit GitHub Pages last deployed successfully. admitted(target, generation, approval, digest): the coordinator's row.
export function gitSite({ repo, remote, branch, release, deployed, admitted }) {
  const ref = `refs/heads/${branch}`;
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const bytesOf = (sha) => archive(fromCommit(repo, sha));
  function head() {
    const sha = git('ls-remote', remote, ref).split('\t')[0];
    if (!/^[0-9a-f]{40}$/.test(sha)) refuse('the branch cannot be read');
    git('fetch', '-q', '--no-write-fetch-head', remote, sha);
    return sha;
  }
  const [generationOf, fenceOf] = TRAILERS.map((key) => (sha) => Number(git('log', '-1', `--format=%(trailers:key=${key},valueonly)`, sha) || 0));
  const ancestor = (a, b) => { try { git('merge-base', '--is-ancestor', a, b); return true; } catch { return false; } };
  const commit = (from, parents, subject, generation, fence) => git('commit-tree', `${from}^{tree}`, ...parents.flatMap((p) => ['-p', p]),
    '-m', subject, '-m', `Publication-Generation: ${generation}\nPublication-Fence: ${fence}`);
  // The remote compares and moves the branch in one operation. An error proves nothing: observe.
  const push = (next, expected) => git('push', '-q', '--no-verify', `--force-with-lease=${ref}:${expected}`, remote, `${next}:${ref}`);
  return {
    privateStage: true, atomicPromotion: true,
    // Checks the reviewed commit on this machine. Nothing leaves it.
    async stage(bytes, digest) {
      if (sha256(bytes) !== digest) refuse('incomplete upload');
      unpack(bytes);
      const built = bytesOf(release(digest));
      if (sha256(built) !== digest) refuse('the reviewed commit is another package');
      return { id: digest, archive: built, complete: true };
    },
    async promote(target, id, digest, prior, generation, approval) {
      if (id !== digest) refuse('unknown version');
      if (!admitted(target, generation, approval, digest)) refuse('no approval for this turn');
      const now = head(), reviewed = release(digest);
      if (Math.max(generationOf(now), fenceOf(now)) >= generation) refuse('generation closed');
      if (sha256(bytesOf(now)) !== prior) refuse('another version is being served');
      if (sha256(bytesOf(reviewed)) !== digest) refuse('the reviewed commit is another package');
      // Files outside the site (server/, ops/) also live in this branch: a commit reviewed on an older one would undo them.
      if (!ancestor(now, reviewed)) refuse('the reviewed commit is not based on the current one');
      push(commit(reviewed, [now, reviewed], `Publication ${generation}`, generation, 0), now);
    },
    // What visitors get is the last successful deployment, which arrives minutes after the branch moves.
    async observe(target) {
      const now = head(), served = deployed();
      if (served !== now) git('fetch', '-q', '--no-write-fetch-head', remote, served);
      const bytes = bytesOf(served), version = sha256(bytes);
      return { destination: target, version, active: version, archive: bytes, complete: served === now, generation: generationOf(served), previous: sha256(bytesOf(`${git('rev-parse', `${served}^1`)}`)) };
    },
    async fence(target, generation) {
      const now = head();
      if (generationOf(now) === generation) return { fenced: false };
      if (fenceOf(now) < generation) push(commit(now, [now], `Publication ${generation} closed without changes`, generationOf(now), generation), now);
      return { fenced: true, active: sha256(bytesOf(now)) };
    },
  };
}
