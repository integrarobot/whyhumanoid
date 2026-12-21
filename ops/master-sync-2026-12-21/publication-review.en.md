# Reviewed weekly deployment evidence and Sprout price correction

This publication adds nine already-reviewed source records across seven deployment cases (five newly represented cases), seven milestones and an attributed Sprout price correction. These are additions to the evidence catalogue, not nine installations that happened today. Existing public case IDs, records, prior milestones and source dates are preserved.

## Production database receipts

Deployments APPLY [50818439039](https://github.com/integrarobot/whyhumanoid/actions/runs/50818439039) added exactly nine records, with no changed or removed records, entities or evidence relations. The model/family graph retains218/53; the scoped current-main index build reports392 upserts, zero deletes and one pre-existing warning count. The workflow does not expose warning detail.

History APPLY [50819014062](https://github.com/integrarobot/whyhumanoid/actions/runs/50819014062) added seven reviewed milestones: five product updates, two historical backfills and nine record associations. Only successful APPLY timestamps and import IDs are copied into the append-only public publication/review ledgers. The provisional DRY timestamps are excluded. Postcheck50819315752 has zero differences and no warnings. Historical backfill is not promoted to a new product update.

Sprout APPLY [50820066321](https://github.com/integrarobot/whyhumanoid/actions/runs/50820066321) changed only Price / availability and Sources / checked on its existing identity. The32 fields returned by the native MCP match the normalized source. The static generator retains all other records/fields and volatile valuations. Creator Edition is a developer-platform estimate attributed to Rob Cochran, not a binding current quotation. Postcheck50820356441 has zero changes.

## Added evidence

- GXO Logistics; Autonomous industrial truck; source date 2026-12-17. [Source](https://www.linde-mh.com/en/technical/News-Detail_5384832.html).
- GXO Logistics; Autonomous industrial truck; source date 2026-12-17. [Source](https://www.linde-mh.com/en/technical/News-Detail_5384832.html).
- GXO Logistics; Locus mobile robots (model not disclosed); source date 2026-12-16. [Source](https://www.globenewswire.com/news-release/2026/12/16/3422358/0/en/gxo-deploys-tailored-locus-robotics-solution-to-boost-productivity-and-support-growth-for-gb-brands-in-the-netherlands.html).
- Inter IKEA Group; Kodiak Driver-equipped commercial truck (vehicle model not disclosed); source date 2026-12-14. [Source](https://www.globenewswire.com/news-release/2026/12/14/3421216/0/en/kodiak-ai-launches-daily-commercial-driverless-highway-service.html).
- Atlas Energy Solutions; Kodiak-equipped driverless trucks; source date 2026-12-14. [Source](https://www.globenewswire.com/news-release/2026/12/14/3421216/0/en/kodiak-ai-launches-daily-commercial-driverless-highway-service.html).
- Atlas Energy Solutions; Kodiak-equipped driverless trucks; source date 2026-12-14. [Source](https://www.globenewswire.com/news-release/2026/12/14/3421216/0/en/kodiak-ai-launches-daily-commercial-driverless-highway-service.html).
- Jiangsu Lixing General Steel Ball; Kuavo (variant not disclosed); source date 2026-12-15. [Source](https://finance.sina.com.cn/roll/2026-12-15/doc-inkeemcr2623863.shtml).
- Lotte Property & Development; Humanoid parking guide (model not disclosed); source date 2026-11-30. [Source](https://www.news1.kr/industry/general-industry/6370790).
- KG Steel; ALICE M2; source date 2026-11-24. [Source](https://www.kg-steel.co.kr/html/PR_view.html?bl=0&ml=0&no=884&pc=0&tab=C&tb=news).

## Release boundary

The publication is stacked on PR998. Do not merge before its reviewed catalogue changes are published. Use full same-head CI and Pages, then verify web, API and native MCP. No public release is asserted by this preparation note. Native data writes are not repeated. The original source/write plans remain immutable. EDION and the textile intake are separate queued owners and are not included.
