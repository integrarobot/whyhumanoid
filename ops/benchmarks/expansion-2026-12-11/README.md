# Source-checked evidence expansion, 11 December 2026

Additive implementation of the original Claude proposal. This batch adds four resources and 543 observations to the native master, preserving the source fields of all 31 previous resources and all 2,739 previous observations. The AA-Sim derived observation count increases from 307 to 310. It does not claim that every phase of the proposal is complete.

## Primary-source review

| Source | Scope of this transcription | Main limits |
| --- | --- | --- |
| [AA-Robotics Real, 14 Oct 2026](https://artificialanalysis.ai/articles/aa-robotics) | 40 task scores, five aggregate scores, two explicitly reported mean costs | NexArm; provider-specific harnesses; repetition count not established; no inferred confidence intervals |
| [Fraunhofer IPA, 27 May 2026](https://www.ipa.fraunhofer.de/en/press-media/press_releases/benchmark-for-humanoid-robots.html) | Three measured hardware observations | Delivered May 2025 G1 EDU-4, firmware 1.04, Dex3-1 hands; 169/109 minute duty cycles; force strictly above 500 N; counts undisclosed; not certification or current-firmware claims |
| [VLA-REPLICA v2](https://arxiv.org/html/2605.20774v2) | Tables 4–5, nine policies, 180 observations, source SDs | SO-101, 500 demonstrations, 40K steps, three rounds of five scenes. Two rounded means cannot reconcile with integer successes/15: GR00T N1.7 ID blocks into box .29 and π0 OOD shake pepper .22. Preserve values and mark discrepancy. No reconstructed binary counts or intervals |
| [RoboChallenge Table30 v1](https://arxiv.org/html/2510.17950v1) | Figure 9, five configurations, 310 observations | Ten trials/task; 30-task means not repeated same-task trials. Success and staged progress separate. `/multi` separate from task-specific weights. Model checkpoint mapping unresolved where a source label groups separate task weights |
| [AA-Robotics-Sim](https://artificialanalysis.ai/articles/aa-robotics-sim) | Three newly explicit Sol Max telemetry values | $1.78, 27.3 agent min, 40 robot-motion seconds per episode; model-specific N unconfirmed. Never borrow Xhigh telemetry or its 110 count |

`native-readback.json` contains the exact new public rows re-read through the native connector, the matching header contract, and non-private verification totals. It contains no workbook locator. All new cells and URLs were compared against the write intent; every previous cell was re-read unchanged. The native table ranges were expanded with the append. This receipt is ingestion evidence, not independent scientific replication.

`data/benchmarks/source-archives.json` publishes URLs, capture timestamps, SHA-256 checksums and byte lengths for five privately retained primary-source captures. It does not publish copyrighted captures or claim that a private archive URL is public.

## Product and verification

- New evidence panel precedes the existing explorer; old sections remain below.
- 31 source-linked model passports keep distinct checkpoint adaptations. 1,091 observations map explicitly; unresolved rows remain in the full results archive. The registry remains proposed.
- Comparator checks exact recorded scope and conditions, with explicit incompatible, context-only and insufficient-context outcomes. It never outputs a winner or significance claim.
- Wilson 95% references apply only to exact ten-trial binary AA-Sim / Table30 task records, under independent Bernoulli/common-probability assumptions. Source round-level SDs, rounded VLA means, pooled tasks and unknown denominators are excluded.
- Static JSON and CLI `atlas benchmark-models` are public. This batch adds no new Worker HTTP route or MCP tool. Existing `get_atlas benchmarks` continues to read the complete snapshot.

Regenerate identities, passports, evidence events, publication manifest, pages and catalogue build after an accepted master receipt. CI checks the generated passports, mapping, intervals, comparisons, public-data boundary, existing views and all page links. Complete publication requires Pages, canonical URL readback and the bounded Benchmarks backend import, not an open PR.

## Remaining proposal work

A whole-registry audit, canonical embodiment/harness master tabs, broader per-source source archives, remaining ungraded sources, consensus across protocols and a dedicated model HTTP/MCP contract remain separate work. Do not blanket-upgrade evidence grades from a laboratory or benchmark name. No composite index or own physical testing is introduced: comparable coverage, replication, laboratory access and resources have not been established. No robot purchase, new price, email or recurring automation is authorised by this batch.
