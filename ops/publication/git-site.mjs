// GitHub Pages served from a branch, used as the pointer it already is: the site is whatever the branch names. No new
// service or credential. Nothing is sent before the promotion, and the push itself carries the expected previous commit:
// Git refuses it if the branch has moved. The fence is a commit with the same files: every push prepared before it is
// then based on an old commit and is refused, however late it arrives.
// Git does not know about approvals. Without a rule on the branch, somebody else with write access can still push to it;
// that is seen by watch(), not prevented (README.md, "Site").
import { execFileSync } from 'node:child_process';
import { fromGit, releaseId } from '../../server/scripts/release-id.mjs';
import { archive, fromCommit, sha256, unpack } from './package.mjs';

const refuse = (reason) => { throw Error(`promotion refused: ${reason}`); };
const UNSEEN = '0'.repeat(64);

// repo: a local clone. remote: the repository that serves the site. signed(generation): what the reviewer signed for it,
// { sha, approval, worker, pending }, or null. deployed(): the commit GitHub Pages last deployed successfully.
// configs: the hashes of the reviewed _config.yml files (the current one and, to change it, the new one). That file
// decides what Pages leaves out and is not part of the package.
export function gitSite({ repo, remote, branch, signed, deployed, configs }) {
  const ref = `refs/heads/${branch}`;
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e9 }).trim();
  const fetched = (sha) => { git('fetch', '-q', '--no-write-fetch-head', remote, sha); return sha; };
  function bytesOf(sha) {
    if (!configs.includes(sha256(fromGit(repo, sha)('_config.yml')))) refuse('_config.yml is not a reviewed one');
    return archive(fromCommit(repo, sha));
  }
  function head() {
    const sha = git('ls-remote', remote, ref).split('\t')[0];
    if (!/^[0-9a-f]{40}$/.test(sha)) refuse('the branch cannot be read');
    return fetched(sha);
  }
  const ancestor = (a, b) => { try { git('merge-base', '--is-ancestor', a, b); return true; } catch { return false; } };
  const tree = (sha) => git('rev-parse', `${sha}^{tree}`);
  // Publications and fences in the branch, also under commits and merges of other people. A mark counts only with the
  // approval of its generation, over the signed commit or over unchanged files: a text in a message is not enough.
  function marks(from) {
    return git('log', '--extended-regexp', '--grep=^Publication-(Generation|Fence): [0-9]+$', '--format=%H %P%x09%(trailers:key=Publication-Generation,valueonly,separator=%x2C)%x09%(trailers:key=Publication-Fence,valueonly,separator=%x2C)%x09%(trailers:key=Publication-Approval,valueonly,separator=%x2C)', from)
      .split('\n').filter(Boolean).flatMap((line) => {
        const [ids, promoted, fenced, approval] = line.split('\t'), [sha, prior, reviewed] = ids.split(' '), generation = Number(promoted || fenced), s = signed(generation);
        if (!s || s.approval !== approval || !prior) return [];
        if (promoted ? reviewed !== s.sha || tree(sha) !== tree(s.sha) : reviewed || tree(sha) !== tree(prior)) return [];
        return [{ kind: promoted ? 'promoted' : 'fenced', generation, prior, sha }];
      });
  }
  const commit = (from, parents, subject, mark, approval) => git('commit-tree', `${from}^{tree}`, ...parents.flatMap((p) => ['-p', p]), '-m', subject, '-m', `${mark}\nPublication-Approval: ${approval}`);
  // The remote compares and moves the branch in one operation. An error proves nothing: observe.
  const push = (next, expected) => git('push', '-q', '--no-verify', `--force-with-lease=${ref}:${expected}`, remote, `${next}:${ref}`);
  return {
    privateStage: true, atomicPromotion: true,
    // Nothing leaves this machine.
    async stage(bytes, digest) {
      if (sha256(bytes) !== digest) refuse('incomplete upload');
      unpack(bytes);
      return { id: digest, archive: Buffer.from(bytes), complete: true };
    },
    async promote(target, id, digest, prior, generation, approval) {
      const s = signed(generation);
      if (id !== digest) refuse('unknown version');
      if (!s || !s.pending || s.approval !== approval) refuse('no approval for this turn');
      const now = head();
      if (marks(now).some((m) => m.generation >= generation)) refuse('generation closed');
      if (sha256(bytesOf(now)) !== prior) refuse('another version is being served');
      // Files outside the site (server/, ops/) also live in this branch: a commit reviewed on an older one would undo
      // them. A fence moves the branch, so nothing signed before it can be based on it.
      if (!ancestor(now, s.sha)) refuse('the reviewed commit is not based on the current one');
      if (sha256(bytesOf(s.sha)) !== digest) refuse('the reviewed commit is another package');
      if (releaseId(fromGit(repo, s.sha)) !== s.worker) refuse('the Worker of this turn was not built from the reviewed commit');
      push(commit(s.sha, [now, s.sha], `Publication ${generation}`, `Publication-Generation: ${generation}`, approval), now);
    },
    // What visitors get is the last successful deployment, which arrives minutes after the branch moves. Commits of other
    // people on top do not hide the publication, as long as the site is the same.
    async observe(target) {
      const now = head(), served = fetched(deployed()), last = marks(served).filter((m) => m.kind === 'promoted').sort((a, b) => b.generation - a.generation)[0];
      let bytes, previous = UNSEEN;
      try { bytes = bytesOf(served); } catch (e) { bytes = Buffer.from(e.message); }
      try { if (last) previous = sha256(bytesOf(last.prior)); } catch { /* unknown: it confirms nothing */ }
      const version = sha256(bytes);
      return { destination: target, version, active: version, archive: bytes, complete: served === now, generation: last?.generation ?? 0, previous };
    },
    // A promotion already in the branch cannot be closed while its site is the one there. If the earlier site was put back
    // on top it can, once Pages has deployed a commit that comes after the promotion: before that, its build may still end.
    async fence(target, generation) {
      const now = head(), found = marks(now), s = signed(generation);
      if (!s) refuse('nothing was signed for this generation');
      const active = sha256(bytesOf(now));
      const out = found.find((m) => m.kind === 'promoted' && m.generation === generation);
      if (out) {
        const served = fetched(deployed());
        if (served === out.sha || !ancestor(out.sha, served) || active !== sha256(bytesOf(served)) || active === sha256(bytesOf(fetched(s.sha)))) return { fenced: false };
      }
      if (!found.some((m) => m.generation > generation || (m.kind === 'fenced' && m.generation === generation))) push(commit(now, [now], `Publication ${generation} closed without changes`, `Publication-Fence: ${generation}`, s.approval), now);
      return { fenced: true, active };
    },
  };
}
