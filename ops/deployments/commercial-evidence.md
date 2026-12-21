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

## Whole-catalogue review, 2026-12-21

Treat each relationship as an evidence grouping. It may cover unnamed operators, internal use, tests or a wider service agreement. Counts of agreements include capacity, software and integrated projects. Never treat them as comparable robot sales. Keep an unverified claim as an attributed open question and explain what is missing.

Use an explicit null publication date for an undated original. Keep checked_on as the actual review date. Never substitute it for publication or let an undated item displace a dated report. HTTP and MCP return null for that event date.

The programme subset must still match exactly. If another independently documented case belongs to the same commercial relationship, include it in case_ids and explicitly enumerate it in outside_programme. The site marks each such case. A programme milestone or an order in one case never establishes a commitment at every other site. Scope event case_ids independently.

## Following a pilot

Each entry in the outcomes array links to one existing case. Use the latest evidenced phase for that case. A completed trial can lead to a separate project. Silence cannot establish a shutdown. Reserve expanded for an observed extension. Keep planned sites separate. An outcome is a dated observation, never a conversion rate.

Record the reporting party, publication period when available, source URLs and date checked. Leave results and decision reasons null in the absence of specific evidence. Distinguish the customer’s own assessment from a supplier statement. Keep operational details and private notes out of the public record.

Use paid only for an explicitly disclosed payment. A termination fee is a payment with a different purpose from a subscription. Distinguish quotes, estimates, contractual commitments and other figures. State the period, currency and scope where disclosed. Never sum figures across cases or infer a unit price from a network agreement. Unknown means the sources reviewed did not establish the amount.

The buyers page supports stage, price and evidence filters. The commercial-evidence atlas exposes these records under outcomes. Request profile=outcomes for the full follow-up series. The same profile is available through get_atlas.
