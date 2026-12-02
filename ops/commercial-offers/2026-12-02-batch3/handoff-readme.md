# Delivery handoff clarification and verified v1 publication

PR 436 was merged and deployed before the final role clarification reached the merge watcher. Codex verified the original 31-offer release with 2,240 independent checks, then stamped only the eight new v1 publication times in the native source. The exact intermediate readback and receipt are preserved as `publication-v1-master-batch.json` and `publication-v1-receipt.json`. All previous 23 versions and all substantive v1 fields/children remain unchanged.

Two new versions then clarify the actor doing each handoff:

- `ofv_serve_sidewalk_delivery_v2`
- `ofv_starship_grocery_delivery_v2`

The provider operates the robot, the commercial customer/merchant prepares and loads the order, and the receiving person collects it as a third party to that B2B service. Customer and third-party activities remain outside the supplier package and unmodelled costs; neither becomes zero. The commercial task, provider, tariff, geography and acceptance gaps are unchanged. Every v1 record remains available as history.

The exact final readback is `handoff-master-batch.json`, named and hashed in `handoff-receipt.json`: 31 current offers, **33 version rows**, 48 charge rows, 252 responsibility rows and 418 evidence rows. The last two versions are reviewed with empty publication timestamps until their own live verification. Snapshot counts enumerate versions; `find_offers` and the page still enumerate 31 current offers. There are 31 known publication events and two versions without a publication time at this stage.

Export at the exact handoff readback timestamp and keep the full historical chain in tests. No old version or historical source may be edited. After successful live verification Codex will supply a final two-version publication-only receipt. Existing schema, service, prices, access and Worker/D1 remain unchanged.
