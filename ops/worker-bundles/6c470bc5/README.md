# Worker bundles of main 6c470bc5 (transport branch only, not for main)

- Source: main `6c470bc57a8705b6fcff14d7c45038444e56ca47`, the merge of PR 439, which reviewed head `1769d3d4f486282c69033c277eac33c91aa313c8`. Required CI run 46887266563 succeeded on its first attempt.
- Built from a clean checkout:
  1. `cd server && npm ci`;
  2. `node scripts/build-dashboard.mjs <esbuild 0.27.7>`;
  3. the same command again with `--staging`.
- Toolchain: Node 22.23.5 and esbuild 0.27.7. From `server/package-lock.json`: stripe 23.1.0, @modelcontextprotocol/sdk 1.32.2 and zod 4.6.7. The lockfile now pins zod 4.6.7; `ops/worker-deploy.md` still lists 3.25.76.

| File | Bytes | gzip -9 | SHA-256 |
|---|---|---|---|
| `worker.dashboard.js` (PROD) | 2,619,805 | 619,377 | `b4980938139f8a0f4105ccd720a40180dc1dfa44d2977a598dc7c7a5272346e2` |
| `worker.staging.js` (TEST) | 2,462,672 | 575,668 | `49b1abe6bd0e3a06c9e6c5071f45f7ff732e6cfb83386a7f276faaad08f935bd` |

These are byte copies of `server/dist/`, which Git ignores. Rebuild independently and compare before any upload (`ops/worker-deploy.md`).
