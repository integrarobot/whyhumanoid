# ROCKnWOOL: one proposed data-provider profile

Task `WH-20261216-ROCKNWOOL`, authorised by Javier on 16 December 2026. **Plan only, pending Claude phase-1 review. No master write or publication.** This does not authorise any other PR or release.

## Destination and identity

Use the existing `Dataset Providers` master and `whyhumanoid/data-supply@1`, identity `dsp-rocknwool`, website `https://rocknwool.com/`, proposed public path `/datasets/providers/rocknwool/`. Deduplication found no name/domain match in native Dataset Providers, Datasets or Integrators, the current public Atlas, repository data or PR search. This is a provider service profile, counted separately from resources, corpora and benchmarks. No customer deployment, supplier qualification or recommendation is added.

The proposed plan is `ops/weekly-update/plans/WP-20261216-rocknwool-data-provider.json`: one append operation, 24 non-empty values in row 9, with column K left unknown/empty. The row is not reserved; repeat live preflight before writing. Values and native exports remain in the private handoff; the public plan retains their HMACs. Do not write before the reviewed plan is on main.

## Evidence distinctions

- A limited visual check of the bottle-placement segment at 0:18 in the edited public reel found a label corresponding to the apparent action and landmark overlays on both hands. This is no timing, coordinate, occlusion or batch-accuracy test. Hand landmarks do not establish tactile/force or robot trajectories.
- The 318 steps and 46-minute source session are provider-reported, not independently counted or validated. The edited preview is about 46 seconds, not the complete source session. No corpus quantity or metric row is added.
- The technical guide uses a synthetic metadata example and an illustrative review. It is not an acceptance report for a delivered batch.
- LeRobot v3 delivery and 20 labelled evaluation steps on request are supplier descriptions. No pack was requested, downloaded, loaded or independently evaluated.
- Capture, QA, consent and licensing pages document a supplier offer. They do not establish sample/batch permissions or grant a licence.

The existing summary, sample, QA, licence, privacy and limitations fields keep these distinctions visible. The limitations must explicitly say **Not yet verified** for raw/annotated samples and timing/occlusion accuracy; actual batch QA and rejection criteria/results; sample/batch consent and usage/training rights; independent customer reference or downstream robot-training results. Evidence stays `provider_claim`; review date is 2026-12-16, with source publication dates unknown. Unknowns are not zero or false. There is no schema change or backfill.

## Sources and public outputs

- https://rocknwool.com/watch-housekeeping — edited excerpt, session totals and sample offer.
- https://rocknwool.com/technical-guide — synthetic example and limits of its checker.
- https://rocknwool.com/lerobot-dataset-delivery — formats and sample description.
- https://rocknwool.com/spec — advertised capture, deliverables and project conditions.
- https://rocknwool.com/consent-and-data-licensing — supplier-described consent and rights.

After native write/readback and a fresh export, publish only the additive provider projection and its generated pages through ordinary review, exact-head CI and Pages. The existing HTTP datasets atlas and MCP `get_atlas(name=datasets)` read that same public snapshot; verify the provider and all caveats there after release. Global catalogue search is a separate surface; do not claim its provider coverage without a live result.

No D1 table/import or Worker deployment is required. There is no catalogue row-write quota cost. Do not change credentials, permissions, prices, newsletter, contacts, private source data or other tasks. Do not execute a broader import to make search find the provider.

## Preparation checks and hold

A private simulated export validates the existing provider contract and preserves all 47 resources, 91 quantities and seven previous providers exactly, adding only the proposed eighth provider. The rendered profile includes all four unverified areas and the five source URLs. All 25 provider/Atlas/public-date/HTTP/MCP regression checks pass. The local whole-site public-text guard cannot complete in this sparse checkout because unrelated company pages are absent; complete repository CI must pass before any merge. This is a simulation, not a master readback or a public release.

The Claude CLI reports no authenticated session. A hidden authenticated web session is available, but automatic approval review rejected opening the private Claude project because this task lacks explicit authorisation to access its private content. Do not bypass that rejection. The project workflow assigns research/publication to Claude and native writes/readback to Codex; the scoped review handoff is prepared while this access remains pending.

## Claude phase-1 review (16 December 2026)

Claude re-read the five public pages on 16 December 2026 and prepared the exact record independently; the earlier Codex payload was not available and was not checked. The plan above was regenerated under the same plan ID and operation with a new salt: one append to `Dataset Providers` row 9, 24 private cells, column K (`SERVICE_COVERAGE`) left empty. Codex reviewed the first candidate and asked for three evidence-scope corrections, applied in this version. Public plan SHA-256 `7ec9657a4d7c404ceeab8cc6968c7089690f13e0129aee684a0d03ce4ae55997`; private payload SHA-256 `6035b9841cf830b371dc63e70e935a54c95c5de0e77189719085261473025de7`, delivered privately outside Git.

Record scope:

- Collection geography lists the eleven countries named on the live spec sheet as places where the provider sources workplaces, which it confirms per project. It is potential capture geography, not service coverage.
- Claude independently viewed the public reel at 0:19 (file duration 46.53 s, 960 x 540): the overlay reads "place the two bottles on the table" with landmark overlays on both hands. Same limited scope as the Codex observation. The 318 figure is labelled steps, not unique tasks, and is provider-reported.
- Signals are limited to what the pages name: human video, RGB, and as optional on-request supplier offers depth, hand-pose files and labels. No sensor channel was evaluated and the overlays establish no numeric pose accuracy. Motion sensors, whole-body tracking and client-supplied tactile gloves are not mapped to IMU or force; no robot joint states, actions or trajectories.
- Pricing keeps the supplier-reported billing per accepted hour; applicable rates or a quotation were not verified in the reviewed sources.
- Sample access states that the 20-step pack was not requested, downloaded or loaded, and that no independent validation of it was established.
- Service modes are custom collection and annotation only. Non-exclusive licensing of common tasks is described in the licence terms, not recorded as an existing-data catalogue.
- No personal name or contact address is copied from the pages.

Checks: `workbook-plan.mjs check` with the payload, `preflight` against the 09:15:15Z private export (24 to write, 0 conflicts) and `simulate`. On the simulated export, `export-datasets.mjs` keeps 47 resources and 91 quantities, the seven earlier providers are byte-identical, providers become 8; `build-pages.mjs` renders `/datasets/providers/rocknwool/` with the six URLs and the "Not yet verified" sentence; `server/test/data-supply.test.js` and `data-atlas-public.test.js` pass. Preflight must be repeated against a fresh export before writing.
