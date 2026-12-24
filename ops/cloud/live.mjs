// Entry point of a live Worker release. CLOSED: opening it takes a reviewed pull request that changes the line below,
// the attestations in inventory.json, and the environments, variables and tokens that only Javier can create
// (ops/cloud/README.md). While it is closed it reads no variable, opens no connection and runs no tool.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LIVE_RELEASE_OPEN = false;

export async function main(env, { open = LIVE_RELEASE_OPEN, variables = process.env, log = console.log } = {}) {
  if (open !== true) { log('DISABLED: the live Worker release is closed. Nothing was read, uploaded or activated.'); return 3; }
  const { createAdapter, createGitHub } = await import('./cloudflare.mjs');
  const { release } = await import('./release.mjs');
  const inventory = JSON.parse(readFileSync(new URL('./inventory.json', import.meta.url), 'utf8'));
  const { EXPECT: sha, GITHUB_RUN_ID: runId, RECEIPT_FILE: receiptFile, TEST_RECEIPT } = variables;
  const github = createGitHub({ token: variables.GH_TOKEN, repository: inventory.repository, runId });
  const api = createAdapter({
    inventory, github, receiptFile, root: fileURLToPath(new URL('../../', import.meta.url)), accountId: variables.CLOUDFLARE_ACCOUNT_ID,
    tokens: { release: variables.CLOUDFLARE_RELEASE_TOKEN, testRead: variables.CLOUDFLARE_TEST_READ_TOKEN },
  });
  const receipt = await release(api, env, { sha, runId, testReceipt: TEST_RECEIPT ? JSON.parse(TEST_RECEIPT) : undefined });
  if (variables.GITHUB_OUTPUT) writeFileSync(variables.GITHUB_OUTPUT, `receipt=${JSON.stringify(receipt)}\n`, { flag: 'a' });
  log(JSON.stringify(receipt));
  return receipt.status === 'verified' ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).then((code) => { process.exitCode = code; }, (error) => {
    // Assertion errors can print the values they compare, so only the first line leaves this process.
    console.error(`STOPPED: ${String(error?.message ?? 'unknown').split('\n')[0]}`);
    process.exitCode = 1;
  });
}
