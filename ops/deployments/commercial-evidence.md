# Buyers and orders

Public page `/deployments/buyers/` and `data/deployments/commercial.json`. Free, static and readable without JavaScript.

## Source and build

- `tools/commercial-evidence.json` is the reviewed source: public statements about who agreed to buy or use robots. It is not in the master and adds no field to it.
- `server/src/deployments/commercial.js` holds the vocabulary, validation, snapshot builder and `filterCommercial`. It is pure and shared.
- `node --no-warnings tools/commercial-evidence.mjs` writes the snapshot; `--check` compares it. Run it after any change to the review, `data/preview/deployments.json` or `data/deployments/programs.json`, then `node tools/build-pages.mjs`. The page build stops if the snapshot is stale.

## Rules

- Commitment, operation and change are separate. A signed contract is not operation, and operation is not a purchase.
- `contracted` quantities are allowed only on an order, signed agreement or award. "Up to" is a `ceiling`. Plans, targets and letters of intent are never contracted. Robot numbers are never totalled.
- `renewal` and `repeat_purchase` need the buyer's own statement. Several sites or a larger scale are an `extension`.
- Each event cites one public source with its publication date and speaker. Each relationship lists its gaps and next checks.
- The strongest customer evidence and the latest report are both shown, even when they disagree.
- Every programme in `programs.json` needs one relationship with the same case ids. Unreviewed cases read "Commercial terms not reviewed", which is not a finding that no contract exists.
- Never record paid Deployments fields: site, task description, metrics, claim text, confidence or notes.

## Stable links

`#cr_…` relationship, `#cev_…` event, `#case-…` case. Filters: `buyer`, `supplier`, `status`, `commitment`, `change`.

## Checks

`node --no-warnings --test tools/test-commercial-evidence.mjs` (CI) and `node tools/verify-commercial-evidence.mjs [--base <url>]` (browser).
