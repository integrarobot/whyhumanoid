// Runs before any job that names an environment: GitHub creates a missing environment without protection when a job
// refers to it, so the release stops here until both exist with the reviewed rules. Reads GitHub only.
import { readFileSync } from 'node:fs';
import { createGitHub } from './cloudflare.mjs';

const { repository, owner } = JSON.parse(readFileSync(new URL('./inventory.json', import.meta.url), 'utf8'));
const github = createGitHub({ token: process.env.GH_TOKEN, repository, runId: process.env.GITHUB_RUN_ID });
for (const name of ['worker-test', 'worker-production']) {
  try { await github.protectedEnvironment(name, owner); console.log(`${name}: protected`); }
  catch (error) { console.error(`STOPPED: ${error.message}`); process.exitCode = 1; }
}
